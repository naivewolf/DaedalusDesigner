// 글로 그리기의 \n 줄바꿈 시험: 아홉 종류의 도형·선·메모·묶음 이름, 잘림과 겹침, 도면에서 고치기, vsdx 왕복: node test/breaks.mjs
import { start } from './lib.mjs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, c ? '' : x); if (!c) fail++; };
const { app, page, log } = await start(), wait = (ms) => page.waitForTimeout(ms), text = page.locator('.ddSeqText'), note = page.locator('.ddSeqNote');
await wait(1000); await page.evaluate(() => ui.actions.get('ddSequence').funct()); await wait(300);
const clear = () => page.evaluate(() => { const g = ui.editor.graph; g.removeCells(g.getChildCells(g.getDefaultParent(), true, true)); });
// 화면에 보이는 줄. bad: 칸에서 잘린 글자, 묶음 이름을 덮은 도형
const look = () => page.evaluate(() => {
  const g = ui.editor.graph, z = g.view.scale, rows = [], bad = [];
  for (const c of Object.values(g.model.cells)) {
    const s = g.view.getState(c); if (!s?.text || !g.getLabel(c)) continue;
    const n = [...s.text.node.querySelectorAll('foreignObject div')].at(2) ?? s.text.node, r = document.createRange(); r.selectNodeContents(n);
    const tops = [...r.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top)).sort((a, b) => a - b).filter((y, i, a) => !i || y - a[i - 1] > 4 * z);
    const b = r.getBoundingClientRect(), o = g.container.getBoundingClientRect(), top = b.top - o.top + g.container.scrollTop, name = n.textContent.replace(/\s+/g, '');
    rows.push([name, tops.length]);
    if (/overflow=hidden/.test(c.style) && b.height > s.height + 2) bad.push('잘림 ' + name);
    if (/verticalAlign=top|^swimlane/.test(c.style)) for (const k of c.children ?? []) { const q = g.view.getState(k); if (k.vertex && !/^line/.test(k.style) && (g.getLabel(k)) && q.y < top + b.height - 3 * z && q.y + q.height > top && q.x < b.right - o.left + g.container.scrollLeft && q.x + q.width > b.left - o.left + g.container.scrollLeft) bad.push('덮임 ' + name); }
  }
  return { rows, bad };
});
// @ 자리에서 줄을 바꾼다. 셋째: [도형 글자의 한 줄, 고친 글자, 글에 있어야 하는 것]
const CASES = {
  시퀀스: ['box 묶@음\nparticipant A as 가@나\nend\nA->>B: 요@청\nB-->>A: 응@답@셋\nA->>A: 자@기\nalt 조@건\nA->>B: x\nelse 다@른\nA->>B: y\nend\nNote over A: 메@모', '묶음:2 가나:2 요청:2 응답셋:3 자기:2 [조건]:2 [다른]:2 메모:2', [['청', '구', 'A->>B: 요\\n구'], ['답', '신', 'B-->>A: 응\\n신\\n셋'], ['음', '기', 'box 묶\\n기'], ['나', '다', 'A as 가\\n다'], ['모', '뉴', 'Note over A: 메\\n뉴']]],
  순서도: ['flowchart TD\nsubgraph G [묶@음]\nA[접@수]\nend\nA -->|예@스| B{"결@제"}\nA -- 아@니 --> C[\\넓은/]', '묶음:2 접수:2 결제:2 예스:2 아니:2 넓은:1', [['수', '속', 'A[접\\n속]'], ['스', '외', '|예\\n외|']]],
  클래스: ['classDiagram\nclass A["주@문@셋"] {\n+String 이@름\n+go(a@b) int\n}\nA --> B : 관@계\nnote for A "메@모"', '주문셋:3 +String이름:2 +go(ab)int:2 관계:2 메모:2', [['계', '련', ': 관\\n련'], ['름', '마', '+String 이\\n마']]],
  상태: ['stateDiagram-v2\nstate "처@리" as P {\nX --> Y\n}\nstate "대@기" as S\n[*] --> S : 시@작\nS --> P: 이@동\nnote right of S : 메@모', '처리:2 대기:2 시작:2 이동:2 메모:2', [['동', '전', 'S --> P: 이\\n전']]],
  아키텍처: ['architecture-beta\ngroup g(cloud)[묶@음]\nservice a(server)[서@버] in g\nservice b(database)[디@비] in g\na:R -[선@글]- L:b', '묶음:2 서버:2 디비:2 선글:2', [['버', '류', '[서\\n류]']]],
  패킷: ['packet-beta\ntitle 제@목\n0-15: "출@발@셋"\n16-31: "도@착"\n32-63: "아래"', '제목:2 출발셋:3 도착:2 아래:1', [['착', '달', '"도\\n달"']]],
  요구사항: ['requirementDiagram\nrequirement r1 {\nid: 1@2\ntext: "본@문"\nrisk: high\nverifymethod: test\n}\nelement e1 {\ntype: "종@류"\n}\ne1 - satisfies -> r1', 'ID:12:2 Text:본문:2 Type:종류:2', [['문', '인', '"본\\n인"']]],
  블록: ['block-beta\ncolumns 2\na["가@나"] b("다@라")\na -- "선@글" --> b', '가나:2 다라:2 선글:2', [['나', '위', 'a["가\\n위"]']]],
  C4: ['C4Context\ntitle 제@목\nPerson(a, "고@객", "설@명")\nSystem_Boundary(z, "경@계") {\nSystem(b, "시@스템", "설@명")\n}\nRel(a, b, "사@용", "기@술")', '제목:2 고객[Person]설명:5 경계[SYSTEM]:3 시스템[SoftwareSystem]설명:5 사용[기술]:4', [['객', '수', '"고\\n수"']]],
};
for (const [name, [src, want, edits]] of Object.entries(CASES)) {
  await clear(); const typed = src.replaceAll('@', '\\n'); await text.fill(typed); await wait(450);
  const { rows, bad } = await look(), got = rows.map((r) => r.join(':'));
  ok(`${name}: 줄이 바뀜`, !(await note.innerText()) && want.split(' ').every((w) => got.includes(w)), `${await note.innerText()} ${got.join(' ')}`);
  ok(`${name}: 잘리거나 덮이지 않음`, !bad.length, bad.join(', '));
  for (const [from, to, has] of edits) {
    await page.evaluate(([from, to]) => { const g = ui.editor.graph, hit = (c) => g.getLabel(c).replace(/<br\s*\/?>/g, '\n').replace(/<[^>]*>/g, '\n').split('\n').some((l) => l.endsWith(from)), c = Object.values(g.model.cells).find((k) => g.getLabel(k) && hit(k)); g.labelChanged(c, g.getLabel(c).replace(new RegExp(from + '(?=\\n|<|$)'), to)); }, [from, to]); await wait(250);
    const v = await text.inputValue(); ok(`${name}: 도면에서 ${from} → ${to}`, v.includes(has) && !v.includes('<br'), `${v} / ${await note.innerText()}`);
  }
  const shown = JSON.stringify((await look()).rows.sort());
  await page.evaluate(async () => { const v = await Daedalus.toVsdx(`<mxfile><diagram id="p" name="p">${mxUtils.getXml(ui.editor.getGraphXml())}</diagram></mxfile>`); Daedalus.doc.show(await Daedalus.fromVsdx(v.b, 'a.vsdx'), 'a.vsdx', null); }); await wait(500);
  const again = JSON.stringify((await look()).rows.sort()); ok(`${name}: 다시 열어도 같은 줄`, again === shown, `${shown}\n${again}`);
}
ok('화면 오류 없음', !log.some((x) => /PAGEERROR|Uncaught|^sequence/.test(x)), log.filter((x) => /ERROR|Uncaught|^sequence/.test(x)).join('|').slice(0, 500));
console.log(fail ? `실패 ${fail}` : '모두 통과'); await app.close(); process.exit(fail ? 1 : 0);
