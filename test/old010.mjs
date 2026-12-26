// 0.1.0(이전 이름)으로 저장한 파일이 그대로 열리는지: node test/old010.mjs [옛파일 새파일 ...]
import fs from 'node:fs'; import { start } from './lib.mjs';
const { app, page } = await start(); let bad = 0; const a = process.argv.length > 2 ? process.argv.slice(2) : ['test/scenes/v010/old.vsdx', 'test/scenes/v010/new.vsdx'];
for (let i = 0; i < a.length; i += 2) {
  const r = await page.evaluate(async ([o, n]) => { const x = await Daedalus.fromVsdx(unb64(o), 'a.vsdx'), y = await Daedalus.fromVsdx(unb64(n), 'a.vsdx'); const again = await Daedalus.toVsdx(x), again2 = await Daedalus.toVsdx(y); return { same: x === y, old: /doan/i.test(x), cells: (x.match(/<mxCell /g) || []).length, resave: again.b.length, news: again2.b.length }; }, [0, 1].map((k) => fs.readFileSync(a[i + k]).toString('base64')));
  const ok = r.same && !r.old && r.resave === r.news; if (!ok) bad++; console.log(ok ? '통과' : '실패', a[i], JSON.stringify(r));
}
const n = await page.evaluate(async () => { const x = Daedalus.TEMPLATES[0].xml().replace(/shape=daedalus\./g, 'shape=doan.'); await Daedalus.doc.load({ path: '/tmp/x.drawio', name: 'x.drawio', data: new TextEncoder().encode(x) }); const c = Object.values(ui.editor.graph.model.cells).filter((c) => /shape=/.test(c.style ?? '')); return [c.filter((q) => /doan/.test(q.style)).length, c.filter((q) => ui.editor.graph.view.getState(q)?.shape?.stencil).length, c.length, !!mxStencilRegistry.getStencil('doan.server')]; });
console.log(n[0] === 0 && n[1] > 5 && n[3] ? '통과' : '실패', '옛 .drawio', JSON.stringify(n)); if (n[0]) bad++;
await app.close(); process.exit(bad ? 1 : 0);
