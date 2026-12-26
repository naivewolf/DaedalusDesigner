// 프로그램 전체 흐름 시험: 그리기, 저장, 다시 열기, 내보내기, 복구, 닫기, 외부 통신
import { start } from './lib.mjs'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import http from 'node:http';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-app-')), data = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-user-'));
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const mock = (app, file) => app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: !f, filePath: f }); dialog.showOpenDialog = async () => ({ canceled: !f, filePaths: f ? [f] : [] }); }, file);
const click = (page, text) => page.click(`button:has-text("${text}")`);
let { app, page, log } = await start({ DAEDALUS_USERDATA: data });
const title = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
await page.waitForTimeout(1500);
// 1. 도형 목록에서 서버를 끌어다 놓고, 두 번 눌러 하나 더 놓는다
const items = page.locator('.geSidebarContainer .geItem');
const src = await page.locator('.geSidebar').nth(2).locator('.geItem').first().boundingBox().catch(() => null);
const box = src ?? (await items.first().boundingBox());
await page.mouse.move(box.x + 15, box.y + 15); await page.mouse.down(); await page.mouse.move(600, 300, { steps: 8 }); await page.mouse.move(620, 320, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(500);
const count = () => page.evaluate(() => Object.values(ui.editor.graph.model.cells).filter((c) => c.vertex || c.edge).length);
ok('도형 끌어다 놓기', (await count()) === 1, String(await count()));
await page.keyboard.press('F2'); await page.waitForTimeout(200); await page.keyboard.type('Main server'); await page.mouse.click(1000, 700); await page.waitForTimeout(300);
ok('글자 입력', (await page.evaluate(() => Object.values(ui.editor.graph.model.cells).some((c) => String(c.value).includes('Main server')))));
ok('수정 표시', (await title()).startsWith('* '), await title());
// 2. 저장
const f1 = path.join(dir, '한글 이름 & 공백.vsdx'); await mock(app, f1);
await page.keyboard.press('Control+s'); await page.waitForTimeout(2500);
ok('저장', fs.existsSync(f1) && fs.readFileSync(f1).subarray(0, 2).toString() === 'PK', await title());
ok('저장 뒤 수정 표시 없음', !(await title()).startsWith('*'));
// 3. 고친 뒤 다시 저장(대화 상자 없이)
await mock(app, null); const before = fs.statSync(f1).size;
await page.evaluate(() => { const g = ui.editor.graph; g.insertVertex(null, null, '추가', 40, 40, 120, 60, 'rounded=0;whiteSpace=wrap;html=1;'); }); await page.waitForTimeout(200);
ok('수정 감지', (await title()).startsWith('* ')); await page.keyboard.press('Control+s'); await page.waitForTimeout(2000);
ok('덮어쓰기 저장', fs.statSync(f1).size > before && !(await title()).startsWith('*'));
// 4. 새 도면 -> 다시 열기
await page.keyboard.press('Control+n'); await page.waitForTimeout(1500); await page.click('[data-key=msa]'); await page.waitForTimeout(2000); const tpl = await count();
await mock(app, f1); await page.keyboard.press('Control+o'); await page.waitForTimeout(3000);
ok('다시 열기', (await count()) === 2 && (await title()).includes('한글 이름'), `${tpl} -> ${await count()}`);
// 최근 파일 메뉴: 파일 이름이 앞에 나오고, 누르면 열린다
await page.keyboard.press('Control+n'); await page.waitForTimeout(1500); await page.click('[data-key=blank]'); await page.waitForTimeout(1000);
await page.locator('.geMenubar >> text=파일').first().click(); await page.locator('.mxPopupMenu >> text=최근 파일').first().hover();
const recent = page.locator('.mxPopupMenu tr[title]', { hasText: path.basename(f1) }); await recent.waitFor({ timeout: 5000 });
const label = (await recent.innerText()).trim(); await recent.click(); await page.waitForTimeout(3000);
ok('최근 파일 메뉴로 열기', label.startsWith(path.basename(f1)) && (await count()) === 2 && (await title()).includes('한글 이름'), label);
// 5. 내보내기
for (const k of ['png', 'svg', 'pdf', 'pptx']) { const f = path.join(dir, 'out.' + k); await mock(app, f); await page.evaluate((x) => Daedalus.doc.exportAs(x), k); await page.waitForTimeout(300); ok('내보내기 ' + k, fs.existsSync(f) && fs.statSync(f).size > 800, fs.existsSync(f) ? String(fs.statSync(f).size) : ''); }
// 6. .drawio 저장
const f2 = path.join(dir, 'x.drawio'); await mock(app, f2); await page.keyboard.press('Control+Shift+s'); await page.waitForTimeout(1500); ok('.drawio 저장', fs.existsSync(f2) && fs.readFileSync(f2, 'utf8').startsWith('<mxfile'));
// 7. 잘못된 파일
const bad = path.join(dir, 'bad.vsdx'); fs.writeFileSync(bad, 'PK이것은 도면이 아니다'); await mock(app, bad); await page.keyboard.press('Control+o'); await page.waitForTimeout(2500);
ok('손상 파일 안내', await page.locator('text=파일을 열지 못했습니다').count() === 1); await click(page, '확인'); await page.waitForTimeout(300); ok('손상 파일 뒤에도 도면 유지', (await count()) === 2);
// 8. 닫을 때 묻기(자동 저장이 먼저 저장하지 않게 끈다)
await page.evaluate(() => { Daedalus.doc.autosave = 0; });
await page.evaluate(() => ui.editor.graph.insertVertex(null, null, '저장 안 한 것', 300, 40, 120, 60)); await page.waitForTimeout(300);
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await page.waitForTimeout(600);
ok('닫기 전 확인', await page.locator('text=저장할까요?').count() === 1); await click(page, '취소'); await page.waitForTimeout(300);
// 9. 강제 종료 뒤 복구
await page.waitForTimeout(5500); const info = await page.evaluate(() => daedalusHost.info()); ok('외부 통신 시도 없음', info.blocked.length === 0, JSON.stringify(info.blocked));
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught|Refused/.test(l)), log.filter((l) => /ERROR|Uncaught|Refused/.test(l)).join('|').slice(0, 500));
// Windows에서는 app.process()가 셸(cmd.exe)이라, Electron의 진짜 PID를 받아 죽인다.
process.kill(await app.evaluate(() => process.pid), 'SIGKILL'); await new Promise((r) => setTimeout(r, 1500)); for (const l of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) fs.rmSync(path.join(data, l), { force: true });
({ app, page, log } = await start({ DAEDALUS_USERDATA: data })); await page.waitForTimeout(2000);
ok('복구 안내', await page.locator('text=저장하지 못한 도면이 있습니다').count() === 1); await click(page, '되살리기').catch(() => undefined); await page.waitForTimeout(1500);
ok('복구 내용', (await count()) === 3, String(await count()));
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await page.waitForTimeout(800); const closed = app.waitForEvent('close', { timeout: 8000 }).then(() => true, () => false); await click(page, '저장 안 함'); ok('저장 안 하고 닫기', await closed);
console.log(dir, fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
