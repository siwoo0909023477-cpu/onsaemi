// dist/index.html 하나로 묶는다: node build.mjs
import fs from 'node:fs'; const r = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
let h = r('index.html').replace('<link rel="stylesheet" href="style.css">', () => `<style>${r('style.css')}</style>`).replace(/<script src="(.+?)"><\/script>/g, (_, f) => `<script>${r(f)}</script>`);
fs.mkdirSync(new URL('dist', import.meta.url), { recursive: true }); fs.writeFileSync(new URL('dist/index.html', import.meta.url), h); console.log('dist/index.html', (h.length / 1024 | 0) + 'KB');
