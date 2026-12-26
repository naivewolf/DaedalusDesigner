// 직접 긋는 안내선(추가, 옮기기, 지우기, 붙기, 저장)과 속성 이름 한글 시험: node test/guides.mjs [폴더]
import { start } from './lib.mjs'; import fs from 'node:fs'; import { unzipSync, strFromU8 } from 'fflate';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start(); const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const wait = (ms) => page.waitForTimeout(ms), shot = (n) => out && page.screenshot({ path: `${out}/${n}.png` }); await wait(1200);
const style = () => page.evaluate(() => /ddGuides=([^;]*)/.exec(ui.editor.graph.model.root.style ?? '')?.[1] ?? '');
const lines = () => page.evaluate(() => document.querySelectorAll('.ddGuides line').length);
const at = (x, y) => page.evaluate(([X, Y]) => { const g = ui.editor.graph, v = g.view, c = g.container, r = c.getBoundingClientRect(); return [(X + v.translate.x) * v.scale + r.x - c.scrollLeft, (Y + v.translate.y) * v.scale + r.y - c.scrollTop]; }, [x, y]);
const drag = async (a, b, name) => { const p = await at(...a), q = await at(...b); await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 4 }); await page.mouse.move(...q, { steps: 4 }); await wait(80); if (name) await shot(name); await page.mouse.up(); await wait(250); };
const set = (s) => page.evaluate((v) => { const m = ui.editor.graph.model; m.setStyle(m.root, v ? 'ddGuides=' + v : ''); }, s);
// 추가
await page.click('.geMenubar >> text="보기"'); await wait(300); await shot('1-menu'); await page.locator('.mxPopupMenu >> text="세로 안내선 추가"').click(); await wait(300);
ok('보기 메뉴로 추가', /^v\d+$/.test(await style()) && await lines() === 1, await style());
await page.locator('.ddRow', { hasText: '안내선' }).locator('button', { hasText: '가로' }).click(); await wait(300); ok('속성창 단추로 추가', /^v\d+,h\d+$/.test(await style()) && await lines() === 2, await style());
await page.evaluate(() => { ui.actions.get('ddGuideV').funct(); ui.actions.get('ddGuideV').funct(); }); const three = (await style()).split(',').filter((s) => s[0] === 'v'); ok('이어서 추가하면 겹치지 않음', new Set(three).size === 3, three.join());
// 옮기기, 되돌리기, 지우기
await set('v300,h200'); await wait(200); await drag([300, 500], [403, 520], '2-move'); ok('끌어서 옮기기(격자에 맞춤)', await style() === 'v400,h200', await style());
await page.evaluate(() => ui.editor.undoManager.undo()); await wait(200); ok('되돌리기', await style() === 'v300,h200' && await lines() === 2, await style());
const p0 = await at(300, 500), p1 = await at(413, 500); await page.mouse.move(...p0); await page.mouse.down(); await page.mouse.move(...p1, { steps: 4 }); await page.keyboard.press('Escape'); await page.mouse.up(); await wait(200); ok('Esc로 그만두기', await style() === 'v300,h200', await style());
const scroll = () => page.evaluate(() => { const c = ui.editor.graph.container; return [c.scrollLeft, c.scrollTop].join(); });
const s0 = await scroll(); await drag([300, 500], [340, 500]); ok('안내선을 끌 때 화면은 그대로', await scroll() === s0 && await style() === 'v340,h200', await style());
await drag([600, 200], [600, -6]); ok('용지 밖에 놓으면 지워짐', await style() === 'v340', await style());
// 도형이 먼저, 영역 상자 안의 빈 곳에서는 안내선을 잡는다
await page.evaluate(() => { const g = ui.editor.graph, st = 'whiteSpace=wrap;html=1;'; window.A = g.insertVertex(null, null, 'A', 300, 300, 100, 60, st); window.Z = g.insertVertex(null, null, '', 280, 450, 160, 150, st + 'container=1;collapsible=0;'); g.clearSelection(); }); await wait(300);
await drag([341, 330], [441, 330]); ok('도형 위에서는 도형이 움직임', await style() === 'v340' && await page.evaluate(() => A.geometry.x === 400), await style() + ' ' + await page.evaluate(() => A.geometry.x));
await page.evaluate(() => ui.editor.graph.clearSelection()); await drag([340, 520], [380, 520]); ok('영역 상자 위에서도 안내선을 잡음', await style() === 'v380' && await page.evaluate(() => Z.geometry.x === 280), await style());
// 붙기: 왼쪽, 가운데, 오른쪽
await page.evaluate(() => ui.editor.graph.model.remove(Z)); await set('v513,h433'); await wait(200);
for (const [n, x] of [['왼쪽', 513], ['가운데', 463], ['오른쪽', 413]]) { await page.evaluate(() => { const g = ui.editor.graph, m = A.geometry.clone(); m.x = 700; m.y = 300; g.model.setGeometry(A, m); g.clearSelection(); }); await wait(100); await drag([710, 310], [x + 10 + 5, 306], n === '왼쪽' ? '3-snap' : null); ok('안내선에 붙음: ' + n, await page.evaluate(() => A.geometry.x) === x, await page.evaluate(() => A.geometry.x)); }
await page.evaluate(() => { const g = ui.editor.graph, m = A.geometry.clone(); m.x = 700; m.y = 300; g.model.setGeometry(A, m); g.clearSelection(); }); await wait(100); await drag([710, 310], [690, 433 - 60 + 10 + 5]); ok('안내선에 붙음: 아래', await page.evaluate(() => A.geometry.y) === 373, await page.evaluate(() => A.geometry.y));
// 확대, 페이지마다 따로
await page.evaluate(() => ui.editor.graph.zoomTo(1.5)); await wait(400); ok('확대해도 자리가 맞음', await page.evaluate(() => { const g = ui.editor.graph, v = g.view; return Math.abs(document.querySelector('.ddGuides line').getAttribute('x1') - (513 + v.translate.x) * v.scale) < 0.01; }));
await page.evaluate(() => { ui.editor.graph.zoomTo(0.76); ui.insertPage(); }); await wait(500); ok('새 페이지에는 없음', await lines() === 0); await page.evaluate(() => ui.selectPage(ui.pages[0])); await wait(500); ok('돌아오면 그대로', await style() === 'v513,h433' && await lines() === 2, await style());
// 그림 내보내기에는 나오지 않고, .vsdx에는 남는다
await set('v513,h433.25'); ok('그림에는 안 나옴', !(await page.evaluate(() => Daedalus.svg())).includes('0f8f7e'));
const save = (x) => page.evaluate(async (s) => { const v = await Daedalus.toVsdx(s ?? mxUtils.getXml(ui.getXmlFileData(true, false, true))); return { b: b64(v.b), back: await Daedalus.fromVsdx(v.b, 'a.vsdx') }; }, x);
const plain = (x) => page.evaluate((s) => { const d = mxUtils.parseXml(s).getElementsByTagName('diagram')[0]; const m = d.getElementsByTagName('mxGraphModel')[0] ?? mxUtils.parseXml(Graph.decompress(mxUtils.getTextContent(d))).documentElement; return { g: /ddGuides=([^;"]*)/.exec(mxUtils.getXml(m))?.[1] ?? '', n: m.getElementsByTagName('mxCell').length }; }, x);
const a = await save(), r1 = await plain(a.back), a2 = await save(a.back), r2 = await plain(a2.back); ok('저장하고 다시 열어도 유지', r1.g === 'v513,h433.25' && r2.g === r1.g && r1.n === 3 && r2.n === 3, JSON.stringify([r1, r2]));
const xml = strFromU8(unzipSync(Buffer.from(a.b, 'base64'))['visio/pages/page1.xml']); ok('Visio 안내선 도형', (xml.match(/Type='Guide'/g) ?? []).length === 2 && /N='PinX' V='5\.13'/.test(xml), xml.match(/<Shape [^>]*Type='Guide'.*?<\/Shape>/)?.[0]); if (out) fs.writeFileSync(`${out}/guides.vsdx`, Buffer.from(a.b, 'base64'));
await page.evaluate(() => { const g = ui.editor.graph, m = A.geometry.clone(); m.x = -300; m.y = -200; g.model.setGeometry(A, m); }); const far = await plain((await save()).back); ok('도형이 용지 밖에 있어도 자리가 맞음', far.g === 'v513,h433.25', far.g);
// 가이드 지우기
await page.evaluate(() => ui.actions.get('ddGuideClear').funct()); ok('모두 지우기', await style() === '' && await lines() === 0);
// 속성 이름
await page.evaluate(() => { const g = ui.editor.graph, m = A.geometry.clone(); m.x = 200; m.y = 200; g.model.setGeometry(A, m); g.setSelectionCell(A); }); await wait(500); await page.locator('.geFormatTitle').first().click(); await wait(300);
const rows = await page.evaluate(() => [...ui.formatContainer.querySelectorAll('.geProperties .gePropNonHeaderRow')].filter((r) => !['id', 'shape'].includes(r.dataset.pname ?? r.getAttribute('data-pName'))).map((r) => r.children[0].textContent + '=' + (r.children[1]?.textContent ?? '')));
const eng = rows.filter((s) => /[A-Za-z]{3,}/.test(s)); ok('속성 표가 한글', rows.length > 40 && !eng.length, rows.length + '개 ' + eng.join(', ')); await page.locator('.geProperties').scrollIntoViewIfNeeded().catch(() => undefined); await page.evaluate(() => { const t = ui.formatContainer.querySelector('.geProperties'); t.scrollIntoView(); }); await wait(200); await shot('4-props');
await page.evaluate(() => { const td = [...ui.formatContainer.querySelectorAll('.gePropNonHeaderRow')].find((r) => r.children[0].textContent === '선 끝 처리').children[1]; td.click(); }); const sel = page.locator('.geProperties select'); const opts = await sel.locator('option').allInnerTexts(); await sel.selectOption({ index: 1 }); await wait(300); ok('한글로 골라도 값은 그대로 저장', /lineCap=(round|square)/i.test(await page.evaluate(() => A.style)) && opts.every((s) => /[가-힣]/.test(s)), opts.join() + ' / ' + await page.evaluate(() => A.style));
const miss = await page.evaluate(() => { const f = BaseFormatPanel.prototype.getPropertyName, names = new Set(), en = new Set(), seen = new Set(); const add = (a) => { for (const p of a ?? []) if (p?.dispName) { names.add(p.dispName); if (!p.enumNames) for (const e of p.enumList ?? []) en.add(String(e.dispName)); } };
  add(Editor.commonProperties); add(Editor.commonEdgeProperties); add(Editor.commonVertexProperties); for (const k in mxCellRenderer.defaultShapes) { const q = mxCellRenderer.defaultShapes[k].prototype?.customProperties; if (q && !seen.has(q)) { seen.add(q); add(q); } } const no = (s) => [...s].filter((n) => !/[가-힣]/.test(f(n))); return { n: names.size, names: no(names), e: en.size, en: no(en) }; });
ok(`속성 이름 ${miss.n}개가 모두 한글`, !miss.names.length, miss.names.join('|')); console.log(`선택값 ${miss.e}개 가운데 영어로 둔 것 ${miss.en.length}개:`, miss.en.join('|'));
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught/.test(l)), log.filter((l) => /ERROR|Uncaught/.test(l)).join('|').slice(0, 500));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
