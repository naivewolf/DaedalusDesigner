// 중간 모델(VDoc)을 Visio 2013 이상이 읽는 .vsdx 파일로 쓴다.
import { zipSync, strToU8, type Zippable } from 'fflate';
import type { Cmd, Dash, End, Fill, Geo, Line, Para, Part, Prop, Run, Shadow, TextBlock, VConnector, VDoc, VNode, VPage, VShape } from './model.ts';
import { appXml, CONNECTOR_MASTER, connectorMasterXml, contentTypes, coreXml, DEFAULT_FONT, documentXml, mastersXml, pageCells, REL, rels } from './parts.ts';
import { attr, cell, esc, HEAD, NS, num } from './xml.ts';

const EPS = 1e-6;
const FIRST_ID = 4;

interface Media { name: string; bytes: Uint8Array }
interface Pkg { media: Media[]; exts: Set<string>; mediaKeys: Map<string, string> }
interface PageCtx {
  pkg: Pkg; nextId: number;
  ids: Map<string, number>;
  /** 연결선이 붙는 자리: 도형 id → 추가 연결점 목록 */
  points: Map<string, { x: number; y: number }[]>;
  shapes: Map<string, VShape>;
  rels: { id: string; type: string; target: string }[];
  connects: string[];
}

const rgbF = (c: string): string => `RGB(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)})`;
const DASHES: Record<Dash, number> = { solid: 1, dash: 2, dot: 3, dashdot: 4, dashdotdot: 5, longdash: 7 };
const GRADIENTS = { east: 25, west: 27, south: 28, north: 30, radial: 40 } as const;

function lineCells(l: Line | null, rounding: number): string {
  if (!l) return cell('LinePattern', '0');
  return cell('LineWeight', l.weight) + cell('LineColor', l.color, `THEMEGUARD(${rgbF(l.color)})`) + cell('LinePattern', String(DASHES[l.dash])) +
    cell('Rounding', rounding) + cell('LineCap', l.round ? '0' : '1') + cell('LineColorTrans', 1 - l.alpha);
}
function fillCells(f: Fill | null): string {
  if (!f) return cell('FillPattern', '0');
  const g = f.gradient;
  const bg = g ? g.color : f.color;
  return cell('FillForegnd', f.color, `THEMEGUARD(${rgbF(f.color)})`) + cell('FillBkgnd', bg, `THEMEGUARD(${rgbF(bg)})`) +
    cell('FillPattern', String(g ? GRADIENTS[g.dir] : 1)) + cell('FillForegndTrans', 1 - f.alpha) + cell('FillBkgndTrans', 1 - f.alpha);
}
function shadowCells(s: Shadow | null): string {
  if (!s) return cell('ShdwPattern', '0');
  return cell('ShdwForegnd', s.color, `THEMEGUARD(${rgbF(s.color)})`) + cell('ShdwPattern', '1') + cell('ShdwForegndTrans', 1 - s.alpha) +
    cell('ShapeShdwType', '1') + cell('ShapeShdwOffsetX', s.dx) + cell('ShapeShdwOffsetY', -s.dy) + (s.blur === null ? '' : cell('ShapeShdwBlur', s.blur)) + cell('ShapeShdwScaleFactor', '1') + cell('ShapeShdwShow', '1');
}

const r4 = (v: number): number => Math.round(v * 1e6) / 1e6;

/** 도형 크기에 비례하는 좌표로 쓴 윤곽. 도형 크기를 바꾸면 함께 늘어난다. */
export function geometrySections(geos: Geo[], w = 1, h = 1): string {
  let s = '';
  let gi = 0;
  const open = (g: Geo): string => `<Section N='Geometry' IX='${gi++}'>` + cell('NoFill', g.fill ? '0' : '1') + cell('NoLine', g.line ? '0' : '1') +
    cell('NoShow', '0') + cell('NoSnap', '0') + cell('NoQuickDrag', '0');
  for (const g of geos) {
    let rows = '';
    let ix = 1;
    let start: { x: number; y: number } | null = null;
    let cur: { x: number; y: number } | null = null;
    const flush = (): void => { if (rows) { s += open(g) + rows + '</Section>'; rows = ''; ix = 1; } };
    const row = (t: string, cells: string): void => { rows += `<Row T='${t}' IX='${ix++}'>${cells}</Row>`; };
    const xy = (x: number, y: number): string => cell('X', r4(x)) + cell('Y', r4(1 - y));
    for (const c of g.cmds) {
      switch (c.t) {
        case 'M': row('RelMoveTo', xy(c.x, c.y)); start = cur = c; break;
        case 'L': row('RelLineTo', xy(c.x, c.y)); cur = c; break;
        case 'Q': row('RelQuadBezTo', xy(c.x, c.y) + cell('A', r4(c.x1)) + cell('B', r4(1 - c.y1))); cur = c; break;
        case 'C': row('RelCubBezTo', xy(c.x, c.y) + cell('A', r4(c.x1)) + cell('B', r4(1 - c.y1)) + cell('C', r4(c.x2)) + cell('D', r4(1 - c.y2))); cur = c; break;
        case 'Z':
          if (start && cur && (Math.abs(start.x - cur.x) > EPS || Math.abs(start.y - cur.y) > EPS)) row('RelLineTo', xy(start.x, start.y));
          cur = start; break;
        case 'E': {
          flush(); // 타원 행은 한 구역에 혼자 있어야 한다.
          const X = (k: number): [number, string] => [k * w, `Width*${num(r4(k))}`];
          const Y = (k: number): [number, string] => [(1 - k) * h, `Height*${num(r4(1 - k))}`];
          const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
          row('Ellipse', cell('X', ...X(cx)) + cell('Y', ...Y(cy)) + cell('A', ...X(c.x + c.w)) + cell('B', ...Y(cy)) + cell('C', ...X(cx)) + cell('D', ...Y(c.y)));
          flush(); start = cur = null; break;
        }
      }
    }
    flush();
  }
  return s;
}
const LATIN = /^(arial|helvetica|times|verdana|courier|calibri|cambria|georgia|tahoma|garamond|comic sans|lucida|consolas|segoe|trebuchet|impact|roboto|inter)\b/i;
/** 한글이 없는 글꼴이면 한글 부분에 쓸 글꼴을 맑은 고딕으로 정해 준다. */
export const asianFont = (f: string): string => (LATIN.test(f) ? DEFAULT_FONT : f);

function runKey(r: Run): string { return [r.font, r.size, r.color, r.alpha, r.bold, r.italic, r.underline, r.strike, r.pos, r.gap].join('|'); }
function paraKey(p: Para): string { return [p.align, p.bullet, p.indent, p.line].join('|'); }

function textXml(paras: Para[]): { sections: string; text: string } {
  // 글자 모양과 문단 모양은 쓰인 차례대로 한 줄씩 둔다. 번호를 되돌아가 다시 쓰면
  // libvisio(LibreOffice)가 글자 수를 잘못 세어 모양이 밀린다.
  const chars: string[] = [], pps: string[] = [];
  let body = '';
  let lastC = '', lastP = '';
  paras.forEach((p, i) => {
    const pk = paraKey(p);
    if (pk !== lastP) {
      const ix = pps.length;
      const ind = p.indent + (p.bullet ? 0.18 : 0);
      pps.push(`<Row IX='${ix}'>` + cell('IndFirst', p.bullet ? -0.18 : 0) + cell('IndLeft', ind) + cell('SpLine', String(-p.line)) + cell('SpBefore', '0') + cell('SpAfter', '0') +
        cell('HorzAlign', { left: '0', center: '1', right: '2', justify: '3' }[p.align]) + cell('Bullet', String(p.bullet)) + (p.bullet ? cell('BulletStr', '') + cell('BulletFont', '0') + cell('BulletFontSize', '-1') + cell('TextPosAfterBullet', '0') : '') + '</Row>');
      body += `<pp IX='${ix}'/>`; lastP = pk;
    }
    p.runs.forEach((r) => {
      const k = runKey(r);
      if (k !== lastC) {
        const ix = chars.length;
        const style = (r.bold ? 1 : 0) | (r.italic ? 2 : 0) | (r.underline ? 4 : 0);
        chars.push(`<Row IX='${ix}'>` + cell('Font', r.font) + cell('Color', r.color, `THEMEGUARD(${rgbF(r.color)})`) + cell('Style', String(style)) +
          cell('Pos', { normal: '0', sup: '1', sub: '2' }[r.pos]) + cell('Size', r.size, undefined, 'PT') + cell('Strikethru', r.strike ? '1' : '0') + (r.gap ? cell('Letterspace', r.gap, undefined, 'PT') : '') +
          cell('ColorTrans', 1 - r.alpha) + cell('AsianFont', asianFont(r.font)) + cell('ComplexScriptFont', r.font) + cell('LangID', 'ko-KR') + '</Row>');
        body += `<cp IX='${ix}'/>`; lastC = k;
      }
      body += esc(r.text.replace(/[\r\n]+/g, ' '));
    });
    if (i < paras.length) body += '\n';
  });
  return {
    sections: `<Section N='Character'>${chars.join('')}</Section><Section N='Paragraph'>${pps.join('')}</Section>`,
    text: `<Text>${body}</Text>`,
  };
}

function textFormatCells(t: TextBlock): string {
  const [l, tp, r, b] = t.margins;
  return cell('LeftMargin', l) + cell('RightMargin', r) + cell('TopMargin', tp) + cell('BottomMargin', b) +
    cell('VerticalAlign', { top: '0', middle: '1', bottom: '2' }[t.valign]) +
    (t.background ? cell('TextBkgnd', t.background, `THEMEGUARD(${rgbF(t.background)}+1)`) : '');
}

/** 도형 글자의 위치. 글자는 별도 상자가 아니라 도형 자신의 글상자에 들어간다. */
function textXform(t: TextBlock, w: number, h: number): string {
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.0051;
  let out = '';
  const rot = !!t.vertical;
  // 화면에서 보이는 글상자(회전 전)의 중심과 크기
  let bw = t.w, bh = t.h, cx = t.x + t.w / 2, top = t.y;
  let fw = '', fh = '', fx = '', fy = '', lx = '', ly = '';
  if (t.hside === 'center') {
    if (near(t.x, 0) && near(t.w, w)) { fw = 'Width*1'; fx = 'Width*0.5'; } else { fw = `Width*${num(r4(bw / w))}`; fx = `Width*${num(r4(cx / w))}`; }
    const need = t.measured.w * 1.1 + t.margins[0] + t.margins[2] + 0.04;
    if (!rot && !t.wrap && need > bw) { bw = need; fw = ''; }
  } else {
    bw = Math.max(0.2, t.wrap ? t.w : t.measured.w * 1.1 + t.margins[0] + t.margins[2] + 0.04);
    fw = '';
    if (t.hside === 'left') { cx = -bw / 2 - 0; lx = 'TxtWidth*1'; fx = 'Width*0'; } else { cx = w + bw / 2; lx = 'TxtWidth*0'; fx = 'Width*1'; }
  }
  if (t.vside === 'middle') {
    if (near(t.y, 0) && near(t.h, h)) { fh = 'Height*1'; fy = 'Height*0.5'; }
    else if (near(t.y, 0)) { fy = `Height-${num(r4(t.h / 2))}`; }
    else { fh = `Height*${num(r4(bh / h))}`; fy = `Height*${num(r4(1 - (top + bh / 2) / h))}`; }
  } else {
    bh = Math.max(0.1, t.measured.h + t.margins[1] + t.margins[3]);
    fh = 'TEXTHEIGHT(TheText,TxtWidth)';
    if (t.vside === 'bottom') { top = h; ly = 'TxtHeight*1'; fy = 'Height*0'; } else { top = -bh; ly = 'TxtHeight*0'; fy = 'Height*1'; }
  }
  const cy = h - (top + bh / 2);
  if (!rot && t.angle === 0 && fw === 'Width*1' && fh === 'Height*1') return ''; // 기본값(도형 전체)과 같다.
  const wv = rot ? bh : bw, hv = rot ? bw : bh;
  const locX = lx ? (lx.endsWith('*1') ? wv : 0) : wv / 2;
  const locY = ly ? (ly.endsWith('*1') ? hv : 0) : hv / 2;
  const pinX = lx ? (t.hside === 'left' ? 0 : w) : cx;
  const pinY = ly ? (t.vside === 'bottom' ? 0 : h) : cy;
  if (rot) { // 세로쓰기(90도 돌린 글자)는 가운데 기준으로 둔다.
    out += cell('TxtPinX', cx, `Width*${num(r4(cx / w))}`) + cell('TxtPinY', cy, `Height*${num(r4(cy / h))}`) + cell('TxtWidth', wv) + cell('TxtHeight', hv) +
      cell('TxtLocPinX', wv / 2, 'TxtWidth*0.5') + cell('TxtLocPinY', hv / 2, 'TxtHeight*0.5') + cell('TxtAngle', t.angle * Math.PI / 180);
    return out;
  }
  return cell('TxtPinX', pinX, fx || undefined) + cell('TxtPinY', pinY, fy || undefined) + cell('TxtWidth', bw, fw || undefined) + cell('TxtHeight', bh, fh || undefined) +
    cell('TxtLocPinX', locX, lx || 'TxtWidth*0.5') + cell('TxtLocPinY', locY, ly || 'TxtHeight*0.5') + cell('TxtAngle', t.angle * Math.PI / 180);
}

/**
 * 저장할 때의 색·글자 값을 적어 둔다. 다시 열 때 Visio에서 바뀐 값만 골라 반영하는 데 쓴다.
 * 읽는 쪽(renderer/importer.ts의 readSig)과 항목이 같아야 한다.
 */
export interface Sig { f?: string; l?: string; w?: number; p?: string; a?: string; t: string; c?: string; s?: number; b?: string; h?: string; k?: number }
function signature(n: VNode): Sig {
  const r = n.text?.paras[0]?.runs[0];
  const sig: Sig = { t: n.text ? n.text.paras.map((p) => p.runs.map((x) => x.text).join('')).join('\n') : '' };
  if (r) { sig.c = r.color; sig.s = Math.round(r.size * 1e4) / 1e4; sig.b = String((r.bold ? 1 : 0) | (r.italic ? 2 : 0) | (r.underline ? 4 : 0)); sig.h = { left: '0', center: '1', right: '2', justify: '3' }[n.text!.paras[0]!.align]; }
  let line: Line | null = null;
  if (n.kind === 'shape') {
    const vec = n.parts.filter((p) => !p.picture);
    const main = vec.find((p) => p.fill) ?? vec[0];
    if (main) {
      const k = n.parts.indexOf(main);
      if (n.parts.length > 1) sig.k = k;
      sig.f = main.fill ? main.fill.color : 'none'; line = main.line;
      sig.l = line ? line.color : 'none';
    }
  } else { line = n.line; sig.l = line.color; sig.a = `${n.begin.arrow},${n.end.arrow}`; }
  if (line) { sig.w = Math.round(line.weight * 1e5) / 1e5; sig.p = String(DASHES[line.dash]); }
  return sig;
}

/** 도형이나 쪽에 적은 데이터를 Visio의 도형 데이터로 쓴다. */
function propSection(props: Prop[]): string {
  if (!props.length) return '';
  return `<Section N='Property'>` + props.map((p, i) => `<Row N='Row_${i + 1}'>` + cell('Value', p.value, undefined, 'STR') + cell('Prompt', '') + cell('Label', p.name) +
    cell('Format', '') + cell('SortKey', '') + cell('Type', '0') + cell('Invisible', '0') + cell('Verify', '0') + cell('DataLinked', '0') + cell('LangID', 'ko-KR') +
    cell('Calendar', '0') + '</Row>').join('') + '</Section>';
}

function dataSections(n: VNode): string {
  let s = '';
  const users = Object.entries(n.user.ddStyle === undefined ? n.user : { ...n.user, ddSig: JSON.stringify(signature(n)) }).filter(([, v]) => v !== '');
  if (users.length) {
    s += `<Section N='User'>` + users.map(([k, v]) => `<Row N='${k}'>${cell('Value', v, undefined, 'STR')}${cell('Prompt', '')}</Row>`).join('') + '</Section>';
  }
  s += propSection(n.props);
  if (n.link) {
    s += `<Section N='Hyperlink'><Row N='Row_1'>` + cell('Description', n.link.description) + cell('Address', n.link.address) + cell('SubAddress', n.link.sub) +
      cell('ExtraInfo', '') + cell('Frame', '') + cell('NewWindow', '0') + cell('Default', '0') + cell('Invisible', '0') + cell('SortKey', '') + '</Row></Section>';
  }
  return s;
}

function connectionSection(pts: { x: number; y: number }[], w: number, h: number): string {
  if (!pts.length) return '';
  return `<Section N='Connection'>` + pts.map((p, i) => `<Row T='Connection' IX='${i}'>` + cell('X', p.x * w, `Width*${num(r4(p.x))}`) +
    cell('Y', (1 - p.y) * h, `Height*${num(r4(1 - p.y))}`) + cell('DirX', '0') + cell('DirY', '0') + cell('Type', '0') + cell('AutoGen', '0') + cell('Prompt', '') + '</Row>').join('') + '</Section>';
}

const SIDES = [{ x: 0.5, y: 0 }, { x: 1, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 0.5 }];
function pointIndex(ctx: PageCtx, id: string, p: { x: number; y: number }): number {
  let list = ctx.points.get(id);
  if (!list) { list = SIDES.map((q) => ({ ...q })); ctx.points.set(id, list); }
  let i = list.findIndex((q) => Math.abs(q.x - p.x) < 1e-4 && Math.abs(q.y - p.y) < 1e-4);
  if (i < 0) { i = list.length; list.push({ x: p.x, y: p.y }); }
  return i;
}

function xform(px: number, py: number, w: number, h: number, angle: number, f?: { px: string; py: string; w: string; h: string }): string {
  return cell('PinX', px, f?.px) + cell('PinY', py, f?.py) + cell('Width', w, f?.w) + cell('Height', h, f?.h) + cell('LocPinX', w / 2, 'Width*0.5') +
    cell('LocPinY', h / 2, 'Height*0.5') + cell('Angle', angle ? -angle * Math.PI / 180 : 0) + cell('FlipX', '0') + cell('FlipY', '0');
}

function addMedia(ctx: PageCtx, bytes: Uint8Array, ext: string): string {
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i]!, 16777619);
  const key = `${ext}:${bytes.length}:${h >>> 0}`;
  let name = ctx.pkg.mediaKeys.get(key);
  if (!name) {
    name = `image${ctx.pkg.media.length + 1}.${ext}`;
    ctx.pkg.media.push({ name, bytes }); ctx.pkg.mediaKeys.set(key, name); ctx.pkg.exts.add(ext);
  }
  const target = `../media/${name}`;
  const old = ctx.rels.find((r) => r.target === target);
  if (old) return old.id;
  const id = `rId${ctx.rels.length + 2}`; // rId1은 마스터 자리
  ctx.rels.push({ id, type: REL.image, target });
  return id;
}

/** 그림 조각: 같은 좌표 상자를 쓰되 실제로 그려진 영역만큼만 상자를 잡는다. */
export function partBox(p: Part): { x: number; y: number; w: number; h: number } {
  if (p.picture) return { x: p.picture.x, y: p.picture.y, w: p.picture.w, h: p.picture.h };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number): void => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const g of p.geos) for (const c of g.cmds) {
    if (c.t === 'E') { add(c.x, c.y); add(c.x + c.w, c.y + c.h); } else if (c.t !== 'Z') {
      add(c.x, c.y); if (c.t === 'Q' || c.t === 'C') add(c.x1, c.y1); if (c.t === 'C') add(c.x2, c.y2);
    }
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function rebase(cmds: Cmd[], b: { x: number; y: number; w: number; h: number }): Cmd[] {
  const X = (v: number): number => (v - b.x) / b.w, Y = (v: number): number => (v - b.y) / b.h;
  return cmds.map((c): Cmd => {
    switch (c.t) {
      case 'M': case 'L': return { t: c.t, x: X(c.x), y: Y(c.y) };
      case 'Q': return { t: 'Q', x1: X(c.x1), y1: Y(c.y1), x: X(c.x), y: Y(c.y) };
      case 'C': return { t: 'C', x1: X(c.x1), y1: Y(c.y1), x2: X(c.x2), y2: Y(c.y2), x: X(c.x), y: Y(c.y) };
      case 'E': return { t: 'E', x: X(c.x), y: Y(c.y), w: c.w / b.w, h: c.h / b.h };
      case 'Z': return c;
    }
  });
}

function partShape(ctx: PageCtx, p: Part, gid: number, gw: number, gh: number, shadow: Shadow | null): string {
  const id = ctx.nextId++;
  const b = partBox(p);
  // 가로나 세로가 0인 선도 상자 크기를 갖게 한다.
  const min = 0.004;
  if (b.w * gw < min) { const d = min / gw; b.x -= (d - b.w) / 2; b.w = d; }
  if (b.h * gh < min) { const d = min / gh; b.y -= (d - b.h) / 2; b.h = d; }
  const w = b.w * gw, h = b.h * gh;
  const kx = r4(b.x + b.w / 2), ky = r4(1 - (b.y + b.h / 2));
  const S = `Sheet.${gid}!`;
  const x = xform((b.x + b.w / 2) * gw, (1 - (b.y + b.h / 2)) * gh, w, h, 0,
    { px: `${S}Width*${num(kx)}`, py: `${S}Height*${num(ky)}`, w: `${S}Width*${num(r4(b.w))}`, h: `${S}Height*${num(r4(b.h))}` });
  const common = x + cell('ResizeMode', '0') + cell('ObjType', '4');
  if (p.picture) {
    return `<Shape ID='${id}' Type='Foreign' LineStyle='2' FillStyle='2' TextStyle='2'>` + common + pictureCells(w, h) + cell('LinePattern', '0') + cell('FillPattern', '0') +
      foreignData(ctx, p) + '</Shape>';
  }
  const geo = geometrySections(p.geos.map((g) => ({ ...g, cmds: rebase(g.cmds, b) })), w, h);
  return `<Shape ID='${id}' Type='Shape' LineStyle='3' FillStyle='3' TextStyle='3'>` + common + lineCells(p.line, p.rounding) + fillCells(p.fill) + shadowCells(shadow) + geo + '</Shape>';
}
const pictureCells = (w: number, h: number): string =>
  cell('ImgOffsetX', '0', 'ImgWidth*0') + cell('ImgOffsetY', '0', 'ImgHeight*0') + cell('ImgWidth', w, 'Width*1') + cell('ImgHeight', h, 'Height*1');
function foreignData(ctx: PageCtx, p: Part): string {
  const pic = p.picture!;
  const comp = pic.ext === 'bmp' ? '' : ` CompressionType='${pic.ext.toUpperCase()}'`;
  return `<ForeignData ForeignType='Bitmap'${comp}><Rel r:id='${addMedia(ctx, pic.bytes, pic.ext)}'/></ForeignData>`;
}

function shapeXml(ctx: PageCtx, s: VShape, parentH: number): string {
  const id = ctx.ids.get(s.id)!;
  const w = Math.max(s.w, 0.01), h = Math.max(s.h, 0.01);
  const full = s.parts.length === 1 && s.parts[0]!.picture && Math.abs(s.parts[0]!.picture.w - 1) < 0.01 && Math.abs(s.parts[0]!.picture.h - 1) < 0.01;
  const single = s.parts.length === 0 || (s.parts.length === 1 && (!s.parts[0]!.picture || full));
  const group = s.children.length > 0 || !single;
  const type = full && !s.children.length ? 'Foreign' : group ? 'Group' : 'Shape';
  const own = type === 'Foreign' ? null : single ? s.parts[0] ?? null : null;
  const inner: string[] = [];
  if (group && !own) for (const p of s.parts) inner.push(partShape(ctx, p, id, w, h, s.shadow));
  for (const c of s.children) inner.push(nodeXml(ctx, c, h));

  let x = `<Shape ID='${id}' Type='${type}' LineStyle='3' FillStyle='3' TextStyle='3'>`;
  x += xform(s.x + w / 2, parentH - (s.y + h / 2), w, h, s.angle) + cell('ResizeMode', '0');
  x += cell('ObjType', s.container ? '8' : '1');
  if (s.layers.length) x += cell('LayerMember', s.layers.join(';'));
  if (s.tooltip) x += cell('Comment', s.tooltip);
  if (group) x += cell('SelectMode', '1') + cell('DisplayMode', s.children.length ? '1' : '2') + cell('IsDropTarget', s.container ? '1' : '0');
  if (type === 'Foreign') x += pictureCells(w, h);
  x += own ? lineCells(own.line, own.rounding) + fillCells(own.fill) + shadowCells(s.shadow) : cell('LinePattern', '0') + cell('FillPattern', '0') + cell('ShdwPattern', '0');
  const tx = s.text ? textXml(s.text.paras) : null;
  if (s.text) x += textXform(s.text, w, h) + textFormatCells(s.text);
  x += dataSections(s) + connectionSection(ctx.points.get(s.id) ?? SIDES, w, h);
  if (tx) x += tx.sections;
  if (own) x += geometrySections(own.geos, w, h);
  else if (type === 'Shape') {
    // 글자만 있는 도형도 고르기 쉽도록 보이지 않는 사각형 윤곽을 준다.
    x += geometrySections([{ fill: false, line: false, cmds: [{ t: 'M', x: 0, y: 0 }, { t: 'L', x: 1, y: 0 }, { t: 'L', x: 1, y: 1 }, { t: 'L', x: 0, y: 1 }, { t: 'Z' }] }]);
  }
  if (tx) x += tx.text;
  if (type === 'Foreign') x += foreignData(ctx, s.parts[0]!);
  if (inner.length) x += `<Shapes>${inner.join('')}</Shapes>`;
  return x + '</Shape>';
}

/** Visio의 선 뛰어넘기 모양 번호(반원, 끊김, 삼각형) */
const JUMP = { arc: '1', gap: '2', sharp: '4' };
const ROUTE: Record<VConnector['route'], [string, string]> = { orthogonal: ['1', '1'], straight: ['16', '1'], curved: ['1', '2'], free: ['2', '1'] };

function connectorXml(ctx: PageCtx, c: VConnector, pageH: number): string {
  const id = ctx.ids.get(c.id)!;
  const b = { x: c.begin.x, y: pageH - c.begin.y }, e = { x: c.end.x, y: pageH - c.end.y };
  const dx = e.x - b.x, dy = e.y - b.y;
  const D = 0.1968503937007874;
  const thinW = Math.abs(dx) < 1e-4, thinH = Math.abs(dy) < 1e-4;
  const w = thinW ? D : dx, h = thinH ? D : dy;
  const ox = thinW ? D / 2 : 0, oy = thinH ? D / 2 : 0;
  const lx = (x: number): number => x - b.x + ox, ly = (y: number): number => pageH - y - b.y + oy;
  const glued = (end: End, which: 'Begin' | 'End'): { fx: string; fy: string; trig: string } => {
    const tid = end.shape ? ctx.ids.get(end.shape) : undefined;
    if (tid === undefined) return { fx: '', fy: '', trig: '' };
    const from = which === 'Begin' ? `FromCell='BeginX' FromPart='9'` : `FromCell='EndX' FromPart='12'`;
    const trig = cell(which === 'Begin' ? 'BegTrigger' : 'EndTrigger', '2', `_XFTRIGGER(Sheet.${tid}!EventXFMod)`);
    if (end.at) {
      const i = pointIndex(ctx, end.shape!, end.at);
      ctx.connects.push(`<Connect FromSheet='${id}' ${from} ToSheet='${tid}' ToCell='Connections.X${i + 1}' ToPart='${100 + i}'/>`);
      const f = `PAR(PNT(Sheet.${tid}!Connections.X${i + 1},Sheet.${tid}!Connections.Y${i + 1}))`;
      return { fx: f, fy: f, trig };
    }
    ctx.connects.push(`<Connect FromSheet='${id}' ${from} ToSheet='${tid}' ToCell='PinX' ToPart='3'/>`);
    const f = which === 'Begin' ? '_WALKGLUE(BegTrigger,EndTrigger,WalkPreference)' : '_WALKGLUE(EndTrigger,BegTrigger,WalkPreference)';
    return { fx: f, fy: f, trig };
  };
  const gb = glued(c.begin, 'Begin'), ge = glued(c.end, 'End');
  let x = `<Shape ID='${id}' NameU='Dynamic connector.${id}' Name='Dynamic connector.${id}' Type='Shape' Master='${CONNECTOR_MASTER}'>`;
  x += cell('PinX', (b.x + e.x) / 2, 'Inh') + cell('PinY', (b.y + e.y) / 2, 'Inh');
  x += cell('Width', w, thinW ? 'GUARD(0.19685039370079DL)' : 'GUARD(EndX-BeginX)') + cell('Height', h, thinH ? 'GUARD(0.19685039370079DL)' : 'GUARD(EndY-BeginY)');
  x += cell('LocPinX', w / 2, 'Inh') + cell('LocPinY', h / 2, 'Inh');
  x += cell('BeginX', b.x, gb.fx || undefined) + cell('BeginY', b.y, gb.fy || undefined) + cell('EndX', e.x, ge.fx || undefined) + cell('EndY', e.y, ge.fy || undefined);
  if (c.layers.length) x += cell('LayerMember', c.layers.join(';'));
  if (c.tooltip) x += cell('Comment', c.tooltip);
  x += gb.trig + ge.trig;
  // 0: 도형을 옮기면 다시 길을 찾음, 2: 사용자가 정한 꺾임을 지킴
  x += cell('ShapeRouteStyle', ROUTE[c.route][0]) + cell('ConFixedCode', c.fixed ? '2' : '0') + cell('ConLineRouteExt', ROUTE[c.route][1]) + (c.jump ? cell('ConLineJumpCode', '2') + cell('ConLineJumpStyle', JUMP[c.jump]) : cell('ConLineJumpCode', '1'));
  x += lineCells(c.line, c.rounding);
  x += cell('BeginArrow', String(c.begin.arrow)) + cell('EndArrow', String(c.end.arrow)) + cell('BeginArrowSize', String(c.begin.arrowSize)) + cell('EndArrowSize', String(c.end.arrowSize));
  const t = c.text;
  const tcx = t ? lx(t.x + t.w / 2) : lx((c.begin.x + c.end.x) / 2), tcy = t ? ly(t.y + t.h / 2) : ly((c.begin.y + c.end.y) / 2);
  x += cell('TxtPinX', tcx, 'Inh') + cell('TxtPinY', tcy, 'Inh');
  if (t) {
    x += cell('TxtWidth', Math.max(t.w, 0.05), 'Inh') + cell('TxtHeight', Math.max(t.h, 0.05), 'Inh') + cell('TxtLocPinX', Math.max(t.w, 0.05) / 2, 'Inh') +
      cell('TxtLocPinY', Math.max(t.h, 0.05) / 2, 'Inh') + textFormatCells(t);
    if (t.angle) x += cell('TxtAngle', t.angle * Math.PI / 180);
  }
  x += dataSections(c);
  x += `<Section N='Control'><Row N='TextPosition'>` + cell('X', tcx) + cell('Y', tcy) + cell('XDyn', tcx, 'Inh') + cell('YDyn', tcy, 'Inh') + '</Row></Section>';
  const tx = t ? textXml(t.paras) : null;
  if (tx) x += tx.sections;
  x += `<Section N='Geometry' IX='0'>`;
  let ix = 1;
  let prev = { x: 0, y: 0 };
  for (const p of c.path) {
    if (p.t === 'Z' || p.t === 'E') continue;
    const X = lx(p.x), Y = ly(p.y);
    if (p.t === 'M') x += `<Row T='MoveTo' IX='${ix++}'>${cell('X', X)}${cell('Y', Y)}</Row>`;
    else if (p.t === 'L') x += `<Row T='LineTo' IX='${ix++}'>${cell('X', X)}${cell('Y', Y)}</Row>`;
    else {
      let x1: number, y1: number, x2: number, y2: number;
      if (p.t === 'Q') {
        const qx = lx(p.x1), qy = ly(p.y1);
        x1 = prev.x + 2 / 3 * (qx - prev.x); y1 = prev.y + 2 / 3 * (qy - prev.y); x2 = X + 2 / 3 * (qx - X); y2 = Y + 2 / 3 * (qy - Y);
      } else { x1 = lx(p.x1); y1 = ly(p.y1); x2 = lx(p.x2); y2 = ly(p.y2); }
      const nurbs = `NURBS(1, 3, 1, 1, ${num(x1)},${num(y1)},0,1, ${num(x2)},${num(y2)},0,1)`;
      x += `<Row T='NURBSTo' IX='${ix++}'>${cell('X', X)}${cell('Y', Y)}${cell('A', '0')}${cell('B', '1')}${cell('C', '0')}${cell('D', '1')}${cell('E', nurbs, nurbs, 'NURBS')}</Row>`;
    }
    prev = { x: X, y: Y };
  }
  for (; ix <= 3; ix++) x += `<Row T='LineTo' IX='${ix}' Del='1'/>`; // 마스터에 있는 남는 점은 지운다.
  x += '</Section>';
  if (tx) x += tx.text;
  return x + '</Shape>';
}

function nodeXml(ctx: PageCtx, n: VNode, parentH: number): string {
  return n.kind === 'shape' ? shapeXml(ctx, n, parentH) : connectorXml(ctx, n, parentH);
}

function writePage(pkg: Pkg, page: VPage): { xml: string; rels: string; connectors: boolean } {
  const ctx: PageCtx = { pkg, nextId: FIRST_ID, ids: new Map(), points: new Map(), shapes: new Map(), rels: [], connects: [] };
  let connectors = false;
  const conns: VConnector[] = [];
  const visit = (n: VNode): void => {
    ctx.ids.set(n.id, ctx.nextId++);
    if (n.kind === 'shape') { ctx.shapes.set(n.id, n); n.children.forEach(visit); } else { conns.push(n); connectors = true; }
  };
  page.nodes.forEach(visit);
  // 도형을 쓰기 전에 어떤 연결점이 필요한지 모아 둔다.
  for (const c of conns) for (const e of [c.begin, c.end]) if (e.shape && e.at && ctx.ids.has(e.shape)) pointIndex(ctx, e.shape, e.at);
  let body = '';
  if (page.background) {
    const id = ctx.nextId++;
    body += `<Shape ID='${id}' Type='Shape' LineStyle='3' FillStyle='3' TextStyle='3'>` + xform(page.w / 2, page.h / 2, page.w, page.h, 0) + cell('ObjType', '4') +
      cell('LockMoveX', '1') + cell('LockMoveY', '1') + cell('LockSelect', '1') + lineCells(null, 0) + fillCells({ color: page.background, alpha: 1 }) +
      `<Section N='User'><Row N='ddPageBackground'>${cell('Value', page.background, undefined, 'STR')}${cell('Prompt', '')}</Row></Section>` +
      geometrySections([{ fill: true, line: false, cmds: [{ t: 'M', x: 0, y: 0 }, { t: 'L', x: 1, y: 0 }, { t: 'L', x: 1, y: 1 }, { t: 'L', x: 0, y: 1 }, { t: 'Z' }] }]) + '</Shape>';
  }
  for (const n of page.nodes) body += nodeXml(ctx, n, page.h);
  for (const g of page.guides) {
    const id = ctx.nextId++, v = g.dir === 'v';
    body += `<Shape ID='${id}' NameU='Guide.${id}' Name='Guide.${id}' Type='Guide' LineStyle='4' FillStyle='4' TextStyle='4'>` + cell('PinX', v ? g.at : 0) + cell('PinY', v ? 0 : page.h - g.at) +
      cell('Width', 0) + cell('Height', 0) + cell('LocPinX', 0) + cell('LocPinY', 0) + cell('Angle', v ? Math.PI / 2 : 0) + '</Shape>';
  }
  const xml = HEAD + `<PageContents ${NS}>` + (body ? `<Shapes>${body}</Shapes>` : '') + (ctx.connects.length ? `<Connects>${ctx.connects.join('')}</Connects>` : '') + '</PageContents>';
  const rl = [...ctx.rels];
  if (connectors) rl.unshift({ id: 'rId1', type: REL.visio('master'), target: '../masters/master1.xml' });
  return { xml, rels: rl.length ? rels(rl) : '', connectors };
}

function pageEntry(p: VPage, i: number): string {
  let s = `<Page ID='${i}' NameU='${attr(p.name)}' IsCustomNameU='1' Name='${attr(p.name)}' IsCustomName='1'>` +
    `<PageSheet LineStyle='0' FillStyle='0' TextStyle='0'>` + pageCells(p.w, p.h, '3') + cell('PrintPageOrientation', p.landscape ? '2' : '1') + cell('LineJumpCode', '0');
  const users = Object.entries(p.user);
  if (users.length) s += `<Section N='User'>` + users.map(([k, v]) => `<Row N='${k}'>${cell('Value', v, undefined, 'STR')}${cell('Prompt', '')}</Row>`).join('') + '</Section>';
  s += propSection(p.props);
  if (p.layers.length) {
    s += `<Section N='Layer'>` + p.layers.map((l, k) => `<Row IX='${k}'>` + cell('Name', l.name) + cell('Color', '255') + cell('Status', '0') + cell('Visible', l.visible ? '1' : '0') +
      cell('Print', l.visible ? '1' : '0') + cell('Active', '0') + cell('Lock', l.locked ? '1' : '0') + cell('Snap', '1') + cell('Glue', '1') + cell('NameUniv', l.name) + cell('ColorTrans', '0') + '</Row>').join('') + '</Section>';
  }
  return s + `</PageSheet><Rel r:id='rId${i + 1}'/></Page>`;
}

/** Visio 쪽 이름은 31자까지이고 서로 달라야 한다. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n, i) => {
    const base = (n.trim() || `페이지-${i + 1}`).replace(/[\r\n\t]+/g, ' ').slice(0, 31);
    let out = base;
    for (let k = 2; used.has(out.toLowerCase()); k++) { const suf = ` (${k})`; out = base.slice(0, 31 - suf.length) + suf; }
    used.add(out.toLowerCase());
    return out;
  });
}

export function writeVsdx(doc: VDoc, now: Date = new Date()): Uint8Array {
  const pkg: Pkg = { media: [], exts: new Set(), mediaKeys: new Map() };
  const names = uniqueNames(doc.pages.map((p) => p.name));
  const pages = doc.pages.map((p, i) => ({ ...p, name: names[i]! }));
  const files: Record<string, string | Uint8Array> = {};
  let masters = false;
  pages.forEach((p, i) => {
    const r = writePage(pkg, p);
    files[`visio/pages/page${i + 1}.xml`] = r.xml;
    if (r.rels) files[`visio/pages/_rels/page${i + 1}.xml.rels`] = r.rels;
    masters ||= r.connectors;
  });
  const when = now.toISOString().replace(/\.\d+Z$/, 'Z');
  const out: Record<string, string | Uint8Array> = {
    '[Content_Types].xml': contentTypes(pages.length, pkg.exts, masters),
    '_rels/.rels': rels([{ id: 'rId1', type: REL.visio('document'), target: 'visio/document.xml' }, { id: 'rId2', type: REL.core, target: 'docProps/core.xml' }, { id: 'rId3', type: REL.app, target: 'docProps/app.xml' }]),
    'docProps/app.xml': appXml(names), 'docProps/core.xml': coreXml(doc.title, doc.creator, when),
    'visio/document.xml': documentXml(0),
    'visio/_rels/document.xml.rels': rels([...(masters ? [{ id: 'rId1', type: REL.visio('masters'), target: 'masters/masters.xml' }] : []), { id: 'rId2', type: REL.visio('pages'), target: 'pages/pages.xml' }]),
    'visio/pages/pages.xml': HEAD + `<Pages ${NS}>${pages.map(pageEntry).join('')}</Pages>`,
    'visio/pages/_rels/pages.xml.rels': rels(pages.map((_p, i) => ({ id: `rId${i + 1}`, type: REL.visio('page'), target: `page${i + 1}.xml` }))),
    ...files,
  };
  if (masters) {
    out['visio/masters/masters.xml'] = mastersXml();
    out['visio/masters/_rels/masters.xml.rels'] = rels([{ id: 'rId1', type: REL.visio('master'), target: 'master1.xml' }]);
    out['visio/masters/master1.xml'] = connectorMasterXml();
  }
  for (const m of pkg.media) out[`visio/media/${m.name}`] = m.bytes;
  const z: Zippable = {};
  for (const [k, v] of Object.entries(out)) z[k] = [typeof v === 'string' ? strToU8(v) : v, { level: 6, mtime: now }];
  return zipSync(z);
}
