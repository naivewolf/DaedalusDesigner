// 중간 모델(VDoc)을 PowerPoint가 읽는 .pptx 파일로 쓴다. 페이지 하나가 슬라이드 하나이고, 도형과 글자는 PowerPoint에서 고칠 수 있다.
import { zipSync, strToU8, type Zippable } from 'fflate';
import type { Cmd, Dash, Fill, Geo, Line, Link, Part, Shadow, TextBlock, VConnector, VDoc, VNode, VPage, VShape } from '../vsdx/model.ts';
import { coreXml, REL, rels } from '../vsdx/parts.ts';
import { asianFont, partBox } from '../vsdx/writer.ts';
import { attr, esc } from '../vsdx/xml.ts';
import { layoutXml, masterXml, NS, themeXml, XMLH } from './parts.ts';

const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const CT = 'application/vnd.openxmlformats-officedocument.';
const DASHES: Record<Dash, string> = { solid: 'solid', dash: 'dash', dot: 'sysDot', dashdot: 'dashDot', dashdotdot: 'sysDashDotDot', longdash: 'lgDash' };
/** model의 화살표 번호 중 PowerPoint 선 끝 모양으로 나타낼 수 있는 것. 나머지는 그려진 모양을 그대로 옮긴다. */
const ARROWS: Record<number, string> = { 0: 'none', 2: 'triangle', 5: 'stealth', 10: 'oval', 11: 'diamond', 12: 'arrow', 13: 'triangle' };
const ARROW_SIZES = ['sm', 'med', 'med', 'lg', 'lg'];

interface Box { x: number; y: number; w: number; h: number }
interface Ctx {
  /** 페이지 인치 → 슬라이드 EMU 배율과 옮긴 거리 */
  k: number; dx: number; dy: number;
  nextId: number; hidden: boolean;
  rels: { id: string; type: string; target: string; external?: boolean }[];
  media: Map<Uint8Array, string>; pageIndex: Map<string, number>;
}
/** 도형을 이루는 요소. centered: 도형과 중심이 같아서 묶지 않고 바로 돌릴 수 있다. */
interface El { centered: boolean; xml: (rot: number) => string }

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.0051;
const pct = (v: number): number => Math.round(v * 100000);
const deg = (v: number): number => Math.round((((v % 360) + 360) % 360) * 60000);

function xfrm(ctx: Ctx, b: Box, rot = 0, flip = '', group = false): string {
  const at = `x="${Math.round(b.x * ctx.k + ctx.dx)}" y="${Math.round(b.y * ctx.k + ctx.dy)}"`, size = `cx="${Math.round(b.w * ctx.k)}" cy="${Math.round(b.h * ctx.k)}"`;
  return `<a:xfrm${rot ? ` rot="${deg(rot)}"` : ''}${flip}><a:off ${at}/><a:ext ${size}/>${group ? `<a:chOff ${at}/><a:chExt ${size}/>` : ''}</a:xfrm>`;
}
function addRel(ctx: Ctx, type: string, target: string, external = false): string {
  const old = ctx.rels.find((r) => r.type === type && r.target === target);
  if (old) return old.id;
  const id = `rId${ctx.rels.length + 1}`;
  ctx.rels.push({ id, type, target, ...(external ? { external } : {}) });
  return id;
}
function nv(ctx: Ctx, name: string, link: Link | null): string {
  let click = '';
  if (link?.address) click = `<a:hlinkClick r:id="${addRel(ctx, OFFICE + 'hyperlink', URL.canParse(link.address) ? new URL(link.address).href : encodeURI(link.address.toWellFormed()), true)}"/>`;
  else if (link && ctx.pageIndex.has(link.sub)) click = `<a:hlinkClick r:id="${addRel(ctx, OFFICE + 'slide', `slide${ctx.pageIndex.get(link.sub)! + 1}.xml`)}" action="ppaction://hlinksldjump"/>`;
  const id = ctx.nextId++;
  return `<p:cNvPr id="${id}" name="${name} ${id}"${ctx.hidden ? ' hidden="1"' : ''}>${click}</p:cNvPr>`;
}

const solid = (color: string, alpha: number): string => `<a:solidFill>${rgb(color, alpha)}</a:solidFill>`;
const rgb = (color: string, alpha: number): string => `<a:srgbClr val="${color.slice(1).toUpperCase()}">${alpha < 0.999 ? `<a:alpha val="${pct(alpha)}"/>` : ''}</a:srgbClr>`;
function fillXml(f: Fill | null): string {
  if (!f) return '<a:noFill/>';
  const g = f.gradient;
  if (!g) return solid(f.color, f.alpha);
  const dir = g.dir === 'radial' ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>' : `<a:lin ang="${{ east: 0, south: 90, west: 180, north: 270 }[g.dir] * 60000}" scaled="0"/>`;
  return `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0">${rgb(f.color, f.alpha)}</a:gs><a:gs pos="100000">${rgb(g.color, f.alpha)}</a:gs></a:gsLst>${dir}</a:gradFill>`;
}
function lineXml(ctx: Ctx, l: Line | null, ends = ''): string {
  if (!l) return '<a:ln><a:noFill/></a:ln>';
  return `<a:ln w="${Math.round(l.weight * ctx.k)}" cap="${l.round ? 'rnd' : 'flat'}">${solid(l.color, l.alpha)}<a:prstDash val="${DASHES[l.dash]}"/>${l.round ? '<a:round/>' : '<a:miter lim="800000"/>'}${ends}</a:ln>`;
}
function shadowXml(ctx: Ctx, s: Shadow | null): string {
  if (!s) return '';
  return `<a:effectLst><a:outerShdw blurRad="${Math.round((s.blur ?? 0.03) * ctx.k)}" dist="${Math.round(Math.hypot(s.dx, s.dy) * ctx.k)}" dir="${deg(Math.atan2(s.dy, s.dx) * 180 / Math.PI)}" algn="ctr" rotWithShape="0">${rgb(s.color, s.alpha)}</a:outerShdw></a:effectLst>`;
}

const isQuad = (c: Cmd[]): boolean => c.length === 5 && c[0]!.t === 'M' && c[4]!.t === 'Z' && c.slice(1, 4).every((x) => x.t === 'L');
/** 상자 전체를 채우는 똑바른 사각형 */
const isFullRect = (g: Geo): boolean => isQuad(g.cmds) && [[0, 0], [1, 0], [1, 1], [0, 1]].every(([x, y], i) => { const c = g.cmds[i] as { x: number; y: number }; return near(c.x, x!) && near(c.y, y!); });

/** 상자 b(도형 안의 비율)를 기준으로 한 윤곽. W, H는 비율 1에 해당하는 EMU, round는 모서리 반지름(EMU). */
function pathsXml(geos: Geo[], b: Box, W: number, H: number, round: number): string {
  const X = (v: number): number => Math.round((v - b.x) * W), Y = (v: number): number => Math.round((v - b.y) * H);
  const pt = (x: number, y: number): string => `<a:pt x="${X(x)}" y="${Y(y)}"/>`;
  const raw = (p: { x: number; y: number }): string => `<a:pt x="${Math.round(p.x)}" y="${Math.round(p.y)}"/>`;
  return geos.map((g) => {
    let s = '';
    if (round > 0 && isQuad(g.cmds)) {
      const q = g.cmds.slice(0, 4).map((c) => ({ x: X((c as { x: number }).x), y: Y((c as { y: number }).y) }));
      const toward = (a: { x: number; y: number }, c: { x: number; y: number }, d: number) => { const n = Math.hypot(c.x - a.x, c.y - a.y) || 1, t = Math.min(d, n / 2) / n; return { x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t }; };
      q.forEach((p, i) => {
        const prev = q[(i + 3) % 4]!, next = q[(i + 1) % 4]!;
        s += (i ? `<a:lnTo>${raw(toward(p, prev, round))}</a:lnTo>` : `<a:moveTo>${raw(toward(p, prev, round))}</a:moveTo>`) +
          `<a:cubicBezTo>${raw(toward(p, prev, round * 0.4477))}${raw(toward(p, next, round * 0.4477))}${raw(toward(p, next, round))}</a:cubicBezTo>`;
      });
      s += '<a:close/>';
    } else for (const c of g.cmds) {
      switch (c.t) {
        case 'M': s += `<a:moveTo>${pt(c.x, c.y)}</a:moveTo>`; break;
        case 'L': s += `<a:lnTo>${pt(c.x, c.y)}</a:lnTo>`; break;
        case 'Q': s += `<a:quadBezTo>${pt(c.x1, c.y1)}${pt(c.x, c.y)}</a:quadBezTo>`; break;
        case 'C': s += `<a:cubicBezTo>${pt(c.x1, c.y1)}${pt(c.x2, c.y2)}${pt(c.x, c.y)}</a:cubicBezTo>`; break;
        case 'E': s += `<a:moveTo>${pt(c.x, c.y + c.h / 2)}</a:moveTo><a:arcTo wR="${Math.round(c.w / 2 * W)}" hR="${Math.round(c.h / 2 * H)}" stAng="10800000" swAng="21600000"/><a:close/>`; break;
        case 'Z': s += '<a:close/>'; break;
      }
    }
    return `<a:path w="${Math.round(b.w * W)}" h="${Math.round(b.h * H)}"${g.fill ? '' : ' fill="none"'}${g.line ? '' : ' stroke="0"'}>${s}</a:path>`;
  }).join('');
}
const custom = (paths: string): string => `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>${paths}</a:pathLst></a:custGeom>`;

function bodyXml(ctx: Ctx, t: TextBlock, inset = 0): string {
  const pt = (inch: number): number => Math.round(inch * ctx.k / 127); // 1/100 포인트
  const [l, tp, r, b] = t.margins.map((m) => Math.round(Math.max(0, m - inset) * ctx.k));
  const paras = t.paras.map((p) => {
    const mar = p.indent + (p.bullet ? 0.18 : 0);
    let first = '';
    const runs = p.runs.map((x) => {
      const props = (tag: string): string => `<a:${tag} lang="ko-KR" sz="${Math.min(400000, Math.max(100, pt(x.size)))}" b="${x.bold ? 1 : 0}" i="${x.italic ? 1 : 0}"${x.underline ? ' u="sng"' : ''}${x.strike ? ' strike="sngStrike"' : ''}` +
        `${x.pos === 'normal' ? '' : ` baseline="${x.pos === 'sup' ? 30000 : -25000}"`}${x.gap ? ` spc="${pt(x.gap)}"` : ''}>${solid(x.color, x.alpha)}${t.background ? `<a:highlight>${rgb(t.background, 1)}</a:highlight>` : ''}` +
        `<a:latin typeface="${attr(x.font)}"/><a:ea typeface="${attr(asianFont(x.font))}"/></a:${tag}>`;
      first ||= props('endParaRPr');
      return x.text ? `<a:r>${props('rPr')}<a:t>${esc(x.text.replace(/[\r\n]+/g, ' '))}</a:t></a:r>` : '';
    }).join('');
    const size = Math.max(...p.runs.map((x) => x.size));
    return `<a:p><a:pPr marL="${Math.round(mar * ctx.k)}" indent="${p.bullet ? Math.round(-0.18 * ctx.k) : 0}" algn="${{ left: 'l', center: 'ctr', right: 'r', justify: 'just' }[p.align]}">` +
      `<a:lnSpc><a:spcPts val="${Math.min(158400, pt(size * p.line))}"/></a:lnSpc>${p.bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr>${runs}${first}</a:p>`;
  }).join('');
  return `<p:txBody><a:bodyPr wrap="${t.wrap ? 'square' : 'none'}" lIns="${l}" tIns="${tp}" rIns="${r}" bIns="${b}" rtlCol="0" anchor="${{ top: 't', middle: 'ctr', bottom: 'b' }[t.valign]}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody>`;
}

/** 따로 놓는 글상자. box는 글자가 딸린 도형(페이지 좌표). */
function textEl(ctx: Ctx, t: TextBlock, box: Box, link: Link | null): El {
  let { x, y, w, h } = t;
  if (t.hside !== 'center') { w = Math.max(0.2, t.wrap ? t.w : t.measured.w * 1.1 + t.margins[0] + t.margins[2] + 0.04); x = t.hside === 'left' ? -w : box.w; }
  if (t.vside !== 'middle') { h = Math.max(0.1, t.measured.h + t.margins[1] + t.margins[3]); y = t.vside === 'top' ? -h : box.h; }
  let cx = x + w / 2, cy = y + h / 2;
  if (t.angle && (t.hside !== 'center' || t.vside !== 'middle')) { // 도형 바깥 글자는 도형에 닿은 쪽을 축으로 돈다.
    const px = t.hside === 'left' ? 0 : t.hside === 'right' ? box.w : cx, py = t.vside === 'top' ? 0 : t.vside === 'bottom' ? box.h : cy;
    const a = -t.angle * Math.PI / 180, vx = cx - px, vy = cy - py;
    cx = px + vx * Math.cos(a) - vy * Math.sin(a); cy = py + vx * Math.sin(a) + vy * Math.cos(a);
  }
  if (t.vertical) [w, h] = [h, w];
  const b = { x: box.x + cx - w / 2, y: box.y + cy - h / 2, w, h };
  return {
    centered: near(cx, box.w / 2) && near(cy, box.h / 2),
    xml: (rot) => `<p:sp><p:nvSpPr>${nv(ctx, '글자', link)}<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(ctx, b, rot - t.angle)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>${bodyXml(ctx, t)}</p:sp>`,
  };
}

function partEl(ctx: Ctx, p: Part, box: Box, shadow: Shadow | null, link: Link | null, text: TextBlock | null): El {
  const b = partBox(p);
  const at = { x: box.x + b.x * box.w, y: box.y + b.y * box.h, w: b.w * box.w, h: b.h * box.h };
  const centered = near(b.x + b.w / 2, 0.5) && near(b.y + b.h / 2, 0.5);
  if (p.picture) {
    const { bytes, ext } = p.picture;
    let name = ctx.media.get(bytes);
    if (!name) { name = `image${ctx.media.size + 1}.${ext}`; ctx.media.set(bytes, name); }
    const id = addRel(ctx, REL.image, `../media/${name}`);
    return { centered, xml: (rot) => `<p:pic><p:nvPicPr>${nv(ctx, '그림', link)}<p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(ctx, at, rot)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${shadowXml(ctx, shadow)}</p:spPr></p:pic>` };
  }
  const rect = p.geos.length === 1 && isFullRect(p.geos[0]!), short = Math.min(at.w, at.h);
  const geo = !rect ? custom(pathsXml(p.geos, b, box.w * ctx.k, box.h * ctx.k, p.rounding * ctx.k))
    : p.rounding > 0 ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.min(50000, pct(p.rounding / short))}"/></a:avLst></a:prstGeom>` : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
  // roundRect는 글자 자리를 모서리만큼 안으로 들이므로 여백에서 그만큼 뺀다.
  const inset = rect ? Math.min(p.rounding, short / 2) * 0.29289 : 0;
  return { centered, xml: (rot) => `<p:sp><p:nvSpPr>${nv(ctx, '도형', link)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(ctx, at, rot)}${geo}${fillXml(p.fill)}${lineXml(ctx, p.line)}${shadowXml(ctx, shadow)}</p:spPr>${text ? bodyXml(ctx, text, inset) : ''}</p:sp>` };
}

const group = (ctx: Ctx, box: Box, rot: number, inner: string): string =>
  `<p:grpSp><p:nvGrpSpPr>${nv(ctx, '묶음', null)}<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>${xfrm(ctx, box, rot, '', true)}</p:grpSpPr>${inner}</p:grpSp>`;

function shapeXml(ctx: Ctx, s: VShape, ox: number, oy: number): string {
  const box = { x: ox + s.x, y: oy + s.y, w: Math.max(s.w, 0.01), h: Math.max(s.h, 0.01) };
  const t = s.text, only = s.parts.length === 1 && !s.parts[0]!.picture ? partBox(s.parts[0]!) : null;
  const own = !!t && !!only && near(only.x, 0) && near(only.y, 0) && near(only.w, 1) && near(only.h, 1) && !t.angle && t.hside === 'center' && t.vside === 'middle' &&
    near(t.x, 0) && near(t.y, 0) && near(t.w, box.w) && near(t.h, box.h);
  const els = s.parts.map((p) => partEl(ctx, p, box, s.shadow, s.link, own ? t : null));
  if (t && !own) els.push(textEl(ctx, t, box, s.link));
  if (els.length === 1 && !s.children.length && (!s.angle || els[0]!.centered)) return els[0]!.xml(s.angle);
  const inner = els.map((e) => e.xml(0)).join('') + s.children.map((c) => nodeXml(ctx, c, box.x, box.y)).join('');
  return inner && group(ctx, box, s.angle, inner);
}

function connectorXml(ctx: Ctx, c: VConnector): string {
  const dx = c.end.x - c.begin.x, dy = c.end.y - c.begin.y;
  const geos = c.drawn?.flatMap((p) => p.geos) ?? [], main = geos[0];
  const plain = ARROWS[c.begin.arrow] !== undefined && ARROWS[c.end.arrow] !== undefined && !!main && !main.fill &&
    geos.length === 1 + (c.begin.arrow ? 1 : 0) + (c.end.arrow ? 1 : 0) && main.cmds.every((x, i) => (x.t === 'M' ? i === 0 : x.t !== 'E' && x.t !== 'Z'));
  const text = c.text ? textEl(ctx, c.text, { x: 0, y: 0, w: 0, h: 0 }, c.link).xml(0) : '';
  if (c.drawn && !plain) { // 빈 화살표, ER 표시, 두 줄 선처럼 PowerPoint 선으로 나타낼 수 없는 것
    const inner = c.drawn.map((p) => partEl(ctx, p, { x: c.begin.x, y: c.begin.y, w: 1, h: 1 }, null, c.link, null).xml(0));
    const b = partBox({ geos, fill: null, line: null, rounding: 0 });
    return (inner.length > 1 ? group(ctx, { ...b, x: b.x + c.begin.x, y: b.y + c.begin.y }, 0, inner.join('')) : inner.join('')) + text;
  }
  // 그려진 선은 화살표 앞에서 끊기므로 양 끝을 실제 끝점으로 되돌린다.
  const cmds = (plain ? main!.cmds : c.path.map((p): Cmd => (p.t === 'Z' || p.t === 'E' ? p : { ...p, x: p.x - c.begin.x, y: p.y - c.begin.y, ...(p.t === 'Q' || p.t === 'C' ? { x1: p.x1 - c.begin.x, y1: p.y1 - c.begin.y } : {}), ...(p.t === 'C' ? { x2: p.x2 - c.begin.x, y2: p.y2 - c.begin.y } : {}) } as Cmd)))
    .map((p, i, all): Cmd => (i === 0 ? { t: 'M', x: 0, y: 0 } : i === all.length - 1 && p.t !== 'Z' ? { ...p, x: dx, y: dy } : p));
  const geo: Geo = { cmds, fill: false, line: true }, b = partBox({ geos: [geo], fill: null, line: null, rounding: 0 });
  const straight = cmds.length === 2 && cmds[1]!.t === 'L';
  const end = (tag: string, e: VConnector['begin']): string => `<a:${tag} type="${ARROWS[e.arrow] ?? 'stealth'}" w="${ARROW_SIZES[e.arrowSize]}" len="${ARROW_SIZES[e.arrowSize]}"/>`;
  const [tag, kind] = straight ? ['cxnSp', 'CxnSp'] : ['sp', 'Sp']; // PowerPoint는 정해진 모양이 아닌 cxnSp가 있으면 파일을 열지 않는다.
  return `<p:${tag}><p:nv${kind}Pr>${nv(ctx, '연결선', c.link)}<p:cNv${kind}Pr/><p:nvPr/></p:nv${kind}Pr><p:spPr>` +
    xfrm(ctx, { ...b, x: b.x + c.begin.x, y: b.y + c.begin.y }, 0, straight ? `${dx < 0 ? ' flipH="1"' : ''}${dy < 0 ? ' flipV="1"' : ''}` : '') +
    (straight ? '<a:prstGeom prst="straightConnector1"><a:avLst/></a:prstGeom>' : custom(pathsXml([geo], b, ctx.k, ctx.k, 0))) +
    `<a:noFill/>${lineXml(ctx, c.line.alpha > 0.001 ? c.line : null, end('headEnd', c.begin) + end('tailEnd', c.end))}</p:spPr></p:${tag}>` + text;
}

function nodeXml(ctx: Ctx, n: VNode, ox: number, oy: number): string {
  return n.kind === 'shape' ? shapeXml(ctx, n, ox, oy) : connectorXml(ctx, n);
}

function slideXml(ctx: Ctx, page: VPage): string {
  const body = page.nodes.map((n) => { ctx.hidden = n.layers.some((i) => page.layers[i]?.visible === false); return nodeXml(ctx, n, 0, 0); }).join('');
  return XMLH + `<p:sld ${NS}><p:cSld name="${attr(page.name)}">${page.background ? `<p:bg><p:bgPr>${solid(page.background, 1)}<a:effectLst/></p:bgPr></p:bg>` : ''}` +
    `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

export function writePptx(doc: VDoc, now: Date = new Date()): Uint8Array {
  // 슬라이드 크기는 문서에 하나뿐이다. 첫 페이지에 맞추고 크기가 다른 페이지는 비율을 지켜 가운데에 맞춘다.
  const { w, h } = doc.pages[0]!, fit = Math.min(1, 56 / Math.max(w, h)); // PowerPoint의 한계는 1~56인치
  const W = Math.round(Math.max(1, w * fit) * 914400), H = Math.round(Math.max(1, h * fit) * 914400);
  const media = new Map<Uint8Array, string>(), pageIndex = new Map<string, number>();
  doc.pages.forEach((p, i) => { if (!pageIndex.has(p.name)) pageIndex.set(p.name, i); });
  const out: Record<string, string | Uint8Array> = {};
  doc.pages.forEach((p, i) => {
    const k = Math.min(W / p.w, H / p.h);
    const ctx: Ctx = { k, dx: (W - p.w * k) / 2, dy: (H - p.h * k) / 2, nextId: 2, hidden: false, rels: [], media, pageIndex };
    addRel(ctx, OFFICE + 'slideLayout', '../slideLayouts/slideLayout1.xml');
    out[`ppt/slides/slide${i + 1}.xml`] = slideXml(ctx, p);
    out[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels(ctx.rels);
  });
  const override = (part: string, type: string): string => `<Override PartName="${part}" ContentType="${type}"/>`;
  out['[Content_Types].xml'] = XMLH + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    [...new Set([...media.values()].map((n) => n.split('.')[1]!))].map((e) => `<Default Extension="${e}" ContentType="image/${e}"/>`).join('') +
    override('/ppt/presentation.xml', CT + 'presentationml.presentation.main+xml') + override('/ppt/slideMasters/slideMaster1.xml', CT + 'presentationml.slideMaster+xml') +
    override('/ppt/slideLayouts/slideLayout1.xml', CT + 'presentationml.slideLayout+xml') + override('/ppt/theme/theme1.xml', CT + 'theme+xml') +
    doc.pages.map((_p, i) => override(`/ppt/slides/slide${i + 1}.xml`, CT + 'presentationml.slide+xml')).join('') +
    override('/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml') + '</Types>';
  out['_rels/.rels'] = rels([{ id: 'rId1', type: OFFICE + 'officeDocument', target: 'ppt/presentation.xml' }, { id: 'rId2', type: REL.core, target: 'docProps/core.xml' }]);
  out['docProps/core.xml'] = coreXml(doc.title, doc.creator, now.toISOString().replace(/\.\d+Z$/, 'Z'));
  out['ppt/presentation.xml'] = XMLH + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>` +
    doc.pages.map((_p, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('') + `</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  out['ppt/_rels/presentation.xml.rels'] = rels([{ id: 'rId1', type: OFFICE + 'slideMaster', target: 'slideMasters/slideMaster1.xml' }, { id: 'rId2', type: OFFICE + 'theme', target: 'theme/theme1.xml' },
    ...doc.pages.map((_p, i) => ({ id: `rId${i + 3}`, type: OFFICE + 'slide', target: `slides/slide${i + 1}.xml` }))]);
  out['ppt/slideMasters/slideMaster1.xml'] = masterXml();
  out['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = rels([{ id: 'rId1', type: OFFICE + 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }, { id: 'rId2', type: OFFICE + 'theme', target: '../theme/theme1.xml' }]);
  out['ppt/slideLayouts/slideLayout1.xml'] = layoutXml();
  out['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = rels([{ id: 'rId1', type: OFFICE + 'slideMaster', target: '../slideMasters/slideMaster1.xml' }]);
  out['ppt/theme/theme1.xml'] = themeXml();
  for (const [bytes, name] of media) out[`ppt/media/${name}`] = bytes;
  const z: Zippable = {};
  for (const [name, v] of Object.entries(out)) z[name] = [typeof v === 'string' ? strToU8(v) : v, { level: 6, mtime: now }];
  return zipSync(z);
}
