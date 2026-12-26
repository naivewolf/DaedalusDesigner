// 도형을 끌 때 다른 도형의 왼쪽·가운데·오른쪽·위·아래와 용지에 맞춰 붙는지 시험: node test/snap.mjs [폴더]
import { start } from './lib.mjs'; import fs from 'node:fs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start(); const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const wait = (ms) => page.waitForTimeout(ms); await wait(1200);
await page.evaluate(() => { const g = ui.editor.graph, st = 'whiteSpace=wrap;html=1;'; g.model.beginUpdate();
  window.Z = g.insertVertex(null, null, '영역', 260, 160, 260, 110, st + 'container=1;collapsible=0;verticalAlign=top;'); window.A = g.insertVertex(Z, null, 'A', 43, 43, 120, 60, st);
  window.Y = g.insertVertex(null, null, '영역 2', 520, 350, 300, 240, st + 'container=1;collapsible=0;verticalAlign=top;'); window.B = g.insertVertex(null, null, 'B', 0, 0, 86, 44, st); g.model.endUpdate(); g.clearSelection(); });
// B를 (x, y)에서 끌어 화면 dx, dy 픽셀만큼 옮긴 뒤의 자리(도면 기준)
const drag = async (parent, x, y, dx, dy, o = {}) => {
  const p = await page.evaluate(([par, X, Y]) => { const g = ui.editor.graph, m = B.geometry.clone(), P = par ? window[par] : g.getDefaultParent(); m.x = X; m.y = Y; g.model.beginUpdate(); g.model.add(P, B); g.model.setGeometry(B, m); g.model.endUpdate(); g.clearSelection();
    const s = g.view.getState(B), c = g.container, r = c.getBoundingClientRect(); return [s.x + 14 + r.x - c.scrollLeft, s.y + 12 + r.y - c.scrollTop]; }, [parent, x, y]);
  await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + dx / 2, p[1] + dy / 2, { steps: 4 }); if (o.key) await page.keyboard.down(o.key);
  await page.mouse.move(p[0] + dx, p[1] + dy, { steps: 4 }); await wait(60);
  const line = await page.evaluate(() => { const G = ui.editor.graph.graphHandler.guide; return ['guideX', 'guideY'].map((k) => !!G?.[k] && G[k].node.style.visibility === 'visible'); }); if (o.shot && out) await page.screenshot({ path: `${out}/${o.shot}.png` });
  await page.mouse.up(); if (o.key) await page.keyboard.up(o.key); await wait(60);
  return page.evaluate((l) => { const g = ui.editor.graph, s = g.view.getState(B), v = g.view; return { x: s.x / v.scale - v.translate.x, y: s.y / v.scale - v.translate.y, line: l }; }, line);
};
const near = (a, b) => Math.abs(a - b) < 0.05;
// A의 자리: x 303~423, y 203~263. B의 크기: 86 x 44
const AT = [['왼쪽', 'x', 303], ['가운데', 'x', 320], ['오른쪽', 'x', 337], ['위', 'y', 203], ['세로 가운데', 'y', 211], ['아래', 'y', 219]];
for (const z of [0.6, 1, 1.5]) {
  await page.evaluate((k) => { const g = ui.editor.graph; g.zoomTo(k); }, z); await wait(300); await page.evaluate(() => { const g = ui.editor.graph, s = g.view.getState(Z); g.container.scrollLeft = s.x - 60; g.container.scrollTop = s.y - 60; }); await wait(200);
  for (const [name, k, at] of AT) for (const off of [-3, 3]) {
    // 가장 가까운 줄이 목표가 되도록 이웃한 줄(17, 8 간격)보다 덜 벗어나게 끈다.
    const sx = 520, sy = 310; const r = k === 'x' ? await drag(null, sx, sy, (at - sx) * z + off * Math.min(1, z), 9) : await drag(null, sx, sy, 9, (at - sy) * z + off * Math.min(1, z));
    ok(`${z * 100}% ${name}에 붙음 (${off}px)`, near(r[k], at) && r.line[k === 'x' ? 0 : 1], JSON.stringify(r));
  }
  const far = await drag(null, 520, 310, (303 - 520) * z - 7, 9); ok(`${z * 100}% 7px 떨어져도 붙음`, near(far.x, 303), JSON.stringify(far));
}
await page.evaluate(() => { const g = ui.editor.graph; g.zoomTo(1); }); await wait(300); await page.evaluate(() => { const g = ui.editor.graph, s = g.view.getState(Z); g.container.scrollLeft = s.x - 60; g.container.scrollTop = s.y - 60; }); await wait(200);
let r = await drag(null, 560, 310, 337 - 560 + 3, 211 - 310 + 3, { shot: '1-both' }); ok('가로와 세로에 한꺼번에 붙음', near(r.x, 337) && near(r.y, 211), JSON.stringify(r));
ok('놓으면 맞춤선이 사라짐', await page.evaluate(() => !document.querySelector('.ddSnap')));
// 크기가 같은 도형을 바로 아래로 끌면 왼쪽·가운데·오른쪽 줄이 함께 나오고, 줄은 두 도형 밖까지 이어진다
await page.evaluate(() => { const g = ui.editor.graph; window.C = g.insertVertex(null, null, 'C', 560, 330, 120, 60, 'whiteSpace=wrap;html=1;'); g.clearSelection(); }); await wait(100);
const cp = await page.evaluate(() => { const g = ui.editor.graph, s = g.view.getState(C), c = g.container, q = c.getBoundingClientRect(); return [s.x + 14 + q.x - c.scrollLeft, s.y + 12 + q.y - c.scrollTop]; });
await page.mouse.move(...cp); await page.mouse.down(); await page.mouse.move(cp[0] - 100, cp[1], { steps: 4 }); await page.mouse.move(cp[0] - 257 + 3, cp[1] + 3, { steps: 4 }); await wait(80);
const seen = await page.evaluate(() => { const v = ui.editor.graph.view, n = (l, k) => +l.getAttribute(k); return [...document.querySelectorAll('.ddSnap line')].filter((l) => n(l, 'x1') === n(l, 'x2')).map((l) => [n(l, 'x1') - v.translate.x, n(l, 'y1') - v.translate.y, n(l, 'y2') - v.translate.y].map(Math.round)); });
if (out) await page.screenshot({ path: `${out}/3-lines.png` }); await page.mouse.up(); await wait(60);
ok('왼쪽·가운데·오른쪽 줄이 함께 보임', JSON.stringify(seen.map((l) => l[0])) === '[303,363,423]' && seen.every((l) => l[1] < 203 && l[2] > 390), JSON.stringify(seen));
await page.evaluate(() => { ui.editor.graph.model.remove(C); });
r = await drag(null, 520, 310, 303 - 520 + 4, 9, { key: 'Alt' }); ok('Alt를 누르면 붙지 않음', !near(r.x, 303) && !r.line[0], JSON.stringify(r));
// 영역 2 안에서 끌어도 영역 1 안의 도형을 본다
await page.evaluate(() => { const g = ui.editor.graph, m = A.geometry.clone(); m.y = 340; g.model.setGeometry(A, m); const q = Z.geometry.clone(); q.height = 420; g.model.setGeometry(Z, q); }); // A: y 500~560
r = await drag('Y', 60, 180, 5, 500 - 530 - 3); ok('다른 영역 안의 도형에 붙음', near(r.y, 500) && r.line[1] && await page.evaluate(() => B.parent === Y), JSON.stringify(r));
const mid = await page.evaluate(() => { const g = ui.editor.graph, s = g.view.scale, t = g.view.translate, c = g.container; const w = g.pageFormat.width * g.pageScale; c.scrollLeft = (w / 2 + t.x) * s - 500; return w / 2; }); await wait(200);
r = await drag(null, Math.round(mid) - 150, 700, 150 - 43 + 5, 13); ok('용지 가운데에 붙음', Math.abs(r.x + 43 - mid) <= 0.5 && r.line[0], JSON.stringify([r, mid]));
await page.evaluate(() => { const g = ui.editor.graph, m = A.geometry.clone(); m.y = 43; g.model.setGeometry(A, m); g.model.remove(B); g.model.remove(Y); const s = g.view.getState(Z); g.container.scrollLeft = s.x - 200; g.container.scrollTop = s.y - 60; g.clearSelection(); }); await wait(300);
// 목록에서 끌면 마우스 자리가 도형의 왼쪽 위가 된다
const item = await page.locator('.geSidebarContainer .geItem:visible').first().boundingBox(), top = await page.evaluate(() => { const g = ui.editor.graph, s = g.view.getState(A), c = g.container, q = c.getBoundingClientRect(); return [s.x + q.x - c.scrollLeft, s.y + q.y - c.scrollTop]; });
await page.mouse.move(item.x + item.width / 2, item.y + item.height / 2); await page.mouse.down(); await page.mouse.move(top[0] + 300, top[1] + 90, { steps: 10 }); await page.mouse.move(top[0] + 340, top[1] + 5, { steps: 4 }); await wait(100); if (out) await page.screenshot({ path: `${out}/2-sidebar.png` }); await page.mouse.up(); await wait(400);
const made = await page.evaluate(() => { const g = ui.editor.graph.getSelectionCell()?.geometry; return g && [g.y, g.height]; }); ok('도형 목록에서 끌어올 때도 붙음', !!made && near(made[0], 203), JSON.stringify(made));
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught/.test(l)), log.filter((l) => /ERROR|Uncaught/.test(l)).join('|').slice(0, 500));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
