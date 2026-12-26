// 실제 Visio가 만든 파일을 열고 다시 저장해 본다: node test/visiofiles.mjs 출력폴더 파일...
import fs from 'node:fs'; import path from 'node:path'; import { start } from './lib.mjs';
const { app, page, log } = await start(); const [out, ...files] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
for (const f of files) {
  try {
    const r = await page.evaluate(async ([b, n]) => { const xml = await Daedalus.fromVsdx(unb64(b), n); const v = await Daedalus.toVsdx(xml); const xml2 = await Daedalus.fromVsdx(v.b, 'x.vsdx'); const c = (x) => (x.match(/<mxCell /g) || []).length; return { xml, b: b64(v.b), w: v.w, c1: c(xml), c2: c(xml2) }; }, [fs.readFileSync(f).toString('base64'), path.basename(f)]);
    const n = path.basename(f).replace(/\.\w+$/, ''); fs.writeFileSync(path.join(out, n + '.vsdx'), Buffer.from(r.b, 'base64')); fs.writeFileSync(path.join(out, n + '.xml'), r.xml); console.log(n, r.c1, r.c2, r.w.join(' '));
  } catch (e) { console.log('FAIL', f, e.message.slice(0, 500)); }
}
if (log.length) console.log([...new Set(log)].slice(0, 12).join('\n').slice(0, 2000)); await app.close();
