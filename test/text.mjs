// 끌어서 화면 옮기기, 그림자, 배경 그림, 글자 위치·간격·회전·효과, 클릭 동작과 그 저장 시험: node test/text.mjs [폴더]
import { start } from './lib.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { unzipSync, strFromU8 } from 'fflate';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start(); const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
page.setDefaultTimeout(8000);
const wait = (ms) => page.waitForTimeout(ms), shot = (n) => out && page.screenshot({ path: `${out}/${n}.png` }); await wait(1200);
try {
  await page.evaluate(() => { const g = ui.editor.graph, st = 'rounded=0;whiteSpace=wrap;html=1;'; g.model.beginUpdate();
    window.A = g.insertVertex(null, null, '가나다 라마바', 100, 160, 200, 120, st); window.B = g.insertVertex(null, null, 'plain & <b>', 400, 160, 160, 100, 'whiteSpace=wrap;'); window.C = g.insertVertex(null, null, '타원', 640, 160, 160, 100, 'ellipse;whiteSpace=wrap;html=1;');
    g.model.endUpdate(); g.clearSelection(); }); await wait(400);
  const select = async (...n) => { await page.evaluate((k) => ui.editor.graph.setSelectionCells(k.map((x) => window[x])), n); await wait(400); };
  const tab = async (t) => { await page.locator('.geFormatTitle', { hasText: t }).click(); await wait(300); };
  const style = (n) => page.evaluate((k) => ({ ...ui.editor.graph.getCurrentCellStyle(window[k]) }), n);
  const field = (t) => page.locator(`.geFormatContainer .ddRow [title="${t}"]`);
  const type = async (t, v) => { await field(t).fill(String(v)); await field(t).press('Enter'); await wait(250); };
  const at = (n) => page.evaluate((k) => { const g = ui.editor.graph, s = g.view.getState(window[k]), c = g.container, r = c.getBoundingClientRect(); return { x: s.getCenterX() + r.x - c.scrollLeft, y: s.getCenterY() + r.y - c.scrollTop, w: s.width, h: s.height, s: g.view.scale }; }, n);
  // 글자가 도형 안에 있는지
  const inside = (n) => page.evaluate((k) => { const s = ui.editor.graph.view.getState(window[k]), b = s.text.boundingBox; return b.x >= s.x - 1 && b.y >= s.y - 1 && b.x + b.width <= s.x + s.width + 1 && b.y + b.height <= s.y + s.height + 1; }, n);
  const scroll = () => page.evaluate(() => [ui.editor.graph.container.scrollLeft, ui.editor.graph.container.scrollTop]);
  const drag = async (x, y, X, Y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move((x + X) / 2, (y + Y) / 2, { steps: 6 }); await page.mouse.move(X, Y, { steps: 6 }); await wait(80); await page.mouse.up(); await wait(350); };
  // 1. 끌어서 화면 옮기기
  let a = await at('A'); await select('A'); const s0 = await scroll(); const ex = a.x, ey = a.y + 180; await drag(ex, ey, ex + 60, ey + 50); const s1 = await scroll();
  ok('빈 곳을 끌면 화면 이동', Math.abs(s0[0] - s1[0] - 60) < 4 && Math.abs(s0[1] - s1[1] - 50) < 4, JSON.stringify([s0, s1]));
  await select('A'); a = await at('A'); await page.mouse.click(a.x, a.y + 180); await wait(400); ok('빈 곳을 누르면 선택 해제', await page.evaluate(() => ui.editor.graph.isSelectionEmpty()));
  await page.keyboard.down('Shift'); await drag(a.x - a.w / 2 - 15, a.y + a.h / 2 + 15, a.x + a.w / 2 + 15, a.y - a.h / 2 - 15); await page.keyboard.up('Shift'); ok('Shift+끌기는 범위 선택', await page.evaluate(() => ui.editor.graph.getSelectionCell() === A));
  const g0 = await page.evaluate(() => A.geometry.x); await page.evaluate(() => ui.editor.graph.clearSelection()); a = await at('A'); await drag(a.x, a.y + 25, a.x + 60, a.y + 25); ok('도형을 끌면 도형 이동', await page.evaluate((x) => A.geometry.x > x + 20, g0));
  // 2. 처음부터 펼침
  await select('A'); await tab('스타일'); ok('접힌 부분 없음', await page.evaluate(() => !ui.formatContainer.querySelector('.geCollapsed') && [...ui.formatContainer.querySelectorAll('.gePropNonHeaderRow')].some((x) => x.offsetHeight)));
  // 4. 그림자
  await field('그림자 색').fill('#ff0000'); await wait(300); await type('그림자 방향', 0); await type('그림자 거리', 10); await type('그림자 흐림', 4); await type('그림자 진하기', 60); let s = await style('A');
  ok('그림자 색·방향·거리', s.shadow == 1 && s.shadowColor === '#ff0000' && s.shadowOffsetX == 10 && s.shadowOffsetY == 0 && s.shadowBlur == 4 && s.shadowOpacity == 60 && await page.evaluate(() => /drop-shadow/.test(ui.editor.graph.view.getState(A).shape.node.style.filter)), JSON.stringify(s)); await shot('1-shadow');
  // 5. 배경 그림
  const png = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dd-pic-')), 'p.png');
  fs.writeFileSync(png, Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 80; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#88ccee'; x.fillRect(0, 0, 80, 40); x.fillStyle = '#ee8844'; x.fillRect(0, 0, 40, 20); return c.toDataURL().split(',')[1]; }), 'base64'));
  await page.locator('.ddPicture').setInputFiles(png); await wait(600); await type('그림 크기', 80);
  const img = () => page.evaluate(() => { const st = ui.editor.graph.view.getState(A), i = st.shape.node.querySelector('image'); return i && { w: +i.getAttribute('width'), h: +i.getAttribute('height'), src: i.getAttribute('xlink:href') ?? i.getAttribute('href') }; });
  let i = await img(); ok('배경 그림과 크기', i && Math.abs(i.w - 160) < 2 && Math.abs(i.h - 96) < 2 && i.src.startsWith('data:image/png;base64,'), JSON.stringify(i)?.slice(0, 90));
  await select('C'); await page.locator('.ddPicture').setInputFiles(png); await wait(500); ok('타원은 작게 시작', (await style('C')).imageScale == 70);
  // 6. 글자 위치
  await select('A'); await tab('텍스트'); const place = page.locator('.geFormatContainer select[title="위치"]'); const bad = [];
  for (const v of ['left top', 'center top', 'right top', 'left middle', 'right middle', 'left bottom', 'center bottom', 'right bottom', 'center middle']) { await place.selectOption(v); await wait(200); if (!(await inside('A')) || await place.inputValue() !== v) bad.push(v); }
  ok('아홉 자리 모두 도형 안', !bad.length, bad.join()); await place.selectOption('out center bottom'); await wait(200); ok('바깥 자리도 선택 가능', !(await inside('A'))); await place.selectOption('center middle'); await wait(200);
  await field('글자 끌어 옮기기').check(); await wait(400); const h = await page.evaluate(() => { const r = ui.editor.graph.selectionCellsHandler.getHandler(A).labelShape.node.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await drag(h[0], h[1], h[0] - 25, h[1] - 20); const off = await page.evaluate(() => A.geometry.offset && [A.geometry.offset.x, A.geometry.offset.y]); ok('글자를 끌어 옮김', off && off[0] < -10 && off[1] < -10, JSON.stringify(off));
  // 7, 9, 15, 16. 회전, 그림자, 간격
  await type('글자 간격', 3); await type('줄 간격', 180); await type('글자 회전', 30); await field('글자 그림자 색').fill('#0000ff'); await wait(300); await type('글자 그림자 거리', 5);
  const t = await page.evaluate(() => { const n = ui.editor.graph.view.getState(A).text.node, d = n.querySelector('foreignObject > div > div > div'), c = getComputedStyle(d); return { gap: c.letterSpacing, line: parseFloat(c.lineHeight) / parseFloat(c.fontSize), turn: /rotate\(30 /.test(n.innerHTML), filter: n.style.filter }; });
  ok('글자 간격·줄 간격·회전·그림자', t.gap === '3px' && Math.abs(t.line - 1.8) < 0.01 && t.turn && /drop-shadow/.test(t.filter), JSON.stringify(t)); s = await style('A'); ok('도형 그림자는 그대로', s.shadowColor === '#ff0000' && s.textShadowColor === '#0000ff');
  await select('B'); await type('글자 간격', 2); ok('서식 없는 글자도 간격 적용', await page.evaluate(() => { const n = ui.editor.graph.view.getState(B).text.node; return n.textContent.includes('plain & <b>') && getComputedStyle(n.querySelector('foreignObject > div > div > div')).letterSpacing === '2px'; }));
  // 12. 마우스 오버
  await field('마우스 오버 효과').check(); await wait(200); await field('오버 색').fill('#ff00ff'); await wait(300); const b = await at('B'); await page.mouse.move(b.x + 40, b.y + 30); await page.mouse.move(b.x, b.y, { steps: 4 }); await wait(300);
  const hv = () => page.evaluate(() => { const d = ui.editor.graph.view.getState(B).text.node.querySelector('foreignObject > div > div > div'), c = getComputedStyle(d); return c.color + ' ' + c.transform; }); let v = await hv(); await shot('2-hover');
  await page.mouse.move(b.x, b.y + 250, { steps: 4 }); await wait(300); const v2 = await hv(); ok('마우스 오버 색과 크기', v.includes('255, 0, 255') && v.includes('1.1') && !v2.includes('255, 0, 255') && v2.endsWith('none'), `${v} / ${v2}`);
  // 10, 13. 클릭 동작
  const link = () => page.evaluate(() => ui.editor.graph.getLinkForCell(B)); const fire = () => page.evaluate(() => ui.editor.graph.customLinkClicked(ui.editor.graph.getLinkForCell(B), B));
  await field('클릭 동작').selectOption('url'); await type('클릭 내용', 'example.com'); ok('웹 주소', await link() === 'https://example.com', await link());
  await page.evaluate(() => { const p = ui.currentPage; ui.insertPage(); ui.selectPage(p); }); await wait(500); await select('B'); await field('클릭 동작').selectOption('page'); await field('이동할 페이지').selectOption({ index: 1 }); await wait(200); await fire(); await wait(500); ok('페이지 이동', await page.evaluate(() => ui.currentPage === ui.pages[1])); await page.evaluate(() => ui.selectPage(ui.pages[0])); await wait(500);
  await select('B'); await tab('텍스트'); await field('클릭 동작').selectOption('popup'); await type('클릭 내용', '점검 <중>; 100%'); await page.evaluate(() => ui.editor.graph.clearSelection()); await page.mouse.click(b.x, b.y); await wait(500); await page.locator('a:text-is("팝업 보기")').click(); await wait(500); ok('팝업', (await page.locator('.geDialog').innerText()).includes('점검 <중>; 100%')); await shot('3-popup'); await page.keyboard.press('Escape'); await wait(300);
  // 편집 중에는 클릭이 선택이고, 읽기 전용에서는 바로 동작한다
  const readOnly = async () => { await page.click('.geMenubar >> text="보기"'); await wait(300); await page.locator('.mxPopupMenu >> text="읽기 전용"').first().click(); await wait(500); };
  await page.evaluate(() => ui.editor.graph.clearSelection()); await readOnly(); await page.mouse.click(b.x, b.y); await wait(500); ok('읽기 전용에서 누르면 바로 동작', await page.locator('.geDialog').count() === 1 && (await page.locator('.geDialog').innerText()).includes('점검')); await page.keyboard.press('Escape'); await wait(300); await readOnly(); ok('편집으로 돌아옴', await page.evaluate(() => ui.editor.graph.isEnabled()));
  const svg = await page.evaluate(() => Daedalus.svg()); ok('그림 내보내기에도 적용', svg.includes('letter-spacing: 3px') && svg.includes('rotate(30 ') && svg.includes('<image'));
  // 저장하고 다시 열기
  await page.evaluate(() => { ui.editor.graph.setAttributeForCell(C, 'tags', '운영'); });
  const r = await page.evaluate(async () => { const x = mxUtils.getXml(ui.editor.getGraphXml()); const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${x}</diagram></mxfile>`); return { b: b64(v.b), back: await Daedalus.fromVsdx(v.b, 'a.vsdx') }; });
  const doc = r.back; const need = ['letterSpacing=3', 'lineHeight=180', 'labelAngle=30', 'shadowColor=#ff0000', 'textShadowColor=#0000ff', 'imageScale=80', 'image=data:image/png,', 'hoverColor=#ff00ff', 'data:dd/popup,', 'tags="운영"', 'as="offset"']; ok('저장 뒤에도 유지', need.every((k) => doc.includes(k)), need.filter((k) => !doc.includes(k)).join());
  const xml = strFromU8(unzipSync(Buffer.from(r.b, 'base64'))['visio/pages/page1.xml']); if (out) fs.writeFileSync(`${out}/t.vsdx`, Buffer.from(r.b, 'base64'));
  ok('Visio 값', /N=.Letterspace. V=.0\.03'/.test(xml) && /N=.SpLine. V=.-1\.8/.test(xml) && /N=.ShdwForegnd. V=.#ff0000/i.test(xml) && /N=.TxtAngle. V=.-0\.52/.test(xml), (xml.match(/<Cell N=.(Letterspace|SpLine|ShdwForegnd|TxtAngle|ShapeShdwBlur|ShapeShdwOffset.)[^>]*>/g) ?? []).join(' ').slice(0, 900));
  await select('A'); await shot('4-all');
} catch (e) { ok('시험 진행', false, e.message); await shot('error'); }
ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught|Refused/.test(l)), log.filter((l) => /ERROR|Uncaught|Refused/.test(l)).join('|').slice(0, 800));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
