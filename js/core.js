// 메인 스레드와 워커가 함께 쓰는 순수 로직: 블록 정의, 노이즈, 지형 생성, 빛 계산, 메시 병합.
// 워커에는 이 함수의 소스 문자열이 그대로 전달되므로 바깥 변수를 참조하면 안 된다.
globalThis.OnCore = function OnCore() {
  const CS = 16, H = 96, SEA = 34, VOL = CS * CS * H;
  const B = {
    AIR: 0, TURF: 1, DIRT: 2, STONE: 3, SAND: 4, GRAVEL: 5, LOG: 6, LEAVES: 7, GLASS: 8, WATER: 9,
    COAL: 10, IRON: 11, GOLD: 12, CRYSTAL: 13, ROOT: 14, PLANKS: 15, LAMP: 16, GRASS: 17, FLOWER: 18,
    RUBBLE: 19, BUSH: 20, AMBER: 21,
  };
  const T = ['turfTop', 'turfSide', 'dirt', 'stone', 'sand', 'gravel', 'logSide', 'logTop', 'leaves', 'glass',
    'water', 'coal', 'iron', 'gold', 'crystal', 'root', 'planks', 'lamp', 'grass', 'flower', 'rubble', 'bush', 'amber'];
  const t = (n) => T.indexOf(n);
  // name, top/side/bottom 텍스처, hardness(맨손 초), tool, tier(획득에 필요한 등급), 소리
  const def = (name, tex, hardness, o = {}) => {
    const a = Array.isArray(tex) ? tex : [tex, tex, tex];
    return { name, tex: a.map(t), hardness, tool: null, tier: 0, solid: true, opaque: true, cross: false, light: 0, sound: 'soft', ...o };
  };
  const plant = { solid: false, opaque: false, cross: true };
  const BLOCKS = [];
  BLOCKS[B.AIR] = { name: '공기', tex: [0, 0, 0], hardness: 0, solid: false, opaque: false, cross: false, light: 0 };
  BLOCKS[B.TURF] = def('잔디 블록', ['turfTop', 'turfSide', 'dirt'], 0.9, { tool: 'shovel' });
  BLOCKS[B.DIRT] = def('흙', 'dirt', 0.75, { tool: 'shovel' });
  BLOCKS[B.STONE] = def('돌', 'stone', 2.2, { tool: 'pick', tier: 1, sound: 'hard' });
  BLOCKS[B.SAND] = def('모래', 'sand', 0.7, { tool: 'shovel' });
  BLOCKS[B.GRAVEL] = def('자갈', 'gravel', 0.9, { tool: 'shovel' });
  BLOCKS[B.LOG] = def('참나무 원목', ['logTop', 'logSide', 'logTop'], 2.4, { tool: 'axe', sound: 'wood' });
  BLOCKS[B.LEAVES] = def('나뭇잎', 'leaves', 0.35, { tool: 'axe' });
  BLOCKS[B.GLASS] = def('유리', 'glass', 0.5, { opaque: false, sound: 'glass' });
  BLOCKS[B.WATER] = def('물', 'water', 0, { solid: false, opaque: false });
  BLOCKS[B.COAL] = def('석탄 광석', 'coal', 3, { tool: 'pick', tier: 1, sound: 'hard' });
  BLOCKS[B.IRON] = def('철 광석', 'iron', 3.4, { tool: 'pick', tier: 2, sound: 'hard' });
  BLOCKS[B.GOLD] = def('금 광석', 'gold', 3.6, { tool: 'pick', tier: 3, sound: 'hard' });
  BLOCKS[B.CRYSTAL] = def('별수정 광석', 'crystal', 4.4, { tool: 'pick', tier: 3, sound: 'hard' });
  BLOCKS[B.ROOT] = def('뿌리암', 'root', Infinity, { sound: 'hard' });
  BLOCKS[B.PLANKS] = def('판자', 'planks', 1.8, { tool: 'axe', sound: 'wood' });
  BLOCKS[B.LAMP] = def('등돌', 'lamp', 0.6, { light: 14, sound: 'glass' });
  BLOCKS[B.GRASS] = def('풀', 'grass', 0.05, plant);
  BLOCKS[B.FLOWER] = def('종꽃', 'flower', 0.05, plant);
  BLOCKS[B.RUBBLE] = def('부순 돌', 'rubble', 2, { tool: 'pick', tier: 1, sound: 'hard' });
  BLOCKS[B.BUSH] = def('열매 덤불', 'bush', 0.2, plant);
  BLOCKS[B.AMBER] = def('호박색 나뭇잎', 'amber', 0.35, { tool: 'axe' });

  const OPAQUE = new Uint8Array(256), SOLID = new Uint8Array(256), CROSS = new Uint8Array(256), GLOW = new Uint8Array(256);
  const ATT = new Uint8Array(256); // 빛 감쇠. 255 = 완전 차단
  BLOCKS.forEach((b, i) => {
    OPAQUE[i] = b.opaque ? 1 : 0; SOLID[i] = b.solid ? 1 : 0; CROSS[i] = b.cross ? 1 : 0; GLOW[i] = b.light;
    ATT[i] = b.opaque ? 255 : 0;
  });
  ATT[B.LEAVES] = ATT[B.AMBER] = 3; ATT[B.WATER] = 1; ATT[B.LAMP] = 0;

  const idx = (x, y, z) => x + z * CS + y * 256;

  function hashSeed(s) {
    let h = 2166136261;
    for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(a) {
    a >>>= 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let r = Math.imul(a ^ (a >>> 15), 1 | a);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(seed, x, z) {
    let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 16), 2246822519);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  }

  function makeNoise(seed) {
    const p = new Uint8Array(512), r = rng(seed);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, q = p[i]; p[i] = p[j]; p[j] = q; }
    for (let i = 0; i < 256; i++) p[i + 256] = p[i];
    const fade = (v) => v * v * v * (v * (v * 6 - 15) + 10);
    const g2 = (h, x, y) => ((h & 1) ? -x : x) * ((h & 4) ? 1 : 0.5) + ((h & 2) ? -y : y) * ((h & 4) ? 0.5 : 1);
    const g3 = (h, x, y, z) => {
      h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
      return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
    };
    return {
      n2(x, y) {
        const X = Math.floor(x), Y = Math.floor(y); x -= X; y -= Y;
        const a = X & 255, b = Y & 255, u = fade(x), v = fade(y);
        const A = p[a] + b, C = p[a + 1] + b;
        const l = g2(p[A], x, y), m = g2(p[C], x - 1, y), n = g2(p[A + 1], x, y - 1), o = g2(p[C + 1], x - 1, y - 1);
        const q = l + (m - l) * u;
        return (q + (n + (o - n) * u - q) * v) * 1.25;
      },
      n3(x, y, z) {
        const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
        const a = X & 255, b = Y & 255, c = Z & 255, u = fade(x), v = fade(y), w = fade(z);
        const A = p[a] + b, AA = p[A] + c, AB = p[A + 1] + c, D = p[a + 1] + b, DA = p[D] + c, DB = p[D + 1] + c;
        const L = (s, e, k) => s + (e - s) * k;
        return L(
          L(L(g3(p[AA], x, y, z), g3(p[DA], x - 1, y, z), u), L(g3(p[AB], x, y - 1, z), g3(p[DB], x - 1, y - 1, z), u), v),
          L(L(g3(p[AA + 1], x, y, z - 1), g3(p[DA + 1], x - 1, y, z - 1), u), L(g3(p[AB + 1], x, y - 1, z - 1), g3(p[DB + 1], x - 1, y - 1, z - 1), u), v), w);
      },
    };
  }

  function makeGenerator(seedInput) {
    const seed = typeof seedInput === 'number' ? seedInput >>> 0 : hashSeed(seedInput);
    const N = makeNoise(seed), M = makeNoise(seed ^ 0x5bd1e995);
    const smooth = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
    function height(x, z) {
      const wx = x + N.n2(x / 90, z / 90 + 40) * 22, wz = z + N.n2(x / 90 + 70, z / 90) * 22;
      const land = N.n2(wx / 260, wz / 260) + 0.45 * N.n2(wx / 110 + 9, wz / 110 - 4);
      const hills = M.n2(wx / 62, wz / 62) * 0.7 + M.n2(wx / 27, wz / 27) * 0.3;
      const rough = smooth(-0.25, 0.4, M.n2(x / 200 - 30, z / 200 + 12));
      const mMask = smooth(0.1, 0.5, M.n2(wx / 230 + 50, wz / 230 - 20) + land * 0.25);
      const ridge = 1 - Math.abs(N.n2(wx / 95 - 11, wz / 95 + 23));
      const valley = 1 - smooth(0.0, 0.11, Math.abs(N.n2(wx / 170 + 100, wz / 170 + 100)));
      let h = SEA + 5 + land * 13 + hills * (2 + 8 * rough) + mMask * ridge * ridge * 36 + N.n2(x / 11, z / 11) * (0.7 + mMask * 2.4);
      if (h > SEA - 3) h -= (h - (SEA - 3)) * valley * 0.82; // 강이 흐르는 골짜기
      return Math.max(6, Math.min(H - 14, Math.round(h)));
    }
    const dry = (x, z) => M.n2(x / 210 + 300, z / 210 - 300);
    const wood = (x, z) => N.n2(x / 80 - 200, z / 80 + 200);
    // 동굴이 지표로 뚫리는 구역. 이 구역에는 나무가 자라지 않는다.
    const mouth = (x, z) => N.n2(x / 38 + 400, z / 38) > 0.42;
    function surface(x, z, h) {
      if (h <= SEA + 1) return N.n2(x / 19, z / 19 + 80) > 0.28 && h < SEA ? B.GRAVEL : B.SAND;
      if (h > 63 + N.n2(x / 9, z / 9) * 4) return N.n2(x / 14 + 5, z / 14) > 0.3 ? B.GRAVEL : B.STONE;
      if (dry(x, z) > 0.33) return B.SAND;
      return B.TURF;
    }
    function treeAt(x, z) { // null 또는 { h, tall, leaf }
      const w = wood(x, z), r = hash2(seed, x, z);
      if (r > (w > 0.12 ? 0.022 : 0.004)) return null;
      // 가까운 칸의 우선순위가 더 높으면 양보해 나무끼리 겹치지 않게 한다.
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if ((dx || dz) && hash2(seed, x + dx, z + dz) < r) return null;
      if (mouth(x, z)) return null;
      const h = height(x, z);
      if (surface(x, z, h) !== B.TURF) return null;
      const k = hash2(seed + 7, x, z);
      return { h, tall: 4 + Math.floor(k * 4), leaf: N.n2(x / 130 + 20, z / 130) > 0.05 ? B.AMBER : B.LEAVES };
    }
    function chunk(cx, cz) {
      const out = new Uint8Array(VOL), ox = cx * CS, oz = cz * CS, hs = new Uint8Array(256);
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const wx = ox + x, wz = oz + z, h = height(wx, wz), top = surface(wx, wz, h), open = mouth(wx, wz) && h > SEA + 2;
        hs[x + z * CS] = h;
        const depth = 3 + Math.floor(hash2(seed + 3, wx, wz) * 2);
        for (let y = 0; y <= Math.max(h, SEA); y++) {
          let b;
          if (y === 0 || (y < 3 && hash2(seed + y, wx, wz) < 0.5)) b = B.ROOT;
          else if (y > h) b = B.WATER;
          else {
            b = y === h ? top : y > h - depth ? (top === B.TURF ? B.DIRT : top) : B.STONE;
            if (y > 2 && (y < h - 5 || open)) {
              const a = N.n3(wx / 23, y / 15, wz / 23);
              if (a < 0.13 && a > -0.13) {
                const c = M.n3(wx / 23, y / 15, wz / 23);
                if (c < 0.13 && c > -0.13) b = B.AIR;
              }
              if (b && y < 28 && M.n3(wx / 31 + 60, y / 13, wz / 31) > 0.5) b = B.AIR; // 깊은 곳의 넓은 공동
            }
          }
          out[idx(x, y, z)] = b;
        }
      }
      // 광맥
      const r = rng(hash2(seed + 11, cx, cz) * 4294967296);
      const vein = (id, count, size, lo, hi) => {
        for (let i = 0; i < count; i++) {
          let x = (r() * CS) | 0, y = lo + ((r() * (hi - lo)) | 0), z = (r() * CS) | 0;
          for (let k = 0; k < size; k++) {
            if (x >= 0 && x < CS && z >= 0 && z < CS && y > 0 && y < H && out[idx(x, y, z)] === B.STONE) out[idx(x, y, z)] = id;
            const d = (r() * 6) | 0;
            if (d === 0) x++; else if (d === 1) x--; else if (d === 2) y++; else if (d === 3) y--; else if (d === 4) z++; else z--;
          }
        }
      };
      vein(B.COAL, 11, 13, 6, 74); vein(B.IRON, 9, 8, 4, 50); vein(B.GOLD, 4, 7, 3, 24); vein(B.CRYSTAL, 2, 6, 3, 15);
      vein(B.GRAVEL, 2, 26, 8, 40);
      // 식생. 청크 경계를 넘는 수관은 이웃 칸까지 살펴 양쪽에서 똑같이 만든다.
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const h = hs[x + z * CS], i = idx(x, h, z);
        if (out[i] !== B.TURF || out[i + 256]) continue;
        const k = hash2(seed + 21, ox + x, oz + z);
        if (k < 0.075) out[i + 256] = B.GRASS; else if (k < 0.086) out[i + 256] = B.FLOWER; else if (k < 0.0905) out[i + 256] = B.BUSH;
      }
      for (let z = -3; z < CS + 3; z++) for (let x = -3; x < CS + 3; x++) {
        const tr = treeAt(ox + x, oz + z); if (!tr) continue;
        const c = tr.h + tr.tall;
        for (let dy = -2; dy <= 2; dy++) {
          const rad = [2.3, 2.9, 2.5, 1.7, 0.6][dy + 2];
          for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
            const X = x + dx, Z = z + dz, Y = c + dy;
            if (X < 0 || Z < 0 || X >= CS || Z >= CS || Y >= H) continue;
            if (Math.hypot(dx, dz) + hash2(seed + Y, ox + X, oz + Z) * 0.7 > rad + 0.2) continue;
            const i = idx(X, Y, Z); if (!out[i] || CROSS[out[i]]) out[i] = tr.leaf;
          }
        }
        if (x >= 0 && z >= 0 && x < CS && z < CS) {
          for (let y = tr.h + 1; y <= c; y++) out[idx(x, y, z)] = B.LOG;
          out[idx(x, tr.h, z)] = B.DIRT;
        }
      }
      return out;
    }
    return { seed, height, chunk, surface, treeAt };
  }

  // ---- 빛 + 메시 ----
  const P = 48, PL = P * P, PV = PL * H;
  const vb = new Uint8Array(PV), op = new Uint8Array(PV), sky = new Uint8Array(PV), blk = new Uint8Array(PV);
  const queue = new Int32Array(PV * 2);
  const FLOW = [1, -1, P, -P, PL, -PL];
  function flood(L, n) {
    for (let q = 0; q < n; q++) {
      const i = queue[q], l = L[i];
      if (l < 2) continue;
      for (let d = 0; d < 6; d++) {
        const j = i + FLOW[d];
        if (j < 0 || j >= PV || op[j] === 255) continue;
        const v = l - 1 - op[j];
        if (v > L[j]) { L[j] = v; if (n < queue.length) queue[n++] = j; }
      }
    }
  }
  function light(top) {
    sky.fill(0); blk.fill(0);
    const lim = Math.min(H - 1, top + 1);
    for (let z = 0; z < P; z++) for (let x = 0; x < P; x++) {
      let l = 15;
      for (let y = H - 1; y >= 0; y--) {
        const i = x + z * P + y * PL;
        if (op[i] === 255) break;
        l -= op[i]; if (l <= 0) break;
        sky[i] = l;
      }
    }
    let n = 0;
    for (let y = 1; y <= lim; y++) for (let z = 1; z < P - 1; z++) for (let x = 1; x < P - 1; x++) {
      const i = x + z * P + y * PL, l = sky[i];
      if (l < 2) continue;
      for (let d = 0; d < 6; d++) { const j = i + FLOW[d]; if (j < PV && op[j] !== 255 && sky[j] < l - 1 - op[j]) { queue[n++] = i; break; } }
    }
    flood(sky, n);
    n = 0;
    for (let i = 0, e = (lim + 1) * PL; i < e; i++) if (GLOW[vb[i]]) { blk[i] = GLOW[vb[i]]; queue[n++] = i; }
    if (n) flood(blk, n);
  }

  let sOut = new Uint32Array(1 << 17), wOut = new Uint32Array(1 << 14), sn = 0, wn = 0;
  const STR = [1, PL, P]; // 축 x, y, z 의 보폭
  // 방향: +x -x +y -y +z -z. u, v 축은 옆면에서 v가 항상 위쪽이 되도록 고른다.
  const DIRS = [[0, 1, 2, 1], [0, -1, 2, 1], [1, 1, 0, 2], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 0, 1]];
  const cAO = [0, 0, 0, 0], cS = [0, 0, 0, 0], cB = [0, 0, 0, 0], pos = [0, 0, 0];
  const mask = new Int32Array(CS * H);
  const CU = [0, 1, 1, 0], CV = [0, 0, 1, 1];

  function quad(water, d, slice, u, v, w, h, layer, low) {
    const [a, s, ua, va] = DIRS[d];
    // u×v 방향과 바깥 방향을 맞춰 항상 반시계로 감는다.
    const flip = (a === 2 ? 1 : -1) !== s;
    const start = cAO[0] + cAO[2] >= cAO[1] + cAO[3] ? 0 : 1;
    if (water) { if (wn + 8 > wOut.length) { const g = new Uint32Array(wOut.length * 2); g.set(wOut); wOut = g; } }
    else if (sn + 8 > sOut.length) { const g = new Uint32Array(sOut.length * 2); g.set(sOut); sOut = g; }
    for (let k = 0; k < 4; k++) {
      const c = (start + (flip ? 4 - k : k)) & 3, U = CU[c] * w, V = CV[c] * h;
      pos[a] = slice + (s > 0 ? 1 : 0); pos[ua] = u + U; pos[va] = v + V;
      const lw = low && (a === 1 || CV[c]) ? 1 : 0;
      const w0 = (pos[0] | pos[1] << 5 | pos[2] << 12 | d << 17 | cAO[c] << 20 | cS[c] << 22 | cB[c] << 26 | lw << 30) >>> 0;
      const w1 = layer | U << 8 | (a === 1 ? V : h - V) << 13;
      if (water) { wOut[wn++] = w0; wOut[wn++] = w1; } else { sOut[sn++] = w0; sOut[sn++] = w1; }
    }
  }

  // nb: 3x3 청크 배열([dz+1]*3+[dx+1]), 월드 밖은 null
  function mesh(nb) {
    let top = 0;
    for (let q = 0; q < 9; q++) {
      const src = nb[q], bx = (q % 3) * CS, bz = ((q / 3) | 0) * CS;
      for (let y = 0; y < H; y++) for (let z = 0; z < CS; z++) {
        const o = bx + (bz + z) * P + y * PL;
        if (!src) { for (let x = 0; x < CS; x++) { vb[o + x] = 0; op[o + x] = 0; } continue; }
        const si = z * CS + y * 256;
        for (let x = 0; x < CS; x++) { const b = src[si + x]; vb[o + x] = b; op[o + x] = ATT[b]; if (b && y > top) top = y; }
      }
    }
    // 바깥 테두리와 바닥은 막아 두어 BFS가 배열 밖으로 새지 않게 한다.
    for (let i = 0; i < PL; i++) op[i] = 255;
    light(top);
    for (let i = 0; i < PL; i++) sky[i] = Math.max(sky[i], sky[i + PL]);
    sn = wn = 0;
    let lo = H, hi = 0;
    for (let d = 0; d < 6; d++) {
      const [a, s, ua, va] = DIRS[d], step = STR[a] * s, su = STR[ua], sv = STR[va];
      const nSlice = a === 1 ? top + 1 : CS, nv = va === 1 ? top + 1 : CS;
      for (let sl = 0; sl < nSlice; sl++) {
        let any = false;
        for (let v = 0; v < nv; v++) for (let u = 0; u < CS; u++) {
          const m = u + v * CS; mask[m] = 0;
          pos[a] = sl; pos[ua] = u; pos[va] = v;
          const y = pos[1], i = (pos[0] + CS) + (pos[2] + CS) * P + y * PL, b = vb[i];
          if (!b || CROSS[b]) continue;
          const j = i + step, outY = a === 1 && (y + s < 0 || y + s >= H);
          if (outY && s < 0) continue; // 월드 바닥면은 보이지 않는다
          const nbk = outY ? 0 : vb[j];
          if (OPAQUE[nbk] || nbk === b) continue;
          const isW = b === B.WATER, low = isW && vb[i + PL] !== B.WATER;
          if (outY) for (let c = 0; c < 4; c++) { cAO[c] = 3; cS[c] = 15; cB[c] = 0; }
          else for (let c = 0; c < 4; c++) {
            const du = CU[c] ? su : -su, dv = CV[c] ? sv : -sv;
            const inR = (q) => q >= 0 && q < PV;
            const j1 = j + du, j2 = j + dv, j3 = j1 + dv;
            const o1 = inR(j1) ? OPAQUE[vb[j1]] : 0, o2 = inR(j2) ? OPAQUE[vb[j2]] : 0, o3 = inR(j3) ? OPAQUE[vb[j3]] : 0;
            cAO[c] = isW ? 3 : o1 && o2 ? 0 : 3 - o1 - o2 - o3;
            let S = sky[j], K = blk[j], cnt = 1;
            if (!o1 && inR(j1)) { S += sky[j1]; K += blk[j1]; cnt++; }
            if (!o2 && inR(j2)) { S += sky[j2]; K += blk[j2]; cnt++; }
            if (!o3 && !(o1 && o2) && inR(j3)) { S += sky[j3]; K += blk[j3]; cnt++; }
            cS[c] = Math.round(S / cnt); cB[c] = Math.round(K / cnt);
          }
          if (y < lo) lo = y; if (y > hi) hi = y;
          const layer = BLOCKS[b].tex[a === 1 ? (s > 0 ? 0 : 2) : 1];
          const flat = cAO[0] === cAO[1] && cAO[1] === cAO[2] && cAO[2] === cAO[3] && cS[0] === cS[1] && cS[1] === cS[2] && cS[2] === cS[3]
            && cB[0] === cB[1] && cB[1] === cB[2] && cB[2] === cB[3];
          if (!flat) { quad(isW, d, sl, u, v, 1, 1, layer, low); continue; }
          mask[m] = 1 << 20 | layer | cAO[0] << 8 | cS[0] << 10 | cB[0] << 14 | (isW ? 1 << 18 : 0) | (low ? 1 << 19 : 0); any = true;
        }
        if (!any) continue;
        for (let v = 0; v < nv; v++) for (let u = 0; u < CS;) {
          const k = mask[u + v * CS];
          if (!k) { u++; continue; }
          let w = 1, h = 1;
          while (u + w < CS && mask[u + w + v * CS] === k) w++;
          grow: while (v + h < nv) { for (let q = 0; q < w; q++) if (mask[u + q + (v + h) * CS] !== k) break grow; h++; }
          for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) mask[u + q + (v + y) * CS] = 0;
          for (let c = 0; c < 4; c++) { cAO[c] = k >> 8 & 3; cS[c] = k >> 10 & 15; cB[c] = k >> 14 & 15; }
          quad((k >> 18 & 1) === 1, d, sl, u, v, w, h, k & 255, k >> 19 & 1);
          u += w;
        }
      }
    }
    // 십자형 식물
    for (let y = 1; y <= top; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const i = x + CS + (z + CS) * P + y * PL, b = vb[i];
      if (!CROSS[b]) continue;
      if (y < lo) lo = y; if (y > hi) hi = y;
      if (sn + 32 > sOut.length) { const g = new Uint32Array(sOut.length * 2); g.set(sOut); sOut = g; }
      const lit = 6 << 17 | 3 << 20 | sky[i] << 22 | blk[i] << 26, L = BLOCKS[b].tex[0];
      for (let q = 0; q < 4; q++) for (let k = 0; k < 4; k++) {
        const c = q & 1 ? 3 - k : k, U = CU[c], V = CV[c], X = x + U, Z = z + (q < 2 ? U : 1 - U);
        sOut[sn++] = (X | (y + V) << 5 | Z << 12 | lit) >>> 0;
        sOut[sn++] = L | U << 8 | (1 - V) << 13 | V << 20;
      }
    }
    return { solid: sOut.slice(0, sn), water: wOut.slice(0, wn), lo, hi: hi + 1 };
  }

  return { CS, H, SEA, VOL, B, T, BLOCKS, OPAQUE, SOLID, CROSS, idx, hashSeed, rng, hash2, makeNoise, makeGenerator, mesh };
};
globalThis.Core = globalThis.OnCore();
