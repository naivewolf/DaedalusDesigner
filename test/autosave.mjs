// 자동 저장 시험: 직접 저장하기 전에는 쓰지 않고, 그 뒤에는 저절로 저장하며, 입력 중이거나 버리거나 껐을 때는 쓰지 않는다.
import { start } from './lib.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-auto-')), f = path.join(dir, 'a.vsdx');
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start();
await page.waitForTimeout(1500);
await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); dialog.showOpenDialog = () => new Promise((r) => setTimeout(() => r({ canceled: true, filePaths: [] }), 7000)); }, f);
const add = () => page.evaluate(() => { ui.editor.graph.insertVertex(null, null, '상자', 40, 40, 120, 60); });
const modified = () => page.evaluate(() => Daedalus.doc.file.isModified());
const bytes = () => fs.readFileSync(f).toString('base64');
const wait = () => page.waitForTimeout(7500);
await add(); await wait(); ok('저장한 적 없으면 묻지도 쓰지도 않음', !fs.existsSync(f) && (await modified()));
await page.evaluate(() => Daedalus.doc.save()); let was = bytes();
await add(); await wait(); ok('자동 저장', bytes() !== was && !(await modified()));
// 자동 저장이 도는 중에 누른 저장도 끝까지 된다
await add(); ok('겹친 저장', await page.evaluate(async () => { const d = Daedalus.doc; d.autosaving = d.write(d.file.path, d.file.getTitle(), true); return d.save(); }));
// 글자 입력 중에는 기다린다
was = bytes(); await add(); await page.evaluate(() => { const g = ui.editor.graph; g.startEditingAtCell(g.getChildVertices()[0]); }); await wait();
ok('입력 중에는 기다림', bytes() === was && (await page.evaluate(() => ui.editor.graph.isEditing())));
await page.evaluate(() => ui.editor.graph.stopEditing(true)); await wait(); ok('입력이 끝나면 저장', bytes() !== was);
// 저장 안 함을 고른 내용은 파일 고르는 창이 떠 있는 동안에도 쓰지 않는다
was = bytes(); await add(); const opening = page.evaluate(() => Daedalus.doc.open()); await page.click('button:has-text("저장 안 함")'); await opening; ok('버린 내용은 쓰지 않음', bytes() === was);
// 저장 실패는 창 없이 상태 줄로 알린다
await page.evaluate(() => { const d = Daedalus.doc; d.realPath = d.file.path; d.file.path = d.realPath + '.x/none.vsdx'; }); await add(); await wait();
ok('실패 알림', (await modified()) && (await page.evaluate(() => !ui.dialog)) && (await page.locator('text=자동 저장하지 못했습니다').count()) > 0);
await page.evaluate(() => { const d = Daedalus.doc; d.file.path = d.realPath; });
// 메뉴에서 간격을 바꾸고 끄기
const pick = async (t) => { await page.click('.geMenubar >> text=파일'); await page.hover('.mxPopupMenu >> text=자동 저장'); await page.click(`.mxPopupMenu >> text="${t}"`); };
await pick('30초'); await add(); await wait(); ok('간격 바꾸기', bytes() === was && (await page.evaluate(() => Daedalus.doc.autosave)) === 30);
await page.waitForTimeout(25000); ok('바꾼 간격 뒤에 저장', bytes() !== was && !(await modified())); was = bytes();
await pick('끄기'); await add(); await wait(); ok('메뉴에서 끄기', bytes() === was && (await modified()));
// 다시 연 파일은 직접 저장하기 전까지 그대로 둔다
await page.evaluate(async (p) => { const d = Daedalus.doc; d.autosave = 5; d.file.setModified(false); await d.openPath(p); }, f);
await add(); await wait(); ok('연 파일은 바로 덮어쓰지 않음', bytes() === was && (await modified()));
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught/.test(l)), log.filter((l) => /ERROR|Uncaught/.test(l)).join('|').slice(0, 300));
await app.close(); console.log(fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
