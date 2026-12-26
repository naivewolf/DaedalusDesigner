// node test/export.mjs 입력.xml 출력.vsdx  (여러 쌍 가능)
import fs from 'node:fs'; import { start } from './lib.mjs';
const { app: a, page: p, log } = await start();
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const r = await p.evaluate(async (x) => { if (x.startsWith('tpl:')) x = window.Daedalus.TEMPLATES.find((t) => 'tpl:' + t.id === x).xml(); if (x === 'catalog') x = window.Daedalus.catalog(); const r = await window.Daedalus.toVsdx(x); let s = ''; for (const b of r.b) s += String.fromCharCode(b); return { b: btoa(s), w: r.w }; }, /^(tpl:|catalog)/.test(args[i]) ? args[i] : fs.readFileSync(args[i], 'utf8'));
  fs.writeFileSync(args[i + 1], Buffer.from(r.b, 'base64')); console.log(args[i + 1], Buffer.from(r.b, 'base64').length, r.w);
}
log.filter((t) => t !== 'READY').slice(0, 10).forEach((t) => console.log('C', t.slice(0, 300))); await a.close();
