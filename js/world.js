// 청크 스트리밍, 워커 풀, 블록 읽기/쓰기, 변경 기록, 레이캐스트와 AABB 충돌
(() => {
  const { CS, H, SEA, VOL, B, SOLID, CROSS, OPAQUE, idx } = Core;
  const key = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);

  const WORKER_SRC = () => `const C=(${OnCore})();let g=null,ep=0;
onmessage=(e)=>{const m=e.data;
if(m.t==='seed'){g=C.makeGenerator(m.seed);ep=m.ep;return;}
if(m.t==='gen'){const d=g.chunk(m.cx,m.cz);postMessage({t:'gen',ep:m.ep,cx:m.cx,cz:m.cz,d},[d.buffer]);return;}
const r=C.mesh(m.nb);postMessage({t:'mesh',ep:m.ep,cx:m.cx,cz:m.cz,rev:m.rev,...r},[r.solid.buffer,r.water.buffer]);};`;

  class Pool {
    constructor() {
      const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
      const url = URL.createObjectURL(new Blob([WORKER_SRC()], { type: 'text/javascript' }));
      this.busy = new Array(n).fill(0); this.handler = null;
      this.workers = Array.from({ length: n }, (_, i) => {
        const w = new Worker(url);
        w.onmessage = (e) => { this.busy[i]--; this.handler?.(e.data); };
        w.onerror = (e) => { this.busy[i] = Math.max(0, this.busy[i] - 1); console.error('worker', e.message); };
        return w;
      });
    }
    seed(seed, ep) { for (const w of this.workers) w.postMessage({ t: 'seed', seed, ep }); }
    // 작업을 깊게 쌓지 않아야 플레이어가 움직였을 때 우선순위가 바로 반영된다.
    free() { let b = -1; for (let i = 0; i < this.busy.length; i++) if (this.busy[i] < 2 && (b < 0 || this.busy[i] < this.busy[b])) b = i; return b; }
    send(i, m) { this.busy[i]++; this.workers[i].postMessage(m); }
  }

  let epoch = 0;
  class World {
    constructor({ seed, size, edits }, pool, renderer) {
      this.seed = seed; this.half = size / 2 / CS; this.size = size; // 청크 단위 반지름
      this.gen = Core.makeGenerator(seed);
      this.chunks = new Map(); this.edits = edits || new Map();
      this.pool = pool; this.renderer = renderer; this.ep = ++epoch;
      this.last = null; this.urgent = new Set(); this.fluid = []; this.fluidT = 0; this.order = []; this.orderR = -1;
      this.scan = 0; this.center = null; this.stats = { gen: 0, mesh: 0 };
      if (pool) { pool.handler = (m) => this.receive(m); pool.seed(this.gen.seed, this.ep); }
    }
    inside(cx, cz) { return cx >= -this.half && cx < this.half && cz >= -this.half && cz < this.half; }
    chunk(cx, cz) {
      const l = this.last;
      if (l && l.cx === cx && l.cz === cz) return l;
      const c = this.chunks.get(key(cx, cz));
      if (c) this.last = c;
      return c;
    }
    ready(x, z) { return !!this.chunk(Math.floor(x) >> 4, Math.floor(z) >> 4)?.d; }
    get(x, y, z) {
      if (y < 0 || y >= H) return 0;
      const d = this.chunk(x >> 4, z >> 4)?.d;
      return d ? d[(x & 15) + (z & 15) * CS + y * 256] : 0;
    }
    // 아직 불러오지 않은 곳과 월드 밖은 벽으로 취급해 떨어지지 않게 한다.
    solid(x, y, z) {
      if (y < 0) return true;
      const d = this.chunk(x >> 4, z >> 4)?.d;
      if (!d) return true;
      return y < H && SOLID[d[(x & 15) + (z & 15) * CS + y * 256]] === 1;
    }
    addChunk(cx, cz, d) {
      const k = key(cx, cz), c = { cx, cz, d, rev: 1, meshed: 0, sent: 0, gpu: null };
      const e = this.edits.get(k);
      if (e) for (const [i, b] of e) d[i] = b;
      this.chunks.set(k, c); this.last = null; this.stats.gen++;
      return c;
    }
    receive(m) {
      if (m.ep !== this.ep) return;
      const k = key(m.cx, m.cz);
      if (m.t === 'gen') { const c = this.chunks.get(k); if (c && !c.d) this.addChunk(m.cx, m.cz, m.d); return; }
      const c = this.chunks.get(k);
      if (!c || !c.d || m.rev < c.meshed) return;
      c.meshed = m.rev; this.stats.mesh++;
      c.gpu = this.renderer.upload(c.gpu, m, m.cx, m.cz);
    }
    set(x, y, z, b, track = true) {
      if (y <= 0 || y >= H) return false;
      const c = this.chunk(x >> 4, z >> 4);
      if (!c?.d) return false;
      const i = idx(x & 15, y, z & 15);
      if (c.d[i] === b) return false;
      c.d[i] = b;
      if (track) { const k = key(c.cx, c.cz); let e = this.edits.get(k); if (!e) this.edits.set(k, e = new Map()); e.set(i, b); }
      // 빛은 15칸까지 번지므로 둘레 청크도 다시 만든다. 바로 맞닿은 청크를 먼저 처리한다.
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const n = this.chunks.get(key(c.cx + dx, c.cz + dz)); if (n?.d) { n.rev++; this.urgent.add(n); }
      }
      return true;
    }
    // 블록을 바꾸고 그 결과로 생기는 일(식물 떨어짐, 물 채워짐)까지 처리
    change(x, y, z, b) {
      if (!this.set(x, y, z, b)) return false;
      if (!SOLID[b] && CROSS[this.get(x, y + 1, z)]) this.set(x, y + 1, z, 0);
      if (b === 0) this.fluid.push([x, y, z, 48]);
      return true;
    }
    tickFluid(dt) {
      this.fluidT += dt;
      if (this.fluidT < 0.2 || !this.fluid.length) return;
      this.fluidT = 0;
      for (const [x, y, z, n] of this.fluid.splice(0, 6)) {
        const cur = this.get(x, y, z);
        if (y > SEA || n <= 0 || (cur && !CROSS[cur])) continue;
        if (![[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => this.get(x + a, y + b, z + c) === B.WATER)) continue;
        if (!this.set(x, y, z, B.WATER)) continue;
        for (const [a, b, c] of [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]])
          if (this.fluid.length < 400) this.fluid.push([x + a, y + b, z + c, n - 6]);
      }
    }
    neighbors(c) {
      const out = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const X = c.cx + dx, Z = c.cz + dz;
        if (!this.inside(X, Z)) { out.push(null); continue; }
        const n = this.chunks.get(key(X, Z));
        if (!n?.d) return null;
        out.push(n.d);
      }
      return out;
    }
    sendMesh(c) {
      const nb = this.neighbors(c); if (!nb) return false;
      const w = this.pool.free(); if (w < 0) return false;
      c.sent = c.rev; this.pool.send(w, { t: 'mesh', ep: this.ep, cx: c.cx, cz: c.cz, rev: c.rev, nb });
      return true;
    }
    update(px, pz, rd) {
      const cx = Math.floor(px) >> 4, cz = Math.floor(pz) >> 4;
      if (this.orderR !== rd) {
        this.orderR = rd; this.order = []; this.center = null;
        for (let z = -rd - 1; z <= rd + 1; z++) for (let x = -rd - 1; x <= rd + 1; x++) {
          const q = Math.hypot(x, z); if (q <= rd + 1.5) this.order.push([x, z, q]);
        }
        this.order.sort((a, b) => a[2] - b[2]);
      }
      if (!this.center || this.center[0] !== cx || this.center[1] !== cz) {
        this.center = [cx, cz];
        for (const [k, c] of this.chunks) if (Math.hypot(c.cx - cx, c.cz - cz) > rd + 3) {
          this.renderer.release(c.gpu); this.chunks.delete(k); this.urgent.delete(c); if (this.last === c) this.last = null;
        }
      }
      for (const c of [...this.urgent].sort((a, b) => Math.hypot(a.cx - cx, a.cz - cz) - Math.hypot(b.cx - cx, b.cz - cz))) {
        if (c.sent === c.rev || this.sendMesh(c)) this.urgent.delete(c); else break;
      }
      let left = 0;
      for (const [dx, dz, q] of this.order) {
        const X = cx + dx, Z = cz + dz;
        if (!this.inside(X, Z)) continue;
        const k = key(X, Z), c = this.chunks.get(k);
        if (!c) {
          left++;
          const w = this.pool.free(); if (w < 0) break;
          this.chunks.set(k, { cx: X, cz: Z, d: null, rev: 0, meshed: 0, sent: 0, gpu: null });
          this.pool.send(w, { t: 'gen', ep: this.ep, cx: X, cz: Z });
        } else if (c.d && q <= rd && c.sent !== c.rev) { left++; if (this.pool.free() < 0) break; this.sendMesh(c); }
      }
      this.pending = left;
    }
    // 시작 지점 주변이 얼마나 준비됐는지 0~1
    progress(px, pz, r) {
      const cx = Math.floor(px) >> 4, cz = Math.floor(pz) >> 4; let a = 0, n = 0;
      for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (this.inside(cx + x, cz + z)) { n++; if (this.chunks.get(key(cx + x, cz + z))?.meshed) a++; }
      return n ? a / n : 1;
    }
    findSpawn() {
      for (let r = 0; r < Math.min(110, this.size / 2 - 20); r += 3) for (let a = 0; a < 16; a++) {
        const x = Math.round(Math.cos(a / 8 * Math.PI) * r), z = Math.round(Math.sin(a / 8 * Math.PI) * r), h = this.gen.height(x, z);
        if (h > SEA + 2 && h < 56 && this.gen.surface(x, z, h) === B.TURF && !this.gen.treeAt(x, z)) return [x + 0.5, h + 1, z + 0.5];
      }
      return [0.5, Math.max(this.gen.height(0, 0), SEA) + 1, 0.5];
    }
    topSolid(x, z) { for (let y = H - 1; y > 0; y--) if (SOLID[this.get(x, y, z)]) return y; return 0; }
    skyOpen(x, y, z) { for (let q = Math.floor(y) + 1; q < H; q++) if (OPAQUE[this.get(x, q, z)]) return false; return true; }
    dispose() { this.ep = -1; for (const c of this.chunks.values()) this.renderer.release(c.gpu); this.chunks.clear(); this.urgent.clear(); this.last = null; }
  }

  // 격자를 한 칸씩 따라가는 레이캐스트
  function raycast(world, o, d, max, hit = (b) => b !== 0 && b !== B.WATER) {
    let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
    const s = d.map(Math.sign), inv = d.map((v) => (v ? Math.abs(1 / v) : Infinity));
    const m = [0, 1, 2].map((i) => { const f = o[i] - Math.floor(o[i]); return d[i] ? (d[i] > 0 ? 1 - f : f) * inv[i] : Infinity; });
    let n = [0, 0, 0], dist = 0;
    while (dist <= max) {
      const b = world.get(x, y, z);
      if (hit(b)) return { x, y, z, n, b, dist };
      const a = m[0] < m[1] ? (m[0] < m[2] ? 0 : 2) : (m[1] < m[2] ? 1 : 2);
      dist = m[a]; m[a] += inv[a]; n = [0, 0, 0]; n[a] = -s[a];
      if (a === 0) x += s[0]; else if (a === 1) y += s[1]; else z += s[2];
    }
    return null;
  }

  const EPS = 1e-4;
  function boxHits(world, p, hw, h) {
    for (let y = Math.floor(p[1] + EPS); y <= Math.floor(p[1] + h - EPS); y++)
      for (let z = Math.floor(p[2] - hw + EPS); z <= Math.floor(p[2] + hw - EPS); z++)
        for (let x = Math.floor(p[0] - hw + EPS); x <= Math.floor(p[0] + hw - EPS); x++) if (world.solid(x, y, z)) return true;
    return false;
  }
  // 축별로 이동하며 부딪힌 축을 알려준다. 한 번에 0.4칸 넘게 움직이지 않아 벽을 뚫지 않는다.
  function moveBox(world, p, hw, h, d) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])) / 0.4)), hit = [0, 0, 0];
    for (let s = 0; s < n; s++) for (const a of [1, 0, 2]) {
      const v = d[a] / n; if (!v || hit[a]) continue;
      const old = p[a]; p[a] += v;
      if (!boxHits(world, p, hw, h)) continue;
      const lo = a === 1 ? 0 : hw, up = a === 1 ? h : hw;
      const snapped = v > 0 ? Math.floor(p[a] + up) - up : Math.floor(p[a] - lo) + 1 + lo;
      p[a] = v > 0 ? Math.max(old, snapped) : Math.min(old, snapped);
      if (boxHits(world, p, hw, h)) p[a] = old;
      hit[a] = Math.sign(v);
    }
    return hit;
  }
  globalThis.Voxel = { World, Pool, raycast, moveBox, boxHits, key };
})();
