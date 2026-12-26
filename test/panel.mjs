// 속성창, 휠과 확대 단축키, 빠른 크기, 최근 속성, 선 겹침 정리, 상단 아이콘 시험. 폴더를 주면 화면도 남긴다: node test/panel.mjs [폴더]
import { start } from './lib.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-user-')); let { app, page, log } = await start({ DAEDALUS_USERDATA: data }); const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const shot = (n) => out && page.screenshot({ path: `${out}/${n}.png` }); const wait = (ms) => page.waitForTimeout(ms);
await wait(1200);
const rect = (q) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right }; }, q);
const win = () => page.evaluate(() => { const r = ui.formatWindow.window.div.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, vw: innerWidth }; });
await page.evaluate(() => { const g = ui.editor.graph, st = 'html=1;'; g.model.beginUpdate();
  window.A = g.insertVertex(null, null, 'A', 100, 200, 100, 60, st); window.B = g.insertVertex(null, null, 'B', 600, 200, 100, 60, st); window.O = g.insertVertex(null, null, '장애물', 350, 180, 100, 100, st);
  window.C = g.insertVertex(null, null, 'C', 250, 40, 100, 60, st); window.D = g.insertVertex(null, null, 'D', 250, 400, 100, 60, st);
  const e = 'edgeStyle=orthogonalEdgeStyle;html=1;'; window.E1 = g.insertEdge(null, null, '', A, B, e + 'exitX=1;exitY=0.5;entryX=0;entryY=0.5;'); window.E2 = g.insertEdge(null, null, '', C, D, e + 'exitX=0.5;exitY=1;entryX=0.5;entryY=0;'); g.model.endUpdate(); g.clearSelection(); });
await wait(500);
// 1, 5. 속성창: 처음에는 오른쪽에 붙고 도면을 가리지 않는다. 크기 조절, 끌어 옮기기, 다시 붙이기
let a = await win(); const canvas = await rect('.geDiagramContainer');
ok('속성창이 오른쪽에 붙음', Math.abs(a.r - a.vw) < 2 && canvas.r <= a.x + 1, JSON.stringify([a, canvas.r])); await shot('1-dock');
const grip = await page.evaluate(() => { const r = ui.formatWindow.window.resize.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
const drag = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); await wait(300); };
await drag(...grip, -80, 0); let b = await win(); ok('붙은 채로 너비 조절', b.w >= a.w + 60 && Math.abs(b.r - b.vw) < 2 && (await rect('.geDiagramContainer')).r <= b.x + 1, `${a.w} -> ${b.w}`);
await drag(b.x + 60, b.y + 14, -350, 60); let c = await win(); ok('제목을 끌어 이동', c.x < b.x - 250 && c.y > b.y + 30, JSON.stringify(c));
ok('떼면 도면 자리 회복', (await rect('.geDiagramContainer')).r > c.r);
const g2 = await page.evaluate(() => { const r = ui.formatWindow.window.resize.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await drag(...g2, 40, -150); let d = await win(); ok('떠 있을 때 크기 조절', d.w > c.w + 20 && d.h < c.h - 100, `${c.w}x${c.h} -> ${d.w}x${d.h}`);
await page.evaluate(() => ui.editor.graph.setSelectionCell(O)); await wait(500); await shot('2-float');
await drag(d.x + 60, d.y + 14, d.vw - d.r + 20, 0); let e = await win(); ok('오른쪽 끝에 다시 붙음', Math.abs(e.r - e.vw) < 2 && e.h > d.h, JSON.stringify(e));
// 페이지 탭: 도면 바로 위에 있고, 더하면 새 탭이 골라지며, 눌러서 오간다
const tabs = () => page.evaluate(() => [...document.querySelectorAll('.gePageTab')].map((x) => x.innerText.trim() + (x.classList.contains('geActivePage') ? '*' : '')).join(' '));
const bar = await rect('.geTabContainer'), cv = await rect('.geDiagramContainer'); ok('탭이 도면 바로 위', Math.abs(bar.y + bar.h - cv.y) < 2 && bar.r <= e.x + 1 && cv.y + cv.h > 700, JSON.stringify([bar, cv]));
await page.click('.geControlTab >> nth=0'); await wait(400); ok('페이지를 더하면 새 탭', await tabs() === '페이지-1 페이지-2*', await tabs()); await shot('6-tabs');
await page.locator('.gePageTab').first().click(); await wait(400); ok('탭을 눌러 이동', await tabs() === '페이지-1* 페이지-2' && await page.evaluate(() => ui.editor.graph.model.contains(O)), await tabs());
await page.evaluate(() => { for (let i = 0; i < 14; i++) ui.insertPage(); }); await wait(500); const plus = await rect('.geControlTab'), act = await rect('.geActivePage'); ok('탭이 많아도 추가 단추와 고른 탭이 보임', plus.r <= bar.r && act.r <= plus.x + 1 && act.x >= bar.x, JSON.stringify([plus, act]));
await page.evaluate(() => { while (ui.pages.length > 2) ui.removePage(ui.pages[ui.pages.length - 1]); ui.selectPage(ui.pages[0]); }); await wait(500);
// 창 크기를 바꿔도 용지가 작업영역 가로 가운데에 남는다. 1px씩 줄여도 밀리지 않는다.
const off = () => page.evaluate(() => { const g = ui.editor.graph, c = g.container, p = g.getPageLayout(); return Math.round((g.view.translate.x + g.pageFormat.width * (p.x + p.width / 2)) * g.view.scale - c.scrollLeft - c.clientWidth / 2); });
const size = async (w, h) => { await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s), [w, h]); await wait(60); };
const [vw, vh] = await page.evaluate(() => [innerWidth, innerHeight]); await page.evaluate(() => ui.resetScrollbars()); const o0 = await off(), offs = [];
await size(1000, 700); await wait(500); offs.push(await off()); for (let i = 1; i <= 40; i++) await size(1000 + i, 700); await wait(500); offs.push(await off()); await size(vw, vh); await wait(500); offs.push(await off());
ok('창 크기를 바꿔도 용지가 가운데', offs.every((x) => Math.abs(x - o0) <= 4), `${o0} -> ${offs}`);
// 2. 설명
await page.evaluate(() => ui.editor.graph.setSelectionCell(O)); await wait(500);
await page.locator('.geFormatContainer >> text="불투명도"').first().hover(); ok('속성 설명', (await page.locator('.ddHelp').innerText()).includes('비쳐'), await page.locator('.ddHelp').innerText()); await shot('3-help');
// 스타일 견본: 누르면 색이 들어가고, 채우기 위의 글자가 읽힌다(명암비 4.5 이상)
await page.locator('.geStyleButton[title="연한 파랑"]').click(); await wait(300); ok('스타일 견본 적용', await page.evaluate(() => { const s = ui.editor.graph.getCurrentCellStyle(O); return s.fillColor === '#e8f1fd' && s.strokeColor === '#7aa7e0' && s.fontColor === '#1e4a80'; }));
await page.locator('.geStyleButton[title="기본"]').click(); await wait(300); ok('기본 견본은 색을 지움', await page.evaluate(() => !/fillColor|strokeColor|fontColor/.test(O.style)));
const dim = await page.evaluate(() => { const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  return StyleFormatPanel.prototype.defaultColorSchemes.flat().filter((c) => c.font).filter((c) => { const [a, b] = [lum(c.fill), lum(c.font)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05) < 4.5; }).map((c) => c.title); }); ok('견본 글자 명암비', !dim.length, dim.join(', '));
// 7. 빠른 도구: 크기
const w = page.locator('.ddSize input').first(); ok('빠른 도구 표시', await w.isVisible());
await w.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await page.keyboard.type('140'); await page.keyboard.press('Enter'); await wait(300);
ok('빠른 크기', await page.evaluate(() => O.geometry.width === 140 && O.geometry.height === 100 && ui.editor.graph.model.contains(O)), await page.evaluate(() => O.geometry.width + 'x' + O.geometry.height));
// 8. 최근 속성
await page.evaluate(() => { const g = ui.editor.graph; g.setCellStyles('fillColor', '#ffcc00', [O]); ui.fireEvent(new mxEventObject('styleChanged', 'keys', ['fillColor'], 'values', ['#ffcc00'], 'cells', [O])); g.setSelectionCell(A); }); await wait(500);
await page.locator('.ddChip', { hasText: '채우기' }).click(); await wait(300); ok('최근 속성 적용', await page.evaluate(() => ui.editor.graph.getCurrentCellStyle(A).fillColor === '#ffcc00'));
await page.locator('.geFormatContainer input[title="둥근 모서리"], .geFormatContainer :text-is("둥근 모서리")').first().click({ timeout: 2000 }).catch(() => undefined); await wait(300); await shot('4-recent');
// 4. 휠과 단축키
const view = () => page.evaluate(() => ({ s: ui.editor.graph.view.scale, t: ui.editor.graph.container.scrollTop, l: ui.editor.graph.container.scrollLeft }));
await page.evaluate(() => ui.editor.graph.clearSelection()); await page.mouse.move(700, 650); let v = await view(); await page.mouse.wheel(0, 150); await wait(500); let v2 = await view(); ok('휠은 위아래 스크롤', v2.s === v.s && v2.t !== v.t, JSON.stringify([v, v2]));
await page.keyboard.down('Shift'); await page.mouse.wheel(0, 100); await page.keyboard.up('Shift'); await wait(500); let v3 = await view(); ok('Shift+휠은 좌우 스크롤', v3.s === v.s && v3.l !== v2.l, JSON.stringify(v3)); await page.mouse.wheel(0, -150);
for (const [k, up] of [['Control+=', 1], ['Control+-', 0], ['Control+NumpadAdd', 1], ['Control+NumpadSubtract', 0]]) { v = await view(); await page.keyboard.press(k); await wait(700); v2 = await view(); ok(k, up ? v2.s > v.s : v2.s < v.s, `${v.s} -> ${v2.s}`); }
// 6. 선 겹침 정리: 상단 아이콘으로 실행한다(9)
ok('상단 아이콘', await page.evaluate(() => ['새', '저장', '인쇄', '선 겹침 정리'].every((t) => [...ui.toolbar.container.querySelectorAll('.geButton')].some((x) => (x.title || '').includes(t) && x.offsetWidth))), await page.evaluate(() => [...ui.toolbar.container.querySelectorAll('.geButton')].filter((x) => x.offsetWidth).map((x) => x.title).join(' | ')));
const hit = () => page.evaluate(() => { const g = ui.editor.graph, o = g.view.getState(O), p = g.view.getState(E1).absolutePoints; return p.slice(1).some((q, i) => Math.max(q.x, p[i].x) > o.x + 1 && Math.min(q.x, p[i].x) < o.x + o.width - 1 && Math.max(q.y, p[i].y) > o.y + 1 && Math.min(q.y, p[i].y) < o.y + o.height - 1); });
const h0 = await hit(); await page.click('.geToolbar [title^="선 겹침 정리"]'); await wait(800);
ok('선이 도형을 피함', h0 && !(await hit()), `${h0} -> ${await hit()}`);
ok('선 뛰어넘기', await page.evaluate(() => [E1, E2].some((x) => (ui.editor.graph.view.getState(x).routedPoints ?? []).some((p) => p.type === 1)))); await shot('5-routed');
await page.evaluate(() => ui.editor.graph.moveCells([O], 0, 60)); await wait(800); ok('도형을 옮겨도 피함', !(await hit()));
ok('새 연결선 기본값', await page.evaluate(() => { const s = ui.editor.graph.createCurrentEdgeStyle(); return s.includes('libavoidRouting=1') && s.includes('jumpStyle=arc'); }));
const r = await page.evaluate(async () => { const x = mxUtils.getXml(ui.editor.getGraphXml()); const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${x}</diagram></mxfile>`); const back = await Daedalus.fromVsdx(v.b, 'a.vsdx'); return { jump: (back.match(/jumpStyle=arc/g) ?? []).length, route: (back.match(/libavoidRouting=1/g) ?? []).length }; });
ok('저장 뒤에도 유지', r.jump >= 2 && r.route >= 2, JSON.stringify(r));
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught|Refused/.test(l)), log.filter((l) => /ERROR|Uncaught|Refused/.test(l)).join('|').slice(0, 500));
// 다시 켜도 창 자리와 최근 속성이 남는지
a = await win(); await drag(a.x + 60, a.y + 14, -300, 80); a = await win(); await wait(500); await app.close();
({ app, page, log } = await start({ DAEDALUS_USERDATA: data })); await wait(1000); b = await win();
ok('다시 켜도 창 자리 유지', Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3 && Math.abs(a.w - b.w) < 6, JSON.stringify([a, b])); ok('다시 켜도 최근 속성 유지', await page.locator('.ddChip', { hasText: '채우기' }).count() === 1);
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
