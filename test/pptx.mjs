// PowerPoint 내보내기 시험: node test/pptx.mjs [도면.xml|tpl:이름|catalog 출력.pptx]
import fs from 'node:fs'; import { strFromU8, unzipSync } from 'fflate'; import { start } from './lib.mjs';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const { app, page, log } = await start();
const make = async (x) => Buffer.from(await page.evaluate(async (x) => b64(await Daedalus.toPptx(x === 'catalog' ? Daedalus.catalog() : x.startsWith('tpl:') ? Daedalus.TEMPLATES.find((t) => 'tpl:' + t.id === x).xml() : x)), x), 'base64');
const [src, out] = process.argv.slice(2);
try {
  if (out) fs.writeFileSync(out, await make(/^(tpl:|catalog)/.test(src) ? src : fs.readFileSync(src, 'utf8')));
  else {
    const cell = (id, value, style, x, y, w, h) => `<mxCell id="${id}" value="${value}" style="${style}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`;
    const edge = (id, style) => `<mxCell id="${id}" style="${style}" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>`;
    const model = (w, h, body) => `<mxGraphModel page="1" pageWidth="${w}" pageHeight="${h}"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${body}</root></mxGraphModel>`;
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 4; return c.toDataURL().replace(';base64', ''); });
    const files = unzipSync(await make(`<mxfile><diagram id="p1" name="첫 쪽">${model(1000, 500,
      cell('a', '가 &amp;amp; 나', 'html=1;whiteSpace=wrap;', 100, 100, 200, 100) + cell('b', '돌림', 'html=1;rotation=30;', 600, 100, 100, 100) + cell('c', '', `shape=image;image=${png};`, 100, 300, 50, 50) +
      `<UserObject id="l" label="쪽 링크" link="data:page/id,p2">${cell('', '', 'rounded=1;html=1;', 300, 300, 100, 50).replace(/ (id|value)=""/g, '')}</UserObject>` +
      edge('e1', 'endArrow=classic;') + edge('e3', 'endArrow=classic;edgeStyle=orthogonalEdgeStyle;exitX=0.5;exitY=1;entryX=0;entryY=0.5;') + edge('e2', 'endArrow=block;endFill=0;'))}</diagram><diagram id="p2" name="둘째 쪽">${model(500, 500, cell('a', '작은 쪽', 'html=1;', 0, 0, 500, 500))}</diagram></mxfile>`));
    const text = (n) => strFromU8(files[n]), s1 = text('ppt/slides/slide1.xml'), s2 = text('ppt/slides/slide2.xml');
    const broken = await page.evaluate((l) => l.filter((x) => new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')).length, Object.keys(files).filter((n) => /\.(xml|rels)$/.test(n)).map(text));
    ok('모든 XML이 올바름', broken === 0, String(broken));
    ok('첫 페이지 크기의 슬라이드', text('ppt/presentation.xml').includes('<p:sldSz cx="9144000" cy="4572000"/>') && !files['ppt/slides/slide3.xml']);
    ok('도형의 위치와 크기', s1.includes('<a:off x="914400" y="914400"/><a:ext cx="1828800" cy="914400"/>'));
    ok('고칠 수 있는 글자', s1.includes('<a:t>가 &amp; 나</a:t>')); ok('회전', s1.includes('rot="1800000"'));
    ok('보통 화살표는 선 끝 모양으로', s1.includes('<a:tailEnd type="stealth"') && !/<p:cxnSp>(?:(?!<\/p:cxnSp>).)*custGeom/.test(s1)); ok('빈 화살표는 그린 모양으로', s1.includes('<a:tailEnd type="stealth"') && s1.split('<a:tailEnd').length === 3);
    ok('그림', !!files['ppt/media/image1.png'] && s1.includes('<p:pic>')); ok('페이지 링크', s1.includes('hlinksldjump') && text('ppt/slides/_rels/slide1.xml.rels').includes('slide2.xml'));
    ok('크기가 다른 페이지는 가운데에', s2.includes('<a:off x="2286000" y="0"/><a:ext cx="4572000" cy="4572000"/>'));
  }
  ok('화면 오류 없음', !log.some((l) => /PAGEERROR|Uncaught|^record/.test(l)), log.filter((l) => /ERROR|Uncaught|^record/.test(l)).join('|').slice(0, 400));
} finally { await app.close(); }
console.log(fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
