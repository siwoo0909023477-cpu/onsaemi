// 월드는 IndexedDB(목록용 meta + 본문 data), 설정은 localStorage
globalThis.Store = (() => {
  let dbp; const open = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('onsaemi', 1); r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('data', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; });
  const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(['meta', 'data'], mode), r = fn(t.objectStore('meta'), t.objectStore('data')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
  const DEF = { sens: 1, fov: 75, rd: 7, quality: 1, volume: 0.6, fullscreen: false };
  return {
    list: async () => (await tx('readonly', (m) => m.getAll())).sort((a, b) => b.played - a.played),
    load: (id) => tx('readonly', (_, d) => d.get(id)),
    save: (meta, data) => tx('readwrite', (m, d) => { m.put(meta); d.put({ ...data, id: meta.id }); }),
    remove: (id) => tx('readwrite', (m, d) => { m.delete(id); d.delete(id); }),
    settings() { try { return { ...DEF, ...JSON.parse(localStorage.getItem('onsaemi.settings') || '{}') }; } catch { return { ...DEF }; } },
    saveSettings(s) { try { localStorage.setItem('onsaemi.settings', JSON.stringify(s)); } catch { /* 저장 공간이 막힌 환경 */ } },
  };
})();
