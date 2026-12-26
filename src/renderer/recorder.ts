// draw.io 도형이 스스로 그리는 과정을 받아 적어 벡터 조각(Part)으로 바꾼다.
import type { Cmd, Dash, Fill, Geo, Gradient, Line, Part } from '../vsdx/model.ts';

export const PX = 100; // 화면 100px = 1인치(draw.io 용지 크기 기준)

let probe: HTMLElement | null = null;
let colorCtx: CanvasRenderingContext2D | null = null;
/** 어떤 CSS 색이든 #rrggbb 와 불투명도로. 그리지 않는 색이면 null. */
export function resolveColor(v: unknown, fallback: string): { color: string; alpha: number } | null {
  if (v === null || v === undefined || v === '' || v === 'none' || v === 'transparent') return null;
  let s = String(v);
  if (s === 'default') s = fallback;
  if (/^#[0-9a-f]{6}$/i.test(s)) return { color: s.toLowerCase(), alpha: 1 };
  if (!probe) {
    probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;color-scheme:light';
    document.body.appendChild(probe);
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    colorCtx = cv.getContext('2d', { willReadFrequently: true });
  }
  probe.style.color = '';
  probe.style.color = s;
  if (!probe.style.color) return { color: fallback, alpha: 1 };
  const css = getComputedStyle(probe).color;
  const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(css);
  let r: number, g: number, b: number, a: number;
  if (m) { r = +m[1]!; g = +m[2]!; b = +m[3]!; a = m[4] === undefined ? 1 : +m[4]; } else {
    const c = colorCtx!; c.clearRect(0, 0, 1, 1); c.fillStyle = css; c.fillRect(0, 0, 1, 1);
    const d = c.getImageData(0, 0, 1, 1).data; r = d[0]!; g = d[1]!; b = d[2]!; a = d[3]! / 255;
  }
  if (a === 0) return null;
  const hex = (n: number): string => Math.round(n).toString(16).padStart(2, '0');
  return { color: `#${hex(r)}${hex(g)}${hex(b)}`, alpha: a };
}

export function dashOf(dashed: boolean, pattern: string | null | undefined): Dash {
  if (!dashed) return 'solid';
  const n = String(pattern ?? '3 3').trim().split(/[\s,]+/).map(Number).filter((x) => Number.isFinite(x));
  if (n.length >= 6) return 'dashdotdot';
  if (n.length >= 4) return 'dashdot';
  const on = n[0] ?? 3;
  return on <= 2 ? 'dot' : on >= 8 ? 'longdash' : 'dash';
}

type M = [number, number, number, number, number, number]; // a b c d e f
const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const at = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const trans = (x: number, y: number): M => [1, 0, 0, 1, x, y];
function rot(deg: number): M { const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; }
/** 캔버스 rotate()와 같은 변환: 뒤집은 다음 돌린다. */
function rotM(theta: number, flipH: boolean, flipV: boolean, cx: number, cy: number): M {
  return mul(mul(mul(trans(cx, cy), rot(theta)), [flipH ? -1 : 1, 0, 0, flipV ? -1 : 1, 0, 0]), trans(-cx, -cy));
}

export type RecCmd = Cmd; // 픽셀 좌표
export interface RecPath { kind: 'path'; cmds: RecCmd[]; fill: Fill | null; line: Line | null; round: number }
export interface RecImage { kind: 'image'; x: number; y: number; w: number; h: number; src: string; aspect: boolean }
export interface RecText { kind: 'text'; x: number; y: number; w: number; h: number; str: string; align: string; valign: string; size: number; color: string; html: boolean }
export type RecItem = RecPath | RecImage | RecText;

/**
 * 도형 하나를 그려 보고 결과를 돌려준다.
 * undo: 도형 전체에 걸린 회전(시계 방향, 도). 이 회전은 Visio의 각도로 옮기므로 좌표에서는 뺀다.
 */
export function record(shape: any, undo: { angle: number; cx: number; cy: number }): RecItem[] {
  const items: RecItem[] = [];
  const c = new mxAbstractCanvas2D();
  let m: M = undo.angle ? rotM(-undo.angle, false, false, undo.cx, undo.cy) : [1, 0, 0, 1, 0, 0];
  const stack: M[] = [];
  let path: RecCmd[] = [];
  let round = 0;
  const S = (): any => c.state;
  const P = (x: number, y: number): [number, number] => at(m, (x + S().dx) * S().scale, (y + S().dy) * S().scale);
  const save = c.save, restore = c.restore;
  c.root = null;
  c.save = function (): void { stack.push(m); save.call(c); };
  c.restore = function (): void { const p = stack.pop(); if (p) m = p; restore.call(c); };
  c.rotate = (theta: number, fh: boolean, fv: boolean, cx: number, cy: number): void => {
    if (!theta && !fh && !fv) return;
    const st = S();
    m = mul(m, rotM(theta || 0, !!fh, !!fv, (cx + st.dx) * st.scale, (cy + st.dy) * st.scale));
  };
  c.begin = (): void => { path = []; round = 0; };
  c.moveTo = (x: number, y: number): void => { const [a, b] = P(x, y); path.push({ t: 'M', x: a, y: b }); c.lastX = x; c.lastY = y; };
  c.lineTo = (x: number, y: number): void => { const [a, b] = P(x, y); path.push({ t: 'L', x: a, y: b }); c.lastX = x; c.lastY = y; };
  c.quadTo = (x1: number, y1: number, x: number, y: number): void => {
    const p = P(x1, y1), q = P(x, y); path.push({ t: 'Q', x1: p[0], y1: p[1], x: q[0], y: q[1] }); c.lastX = x; c.lastY = y;
  };
  c.curveTo = (x1: number, y1: number, x2: number, y2: number, x: number, y: number): void => {
    const p = P(x1, y1), r = P(x2, y2), q = P(x, y);
    path.push({ t: 'C', x1: p[0], y1: p[1], x2: r[0], y2: r[1], x: q[0], y: q[1] }); c.lastX = x; c.lastY = y;
  };
  c.close = (): void => { path.push({ t: 'Z' }); };
  c.rect = (x: number, y: number, w: number, h: number): void => {
    c.begin(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.close();
  };
  c.roundrect = (x: number, y: number, w: number, h: number, dx: number, dy: number): void => {
    dx = Math.min(dx, w / 2); dy = Math.min(dy, h / 2);
    if (dx > 0 && Math.abs(dx - dy) < 0.5) {
      // 모서리 둥글림은 Visio의 '둥글게' 값으로 넘겨 크기를 바꿔도 모서리가 찌그러지지 않게 한다.
      c.rect(x, y, w, h); round = dx * S().scale; return;
    }
    const k = 0.4477;
    c.begin(); c.moveTo(x + dx, y); c.lineTo(x + w - dx, y); c.curveTo(x + w - dx * k, y, x + w, y + dy * k, x + w, y + dy);
    c.lineTo(x + w, y + h - dy); c.curveTo(x + w, y + h - dy * k, x + w - dx * k, y + h, x + w - dx, y + h);
    c.lineTo(x + dx, y + h); c.curveTo(x + dx * k, y + h, x, y + h - dy * k, x, y + h - dy);
    c.lineTo(x, y + dy); c.curveTo(x, y + dy * k, x + dx * k, y, x + dx, y); c.close();
  };
  c.ellipse = (x: number, y: number, w: number, h: number): void => {
    c.begin();
    const p = P(x, y), q = P(x + w, y + h), r = P(x + w, y);
    const upright = (Math.abs(p[1] - r[1]) < 1e-6 && Math.abs(q[0] - r[0]) < 1e-6) || (Math.abs(p[0] - r[0]) < 1e-6 && Math.abs(q[1] - r[1]) < 1e-6);
    if (upright) { path.push({ t: 'E', x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(q[0] - p[0]), h: Math.abs(q[1] - p[1]) }); return; }
    const k = 0.5523, rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry;
    c.moveTo(cx + rx, cy); c.curveTo(cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry); c.curveTo(cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy);
    c.curveTo(cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry); c.curveTo(cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy); c.close();
  };
  const fillOf = (): Fill | null => {
    const s = S();
    const f = resolveColor(s.fillColor, '#ffffff');
    if (!f) return null;
    const out: Fill = { color: f.color, alpha: f.alpha * s.alpha * s.fillAlpha };
    const g = resolveColor(s.gradientColor, '#ffffff');
    if (g) out.gradient = { color: g.color, dir: (s.gradientDirection || 'south') as Gradient['dir'] };
    return out.alpha > 0.001 ? out : null;
  };
  const lineOf = (): Line | null => {
    const s = S();
    const k = resolveColor(s.strokeColor, '#000000');
    if (!k || !(s.strokeWidth > 0)) return null;
    const alpha = k.alpha * s.alpha * s.strokeAlpha;
    if (alpha <= 0.001) return null;
    return { color: k.color, alpha, weight: s.strokeWidth / PX, dash: dashOf(s.dashed, s.dashPattern), round: s.lineCap === 'round' || s.lineJoin === 'round' };
  };
  const paint = (f: boolean, l: boolean): void => {
    const fill = f ? fillOf() : null, line = l ? lineOf() : null;
    if ((fill || line) && path.some((p) => p.t !== 'M')) items.push({ kind: 'path', cmds: path.slice(), fill, line, round });
  };
  c.fill = (): void => paint(true, false);
  c.stroke = (): void => paint(false, true);
  c.fillAndStroke = (): void => paint(true, true);
  c.image = (x: number, y: number, w: number, h: number, src: string, aspect: boolean): void => {
    const p = P(x, y), q = P(x + w, y + h);
    if (src && w > 0 && h > 0) items.push({ kind: 'image', x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(q[0] - p[0]), h: Math.abs(q[1] - p[1]), src, aspect: aspect !== false });
  };
  c.text = (x: number, y: number, w: number, h: number, str: string, align: string, valign: string, _wrap?: boolean, format?: string): void => {
    if (!str) return;
    const [a, b] = P(x, y);
    const col = resolveColor(S().fontColor, '#000000');
    items.push({ kind: 'text', x: a, y: b, w: w || 0, h: h || 0, str: String(str), align: align || 'left', valign: valign || 'top', size: S().fontSize, color: col?.color ?? '#000000', html: format === 'html' });
  };
  // 화면 전용 기능은 흘려보낸다.
  for (const n of ['updateText', 'setTitle', 'setLink', 'setCssText', 'addTolerance']) c[n] = (): void => undefined;
  c.createElement = (n: string): Element => document.createElementNS('http://www.w3.org/2000/svg', n);

  const op = shape.shapePointerEvents, sp = shape.stencilPointerEvents, group = shape.isOpacityGroup;
  shape.shapePointerEvents = false; shape.stencilPointerEvents = false;
  if (group) shape.isOpacityGroup = (): boolean => false;
  try {
    c.save(); shape.beforePaint?.(c); shape.paint(c); shape.afterPaint?.(c); c.restore();
  } finally {
    shape.shapePointerEvents = op; shape.stencilPointerEvents = sp;
    if (group) delete shape.isOpacityGroup;
  }
  return items;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
function boxOf(cmds: RecCmd[]): Box {
  const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number): void => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); };
  for (const c of cmds) {
    if (c.t === 'E') { add(c.x, c.y); add(c.x + c.w, c.y + c.h); } else if (c.t !== 'Z') {
      add(c.x, c.y); if (c.t === 'Q' || c.t === 'C') add(c.x1, c.y1); if (c.t === 'C') add(c.x2, c.y2);
    }
  }
  return b;
}
const inside = (a: Box, b: Box): boolean => a.x0 >= b.x0 - 0.6 && a.y0 >= b.y0 - 0.6 && a.x1 <= b.x1 + 0.6 && a.y1 <= b.y1 + 0.6;
const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 - 0.6 && a.x1 > b.x0 + 0.6 && a.y0 < b.y1 - 0.6 && a.y1 > b.y0 + 0.6;
const isRect = (c: RecCmd[]): boolean => c.length === 5 && c[4]!.t === 'Z' && c.slice(1, 4).every((x) => x.t === 'L');
const sameFill = (a: Fill, b: Fill): boolean => a.color === b.color && Math.abs(a.alpha - b.alpha) < 0.01 && a.gradient?.color === b.gradient?.color && a.gradient?.dir === b.gradient?.dir;
const sameLine = (a: Line, b: Line): boolean => a.color === b.color && Math.abs(a.alpha - b.alpha) < 0.01 && Math.abs(a.weight - b.weight) < 1e-4 && a.dash === b.dash;

/**
 * 그려진 순서대로 훑으며 한 Visio 도형에 담을 수 있는 것끼리 묶는다.
 * Visio는 한 도형 안에서 겹친 채움을 구멍으로 처리하므로, 채움이 겹치면 나눈다.
 */
export function toParts(items: RecPath[], box: { x: number; y: number; w: number; h: number }): Part[] {
  const norm = (cmds: RecCmd[]): Cmd[] => {
    const X = (v: number): number => (v - box.x) / box.w, Y = (v: number): number => (v - box.y) / box.h;
    return cmds.map((c): Cmd => {
      switch (c.t) {
        case 'M': return { t: 'M', x: X(c.x), y: Y(c.y) };
        case 'L': return { t: 'L', x: X(c.x), y: Y(c.y) };
        case 'Q': return { t: 'Q', x1: X(c.x1), y1: Y(c.y1), x: X(c.x), y: Y(c.y) };
        case 'C': return { t: 'C', x1: X(c.x1), y1: Y(c.y1), x2: X(c.x2), y2: Y(c.y2), x: X(c.x), y: Y(c.y) };
        case 'E': return { t: 'E', x: X(c.x), y: Y(c.y), w: c.w / box.w, h: c.h / box.h };
        case 'Z': return c;
      }
    });
  };
  const out: Part[] = [];
  let cur: Part | null = null;
  let fills: { b: Box; rect: boolean }[] = [];
  let lines: Box[] = [];
  for (const it of items) {
    const b = boxOf(it.cmds);
    let fill = it.fill;
    let ok = cur !== null && (!fill || !cur.fill || sameFill(fill, cur.fill)) && (!it.line || !cur.line || sameLine(it.line, cur.line)) && Math.abs(cur.rounding - it.round / PX) < 1e-6;
    if (ok && fill && cur) {
      const hits = fills.filter((f) => overlap(f.b, b));
      if (hits.length) {
        // 같은 색 바탕 안에 완전히 들어가면 채움을 생략해도 보이는 것이 같다(가려질 선이 없을 때만).
        if (fill.alpha > 0.99 && !fill.gradient && fills.some((f) => f.rect && inside(b, f.b)) && !lines.some((l) => overlap(l, b))) fill = null; else ok = false;
      } else if (lines.some((l) => overlap(l, b))) ok = false;
    }
    if (!ok || !cur) { cur = { geos: [], fill: null, line: null, rounding: it.round / PX }; out.push(cur); fills = []; lines = []; }
    if (!fill && !it.line) continue;
    const geo: Geo = { cmds: norm(it.cmds), fill: !!fill, line: !!it.line };
    cur.geos.push(geo);
    if (fill) { cur.fill ??= fill; fills.push({ b, rect: isRect(it.cmds) && it.round === 0 }); }
    if (it.line) { cur.line ??= it.line; if (!fill) lines.push(b); }
  }
  return out.filter((p) => p.geos.length > 0);
}
