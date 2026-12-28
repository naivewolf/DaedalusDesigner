// 저장 → 다시 열기 결과가 원래 도면과 같은지 비교한다.
import fs from 'node:fs'; import { start } from './lib.mjs';
const { app, page, log } = await start();
const list = process.argv.slice(2); let bad = 0;
for (const src of list) {
  const xml = /^(tpl:|catalog)/.test(src) ? src : fs.readFileSync(src, 'utf8');
  const r = await page.evaluate(async (x) => {
    if (x.startsWith('tpl:')) x = Daedalus.TEMPLATES.find((t) => 'tpl:' + t.id === x).xml(); if (x === 'catalog') x = Daedalus.catalog();
    const v = await Daedalus.toVsdx(x); const back = await Daedalus.fromVsdx(v.b, 'a.vsdx'); const v2 = await Daedalus.toVsdx(back);
    const model = (xml) => [...mxUtils.parseXml(xml).getElementsByTagName('diagram')].map((d) => { const m = new mxGraphModel(); const n = mxUtils.parseXml(mxUtils.getXml(d.getElementsByTagName('mxGraphModel')[0])); new mxCodec(n).decode(n.documentElement, m); return { name: d.getAttribute('name'), w: n.documentElement.getAttribute('pageWidth'), h: n.documentElement.getAttribute('pageHeight'), m }; });
    const A = model(x), B = model(back), diff = []; let n = 0;
    const norm = (s) => (s || '').split(';').filter(Boolean).sort().join(';');
    const g = (c) => { const q = c.geometry; if (!q) return ''; const f = (v) => Math.round((v || 0) * 10) / 10; const p = (o) => (o ? f(o.x) + ',' + f(o.y) : ''); return [f(q.x), f(q.y), f(q.width), f(q.height), (q.points || []).map(p).join(' '), c.source ? '' : p(q.sourcePoint), c.target ? '' : p(q.targetPoint), p(q.offset)].join('|'); };
    const val = (c) => { const v = c.value; if (v && v.attributes) return [...v.attributes].map((a) => a.name + '=' + a.value).sort().join('&'); return 'label=' + (v || ''); };
    A.forEach((a, i) => { const b = B[i]; if (!b) { diff.push('쪽 없음 ' + a.name); return; } if (a.name !== b.name || a.w !== b.w || a.h !== b.h) diff.push(`쪽 ${a.name} ${a.w}x${a.h} -> ${b.name} ${b.w}x${b.h}`);
      if (val(a.m.root) !== val(b.m.root)) diff.push(`쪽 데이터 ${a.name}\n   ${val(a.m.root)}\n   ${val(b.m.root)}`);
      const cb = b.m.cells; for (const id in a.m.cells) { const c = a.m.cells[id]; if (!c.vertex && !c.edge) continue; n++; let d = cb[id];
        if (!d && c.parent.edge) d = (cb[c.parent.id]?.children || []).find((k) => val(k) === val(c)); if (!d) { diff.push(`없음 ${id} ${val(c)}`); continue; }
        if (norm(c.style) !== norm(d.style)) diff.push(`스타일 ${id}\n   ${norm(c.style)}\n   ${norm(d.style)}`); if (val(c) !== val(d)) diff.push(`값 ${id}\n   ${val(c)}\n   ${val(d)}`); if (g(c) !== g(d)) diff.push(`위치 ${id} ${g(c)} -> ${g(d)}`);
        if ((c.source?.id) !== (d.source?.id) || (c.target?.id) !== (d.target?.id)) diff.push(`연결 ${id}`); if (!c.edge && !c.parent.edge && c.parent.id !== d.parent.id) diff.push(`부모 ${id} ${c.parent.id} -> ${d.parent.id}`); }
      const extra = Object.keys(cb).filter((k) => !a.m.cells[k] && !cb[k].parent?.edge); if (extra.length) diff.push('더 생김 ' + extra.map((k) => k + ':' + cb[k].style).join(' / ').slice(0, 400));
    });
    return { n, diff, same: v.b.length, second: v2.b.length };
  }, xml);
  bad += r.diff.length; console.log(r.diff.length ? 'BAD' : 'OK ', src, r.n, '개', r.same, r.second); r.diff.slice(0, 12).forEach((d) => console.log('  ', d));
}
if (log.length) console.log([...new Set(log)].slice(0, 10).join('\n')); await app.close(); process.exit(bad ? 1 : 0);
