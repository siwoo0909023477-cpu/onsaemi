// 메뉴, 설정, 인벤토리, 상태 표시
(() => {
  const { ITEMS, RECIPES } = Items, $ = (s) => document.querySelector(s);
  const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) if (k in e) e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter((x) => x != null)); return e; };
  const MODES = { survival: '서바이벌', creative: '크리에이티브' }, DIFF = ['평화로움', '쉬움', '보통', '어려움'], SIZES = { 256: '작음 (256)', 512: '보통 (512)', 1024: '큼 (1024)' };
  class UI {
    constructor(g) {
      this.g = g; this.root = $('#ui'); this.name = null; this.hot = [];
      for (let i = 0; i < 9; i++) { const s = el('div', { className: 'slot' }); $('#hot').append(s); this.hot.push(s); }
      for (const id of ['hp', 'food']) for (let i = 0; i < 10; i++) $('#' + id).append(el('i'));
      addEventListener('pointermove', (e) => { this.mx = e.clientX; this.my = e.clientY; const s = `left:${this.mx}px;top:${this.my}px`; $('#cursor').style.cssText = s; const t = e.target.closest?.('[data-tip]'), tip = $('#tip'); tip.style.cssText = t && !g.inv?.cursor ? `display:block;left:${this.mx + 14}px;top:${this.my + 14}px` : ''; if (t) tip.textContent = t.dataset.tip; });
      addEventListener('pointerup', (e) => this.up(e));
    }
    show(name, ...a) { this.name = name; this.drag = null; $('#tip').style.cssText = ''; this.root.replaceChildren(); if (name) { this.root.append(this[name](...a)); this.root.querySelector('[data-focus]')?.focus(); } this.cursor(); }
    btn(text, fn, cls = '') { return el('button', { className: 'btn ' + cls, type: 'button', onclick: (e) => { this.g.audio.start(); this.g.audio.play('click'); fn(e); } }, text); }
    panel(title, ...k) { return el('div', { className: 'screen shade' }, el('div', { className: 'panel' }, el('h2', {}, title), ...k)); }
    main() {
      const start = this.btn('게임 시작', async () => { const l = await Store.list().catch(() => []); if (l[0]) this.g.open(l[0]); else this.show('create'); }, 'main'); start.dataset.focus = 1;
      return el('div', { className: 'screen menu' }, el('div', {}, el('h1', {}, '온새미'), el('p', {}, '하늘에 떠 있는 땅을 캐고, 짓고, 살아남으세요.'), start, this.btn('월드 생성', () => this.show('create')), this.btn('월드 불러오기', () => this.show('load')), this.btn('설정', () => this.show('settings', 'main')), this.btn('종료', () => this.g.exit())));
    }
    create() {
      const f = (label, c) => el('label', { className: 'f t' }, label, c), opt = (o, v) => { const s = el('select', {}, ...Object.entries(o).map(([k, t]) => el('option', { value: k }, t))); s.value = v; return s; };
      const name = el('input', { type: 'text', maxLength: 24, value: '새 월드', id: 'w-name' }), seed = el('input', { type: 'text', maxLength: 40, placeholder: '비워 두면 무작위', id: 'w-seed' }), mode = opt(MODES, 'survival'), diff = opt(DIFF, '2'), size = opt(SIZES, '512'); mode.id = 'w-mode'; name.dataset.focus = 1;
      return this.panel('월드 생성', f('월드 이름', name), f('월드 시드', seed), f('게임 모드', mode), f('난이도', diff), f('월드 크기', size), el('div', { className: 'row' }, this.btn('뒤로', () => this.show('main')), this.btn('만들기', () => this.g.create({ name: name.value.trim() || '새 월드', seed: seed.value.trim() || String((Math.random() * 1e9) | 0), mode: mode.value, difficulty: +diff.value, size: +size.value }), 'main')));
    }
    load() {
      const list = el('div', { className: 'list' }, '불러오는 중…');
      const fill = async () => { try { const l = await Store.list(); list.replaceChildren(...(l.length ? l.map((w) => { const del = this.btn('삭제', async () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = '확실해요?'; del.classList.add('bad'); return; } await Store.remove(w.id); fill(); }); return el('div', { className: 'world' }, el('button', { className: 'btn', type: 'button', onclick: () => { this.g.audio.start(); this.g.open(w); } }, w.name, el('div', { className: 'dim' }, `${MODES[w.mode]} · ${DIFF[w.difficulty]} · 시드 ${w.seed} · ${new Date(w.played).toLocaleString('ko')}`)), del); }) : ['저장된 월드가 없습니다. 새 월드를 만들어 보세요.'])); } catch (e) { list.textContent = '저장소를 열 수 없습니다: ' + e.message; } };
      fill(); return this.panel('월드 불러오기', list, this.btn('뒤로', () => this.show('main')));
    }
    settings(back) {
      const s = this.g.set, save = () => { Store.saveSettings(s); this.g.applySettings(); };
      const range = (label, k, min, max, step, fmt) => { const o = el('output', {}, fmt(s[k])), i = el('input', { type: 'range', min, max, step }); i.value = s[k]; i.id = 's-' + k; i.oninput = () => { s[k] = +i.value; o.textContent = fmt(s[k]); save(); }; return el('label', { className: 'f' }, label, i, o); };
      const full = el('input', { type: 'checkbox', checked: !!document.fullscreenElement }); full.onchange = () => this.g.fullscreen(full.checked);
      return this.panel('설정', range('마우스 감도', 'sens', 0.2, 3, 0.1, (v) => v.toFixed(1)), range('시야각', 'fov', 60, 105, 1, (v) => v + '°'), range('렌더 거리', 'rd', 3, 14, 1, (v) => v + '청크'), range('그래픽 품질', 'quality', 0, 2, 1, (v) => ['낮음', '보통', '높음'][v]), range('사운드 크기', 'volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'), el('label', { className: 'f t' }, '전체 화면', full), this.btn('완료', () => this.show(back), 'main'));
    }
    pause() { const b = this.btn('계속하기', () => this.g.resume(), 'main'); b.dataset.focus = 1; return this.panel('일시정지', b, this.btn('설정', () => this.show('settings', 'pause')), this.btn('저장하고 메인 화면으로', () => this.g.quit()), el('p', { className: 'dim' }, 'WASD 이동 · Space 점프 · Shift 달리기 · Ctrl/C 웅크리기 · E 가방과 제작 · Q 버리기 · 1~9 선택 · 좌클릭 캐기/공격 · 우클릭 놓기/먹기 · 크리에이티브에서 Space 두 번: 비행')); }
    ready() { return el('div', { className: 'screen shade', onclick: () => this.g.resume() }, el('h2', {}, '화면을 클릭하면 시작합니다')); }
    loading() { return this.panel('땅을 빚는 중…', el('div', { className: 'load' }, el('i'))); }
    progress(v) { const i = $('.load i'); if (i) i.style.width = v * 100 + '%'; }
    death(why) { return this.panel('쓰러졌습니다', el('p', {}, why + '. 가지고 있던 물건은 그 자리에 남아 있습니다.'), this.btn('다시 일어나기', () => this.g.respawn(), 'main'), this.btn('저장하고 메인 화면으로', () => this.g.quit())); }
    message(t) { return this.panel(t, this.btn('메인 화면으로', () => this.show('main'), 'main')); }
    fill(e, s) { e.replaceChildren(); delete e.dataset.tip; if (!s) return; const it = ITEMS.get(s.id); e.dataset.tip = it.name; e.append(el('img', { src: Tex.icon(s.id), alt: it.name, draggable: false })); if (s.n > 1) e.append(el('b', {}, String(s.n))); if (s.uses && s.uses < it.uses) { const u = el('u'); u.style.width = 36 * s.uses / it.uses + 'px'; e.append(u); } }
    cursor() { const c = $('#cursor'); c.replaceChildren(); const s = this.g.inv?.cursor; if (s && this.name === 'bag') this.fill(c, s); }
    bag() {
      const g = this.g, inv = g.inv, slot = (i) => { const b = el('div', { className: 'slot' }); b.dataset.i = i; b.onpointerdown = (e) => { e.preventDefault(); if (e.shiftKey && !inv.cursor) inv.quick(i); else { const had = inv.cursor; inv.click(i, e.button === 2); this.drag = had ? null : { i, right: e.button === 2 }; } this.sync(); }; return b; };
      this.slots = Array.from({ length: Items.SIZE }, (_, i) => slot(i));
      const side = g.survival ? el('div', { className: 'side' }) : el('div', { className: 'side pal' }); this.recs = [];
      if (g.survival) for (const r of RECIPES) { const it = ITEMS.get(r.out[0]), b = el('button', { className: 'btn rec', type: 'button', onclick: () => { if (inv.craft(r)) g.audio.play('craft'); else g.toast('가방에 자리가 없습니다'); this.sync(); } }, el('img', { src: Tex.icon(r.out[0]), alt: '' }), el('span', {}, `${it.name}${r.out[1] > 1 ? ' ×' + r.out[1] : ''}`, el('small', {}, r.in.map(([id, n]) => `${ITEMS.get(id).name} ${n}`).join(' + ')))); this.recs.push([b, r]); side.append(b); }
      else for (const [id, it] of ITEMS) { const b = el('div', { className: 'slot' }); this.fill(b, { id, n: 1 }); b.onpointerdown = (e) => { e.preventDefault(); if (inv.cursor) inv.cursor = null; else if (e.shiftKey) inv.add(id, it.max); else { inv.cursor = inv.make(id, it.max); this.drag = { i: -1 }; } this.sync(); }; side.append(b); }
      const panel = el('div', { className: 'panel wide' }, el('div', {}, el('h3', {}, g.survival ? '제작' : '모든 물건'), side), el('div', {}, el('h3', {}, '가방'), el('div', { className: 'slots' }, ...this.slots.slice(9)), el('h3', { style: 'margin-top:16px' }, '단축바'), el('div', { className: 'slots' }, ...this.slots.slice(0, 9)), el('p', { className: 'dim', style: 'margin:14px 0 0' }, '끌어서 옮기기 · 우클릭 절반/한 개 · Shift+클릭 빠른 이동 · 창 밖에 놓으면 버리기')));
      const scr = el('div', { className: 'screen shade', oncontextmenu: (e) => e.preventDefault(), onpointerdown: (e) => { if (e.target === scr && inv.cursor) { g.throwItem(inv.cursor); inv.cursor = null; this.sync(); } } }, panel); queueMicrotask(() => this.sync()); return scr;
    }
    up(e) { // 끌어서 다른 칸 위에서 손을 떼면 그 칸에 놓는다
      const d = this.drag; this.drag = null; const inv = this.g.inv; if (!d || this.name !== 'bag' || !inv.cursor) return;
      const t = document.elementFromPoint(e.clientX, e.clientY), s = t?.closest('.slot[data-i]');
      if (s && +s.dataset.i !== d.i) { inv.click(+s.dataset.i, false); if (inv.cursor && d.i >= 0 && !inv.slots[d.i]) inv.click(d.i, false); } else if (t?.classList.contains('screen')) { this.g.throwItem(inv.cursor); inv.cursor = null; } this.sync();
    }
    sync() { if (this.name !== 'bag') return; const inv = this.g.inv; this.slots.forEach((e, i) => this.fill(e, inv.slots[i])); for (const [b, r] of this.recs) b.disabled = !inv.canCraft(r); this.cursor(); this.hud(true); }
    hud(force) {
      const g = this.g, p = g.player, k = `${g.inv.rev}|${g.sel}`; if (force || k !== this.hk) { this.hk = k; this.hot.forEach((e, i) => { this.fill(e, g.inv.slots[i]); e.classList.toggle('sel', i === g.sel); }); }
      const b = `${g.survival}|${Math.ceil(p.hp)}|${Math.ceil(p.food)}`; if (b !== this.bk) { this.bk = b; for (const [id, v] of [['hp', p.hp], ['food', p.food]]) { $('#' + id).style.visibility = g.survival ? '' : 'hidden'; [...$('#' + id).children].forEach((e, i) => e.style.setProperty('--f', Math.max(0, Math.min(2, Math.ceil(v) - i * 2)) * 50 + '%')); } }
      const air = g.survival && p.air < 12 ? `숨 ${Math.ceil(p.air)}초` : ''; if (air !== this.ak) $('#air').textContent = this.ak = air;
    }
  }
  globalThis.UI = UI;
})();
