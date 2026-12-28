// 내보낼 페이지 고르기 시험: 전체, 현재, 지정, 취소
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { strFromU8, unzipSync } from 'fflate'; import { start } from './lib.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-pages-'));
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start();
try {
  await page.evaluate(() => {
    const d = (n) => `<diagram id="p${n}" name="쪽${n}"><mxGraphModel page="1" pageWidth="800" pageHeight="600"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="내용${n}" style="html=1;" vertex="1" parent="1"><mxGeometry x="50" y="50" width="100" height="50" as="geometry"/></mxCell></root></mxGraphModel></diagram>`;
    Daedalus.doc.show(`<mxfile>${d(1)}${d(2)}${d(3)}</mxfile>`, 'a.vsdx', null); ui.selectPage(ui.pages[1]);
  });
  await page.waitForTimeout(500);
  let n = 0;
  const run = async (kind, pick, button = '다음…') => {
    const f = path.join(dir, `${n++}.${kind}`);
    await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, f);
    const end = page.evaluate((k) => Daedalus.doc.exportAs(k), kind);
    await page.waitForSelector('text=어느 페이지를 내보낼까요?'); await pick(); await page.click(`button:has-text("${button}")`); await end;
    return fs.existsSync(f) ? fs.readFileSync(f) : null;
  };
  const slides = (b) => { const z = unzipSync(b); return Object.keys(z).filter((k) => /slides\/slide\d+\.xml$/.test(k)).sort().map((k) => /내용(\d)/.exec(strFromU8(z[k]))?.[1]).join(); };
  const sheets = (b) => (b.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
  const now = () => page.click('text=현재 페이지 (쪽2)');
  const some = async () => { await page.click('text=페이지 지정'); await page.click('text=2. 쪽2'); ok('하나도 안 고르면 막음', await page.locator('button:has-text("다음…")').isDisabled()); await page.click('text=3. 쪽3'); await page.click('text=1. 쪽1'); };
  const all = async () => { if (process.argv[2]) await page.screenshot({ path: process.argv[2] }); };
  for (const [name, pick, want] of [['전체', all, '1,2,3'], ['현재', now, '2'], ['지정', some, '1,3']]) {
    const s = slides(await run('pptx', pick)); ok('PowerPoint ' + name, s === want, s);
    const p = sheets(await run('pdf', pick)); ok('PDF ' + name, p === want.split(',').length, String(p));
  }
  // PNG와 SVG: 하나면 파일 하나, 둘 이상이면 고른 폴더에 페이지마다 하나
  const folder = async (kind, pick, sub, answer = 0) => {
    const d = path.join(dir, sub); fs.mkdirSync(d, { recursive: true });
    await app.evaluate(({ dialog }, [p, a]) => { globalThis.asked = 0; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); dialog.showMessageBox = async () => { globalThis.asked++; return { response: a }; }; }, [d, answer]);
    await run(kind, pick); return { names: fs.readdirSync(d).sort(), read: (n) => fs.readFileSync(path.join(d, n)), asked: await app.evaluate(() => globalThis.asked) };
  };
  const every = () => page.click('text=전체 페이지'), third = async () => { await page.click('text=페이지 지정'); await page.click('text=2. 쪽2'); await page.click('text=3. 쪽3'); };
  const what = (b) => /내용(\d)/.exec(b.toString())?.[1];
  ok('SVG 기본은 현재', what(await run('svg', all)) === '2'); ok('SVG 다른 한 쪽', what(await run('svg', third)) === '3');
  const a = await folder('svg', every, 'svg'); ok('SVG 전체', a.names.join() === 'a_1_쪽1.svg,a_2_쪽2.svg,a_3_쪽3.svg' && a.names.map((x) => what(a.read(x))).join() === '1,2,3' && !a.asked, a.names.join());
  const b = await folder('png', some, 'png'); ok('PNG 지정', b.names.join() === 'a_1_쪽1.png,a_3_쪽3.png' && b.names.every((x) => b.read(x).subarray(1, 4).toString() === 'PNG'), b.names.join());
  fs.writeFileSync(path.join(dir, 'svg', a.names[0]), '원래 내용');
  const c = await folder('svg', every, 'svg', 1); ok('덮어쓰기 거절하면 그대로', c.asked === 1 && c.read(a.names[0]).toString() === '원래 내용');
  const e2 = await folder('svg', every, 'svg'); ok('덮어쓰기', e2.asked === 1 && what(e2.read(a.names[0])) === '1');
  // 보지 않는 페이지도 볼 때와 똑같이 그린다(배경색, 배경 그림, 그림자)
  const same = await page.evaluate(async () => {
    const img = JSON.stringify({ src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', width: 300, height: 200, x: 0, y: 0 }).replace(/"/g, '&quot;');
    const d = (n, x) => `<diagram id="q${n}" name="면${n}"><mxGraphModel page="1" pageWidth="800" pageHeight="600" ${x}><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="글" style="html=1;" vertex="1" parent="1"><mxGeometry x="50" y="50" width="100" height="50" as="geometry"/></mxCell></root></mxGraphModel></diagram>`;
    Daedalus.doc.show(`<mxfile>${d(1, '')}${d(2, `background="#ffeeaa" shadow="1" backgroundImage="${img}"`)}</mxfile>`, 'b.vsdx', null);
    const get = async () => [Daedalus.svg(1), b64(await Daedalus.png(1, 1))];
    const off = await get(); ui.selectPage(ui.pages[1]); const on = await get();
    const size = (s) => /<svg[^>]*?width="([^"]*)"/.exec(s)?.[1];
    return { png: off[1] === on[1], bg: off[0].includes('<image') === on[0].includes('<image'), image: on[0].includes('<image'), size: [size(off[0]), size(on[0])] };
  });
  ok('보지 않는 페이지도 같은 그림', same.png && same.bg && same.image, JSON.stringify(same));
  ok('취소하면 만들지 않음', (await run('pptx', all, '취소')) === null);
  ok('도면은 그대로', (await page.evaluate(() => ui.pages.length)) === 2);
  ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught/.test(l)), log.filter((l) => /PAGEERROR|Uncaught/.test(l)).join('|'));
} catch (e) { ok('시험 진행', false, e.stack); }
await app.close(); process.exit(fail ? 1 : 0);
