// 도형 목록 순서, 최근 속성 거르기, 모서리 반경, 도형 간격과 draw.io에 원래 있는 도형 편집 기능(스냅, 그룹, 꺾임점 등) 시험: node test/shapes.mjs [폴더]
import { start } from './lib.mjs'; import fs from 'node:fs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start(); const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const wait = (ms) => page.waitForTimeout(ms), shot = (n) => out && page.screenshot({ path: `${out}/${n}.png` }); await wait(1200);
await page.evaluate(() => { const g = ui.editor.graph, st = 'rounded=1;whiteSpace=wrap;html=1;'; g.model.beginUpdate();
  window.A = g.insertVertex(null, null, 'A', 103, 203, 120, 60, st); window.B = g.insertVertex(null, null, 'B', 307, 327, 80, 60, st); window.C = g.insertVertex(null, null, 'C', 560, 203, 120, 60, st);
  window.E = g.insertEdge(null, null, '', A, C, g.createCurrentEdgeStyle()); g.model.endUpdate(); g.clearSelection(); }); await wait(400);
const pos = (n) => page.evaluate((k) => { const g = ui.editor.graph, s = g.view.getState(window[k]), c = g.container, r = c.getBoundingClientRect(); return { x: s.getCenterX() + r.x - c.scrollLeft, y: s.getCenterY() + r.y - c.scrollTop, s: g.view.scale }; }, n);
const drag = async (x, y, X, Y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move((x + X) / 2, (y + Y) / 2, { steps: 6 }); await page.mouse.move(X, Y, { steps: 6 }); await wait(100); await page.mouse.up(); await wait(400); };
const select = async (...n) => { await page.evaluate((k) => ui.editor.graph.setSelectionCells(k.map((x) => window[x])), n); await wait(400); };
const tab = async (t) => { await page.locator('.geFormatTitle', { hasText: t }).click(); await wait(300); };
const geo = () => page.evaluate(() => [A, B, C].map((c) => [c.geometry.x, c.geometry.y]));
// 1. 일반 도형이 맨 위
const titles = await page.evaluate(() => [...document.querySelectorAll('.geSidebarContainer .geTitle')].filter((x) => x.offsetWidth).map((x) => x.innerText.trim())); const at = titles.indexOf('일반');
ok('일반 도형이 IT 도형 위', at >= 0 && at < titles.indexOf('서버·저장 장치') && titles.indexOf('연결선') > at, titles.slice(0, 9).join(' | '));
// 1-1. 도형 묶음은 고른 하나만 펼쳐지고, 다시 눌러도 접히지 않는다
const shown = () => page.evaluate(() => [...document.querySelectorAll('.ddShapes > .geTitle')].filter((t) => t.nextElementSibling.firstElementChild?.style.display !== 'none').map((t) => t.innerText.trim()).join());
const first = await shown(), group = page.locator('.ddShapes > .geTitle', { hasText: '네트워크·보안' }); await group.click(); await wait(500); const one = await shown(); await group.click(); await wait(500);
ok('고른 도형 묶음만 보임', first === '일반' && one === '네트워크·보안' && await shown() === one && await page.locator('.ddShapes .geItem:visible').count() > 5, [first, one, await shown()].join(' | '));
// 7. 스냅: 줄이 거의 맞으면 다른 도형에 맞춰진다
const a = await pos('A'), b = await pos('B'); await drag(b.x + 20 * b.s, b.y + 15 * b.s, b.x + 20 * b.s, a.y + 15 * b.s + 2); ok('다른 도형에 맞춰 스냅', (await geo())[1][1] === 203, JSON.stringify(await geo()));
// 22. 모서리 반경
await select('A'); await tab('스타일'); const r = page.locator('.ddRow input[title="모서리 반경"]'); ok('지금 반경 표시', await r.inputValue() === '9', await r.inputValue());
await r.fill('20'); await r.press('Enter'); await wait(400);
ok('반경 바꾸기', await page.evaluate(() => { const s = ui.editor.graph.view.getState(A); return Math.abs(s.shape.getArcSize(s.width / s.shape.scale, s.height / s.shape.scale) - 20) < 0.01; }) && await r.inputValue() === '20', await page.evaluate(() => A.style)); await shot('1-radius');
const back = await page.evaluate(async () => { const x = mxUtils.getXml(ui.editor.getGraphXml()); const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${x}</diagram></mxfile>`); return Daedalus.fromVsdx(v.b, 'a.vsdx'); }); ok('저장 뒤에도 반경 유지', /arcSize=40/.test(back) && /absoluteArcSize=1/.test(back));
await r.fill('0'); await r.press('Enter'); await wait(400); ok('0이면 각진 모서리', await page.evaluate(() => ui.editor.graph.getCurrentCellStyle(A).rounded == 0) && await r.inputValue() === '0');
await page.evaluate(() => ui.editor.undoManager.undo()); await wait(300); ok('한 번에 되돌리기', await page.evaluate(() => { const s = ui.editor.graph.getCurrentCellStyle(A); return s.rounded == 1 && s.arcSize == 40; }));
// 2. 고른 대상에 쓸 수 있는 최근 속성만
await page.evaluate(() => { for (const [k, v, c] of [['fillColor', '#ffcc00', A], ['endArrow', 'block', E]]) ui.fireEvent(new mxEventObject('styleChanged', 'keys', [k], 'values', [v], 'cells', [c])); });
const chips = async () => (await page.locator('.ddChip').allInnerTexts()).join(' ');
await select('A'); let c = await chips(); ok('도형에는 도형 속성만', c.includes('채우기') && !c.includes('선 끝'), c); await select('E'); c = await chips(); ok('선에는 선 속성만', c.includes('선 끝') && !c.includes('채우기'), c);
await page.evaluate(() => ui.editor.graph.clearSelection()); await wait(300); c = await chips(); ok('고르지 않으면 모두 표시', c.includes('선 끝') && c.includes('채우기'), c);
// 16. 순서 단추가 잘리지 않는지
await select('A'); await tab('배치'); const layer = await page.evaluate(() => { const box = ui.formatContainer.getBoundingClientRect(); return ['맨 앞으로 가져오기', '맨 뒤로 보내기', '앞으로 가져오기', '뒤로 보내기'].map((t) => { const x = [...ui.formatContainer.querySelectorAll('button')].find((e) => e.textContent === t)?.getBoundingClientRect(); return !!x && x.width > 50 && x.right <= box.right; }); });
ok('앞뒤 순서 단추 네 개가 보임', layer.every(Boolean), layer.join()); await shot('3-order');
// 6. 간격
await select('C', 'B', 'A'); await tab('배치'); const gap = page.locator('.ddRow input[title="도형 간격"]'); await gap.fill('35'); await page.locator('.ddRow button', { hasText: '가로' }).click(); await wait(400);
ok('가로 간격', JSON.stringify((await geo()).map((q) => q[0])) === '[103,258,373]', JSON.stringify(await geo())); await gap.scrollIntoViewIfNeeded(); await shot('2-gap');
await page.locator('.ddRow button', { hasText: '세로' }).click(); await wait(400); const y = (await geo()).map((q) => q[1]).sort((p, q) => p - q); ok('세로 간격', y[0] === 203 && y[1] === 298 && y[2] === 393, y.join());
await page.evaluate(() => { ui.editor.undoManager.undo(); ui.editor.undoManager.undo(); }); await wait(300); ok('간격 되돌리기', (await geo())[2][0] === 560);
// 3, 4, 17. 그룹
await page.evaluate(() => ui.editor.graph.container.focus()); await select('A', 'B'); await page.keyboard.press('Control+g'); await wait(300); const g = await page.evaluate(() => A.parent === B.parent && A.parent !== ui.editor.graph.getDefaultParent()); ok('그룹', g);
const p = await pos('A'); await page.evaluate(() => ui.editor.graph.clearSelection()); await page.mouse.click(p.x, p.y + 12); await wait(700); const s1 = await page.evaluate(() => ui.editor.graph.getSelectionCell() === A.parent); await page.mouse.click(p.x, p.y + 12); await wait(700);
ok('그룹 안 도형 고르기', s1 && await page.evaluate(() => ui.editor.graph.getSelectionCell() === A));
await page.evaluate(() => ui.editor.graph.setSelectionCell(A.parent)); await page.keyboard.press('Control+Shift+u'); await wait(300); ok('그룹 해제', await page.evaluate(() => A.parent === ui.editor.graph.getDefaultParent()));
// 10, 11. 복제와 삭제
await select('B'); const n = () => page.evaluate(() => ui.editor.graph.getChildVertices().length); const n0 = await n(); await page.keyboard.press('Control+d'); await wait(300); const n1 = await n(); await page.keyboard.press('Delete'); await wait(300); ok('복제와 삭제', n1 === n0 + 1 && await n() === n0, `${n0} ${n1} ${await n()}`);
// 23. 꺾임점: 꺾은선, 곡선, 직선에서 선 가운데를 끈다
for (const [name, st] of [['꺾은선', {}], ['곡선', { curved: '1' }], ['직선', { edgeStyle: 'none', curved: '0' }]]) {
  await page.evaluate((o) => { const G = ui.editor.graph, q = E.geometry.clone(); q.points = null; G.model.setGeometry(E, q); for (const k in o) G.setCellStyles(k, o[k], [E]); G.moveCells([B], 0, 300 - B.geometry.y); G.setSelectionCell(E); }, st); await wait(500);
  const e = await pos('E'); await drag(e.x, e.y, e.x, e.y - 60); ok('꺾임점 끌기: ' + name, await page.evaluate(() => E.geometry.points?.length > 0));
}
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught|Refused/.test(l)), log.filter((l) => /ERROR|Uncaught|Refused/.test(l)).join('|').slice(0, 500));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
