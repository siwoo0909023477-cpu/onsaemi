import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const load = (...names) => { for (const n of names) vm.runInThisContext(fs.readFileSync(path.join(root, 'js', n), 'utf8'), { filename: n }); };
