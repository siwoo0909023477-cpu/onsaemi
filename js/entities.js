// 생물, 떨어진 아이템, 입자
(() => {
  const { B, SEA, BLOCKS } = Core, { I } = Items, { moveBox } = Voxel;
  const c = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  // 상자: [중심, 크기, 색, 움직임]. 움직임 leg±: 걷기, head: 끄덕임, glow: 발광. 앞은 -z
  const legs = (x, z, h, w, col) => [[-x, -z, 1], [x, -z, -1], [-x, z, -1], [x, z, 1]].map(([a, b, s]) => [[a, h / 2, b], [w, h, w], col, s]);
  const KINDS = {
    pig: { name: '돼지', hw: 0.42, h: 0.95, hp: 10, speed: 1.3, drops: [[I.MEAT, 1, 3]], model: [...legs(0.2, 0.3, 0.3, 0.16, c('#6b4a52')),
      [[0, 0.55, 0.05], [0.62, 0.54, 0.95], c('#c98a7a')], [[0, 0.84, 0.05], [0.4, 0.06, 0.85], c('#8c5a58')], [[0, 0.62, -0.58], [0.46, 0.42, 0.34], c('#d79a88'), 'head'], [[0, 0.54, -0.79], [0.24, 0.16, 0.1], c('#8c5a58'), 'head'],
      [[-0.27, 0.78, -0.5], [0.1, 0.26, 0.2], c('#8c5a58'), 'head'], [[0.27, 0.78, -0.5], [0.1, 0.26, 0.2], c('#8c5a58'), 'head'], [[-0.15, 0.7, -0.76], [0.07, 0.07, 0.03], c('#241c30'), 'head'], [[0.15, 0.7, -0.76], [0.07, 0.07, 0.03], c('#241c30'), 'head'], [[0, 0.72, 0.58], [0.08, 0.2, 0.1], c('#8c5a58')]] },
    cow: { name: '소', hw: 0.48, h: 1.45, hp: 14, speed: 1.1, drops: [[I.MEAT, 2, 4]], model: [...legs(0.26, 0.42, 0.55, 0.2, c('#4a3040')),
      [[0, 0.88, 0.08], [0.78, 0.72, 1.25], c('#a8583c')], [[0, 0.48, 0.08], [0.84, 0.2, 1.1], c('#c9784f')], [[0, 1.3, -0.3], [0.6, 0.24, 0.5], c('#8c4632')], [[0, 1.12, -0.78], [0.44, 0.46, 0.4], c('#a8583c'), 'head'], [[0, 0.98, -1.0], [0.32, 0.22, 0.12], c('#e8c9a4'), 'head'],
      [[0, 1.36, -0.82], [0.4, 0.12, 0.36], c('#c9784f'), 'head'], [[-0.36, 1.3, -0.74], [0.3, 0.1, 0.1], c('#f3ecdf'), 'head'], [[0.36, 1.3, -0.74], [0.3, 0.1, 0.1], c('#f3ecdf'), 'head'], [[-0.48, 1.44, -0.74], [0.09, 0.24, 0.09], c('#f3ecdf'), 'head'], [[0.48, 1.44, -0.74], [0.09, 0.24, 0.09], c('#f3ecdf'), 'head'],
      [[-0.17, 1.2, -0.99], [0.07, 0.08, 0.03], c('#241c30'), 'head'], [[0.17, 1.2, -0.99], [0.07, 0.08, 0.03], c('#241c30'), 'head']] },
    sheep: { name: '양', hw: 0.44, h: 1.15, hp: 9, speed: 1.2, drops: [[I.WOOL, 1, 3], [I.MEAT, 1, 2]], model: [...legs(0.2, 0.28, 0.4, 0.13, c('#3a3350')),
      [[0, 0.72, 0.05], [0.7, 0.6, 0.9], c('#e4dcf4')], [[-0.2, 0.98, 0.2], [0.42, 0.28, 0.44], c('#f1ebfb')], [[0.2, 0.96, -0.12], [0.42, 0.3, 0.44], c('#d8cdec')], [[0, 0.78, 0.46], [0.5, 0.42, 0.24], c('#f1ebfb')], [[0, 0.86, -0.6], [0.28, 0.4, 0.34], c('#4d4468'), 'head'], [[0, 1.1, -0.55], [0.36, 0.18, 0.32], c('#e4dcf4'), 'head'],
      [[-0.24, 0.94, -0.56], [0.14, 0.24, 0.24], c('#e0a043'), 'head'], [[0.24, 0.94, -0.56], [0.14, 0.24, 0.24], c('#e0a043'), 'head'], [[-0.09, 0.92, -0.78], [0.06, 0.06, 0.03], c('#fff6d0'), 'head'], [[0.09, 0.92, -0.78], [0.06, 0.06, 0.03], c('#fff6d0'), 'head']] },
    // 밤에 나오는 추적자. 다리 없이 흙더미처럼 끌려 다니는 외눈 이끼 덩어리
    husk: { name: '이끼망령', hostile: true, hw: 0.36, h: 1.75, hp: 18, speed: 2.7, drops: [[I.COAL, 0, 2], [I.BERRY, 0, 2]], model: [
      [[0, 0.18, 0], [0.8, 0.36, 0.72], c('#2c2440')], [[0, 0.6, 0], [0.62, 0.56, 0.52], c('#43385c')], [[0, 1.02, -0.06], [0.76, 0.42, 0.56], c('#3d6b5c')], [[0, 1.4, -0.14], [0.54, 0.44, 0.48], c('#352b4d')], [[0, 1.64, -0.1], [0.6, 0.12, 0.54], c('#5f9a72')],
      [[0, 1.42, -0.4], [0.22, 0.22, 0.05], c('#ffb13d'), 'glow'], [[0, 1.42, -0.43], [0.06, 0.16, 0.03], c('#2c1020'), 'glow'], [[-0.46, 0.72, -0.12], [0.16, 0.9, 0.18], c('#3d6b5c'), 1], [[0.46, 0.72, -0.12], [0.16, 0.9, 0.18], c('#3d6b5c'), -1],
      [[-0.22, 1.84, -0.05], [0.07, 0.3, 0.07], c('#694e5f')], [[0.24, 1.8, -0.05], [0.07, 0.22, 0.07], c('#694e5f')], [[-0.32, 1.94, -0.05], [0.2, 0.06, 0.06], c('#694e5f')]] },
  };
  const W = Tex.layer('white'), WT = [W, W, W], R = Math.random;

  class Entities {
    constructor(game, saved) { this.g = game; this.mobs = []; this.drops = []; this.parts = []; this.spawnT = 0; for (const m of saved?.mobs || []) if (KINDS[m.kind]) this.add(m.kind, m.pos, m.hp); for (const d of saved?.drops || []) this.drop(d.id, d.n, d.pos, [0, 0, 0], d.uses); }
    toJSON() { return { mobs: this.mobs.map(({ kind, pos, hp }) => ({ kind, pos: [...pos], hp })), drops: this.drops.map(({ id, n, pos, uses }) => ({ id, n, pos: [...pos], uses })) }; }
    add(kind, pos, hp) { const k = KINDS[kind], m = { kind, k, pos: [...pos], vel: [0, 0, 0], yaw: R() * 6.28, hp: hp ?? k.hp, walk: 0, think: 0, go: false, ground: false, hurt: 0, atk: 0, lit: 1, litT: 0, flee: 0, sayT: 4 + R() * 12 }; this.mobs.push(m); return m; }
    drop(id, n, pos, vel, uses) { if (this.drops.length > 250) this.drops.shift(); this.drops.push({ id, n, uses, pos: [...pos], vel: vel || [(R() - 0.5) * 2, 3, (R() - 0.5) * 2], age: 0, wait: vel ? 1.2 : 0.4 }); }
    burst(pos, color, n = 12, layer = W, spread = 0.8) { for (let i = 0; i < n && this.parts.length < 400; i++) this.parts.push({ p: pos.map((v) => v + (R() - 0.5) * spread), v: [(R() - 0.5) * 3, R() * 3.5, (R() - 0.5) * 3], life: 0.4 + R() * 0.5, s: 0.05 + R() * 0.07, c: color, l: layer }); }
    hit(m, dmg, dir) {
      if (m.hurt > 0) return false; m.hp -= dmg; m.hurt = 0.35; m.vel[0] += dir[0] * 6; m.vel[2] += dir[2] * 6; m.vel[1] = 4.5; m.flee = m.k.hostile ? 0 : 5; m.think = 0; this.g.audio.play('mob', m.k.hostile ? 0.6 : 1.4);
      if (m.hp <= 0) { this.mobs.splice(this.mobs.indexOf(m), 1); const mid = [m.pos[0], m.pos[1] + 0.6, m.pos[2]]; this.burst(mid, m.k.model[4][2], 24); if (this.g.survival) for (const [id, a, b] of m.k.drops) { const n = a + ((R() * (b - a + 1)) | 0); if (n) this.drop(id, n, mid); } }
      return true;
    }
    pick(o, d, max) { // 시선에 닿는 생물
      let best = null;
      for (const m of this.mobs) { let a = 0, b = max; const lo = [m.pos[0] - m.k.hw, m.pos[1], m.pos[2] - m.k.hw], hi = [m.pos[0] + m.k.hw, m.pos[1] + m.k.h, m.pos[2] + m.k.hw];
        for (let i = 0; i < 3; i++) { const p = (lo[i] - o[i]) / (d[i] || 1e-9), q = (hi[i] - o[i]) / (d[i] || 1e-9); a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
        if (a <= b && (!best || a < best.dist)) best = { m, dist: a }; }
      return best;
    }
    lampNear(x, y, z) { for (let a = -6; a <= 6; a++) for (let b = -3; b <= 3; b++) for (let d = -6; d <= 6; d++) if (this.g.world.get(x + a, y + b, z + d) === B.LAMP) return true; return false; }
    trySpawn(near = 18) {
      const g = this.g, w = g.world, p = g.player.pos, a = R() * 6.283, r = near + R() * 22, x = Math.floor(p[0] + Math.cos(a) * r), z = Math.floor(p[2] + Math.sin(a) * r); if (!w.ready(x, z)) return;
      const calm = this.mobs.filter((m) => !m.k.hostile).length, foes = this.mobs.length - calm, y = w.topSolid(x, z);
      if (calm < 10 && w.get(x, y, z) === B.TURF && R() < 0.5) { const kind = ['pig', 'cow', 'sheep'][(R() * 3) | 0]; for (let i = 0; i < 2; i++) this.add(kind, [x + 0.5, y + 1.01, z + 0.5]); return; }
      if (!g.survival || !g.difficulty || foes >= [0, 3, 5, 8][g.difficulty]) return;
      if (!w.skyOpen(Math.floor(p[0]), p[1] + 1, Math.floor(p[2]))) for (let q = Math.floor(p[1]) + 5; q > p[1] - 6; q--) if (q > 2 && w.solid(x, q - 1, z) && !w.solid(x, q, z) && !w.solid(x, q + 1, z) && w.get(x, q, z) !== B.WATER && q < y && !this.lampNear(x, q, z)) return void this.add('husk', [x + 0.5, q + 0.01, z + 0.5]);
      if (g.env.day < 0.25 && y > SEA && !this.lampNear(x, y + 1, z)) this.add('husk', [x + 0.5, y + 1.01, z + 0.5]);
    }
    update(dt) {
      const g = this.g, w = g.world, P = g.player; this.spawnT += dt; if (this.spawnT > 2) { this.spawnT = 0; this.trySpawn(); }
      for (const m of [...this.mobs]) {
        const dx = P.pos[0] - m.pos[0], dz = P.pos[2] - m.pos[2], dist = Math.hypot(dx, dz), dy = P.pos[1] - m.pos[1];
        if (dist > 90 || m.pos[1] < -5 || (m.k.hostile && (!g.difficulty || !g.survival))) { this.mobs.splice(this.mobs.indexOf(m), 1); continue; }
        if (!w.ready(m.pos[0], m.pos[2])) continue;
        m.hurt = Math.max(0, m.hurt - dt); m.atk -= dt; m.think -= dt; m.flee -= dt; m.litT -= dt; m.sayT -= dt;
        const fx = Math.floor(m.pos[0]), fy = Math.floor(m.pos[1] + 0.4), fz = Math.floor(m.pos[2]), wet = w.get(fx, fy, fz) === B.WATER;
        if (m.litT < 0) { m.litT = 0.5; m.open = w.skyOpen(fx, fy, fz); m.lit = m.open ? 1 : 0.35; if (m.k.hostile && m.open && g.env.day > 0.55) { m.hp -= 3; this.burst([m.pos[0], m.pos[1] + 1, m.pos[2]], c('#a7e08c'), 6); if (m.hp <= 0) { this.mobs.splice(this.mobs.indexOf(m), 1); continue; } } }
        if (m.sayT < 0) { m.sayT = 7 + R() * 14; if (dist < 18) g.audio.play('mob', (m.k.hostile ? 0.5 : { pig: 1.3, cow: 0.75, sheep: 1.1 }[m.kind]), 1 - dist / 20); }
        let sp = m.k.speed; const chase = m.k.hostile && dist < 22 && Math.abs(dy) < 9 && !P.dead;
        if (chase) { m.go = dist > 0.7; m.yaw = Math.atan2(-dx, -dz); if (dist < 1.25 && Math.abs(dy) < 1.6 && m.atk <= 0) { m.atk = 1.1; g.hurt([0, 2, 3, 5][g.difficulty], [dx / (dist || 1), 0, dz / (dist || 1)], '이끼망령에게 당했습니다'); } }
        else if (m.flee > 0) { sp *= 2.2; m.go = true; if (m.think <= 0) { m.think = 1; m.yaw = Math.atan2(dx, dz) + (R() - 0.5); } }
        else if (m.think <= 0) { m.think = 2 + R() * 4; m.go = R() < 0.55; m.yaw += (R() - 0.5) * 3; }
        if (m.go && m.ground && !chase) { const ax = Math.floor(m.pos[0] - Math.sin(m.yaw) * 0.9), az = Math.floor(m.pos[2] - Math.cos(m.yaw) * 0.9); let q = 0; while (q < 4 && !w.solid(ax, fy - 1 - q, az)) q++; if (q > 2 || w.get(ax, fy - 1, az) === B.WATER) { m.yaw += 2 + R(); m.think = 1; } }
        const k = Math.min(1, dt * (m.ground ? 10 : 2.5)), tv = m.go ? sp : 0; m.vel[0] += (-Math.sin(m.yaw) * tv - m.vel[0]) * k; m.vel[2] += (-Math.cos(m.yaw) * tv - m.vel[2]) * k; m.vel[1] = wet ? Math.min(2.2, m.vel[1] + 14 * dt) : Math.max(-40, m.vel[1] - 26 * dt);
        for (const o of this.mobs) if (o !== m) { const a = m.pos[0] - o.pos[0], b = m.pos[2] - o.pos[2], d = Math.hypot(a, b); if (d < 0.8 && d > 1e-3 && Math.abs(m.pos[1] - o.pos[1]) < 1) { m.vel[0] += a / d * dt * 12; m.vel[2] += b / d * dt * 12; } }
        const hit = moveBox(w, m.pos, m.k.hw, m.k.h, m.vel.map((v) => v * dt)); m.ground = hit[1] < 0; if (hit[1]) m.vel[1] = 0; if ((hit[0] || hit[2]) && m.go) { if (m.ground) m.vel[1] = 8.3; else if (wet) m.vel[1] = 5; if (!chase && R() < dt * 2) m.yaw += 1.5; }
        m.walk += Math.hypot(m.vel[0], m.vel[2]) * dt * 4.5;
      }
      this.drops = this.drops.filter((d) => {
        d.age += dt; d.wait -= dt; if (d.age > 300 || d.pos[1] < -10) return false; if (!w.ready(d.pos[0], d.pos[2])) return true;
        const t = [P.pos[0] - d.pos[0], P.pos[1] + 0.7 - d.pos[1], P.pos[2] - d.pos[2]], l = Math.hypot(...t);
        if (d.wait < 0 && l < 1.9 && !P.dead) { if (l < 0.75) { const left = g.inv.add(d.id, d.n, d.uses); if (left < d.n) g.audio.play('pick'); d.n = left; if (!left) return false; d.wait = 1; } else for (let i = 0; i < 3; i++) d.vel[i] = t[i] / l * 7; }
        const wet = w.get(Math.floor(d.pos[0]), Math.floor(d.pos[1]), Math.floor(d.pos[2])) === B.WATER; d.vel[1] = wet ? 1 : Math.max(-30, d.vel[1] - 20 * dt); const h = moveBox(w, d.pos, 0.12, 0.24, d.vel.map((v) => v * dt)); if (h[1]) { d.vel[1] = 0; d.vel[0] *= 0.8; d.vel[2] *= 0.8; } return true;
      });
      this.parts = this.parts.filter((q) => { q.life -= dt; q.v[1] -= 12 * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; return q.life > 0; });
    }
    draw(b, clock) {
      for (const m of this.mobs) { const s = Math.sin(m.yaw), k = Math.cos(m.yaw), sw = Math.sin(m.walk) * Math.min(0.7, Math.hypot(m.vel[0], m.vel[2]) * 0.4), red = m.hurt > 0.1;
        for (const [o, sz, col, an] of m.k.model) { const top = o[1] + sz[1] / 2, ang = typeof an === 'number' ? an * sw : 0, bob = an === 'head' ? Math.sin(clock * 1.6 + m.sayT) * 0.02 : 0, ca = Math.cos(ang), sa = Math.sin(ang);
          b.box(o, sz, WT, red ? [1, 0.35, 0.3] : col, an === 'glow' ? 2 : m.lit, ([x, y, z]) => { if (ang) { const Y = y - top, Z = z - o[2]; y = top + Y * ca - Z * sa; z = o[2] + Y * sa + Z * ca; } return [m.pos[0] + x * k + z * s, m.pos[1] + y + bob, m.pos[2] - x * s + z * k]; }); } }
      for (const d of this.drops) { const y = d.pos[1] + 0.2 + Math.sin(clock * 2.5 + d.pos[0]) * 0.05, a = clock * 1.5, k = Math.cos(a), s = Math.sin(a); itemModel(b, d.id, 0.28, 0.9, ([x, q, z]) => [d.pos[0] + x * k + z * s, y + q, d.pos[2] - x * s + z * k]); }
      for (const q of this.parts) b.box(q.p, [q.s, q.s, q.s], [q.l, q.l, q.l], q.c, 0.9);
    }
  }
  function itemModel(b, id, size, lit, xf) {
    const it = Items.ITEMS.get(id), bl = it.block && BLOCKS[id];
    if (bl && !bl.cross) return b.box([0, 0, 0], [size, size, size], bl.tex, [1, 1, 1], bl.light ? 2 : lit, xf);
    const l = bl ? bl.tex[0] : Tex.layer(it.icon), h = size * 0.7; for (const z of [-0.02, 0, 0.02]) b.quad(xf([-h, -h, z * size * 4]), xf([h, -h, z * size * 4]), xf([h, h, z * size * 4]), xf([-h, h, z * size * 4]), l, [1, 1, 1], z ? 0.85 : 1, lit);
  }
  globalThis.Ents = { Entities, KINDS, itemModel };
})();
