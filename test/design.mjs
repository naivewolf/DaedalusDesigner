// Claude Code용 설계 문서 시험: node test/design.mjs [양식 이름] 이름을 주면 문서를 보여 주기만 한다.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { start } from './lib.mjs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, c ? '' : x); if (!c) fail++; };
const { app, page, log } = await start();
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dd-design-')), 'design.md');
const make = async (xml) => {
  await page.evaluate((x) => Daedalus.doc.show(x, 'a.vsdx', null), xml); await page.waitForTimeout(500);
  await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, f);
  const end = page.evaluate(() => Daedalus.doc.exportAs('md'));
  if (await page.evaluate(() => ui.pages.length > 1)) await page.click('button:has-text("다음…")');
  await end; return fs.readFileSync(f, 'utf8');
};
const tpl = (id) => page.evaluate((x) => Daedalus.TEMPLATES.find((t) => t.id === x).xml(), id);
try {
  if (process.argv[2]) console.log(await make(await tpl(process.argv[2])));
  else {
    const has = (n, text, want) => ok(n, text.includes(want), text.includes(want) ? '' : `없음: ${want}\n${text}`);
    const server = await make(await tpl('server'));
    ok('포함 관계, 종류, 속성', /\n- \[1-\d+\] 웹 서버 Active \/ Active \(이중화 묶음\)\n  - \[1-\d+\] WEB #1 \(웹 서버\) — IP: 10\.10\.1\.11; OS: 구름OS\n/.test(server));
    ok('양쪽 연결', /- \[1-\d+\] 업무 사용자 ↔ \[1-\d+\] 방화벽\n/.test(server)); ok('선 이름과 비동기', /공유 스토리지 → \[1-\d+\] 백업 장비: 야간 백업 \(비동기 호출\)/.test(server));
    // vsdx로 저장했다가 다시 열어도 같은 설계여야 한다.
    const again = await make(await page.evaluate(async (x) => Daedalus.fromVsdx((await Daedalus.toVsdx(x)).b, 't.vsdx'), await tpl('server')));
    ok('.vsdx로 저장했다 열어도 같음', again === server, again === server ? '' : again);
    const v = (id, value, style, extra = '') => `<mxCell id="${id}" value="${value}" style="${style}" vertex="1" parent="1" ${extra}><mxGeometry x="10" y="10" width="80" height="40" as="geometry"/></mxCell>`;
    const e = (id, style, ends) => `<mxCell id="${id}" style="${style}" edge="1" parent="1" ${ends}><mxGeometry relative="1" as="geometry"/></mxCell>`;
    const data = JSON.stringify({ data: 'sequenceDiagram\n  가->>나: 요청' }).replace(/"/g, '&quot;');
    const model = (body) => `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${body}</root></mxGraphModel>`;
    const own = await make(`<mxfile><diagram id="p1" name="첫 쪽">${model(
      v('a', '주문&lt;br&gt;&lt;b&gt;서비스&lt;/b&gt;', 'html=1;') + v('b', 'List&lt;String&gt;', 'shape=cylinder3;') + v('c', '', 'html=1;') + v('d', '숨김', 'html=1;', 'visible="0"') +
      `<UserObject id="l" label="상세" link="data:page/id,p2" tooltip="다음 쪽">${v('', '', 'html=1;').replace(/ (id|value)=""/g, '')}</UserObject>` +
      e('e1', 'endArrow=block;endFill=0;dashed=1;', 'source="a" target="b"') + '<mxCell id="t" value="1..*" style="edgeLabel;html=1;" vertex="1" connectable="0" parent="e1"><mxGeometry relative="1" as="geometry"/></mxCell>' + e('e2', 'endArrow=none;', 'source="a"') +
      `<UserObject id="m" label="" mermaidData="${data}"><mxCell style="group;" vertex="1" parent="1"><mxGeometry width="100" height="100" as="geometry"/></mxCell></UserObject>` + v('m1', '그림 속', 'html=1;').replace('parent="1"', 'parent="m"'))}</diagram><diagram id="p2" name="둘째 쪽">${model('')}</diagram></mxfile>`);
    has('여러 줄 글자', own, '- [1-1] 주문 / 서비스\n'); has('HTML이 아닌 글자와 다른 모양', own, '- [1-2] List<String> (cylinder3)\n'); has('링크와 설명', own, '- [1-3] 상세 — 설명: 다음 쪽; 링크: 둘째 쪽\n');
    has('선 위 글자와 UML 선 끝', own, '[1-1] 주문 / 서비스 → [1-2] List<String>: 1..* (점선; 선 끝 none / block(빈 모양))'); has('한쪽만 붙은 선', own, '주문 / 서비스 — (도형에 붙지 않음)');
    has('Mermaid 원문', own, '```mermaid\nsequenceDiagram\n  가->>나: 요청\n```'); ok('숨긴 것, 장식, Mermaid 도형은 뺌', !/숨김|그림 속|\[1-4\]/.test(own)); has('빈 페이지', own, '## 2. 둘째 쪽\n\n(빈 페이지)');
    // 글로 그리기의 아홉 가지를 패널에서 한 쪽에 모두 그린다. 마지막 것은 AI 답에서 ``` 줄까지 함께 복사한 글이다.
    await page.evaluate(() => { Daedalus.doc.blank(); ui.actions.get('ddSequence').funct(); }); await page.waitForTimeout(500);
    const kinds = await page.locator('[aria-label="그림 종류"] option').evaluateAll((l) => l.map((o) => [o.value, o.textContent])), box = page.locator('.ddSeqText'), wrote = [];
    for (const [id] of [...kinds, ['flow']]) {
      await page.selectOption('[aria-label="그림 종류"]', id);
      if (wrote.length < kinds.length) await page.selectOption('[aria-label="예시 넣기"]', { index: 1 }); else await box.fill('```mermaid\nflowchart LR\n복사 --> 붙임\n```');
      await page.waitForTimeout(500); wrote.push((id === 'sequence' ? 'sequenceDiagram\n' : '') + (await box.inputValue()).trim());
    }
    const drawn = await page.evaluate(() => mxUtils.getXml(ui.getXmlFileData(true, false, true))), blocks = (t) => [...t.matchAll(/```mermaid\n([\s\S]*?)\n```(?=\n)/g)].map((m) => m[1]);
    const squash = (t) => t.replace(/^```.*$/gm, '').replace(/\s+/g, ' ').trim();
    const direct = blocks(await make(drawn)), saved = blocks(await make(await page.evaluate(async (x) => Daedalus.fromVsdx((await Daedalus.toVsdx(x)).b, 't.vsdx'), drawn)));
    ok('종류는 아홉 가지', kinds.length === 9, String(kinds.length));
    for (const [i, name] of [...kinds.map((k) => k[1]), '``` 줄이 든 글'].entries()) { ok('글 그대로: ' + name, squash(direct[i] ?? '') === squash(wrote[i]) && !/```/.test(direct[i]), `${direct[i]}\n<> ${wrote[i]}`); ok('.vsdx로 저장한 뒤: ' + name, !!direct[i] && saved.includes(direct[i])); }
    ok('남는 코드 블록 없음', direct.length === 10 && saved.length === 10, `${direct.length} ${saved.length}`);
  }
  ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught/.test(l)), log.filter((l) => /PAGEERROR|Uncaught/.test(l)).join('|'));
} catch (e) { ok('시험 진행', false, e.stack); }
await app.close(); process.exit(fail ? 1 : 0);
