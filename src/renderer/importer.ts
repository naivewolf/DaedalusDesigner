// .vsdx/.vsd 열기. 해석은 draw.io에 들어 있는 Visio 읽기 코드가 하고,
// 여기서는 (1) 이 프로그램이 저장한 도형을 원래 모습으로 되살리고 (2) 일반 Visio 파일에서 빠지는 것을 보탠다.
import { guidesStyle, type Guide } from './guides.ts';
import { PX } from './recorder.ts';
import type { Sig } from '../vsdx/writer.ts';

interface Entry { cell: any; el: Element; order: number }
interface PageState { guides: Guide[]; entries: Entry[]; edges: Entry[]; byKey: Map<string, any>; pageHeight: number }

const kids = (e: Element, tag: string): Element[] => [...e.children].filter((c) => c.localName === tag);
const cellEl = (e: Element, n: string): Element | undefined => kids(e, 'Cell').find((c) => c.getAttribute('N') === n);
const val = (e: Element, n: string): string | null => cellEl(e, n)?.getAttribute('V') ?? null;
const nval = (e: Element, n: string): number | null => { const v = val(e, n); if (v === null) return null; const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
const section = (e: Element, n: string): Element | undefined => kids(e, 'Section').find((s) => s.getAttribute('N') === n);
/** 0.1.0(이름이 바뀌기 전)이 붙인 표시 doan…을 지금 이름 dd…로 읽는다. */
export const renameOldShapes = (s: string): string => s.replace(/\bshape=doan\./g, 'shape=daedalus.');
function userCells(e: Element): Record<string, string> {
  const out: Record<string, string> = {};
  const s = section(e, 'User');
  if (s) for (const r of kids(s, 'Row')) { const n = r.getAttribute('N'); const v = val(r, 'Value'); if (n && v !== null) out[n.replace(/^doan(?=[A-Z_])/, 'dd')] = v; }
  if (out.ddStyle) out.ddStyle = renameOldShapes(out.ddStyle);
  return out;
}
function plainText(e: Element): string {
  const t = kids(e, 'Text')[0];
  return t ? (t.textContent ?? '').replace(/\u2028/g, '\n').replace(/\n$/, '') : '';
}
const color = (v: string | null): string | null => (v && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);

/** 저장할 때 적어 둔 값과 같은 방식으로 지금 값을 읽는다(writer.ts의 signature와 짝). */
function readSig(e: Element, saved: Sig): Sig {
  const s: Sig = { t: plainText(e) };
  const ch = section(e, 'Character'), pa = section(e, 'Paragraph');
  const r = ch && kids(ch, 'Row')[0], p = pa && kids(pa, 'Row')[0];
  if (r) { const c = color(val(r, 'Color')), z = nval(r, 'Size'), b = val(r, 'Style'); if (c) s.c = c; if (z !== null) s.s = Math.round(z * 1e4) / 1e4; if (b !== null) s.b = b; }
  if (p) { const h = val(p, 'HorzAlign'); if (h !== null) s.h = h; }
  let src: Element | undefined = e;
  if (saved.k !== undefined) { const sub = kids(e, 'Shapes')[0]; src = sub && kids(sub, 'Shape')[saved.k]; }
  if (src) {
    if (saved.f !== undefined) { const c = color(val(src, 'FillForegnd')); s.f = val(src, 'FillPattern') === '0' ? 'none' : c ?? saved.f; }
    const lp = val(src, 'LinePattern'), lc = color(val(src, 'LineColor')), lw = nval(src, 'LineWeight');
    if (saved.l !== undefined) s.l = lp === '0' ? 'none' : lc ?? saved.l;
    if (saved.w !== undefined && lw !== null) s.w = Math.round(lw * 1e5) / 1e5;
    if (saved.p !== undefined && lp !== null) s.p = lp;
  }
  if (saved.a !== undefined) s.a = `${val(e, 'BeginArrow') ?? '0'},${val(e, 'EndArrow') ?? '0'}`;
  return s;
}

const DASH: Record<string, string> = { '1': 'dashed=0', '2': 'dashed=1', '3': 'dashed=1;dashPattern=1 3', '4': 'dashed=1;dashPattern=6 3 1 3', '5': 'dashed=1;dashPattern=6 3 1 3 1 3', '7': 'dashed=1;dashPattern=12 4' };
const ARROW: Record<string, [string, number]> = { '0': ['none', 0], '1': ['open', 1], '2': ['blockThin', 1], '3': ['open', 1], '4': ['block', 1], '5': ['classic', 1], '10': ['oval', 1], '11': ['diamond', 1], '12': ['open', 1], '13': ['block', 1], '14': ['block', 0], '15': ['blockThin', 0], '17': ['classic', 0], '20': ['oval', 0], '22': ['diamond', 0], '23': ['dash', 0], '24': ['ERone', 0], '25': ['ERmandOne', 0], '27': ['ERmany', 0], '28': ['ERoneToMany', 0], '29': ['ERzeroToMany', 0], '30': ['ERzeroToOne', 0] };

function setKey(style: string, key: string, v: string | null): string { return mxUtils.setStyle(style, key, v); }
const near = (a: number | undefined, b: number | undefined, e: number): boolean => a !== undefined && b !== undefined && Math.abs(a - b) <= e;

/** Visio에서 바꾼 것만 원래 스타일 위에 얹는다. */
function mergeStyle(style: string, was: Sig, now: Sig): string {
  let s = style;
  if (now.f !== undefined && now.f !== was.f) { s = setKey(s, 'fillColor', now.f); s = setKey(s, 'gradientColor', null); }
  if (now.l !== undefined && now.l !== was.l) s = setKey(s, 'strokeColor', now.l);
  if (now.w !== undefined && !near(now.w, was.w, 2e-4)) s = setKey(s, 'strokeWidth', String(Math.round(now.w * PX * 100) / 100));
  if (now.p !== undefined && now.p !== was.p && now.p !== '0') for (const kv of (DASH[now.p] ?? 'dashed=1').split(';')) { const [k, v] = kv.split('=') as [string, string]; s = setKey(s, k, v); }
  if (now.c !== undefined && was.c !== undefined && now.c !== was.c) s = setKey(s, 'fontColor', now.c);
  if (now.s !== undefined && was.s !== undefined && !near(now.s, was.s, 1e-3)) s = setKey(s, 'fontSize', String(Math.round(now.s * PX * 10) / 10));
  if (now.b !== undefined && was.b !== undefined && now.b !== was.b) s = setKey(s, 'fontStyle', String(Number(now.b) & 7));
  if (now.h !== undefined && was.h !== undefined && now.h !== was.h) s = setKey(s, 'align', now.h === '0' ? 'left' : now.h === '2' ? 'right' : 'center');
  if (now.a !== undefined && was.a !== undefined && now.a !== was.a) {
    const [b0, e0] = was.a.split(','), [b1, e1] = now.a.split(',');
    const put = (which: 'start' | 'end', v: string): void => { const a = ARROW[v] ?? ['classic', 1]; s = setKey(s, which + 'Arrow', a[0]); s = setKey(s, which + 'Fill', String(a[1])); };
    if (b0 !== b1) put('start', b1 ?? '0');
    if (e0 !== e1) put('end', e1 ?? '0');
  }
  return s;
}

const escHtml = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

/** 도형 데이터·링크·설명을 draw.io의 속성으로 옮긴다. */
function applyMeta(cell: any, el: Element, user: Record<string, string>, label: string): void {
  const own = user.ddStyle || user.ddLayers; // 다이달로스가 쓴 도형이나 쪽이면 빈 값도 살린다.
  const attrs: [string, string][] = [];
  const pr = section(el, 'Property');
  if (pr) for (const r of kids(pr, 'Row')) {
    const name = val(r, 'Label') || r.getAttribute('N') || '', v = val(r, 'Value') ?? '';
    if (val(r, 'Invisible') === '1' && !own) continue;
    if (name && (v !== '' || own)) attrs.push([name, v]);
  }
  const hl = section(el, 'Hyperlink');
  const row = hl && kids(hl, 'Row')[0];
  if (row) {
    const a = val(row, 'Address') ?? '', sub = val(row, 'SubAddress') ?? '';
    if (/^(https?|mailto|ftp|file):/i.test(a) || (a && !/^[a-z]+:/i.test(a))) attrs.push(['link', a + (sub ? '#' + sub : '')]);
    else if (!a && sub) attrs.push(['link', 'data:page/name,' + sub.split('/')[0]]);
  }
  const tip = val(el, 'Comment');
  if (tip) attrs.push(['tooltip', tip]);
  for (const [k, v] of Object.entries(user)) if (k.startsWith('dd_')) attrs.push([k.slice(3), v]);
  if (!attrs.length) { cell.value = label; return; }
  const doc = mxUtils.createXmlDocument();
  const obj = doc.createElement('UserObject');
  obj.setAttribute('label', label);
  for (const [k, v] of attrs) {
    let name = k.trim().replace(/[^\p{L}\p{N}_.\-]+/gu, '_');
    if (!/^[\p{L}_]/u.test(name)) name = '_' + name;
    if (name === 'label' || name === 'id') name = '_' + name;
    const base = name;
    for (let i = 2; obj.hasAttribute(name); i++) name = `${base}-${i}`;
    try { obj.setAttribute(name, v); } catch { /* XML 이름으로 쓸 수 없는 속성 */ }
  }
  cell.value = obj;
}

function findImage(cell: any): string | null {
  const m = /(?:^|;)image=(data:[^;]+)/.exec(String(cell.style ?? ''));
  if (m) return m[1]!;
  for (const c of cell.children ?? []) { const r = findImage(c); if (r) return r; }
  return null;
}
const labelOf = (graph: any, cell: any): string => { const v = graph.convertValueToString(cell); return v === null || v === undefined ? '' : String(v); };

function newLabel(graph: any, cell: any, el: Element, user: Record<string, string>, was: Sig, imported: string): string {
  const now = plainText(el);
  if (now === was.t) return user.ddLabel ?? (/(^|;)html=1/.test(user.ddStyle ?? '') ? escHtml(was.t) : was.t);
  // 글자를 고친 경우: 서식이 섞인 글자는 읽어 온 서식을, 단순한 글자는 고친 글자만 쓴다.
  if (user.ddLabel && /<(b|i|u|font|span|strike|s|sub|sup|table|ul|ol)\b/i.test(user.ddLabel)) return imported || labelOf(graph, cell);
  return escHtml(now);
}

function restoreShape(graph: any, st: PageState, e: Entry): void {
  const { cell, el } = e, user = userCells(el);
  if (user.ddStyle === undefined) return;
  const model = graph.getModel();
  const was = JSON.parse(user.ddSig ?? '{"t":""}') as Sig, now = readSig(el, was);
  let style = user.ddStyle;
  if (style.includes('image=@')) { const img = findImage(cell); style = img ? style.replace('image=@', 'image=' + img) : style.replace('image=@;', ''); }
  style = mergeStyle(style, was, now);
  const ang = nval(el, 'Angle') ?? 0;
  const deg = Math.round(((-ang * 180 / Math.PI) % 360) * 100) / 100;
  style = setKey(style, 'rotation', deg ? String(deg) : null);
  const imported = subLabel(graph, cell);
  const label = newLabel(graph, cell, el, user, was, imported);
  // 그림 조각으로 풀린 자식은 지우고, 원래 도면에 있던 자식만 남긴다.
  for (const c of [...(cell.children ?? [])]) {
    const info = st.entries.find((x) => x.cell === c) ?? st.edges.find((x) => x.cell === c);
    if (!info || kidsOfParts(el, info.el)) model.remove(c);
  }
  cell.style = style;
  cell.setConnectable(true);
  applyMeta(cell, el, user, label);
  const w = nval(el, 'Width') ?? 0, h = nval(el, 'Height') ?? 0;
  const ph = parentHeight(st, el);
  const px = nval(el, 'PinX') ?? 0, py = nval(el, 'PinY') ?? 0, lx = nval(el, 'LocPinX') ?? w / 2, ly = nval(el, 'LocPinY') ?? h / 2;
  const r = (v: number): number => Math.round(v * PX * 100) / 100;
  cell.geometry = new mxGeometry(r(px - lx), r(ph - (py - ly) - h), r(w), r(h));
  const move = user.ddOffset?.split(',').map(Number);
  if (move?.length === 2 && move.every(Number.isFinite)) cell.geometry.offset = new mxPoint(move[0], move[1]);
  if (user.ddId) st.byKey.set(user.ddId, cell);
}
function subLabel(graph: any, cell: any): string {
  const own = labelOf(graph, cell);
  if (own) return own;
  for (const c of cell.children ?? []) { const l = labelOf(graph, c); if (l) return l; }
  return '';
}
/** 도형을 이루는 조각(ObjType 4, 표시 없음)인지 */
const kidsOfParts = (_parent: Element, el: Element): boolean => { const u = userCells(el); return u.ddPart === '1' || (u.ddStyle === undefined && val(el, 'ObjType') === '4'); };
function parentHeight(st: PageState, el: Element): number {
  const g = el.parentElement?.parentElement;
  if (g && g.localName === 'Shape') return nval(g, 'Height') ?? 0;
  return st.pageHeight;
}

function restoreEdge(graph: any, st: PageState, e: Entry): void {
  const { cell, el } = e, user = userCells(el);
  const model = graph.getModel();
  // 붙은 도형이 없는 끝에 만들어진 크기 0 도형은 끝점 좌표로 바꾼다.
  for (const src of [true, false]) {
    const t = cell.getTerminal(src);
    if (t && t.geometry && t.geometry.width === 0 && t.geometry.height === 0 && !t.value && !st.entries.some((x) => x.cell === t)) {
      const p = new mxPoint(t.geometry.x, t.geometry.y);
      model.setTerminal(cell, null, src);
      const g = cell.geometry.clone(); g.setTerminalPoint(p, src); cell.geometry = g;
      if (!t.edges || !t.edges.length) model.remove(t);
      for (const k of src ? ['exitX', 'exitY', 'exitDx', 'exitDy', 'exitPerimeter'] : ['entryX', 'entryY', 'entryDx', 'entryDy', 'entryPerimeter']) cell.style = setKey(cell.style, k, null);
    }
  }
  if (user.ddStyle === undefined) return;
  const was = JSON.parse(user.ddSig ?? '{"t":""}') as Sig, now = readSig(el, was);
  const info = JSON.parse(user.ddEdge ?? '{}') as { b?: number[]; e?: number[]; n?: number; p?: number[][]; s?: string; t?: string };
  const importedStyle = String(cell.style);
  let style = mergeStyle(user.ddStyle, was, now);
  const idOf = (t: any): string => { for (const [k, v] of st.byKey) if (v === t) return k; return ''; };
  const same = (p: number[] | undefined, x: string, y: string): boolean => !!p && near(nval(el, x) ?? NaN, p[0], 2e-3) && near(st.pageHeight - (nval(el, y) ?? NaN), p[1], 2e-3);
  const untouched = same(info.b, 'BeginX', 'BeginY') && same(info.e, 'EndX', 'EndY') && rowCount(el) === (info.n ?? -1);
  const glue: [boolean, string, string][] = [[true, info.s ?? '', 'exit'], [false, info.t ?? '', 'entry']];
  for (const [src, id, k] of glue) {
    const t = cell.getTerminal(src);
    if ((t ? idOf(t) : '') === id) continue; // 같은 도형에 붙어 있으면 원래 붙은 자리를 지킨다.
    for (const a of ['X', 'Y', 'Dx', 'Dy', 'Perimeter']) {
      const m = new RegExp(`(?:^|;)${k}${a}=([^;]*)`).exec(importedStyle);
      style = setKey(style, k + a, m ? m[1]! : null);
    }
  }
  const g = new mxGeometry(); g.relative = true;
  g.sourcePoint = cell.geometry.sourcePoint; g.targetPoint = cell.geometry.targetPoint;
  if (untouched || !(info.p ?? []).length) g.points = (info.p ?? []).length ? info.p!.map(([x, y]) => new mxPoint(x, y)) : null;
  else g.points = cell.geometry.points;
  const imported = subLabel(graph, cell);
  for (const c of [...(cell.children ?? [])]) model.remove(c);
  cell.style = style; cell.geometry = g;
  let label = newLabel(graph, cell, el, user, was, imported);
  if (user.ddEdgeLabel) { addEdgeLabel(graph, cell, user.ddEdgeLabel, plainText(el)); label = ''; }
  applyMeta(cell, el, user, label);
  if (user.ddId) st.byKey.set(user.ddId, cell);
}
function rowCount(el: Element): number {
  const g = section(el, 'Geometry');
  return g ? kids(g, 'Row').filter((r) => r.getAttribute('Del') !== '1').length : 0;
}
function addEdgeLabel(graph: any, edge: any, json: string, text: string): void {
  const i = JSON.parse(json) as { v: string; s: string; x: number; y: number; ox: number; oy: number; t: string };
  const c = new mxCell(text === i.t ? i.v : escHtml(text), new mxGeometry(i.x, i.y, 0, 0), i.s);
  c.vertex = true; c.setConnectable(false); c.geometry.relative = true; c.geometry.offset = new mxPoint(i.ox, i.oy);
  graph.getModel().add(edge, c, edge.getChildCount());
}

function layerRows(sheet: Element | null): { name: string; visible: boolean; lock: boolean }[] {
  const s = sheet && section(sheet, 'Layer');
  return s ? kids(s, 'Row').map((r) => ({ name: val(r, 'Name') || val(r, 'NameUniv') || '레이어', visible: val(r, 'Visible') !== '0', lock: val(r, 'Lock') === '1' })) : [];
}

/** 쪽 하나를 다 읽은 뒤의 마무리: 순서, 레이어, 용지 확장분 되돌리기 */
function finishPage(graph: any, st: PageState, pageUser: Record<string, string>, layers: ReturnType<typeof layerRows>): { background: string | null } {
  const model = graph.getModel(), root = model.getRoot(), base = graph.getDefaultParent();
  let background: string | null = null;
  for (const e of st.entries) {
    const u = userCells(e.el);
    if (u.ddPageBackground) { background = color(val(e.el, 'FillForegnd')) ?? u.ddPageBackground; model.remove(e.cell); }
    else if (u.ddEdgeLabel) {
      const info = JSON.parse(u.ddEdgeLabel) as { e: string };
      const edge = st.byKey.get(info.e);
      if (edge) { model.remove(e.cell); addEdgeLabel(graph, edge, u.ddEdgeLabel, plainText(e.el)); }
    }
  }
  // Visio 파일에 적힌 순서(뒤에서 앞으로)대로 다시 줄을 세운다.
  const order = new Map<any, number>();
  for (const e of [...st.entries, ...st.edges]) order.set(e.cell, e.order);
  const sort = (p: any): void => {
    if (p.children && p.children.length > 1) {
      let last = -1;
      const keyed = (p.children as any[]).map((c, i) => { last = order.get(c) ?? last + 1e-4; return { c, k: last, i }; });
      keyed.sort((a, b) => a.k - b.k || a.i - b.i);
      p.children = keyed.map((k) => k.c);
    }
  };
  sort(base);
  for (const e of st.entries) if (e.cell.parent && e.cell.children) sort(e.cell);
  if (pageUser.ddPage) {
    const { dx, dy } = JSON.parse(pageUser.ddPage) as { dx: number; dy: number };
    for (const g of st.guides) g.at -= g.dir === 'v' ? dx : dy;
    if (dx || dy) for (const c of base.children ?? []) {
      const g = c.geometry; if (!g) continue;
      if (model.isVertex(c)) { g.x -= dx; g.y -= dy; }
      if (model.isEdge(c)) for (const p of [...(g.points ?? []), g.sourcePoint, g.targetPoint]) if (p) { p.x -= dx; p.y -= dy; }
    }
  }
  if (st.guides.length) root.style = guidesStyle(root.style, st.guides);
  const member = (c: any): number[] => {
    const e = st.entries.find((x) => x.cell === c) ?? st.edges.find((x) => x.cell === c);
    return e ? (val(e.el, 'LayerMember') ?? '').split(';').filter((x) => x !== '').map(Number) : [];
  };
  const layerIds = JSON.parse(pageUser.ddLayerIds ?? '[]') as string[];
  const make = (l: { name: string; visible: boolean; lock: boolean }): any => { const c = new mxCell(l.name); const id = layerIds[layers.indexOf(l)]; if (id && !model.cells[id]) c.id = id; if (l.lock) c.style = 'locked=1;'; c.visible = l.visible; return model.add(root, c, root.getChildCount()); };
  const n = Number(pageUser.ddLayers ?? '0');
  if (pageUser.ddLayers !== undefined) {
    if (n > 0) {
      const made = layers.slice(0, n).map((l, i) => { if (i > 0) return make(l); base.value = l.name; base.visible = l.visible; if (l.lock) base.style = 'locked=1;'; return base; });
      for (const c of [...(base.children ?? [])]) { const i = member(c).find((k) => k < n); if (i) model.add(made[i], c, made[i].getChildCount()); }
    }
  } else {
    // 일반 Visio 파일: 숨긴 레이어에만 들어 있는 도형은 숨긴 레이어로 옮긴다.
    const made = new Map<number, any>();
    for (const c of [...(base.children ?? [])]) {
      const m = member(c);
      if (!m.length || m.some((i) => layers[i]?.visible !== false)) continue;
      let l = made.get(m[0]!); if (!l) { l = make({ ...layers[m[0]!]!, lock: false }); made.set(m[0]!, l); }
      model.add(l, c, l.getChildCount());
    }
  }
  // 저장할 때 쪽 바닥으로 뺀 시퀀스 다이어그램의 선을 묶음 안으로 되돌린다. 밖에 있으면 묶음을 옮기거나 글을 고칠 때 남는다.
  for (const { cell } of [...st.edges].sort((a, b) => a.order - b.order)) {
    if (!cell.parent || !graph.getAttributeForCell(cell, 'mermaidId')) continue;
    let g = cell.source ?? cell.target;
    while (g && !graph.getAttributeForCell(g, 'mermaidData')) g = g.parent;
    if (!g || cell.parent === g) continue;
    const from = model.getOrigin(cell.parent), to = model.getOrigin(g);
    cell.geometry.translate(from.x - to.x, from.y - to.y);
    model.add(g, cell, g.getChildCount());
  }
  // 원래 도면의 번호를 되살린다(번호를 가리키는 값이 어긋나지 않게).
  for (const [id, c] of st.byKey) {
    if (!c.parent || c.id === id || model.cells[id]) continue;
    delete model.cells[c.id]; c.id = id; model.cells[id] = c;
  }
  return { background };
}

/** Visio의 안내선 도형. 기울인 안내선은 없는 기능이라 가까운 쪽(가로나 세로)으로 읽는다. */
const isGuide = (e: Element): boolean => e.getAttribute('Type') === 'Guide';
function guideOf(e: Element, pageHeight: number): Guide {
  const v = Math.abs(Math.sin(nval(e, 'Angle') ?? 0)) > 0.7;
  return { dir: v ? 'v' : 'h', at: (v ? nval(e, 'PinX') ?? 0 : pageHeight - (nval(e, 'PinY') ?? 0)) * PX };
}

let installed = false;
function install(codecClass: any): void {
  if (installed) return;
  installed = true;
  const P = codecClass.prototype;
  const utils = (window as any).com.mxgraph.io.vsdx.mxVsdxUtils;
  utils.conversionFactor = PX; // 1인치 = 100px로 맞춰 저장할 때와 크기가 같게 한다.
  let cur: PageState | null = null;
  const orders = new WeakMap<Element, number>();

  for (const name of ['addGroup', 'addVertex'] as const) {
    const orig = P[name];
    P[name] = function (graph: any, shape: any, ...rest: any[]): any {
      const cell = orig.call(this, graph, shape, ...rest);
      if (cell && cur) cur.entries.push({ cell, el: shape.getShape(), order: orders.get(shape.getShape()) ?? 0 });
      return cell;
    };
  }
  for (const name of ['addConnectedEdge', 'addUnconnectedEdge'] as const) {
    const orig = P[name];
    P[name] = function (graph: any, a: any, b: any, c: any): any {
      let edge: any = null;
      const ins = graph.insertEdge, add = graph.addEdge;
      graph.insertEdge = function (...x: any[]): any { const r = ins.apply(this, x); edge ??= r; return r; };
      graph.addEdge = function (...x: any[]): any { const r = add.apply(this, x); edge ??= r; return r; };
      let el: Element | null = null;
      if (name === 'addConnectedEdge') {
        const key = new (window as any).com.mxgraph.io.vsdx.ShapePageId(b, a.getFromSheet());
        el = (this.edgeShapeMap.entries as any[] | undefined)?.find((x) => x.key.equals(key))?.value.getShape() ?? null;
      } else el = b.getShape();
      try { return orig.call(this, graph, a, b, c); } finally {
        graph.insertEdge = ins; graph.addEdge = add;
        if (edge && el && cur) cur.edges.push({ cell: edge, el, order: orders.get(el) ?? 1e9 });
      }
    };
  }
  // 레이어가 없는 도형에 '배경' 꼬리표를 붙이지 않는다.
  const names = P.layerIndexToNames;
  P.layerIndexToNames = function (ix: any): any { return ix && ix.length && this.layerNames.length ? names.call(this, ix) : null; };

  const importPage = P.importPage;
  P.importPage = function (page: any, graph: any, parent: any, noSan: any): any {
    if (cur) return importPage.call(this, page, graph, parent, noSan); // 배경 쪽(안쪽 호출)
    const st: PageState = { guides: [], entries: [], edges: [], byKey: new Map(), pageHeight: page.getPageDimensions().y / PX };
    this.layerNames = [];
    cur = st;
    try {
      let k = 0;
      const mark = (e: Element): void => { if (isGuide(e)) st.guides.push(guideOf(e, st.pageHeight)); orders.set(e, k++); const s = kids(e, 'Shapes')[0]; if (s) kids(s, 'Shape').forEach(mark); };
      for (const s of (page.getShapes().entries ?? Object.values(page.getShapes())) as any[]) { const el = (s.value ?? s).getShape?.(); if (el) mark(el); }
      const r = importPage.call(this, page, graph, parent, noSan);
      const pageUser = sheetUser(page);
      for (const e of st.entries) {
        const u = userCells(e.el);
        if (isGuide(e.el)) { graph.getModel().remove(e.cell); continue; }
        if (u.ddStyle !== undefined) { restoreShape(graph, st, e); continue; }
        sharpen(st, e);
        const tip = val(e.el, 'Comment');
        if (tip && e.cell.parent === parent) graph.setAttributeForCell(e.cell, 'tooltip', tip);
        if (graph.getModel().contains(e.cell) && e.cell.parent !== parent) applyNested(graph, e); // 묶음 안 도형의 데이터
      }
      for (const e of st.edges) restoreEdge(graph, st, e);
      const sheet = pageSheet(page);
      if (sheet && section(sheet, 'Property')) applyMeta(graph.getModel().getRoot(), sheet, pageUser, '');
      const f = finishPage(graph, st, pageUser, layerRows(sheet));
      page.ddInfo = { user: pageUser, background: f.background };
      return r;
    } finally { cur = null; }
  };
  P.processPage = function (graph: any, page: any): string {
    const node: Element = new mxCodec().encode(graph.getModel());
    const info = page.ddInfo ?? { user: {}, background: null };
    const d = page.getPageDimensions();
    const k = page.getPageScale() / page.getDrawingScale();
    let w = d.x * k, h = d.y * k;
    if (info.user.ddPage) { const p = JSON.parse(info.user.ddPage) as { w: number; h: number }; w = p.w; h = p.h; }
    const at: Record<string, string> = { grid: '1', gridSize: '10', guides: '1', tooltips: '1', connect: '1', arrows: '1', fold: '1', page: '1', pageScale: '1', pageWidth: String(Math.round(w)), pageHeight: String(Math.round(h)), math: '0', shadow: '0' };
    if (info.background) at.background = info.background;
    for (const [a, v] of Object.entries(at)) node.setAttribute(a, v);
    const id = info.user.ddPageId || String(page.getPageNameU()).replace(/\s/g, '_');
    return `<diagram name="${mxUtils.htmlEntities(page.getPageName())}" id="${mxUtils.htmlEntities(id)}">${Graph.compress(mxUtils.getXml(node))}`;
  };
}
/** 읽기 코드가 1px 단위로 버린 위치와 크기를 원래 값으로 고친다(1px 안쪽 차이일 때만). */
function sharpen(st: PageState, e: Entry): void {
  const g = e.cell.geometry, el = e.el;
  if (!g || g.relative || Math.abs(nval(el, 'Angle') ?? 0) > 1e-6) return;
  const w = nval(el, 'Width'), h = nval(el, 'Height'), px = nval(el, 'PinX'), py = nval(el, 'PinY');
  if (w === null || h === null || px === null || py === null || w <= 0 || h <= 0) return;
  const x = (px - (nval(el, 'LocPinX') ?? w / 2)) * PX, y = (parentHeight(st, el) - (py - (nval(el, 'LocPinY') ?? h / 2)) - h) * PX;
  const ok = (a: number, b: number): boolean => Math.abs(a - b) < 1.02;
  if (!ok(x, g.x) || !ok(y, g.y) || !ok(w * PX, g.width) || !ok(h * PX, g.height)) return;
  const r = (v: number): number => Math.round(v * 100) / 100;
  g.x = r(x); g.y = r(y); g.width = r(w * PX); g.height = r(h * PX);
}
function applyNested(graph: any, e: Entry): void {
  if (!section(e.el, 'Property') && !section(e.el, 'Hyperlink')) return;
  if (e.cell.value !== null && typeof e.cell.value === 'object') return;
  applyMeta(e.cell, e.el, {}, labelOf(graph, e.cell));
}
/** 쪽 정보(PageSheet) 요소를 찾는다. */
function pageSheet(page: any): Element | null {
  const c = page.cellElements && Object.values(page.cellElements)[0] as Element | undefined;
  return c?.parentElement ?? null;
}
function sheetUser(page: any): Record<string, string> { const s = pageSheet(page); return s ? userCells(s) : {}; }

/** Visio 파일을 draw.io 도면 XML로 바꾼다. */
export function importVisio(ui: any, bytes: Uint8Array, name: string): Promise<string> {
  const codec = (window as any).com?.mxgraph?.io?.mxVsdxCodec;
  if (!codec || !ui.doImportVisio) return Promise.reject(new Error('Visio 읽기 기능을 불러오지 못했습니다.'));
  install(codec);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('파일을 읽는 데 너무 오래 걸려 멈췄습니다.')), 120000);
    const run = (blob: Blob, n: string): void => ui.doImportVisio(blob, (xml: string) => {
      clearTimeout(timer);
      if (!xml) reject(new Error('도면을 해석하지 못했습니다.')); else resolve(fixPageLinks(xml));
    }, (e: any) => { clearTimeout(timer); reject(new Error(e?.message ?? '파일이 손상되었거나 Visio 파일이 아닙니다.')); }, n);
    const blob = new Blob([bytes as BlobPart]);
    if (/\.vsd$/i.test(name) && !(bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      ui.convertBinaryVisio(blob, name, run, () => { clearTimeout(timer); reject(new Error('이 .vsd 파일은 읽을 수 없습니다. Visio에서 .vsdx로 바꿔 저장한 뒤 열어 주세요.')); });
    } else run(blob, name.replace(/\.(vsdm|vstx|vstm|vsd)$/i, '.vsdx'));
  });
}

/** 쪽 이름으로 적힌 링크를 쪽 번호 링크로 바꾼다. */
function fixPageLinks(xml: string): string {
  const doc: Document = mxUtils.parseXml(xml);
  const ids = new Map([...doc.getElementsByTagName('diagram')].map((d) => [d.getAttribute('name') ?? '', d.getAttribute('id') ?? '']));
  for (const d of [...doc.getElementsByTagName('diagram')]) {
    const text = d.textContent ?? '';
    if (d.firstElementChild || !text) continue;
    let m = Graph.decompress(text) as string;
    m = m.replace(/data:page\/name,([^"]*)/g, (_x, n: string) => { const t = document.createElement('textarea'); t.innerHTML = n; return 'data:page/id,' + (ids.get(t.value) ?? n); });
    d.textContent = '';
    d.appendChild(doc.importNode(mxUtils.parseXml(m).documentElement, true)); // 압축하지 않은 상태로 둔다.
  }
  return mxUtils.getXml(doc.documentElement);
}
