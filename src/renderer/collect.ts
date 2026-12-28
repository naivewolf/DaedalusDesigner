// 편집기의 도면(mxfile XML)을 .vsdx로 쓰기 위한 중간 모델로 바꾼다.
import { readGuides } from './guides.ts';
import type { Common, End, Line, Picture, Prop, Route, Shadow, TextBlock, VConnector, VDoc, VNode, VPage, VShape } from '../vsdx/model.ts';
import { dashOf, PX, record, resolveColor, toParts, type RecImage, type RecPath, type RecText } from './recorder.ts';
import { readLabel, type LabelStyle } from './label.ts';

const ARROWS: Record<string, [number, number]> = { // [채움, 빈 것]
  classic: [5, 17], classicThin: [5, 17], block: [13, 14], blockThin: [2, 15], open: [12, 12], openThin: [12, 12], openAsync: [9, 9], oval: [10, 20], circle: [10, 20],
  diamond: [11, 22], diamondThin: [11, 22], dash: [23, 23], cross: [23, 23], ERone: [24, 24], ERmandOne: [25, 25], ERmany: [27, 27], ERoneToMany: [28, 28], ERzeroToMany: [29, 29], ERzeroToOne: [30, 30],
};
const arrowSize = (px: number): number => (px < 5 ? 0 : px <= 8 ? 1 : px <= 12 ? 2 : px <= 18 ? 3 : 4);

const num = (v: unknown, d: number): number => { const n = parseFloat(String(v)); return Number.isFinite(n) ? n : d; };

export interface CollectWarning { page: string; message: string }

function styleOf(state: any): LabelStyle & { valign: 'top' | 'middle' | 'bottom' } {
  const s = state.style;
  const fs = num(s.fontStyle, 0);
  const color = resolveColor(s.fontColor ?? '#000000', '#000000');
  return {
    font: String(s.fontFamily ?? 'Malgun Gothic'), size: num(s.fontSize, 12), color: color?.color ?? '#000000', alpha: (color?.alpha ?? 0) * num(s.textOpacity, 100) / 100,
    bold: !!(fs & 1), italic: !!(fs & 2), underline: !!(fs & 4), strike: !!(fs & 8),
    align: s.align === 'left' || s.align === 'right' ? s.align : 'center', wrapWidth: null, gap: num(s.letterSpacing, 0), lineHeight: num(s.lineHeight, 0) > 0 ? num(s.lineHeight, 0) / 100 : 1.2,
    valign: s.verticalAlign === 'top' || s.verticalAlign === 'bottom' ? s.verticalAlign : 'middle',
  };
}

/** 그림 파일을 Visio가 읽는 형식(PNG/JPEG/GIF/BMP)으로 준비한다. */
class Pictures {
  private cache = new Map<string, Promise<{ bytes: Uint8Array; ext: Picture['ext']; w: number; h: number } | null>>();
  get(src: string, w: number, h: number) {
    const key = src;
    let p = this.cache.get(key);
    if (!p) { p = this.load(src, w, h).catch(() => null); this.cache.set(key, p); }
    return p;
  }
  private async load(src: string, w: number, h: number) {
    let url = src;
    // draw.io 스타일 안의 data:image/png,.... 는 ;base64가 빠져 있다.
    const m = /^data:(image\/[\w.+-]+),([A-Za-z0-9+/=\s]+)$/.exec(url);
    if (m) url = `data:${m[1]};base64,${m[2]}`;
    const img = new Image();
    img.src = url;
    await img.decode();
    const nw = img.naturalWidth || w, nh = img.naturalHeight || h;
    if (!/^(data:image\/svg|.*\.svg($|\?))/i.test(url)) {
      const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
      const ext = sniff(buf);
      if (ext) return { bytes: buf, ext, w: nw, h: nh };
    }
    const k = Math.min(4, 2400 / Math.max(w, h));
    const c = document.createElement('canvas');
    const fit = Math.min(w / nw, h / nh);
    c.width = Math.max(1, Math.round(nw * fit * k)); c.height = Math.max(1, Math.round(nh * fit * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    return blob ? { bytes: new Uint8Array(await blob.arrayBuffer()), ext: 'png' as const, w: nw, h: nh } : null;
  }
}
function sniff(b: Uint8Array): Picture['ext'] | null {
  if (b[0] === 0x89 && b[1] === 0x50) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (b[0] === 0x47 && b[1] === 0x49) return 'gif';
  if (b[0] === 0x42 && b[1] === 0x4d) return 'bmp';
  return null;
}

interface Ctx { graph: any; pics: Pictures; pageNames: Map<string, string>; layersOf: (cell: any) => number[]; warn: Set<string>; edges: any[] }

function meta(ctx: Ctx, cell: any): Pick<Common, 'props' | 'link' | 'tooltip' | 'user' | 'name' | 'id'> {
  const props: Prop[] = [];
  let tooltip = '';
  let link: Common['link'] = null;
  const user: Record<string, string> = { ddStyle: storableStyle(String(cell.style ?? '')), ddId: String(cell.id) };
  const v = cell.value;
  if (v !== null && typeof v === 'object' && v.attributes) {
    for (const a of [...v.attributes] as Attr[]) {
      if (a.name === 'label') continue;
      if (a.name === 'tooltip') tooltip = a.value;
      else if (a.name === 'link') {
        const page = /^data:page\/id,(.*)$/.exec(a.value);
        link = page ? { address: '', sub: ctx.pageNames.get(page[1]!) ?? '', description: '' } : /^data:/.test(a.value) ? null : { address: a.value, sub: '', description: '' };
        if (link && !link.address && !link.sub) link = null;
        if (!page && /^data:/.test(a.value)) user.dd_link = a.value; // 팝업처럼 Visio에 없는 동작은 표시로 남긴다.
      } else if (a.name === 'tags' || a.name === 'placeholders' || a.name === 'linkTarget') user['dd_' + a.name] = a.value;
      else props.push({ name: a.name, value: a.value });
    }
  }
  return { id: String(cell.id), name: '', props, link, tooltip, user };
}

function shadowOf(s: any): Shadow | null {
  if (String(s.shadow) !== '1') return null;
  // 값을 따로 정하지 않은 그림자는 전부터 쓰던 옅은 회색이다.
  return { color: resolveColor(s.shadowColor ?? '#808080', '#808080')?.color ?? '#808080', alpha: num(s.shadowOpacity, 50) / 100, dx: Math.round(num(s.shadowOffsetX, 2) / PX * 1e4) / 1e4, dy: Math.round(num(s.shadowOffsetY, 3) / PX * 1e4) / 1e4, blur: s.shadowBlur === undefined ? null : num(s.shadowBlur, 0) / PX };
}

/** 큰 그림은 Visio 그림으로 따로 저장되므로 스타일 문자열에서는 자리만 남긴다. */
function storableStyle(style: string): string {
  return style.replace(/(^|;)image=(data:[^;]*(?:;base64,[^;]*)?)/g, (m, p: string, d: string) => (d.length > 20000 ? `${p}image=@` : m));
}

/** 글자가 놓이는 자리. 도형 왼쪽 위 기준의 인치 값. */
function textBlock(ctx: Ctx, state: any, user: Record<string, string>): TextBlock | null {
  const g = ctx.graph, cell = state.cell, s = state.style;
  if (!state.text || s.noLabel === '1' || s.noLabel === 1) return null;
  const value = g.getLabel(cell);
  const text = value === null || value === undefined ? '' : String(value.outerHTML ?? value);
  if (!text.trim()) return null;
  const html = g.isHtmlLabel(cell);
  const st = styleOf(state);
  const hside = (s.labelPosition === 'left' || s.labelPosition === 'right' ? s.labelPosition : 'center') as TextBlock['hside'];
  const vside = (s.verticalLabelPosition === 'top' || s.verticalLabelPosition === 'bottom' ? s.verticalLabelPosition : 'middle') as TextBlock['vside'];
  const vertical = s.horizontal === '0' || s.horizontal === 0 || s.horizontal === false;
  const box = new mxRectangle(0, 0, state.width, state.height);
  let lb = new mxRectangle(state.x, state.y, state.width, state.height);
  if (hside === 'center' && vside === 'middle' && state.shape) {
    // 원통, 구역 제목처럼 도형이 정한 글자 자리
    lb = g.cellRenderer.getLabelBounds(state, state.text, new mxPoint(0, 0), true);
    const tx = state.text;
    const sp = tx.getSpacing(false, new mxPoint(0, 0));
    // draw.io가 글자 자리에서 여백을 미리 뺀 경우에만 되돌린다(여백은 Visio의 글 여백으로 옮긴다).
    const raw = s.overflow === 'fill' || s.overflow === 'width' || (s.overflow === 'block' && s.blockSpacing !== '1' && s.blockSpacing !== 1);
    if (!raw) { lb.x -= sp.x; lb.y -= sp.y; lb.width += tx.spacingLeft + tx.spacingRight; lb.height += tx.spacingTop + tx.spacingBottom; }
    lb.x -= state.x; lb.y -= state.y;
  } else { lb = box; }
  // 세로 제목 띠(업무 흐름의 역할 칸)
  if (vertical && String(s.shape) === 'swimlane') lb = new mxRectangle(0, 0, Math.min(state.width, num(s.startSize, 23)), state.height);
  if (!(lb.width > 0) || !(lb.height > 0)) lb = box;
  const sp = num(s.spacing, 2);
  const m: TextBlock['margins'] = [Math.max(0, sp + num(s.spacingLeft, 0)) / PX, Math.max(0, sp + num(s.spacingTop, 0)) / PX, Math.max(0, sp + num(s.spacingRight, 0)) / PX, Math.max(0, sp + num(s.spacingBottom, 0)) / PX];
  const wrap = s.whiteSpace === 'wrap';
  const lw = num(s.labelWidth, 0);
  const avail = (vertical ? lb.height : lb.width) - (m[0] + m[2]) * PX;
  st.wrapWidth = wrap ? (lw > 0 ? lw : avail) : null;
  const r = readLabel(html ? breaks(text, s) : text, html, st);
  if (!r) return null;
  if (text !== r.plain) user.ddLabel = text;
  const bg = resolveColor(s.labelBackgroundColor, '#ffffff');
  const turn = num(s.labelAngle, 0);
  if (hside !== 'center' || vside !== 'middle') {
    return { paras: r.paras, x: 0, y: 0, w: (lw > 0 ? lw : state.width) / PX, h: state.height / PX, hside, vside, valign: st.valign, angle: -turn, margins: m, background: bg?.color ?? null, wrap: st.wrapWidth !== null, measured: { w: r.w, h: r.h } };
  }
  if (turn && !vertical) {
    // 화면은 정렬한 쪽 끝을 축으로 돌리고 Visio는 글상자 가운데를 축으로 돌리므로 그만큼 옮긴다.
    const ax = st.align === 'left' ? m[0] * PX - lb.width / 2 : st.align === 'right' ? lb.width / 2 - m[2] * PX : 0, ay = st.valign === 'top' ? m[1] * PX - lb.height / 2 : st.valign === 'bottom' ? lb.height / 2 - m[3] * PX : 0;
    const a = turn * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    lb.x += ax - (ax * cos - ay * sin); lb.y += ay - (ax * sin + ay * cos);
  }
  return { paras: r.paras, x: lb.x / PX, y: lb.y / PX, w: lb.width / PX, h: lb.height / PX, hside, vside, valign: st.valign, angle: (vertical ? 90 : 0) - turn, vertical, margins: m, background: bg?.color ?? null, wrap: st.wrapWidth !== null, measured: { w: r.w, h: r.h } };
}

async function toShape(ctx: Ctx, cell: any, origin: { x: number; y: number }): Promise<VNode[]> {
  const g = ctx.graph, view = g.view;
  const state = view.getState(cell);
  const model = g.model;
  const edgesAndKids = async (parentOrigin: { x: number; y: number }): Promise<VNode[]> => {
    const out: VNode[] = [];
    for (let i = 0; i < model.getChildCount(cell); i++) out.push(...await toNode(ctx, model.getChildAt(cell, i), parentOrigin));
    return out;
  };
  if (!state || !state.shape) return edgesAndKids(origin); // 보이지 않는 묶음
  const s = state.style;
  const rotation = num(s.rotation, 0) % 360;
  const cx = state.getCenterX(), cy = state.getCenterY();
  const m = meta(ctx, cell);
  const text = textBlock(ctx, state, m.user), move = cell.geometry?.offset;
  if (move && !cell.geometry.relative) m.user.ddOffset = `${move.x},${move.y}`;
  let items: (RecPath | RecImage | RecText)[] = [];
  try { items = record(state.shape, { angle: rotation, cx, cy }); } catch (e) { ctx.warn.add(`도형 "${text?.paras[0]?.runs[0]?.text ?? cell.id}"의 모양 일부를 옮기지 못했습니다.`); console.error('record', e); }
  const box = { x: state.x, y: state.y, w: Math.max(state.width, 1), h: Math.max(state.height, 1) };
  const shape: VShape = {
    ...m, kind: 'shape', x: (state.x - origin.x) / PX, y: (state.y - origin.y) / PX, w: box.w / PX, h: box.h / PX, angle: rotation, parts: [],
    shadow: shadowOf(s), children: [], container: false, text, layers: ctx.layersOf(cell),
  };
  // 도형이 직접 쓴 글자는 자식 글상자로 옮긴다.
  let paths: RecPath[] = [];
  const flush = (): void => { if (paths.length) { shape.parts.push(...toParts(paths, box)); paths = []; } };
  let own = 0;
  for (const it of items) {
    if (it.kind === 'path') { paths.push(it); continue; }
    flush();
    if (it.kind === 'image') {
      const p = await ctx.pics.get(it.src, it.w, it.h);
      if (!p) { ctx.warn.add('읽을 수 없는 그림이 있어 빼고 저장했습니다.'); continue; }
      let { x, y, w, h } = it;
      if (it.aspect && p.w > 0 && p.h > 0) { const k = Math.min(w / p.w, h / p.h); x += (w - p.w * k) / 2; y += (h - p.h * k) / 2; w = p.w * k; h = p.h * k; }
      shape.parts.push({ geos: [], fill: null, line: null, rounding: 0, picture: { bytes: p.bytes, ext: p.ext, x: (x - box.x) / box.w, y: (y - box.y) / box.h, w: w / box.w, h: h / box.h } });
    } else {
      const st: LabelStyle = { font: String(s.fontFamily ?? 'Malgun Gothic'), size: it.size, color: it.color, alpha: 1, bold: false, italic: false, underline: false, strike: false, align: it.align === 'center' || it.align === 'right' ? it.align : 'left', wrapWidth: null };
      const r = readLabel(it.str, it.html, st);
      if (!r) continue;
      const tw = Math.max(r.w + 0.04, it.w / PX), th = Math.max(r.h, it.h / PX);
      const x = (it.x - box.x) / PX - (it.align === 'center' ? tw / 2 : it.align === 'right' ? tw : 0);
      const y = (it.y - box.y) / PX - (it.valign === 'middle' ? th / 2 : it.valign === 'bottom' ? th : 0);
      shape.children.push({
        kind: 'shape', id: `${m.id}~t${own++}`, name: '', props: [], link: null, tooltip: '', user: { ddPart: '1' }, layers: [], x, y, w: tw, h: th, angle: 0, parts: [], shadow: null, children: [], container: false,
        text: { paras: r.paras, x: 0, y: 0, w: tw, h: th, hside: 'center', vside: 'middle', valign: 'middle', angle: 0, margins: [0, 0, 0, 0], background: null, wrap: st.wrapWidth !== null, measured: { w: r.w, h: r.h } },
      });
    }
  }
  flush();
  const after: VNode[] = [];
  if (model.getChildCount(cell) > 0 && !g.isCellCollapsed(cell)) {
    if (Math.abs(rotation) < 0.01) {
      const kids = await edgesAndKids({ x: state.x, y: state.y });
      if (kids.length) { shape.children.push(...kids); shape.container = true; }
    } else after.push(...await edgesAndKids(origin)); // 돌린 상자 안의 도형은 함께 돌지 않으므로 밖에 둔다.
  }
  return [shape, ...after];
}

/** 연결선은 어느 묶음 안에 있든 모아 두었다가 쪽 바닥에 놓는다. */
async function toNode(ctx: Ctx, cell: any, origin: { x: number; y: number }): Promise<VNode[]> {
  const model = ctx.graph.model;
  if (!ctx.graph.isCellVisible(cell)) return [];
  if (model.isEdge(cell)) { ctx.edges.push(cell); return []; }
  if (model.isVertex(cell)) return toShape(ctx, cell, origin);
  return [];
}

/** 화면처럼 HTML 글 안의 줄바꿈 글자도 줄을 나눈다. */
const breaks = (text: string, style: any): string => (String(style.nl2Br) === '0' ? text : text.replace(/\r?\n/g, '<br>'));

function edgeLabelText(ctx: Ctx, state: any, cell: any, user: Record<string, string> | null): TextBlock | null {
  const g = ctx.graph;
  const value = g.getLabel(cell);
  const text = value ? String(value.outerHTML ?? value) : '';
  if (!text.trim() || !state?.text) return null;
  const st = styleOf(state);
  const wrap = state.style.whiteSpace === 'wrap';
  const lw = num(state.style.labelWidth, 0) || (g.model.isVertex(cell) ? state.width : num(cell.geometry?.width, 0));
  st.wrapWidth = wrap && lw > 0 ? lw : null;
  const r = readLabel(g.isHtmlLabel(cell) ? breaks(text, state.style) : text, g.isHtmlLabel(cell), st);
  if (!r) return null;
  if (user && text !== r.plain) user.ddLabel = text;
  const m = g.view.graph.cellRenderer.getLabelBounds(state, state.text, undefined, true);
  // 글자 기준점은 정렬 방향에 따라 다르다.
  const ax = st.align === 'left' ? 0 : st.align === 'right' ? 1 : 0.5, ay = st.valign === 'top' ? 0 : st.valign === 'bottom' ? 1 : 0.5;
  let px = m.x, py = m.y;
  if (g.model.isVertex(cell)) { px = state.x + state.width * ax; py = state.y + state.height * ay; }
  // Visio와 화면은 글자 폭이 조금 달라 줄이 바뀌지 않게 여유를 둔다.
  const pad = 0.02, w = (st.wrapWidth === null ? r.w * 1.12 + 0.06 : r.w) + pad * 2, h = r.h + pad;
  const bg = resolveColor(state.style.labelBackgroundColor, '#ffffff');
  return { paras: r.paras, x: px / PX - w * ax, y: py / PX - h * ay, w, h, hside: 'center', vside: 'middle', valign: 'middle', angle: -num(state.style.rotation, 0), margins: [pad / 2, 0, pad / 2, 0], background: bg?.color ?? null, wrap: st.wrapWidth !== null, measured: { w: r.w, h: r.h } };
}

function toConnector(ctx: Ctx, cell: any, exported: Set<string>): VNode[] {
  const g = ctx.graph, view = g.view, model = g.model;
  const state = view.getState(cell);
  if (!state || !state.absolutePoints || state.absolutePoints.length < 2) return [];
  const pts = state.absolutePoints as { x: number; y: number }[];
  if (pts.some((p) => !p)) return [];
  const s = state.style;
  if (['link', 'flexArrow', 'filledEdge', 'wire', 'pipe', 'arrow'].includes(String(s.shape))) ctx.warn.add('두 줄 선이나 넓은 화살표로 된 연결선은 Visio에서 보통 선으로 보입니다. 이 프로그램에서 다시 열면 원래 모양입니다.');
  const m = meta(ctx, cell);
  const first = pts[0]!, last = pts[pts.length - 1]!;
  const stroke = resolveColor(s.strokeColor ?? '#000000', '#000000');
  const op = num(s.opacity, 100) / 100 * num(s.strokeOpacity, 100) / 100;
  const line: Line = { color: stroke?.color ?? '#000000', alpha: (stroke?.alpha ?? 0) * op, weight: num(s.strokeWidth, 1) / PX, dash: dashOf(s.dashed === '1' || s.dashed === 1, s.dashPattern) };
  const end = (which: 'source' | 'target'): End => {
    const src = which === 'source';
    const vis = state.getVisibleTerminalState(src);
    const p = src ? first : last;
    const pre = src ? 'exit' : 'entry';
    const arrow = String(s[src ? 'startArrow' : 'endArrow'] ?? 'none');
    const fill = s[src ? 'startFill' : 'endFill'];
    const a = ARROWS[arrow] ?? (arrow === 'none' ? [0, 0] : [5, 17]);
    let shape: string | null = null; let at: End['at'] = null;
    if (vis && exported.has(String(vis.cell.id))) {
      shape = String(vis.cell.id);
      if (s[pre + 'X'] !== undefined && s[pre + 'Y'] !== undefined) {
        // 실제로 그려진 끝점을 도형 상자 안의 비율로 바꾼다(돌린 도형은 되돌려서 계산).
        const rad = -num(vis.style.rotation, 0) * Math.PI / 180, cx = vis.getCenterX(), cy = vis.getCenterY();
        const dx = p.x - cx, dy = p.y - cy;
        const ux = cx + dx * Math.cos(rad) - dy * Math.sin(rad), uy = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
        at = { x: Math.round((ux - vis.x) / Math.max(vis.width, 1) * 1e5) / 1e5, y: Math.round((uy - vis.y) / Math.max(vis.height, 1) * 1e5) / 1e5 };
      }
    }
    return { x: p.x / PX, y: p.y / PX, shape, at, arrow: fill === '0' || fill === 0 ? a[1]! : a[0]!, arrowSize: arrowSize(num(s[src ? 'startSize' : 'endSize'], 6)) };
  };
  const es = String(s.edgeStyle ?? 'none');
  const curved = s.curved === '1' || s.curved === 1;
  const hasPoints = (cell.geometry?.points?.length ?? 0) > 0;
  let route: Route = curved ? 'curved' : es === 'none' || es === '' ? (hasPoints ? 'free' : 'straight') : 'orthogonal';
  let path: VConnector['path'] = pts.map((p, i) => (i === 0 ? { t: 'M', x: p.x / PX, y: p.y / PX } : { t: 'L', x: p.x / PX, y: p.y / PX }));
  if (curved && pts.length > 2) {
    // draw.io의 곡선: 꺾이는 점을 조절점으로 쓰고 가운데 점을 지난다.
    path = [{ t: 'M', x: first.x / PX, y: first.y / PX }];
    for (let i = 1; i < pts.length - 2; i++) {
      const a = pts[i]!, b = pts[i + 1]!;
      path.push({ t: 'Q', x1: a.x / PX, y1: a.y / PX, x: (a.x + b.x) / 2 / PX, y: (a.y + b.y) / 2 / PX });
    }
    const a = pts[pts.length - 2]!;
    path.push({ t: 'Q', x1: a.x / PX, y1: a.y / PX, x: last.x / PX, y: last.y / PX });
  } else if (curved) route = 'straight';
  const out: VNode[] = [];
  let text = edgeLabelText(ctx, state, cell, m.user);
  // 선에 붙은 글자(자식 라벨): 첫 번째는 연결선 자신의 글자로, 나머지는 따로 둔다.
  for (let i = 0; i < model.getChildCount(cell); i++) {
    const ch = model.getChildAt(cell, i);
    if (!model.isVertex(ch) || !g.isCellVisible(ch)) continue;
    const cs = view.getState(ch);
    if (!cs) continue;
    const t = edgeLabelText(ctx, cs, ch, null);
    if (!t) continue;
    const info = JSON.stringify({ e: m.id, v: g.getLabel(ch), s: ch.style, x: ch.geometry?.x ?? 0, y: ch.geometry?.y ?? 0, ox: ch.geometry?.offset?.x ?? 0, oy: ch.geometry?.offset?.y ?? 0, t: t.paras.map((p) => p.runs.map((r) => r.text).join('')).join('\n') });
    if (!text) { text = t; m.user.ddEdgeLabel = info; continue; }
    out.push({
      kind: 'shape', id: String(ch.id), name: '', props: [], link: null, tooltip: '', user: { ddEdgeLabel: info }, layers: ctx.layersOf(cell), x: t.x, y: t.y, w: t.w, h: t.h, angle: num(cs.style.rotation, 0),
      parts: [], shadow: null, children: [], container: false, text: { ...t, x: 0, y: 0, angle: 0 },
    });
  }
  const b = end('source'), e = end('target');
  // 다시 열 때 Visio에서 손댔는지 알아보기 위한 표시
  m.user.ddEdge = JSON.stringify({ b: [round(b.x), round(b.y)], e: [round(e.x), round(e.y)], n: path.length, p: (cell.geometry?.points ?? []).map((p: any) => [round(p.x + state.origin.x), round(p.y + state.origin.y)]), s: b.shape ?? '', t: e.shape ?? '' });
  let drawn: VConnector['drawn'];
  try { drawn = toParts(record(state.shape, { angle: 0, cx: 0, cy: 0 }).filter((i): i is RecPath => i.kind === 'path'), { x: first.x, y: first.y, w: PX, h: PX }); } catch (e) { console.error('record', e); }
  out.unshift({
    ...m, kind: 'connector', text, layers: ctx.layersOf(cell), begin: b, end: e, path, line, rounding: !curved && (s.rounded === '1' || s.rounded === 1) ? num(s.arcSize, 20) / 2 / PX : 0,
    route, fixed: hasPoints, ...(['arc', 'gap', 'sharp'].includes(s.jumpStyle) ? { jump: s.jumpStyle } : {}), ...(drawn?.length ? { drawn } : {}),
  });
  return out;
}
const round = (v: number): number => Math.round(v * 1e4) / 1e4;

function shiftAll(nodes: VNode[], dx: number, dy: number): void {
  for (const n of nodes) {
    if (n.kind === 'shape') { n.x += dx; n.y += dy; continue; }
    for (const e of [n.begin, n.end]) { e.x += dx; e.y += dy; }
    for (const c of n.path) if (c.t !== 'Z' && c.t !== 'E') { c.x += dx; c.y += dy; if (c.t === 'Q' || c.t === 'C') { c.x1 += dx; c.y1 += dy; } if (c.t === 'C') { c.x2 += dx; c.y2 += dy; } }
    if (n.text) { n.text.x += dx; n.text.y += dy; }
  }
}
function bounds(nodes: VNode[]): { x0: number; y0: number; x1: number; y1: number } | null {
  let b: { x0: number; y0: number; x1: number; y1: number } | null = null;
  const add = (x: number, y: number): void => { if (!b) b = { x0: x, y0: y, x1: x, y1: y }; else { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); } };
  for (const n of nodes) {
    if (n.kind === 'shape') {
      const r = Math.abs(n.angle) * Math.PI / 180, cx = n.x + n.w / 2, cy = n.y + n.h / 2;
      const hw = (n.w * Math.abs(Math.cos(r)) + n.h * Math.abs(Math.sin(r))) / 2, hh = (n.w * Math.abs(Math.sin(r)) + n.h * Math.abs(Math.cos(r))) / 2;
      add(cx - hw, cy - hh); add(cx + hw, cy + hh);
      const t = n.text;
      if (t && t.vside === 'bottom') add(cx, n.y + n.h + t.measured.h + 0.05);
      if (t && t.vside === 'top') add(cx, n.y - t.measured.h - 0.05);
    } else for (const c of n.path) if (c.t !== 'Z') add(c.x, c.y);
  }
  return b;
}

async function collectPage(ui: any, node: Element, name: string, pageNames: Map<string, string>, pics: Pictures, warn: Set<string>): Promise<VPage> {
  const graph = Graph.createOffscreenGraph(ui.editor.graph.getStylesheet());
  document.body.appendChild(graph.container);
  try {
    graph.useCssTransforms = false;
    graph.view.rendering = true;
    // 쪽마다 같은 번호(0, 1)를 쓰므로 문서를 따로 떼어 읽는다.
    const own = mxUtils.parseXml(mxUtils.getXml(node.nodeName === 'mxGraphModel' ? node : node.getElementsByTagName('mxGraphModel')[0]));
    const codec = new mxCodec(own);
    const modelNode: Element = own.documentElement;
    codec.decode(modelNode, graph.getModel());
    graph.foldingEnabled = true;
    const bg = modelNode.getAttribute('background');
    graph.view.scaleAndTranslate(1, 0, 0);
    graph.view.validate();
    const model = graph.model, root = model.root;
    const layers: any[] = [];
    for (let i = 0; i < model.getChildCount(root); i++) layers.push(model.getChildAt(root, i));
    const named = layers.length > 1 || (layers[0] && (layers[0].value || !layers[0].visible));
    const tags: string[] = [];
    const ctx: Ctx = {
      graph, pics, pageNames, warn, edges: [],
      layersOf: (cell) => {
        const out: number[] = [];
        if (named) { let c = cell; while (c && c.parent !== root) c = c.parent; const i = layers.indexOf(c); if (i >= 0) out.push(i); }
        for (const t of String(cell.value?.getAttribute?.('tags') ?? '').split(' ')) if (t) { let i = tags.indexOf(t); if (i < 0) i = tags.push(t) - 1; out.push((named ? layers.length : 0) + i); }
        return out;
      },
    };
    const nodes: VNode[] = [];
    for (const l of layers) {
      const vis = l.visible;
      l.visible = true; // 숨긴 레이어도 저장하고, Visio 레이어의 '보임'을 끈다.
      if (!vis) { graph.view.invalidate(l, true, true); graph.view.validate(); }
      const tops: VNode[] = [];
      for (let i = 0; i < model.getChildCount(l); i++) {
        const cell = model.getChildAt(l, i);
        ctx.edges = [];
        const got = await toNode(ctx, cell, { x: 0, y: 0 });
        tops.push(...got, ...ctx.edges.map((e): VConnector => ({ kind: 'connector', id: '\u0000' + e.id, cell: e } as unknown as VConnector)));
      }
      nodes.push(...tops);
      l.visible = vis;
    }
    // 도형이 모두 정해진 뒤에 연결선을 풀어 쓴다(어느 도형에 붙는지 알아야 하므로).
    const ids = new Set<string>();
    const visit = (n: VNode): void => { if (n.kind === 'shape') { ids.add(n.id); n.children.forEach(visit); } };
    nodes.forEach(visit);
    const flat: VNode[] = [];
    for (const n of nodes) { if (n.kind === 'connector') flat.push(...toConnector(ctx, (n as any).cell, ids)); else flat.push(n); }

    const guides = readGuides(root).map((g) => ({ dir: g.dir, at: g.at / PX }));
    let w = num(modelNode.getAttribute('pageWidth'), 827) / PX, h = num(modelNode.getAttribute('pageHeight'), 1169) / PX;
    const user: Record<string, string> = {};
    const landscape = w > h;
    const b = bounds(flat);
    if (b) {
      // 용지 밖으로 나간 그림은 용지를 장 단위로 넓혀 모두 담는다.
      const e = 0.02;
      const l = Math.min(0, Math.floor((b.x0 + e) / w)), t = Math.min(0, Math.floor((b.y0 + e) / h)), r = Math.max(1, Math.ceil((b.x1 - e) / w)), d = Math.max(1, Math.ceil((b.y1 - e) / h));
      if (l < 0 || t < 0 || r > 1 || d > 1) {
        user.ddPage = JSON.stringify({ w: Math.round(w * PX), h: Math.round(h * PX), dx: Math.round(-l * w * PX), dy: Math.round(-t * h * PX) });
        if (l || t) { shiftAll(flat, -l * w, -t * h); for (const g of guides) g.at -= g.dir === 'v' ? l * w : t * h; }
        w *= r - l; h *= d - t;
      }
    }
    const layerInfo = named ? layers.map((l, i) => ({ name: String(graph.convertValueToString(l) || (i === 0 ? '기본' : `레이어 ${i + 1}`)), visible: l.visible !== false, locked: String(l.style ?? '').includes('locked=1') })) : [];
    user.ddLayers = String(layerInfo.length);
    if (named) user.ddLayerIds = JSON.stringify(layers.map((l) => String(l.id)));
    if (node.getAttribute('id')) user.ddPageId = node.getAttribute('id')!;
    const background = resolveColor(bg, '#ffffff');
    const props = ([...(root.value?.attributes ?? [])] as Attr[]).filter((a) => a.name !== 'label').map((a) => ({ name: a.name, value: a.value }));
    return {
      name, w, h, landscape, background: background && background.color !== '#ffffff' ? background.color : null, nodes: flat, user, props, guides,
      layers: [...layerInfo, ...tags.map((t) => ({ name: t, visible: true, locked: false }))],
    };
  } finally {
    graph.container.remove();
    graph.destroy?.();
  }
}

/** 압축하지 않은 mxfile XML 노드 전체를 모은다. */
export async function collect(ui: any, file: Element, title: string): Promise<{ doc: VDoc; warnings: string[] }> {
  const pics = new Pictures(), warn = new Set<string>();
  const diagrams = file.nodeName === 'mxfile' ? [...file.getElementsByTagName('diagram')] : [file];
  const names = new Map<string, string>();
  diagrams.forEach((d, i) => { const id = d.getAttribute('id'); if (id) names.set(id, d.getAttribute('name') || `페이지-${i + 1}`); });
  const doc: VDoc = { title, creator: '다이달로스', pages: [] };
  for (const [i, d] of diagrams.entries()) doc.pages.push(await collectPage(ui, d, d.getAttribute('name') || `페이지-${i + 1}`, names, pics, warn));
  return { doc, warnings: [...warn] };
}
