import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './load.mjs';
load('core.js', 'world.js', 'items.js');
const { CS, H, B, VOL, idx, makeGenerator, mesh, OPAQUE } = Core; const { Inventory, RECIPES, I, ITEMS, dropOf, mineTime } = Items;

test('같은 시드는 같은 지형, 다른 시드는 다른 지형', () => {
  const a = makeGenerator('가온').chunk(3, -2), b = makeGenerator('가온').chunk(3, -2), c = makeGenerator('나래').chunk(3, -2);
  assert.deepEqual(a, b); assert.notDeepEqual(a, c);
});
test('지형에 필요한 블록과 높낮이가 모두 나온다', () => {
  const g = makeGenerator(42), seen = new Set(); let lo = 99, hi = 0, caves = 0;
  for (let x = -14; x < 14; x += 2) for (let z = -14; z < 14; z += 2) {
    const d = g.chunk(x, z); d.forEach((b) => seen.add(b));
    const h = g.height(x * 16, z * 16); lo = Math.min(lo, h); hi = Math.max(hi, h);
    for (let y = 4; y < h - 6; y++) if (!d[idx(0, y, 0)]) caves++;
  }
  for (const b of ['TURF', 'DIRT', 'STONE', 'SAND', 'GRAVEL', 'WATER', 'LOG', 'LEAVES', 'AMBER', 'COAL', 'IRON', 'GOLD', 'CRYSTAL', 'BUSH']) assert.ok(seen.has(B[b]), b);
  assert.ok(lo < 32, `lo ${lo}`); assert.ok(hi > 58, `hi ${hi}`); assert.ok(caves > 20, `caves ${caves}`);
});
test('나무 수관이 청크 경계에서 잘리지 않는다', () => {
  const g = makeGenerator(7); let n = 0;
  for (let cx = -8; cx < 8; cx++) for (let cz = -8; cz < 8; cz++) for (let z = 3; z < 13; z++) {
    const t = g.treeAt(cx * 16 + 15, cz * 16 + z); if (!t) continue; n++;
    assert.notEqual(g.chunk(cx + 1, cz)[idx(0, t.h + t.tall - 1, z)], B.AIR);
  }
  assert.ok(n > 0);
});
const empty = () => new Uint8Array(VOL);
const area = (s) => { let a = 0; for (let i = 0; i < s.length; i += 8) { const p = [0, 1, 2, 3].map((k) => { const w = s[i + k * 2]; return [w & 31, w >>> 5 & 127, w >>> 12 & 31]; });
  const u = p[1].map((v, q) => v - p[0][q]), v = p[3].map((w, q) => w - p[0][q]); a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); } return a; };
test('메시: 블록 하나는 6면, 붙은 면은 제거, 평면은 병합', () => {
  const nb = Array.from({ length: 9 }, empty);
  nb[4][idx(5, 20, 5)] = B.STONE; assert.equal(mesh(nb).solid.length / 8, 6);
  nb[4][idx(6, 20, 5)] = B.STONE; assert.equal(area(mesh(nb).solid), 10);
  const flat = Array.from({ length: 9 }, () => { const d = empty(); d.fill(B.STONE, 0, 256 * 10); return d; });
  const m = mesh(flat); assert.equal(area(m.solid), 256); assert.equal(m.solid.length / 8, 1);
});
test('메시: 모든 면이 바깥을 향해 감긴다', () => {
  const nb = Array.from({ length: 9 }, empty); nb[4][idx(5, 20, 5)] = B.STONE; const s = mesh(nb).solid;
  const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (let i = 0; i < s.length; i += 8) { const p = [0, 1, 2].map((k) => { const w = s[i + k * 2]; return [w & 31, w >>> 5 & 127, w >>> 12 & 31]; });
    const u = p[1].map((v, q) => v - p[0][q]), v = p[2].map((w, q) => w - p[0][q]);
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], n = N[s[i] >>> 17 & 7];
    assert.ok(c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0, `dir ${s[i] >>> 17 & 7}`); }
});
test('빛: 밀폐된 방은 어둡고 등돌을 두면 밝아진다', () => {
  const mk = () => { const d = empty(); d.fill(B.STONE, 0, 256 * 30); return d; }; const nb = Array.from({ length: 9 }, mk);
  for (let y = 10; y < 13; y++) for (let z = 5; z < 9; z++) for (let x = 5; x < 9; x++) nb[4][idx(x, y, z)] = 0;
  const inRoom = (s) => { let sk = 0, bl = 0; for (let i = 0; i < s.length; i += 2) if ((s[i] >>> 5 & 127) < 20) { sk = Math.max(sk, s[i] >>> 22 & 15); bl = Math.max(bl, s[i] >>> 26 & 15); } return [sk, bl]; };
  assert.deepEqual(inRoom(mesh(nb).solid), [0, 0]);
  nb[4][idx(5, 10, 5)] = B.LAMP; assert.ok(inRoom(mesh(nb).solid)[1] > 9);
});
const flatWorld = () => { const w = new Voxel.World({ seed: 1, size: 128 }); for (let x = -2; x < 2; x++) for (let z = -2; z < 2; z++) { const d = empty(); d.fill(B.STONE, 0, 256 * 10); w.addChunk(x, z, d); } return w; };
test('물리: 바닥에 서고, 빠른 낙하도 뚫지 않고, 벽에 막힌다', () => {
  const w = flatWorld(), p = [0.5, 40, 0.5]; const hit = Voxel.moveBox(w, p, 0.3, 1.8, [0, -90, 0]);
  assert.equal(hit[1], -1); assert.ok(Math.abs(p[1] - 10) < 1e-6, String(p[1]));
  w.set(2, 10, 0, B.STONE); assert.equal(Voxel.moveBox(w, p, 0.3, 1.8, [5, 0, 0])[0], 1); assert.ok(p[0] <= 1.7001 && p[0] > 1.69);
  assert.equal(Voxel.boxHits(w, p, 0.3, 1.8), false);
});
test('레이캐스트: 맞은 블록과 면', () => {
  const w = flatWorld(), h = Voxel.raycast(w, [0.5, 12.5, 0.5], [0, -1, 0], 6);
  assert.deepEqual([h.x, h.y, h.z, ...h.n], [0, 9, 0, 0, 1, 0]); assert.equal(Voxel.raycast(w, [0.5, 30, 0.5], [0, -1, 0], 5), null);
});
test('변경 기록은 청크를 버렸다 다시 만들어도 남는다', () => {
  const w = flatWorld(); w.set(-3, 9, 4, B.GOLD); w.chunks.delete(Voxel.key(-1, 0)); w.last = null;
  w.addChunk(-1, 0, empty()); assert.equal(w.get(-3, 9, 4), B.GOLD);
});
test('인벤토리: 무작위 조작 5000번에도 총량이 보존된다', () => {
  const inv = new Inventory(), r = Core.rng(5); inv.add(B.DIRT, 150); inv.add(B.STONE, 90); inv.add(120, 1);
  const tot = (id) => inv.count(id) + (inv.cursor?.id === id ? inv.cursor.n : 0);
  for (let k = 0; k < 5000; k++) { const i = r() * 36 | 0; if (r() < 0.2 && !inv.cursor) inv.quick(i); else inv.click(i, r() < 0.4);
    assert.equal(tot(B.DIRT), 150); assert.equal(tot(B.STONE), 90); assert.equal(tot(120), 1);
    for (const s of inv.slots) if (s) assert.ok(s.n > 0 && s.n <= ITEMS.get(s.id).max); }
});
test('제작: 재료 소모, 부족하면 거부, 자리가 없으면 되돌린다', () => {
  const inv = new Inventory(); assert.equal(inv.craft(RECIPES[0]), false); inv.add(B.LOG, 3);
  assert.ok(inv.craft(RECIPES[0])); assert.equal(inv.count(B.LOG), 2); assert.equal(inv.count(B.PLANKS), 4);
  const full = new Inventory(); full.add(B.LOG, 64); for (let i = 1; i < 36; i++) full.slots[i] = { id: B.DIRT, n: 64 };
  assert.equal(full.craft(RECIPES[0]), false); assert.equal(full.count(B.LOG), 64);
});
test('맨손에서 별수정까지 제작 순서가 이어진다', () => {
  const have = new Set([B.LOG, B.DIRT, B.SAND, I.MEAT, I.WOOL, I.BERRY]); let tier = 0;
  for (let k = 0; k < 12; k++) {
    for (const r of RECIPES) if (r.in.every(([id]) => have.has(id))) { have.add(r.out[0]); const it = ITEMS.get(r.out[0]); if (it.tool === 'pick') tier = Math.max(tier, it.tier); }
    for (const b of [B.STONE, B.COAL, B.IRON, B.GOLD, B.CRYSTAL]) { const d = dropOf(b, tier ? { id: 120 + (tier - 1) * 3 } : null); if (d) have.add(d[0]); }
  }
  for (const r of RECIPES) assert.ok(have.has(r.out[0]), ITEMS.get(r.out[0]).name);
});
test('채굴 시간: 알맞은 도구가 빠르다', () => { assert.ok(mineTime(B.STONE, { id: 120 }) < mineTime(B.STONE, null) / 3); assert.equal(dropOf(B.IRON, { id: 120 }), null); });
test('성능: 생성과 메시', () => {
  const g = makeGenerator(3); let t = performance.now(); const cs = []; for (let z = 0; z < 6; z++) for (let x = 0; x < 6; x++) cs.push(g.chunk(x, z));
  const a = (performance.now() - t) / 36; t = performance.now(); let q = 0;
  for (let z = 1; z < 5; z++) for (let x = 1; x < 5; x++) { const nb = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) nb.push(cs[(z + i) * 6 + x + j]); q += mesh(nb).solid.length / 8; }
  const b = (performance.now() - t) / 16; console.log(`생성 ${a.toFixed(1)}ms, 메시 ${b.toFixed(1)}ms, 청크당 사각형 ${(q / 16) | 0}`); assert.ok(a < 60 && b < 80);
});
