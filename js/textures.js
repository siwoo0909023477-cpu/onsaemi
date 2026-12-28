// 모든 텍스처를 코드로 그린다(외부 이미지 없음). 16x16 픽셀, 텍스처 배열의 층 하나가 타일 하나.
(() => {
  const S = 16, { T, rng, hashSeed } = Core;
  const names = [...T, 'white', 'crack0', 'crack1', 'crack2', 'crack3'];
  for (const [, it] of Items.ITEMS) if (it.icon) names.push(it.icon);
  const data = new Uint8Array(S * S * 4 * names.length);
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const layer = (n) => names.indexOf(n);
  function paint(name, fn) {
    const o = layer(name) * S * S * 4, r = rng(hashSeed(name));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = fn(x, y, r); if (!c) continue;
      const [q, a = 255] = Array.isArray(c) ? c : [c], v = hex(q), i = o + (x + y * S) * 4;
      data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2]; data[i + 3] = a;
    }
  }
  const pick = (r, ...c) => c[(r() * c.length) | 0];
  const turf = ['#3fa08a', '#4bb096', '#378f7f', '#5cbd9d'], dirt = ['#7d5a52', '#8a655a', '#6f4e49', '#94705f'];
  // 돌은 비스듬한 지층 무늬
  const stone = (x, y, r) => { const s = (x + y * 3 + ((x * y) % 5)) % 13; return s < 2 ? '#77738f' : s < 7 ? pick(r, '#8b87a3', '#918da8') : pick(r, '#9a96b0', '#a29eb7'); };
  paint('turfTop', (x, y, r) => ((x * 5 + y * 3) % 17 === 0 ? '#7fd0ae' : pick(r, ...turf)));
  paint('turfSide', (x, y, r) => (y < 3 + [1, 3, 2, 0, 1, 4, 2, 1][x % 8] ? pick(r, ...turf) : pick(r, ...dirt)));
  paint('dirt', (x, y, r) => ((x * 7 + y * 11) % 43 === 0 ? '#b08d77' : pick(r, ...dirt)));
  paint('stone', stone);
  paint('sand', (x, y, r) => ((y + ((x / 3) | 0)) % 6 === 0 ? '#e3bd8c' : pick(r, '#f0d2a2', '#eccb98', '#f4d9ae')));
  paint('gravel', (x, y, r) => { const c = ((x >> 1) * 3 + (y >> 1) * 5) % 7; return c < 2 ? pick(r, '#6f6a78', '#66616f') : c < 5 ? pick(r, '#8d8792', '#96909b') : pick(r, '#b0a7a8', '#a69da0'); });
  paint('logSide', (x, y, r) => ((x + (y >> 2)) % 5 === 0 ? '#4e3a4d' : (y * 3 + x) % 23 === 0 ? '#8a6a72' : pick(r, '#694e5f', '#725667')));
  paint('logTop', (x, y, r) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return x === 0 || y === 0 || x === 15 || y === 15 ? '#4e3a4d' : (d | 0) % 4 === 0 ? '#c08a6d' : pick(r, '#dba884', '#d5a07c'); });
  // 둥근 잎 뭉치가 겹친 모양
  const leaf = (a, b, c, d) => (x, y, r) => { let m = 9, k = 0; [[2, 3], [7, 1], [12, 4], [5, 7], [10, 9], [15, 8], [1, 11], [6, 13], [12, 14]].forEach(([u, v], i) => { const e = Math.min(Math.abs(x - u), 16 - Math.abs(x - u)), f = Math.min(Math.abs(y - v), 16 - Math.abs(y - v)), q = Math.hypot(e, f); if (q < m) { m = q; k = i; } }); return m > 2.9 ? a : m < 1 ? d : r() < 0.15 ? a : k % 2 ? b : c; };
  paint('leaves', leaf('#a34456', '#d9656b', '#cf5a65', '#f28f83'));
  paint('amber', leaf('#a8692f', '#e0a043', '#d79539', '#f6c866'));
  paint('glass', (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? '#c9f0ec' : (x - y === 4 || x - y === 5) && y > 1 && y < 9 ? '#ecfffb' : ['#c9f0ec', 0]));
  paint('water', (x, y, r) => ((y + ((Math.sin(x / 16 * 6.283) * 2) | 0)) % 8 === 0 ? '#7fd3e0' : pick(r, '#3b93b8', '#3f99bd', '#378cb2')));
  const ore = (c, h, spots) => (x, y, r) => { const base = stone(x, y, r); for (const [a, b] of spots) { const d = Math.abs(x - a) + Math.abs(y - b); if (d === 0) return h; if (d <= 1 || (d === 2 && x > a && y > b)) return c; } return base; };
  paint('coal', ore('#2a2838', '#55526b', [[3, 4], [10, 3], [6, 10], [12, 11], [2, 13]]));
  paint('iron', ore('#c4724f', '#f0ad88', [[4, 3], [11, 6], [5, 11], [13, 13]]));
  paint('gold', ore('#e5b32c', '#fff0a0', [[3, 7], [9, 3], [11, 11], [5, 13]]));
  paint('crystal', (x, y, r) => { for (const [a, b] of [[4, 5], [11, 4], [8, 11]]) { const dx = Math.abs(x - a), dy = Math.abs(y - b); if (dx + dy === 0) return '#ffffff'; if ((dx === 0 && dy < 4) || (dy === 0 && dx < 3)) return '#c79bff'; if (dx + dy === 2) return '#7d4fd0'; } return stone(x, y, r); });
  paint('root', (x, y, r) => ((x * 2 + y * 5) % 9 < 2 ? '#4a3357' : pick(r, '#241c30', '#2d223b')));
  paint('planks', (x, y, r) => (y % 8 === 7 ? '#a06f55' : (x + (y > 7 ? 8 : 0)) % 16 === 3 ? '#b07c5f' : pick(r, '#dcaa85', '#d5a17c', '#e2b48f')));
  paint('lamp', (x, y, r) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? '#6e4a3f' : d > 5 ? pick(r, '#f0a34a', '#e8973f') : d > 2 ? '#ffd57e' : '#fff6d0'; });
  paint('grass', (x, y) => { const k = [9, 5, 11, 3, 8, 6, 12, 4, 9, 2, 7, 10, 5, 8, 11, 6][x]; return x % 2 && y > k ? (y < k + 3 ? '#8bdcb4' : '#46a88f') : ['#46a88f', 0]; });
  paint('flower', (x, y) => { if (x === 7 && y > 6) return '#3a8f7b'; if (x > 7 && x < 11 && y === 12 - (x - 7)) return '#46a88f'; const d = Math.abs(x - 7); if (y >= 2 && y < 8 && d <= (y - 1) / 2 + 0.5) return y === 7 ? '#fff1c9' : d === 0 ? '#c5b0ff' : '#8f78e8'; return ['#3a8f7b', 0]; });
  paint('rubble', (x, y, r) => { const row = (y / 5) | 0, q = (x + row * 3) % 6; return y % 5 === 4 || q === 5 ? '#5c5873' : q === 0 ? '#b1adc4' : pick(r, '#8f8ba7', '#9995b0'); });
  paint('bush', (x, y, r) => { const d = Math.hypot(x - 7.5, (y - 10.5) * 1.2); if (d > 7) return ['#2f7a6a', 0]; return (x * 3 + y * 5) % 11 === 0 ? '#ffcf5a' : pick(r, '#2f7a6a', '#3b8f7a', '#27695d'); });
  paint('white', () => '#ffffff');
  for (let k = 0; k < 4; k++) paint('crack' + k, (x, y) => { // 가운데서 퍼지는 동심 균열
    const a = Math.atan2(y - 7.5, x - 7.5), d = Math.hypot(x - 7.5, y - 7.5), ray = Math.abs(Math.sin(a * 2.5 + Math.sin(d) * 0.35)) < 0.17;
    return d < (k + 1) * 2.8 && (ray || (k > 1 && Math.abs(d - 5) < 0.5)) ? '#1b1528' : ['#1b1528', 0];
  });
  // 아이템 그림
  const art = (id, rows, pal) => paint('i' + id, (x, y) => { const c = rows[y - ((16 - rows.length) >> 1)]?.[x - ((16 - rows[0].length) >> 1)]; return c && pal[c] ? pal[c] : ['#000000', 0]; });
  const { I } = Items;
  art(I.STICK, ['.......ab', '......abc', '.....abc.', '....abc..', '...abc...', '..abc....', '.abc.....', 'abc......', 'bc.......'], { a: '#dba884', b: '#a06f55', c: '#694e5f' });
  art(I.COAL, ['..aaab..', '.aaabbb.', 'aacabbbd', 'aaabbbdd', '.bbbbdd.', '..bbdd..'], { a: '#55526b', b: '#34314a', c: '#8f8ba7', d: '#201d2e' });
  const ingot = (a, b, c) => [['...aaaaaaa', '..aaaaaaab', '.bbbbbbbbc', 'bbbbbbbbcc', 'bbbbbbbcc.', 'ccccccccc.'], { a, b, c }];
  art(I.IRON, ...ingot('#f6e3da', '#d3b5ab', '#93767a')); art(I.GOLD, ...ingot('#fff0a0', '#edbd3d', '#aa7629'));
  art(I.CRYSTAL, ['....a....', '....a....', '...aab...', '..aaabb..', 'aaaaabbbb', '..cccdd..', '...ccd...', '....c....', '....c....'], { a: '#f1e4ff', b: '#b98af7', c: '#9a66e6', d: '#6d3fc0' });
  art(I.BERRY, ['....g.....', '...ggg....', '..aa.g.aa.', '.abaa.abaa', '.aaaa.aaaa', '..aaabaaa.', '...abaa...', '...aaaa...', '....aa....'], { a: '#f0a92e', b: '#ffe08a', g: '#3a8f7b' });
  const meat = (a, b, c) => [['...aaaaa..', '..abbbbaa.', '.abbccbba.', '.abccccba.', '.abbccbba.', '.aabbbba..', 'w.aaaaa...', 'ww........'], { a, b, c, w: '#f6ecd8' }];
  art(I.MEAT, ...meat('#c4525d', '#e98583', '#f8c4b4')); art(I.ROAST, ...meat('#6b3a30', '#a8623f', '#d99a5b'));
  art(I.WOOL, ['..aaaaa..', '.aabbaaa.', 'aabaabaaa', 'aabaaabaa', 'aaabbbaac', '.aaaaaac.', '..acccc..'], { a: '#e9e2f7', b: '#b9add6', c: '#9d90be' });
  art(I.JAM, ['..cccccc..', '..dddddd..', '.waaaaaaw.', '.wabaaaaw.', '.wabaaaaw.', '.waaaabaw.', '.waaaaaaw.', '..wwwwww..'], { a: '#f3b735', b: '#fff0a0', c: '#cf5a65', d: '#a34456', w: '#c9f0ec' });
  art(I.BAND, ['...aaaaa...', '..aabbbaa..', '.aabcccbaa.', '.aabcccbaaa', '.aabcccbaaa', '..aabbbaaaa', '...aaaaaaaa'], { a: '#f3ecdf', b: '#c9bca9', c: '#cf5a65' });
  const heads = [ // 곡괭이는 초승달, 도끼는 부채꼴, 삽은 잎 모양
    ['..hhhhh...', '.hhkkkhhh.', '......hhhh', '.....shkhh', '....ss.hkh', '...ss...hh', '..ss....hh', '.ss.....h.', 'ss........'],
    ['....hhh...', '...hkkhhs.', '..hkhhhss.', '..hhhhss..', '...hhss...', '....ss....', '...ss.....', '.ss.......', 'ss........'],
    ['.....hhhh.', '....hhkkhh', '....hkkhhh', '....hkhhhh', '....hhhhh.', '...ssshh..', '..ss......', '.ss.......', 'ss........']];
  [['#dba884', '#f0cba9'], ['#8f8ba7', '#bdb9d0'], ['#d3b5ab', '#f8ebe4'], ['#a673ee', '#eadbff']].forEach(([h, k], t) => heads.forEach((rows, q) => art(120 + t * 3 + q, rows, { h, k, s: '#694e5f' })));

  // UI용 아이콘: 블록은 입체로, 아이템은 평면으로
  const cache = new Map();
  function tileCanvas(l) { const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.slice(l * 1024, l * 1024 + 1024)), S, S), 0, 0); return c; }
  function icon(id) {
    if (cache.has(id)) return cache.get(id);
    const it = Items.ITEMS.get(id), c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (it.block && !Core.BLOCKS[id].cross) {
      const [t, s] = Core.BLOCKS[id].tex, face = (l, m, dark) => { g.setTransform(...m); g.drawImage(tileCanvas(l), 0, 0); if (dark) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(27,21,40,${dark})`; g.fillRect(0, 0, 16, 16); g.globalCompositeOperation = 'source-over'; } };
      face(s, [1.25, 0.62, 0, 1.4, 4, 13.5], 0.18); face(s, [1.25, -0.62, 0, 1.4, 24, 23.4], 0.38); face(t, [1.25, 0.62, -1.25, 0.62, 24, 3.6], 0);
    } else g.drawImage(tileCanvas(it.block ? Core.BLOCKS[id].tex[0] : layer(it.icon)), 4, 4, 40, 40);
    const u = c.toDataURL(); cache.set(id, u); return u;
  }
  globalThis.Tex = { S, names, data, layer, icon };
})();
