// 글로 쓰는 시퀀스 다이어그램 패널 시험: 쓰는 대로 바뀜, 되돌리기, 고른 그림 따라가기, 페이지 이동, vsdx 왕복, 잘못된 줄: node test/sequence.mjs [폴더]
import { start } from './lib.mjs'; import fs from 'node:fs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start(); const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const wait = (ms) => page.waitForTimeout(ms), shot = (n) => out && page.screenshot({ path: `${out}/${n}.png` }); await wait(1200);
const text = page.locator('.ddSeqText'), note = page.locator('.ddSeqNote'), icon = page.locator('.geToolbar [title^="글로 그리기"]');
const labels = () => page.evaluate(() => { const g = ui.editor.graph; return Object.values(g.model.cells).map((c) => g.getLabel(c)).filter(Boolean).join('|'); });
const groups = () => page.evaluate(() => { const g = ui.editor.graph; return Object.values(g.model.cells).filter((k) => g.getAttributeForCell(k, 'mermaidData')).length; });
const rect = (q) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; }, q);
const type = async (t) => { await text.fill(t); await wait(450); };
const clickCell = async (label) => { const p = await page.evaluate((l) => { const g = ui.editor.graph, c = Object.values(g.model.cells).find((k) => g.getLabel(k) === l); g.scrollCellToVisible(c); const s = g.view.getState(c), q = g.container, r = q.getBoundingClientRect(); return { x: s.getCenterX() + r.x - q.scrollLeft, y: s.y + 20 + r.y - q.scrollTop }; }, label); await page.mouse.click(p.x, p.y); await wait(600); };
const undo = async () => { await page.evaluate(() => ui.editor.graph.container.focus()); await page.keyboard.press('Control+z'); await wait(400); };
const canvas0 = await rect('.geDiagramContainer');
await page.click('.geMenubar >> text="배치"'); await page.locator('.mxPopupMenu td', { hasText: '글로 그리기' }).first().click(); await wait(500);
const p = await rect('.ddSeq'), c = await rect('.geDiagramContainer'), t = await rect('.geTabContainer');
ok('패널이 도면과 탭을 가리지 않음', p.r <= c.x + 1 && p.r <= t.x + 1 && Math.abs(p.b - c.b) < 2 && Math.abs(p.x - canvas0.x) < 12, JSON.stringify([p, c, t]));
ok('여는 것만으로 도면을 바꾸지 않음', (await groups()) === 0); await shot('1-open');
const example = page.locator('[aria-label="예시 넣기"]'); await example.selectOption({ index: 1 }); await wait(500); ok('예시', (await labels()).includes('로그인 요청') && !(await note.innerText())); await shot('2-example');
await undo(); ok('예시 되돌리기', (await groups()) === 0 && (await text.inputValue()) === '');
// 쓰는 대로 바뀐다
await text.click(); await page.keyboard.type('가->>나: 주문\n', { delay: 20 }); await wait(400); ok('쓰면 도면에 생김', (await groups()) === 1 && (await labels()).includes('주문'));
await page.keyboard.type('나-->>'); await wait(400); ok('쓰는 도중의 줄은 그리지 않고 알림', (await note.innerText()) === '알아보지 못한 줄: 2' && !(await labels()).includes('>'), await note.innerText());
await page.keyboard.type('가: 확인'); await wait(400); ok('이어 쓰면 바뀜', (await labels()).includes('확인') && (await groups()) === 1 && await page.evaluate(() => document.activeElement.className === 'ddSeqText')); await shot('3-typed');
ok('맑은 고딕', await page.evaluate(() => Object.values(ui.editor.graph.model.cells).filter((c) => /fontFamily/.test(c.style)).every((c) => /fontFamily=Malgun Gothic/.test(c.style))));
await undo(); ok('이어 쓴 글은 한 번에 되돌리기', (await groups()) === 0, await labels());
await page.evaluate(() => ui.editor.undoManager.redo()); await wait(400); ok('다시 하기', (await labels()).includes('확인') && (await text.inputValue()).includes('확인'), await text.inputValue());
await type(''); ok('글을 모두 지워도 도면은 남음', (await labels()).includes('확인') && (await note.innerText()).includes('그대로'));
await type('가->>나: 주문\n나-->>가: 확인');
await page.keyboard.press('End'); await page.keyboard.type('!'); await page.evaluate(() => { window.saved = null; Daedalus.doc.save = async () => { saved = mxUtils.getXml(ui.editor.getGraphXml()); }; }); await page.keyboard.press('Control+s'); await wait(100); ok('바로 저장해도 방금 쓴 글이 들어감', await page.evaluate(() => saved.includes('확인!')));
// 두 번째 그림과 고른 그림 따라가기
await page.click('.ddSeq button:has-text("새 그림")'); await type('다->>라: 두번째'); ok('새 그림은 따로 생김', (await groups()) === 2 && (await labels()).includes('확인!')); await shot('4-two');
await clickCell('나'); ok('고른 그림의 글로 바뀜', (await text.inputValue()).includes('주문'), await text.inputValue());
await type('가->>나: 취소'); const l = await labels(); ok('고른 그림만 바뀜', l.includes('취소') && !l.includes('주문') && l.includes('두번째'), l);
// 여러 문법
await type('sequenceDiagram\nautonumber\n%% 설명\nbox 내부\nparticipant A as 가\nend\nactor B\nA->B: 1\nA-->B: 2\nA-xB: 3\nA--)B: 4\nA->>+B: 5\nB-->>-A: 6\nloop 반복\nA->>A: 7\nend\npar 하나\nA->>B: 8\nand 둘\nA->>B: 9\nend\nNote right of B: 메모\nrect rgb(200,220,255)\nA->>B: 10\nend'); ok('여러 문법', !(await note.innerText()) && (await labels()).includes('메모'), await note.innerText());
await type('가->>나: 주문\n나-->>가: 확인');
// 페이지 이동
await page.evaluate(() => ui.insertPage()); await wait(500); ok('빈 페이지로 가면 글이 비움', (await text.inputValue()) === ''); await page.evaluate(() => ui.selectPage(ui.pages[0])); await wait(500); await clickCell('나'); ok('돌아와 고르면 글이 나옴', (await text.inputValue()).includes('주문'));
// vsdx로 저장했다 연 도면에서 다시 고친다
const lines = () => page.evaluate(() => { const g = ui.editor.graph, v = g.view; return JSON.stringify(Object.values(g.model.cells).filter((c) => c.edge).map((c) => [g.getLabel(c), !!g.getAttributeForCell(c.parent, 'mermaidData'), ...v.getState(c).absolutePoints.map((p) => [Math.round(p.x / v.scale - v.translate.x), Math.round(p.y / v.scale - v.translate.y)])]).sort()); });
const before = await lines();
const warn = await page.evaluate(async () => { const x = mxUtils.getXml(ui.editor.getGraphXml()); const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${x}</diagram></mxfile>`); const b = await Daedalus.fromVsdx(v.b, 'a.vsdx'); Daedalus.doc.show(b, 'a.vsdx', null); return v.w.length; }); await wait(500);
const after = await lines(); ok('vsdx에 글과 선이 그대로 남음', warn === 0 && (await groups()) === 2 && after === before && !after.includes('false'), before === after ? '' : before + ' ' + after);
await clickCell('나'); await type('가->>나: 변경'); const m = await labels(); ok('다시 연 그림도 고침', m.includes('변경') && !m.includes('주문') && !m.includes('확인') && (await groups()) === 2, m);
// 도면에서 두 번 눌러 고친 글자가 글로 돌아간다
const src = `autonumber
box lightyellow 묶음
participant A as 가
end
A->>B: 확인
B-->>A: 확인
A->>A: 점검
A->>A: 점검
alt 조건
A->>B: 확인
else 다른 조건
B->>C: 전달
end
Note over A,B: 메모`;
await page.click('.ddSeq button:has-text("새 그림")'); await type(src); await page.evaluate(() => ui.editor.graph.zoomTo(0.76)); await wait(400);
const gid = await page.evaluate(() => { const g = ui.editor.graph; return Object.values(g.model.cells).find((k) => (g.getAttributeForCell(k, 'mermaidData') || '').includes('점검')).id; });
const edit = async (from, to, nth = 0) => { // 진짜로 두 번 눌러 고친다
  const spot = (scroll) => page.evaluate(([gid, from, nth, scroll]) => { const g = ui.editor.graph, c = g.model.getDescendants(g.model.cells[gid]).filter((k) => g.getLabel(k) === from).sort((a, b) => g.view.getState(a).text.boundingBox.y - g.view.getState(b).text.boundingBox.y)[nth]; if (scroll) g.scrollCellToVisible(c); const b = g.view.getState(c).text.boundingBox, q = g.container, r = q.getBoundingClientRect(); return { x: b.x + b.width / 2 + r.x - q.scrollLeft, y: b.y + b.height / 2 + r.y - q.scrollTop }; }, [gid, from, nth, scroll]);
  await page.evaluate(() => ui.editor.graph.clearSelection()); await spot(true); await wait(400); const at = await spot(false);
  await page.mouse.dblclick(at.x, at.y); await wait(300); await page.keyboard.press('Control+a'); await page.keyboard.type(to); await page.evaluate(() => ui.editor.graph.stopEditing(false)); await wait(400); return text.inputValue(); };
let v = await edit('확인', '승인', 1); ok('메시지: 같은 글자 가운데 고른 줄만', v === src.replace('B-->>A: 확인', 'B-->>A: 승인'), v); await shot('6-label');
await undo(); ok('글자와 글을 함께 되돌리기', (await text.inputValue()) === src && !(await labels()).includes('승인'));
v = await edit('점검', '재점검', 1); ok('자기 호출', v.includes('A->>A: 점검\nA->>A: 재점검'), v);
v = await edit('[다른 조건]', '[그 외]'); ok('조건', v.includes('else 그 외') && v.includes('alt 조건\n'), v);
v = await edit('메모', '새 메모'); ok('메모', v.includes('Note over A,B: 새 메모'), v);
v = await edit('묶음', '내부망'); ok('묶음 이름', v.includes('box lightyellow 내부망'), v);
v = await edit('가', '고객'); ok('참여자 이름표', v.includes('participant A as 고객'), v);
v = await edit('C', '창고'); ok('선언 없는 참여자는 선언을 넣음', v.includes('participant C as 창고\nB->>C: 전달'), v);
v = await edit('B', '서버 <1>'); ok('특수 글자', v.includes('participant B as 서버 <1>\nA->>B: 확인') || (await note.innerText()).includes('도형에만'), v + ' / ' + await note.innerText());
const v1 = await edit('1', '9'); ok('번호는 글로 옮기지 않고 알림', v1 === v && (await note.innerText()).includes('도형에만'), await note.innerText());
await type(v.replace('A->>B: 확인', 'A->>B: 재요청')); ok('고친 뒤에도 이어서 쓰기', (await labels()).includes('재요청') && (await labels()).includes('고객') && (await labels()).includes('창고')); await shot('7-labels');
await page.evaluate((id) => { const g = ui.editor.graph; g.removeCells([g.model.cells[id]]); }, gid); await wait(300); await clickCell('나');
// 닫혀 있을 때 고친 글자도 반영된다
await icon.click(); await wait(300); await page.evaluate(() => { const g = ui.editor.graph; g.labelChanged(Object.values(g.model.cells).find((c) => g.getLabel(c) === '변경'), '닫고 변경'); }); await icon.click(); await wait(300); ok('패널을 닫고 고친 글자도 반영', (await text.inputValue()) === '가->>나: 닫고 변경', await text.inputValue()); await type('가->>나: 변경');
// 닫고 다시 열기, 그림 삭제
await icon.click(); await wait(300); ok('닫으면 도면 자리 회복', Math.abs((await rect('.geDiagramContainer')).x - canvas0.x) < 1); await icon.click(); await wait(300); ok('다시 열면 고치던 글', (await text.inputValue()) === '가->>나: 변경', await text.inputValue()); await shot('5-reopen');
await page.evaluate(() => { const g = ui.editor.graph; g.removeCells(Object.values(g.model.cells).filter((k) => g.getAttributeForCell(k, 'mermaidData'))); }); await wait(400); ok('그림을 지우면 글도 비움', (await text.inputValue()) === '' && (await groups()) === 0);
// 모든 예시
const names = await example.locator('option').allInnerTexts();
for (let i = 1; i < names.length; i++) { await page.evaluate(() => { const g = ui.editor.graph; g.removeCells(g.getChildCells(g.getDefaultParent(), true, true)); }); await example.selectOption({ index: i }); await wait(500); ok('예시 ' + names[i], !(await note.innerText()) && (await groups()) === 1, await note.innerText()); await page.evaluate(() => ui.actions.get('fitWindow').funct()); await wait(300); await shot('ex-' + i); }
// 크기: 원래 변환기보다 작고, 긴 글은 화살표와 상자를 넘지 않는다. 예전 크기로 저장된 그림은 고칠 때 작아지고 바꾼 색은 남는다
const long = 'participant A as 아주 긴 이름을 가진 고객 관리 서비스\nactor U as 사용자\nparticipant C as 창고\nA->>U: 매우 길게 적은 메시지 내용이 화살표 길이를 넘지 않아야 합니다\nU->>+C: 짧게\nC-->>-U: 끝';
await page.evaluate((t) => { const g = ui.editor.graph; g.removeCells(g.getChildCells(g.getDefaultParent(), true, true)); const src = 'sequenceDiagram\n' + t; ui.importXml(mxMermaidToDrawio.wrapGroup(mxMermaidToDrawio.parseText(src, null), src, null), 40, 40, true); const c = Object.values(g.model.cells).find((k) => g.getLabel(k) === '창고'); g.setCellStyles('fillColor', '#ff0000', [c]); g.setSelectionCell(c); }, long); await wait(500);
const size = () => page.evaluate(() => { const g = ui.editor.graph, by = (l) => { const c = Object.values(g.model.cells).find((k) => g.getLabel(k) === l); return { c, s: g.view.getState(c) }; }, z = g.view.scale, a = by('아주 긴 이름을 가진 고객 관리 서비스'), u = by('사용자'), c = by('창고'), m = by('매우 길게 적은 메시지 내용이 화살표 길이를 넘지 않아야 합니다'), p = m.s.absolutePoints; return { gap: Math.round(c.c.geometry.getCenterX() - u.c.geometry.getCenterX()), box: c.c.geometry.width, font: c.s.style.fontSize, fill: c.s.style.fillColor, room: Math.round((p.at(-1).x - p[0].x - m.s.text.boundingBox.width) / z), name: Math.round((a.s.width - a.s.text.boundingBox.width) / z) }; });
const old = await size(); await text.press('Control+End'); await page.keyboard.type('!'); await wait(500); const now = await size();
ok('작은 크기로 그림', old.gap === 200 && now.gap <= 120 && now.box < 90 && now.font == 11, JSON.stringify([old, now])); ok('긴 글이 넘치지 않음', now.room > 10 && now.name >= 0, JSON.stringify(now)); ok('바꾼 색은 남음', now.fill === '#ff0000', now.fill);
// 그림 참여자의 이름이 두세 줄이거나 길어도 그림과 겹치지 않는다
await type('actor A as 주문<br>고객\n' + ['boundary', 'control', 'entity', 'database'].map((t, i) => `participant P${i}@{ "type": "${t}" } as 주문<br>${t}`).join('\n') + '\nparticipant L@{ "type": "database" } as 아주 긴 이름을 가진 주문 이력 데이터베이스\nactor T as 세<br>줄<br>이름\nA->>P0: 요청'); await page.evaluate(() => { const g = ui.editor.graph; g.clearSelection(); g.zoomTo(1); const b = g.getGraphBounds(); g.container.scrollLeft = b.x - 10; g.container.scrollTop = b.y - 10; }); await wait(400); await shot('9-names');
const hit = await page.evaluate(() => { const g = ui.editor.graph, r = []; for (const c of Object.values(g.model.cells).filter((k) => /participant=seq/.test(k.style ?? ''))) { const s = g.view.getState(c), t = s.text.boundingBox, o = s.shape.node.ownerSVGElement.getBoundingClientRect(), low = Math.max(...[...s.shape.node.querySelectorAll('ellipse,path')].map((n) => n.getBoundingClientRect()).filter((q) => q.height && q.top - o.top < t.y).map((q) => q.bottom - o.top)); r.push([g.getLabel(c), Math.round((t.y - low) * 10) / 10]); } return r; });
ok('두 줄 이름이 그림과 겹치지 않음', hit.length === 7 && hit.every(([, gap]) => gap >= -1), JSON.stringify(hit));
const feet = await page.evaluate(() => { const g = ui.editor.graph; return Object.values(g.model.cells).filter((k) => /lifelineMirror=1/.test(k.style ?? '')).map((c) => { const s = g.view.getState(c), want = g.getLabel(c).split('\n').length, o = s.shape.node.ownerSVGElement.getBoundingClientRect(), low = Math.max(0, ...[...s.shape.node.querySelectorAll('ellipse,path')].map((n) => n.getBoundingClientRect()).filter((q) => q.height).map((q) => q.bottom)); const d = [...s.shape.node.querySelectorAll('foreignObject div')].filter((n) => !n.querySelector('div')).at(-1); const r = document.createRange(); r.selectNodeContents(d); const b = r.getBoundingClientRect(); return [g.getLabel(c), want, new Set([...r.getClientRects()].filter((q) => q.width).map((q) => Math.round(q.top))).size, Math.round((b.top - low) * 10) / 10]; }); });
ok('맨 아래 이름도 같은 줄 수로, 그림과 겹치지 않음', feet.length === 7 && feet.every(([, want, got, gap]) => want === got && gap >= -2), JSON.stringify(feet));
const paper = await page.evaluate(async () => { const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${mxUtils.getXml(ui.editor.getGraphXml())}</diagram></mxfile>`); const z = await JSZip.loadAsync(v.b); return z.file('visio/pages/page1.xml').async('string'); }).catch((e) => 'ERR ' + e.message);
const saved2 = [...paper.matchAll(/<Text>([^]*?)<\/Text>/g)].map((m) => m[1].replace(/<[^>]*>/g, '').trim()).filter((t) => t.includes('고객'));
ok('Visio 파일에도 위아래 이름이 두 줄', saved2.length === 2 && saved2.every((t) => /^주문\s*\n\s*고객$/.test(t)), JSON.stringify(saved2) + paper.slice(0, 80));
await page.evaluate(async () => { const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${mxUtils.getXml(ui.editor.getGraphXml())}</diagram></mxfile>`); Daedalus.doc.show(await Daedalus.fromVsdx(v.b, 'a.vsdx'), 'a.vsdx', null); }); await wait(600); const again = await page.evaluate(() => { const g = ui.editor.graph, c = Object.values(g.model.cells).find((k) => g.getAttributeForCell(k, 'mermaidId') === 'n:A'); return g.getLabel(c); });
ok('다시 열어도 두 줄', /^주문(\n|<br\s*\/?>)고객$/.test(again), JSON.stringify(again));
// 문법 보기: 설명과 그림, 복사, 넣기, 오른쪽 클릭 메뉴
const clip = (t) => app.evaluate(({ clipboard }, t) => { if (t !== undefined) clipboard.writeText(t); return clipboard.readText(); }, t), kept0 = await clip();
await page.locator('.ddSeqHelp summary').click(); await wait(2500); const cards = page.locator('.ddSeqHelp section'), n = await cards.count(), codes = await cards.locator('pre').allInnerTexts();
ok('문법마다 그림', n > 25 && (await cards.locator('svg').count()) === n, `${n} ${await cards.locator('svg').count()}`); await shot('8-help');
const bad = []; for (const c of codes) { await type(c); if (await note.innerText()) bad.push(c); } ok('예문은 모두 바로 그려짐', !bad.length, bad.join(' / '));
await clip('비움'); await cards.first().locator('button:has-text("복사")').click(); await wait(200); ok('복사 단추', (await clip()) === codes[0], await clip());
await cards.nth(1).locator('pre').scrollIntoViewIfNeeded(); await wait(200); const box = await cards.nth(1).locator('pre').boundingBox(); await clip('비움'); await page.mouse.move(box.x + 9, box.y + 10); await page.mouse.down(); await page.mouse.move(box.x + box.width - 5, box.y + box.height - 8, { steps: 5 }); await page.mouse.up(); await page.keyboard.press('Control+c'); await wait(300); ok('끌어서 고른 글을 Ctrl+C', (await clip()).replace(/\r/g, '') === codes[1], await clip());
await text.fill('가->>나: 하나\n나->>가: 둘'); await text.evaluate((t) => t.setSelectionRange(2, 2)); await cards.first().locator('button:has-text("넣기")').click(); await wait(450); ok('커서 다음 줄에 넣기', (await text.inputValue()) === `가->>나: 하나\n${codes[0]}\n나->>가: 둘` && (await labels()).includes('로그인 요청'), await text.inputValue());
await page.keyboard.press('Control+z'); await wait(450); ok('넣은 예문을 Ctrl+Z로 되돌리기', (await text.inputValue()) === '가->>나: 하나\n나->>가: 둘', await text.inputValue());
await app.evaluate(({ Menu }) => { globalThis.shown = []; Menu.prototype.popup = function () { globalThis.shown.push(this); }; });
const menu = () => app.evaluate(() => globalThis.shown.at(-1)?.items.map((i) => i.label + (i.enabled ? '' : '-')).join()); const pick = (label) => app.evaluate((_e, l) => globalThis.shown.at(-1).items.find((i) => i.label === l).click(), label);
await clip('\n가->>나: 붙임'); await text.click({ button: 'right' }); await wait(300); ok('입력 칸의 오른쪽 클릭 메뉴', (await menu())?.startsWith('잘라내기') && (await menu()).includes('붙여넣기'), await menu());
await text.press('Control+End'); await pick('붙여넣기'); await wait(500); ok('메뉴로 붙여넣기', (await text.inputValue()).includes('가->>나: 붙임') && (await labels()).includes('붙임'), await text.inputValue());
await clip(kept0);
ok('화면 오류 없음', !log.some((x) => /PAGEERROR|Uncaught|Refused|^sequence/.test(x)), log.filter((x) => /ERROR|Uncaught|Refused|^sequence/.test(x)).join('|').slice(0, 500));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
