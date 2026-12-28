// 아이템, 인벤토리, 제작법
(() => {
  const { B, BLOCKS } = Core;
  const ITEMS = new Map(); // id -> { name, max, block?, tool?, tier?, speed?, dmg?, food?, heal?, icon }
  BLOCKS.forEach((b, i) => { if (i && i !== B.ROOT) ITEMS.set(i, { name: b.name, max: 64, block: i }); });
  const I = { STICK: 100, COAL: 101, IRON: 102, GOLD: 103, CRYSTAL: 104, BERRY: 105, MEAT: 106, ROAST: 107, WOOL: 108, JAM: 109, BAND: 110 };
  const add = (id, name, o = {}) => ITEMS.set(id, { name, max: 64, icon: 'i' + id, ...o });
  add(I.STICK, '막대'); add(I.COAL, '석탄'); add(I.IRON, '철괴'); add(I.GOLD, '금괴'); add(I.CRYSTAL, '별수정');
  add(I.BERRY, '산열매', { food: 3 }); add(I.MEAT, '날고기', { food: 2 }); add(I.ROAST, '구운 고기', { food: 8 });
  add(I.WOOL, '털뭉치'); add(I.JAM, '황금 절임', { food: 8, heal: 10 }); add(I.BAND, '털 붕대', { food: 0, heal: 6 });
  const TIERS = [['나무', 1, 2.2, 60, B.PLANKS], ['돌', 2, 3.6, 140, B.RUBBLE], ['철', 3, 5.5, 320, I.IRON], ['별수정', 4, 8.5, 1100, I.CRYSTAL]];
  const KINDS = [['pick', '곡괭이', 3, 2], ['axe', '도끼', 3, 4], ['shovel', '삽', 1, 1.5]];
  const RECIPES = [
    { out: [B.PLANKS, 4], in: [[B.LOG, 1]] },
    { out: [I.STICK, 4], in: [[B.PLANKS, 2]] },
  ];
  TIERS.forEach(([tn, tier, speed, uses, mat], t) => KINDS.forEach(([kind, kn, cost, dmg], k) => {
    const id = 120 + t * 3 + k;
    add(id, `${tn} ${kn}`, { max: 1, tool: kind, tier, speed, uses, dmg: dmg + tier });
    RECIPES.push({ out: [id, 1], in: [[mat, cost], [I.STICK, 2]] });
  }));
  RECIPES.push(
    { out: [I.IRON, 1], in: [[B.IRON, 1], [I.COAL, 1]] },
    { out: [I.GOLD, 1], in: [[B.GOLD, 1], [I.COAL, 1]] },
    { out: [I.ROAST, 2], in: [[I.MEAT, 2], [I.COAL, 1]] },
    { out: [B.LAMP, 2], in: [[I.COAL, 1], [B.RUBBLE, 2]] },
    { out: [B.GLASS, 4], in: [[B.SAND, 4], [I.COAL, 1]] },
    { out: [B.STONE, 4], in: [[B.RUBBLE, 4], [I.COAL, 1]] },
    { out: [I.BAND, 1], in: [[I.WOOL, 2], [I.STICK, 1]] },
    { out: [I.JAM, 1], in: [[I.BERRY, 4], [I.GOLD, 1]] },
  );

  // 블록을 캤을 때 나오는 것. 등급이 모자라면 null
  function dropOf(b, held) {
    const d = BLOCKS[b], it = held && ITEMS.get(held.id);
    if (d.tier && !(it?.tool === d.tool && it.tier >= d.tier)) return null;
    if (b === B.GRASS || b === B.ROOT || b === B.WATER) return null;
    if (b === B.TURF) return [B.DIRT, 1];
    if (b === B.STONE) return [B.RUBBLE, 1];
    if (b === B.COAL) return [I.COAL, 1];
    if (b === B.CRYSTAL) return [I.CRYSTAL, 1];
    if (b === B.BUSH) return [I.BERRY, 2];
    return [b, 1];
  }
  function mineTime(b, held) {
    const d = BLOCKS[b], it = held && ITEMS.get(held.id), ok = it?.tool && it.tool === d.tool;
    return d.hardness / (ok ? it.speed : 1) * (d.tier && !(ok && it.tier >= d.tier) ? 2.5 : 1);
  }

  const SIZE = 36; // 0~8 단축바, 9~35 가방
  class Inventory {
    constructor(slots) { this.slots = Array.from({ length: SIZE }, (_, i) => (slots?.[i] ? { ...slots[i] } : null)); this.cursor = null; this.rev = 0; }
    count(id) { return this.slots.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0); }
    // 넣고 남은 수를 돌려준다
    add(id, n, uses) {
      const max = ITEMS.get(id).max; this.rev++;
      if (max > 1) for (const s of this.slots) if (n && s?.id === id && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
      for (let i = 0; i < SIZE && n; i++) if (!this.slots[i]) { const k = Math.min(n, max); this.slots[i] = this.make(id, k, uses); n -= k; }
      return n;
    }
    make(id, n, uses) { const it = ITEMS.get(id), s = { id, n }; if (it.uses) s.uses = uses ?? it.uses; return s; }
    remove(id, n) {
      if (this.count(id) < n) return false;
      this.rev++;
      for (let i = SIZE - 1; i >= 0 && n; i--) { const s = this.slots[i]; if (s?.id !== id) continue; const k = Math.min(n, s.n); this.take(i, k); n -= k; }
      return true;
    }
    take(i, n) { const s = this.slots[i]; if (!s) return null; n = Math.min(n, s.n); s.n -= n; if (!s.n) this.slots[i] = null; this.rev++; return { ...s, n }; }
    wear(i) { const s = this.slots[i]; if (!s?.uses) return false; this.rev++; if (--s.uses <= 0) { this.slots[i] = null; return true; } return false; }
    // 커서에 든 묶음으로 칸을 누름. right=true면 절반 집기 / 한 개 놓기
    click(i, right) {
      const s = this.slots[i], c = this.cursor; this.rev++;
      if (!c) { if (!s) return; this.cursor = this.take(i, right ? Math.ceil(s.n / 2) : s.n); return; }
      const max = ITEMS.get(c.id).max;
      if (!s) { const k = right ? 1 : c.n; this.slots[i] = { ...c, n: k }; c.n -= k; }
      else if (s.id === c.id && max > 1) { const k = Math.min(right ? 1 : c.n, max - s.n); s.n += k; c.n -= k; }
      else if (!right) { this.slots[i] = c; this.cursor = s; return; }
      if (!c.n) this.cursor = null;
    }
    quick(i) { // 단축바 <-> 가방
      const s = this.slots[i]; if (!s) return;
      const [a, b] = i < 9 ? [9, SIZE] : [0, 9], max = ITEMS.get(s.id).max; this.rev++;
      if (max > 1) for (let j = a; j < b && s.n; j++) { const q = this.slots[j]; if (q?.id === s.id) { const k = Math.min(s.n, max - q.n); q.n += k; s.n -= k; } }
      if (!s.n) { this.slots[i] = null; return; }
      for (let j = a; j < b; j++) if (!this.slots[j]) { this.slots[j] = s; this.slots[i] = null; return; }
    }
    canCraft(r) { return r.in.every(([id, n]) => this.count(id) >= n); }
    craft(r) { // 결과가 다 들어갈 자리가 없으면 아무것도 바꾸지 않는다
      if (!this.canCraft(r)) return false;
      const back = this.slots.map((s) => s && { ...s });
      for (const [id, n] of r.in) this.remove(id, n);
      if (this.add(r.out[0], r.out[1]) > 0) { this.slots = back; return false; }
      return true;
    }
    toJSON() { return this.slots; }
  }
  globalThis.Items = { ITEMS, I, RECIPES, Inventory, dropOf, mineTime, SIZE };
})();
