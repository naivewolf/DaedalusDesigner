// 글로 그리는 여덟 가지(순서도, 클래스, 상태, 아키텍처, 패킷, 요구사항, 블록, C4) 시험: node test/textkinds.mjs [종류,종류] [폴더]
import { start } from './lib.mjs'; import fs from 'node:fs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, c ? '' : x); if (!c) fail++; };
const { app, page, log } = await start(), out = process.argv[3]; if (out) fs.mkdirSync(out, { recursive: true });
const wait = (ms) => page.waitForTimeout(ms), text = page.locator('.ddSeqText'), note = page.locator('.ddSeqNote'), pick = page.locator('[aria-label="그림 종류"]'), example = page.locator('[aria-label="예시 넣기"]');
const clear = () => page.evaluate(() => { const g = ui.editor.graph; g.removeCells(g.getChildCells(g.getDefaultParent(), true, true)); });
const labels = () => page.evaluate(() => { const g = ui.editor.graph, d = document.createElement('div'); return Object.values(g.model.cells).filter((c) => g.getLabel(c)).map((c) => { d.innerHTML = g.getLabel(c); return d.textContent; }).join('|'); });
const groups = () => page.evaluate(() => { const g = ui.editor.graph; return Object.values(g.model.cells).filter((k) => g.getAttributeForCell(k, 'mermaidData')).length; });
const type = async (t) => { await text.fill(t); await wait(400); };
await wait(1000); await page.evaluate(() => ui.actions.get('ddSequence').funct()); await wait(300);

/** 잘리거나 다른 것에 덮인 글자. 글자끼리 겹친 것, 상자를 넘친 것을 찾는다. */
const unreadable = () => page.evaluate(() => {
  const g = ui.editor.graph, z = g.view.scale, bad = [], seen = [];
  for (const c of Object.values(g.model.cells)) {
    const s = g.view.getState(c); if (!s?.text || !g.getLabel(c)) continue;
    const node = s.text.node.querySelector('foreignObject div div div') ?? s.text.node, r = document.createRange(); r.selectNodeContents(node);
    const b = r.getBoundingClientRect(), name = node.textContent.slice(0, 20);
    if (!b.width) continue;
    if (c.vertex && s.style.overflow === 'hidden' && b.width / z > s.width / z - 6) bad.push('잘림 ' + name);
    if (c.vertex && !/shape=image|^text|edgeLabel/.test(c.style) && c.geometry.width > 0 && b.width / z > c.geometry.width + 2) bad.push('넘침 ' + name);
    for (const [n, q] of seen) { const w = Math.min(b.right, q.right) - Math.max(b.left, q.left), h = Math.min(b.bottom, q.bottom) - Math.max(b.top, q.top); if (w > 3 * z && h > 5 * z) bad.push(`겹침 ${name} / ${n}`); }
    seen.push([name, b]);
  }
  return bad;
});
// 틀린 줄: [글, 알려야 하는 줄]. 도면에서 고치기: [도형 글자, 고친 글자, 글에 있어야 하는 것]
const CASES = {
  flow: { wrong: ['flowchart TD\nA[시작] --> B\nB --> [\nC ->> D\nend\nB --> C;', '3, 4, 5'], src: 'flowchart TD\nA[주문] -->|예| B[주문 확인]\nA -->|예| C{끝?}\nsubgraph S[묶음]\nD[포장]\nend\nB --> D', edits: [['주문', '접수', 'A[접수] -->|예| B[주문 확인]'], ['예', '맞음', '|맞음| B', 0], ['끝?', '끝 (정말)', 'C{"끝 (정말)"}'], ['묶음', '배송', 'subgraph S[배송]']], stay: null },
  class: { wrong: ['classDiagram\nclass 주문 {\n+번호\n}\n주문 => 결제\n주문 --> 결제\n???', '5, 7'], src: 'classDiagram\nclass 주문 {\n<<interface>>\n+번호\n+합계()\n}\nclass 항목 {\n+번호\n}\n주문 "1" *-- "많음" 항목 : 담는다', edits: [['+합계()', '+총액()', '+총액()'], ['담는다', '포함', ': 포함'], ['많음', '여럿', '"여럿" 항목'], ['+번호', '+순번', 'class 항목 {\n+순번', 1]], stay: null },
  state: { wrong: ['stateDiagram-v2\n[*] --> 대기\n대기 -> 처리\n대기 --> 처리 : 시작\n}', '3, 5'], src: 'stateDiagram-v2\nstate "결제 대기" as p\n[*] --> p : 접수\np --> 끝 : 완료\nnote right of p : 십 분', edits: [['결제 대기', '입금 대기', 'state "입금 대기" as p'], ['접수', '신청', ': 신청'], ['십 분', '한 시간', ': 한 시간']], stay: null },
  arch: { wrong: ['architecture-beta\nservice a(server)[서버]\nservice 디비(database)[DB]\na:R -- L:b\na:R - L:a', '3, 4, 5'], src: 'architecture-beta\ngroup g(cloud)[내부망]\nservice a(server)[서버] in g\nservice b(database)[DB] in g\na:R -[조회]-> L:b', edits: [['서버', '웹 서버', 'a(server)[웹 서버]'], ['내부망', '전산실', 'g(cloud)[전산실]'], ['조회', '저장', '-[저장]->']], stay: null },
  packet: { wrong: ['packet-beta\n0-15: "가"\n31-16: "나"\n16-31 "다"\n+8: "라"', '3, 4'], src: 'packet-beta\ntitle 머리\n0-15: "종류"\n+16: "길이"', edits: [['종류', '형식', '0-15: "형식"'], ['머리', '앞부분', 'title 앞부분']], stay: ['15', '14'] },
  req: { wrong: ['requirementDiagram\nrequirement 가 {\nid: 1\n내용: 나\n}\n가 - 만족 -> 나\n없음 - traces -> 가', '4, 6, 7'], src: 'requirementDiagram\nrequirement 로그인 {\nid: R1\ntext: 암호로 본인을 확인한다\n}\nelement 서버 {\ntype: 장비\n}\n서버 - satisfies -> 로그인', edits: [['Text: 암호로 본인을 확인한다', 'Text: 지문으로 확인한다', 'text: 지문으로 확인한다'], ['ID: R1', 'ID: R7', 'id: R7'], ['Type: 장비', 'Type: 기계', 'type: 기계']], stay: ['<<satisfies>>', '<<만족>>'] },
  block: { wrong: ['block-beta\ncolumns 2\na["가"] b["나"]\n화면["다"]\na --> c\na --> b\nend', '4, 5, 7'], src: 'block-beta\ncolumns 3\na["화면"] space b[("서버")]\na -- "요청" --> b', edits: [['화면', '앱', 'a["앱"]'], ['서버', '저장소', 'b[("저장소")]'], ['요청', '호출', '"호출"']], stay: null },
  c4: { wrong: ['C4Context\nPerson(u, "고객")\nSystem(s "쇼핑몰")\nRel(u, x, "주문")\nSystm(k, "가")', '4, 5'], src: 'C4Context\nPerson(u, "고객", "사는 사람")\nSystem(s, "쇼핑몰", "주문 처리")\nRel(u, s, "주문", "HTTPS")', edits: [['고객', '손님', 'Person(u, "손님", "사는 사람")', 0, true], ['주문 처리', '주문과 결제', '"쇼핑몰", "주문과 결제"', 0, true]], stay: null },
};
for (const id of (process.argv[2] ?? Object.keys(CASES).join()).split(',')) {
  const k = CASES[id]; await clear(); await pick.selectOption(id); await wait(200);
  ok(`${id} 고르면 첫 줄이 들어가고 도면은 그대로`, (await text.inputValue()).trim().length > 4 && (await groups()) === 0 && !(await note.innerText()), await text.inputValue());
  const bad = [], names = await example.locator('option').allInnerTexts();
  for (let i = 1; i < names.length; i++) {
    await clear(); await example.selectOption({ index: i }); await wait(60);
    const said = await note.innerText(), hard = await unreadable();
    if (said || (await groups()) !== 1 || hard.length) bad.push(`${names[i]}: ${said} ${hard.join(', ')}`);
    if (out && i === 1) { await page.evaluate(() => { ui.editor.graph.clearSelection(); ui.actions.get('fitWindow').funct(); }); await wait(200); await page.screenshot({ path: `${out}/${id}.png` }); await page.evaluate(() => ui.editor.graph.zoomTo(1)); }
  }
  ok(`${id} 예시 ${names.length - 1}개가 모두 그려지고 읽힌다`, names.length > 6 && !bad.length, '\n  ' + bad.join('\n  '));
  // 저장했다 열어도 도형과 글이 남고 다시 고칠 수 있다
  await clear(); await example.selectOption({ index: 1 }); await wait(300); const before = await labels(), src0 = await text.inputValue();
  const shape = () => page.evaluate(() => { const g = ui.editor.graph, v = g.view, o = (n) => Math.round(n / v.scale); return Object.values(g.model.cells).filter((c) => c.vertex && g.getAttributeForCell(c, 'mermaidId')).map((c) => { const s = v.getState(c), p = v.getState(c.parent); return [g.getAttributeForCell(c, 'mermaidId'), o(s.width), o(s.height)].join(); }).sort().join(' '); });
  const was = await shape(), near = (a, b) => { const x = a.split(/[ ,]/), y = b.split(/[ ,]/); return x.length === y.length && x.every((v, i) => v === y[i] || Math.abs(v - y[i]) <= 1); }; // 인치로 바꾸며 1픽셀은 어긋날 수 있다
  const warn = await page.evaluate(async () => { const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${mxUtils.getXml(ui.editor.getGraphXml())}</diagram></mxfile>`); Daedalus.doc.show(await Daedalus.fromVsdx(v.b, 'a.vsdx'), 'a.vsdx', null); return v.w; }); await wait(500);
  const sort = (s) => s.replace(/\s/g, '').split('|').sort().join('|'), after = await labels();
  ok(`${id} vsdx로 저장했다 열기`, !warn.length && sort(after) === sort(before) && near(await shape(), was), JSON.stringify(warn) + '\n' + sort(before) + '\n' + sort(after) + '\n' + was + '\n' + await shape());
  if (out) { await page.evaluate(() => ui.actions.get('fitWindow').funct()); await wait(200); await page.screenshot({ path: `${out}/${id}-vsdx.png` }); await page.evaluate(() => ui.editor.graph.zoomTo(1)); }
  await page.evaluate(() => { const g = ui.editor.graph; g.setSelectionCell(Object.values(g.model.cells).find((c) => g.getAttributeForCell(c, 'mermaidId'))); }); await wait(200);
  ok(`${id} 다시 연 그림을 고르면 글이 나옴`, (await text.inputValue()) === src0 && (await pick.inputValue()) === id, await text.inputValue());
  // 틀린 줄
  await clear(); await pick.selectOption('sequence'); await type(k.wrong[0]);
  ok(`${id} 붙여 넣은 글의 종류를 따라간다`, (await pick.inputValue()) === id, await pick.inputValue());
  ok(`${id} 틀린 줄 번호`, (await note.innerText()) === `알아보지 못한 줄: ${k.wrong[1]}` && (await groups()) === 1, await note.innerText());
  // 도면에서 고친 글자
  await clear(); await type(k.src);
  const relabel = (from, to, nth = 0, part = false) => page.evaluate(([from, to, nth, part]) => { const g = ui.editor.graph, d = document.createElement('div'), t = (c) => { d.innerHTML = g.getLabel(c); return d.textContent; }; const c = Object.values(g.model.cells).filter((c) => (part ? t(c).includes(from) : t(c) === from || t(c) === '«interface»' + from))[nth]; g.labelChanged(c, part || t(c) !== from ? g.getLabel(c).replace(from, to) : to.replace(/</g, '&lt;')); }, [from, to, nth, part]);
  for (const [from, to, want, nth, part] of k.edits) { await relabel(from, to, nth, part); await wait(150); const v = await text.inputValue(); ok(`${id} 도면에서 ${from} → ${to}`, v.includes(want) && (await labels()).includes(to), v + ' / ' + await note.innerText()); }
  const now = await text.inputValue(); await page.evaluate(() => ui.editor.undoManager.undo()); await wait(200); ok(`${id} 글자와 글을 함께 되돌리기`, (await text.inputValue()) !== now); await page.evaluate(() => ui.editor.undoManager.redo()); await wait(200);
  if (k.stay) { await relabel(...k.stay); await wait(150); ok(`${id} 옮길 수 없는 글자는 도형에만`, (await text.inputValue()) === now && (await labels()).includes(k.stay[1]) && (await note.innerText()).includes('도형에만'), await text.inputValue()); }
}
// 문법 보기는 종류를 따라 바뀌고, 첫 줄만 있을 때 넣으면 예문의 첫 줄로 바뀐다
await clear(); await page.locator('.ddSeqHelp summary').click(); await pick.selectOption('c4'); await wait(1800); const cards = page.locator('.ddSeqHelp section');
ok('문법 보기 그림', (await cards.count()) > 10 && (await cards.locator('svg').count()) === (await cards.count()), `${await cards.count()} ${await cards.locator('svg').count()}`); if (out) await page.screenshot({ path: `${out}/help.png` });
const put = (t) => cards.filter({ hasText: t }).first().locator('button:has-text("넣기")').click();
await put('C4Dynamic: '); await wait(450); ok('빈 글에 넣으면 첫 줄도 따라감', (await text.inputValue()).startsWith('C4Dynamic\nPerson') && (await groups()) === 1, await text.inputValue());
await text.press('Control+End'); await put('C4Deployment: '); await wait(450); ok('쓰던 글에 넣으면 첫 줄은 그대로', !(await text.inputValue()).includes('C4Deployment'), await text.inputValue());
await clear(); await pick.selectOption('sequence'); await type('```mermaid\nflowchart LR\nA --> B\n```'); ok('``` 로 감싼 글도 그림', (await groups()) === 1 && (await pick.inputValue()) === 'flow', await note.innerText());
// 클래스 이름: 가리키는 자리만 모두 바뀌고, 따로 바꾼 색과 되돌리기도 지킨다
const cls = 'classDiagram\nclass 주문 {\n<<interface>>\n+주문 목록\n}\n주문 "주문" --> 주문항목 : 주문 넣기\n고객 --> 주문\n주문 : +합계()\n목록~주문~ --> 주문\nnote for 주문 "주문 메모"\nstyle 주문 fill:#ffffaa\n%% 주문 설명';
const rename = (from, to) => page.evaluate(([from, to]) => { const g = ui.editor.graph, c = Object.values(g.model.cells).find((k) => g.getAttributeForCell(k, 'mermaidId') === 'n:' + from); g.labelChanged(c, g.getLabel(c).replace(/[^<>]+(?=<\/b>)/, to)); }, [from, to]);
await clear(); await type(cls); await page.evaluate(() => { const g = ui.editor.graph, by = (i) => Object.values(g.model.cells).find((k) => g.getAttributeForCell(k, 'mermaidId') === i); g.setCellStyles('fillColor', '#ff0000', [by('n:주문')]); g.setCellStyles('strokeColor', '#00ff00', [by('e:고객->주문#0')]); });
await rename('주문', '신청'); await wait(300); const renamed = 'classDiagram\nclass 신청 {\n<<interface>>\n+주문 목록\n}\n신청 "주문" --> 주문항목 : 주문 넣기\n고객 --> 신청\n신청 : +합계()\n목록~주문~ --> 신청\nnote for 신청 "주문 메모"\nstyle 신청 fill:#ffffaa\n%% 주문 설명';
ok('클래스 이름을 가리키는 자리만 바뀜', (await text.inputValue()) === renamed && !(await note.innerText()), await text.inputValue() + await note.innerText());
const paint = () => page.evaluate(() => { const g = ui.editor.graph, of = (i, k) => g.getCurrentCellStyle(Object.values(g.model.cells).find((c) => g.getAttributeForCell(c, 'mermaidId') === i))[k]; return of('n:신청', 'fillColor') + of('e:고객->신청#0', 'strokeColor'); });
ok('이름을 바꿔도 따로 바꾼 색은 남음', (await paint()) === '#ff0000#00ff00', await paint());
await text.press('Control+End'); await page.keyboard.type('\n고객 --> 주문항목'); await wait(450); ok('이름을 바꾼 뒤 이어 써도 색이 남음', (await paint()) === '#ff0000#00ff00', await paint());
await type(cls); await rename('주문', '신청'); await wait(200); await page.evaluate(() => ui.editor.undoManager.undo()); await wait(300); ok('클래스 이름 되돌리기', (await text.inputValue()) === cls && !(await labels()).includes('신청'), await text.inputValue());
await rename('주문항목', '주문 항목들'); await wait(300); ok('띄어 쓴 이름은 보일 이름으로', (await text.inputValue()) === cls + '\nclass 주문항목["주문 항목들"]' && (await labels()).includes('주문 항목들'), await text.inputValue());
await rename('주문', '고객'); await wait(300); ok('이미 있는 이름도 합치지 않음', (await text.inputValue()).includes('class 주문["고객"] {') && (await text.inputValue()).includes('고객 --> 주문\n'), await text.inputValue());
await rename('목록', '명단&lt;주문&gt;'); await wait(300); ok('자료형이 붙은 이름', (await text.inputValue()).includes('명단~주문~ --> 주문'), await text.inputValue());
// 다른 종류의 이름, 빈 선에 쓰기와 지우기: [글, 이름표, 새 글자, 바라는 글]
const S = 'stateDiagram-v2\n[*] --> 처리\nstate 처리 {\n[*] --> 검사\n검사 --> [*]\n}\n처리 --> 끝 : 처리 끝남\nnote right of 끝 : 끝 메모', F = 'flowchart LR\n주문-->결제 & 배송\nsubgraph 창고\n배송---보관["주문 보관"]\nend\n결제 -- 주문 넘김 --> 보관\nstyle 주문 fill:#ffffaa', R = 'requirementDiagram\nrequirement 로그인 {\nid: 1\ntext: 로그인 필수\n}\nelement 서버 {\ntype: 로그인\n}\n서버 - satisfies -> 로그인', C = 'classDiagram\n가 --> 나\n나 --> 가 : 답', A = 'architecture-beta\nservice a(server)\nservice b(disk)[저장]\na:R -- L:b', B = 'block-beta\ncolumns 3\na space b\na --> b', K = 'C4Context\nPerson(u)\nSystem(s, "몰")\nRel(u, s)';
for (const [src, key, to, want] of [
  [S, 'n:처리', '작업', S.replace('--> 처리\n', '--> 작업\n').replace('state 처리', 'state 작업').replace('\n처리 -->', '\n작업 -->')], [S, 'n:끝', '종료', S.replace('--> 끝 ', '--> 종료 ').replace('of 끝', 'of 종료')], [S, 'n:검사', '서류 검사', S + '\nstate "서류 검사" as 검사'], [S, 'n:처리', '작업 중', S.replace('state 처리', 'state "작업 중" as 처리')],
  [S, 'e:처리_start->검사#0', '시작', S.replace('--> 검사\n', '--> 검사 : 시작\n')], [S, 'e:처리->끝#0', '', S.replace(' : 처리 끝남', '')],
  [F, 'n:주문', '접수', F.replace('\n주문-->', '\n접수-->').replace('style 주문', 'style 접수')], [F, 'n:배송', '배달', F.replaceAll('배송', '배달')], [F, 'n:창고', '물류', F.replace('창고', '물류')], [F, 'n:결제', '카드 (결제)', F.replace('결제 &', '결제["카드 (결제)"] &')], [F, 'n:결제', '배송', F.replace('결제 &', '결제["배송"] &')],
  [F, 'e:주문->결제#0', '요청', undefined], [F, 'e:배송->보관#0', '넣기', F.replace('---', '---|넣기|')], [F, 'e:결제->보관#0', '', F.replace('-- 주문 넘김 -->', '-->')],
  [R, 'n:로그인/2', '접속', R.replace('requirement 로그인', 'requirement 접속').replace('-> 로그인', '-> 접속')], [R, 'n:서버/2', '인증 서버', R.replace('element 서버', 'element "인증 서버"').replace('\n서버 -', '\n"인증 서버" -')],
  [C, 'e:가->나#0', '물음', C.replace('--> 나', '--> 나 : 물음')], [C, 'e:나->가#0', '', C.replace(' : 답', '')],
  [A, 'n:a', '웹 서버', A.replace('a(server)', 'a(server)["웹 서버"]')], [A, 'e:a->b#0', '읽기', A.replace('--', '-[읽기]-')],
  [B, 'n:a', '화면', B.replace('\na space', '\na["화면"] space')], [B, 'e:a->b#0', '호출', B.replace('-->', '-->|호출|')],
  [K, 'n:u', '고객', K.replace('Person(u)', 'Person(u, "고객")')], [K, 'e:u->s#0', '주문', K.replace('(u, s)', '(u, s, "주문")')],
]) {
  await clear(); await type(src);
  await page.evaluate(([key, to]) => { const g = ui.editor.graph, [id, nth] = key.split('/'), own = (c) => g.getAttributeForCell(c, 'mermaidId'); let c = Object.values(g.model.cells).find((k) => own(k) === id); if (nth) c = c.children.filter((k) => !own(k))[nth]; const old = g.getLabel(c); g.labelChanged(c, /<b>/.test(old) ? `<b>${to}</b>` : /<div/.test(old) ? old.replace(/>[^<]+</, `>${to}<`) : to); }, [key, to]); await wait(200);
  const v = await text.inputValue(), told = await note.innerText();
  if (want === undefined) { ok(`${key} 화살표 하나가 여러 선이면 도형에만`, v === src && told.includes('도형에만'), v); continue; }
  ok(`${src.split('\n')[0]} ${key} → ${to || '(지움)'}`, v === want && !told, v + ' / ' + told);
}
// 찾기/바꾸기가 글도 함께 바꾼다
await clear(); await type('classDiagram\nclass A["주문 창"] {\n+주문 번호\n}\nclass 주문함 {\n+주문 번호\n}\nA "주문 하나" --> 주문함 : 주문 보냄'); await page.evaluate(() => ui.actions.get('findReplace').funct()); await wait(300);
await page.locator('.ddFind input').first().fill('주문'); await page.locator('.ddFind input').nth(1).fill('신청'); await wait(400); await page.locator('.ddFind .geBtn:text-is("모두 바꾸기")').click(); await wait(800);
const found = await text.inputValue(); ok('모두 바꾸기', !found.includes('주문') && found.split('신청').length === 8 && !(await labels()).includes('주문'), found + ' / ' + await labels());
// 정한 글꼴, 크기, 두께를 쓴다
await clear(); const kept = await page.evaluate(() => localStorage.getItem('dd-font')); await page.evaluate(() => localStorage.setItem('dd-font', JSON.stringify({ family: 'Gulim', size: 10, edge: 8, seq: 8, line: 2, wire: 3 })));
await type('flowchart TD\nA[가] -->|나| B[다]'); const look = await page.evaluate(() => { const g = ui.editor.graph, of = (l) => g.getCurrentCellStyle(Object.values(g.model.cells).find((c) => g.getLabel(c) === l)), a = of('가'), e = of('나'); return [a.fontFamily, a.fontSize, a.strokeWidth, e.fontFamily, e.fontSize, e.strokeWidth].join(); });
ok('기본 글꼴과 선 설정', look === 'Gulim,8,2,Gulim,8,3', look); await page.evaluate((v) => (v === null ? localStorage.removeItem('dd-font') : localStorage.setItem('dd-font', v)), kept);
ok('화면 오류 없음', !log.some((x) => /PAGEERROR|Uncaught|Refused|^sequence/.test(x)), log.filter((x) => /ERROR|Uncaught|Refused|^sequence/.test(x)).join('|').slice(0, 600));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
