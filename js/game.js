(() => {
  const { B, BLOCKS, CROSS, SEA, H } = Core, { ITEMS, Inventory, dropOf, mineTime } = Items, { World, Pool, raycast, moveBox, boxHits } = Voxel, $ = (s) => document.querySelector(s);
  const HW = 0.3, TALL = 1.8, LOW = 1.5, DAY = 600, REACH = 5;
  class Game {
    constructor() {
      this.set = Store.settings(); this.audio = new GameAudio(); this.audio.setVolume(this.set.volume); this.r = new Gfx.Renderer($('#view')); this.pool = new Pool(); this.keys = new Set(); this.mouse = {}; this.clock = 0; this.fps = 0; this.fa = [0, 0]; this.last = 0; this.env = Gfx.Renderer.env(0.1);
      this.ui = new UI(this); this.bind(); this.menu(); requestAnimationFrame((t) => this.frame(t));
    }
    get survival() { return this.meta?.mode === 'survival'; } get difficulty() { return this.meta?.difficulty ?? 0; } get playing() { return this.state === 'play'; }
    menu() { this.world?.dispose(); this.meta = this.ents = this.inv = this.player = this.target = null; this.state = 'menu'; this.time = 0.07; $('#hud').hidden = true; this.world = new World({ seed: '온새미', size: 512 }, this.pool, this.r); const p = this.world.findSpawn(); this.orbit = [p[0], p[1] + 15, p[2]]; this.ui.show('main'); }
    create(o) { return this.begin({ id: Date.now().toString(36) + ((Math.random() * 1e6) | 0).toString(36), played: Date.now(), ...o }, null); }
    async open(meta) { this.ui.show('loading'); try { const d = await Store.load(meta.id); if (!d) throw new Error('월드 데이터가 없습니다'); this.begin(meta, d); } catch (e) { this.ui.show('message', '월드를 열지 못했습니다: ' + e.message); } }
    begin(meta, d) {
      this.world?.dispose(); this.meta = meta; this.world = new World({ seed: meta.seed, size: meta.size, edits: d?.edits }, this.pool, this.r); this.spawn = d?.spawn || this.world.findSpawn(); this.time = d?.time ?? 0.06; this.inv = new Inventory(d?.inv); this.sel = d?.sel || 0;
      this.player = { pos: [...this.spawn], vel: [0, 0, 0], yaw: 0, pitch: 0, hp: 20, food: 20, air: 12, fly: false, ...d?.player, ground: false, peak: null, dead: false, eye: 1.62, bob: 0, tired: 0, heal: 0, starve: 0, hurtT: 0 };
      if (this.player.hp <= 0) { this.player.hp = this.player.food = 20; this.player.pos = [...this.spawn]; }
      if (!d && meta.mode === 'creative') [1, 3, 15, 6, 7, 8, 16, 4, 18].forEach((id, i) => { this.inv.slots[i] = this.inv.make(id, 64); });
      this.ents = new Ents.Entities(this, d?.ents); this.fresh = !d; this.mine = null; this.useT = this.hitT = this.swing = this.stepD = 0; this.saveT = 0; this.state = 'loading'; this.ui.hk = this.ui.bk = null; this.ui.show('loading');
    }
    async save() {
      if (!this.meta || this.state === 'loading') return; const { pos, vel, yaw, pitch, hp, food, air, fly } = this.player; this.meta.played = Date.now(); this.saveT = 0; const inv = this.inv.slots.map((s) => s && { ...s });
      try { await Store.save({ ...this.meta }, { edits: this.world.edits, spawn: this.spawn, time: this.time, inv, sel: this.sel, player: { pos: [...pos], vel: [...vel], yaw, pitch, hp, food, air, fly }, ents: this.ents.toJSON() }); return true; } catch (e) { this.toast('저장하지 못했습니다: ' + e.message); return false; }
    }
    async quit() { this.stow(); if (await this.save() === false) return; this.menu(); }
    async exit() { await this.save(); window.close(); setTimeout(() => this.ui.show('message', '안전하게 저장했습니다. 이 탭을 닫아 주세요.'), 200); }
    applySettings() { this.audio.setVolume(this.set.volume); }
    fullscreen(on) { if (on) document.documentElement.requestFullscreen().then(() => navigator.keyboard?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'])).catch(() => this.toast('전체 화면을 쓸 수 없습니다')); else if (document.fullscreenElement) document.exitFullscreen(); }
    async resume() { this.audio.start(); try { await $('#view').requestPointerLock(); } catch { if (this.state === 'play' || !this.meta) return; if (this.free || this.ui.name === 'ready') { this.free = true; this.enter(); this.toast('마우스 잠금 없이 플레이합니다. 화면 가장자리로 가면 계속 돌아갑니다'); } else this.ui.show('ready'); } }
    enter() { this.stow(); this.state = 'play'; this.ui.show(null); }
    stow() { const c = this.inv?.cursor; if (c) { const left = this.inv.add(c.id, c.n, c.uses); if (left) this.throwItem({ ...c, n: left }); this.inv.cursor = null; } }
    bag() { this.state = 'bag'; this.release(); this.ui.show('bag'); document.exitPointerLock(); }
    release() { this.keys.clear(); this.mouse = {}; this.mine = null; }
    pause() { if (this.state !== 'play') return; this.state = 'pause'; this.release(); this.ui.show('pause'); this.save(); }
    toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), 1800); }
    bind() {
      const v = $('#view');
      document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === v) { this.free = false; if (this.player && this.meta) this.enter(); } else this.pause(); });
      document.addEventListener('mousemove', (e) => { if (!this.playing) return; const p = this.player, k = 0.0022 * this.set.sens; p.yaw -= e.movementX * k; p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - e.movementY * k)); });
      document.addEventListener('mousedown', (e) => { if (!this.playing) return; e.preventDefault(); this.mouse[e.button] = true; if (e.button === 0) this.attack(); if (e.button === 2) { this.useT = 0; this.use(); } }); document.addEventListener('mouseup', (e) => { this.mouse[e.button] = false; if (e.button === 0) this.mine = null; });
      document.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('wheel', (e) => { if (this.playing) this.pickSlot((this.sel + Math.sign(e.deltaY) + 9) % 9); }, { passive: true });
      document.addEventListener('keydown', (e) => {
        if (this.state === 'bag' && (e.code === 'KeyE' || e.code === 'Escape')) { e.preventDefault(); return void this.resume(); } if (!this.playing) return; if (e.code !== 'F11' && e.code !== 'F12') e.preventDefault(); if (e.repeat) return; if (e.code === 'Escape' && this.free) return void this.pause(); this.keys.add(e.code);
        if (/^Digit[1-9]$/.test(e.code)) this.pickSlot(+e.code[5] - 1); if (e.code === 'KeyE') this.bag(); if (e.code === 'KeyQ') { const s = this.inv.take(this.sel, 1); if (s) this.throwItem(s); }
        if (e.code === 'Space' && !this.survival) { const n = performance.now(); if (n - (this.tap || 0) < 280) { this.player.fly = !this.player.fly; this.player.vel[1] = 0; this.tap = 0; } else this.tap = n; }
      });
      document.addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.mouse = {}; }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); }); addEventListener('beforeunload', (e) => { if (this.playing) { this.save(); e.preventDefault(); } });
      v.addEventListener('webglcontextlost', () => this.save());
    }
    pickSlot(i) { this.sel = i; this.mine = null; const s = this.inv.slots[i]; if (s) this.toast(ITEMS.get(s.id).name); }
    get eye() { const p = this.player; return [p.pos[0], p.pos[1] + p.eye, p.pos[2]]; }
    get dir() { const { yaw, pitch } = this.player, c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; }
    throwItem(s) { const d = this.dir; this.ents.drop(s.id, s.n, this.eye, [d[0] * 6, d[1] * 6 + 1.5, d[2] * 6], s.uses); }
    attack() { this.swing = 1; const t = this.ents.pick(this.eye, this.dir, 3.4), h = raycast(this.world, this.eye, this.dir, 3.4); if (!t || (h && h.dist < t.dist) || this.hitT > 0) return; const s = this.inv.slots[this.sel], it = s && ITEMS.get(s.id); this.hitT = 0.4; if (this.ents.hit(t.m, this.survival ? it?.dmg || 1 : 99, this.dir) && it?.uses && this.survival && this.inv.wear(this.sel)) this.broke(); }
    broke() { this.audio.play('break'); this.toast('도구가 부서졌습니다'); }
    placeAt(h) { // 놓을 칸, 없으면 null
      const s = this.inv.slots[this.sel], it = s && ITEMS.get(s.id); if (!it?.block || !h) return null; const q = CROSS[h.b] ? [h.x, h.y, h.z] : [h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]], w = this.world, old = w.get(...q);
      if (q[1] < 1 || q[1] >= H || !w.ready(q[0], q[2]) || (old && old !== B.WATER && !CROSS[old]) || old === it.block) return null; if (CROSS[it.block] && !w.solid(q[0], q[1] - 1, q[2])) return null;
      const over = (p, hw, ht) => p[0] + hw > q[0] && p[0] - hw < q[0] + 1 && p[2] + hw > q[2] && p[2] - hw < q[2] + 1 && p[1] + ht > q[1] && p[1] < q[1] + 1; if (BLOCKS[it.block].solid && (over(this.player.pos, HW, this.player.tall || TALL) || this.ents.mobs.some((m) => over(m.pos, m.k.hw, m.k.h)))) return null; return q;
    }
    use() {
      const s = this.inv.slots[this.sel], it = s && ITEMS.get(s.id), p = this.player; if (!it) return;
      if (it.food != null) { this.useT = 0.7; if (!this.survival || (it.heal ? p.hp >= 20 && p.food >= 20 : p.food >= 20)) return; p.food = Math.min(20, p.food + it.food); p.hp = Math.min(20, p.hp + (it.heal || 0)); this.inv.take(this.sel, 1); this.audio.play('eat'); this.swing = 1; return; }
      const q = this.placeAt(this.target); if (!q) return; this.useT = this.survival ? 0.24 : 0.16; if (!this.world.change(...q, it.block)) return; if (this.survival) this.inv.take(this.sel, 1); this.swing = 1; this.audio.block(BLOCKS[it.block].sound); this.ents.burst(q.map((v) => v + 0.5), [1, 1, 1], 6, BLOCKS[it.block].tex[1], 1.1); this.target = raycast(this.world, this.eye, this.dir, REACH);
    }
    breakBlock(h) { const s = this.inv.slots[this.sel], d = dropOf(h.b, s), at = [h.x + 0.5, h.y + 0.5, h.z + 0.5]; if (!this.world.change(h.x, h.y, h.z, 0)) return; this.audio.block(BLOCKS[h.b].sound, 1.2); this.ents.burst(at, [1, 1, 1], 16, BLOCKS[h.b].tex[1]); if (this.survival) { if (d) this.ents.drop(...d, at); else if (BLOCKS[h.b].tier) this.toast('더 좋은 곡괭이가 필요합니다'); this.player.tired += 0.02; if (s?.uses && this.inv.wear(this.sel)) this.broke(); } }
    hurt(n, dir, why) { const p = this.player; if (!this.survival || p.dead || p.hurtT > 0 || n <= 0) return; p.hp -= n; p.hurtT = 0.5; this.audio.play('hurt'); if (dir) { p.vel[0] += dir[0] * 7; p.vel[2] += dir[2] * 7; p.vel[1] = Math.max(p.vel[1], 4); } if (p.hp <= 0) { p.hp = 0; p.dead = true; this.stow(); this.inv.slots.forEach((s, i) => { if (s) { this.ents.drop(s.id, s.n, this.eye, null, s.uses); this.inv.slots[i] = null; } }); this.inv.rev++; this.state = 'dead'; this.release(); this.ui.show('death', why); document.exitPointerLock(); this.save(); } }
    respawn() { Object.assign(this.player, { pos: [...this.spawn], vel: [0, 0, 0], hp: 20, food: 20, air: 12, dead: false, peak: null }); this.fresh = false; this.state = 'loading'; this.ui.show('loading'); }
    settle() { const p = this.player; while (p.pos[1] < H && boxHits(this.world, p.pos, HW, TALL)) p.pos[1] = Math.floor(p.pos[1]) + 1; }
    move(dt) {
      const p = this.player, w = this.world, K = this.keys, at = (y) => w.get(Math.floor(p.pos[0]), Math.floor(p.pos[1] + y), Math.floor(p.pos[2])), wet = at(0.5) === B.WATER, head = at(p.eye) === B.WATER; let duck = (K.has('ControlLeft') || K.has('ControlRight') || K.has('KeyC')) && !p.fly; if (!duck && p.tall === LOW && boxHits(w, p.pos, HW, TALL)) duck = true; p.tall = duck ? LOW : TALL; p.eye += ((duck ? 1.32 : 1.62) - p.eye) * Math.min(1, dt * 14);
      let x = K.has('KeyD') - K.has('KeyA'), z = K.has('KeyS') - K.has('KeyW'); const l = Math.hypot(x, z) || 1, run = (K.has('ShiftLeft') || K.has('ShiftRight')) && z < 0 && !duck && (!this.survival || p.food > 4), sp = p.fly ? (run ? 20 : 10) : wet ? 2.8 : duck ? 1.6 : run ? 6.6 : 4.4, s = Math.sin(p.yaw), c = Math.cos(p.yaw), tx = (x * c + z * s) / l * sp, tz = (-x * s + z * c) / l * sp, k = Math.min(1, dt * (p.fly ? 8 : p.ground ? 14 : wet ? 6 : 3.5)); p.vel[0] += (tx - p.vel[0]) * k; p.vel[2] += (tz - p.vel[2]) * k; p.run = run && (x || z);
      let dy; if (p.fly) { const v = (K.has('Space') - (K.has('ControlLeft') || K.has('KeyC'))) * 9; p.vel[1] += (v - p.vel[1]) * Math.min(1, dt * 10); dy = p.vel[1] * dt; } else if (wet) { p.vel[1] += ((K.has('Space') ? 3.4 : duck ? -3.5 : -1.4) - p.vel[1]) * Math.min(1, dt * 5); dy = p.vel[1] * dt; } else { if (K.has('Space') && p.ground) { p.vel[1] = 8.3; p.tired += run ? 0.03 : 0.01; } dy = p.vel[1] * dt - 13 * dt * dt; p.vel[1] = Math.max(-55, p.vel[1] - 26 * dt); }
      const d = [p.vel[0] * dt, dy, p.vel[2] * dt]; if (duck && p.ground) for (const a of [0, 2]) { const q = [...p.pos]; q[a] += d[a]; q[1] -= 0.6; if (!boxHits(w, q, HW, 0.5)) { d[a] = 0; p.vel[a] = 0; } }
      const was = p.ground, y0 = p.pos[1], ox = p.pos[0], oz = p.pos[2], hit = moveBox(w, p.pos, HW, p.tall, d); p.ground = hit[1] < 0; for (const a of [0, 1, 2]) if (hit[a]) p.vel[a] = 0; if (wet && (hit[0] || hit[2]) && K.has('Space')) p.vel[1] = 6.5; if (p.fly && p.ground) p.fly = false;
      if (wet && !p.wet && p.peak - p.pos[1] > 1.5) this.audio.play('splash'); p.wet = wet; if (wet || p.fly) p.peak = p.pos[1]; else if (p.ground) { const f = (p.peak ?? p.pos[1]) - p.pos[1]; p.peak = p.pos[1]; if (f > 3.3) this.hurt(Math.floor(f - 2.3), null, '높은 곳에서 떨어졌습니다'); } else p.peak = Math.max(p.peak ?? y0, y0, p.pos[1]);
      const m = Math.hypot(p.pos[0] - ox, p.pos[2] - oz); if (p.ground) { p.bob += m * 1.7; this.stepD += m; if (this.stepD > 2.1) { this.stepD = 0; const b = at(-0.1); if (b) this.audio.block(BLOCKS[b].sound, duck ? 0.08 : 0.25); } }
      if (this.survival) { p.tired += dt * (this.difficulty ? 0.022 + (p.run ? 0.07 : 0) : 0); if (p.tired > 1) { p.tired -= 1; p.food = Math.max(0, p.food - 1); } if (p.food >= 15 && p.hp < 20) { p.heal += dt; if (p.heal > 2.5) { p.heal = 0; p.hp = Math.min(20, p.hp + 1); p.tired += 0.35; } } if (p.food <= 0) { p.starve += dt; if (p.starve > 4) { p.starve = 0; if (p.hp > [20, 8, 2, 0][this.difficulty]) this.hurt(1, null, '굶주림을 이기지 못했습니다'); } } if (head) { p.air -= dt; if (p.air < 0) { p.air = 1; this.hurt(2, null, '숨이 막혔습니다'); } } else p.air = Math.min(12, p.air + dt * 5); } p.head = head;
    }
    tick(dt) {
      const p = this.player; if (this.free && this.playing) { const x = this.ui.mx / innerWidth; if (x < 0.06) p.yaw += dt * 2; else if (x > 0.94) p.yaw -= dt * 2; } for (let t = dt; t > 1e-6 && !p.dead; t -= 1 / 60) this.move(Math.min(t, 1 / 60)); p.hurtT -= dt; this.useT -= dt; this.hitT -= dt; this.time = (this.time + dt / DAY) % 1; this.ents.update(dt); this.world.tickFluid(dt); this.audio.music(dt, this.env.day); if (p.dead) return; this.target = raycast(this.world, this.eye, this.dir, REACH); const h = this.target;
      if (this.mouse[0] && h && this.hitT <= 0 && BLOCKS[h.b].hardness < Infinity) { const same = this.mine && this.mine.x === h.x && this.mine.y === h.y && this.mine.z === h.z; if (!same) this.mine = { x: h.x, y: h.y, z: h.z, t: 0, s: 0 }; const m = this.mine, need = this.survival ? mineTime(h.b, this.inv.slots[this.sel]) : 0.12; m.t += dt; m.s -= dt; m.f = m.t / need; if (this.swing <= 0) this.swing = 1; if (m.s < 0) { m.s = 0.24; if (this.survival) { this.audio.block(BLOCKS[h.b].sound, 0.4); this.ents.burst([h.x + 0.5 + h.n[0] * 0.5, h.y + 0.5 + h.n[1] * 0.5, h.z + 0.5 + h.n[2] * 0.5], [1, 1, 1], 2, BLOCKS[h.b].tex[1], 0.5); } } if (m.f >= 1) { this.breakBlock(h); this.mine = null; } } else this.mine = null;
      if (this.mouse[2] && this.useT <= 0) this.use(); if ((this.saveT += dt) > 20) this.save();
    }
    outline(b, q, col, t = 0.012) { const e = 0.003; for (let a = 0; a < 3; a++) for (const i of [0, 1]) for (const j of [0, 1]) { const c = [0, 0, 0], s = [t, t, t], u = (a + 1) % 3, v = (a + 2) % 3; s[a] = 1 + e * 2; c[a] = q[a] + 0.5; c[u] = q[u] + (i ? 1 + e : -e); c[v] = q[v] + (j ? 1 + e : -e); const l = Tex.layer('white'); b.box(c, s, [l, l, l], col, 2); } }
    // 장갑 낀 손: 팔꿈치 아래만 보이고, 손목을 축으로 짧게 휘두른다. 앞은 -z
    drawHand(dt) {
      const b = this.r.hand; b.reset(); if (!this.player || !this.inv || this.state === 'loading' || this.player.dead) return;
      this.swing = Math.max(0, this.swing - dt * 4.2);
      const p = this.player, s = this.inv.slots[this.sel], it = s && ITEMS.get(s.id), l = this.lit || 1, w = Tex.layer('white'), W = [w, w, w], t = 1 - this.swing;
      const k = this.swing > 0 ? (t < 0.3 ? Math.sin(t / 0.3 * Math.PI / 2) : Math.cos((t - 0.3) / 0.7 * Math.PI / 2)) : 0; // 빠르게 내리치고 천천히 돌아온다
      const ox = 0.4 + Math.sin(p.bob) * 0.012 - k * 0.1, oy = -0.36 - Math.abs(Math.cos(p.bob)) * 0.012 + k * 0.05, oz = -0.8 - k * 0.1;
      const turn = (pitch, yaw) => { const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw); return ([x, y, z]) => { const Y = y * cp - z * sp, Z = y * sp + z * cp; return [ox + x * cy + Z * sy, oy + Y, oz - x * sy + Z * cy]; }; };
      const arm = turn(0.62 - k * 0.12, 0.5), hand = turn(0.35 - k * 0.75, 0.42), glove = [0.88, 0.5, 0.42], dark = [0.68, 0.34, 0.34], box = (c, z, col, f, g = l) => b.box(c, z, W, col, g, f);
      box([0, -0.01, 0.3], [0.085, 0.08, 0.42], [0.36, 0.3, 0.56], arm); box([0, 0, 0.085], [0.115, 0.105, 0.05], [0.93, 0.87, 0.74], arm); box([0, 0.056, 0.085], [0.035, 0.012, 0.03], [0.5, 0.95, 0.75], arm, 2);
      box([0, 0, -0.01], [0.115, 0.06, 0.12], glove, hand);
      const grip = !!s; // 물건을 들면 손가락을 말아 쥔다
      for (let i = 0; i < 4; i++) { const x = -0.044 + i * 0.0293, n = [0.052, 0.062, 0.058, 0.044][i]; box([x, 0.004, -0.07 - n / 2], [0.025, 0.036, n], glove, hand); if (grip) box([x, 0.036, -0.075 - n], [0.025, 0.05, 0.026], dark, hand); else box([x, -0.012, -0.08 - n], [0.024, 0.034, 0.03], dark, hand); }
      box([-0.072, 0.012, -0.035], [0.032, 0.036, 0.075], dark, hand); if (grip) box([-0.062, 0.04, -0.075], [0.03, 0.045, 0.028], glove, hand);
      if (!s) return; const tool = !!it.tool, flat = !it.block || CROSS[it.block], r = tool ? 0.2 : flat ? -0.35 : 0.5, cr = Math.cos(r), sr = Math.sin(r);
      Ents.itemModel(b, s.id, tool ? 0.44 : flat ? 0.26 : 0.17, l, ([x, y, z]) => { const X = x * cr + z * sr, Z = (-x * sr + z * cr) * (flat && !tool ? 0.3 : 1); return hand(tool ? [X * 0.35 + 0.0, y + 0.17, Z * 0.35 - x * 0.75 - 0.2] : [X, y + (flat ? 0.12 : 0.115), Z - 0.07]); });
    }
    frame(now) {
      requestAnimationFrame((t) => this.frame(t)); const raw = (now - this.last) / 1000, dt = Math.min(0.1, Math.max(0, raw)); this.last = now; this.clock += dt; this.fa[0]++; this.fa[1] += raw; if (this.fa[1] >= 0.5) { this.fps = Math.round(this.fa[0] / this.fa[1]); this.fa = [0, 0]; }
      const p = this.player, S = this.set, live = !!this.meta; let cam;
      if (!live) { const a = this.clock * 0.03, o = this.orbit; this.world.update(o[0], o[2], 7); cam = { pos: [o[0] + Math.sin(a) * 30, o[1] + 6, o[2] + Math.cos(a) * 30], yaw: a - 0.35, pitch: -0.24, fov: 65 }; }
      else { this.world.update(p.pos[0], p.pos[2], S.rd); if (this.state === 'loading') { const v = this.world.progress(p.pos[0], p.pos[2], 2); this.ui.progress(v); if (v >= 1) { this.settle(); if (this.fresh) for (let i = 0; i < 30; i++) this.ents.trySpawn(10); this.state = 'pause'; $('#hud').hidden = false; this.resume(); } } else if (this.state === 'play' || this.state === 'bag' || this.state === 'dead') this.tick(dt); const e = this.eye; cam = { pos: [e[0], e[1] + Math.abs(Math.sin(p.bob)) * 0.035, e[2]], yaw: p.yaw, pitch: p.pitch, fov: S.fov + (p.run ? 5 : 0) }; this.lit = this.world.skyOpen(Math.floor(e[0]), e[1], Math.floor(e[2])) ? 1 : 0.4; }
      this.env = Gfx.Renderer.env(this.time); const b = this.r.batch; b.reset(); if (live && this.state !== 'loading') { this.ents.draw(b, this.clock); const h = this.target; if (h && this.playing) { this.outline(b, [h.x, h.y, h.z], [0.1, 0.08, 0.16]); const q = this.placeAt(h); if (q) this.outline(b, q, [0.5, 0.95, 0.75], 0.008); if (this.mine?.f) { const l = Tex.layer('crack' + Math.min(3, Math.floor(this.mine.f * 4))); b.box([h.x + 0.5, h.y + 0.5, h.z + 0.5], [1.006, 1.006, 1.006], [l, l, l], [1, 1, 1], 0.6); } } } this.drawHand(dt);
      this.r.resize([0.7, 1, Math.min(2, devicePixelRatio)][S.quality]); this.r.render({ cam, time: this.time, clock: this.clock, rd: live ? S.rd : 7, quality: S.quality, under: live && p.head });
      if (live) { this.ui.hud(); $('#flash').style.opacity = Math.max(0, p.hurtT); const mins = ((this.time * 24 + 6) % 24); $('#info').textContent = `FPS ${this.fps}\nX ${p.pos[0].toFixed(1)}  Y ${p.pos[1].toFixed(1)}  Z ${p.pos[2].toFixed(1)}\n${String(mins | 0).padStart(2, '0')}:${String((mins % 1 * 60) | 0).padStart(2, '0')}`; }
    }
  }
  try { globalThis.game = new Game(); } catch (e) { console.error(e); $('#ui').textContent = '게임을 시작하지 못했습니다: ' + e.message; }
})();
