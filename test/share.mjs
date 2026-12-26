// 속성 공유 시험: 묶기, 함께 바뀌기, 다른 탭, 되돌리기, 잠긴 도형, 복사, 공유 표시, 화면 아래 좌표와 개수, 해제, 저장: node test/share.mjs [그림 파일]
import { start } from './lib.mjs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start(); const wait = (ms) => page.waitForTimeout(ms); await wait(1000);
const cell = (id, x, style) => `<mxCell id="${id}" value="${id}" style="${style}html=1;" vertex="1" parent="1"><mxGeometry x="${x}" y="40" width="100" height="50" as="geometry"/></mxCell>`;
const sheet = (id, body) => `<diagram id="${id}" name="${id}"><mxGraphModel page="1" pageWidth="1169" pageHeight="827"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${body}</root></mxGraphModel></diagram>`;
await page.evaluate((x) => Daedalus.doc.show(x, 's.vsdx', null), '<mxfile>' + sheet('p1', cell('a', 40, 'fillColor=#ff0000;') + cell('b', 200, 'ellipse;strokeWidth=3;') + cell('c', 360, 'rounded=0;') + cell('d', 520, 'rounded=0;')
  + '<mxCell id="e" style="edgeStyle=orthogonalEdgeStyle;endArrow=block;html=1;" edge="1" parent="1" source="a" target="d"><mxGeometry relative="1" as="geometry"/></mxCell>') + sheet('p2', cell('z', 40, 'rounded=0;')) + '</mxfile>'); await wait(800);
const style = (id, p = 0) => page.evaluate(([id, p]) => { const w = (c) => (c.id === id ? c : (c.children ?? []).map(w).find(Boolean)), pg = ui.pages[p]; ui.updatePageRoot(pg); return w(pg === ui.currentPage ? ui.editor.graph.model.root : pg.root).style; }, [id, p]);
const pick = (...ids) => page.evaluate((ids) => { const g = ui.editor.graph; g.setSelectionCells(ids.map((i) => g.model.getCell(i))); }, ids);
const run = (name) => page.evaluate((n) => ui.actions.get(n).funct(), name), set = (id, k, v) => page.evaluate(([id, k, v]) => { const g = ui.editor.graph; g.setCellStyles(k, v, [g.model.getCell(id)]); }, [id, k, v]);
const undo = () => page.evaluate(() => ui.editor.undoManager.undo()), saved = () => page.evaluate(() => mxUtils.getXml(ui.getXmlFileData(true, false, true)));
const enabled = (n) => page.evaluate((n) => ui.actions.get(n).isEnabled(), n);

await pick('a'); ok('하나만 고르면 공유할 수 없음', !(await enabled('ddShare')) && !(await enabled('ddUnshare')));
await pick('a', 'b', 'e'); await run('ddShare'); let b = await style('b'), e = await style('e');
ok('공유하면 처음 고른 것의 모양이 됨', b.includes('fillColor=#ff0000') && !b.includes('strokeWidth=3') && b.startsWith('ellipse') && e.includes('edgeStyle=orthogonalEdgeStyle') && e.includes('endArrow=block'), b + ' | ' + e);
const x0 = await saved(); await set('b', 'strokeColor', '#00ff00'); ok('하나를 바꾸면 모두 바뀜', (await style('a')).includes('strokeColor=#00ff00') && (await style('e')).includes('strokeColor=#00ff00') && !(await style('c')).includes('strokeColor'));
await undo(); ok('한 번에 되돌리기', (await saved()) === x0); await page.evaluate(() => ui.editor.undoManager.redo()); ok('다시 하기', (await style('a')).includes('strokeColor=#00ff00'));
await set('a', 'strokeColor', null); ok('없앤 속성도 함께 없어짐', !(await style('b')).includes('strokeColor'));
await set('a', 'shape', 'hexagon'); await set('e', 'endArrow', 'open'); ok('도형 종류와 선 전용 속성은 따로', !(await style('b')).includes('hexagon') && !(await style('b')).includes('endArrow'));
await set('b', 'locked', '1'); await set('a', 'fillColor', '#0000ff'); ok('잠긴 도형은 그대로, 잠금은 번지지 않음', (await style('b')).includes('fillColor=#ff0000') && !(await style('a')).includes('locked')); await undo(); await undo();
await pick('c', 'a'); await run('ddShare'); ok('이미 있는 묶음에 들어감', (await style('c')).includes('fillColor=#ff0000') && /ddShare=[^;]+/.exec(await style('c'))[0] === /ddShare=[^;]+/.exec(await style('a'))[0]);

// 다른 탭으로 복사한 것
await page.evaluate(() => { const g = ui.editor.graph, x = g.cloneCells([g.model.getCell('a')])[0]; ui.selectPage(ui.pages[1]); x.id = 'copy'; g.model.add(g.getDefaultParent(), x); ui.selectPage(ui.pages[0]); }); await wait(300);
const x1 = await saved(); await set('c', 'fillColor', '#123456'); const x2 = await saved();
ok('다른 탭에 복사한 것도 바뀌고 저장됨', (await style('copy', 1)).includes('#123456') && x2.split('fillColor=#123456').length === 6, x2.split('fillColor=#123456').length - 1);
const roots = (x) => x.match(/<root>.*?<\/root>/gs).join(); await undo(); ok('다른 탭까지 되돌리기', roots(await saved()) === roots(x1));
await page.evaluate(() => { const g = ui.editor.graph; ui.setDefaultStyle(g.model.getCell('a')); });
ok('기본 스타일로 정해도 새 도형은 묶이지 않음', !(await page.evaluate(() => JSON.stringify([ui.editor.graph.currentVertexStyle, ui.editor.graph.currentEdgeStyle]))).includes('ddShare'));
// 공유 표시: 묶음마다 번호와 색이 다르고, 개수가 늘 보인다
const labels = () => page.evaluate(() => { const o = {}; ui.editor.graph.view.states.visit((_k, s) => { const v = s.overlays?.getValues()[0]; if (v) { const t = decodeURIComponent(v.image); o[s.cell.id] = />(공유[^<]*)</.exec(t)[1] + ' ' + /fill="(#\w+)"/.exec(t)[1]; } }); return o; });
await page.evaluate(() => { const g = ui.editor.graph, p = g.getDefaultParent(); g.setSelectionCells([g.insertVertex(p, 'x1', 'x1', 40, 200, 100, 50), g.insertVertex(p, 'x2', 'x2', 200, 200, 100, 50)]); ui.actions.get('ddShare').funct(); }); await wait(300);
const shown = () => page.evaluate(() => { const v = ui.editor.graph.view.getState(ui.editor.graph.model.getCell('a')).overlays?.getValues()[0]; return v ? />([^<>]+)<\/text>/.exec(decodeURIComponent(v.image))[1] + ' ' + Math.round(v.bounds.width) : '없음'; });
const choose = async (name) => { await page.click('.geMenubar >> text="보기"'); await page.locator('.mxPopupMenu td', { hasText: '속성 공유 표시' }).first().hover(); await wait(500); await page.locator('.mxPopupMenu td', { hasText: new RegExp(`^${name}$`) }).first().click(); await wait(200); };
const small = await shown(); ok('처음에는 번호만 든 작은 아이콘', /^1 1\d$/.test(small), small);
await page.evaluate(() => ui.editor.graph.clearSelection()); await wait(200);
const body = await page.evaluate(() => { const g = ui.editor.graph, s = g.view.getState(g.model.getCell('x1')), r = g.container.getBoundingClientRect(); return { x: r.left + s.x - g.container.scrollLeft + 12, y: r.top + s.y - g.container.scrollTop + 10 }; });
const foot = () => page.locator('.ddStatus').innerText().then((t) => t.replace(/\s+/g, ' '));
await page.mouse.move(body.x, body.y); await page.mouse.move(body.x + 2, body.y); await wait(200); const over = await foot();
const [mx, my] = (/X (-?\d+)pt, Y (-?\d+)pt/.exec(over) ?? []).slice(1).map(Number), k = await page.evaluate(() => ui.editor.graph.view.scale);
ok('화면 아래에 좌표와 개수', Math.abs(mx - (40 + 14 / k)) <= 2 && Math.abs(my - (200 + 10 / k)) <= 2 && over.includes('속성 공유 2: 2개'), over);
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
await page.mouse.move(5, 300); await wait(100); ok('도면을 벗어나면 비움', (await foot()).trim() === '좌표 –', await foot());
await pick('a', 'x1'); ok('고른 것의 개수', (await foot()).includes('속성 공유 1: 5개 (다른 탭 1개), 속성 공유 2: 2개'), await foot());
await choose('끄기'); ok('표시 끄기', (await shown()) === '없음', await shown()); await choose('이름표'); ok('이름표로 보기', (await shown()).startsWith('공유 1 '), await shown());
let two = await labels(); ok('묶음마다 번호와 색이 다름', two.a.startsWith('공유 1 ') && two.b === two.a && two.x1.startsWith('공유 2 ') && two.x1.slice(-7) !== two.a.slice(-7), JSON.stringify(two));
await page.evaluate(() => { const g = ui.editor.graph; g.removeCells([g.model.getCell('x1')]); }); await wait(300); await pick('x2'); ok('하나를 지우면 개수도 바뀜', (await foot()).includes('속성 공유 2: 1개'), await foot());
await page.evaluate(() => { const g = ui.editor.graph; g.removeCells([g.model.getCell('x2')]); }); await wait(300);
await page.evaluate(() => ui.editor.graph.clearSelection()); await wait(300);
const marks = () => page.evaluate(() => { const o = []; ui.editor.graph.view.states.visit((_k, s) => { if (s.overlays?.getValues().length) o.push(s.cell.id); }); return o.sort().join(); });
ok('공유한 것에만 표시', (await marks()) === 'a,b,c,e', await marks());
const at = await page.evaluate(() => { const s = ui.editor.graph.view.getState(ui.editor.graph.model.getCell('b')), n = s.overlays.getValues()[0].node.getBoundingClientRect(); return { x: n.x + n.width / 2, y: n.y + n.height / 2 }; });
await page.mouse.move(at.x, at.y); await page.mouse.move(at.x + 1, at.y); await wait(1200);
const tip = await page.evaluate(() => [...document.querySelectorAll('.mxTooltip')].map((n) => n.innerText).join()); ok('표시에 마우스를 올리면 하는 일을 알림', tip.includes('공유 1을(를) 모두'), tip);
await page.mouse.click(at.x, at.y); await wait(400); const sel = await page.evaluate(() => ui.editor.graph.getSelectionCells().map((c) => c.id).sort().join()); ok('표시를 누르면 함께 공유한 것을 고름', sel === 'a,b,c,e', sel);
const mark = await page.evaluate(() => { const s = ui.editor.graph.view.getState(ui.editor.graph.model.getCell('b')); return s.overlays.getValues()[0].image.slice(-60); });
ok('내보낸 그림과 인쇄에는 표시가 없음', !(await page.evaluate(() => Daedalus.svg() + Daedalus.printPages().map((p) => p.svg).join(''))).includes(mark));
// .vsdx로 저장하고 다시 열기
const back = await page.evaluate(async (x) => { const r = await Daedalus.toVsdx(x); return Daedalus.fromVsdx(r.b, 's.vsdx'); }, x1); ok('.vsdx에 남음', back.split('ddShare=').length === x1.split('ddShare=').length, back.split('ddShare=').length - 1);
// 다른 파일을 열면 번호를 1부터 매긴다
await page.evaluate((x) => { window.keep = mxUtils.getXml(ui.getXmlFileData(true, false, true)); Daedalus.doc.show(x.replace(/ddShare=[^;]+/g, 'ddShare=other'), 't.vsdx', null); }, x1); await wait(500); const other = await labels(); await pick('a'); ok('다른 파일은 1번부터', other.a?.startsWith('공유 1 ') && (await foot()).includes('속성 공유 1:'), other.a + ' / ' + await foot());
await page.evaluate(() => Daedalus.doc.show(window.keep, 's.vsdx', null)); await wait(500);
// 오른쪽 단추 메뉴로 해제
await pick('c'); await page.evaluate(() => { const g = ui.editor.graph, s = g.view.getState(g.model.getCell('c')), r = g.container.getBoundingClientRect(); g.popupMenuHandler.popup(r.left + 60, r.top + 60, s.cell, new MouseEvent('contextmenu')); }); await wait(300);
const item = page.locator('.mxPopupMenu td', { hasText: '속성 공유 해제' }).first(); ok('오른쪽 단추 메뉴에 나옴', await item.isVisible()); await item.click(); await wait(300);
await set('a', 'fillColor', '#abcdef'); ok('해제하면 표시도 없어짐', (await marks()) === 'a,b,e', await marks()); ok('해제하면 따로 바뀜', !(await style('c')).includes('ddShare') && !(await style('c')).includes('#abcdef') && (await style('b')).includes('#abcdef'));
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught/.test(l)), log.filter((l) => /PAGEERROR|Uncaught/.test(l)).join('|').slice(0, 500));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
