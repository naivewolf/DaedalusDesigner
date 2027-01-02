// 변환기가 그린 도형(시퀀스 제외)을 정한 글꼴, 글자 크기, 선 두께에 맞추고, 가려서 못 읽는 자리를 고친다.
import { fontPrefs } from './font.ts';
import { plain } from './sequenceText.ts';
import { kind, type KindId } from './textKinds.ts';

const r2 = (v: number): number => Math.round(v * 100) / 100;
const num = (n: Element, k: string): number => Number(n.getAttribute(k) ?? 0);
const geoOf = (c: Element): Element => c.querySelector('mxGeometry')!;
const idOf = (c: Element): string => c.getAttribute('id') ?? c.parentElement!.getAttribute('id')!;
/** 이름과 글을 가진 요소. 이름표가 있으면 겉을 싼 UserObject, 없으면 mxCell */
const boxOf = (c: Element): Element => (c.hasAttribute('id') ? c : c.parentElement!);
const SIZES = /(^|;)(fontSize|strokeWidth|startSize|endSize|footerSize|centerRadius|size|arcSize|spacing(?:Left|Right|Top|Bottom)?|margin(?:Top|Bottom)|(?:source|target)JettySize|(?:entry|exit)D[xy])=(-?[\d.]+)/g;

export function fit(xml: string, id: KindId): string {
  const { family, seq, line, wire } = fontPrefs(), K = seq / kind(id).base;
  const doc = mxUtils.parseXml(id === 'req' ? xml.replaceAll(PAD, '') : xml) as XMLDocument;
  repair(doc, id); stretch(doc, id);
  const cells = [...doc.querySelectorAll('mxCell[style]')];
  const parents = new Set(cells.map((c) => c.getAttribute('parent')));
  // 블록은 상자 사이가 8이라 화살촉이 상자를 덮는다. 판을 늘리고 상자는 제 크기로 두어 사이를 벌린다.
  const leaves = cells.filter((c) => c.getAttribute('vertex') === '1' && !parents.has(idOf(c)));
  const gap = id === 'block' && cells.some((c) => c.getAttribute('edge') === '1') ? 26 : 0;
  const room = (k: string): number => (gap ? 1 + gap / Math.min(...leaves.map((c) => num(geoOf(c), k)).filter((v) => v > 0)) : 1), sx = room('width'), sy = room('height');
  for (const cell of cells) {
    const box = boxOf(cell);
    const edge = cell.getAttribute('edge') === '1', width = edge ? wire : line, own = cell.getAttribute('style')!;
    const title = /verticalAlign=top/.test(own) && !/^(text|edgeLabel|swimlane);|shape=image/.test(own) && parents.has(idOf(cell)) && !/(^|;)align=left/.test(own);
    const small = (s: string): string => {
      let o = s.replace(/fontFamily=[^;]*/g, 'fontFamily=' + family).replace(/^edgeLabel;(.*)fontSize=11/, 'edgeLabel;$1fontSize=14') // 관계 끝의 개수는 원래 작아서 덜 줄인다.
        .replace(SIZES, (_m, p, k, v) => `${p}${k}=${k === 'fontSize' ? Math.max(6, Math.round(v * K)) : k === 'strokeWidth' ? r2(v * width * (v > 1 ? K : 1)) : (k === 'size' && v <= 1) || (k === 'arcSize' && !/absoluteArcSize=1/.test(s)) ? v : r2(v * K)}`);
      if (!/fontFamily=/.test(o)) o = `${o.replace(/;?$/, ';')}fontFamily=${family};`;
      if (width !== 1 && !/strokeWidth=|^text;|^edgeLabel;|shape=image/.test(o)) o += `strokeWidth=${width};`;
      // 묶음 이름은 가운데로 들어오는 선에 가리지 않게 왼쪽에 둔다.
      if (title) o = `${o.replace(/(^|;)align=\w+;?/, '$1')}align=left;spacingLeft=${r2(10 * K)};`;
      return o;
    };
    for (const [n, k] of [[cell, 'style'], [box, 'mermaidBaseStyle']] as const) if (n.hasAttribute(k)) n.setAttribute(k, small(n.getAttribute(k)!));
    // C4는 글자 크기를 글 안에 적는다.
    for (const k of ['label', 'value', 'mermaidBaseValue']) if (box.hasAttribute(k)) box.setAttribute(k, box.getAttribute(k)!.replace(/(font-size|margin-top):([\d.]+)px/g, (_m, p, v) => `${p}:${r2(v * K)}px`));
    const geo = cell.querySelector('mxGeometry'); if (!geo) continue;
    const kx = K * sx, ky = K * sy, set = (n: Element, k: string, v: number): void => { if (n.hasAttribute(k) || v) n.setAttribute(k, String(r2(v))); };
    for (const p of geo.querySelectorAll('mxPoint')) { set(p, 'x', num(p, 'x') * kx); set(p, 'y', num(p, 'y') * ky); }
    if (geo.getAttribute('relative') === '1') { if (!edge) for (const k of ['width', 'height']) set(geo, k, num(geo, k) * K); continue; }
    const cut = gap && !parents.has(idOf(cell)) ? gap * K : 0;
    set(geo, 'x', num(geo, 'x') * kx + cut / 2); set(geo, 'y', num(geo, 'y') * ky + cut / 2);
    set(geo, 'width', num(geo, 'width') * kx - cut); set(geo, 'height', num(geo, 'height') * ky - cut);
  }
  return mxUtils.getXml(doc) as string;
}

/** 변환기는 칸과 묶음 이름의 자리를 한두 줄로 정해 둔다. 줄이 더 많으면 늘리고 아래의 것을 그만큼 내린다(크기를 바꾸기 전). */
function stretch(doc: XMLDocument, id: KindId): void {
  const cells = [...doc.querySelectorAll('mxCell[style]')], byId = new Map(cells.map((c) => [idOf(c), c])), LINE = kind(id).base * 1.2;
  const styleOf = (c: Element): string => c.getAttribute('style')!, kids = (c: Element): Element[] => cells.filter((k) => k.getAttribute('parent') === idOf(c));
  const rows = (c: Element): number => plain(boxOf(c).getAttribute('label') ?? boxOf(c).getAttribute('value') ?? '').split('\n').length;
  const add = (n: Element, k: string, d: number): void => n.setAttribute(k, String(num(n, k) + d));
  /** from보다 아래에 있는 도형과 선을 내린다. */
  const drop = (c: Element, from: number, d: number): void => {
    const g = geoOf(c);
    for (const n of g.getAttribute('relative') === '1' ? g.querySelectorAll('mxPoint:not([as="offset"])') : [g]) if (num(n, 'y') >= from) add(n, 'y', d);
  };
  const grow = (c: Element, d: number): void => {
    const g = geoOf(c), bottom = num(g, 'y') + num(g, 'height'), up = c.getAttribute('parent');
    for (const k of cells) if (k !== c && k.getAttribute('parent') === up) drop(k, bottom, d);
    add(g, 'height', d); const p = byId.get(up!); if (p) grow(p, d);
  };
  if (id === 'packet') { // 같은 줄의 칸은 함께 늘린다.
    const bits = cells.filter((c) => boxOf(c).getAttribute('mermaidId')?.startsWith('n:bits:'));
    for (const y of new Set(bits.map((c) => num(geoOf(c), 'y')).sort((a, b) => b - a))) {
      const row = bits.filter((c) => num(geoOf(c), 'y') === y), h = num(geoOf(row[0]!), 'height'), d = Math.max(...row.map(rows)) * LINE + 3 - h;
      if (d <= 0) continue;
      for (const c of cells) drop(c, y + h, d);
      for (const c of row) add(geoOf(c), 'height', d);
    }
    return;
  }
  for (const c of cells) {
    const n = rows(c), style = styleOf(c); if (n < 2 || c.getAttribute('vertex') !== '1') continue;
    if (/^text;.*overflow=hidden/.test(style)) { grow(c, (n - 1) * LINE); continue; }
    const lane = /^swimlane;/.test(style), inner = kids(c).filter((k) => lane || k.getAttribute('edge') === '1' || boxOf(k).hasAttribute('mermaidId')), tops = inner.filter((k) => k.getAttribute('vertex') === '1').map((k) => num(geoOf(k), 'y'));
    if (!tops.length || !(lane || /verticalAlign=top/.test(style))) continue;
    const start = Number(/startSize=([\d.]+)/.exec(style)?.[1] ?? 0), d = n * LINE + (lane ? 8 - start : 14 - Math.min(...tops));
    if (d <= 0) continue;
    for (const k of inner) drop(k, -Infinity, d);
    if (lane) for (const [e, k] of [[c, 'style'], [boxOf(c), 'mermaidBaseStyle']] as const) if (e.hasAttribute(k)) e.setAttribute(k, e.getAttribute(k)!.replace(/startSize=[\d.]+/, `startSize=${start + d}`));
    grow(c, d);
  }
}

/** 변환기가 잘못 놓거나 겹쳐 그리는 자리를 고친다(크기를 바꾸기 전). */
function repair(doc: XMLDocument, id: KindId): void {
  const cells = [...doc.querySelectorAll('mxCell[style]')], byId = new Map(cells.map((c) => [idOf(c), c]));
  const styleOf = (c: Element): string => c.getAttribute('style')!, kids = (c: Element): Element[] => cells.filter((k) => k.parentNode && k.getAttribute('parent') === idOf(c));
  const restyle = (c: Element, fn: (s: string) => string): void => { for (const [n, k] of [[c, 'style'], [boxOf(c), 'mermaidBaseStyle']] as const) if (n.hasAttribute(k)) n.setAttribute(k, fn(n.getAttribute(k)!)); };
  const move = (c: Element, dx: number, dy: number): void => {
    const g = geoOf(c), at = g.getAttribute('relative') === '1' ? [...g.querySelectorAll('mxPoint:not([as="offset"])')] : [g];
    for (const n of at) { n.setAttribute('x', String(num(n, 'x') + dx)); n.setAttribute('y', String(num(n, 'y') + dy)); }
  };
  if (id === 'class') for (const c of cells) { // <<interface>>가 칸 사이에 끼어 이름을 덮으므로 이름과 한 글로 합친다.
    const marks = /^swimlane;/.test(styleOf(c)) ? kids(c).filter((k) => /^«.*»$/.test(k.getAttribute('value') ?? '')) : [];
    if (!marks.length) continue;
    const box = boxOf(c), text = marks.map((m) => m.getAttribute('value')).join('<br>') + '<br>';
    for (const k of ['label', 'mermaidBaseValue']) if (box.hasAttribute(k)) box.setAttribute(k, text + box.getAttribute(k));
    restyle(c, (s) => s.replace(/spacingTop=[^;]*;/, '').replace('fontStyle=1', 'fontStyle=0'));
    for (const m of marks) m.remove();
  }
  if (id === 'state') for (const c of cells) { // 동시에 도는 칸이 서로 겹친다. 내용에 맞게 줄여 나란히 놓는다.
    const parts = kids(c).filter((k) => /__region_\d+$/.test(boxOf(k).getAttribute('mermaidId') ?? '')).map((part) => {
      const inner = kids(part), at = inner.filter((k) => k.getAttribute('vertex') === '1').map(geoOf), left = Math.min(...at.map((g) => num(g, 'x'))), right = Math.max(...at.map((g) => num(g, 'x') + num(g, 'width')));
      return { part, inner, left, width: right - left + 60 };
    });
    if (parts.length < 2 || new Set(parts.map((p) => num(geoOf(p.part), 'y'))).size > 1) continue;
    let x = (num(geoOf(c), 'width') - parts.reduce((n, p) => n + p.width, 0)) / 2;
    if (x < 0) continue;
    for (const p of parts) { const g = geoOf(p.part); g.setAttribute('x', String(x)); g.setAttribute('width', String(p.width)); x += p.width; for (const k of p.inner) move(k, 30 - p.left, 0); }
  }
  if (id === 'c4') for (const c of cells) if (c.getAttribute('edge') === '1') { // 선이 글자를 지나가므로 글자를 선 가운데에 두고 바탕을 깐다.
    restyle(c, (s) => s.replace('labelBackgroundColor=none', 'labelBackgroundColor=light-dark(#ffffff,#1f2020)'));
    geoOf(c).querySelector('mxPoint[as="offset"]')?.remove();
  }
  if (id !== 'arch') return;
  // 아래쪽에서 나가는 선이 그림 밑의 이름을 지나지 않게 이름 아래에서 시작한다.
  for (const c of cells) if (c.getAttribute('edge') === '1') for (const [end, side] of [['source', 'exit'], ['target', 'entry']] as const) {
    const to = byId.get(c.getAttribute(end) ?? '');
    if (to && /shape=image/.test(styleOf(to)) && new RegExp(`${side}Y=1;`).test(styleOf(c)) && !styleOf(c).includes(side + 'Dy=')) restyle(c, (s) => `${s}${side}Dy=28;${side}Perimeter=0;`);
  }
  // 묶음 안의 묶음을 감싸지 않으므로 안쪽부터 넓힌다.
  const groups = cells.filter((c) => boxOf(c).getAttribute('mermaidId')?.startsWith('n:group:')), depth = (c: Element): number => { const p = byId.get(c.getAttribute('parent')!); return p ? 1 + depth(p) : 0; };
  for (const c of groups.sort((a, b) => depth(b) - depth(a))) {
    for (const k of kids(c)) if (boxOf(k).getAttribute('mermaidId')?.startsWith(`n:${FILLER}`)) boxOf(k).remove();
    const inner = kids(c).filter((k) => boxOf(k).hasAttribute('mermaidId') && k.getAttribute('vertex') === '1'), nested = inner.filter((k) => groups.includes(k));
    if (!nested.length) continue;
    const g = geoOf(c), only = nested.length === inner.length, edge = (f: (n: Element) => number, m: (...v: number[]) => number, own: number): number => m(...nested.map((k) => f(geoOf(k))), ...(only ? [] : [own]));
    const x = edge((n) => num(n, 'x') - 20, Math.min, 0), y = edge((n) => num(n, 'y') - 40, Math.min, 0);
    const right = edge((n) => num(n, 'x') + num(n, 'width') + 20, Math.max, num(g, 'width')), bottom = edge((n) => num(n, 'y') + num(n, 'height') + 20, Math.max, num(g, 'height'));
    for (const k of kids(c)) if (boxOf(k).hasAttribute('mermaidId')) move(k, -x, -y);
    move(c, x, y); g.setAttribute('width', String(right - x)); g.setAttribute('height', String(bottom - y));
  }
}
/** 변환기는 장비가 바로 들어 있지 않은 묶음을 그리지 않는다. 자리만 잡아 줄 점을 넣고, 그린 뒤에 지운다. */
const FILLER = 'ddfill';
export function fillGroups(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()), used = new Set(lines.flatMap((l) => (/^(?:service|junction)\s/i.test(l) ? /\sin\s+([\w-]+)$/.exec(l)?.[1] ?? [] : [])));
  const outer = lines.flatMap((l) => (/^group\s/i.test(l) ? /\sin\s+([\w-]+)$/.exec(l)?.[1] ?? [] : []));
  return text + [...new Set(outer)].filter((g) => !used.has(g)).map((g, i) => `\njunction ${FILLER}${i} in ${g}`).join('');
}

/** 변환기는 요구사항 상자의 폭을 글자 수로 어림해 한글이 잘린다. 폭이 모자란 만큼 쓰이지 않는 글자를 붙이고, 그린 뒤에 지운다. */
const PAD = '\ue000';
export function padBoxes(text: string): string {
  const width = (t: string): number => mxUtils.getSizeForString(mxUtils.htmlEntities(t), 16, '').width + 24;
  const lines = text.split('\n'); let need = 0, at = -1;
  for (const [i, l] of lines.entries()) {
    const t = l.trim(), open = /^(\w+)\s+(.*?)\s*(?::::\S+)?\s*\{$/.exec(t), field = /^(id|text|risk|verifymethod|type|docref)\s*:\s*(.*)$/i.exec(t);
    // 머리글은 "<<Performance Requirement>>"처럼 띄어 써서 나온다.
    if (open) { need = Math.max(width(`<<${open[1]!.replace(/([a-z])([A-Z])/g, '$1 $2')}>>`), width(open[2]!) * 1.1); at = -1; }
    else if (field) { need = Math.max(need, width(`${/^v/i.test(field[1]!) ? 'Verification' : /^d/i.test(field[1]!) ? 'Doc Ref' : field[1]}: ${field[2]}`)); if (/^(id|text|type|docref)$/i.test(field[1]!)) at = i; }
    else if (t === '}' && at >= 0) lines[at] = lines[at]!.replace(/("?)\s*$/, (_m, q) => PAD.repeat(Math.max(0, Math.ceil(need / (16 * 0.43)) - lines[at]!.trim().length)) + q);
  }
  return lines.join('\n');
}

/** 도형마다 다시 그려도 같은 이름표: 변환기의 번호, 번호가 없으면 부모 안에서 몇 번째인지 */
export function labels(xml: string): Map<string, string> {
  const doc = mxUtils.parseXml(xml) as XMLDocument, keys = new Map<string, string>([['0', ''], ['1', 'root']]), count = new Map<string, number>(), out = new Map<string, string>();
  for (const c of doc.querySelectorAll('mxCell[style]')) {
    const box = boxOf(c), own = box.getAttribute('mermaidId'), up = keys.get(c.getAttribute('parent')!) ?? '';
    const n = count.get(up) ?? 0; if (!own) count.set(up, n + 1);
    const key = own ?? `${up}/${n}`; keys.set(idOf(c), key); out.set(key, box.getAttribute('label') ?? box.getAttribute('value') ?? '');
  }
  return out;
}
/** labels와 같은 이름표를 도면의 도형에서 구한다. */
export function keyOf(graph: any, cell: any, group: any): string {
  if (cell === group) return 'root';
  const id = graph.getAttributeForCell(cell, 'mermaidId'); if (id) return id;
  return `${keyOf(graph, cell.parent, group)}/${cell.parent.children.filter((c: any) => !graph.getAttributeForCell(c, 'mermaidId')).indexOf(cell)}`;
}
