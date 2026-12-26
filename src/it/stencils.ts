// IT 설계용 도형. 모두 이 프로젝트에서 직접 그린 것이다(제조사 아이콘을 쓰지 않음).
// 바탕 하나에 선만 더해 그려서, Visio에서도 도형 하나로 저장된다.

export interface StencilDef { name: string; w: number; h: number; bg: string; fg?: string }

type Tok = string;
/** 'M x y L x y Q x1 y1 x y C ... Z' 모양의 짧은 경로를 mxGraph 스텐실 XML로 바꾼다. */
function path(d: string): string {
  const t: Tok[] = d.trim().split(/[\s,]+/);
  let i = 0, out = '<path>';
  const n = (): string => { const v = t[i++]; if (v === undefined || !Number.isFinite(Number(v))) throw new Error('경로 오류: ' + d); return v; };
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M') out += `<move x="${n()}" y="${n()}"/>`;
    else if (c === 'L') out += `<line x="${n()}" y="${n()}"/>`;
    else if (c === 'Q') out += `<quad x1="${n()}" y1="${n()}" x2="${n()}" y2="${n()}"/>`;
    else if (c === 'C') out += `<curve x1="${n()}" y1="${n()}" x2="${n()}" y2="${n()}" x3="${n()}" y3="${n()}"/>`;
    else if (c === 'Z') out += '<close/>';
    else throw new Error('경로 오류: ' + d);
  }
  return out + '</path>';
}
const line = (d: string): string => path(d) + '<stroke/>';
const circle = (x: number, y: number, r: number, ry = r): string => `<ellipse x="${x - r}" y="${y - ry}" w="${r * 2}" h="${ry * 2}"/><stroke/>`;
const rect = (x: number, y: number, w: number, h: number): string => `<rect x="${x}" y="${y}" w="${w}" h="${h}"/><stroke/>`;

// 선으로 그린 글자(글꼴이 없어도 모양이 같다)
const GLYPH: Record<string, string> = {
  L: 'M 0 0 L 0 10 L 6 10', 2: 'M 0 2.5 Q 0 0 3 0 Q 6 0 6 3 Q 6 5 0 10 L 6 10', 3: 'M 0 0 L 6 0 L 3 4 Q 6 4 6 7 Q 6 10 3 10 Q 0 10 0 8', 4: 'M 4.5 10 L 4.5 0 L 0 7 L 6.5 7',
};
function glyphs(s: string, x: number, y: number, k: number): string {
  let out = '';
  [...s].forEach((ch, i) => {
    let xAxis = true;
    out += line(GLYPH[ch]!.split(' ').map((t) => {
      if (!Number.isFinite(Number(t))) { xAxis = true; return t; }
      const v = xAxis ? x + i * 9 * k + Number(t) * k : y + Number(t) * k; xAxis = !xAxis; return String(Math.round(v * 100) / 100);
    }).join(' '));
  });
  return out;
}

const SERVER = path('M 18 4 L 82 4 L 82 96 L 18 96 Z');
const UNIT = line('M 18 26 L 82 26') + circle(28, 15, 3.5) + line('M 42 15 L 72 15');
const server = (name: string, glyph: string): StencilDef => ({ name, w: 100, h: 100, bg: SERVER, fg: UNIT + glyph });
const BOX = path('M 4 28 L 96 28 L 96 72 L 4 72 Z');
const SHIELD = path('M 50 4 Q 68 16 90 18 L 90 48 Q 88 80 50 97 Q 12 80 10 48 L 10 18 Q 32 16 50 4 Z');
const CYL = path('M 12 18 C 12 2 88 2 88 18 L 88 82 C 88 98 12 98 12 82 Z');
const CYL_TOP = line('M 12 18 C 12 34 88 34 88 18');
const CLOUD = path('M 25 80 C 0 80 0 50 20 48 C 16 22 48 14 58 32 C 74 20 94 34 86 50 C 104 56 100 80 80 80 Z');
const DOC = path('M 18 4 L 64 4 L 84 24 L 84 96 L 18 96 Z');
const DOC_FOLD = line('M 64 4 L 64 24 L 84 24');
const HEX = path('M 26 4 L 74 4 L 98 50 L 74 96 L 26 96 L 2 50 Z');
const arrow = (x1: number, y1: number, x2: number, y2: number, s = 7): string => {
  const a = Math.atan2(y2 - y1, x2 - x1), f = (v: number): string => (Math.round(v * 100) / 100).toString();
  const p = (d: number): string => `${f(x2 - s * Math.cos(a + d))} ${f(y2 - s * Math.sin(a + d))}`;
  return line(`M ${x1} ${y1} L ${x2} ${y2}`) + line(`M ${p(0.6)} L ${x2} ${y2} L ${p(-0.6)}`);
};

const RAW: StencilDef[] = [
  server('server', line('M 18 48 L 82 48') + circle(28, 37, 3.5) + line('M 42 37 L 72 37') + line('M 18 70 L 82 70') + circle(28, 59, 3.5) + line('M 42 59 L 72 59') + line('M 36 83 L 64 83')),
  server('web', circle(50, 60, 24) + circle(50, 60, 10, 24) + line('M 26 60 L 74 60') + line('M 30 47 L 70 47') + line('M 30 73 L 70 73')),
  server('was', line('M 42 42 Q 34 42 34 50 L 34 55 Q 34 60 28 60 Q 34 60 34 65 L 34 70 Q 34 78 42 78') + line('M 58 42 Q 66 42 66 50 L 66 55 Q 66 60 72 60 Q 66 60 66 65 L 66 70 Q 66 78 58 78')),
  server('dbserver', line('M 32 44 C 32 34 68 34 68 44 L 68 78 C 68 88 32 88 32 78 Z') + line('M 32 44 C 32 54 68 54 68 44') + line('M 32 61 C 32 71 68 71 68 61')),
  server('fileserver', line('M 28 42 L 44 42 L 50 49 L 72 49 L 72 80 L 28 80 Z') + line('M 28 56 L 72 56')),
  server('auth', circle(38, 60, 10) + line('M 48 60 L 74 60 L 74 70') + line('M 64 60 L 64 68')),
  server('mail', line('M 28 46 L 72 46 L 72 78 L 28 78 Z') + line('M 28 46 L 50 64 L 72 46')),
  { name: 'db', w: 100, h: 100, bg: CYL, fg: CYL_TOP + line('M 12 40 C 12 56 88 56 88 40') + line('M 12 62 C 12 78 88 78 88 62') },
  { name: 'storage', w: 100, h: 100, bg: path('M 6 12 L 94 12 L 94 88 L 6 88 Z'), fg: line('M 6 37 L 94 37') + line('M 6 63 L 94 63') + [24.5, 50, 75.5].map((y) => [18, 30, 42, 54].map((x) => rect(x, y - 7, 8, 14)).join('') + circle(82, y, 3.5)).join('') },
  { name: 'backup', w: 100, h: 100, bg: path('M 4 22 L 96 22 L 96 78 L 4 78 Z'), fg: circle(30, 46, 11) + circle(70, 46, 11) + line('M 30 57 L 70 57') + line('M 26 78 L 32 67 L 68 67 L 74 78') },
  { name: 'vm', w: 100, h: 100, bg: path('M 6 10 L 94 10 L 94 90 L 6 90 Z'), fg: line('M 6 24 L 94 24') + circle(14, 17, 2.5) + line('M 50 34 L 72 45 L 72 68 L 50 80 L 28 68 L 28 45 Z') + line('M 28 45 L 50 57 L 72 45') + line('M 50 57 L 50 80') },
  { name: 'container', w: 100, h: 100, bg: path('M 4 24 L 96 24 L 96 78 L 4 78 Z'), fg: [18, 32, 46, 60, 74, 86].map((x) => line(`M ${x} 34 L ${x} 68`)).join('') },
  { name: 'l2switch', w: 100, h: 100, bg: BOX, fg: glyphs('L2', 12, 40, 2) + arrow(54, 43, 88, 43) + arrow(88, 58, 54, 58) },
  { name: 'l3switch', w: 100, h: 100, bg: BOX, fg: glyphs('L3', 12, 40, 2) + arrow(60, 40, 86, 62) + arrow(86, 40, 60, 62) },
  { name: 'l4switch', w: 100, h: 100, bg: BOX, fg: glyphs('L4', 12, 40, 2) + arrow(54, 50, 88, 36) + arrow(54, 50, 88, 50) + arrow(54, 50, 88, 64) },
  { name: 'router', w: 100, h: 100, bg: '<ellipse x="6" y="6" w="88" h="88"/>', fg: arrow(50, 44, 50, 14, 9) + arrow(50, 56, 50, 86, 9) + arrow(14, 50, 42, 50, 9) + arrow(86, 50, 58, 50, 9) },
  { name: 'ap', w: 100, h: 100, bg: path('M 8 62 L 92 62 L 92 88 L 8 88 Z'), fg: line('M 26 62 L 26 34') + line('M 74 62 L 74 34') + circle(22, 75, 3) + circle(34, 75, 3) + line('M 38 28 Q 50 16 62 28') + line('M 30 18 Q 50 -2 70 18') + line('M 45 38 Q 50 33 55 38') },
  { name: 'cloud', w: 100, h: 100, bg: CLOUD },
  { name: 'internet', w: 100, h: 100, bg: CLOUD, fg: circle(50, 56, 16) + circle(50, 56, 7, 16) + line('M 34 56 L 66 56') },
  { name: 'firewall', w: 100, h: 100, bg: path('M 5 12 L 95 12 L 95 88 L 5 88 Z'), fg: [31, 50, 69].map((y) => line(`M 5 ${y} L 95 ${y}`)).join('') + [[35, 12], [65, 12], [20, 31], [50, 31], [80, 31], [35, 50], [65, 50], [20, 69], [50, 69], [80, 69]].map(([x, y]) => line(`M ${x} ${y} L ${x} ${y! + 19}`)).join('') },
  { name: 'ips', w: 100, h: 100, bg: SHIELD, fg: line('M 20 50 L 36 50 L 43 32 L 54 68 L 62 50 L 80 50') },
  { name: 'waf', w: 100, h: 100, bg: SHIELD, fg: line('M 38 34 L 24 50 L 38 66') + line('M 62 34 L 76 50 L 62 66') + line('M 55 30 L 45 70') },
  { name: 'vpn', w: 100, h: 100, bg: path('M 14 44 L 86 44 L 86 94 L 14 94 Z'), fg: line('M 28 44 L 28 28 Q 28 6 50 6 Q 72 6 72 28 L 72 44') + circle(50, 64, 6) + line('M 50 70 L 50 82') },
  { name: 'oneway', w: 100, h: 100, bg: path('M 4 16 L 34 16 L 34 84 L 4 84 Z M 66 16 L 96 16 L 96 84 L 66 84 Z'), fg: arrow(20, 50, 82, 50, 12) + line('M 50 24 L 50 38') + line('M 50 62 L 50 76') },
  { name: 'twoway', w: 100, h: 100, bg: path('M 4 16 L 34 16 L 34 84 L 4 84 Z M 66 16 L 96 16 L 96 84 L 66 84 Z'), fg: arrow(20, 40, 82, 40, 12) + arrow(80, 62, 18, 62, 12) },
  { name: 'key', w: 100, h: 100, bg: '<ellipse x="4" y="30" w="40" h="40"/>', fg: circle(24, 50, 8) + line('M 44 46 L 96 46 L 96 66') + line('M 44 54 L 78 54 L 78 66 L 88 66 L 88 54 L 96 54') },
  { name: 'pc', w: 100, h: 100, bg: path('M 6 8 L 94 8 L 94 70 L 6 70 Z M 40 70 L 60 70 L 62 86 L 76 86 L 76 94 L 24 94 L 24 86 L 38 86 Z'), fg: rect(14, 16, 72, 46) },
  { name: 'laptop', w: 100, h: 100, bg: path('M 16 16 L 84 16 L 84 68 L 98 82 L 98 88 L 2 88 L 2 82 L 16 68 Z'), fg: rect(24, 24, 52, 36) + line('M 16 68 L 84 68') + line('M 40 79 L 60 79') },
  { name: 'phone', w: 100, h: 100, bg: path('M 28 4 L 72 4 L 72 96 L 28 96 Z'), fg: line('M 28 16 L 72 16') + line('M 28 80 L 72 80') + circle(50, 88, 3.5) },
  { name: 'printer', w: 100, h: 100, bg: path('M 6 36 L 94 36 L 94 76 L 6 76 Z M 24 8 L 76 8 L 76 36 L 24 36 Z'), fg: rect(24, 60, 52, 32) + line('M 34 72 L 66 72') + line('M 34 82 L 66 82') + circle(82, 47, 3) },
  { name: 'user', w: 100, h: 100, bg: path('M 50 6 C 76 6 76 48 50 48 C 24 48 24 6 50 6 Z M 10 96 C 10 66 26 56 50 56 C 74 56 90 66 90 96 Z') },
  { name: 'users', w: 100, h: 100, bg: path('M 50 22 C 68 22 68 52 50 52 C 32 52 32 22 50 22 Z M 24 92 C 24 68 34 60 50 60 C 66 60 76 68 76 92 Z M 17 10 C 31 10 31 34 17 34 C 3 34 3 10 17 10 Z M 83 10 C 97 10 97 34 83 34 C 69 34 69 10 83 10 Z M 1 70 C 1 48 8 41 18 41 Q 25 41 29 45 Q 32 51 36 54 Q 22 58 19 70 Z M 99 70 C 99 48 92 41 82 41 Q 75 41 71 45 Q 68 51 64 54 Q 78 58 81 70 Z') },
  { name: 'building', w: 100, h: 100, bg: path('M 16 6 L 84 6 L 84 96 L 16 96 Z'), fg: [16, 34, 52].map((y) => [26, 44, 62].map((x) => rect(x, y, 12, 10)).join('')).join('') + line('M 40 96 L 40 74 L 60 74 L 60 96') },
  // MSA
  { name: 'service', w: 100, h: 100, bg: HEX },
  { name: 'gateway', w: 100, h: 100, bg: path('M 4 14 L 76 14 L 97 50 L 76 86 L 4 86 Z') },
  { name: 'registry', w: 100, h: 100, bg: HEX, fg: [32, 50, 68].map((y) => circle(32, y, 3) + line(`M 42 ${y} L 72 ${y}`)).join('') },
  { name: 'config', w: 100, h: 100, bg: DOC, fg: DOC_FOLD + [[42, 38], [58, 62], [74, 44]].map(([y, x]) => line(`M 28 ${y} L ${x! - 5} ${y}`) + circle(x!, y!, 5) + line(`M ${x! + 5} ${y} L 74 ${y}`)).join('') },
  { name: 'queue', w: 160, h: 60, bg: path('M 14 4 L 146 4 C 160 4 160 56 146 56 L 14 56 C 0 56 0 4 14 4 Z'), fg: line('M 146 4 C 132 4 132 56 146 56') },
  { name: 'bus', w: 300, h: 40, bg: path('M 2 20 L 24 2 L 24 11 L 276 11 L 276 2 L 298 20 L 276 38 L 276 29 L 24 29 L 24 38 Z') },
  { name: 'cache', w: 100, h: 100, bg: CYL, fg: CYL_TOP + line('M 56 38 L 38 62 L 50 62 L 44 84 L 64 56 L 52 56 Z') },
  { name: 'batch', w: 100, h: 100, bg: '<ellipse x="6" y="6" w="88" h="88"/>', fg: line('M 50 22 L 50 50 L 68 62') + line('M 50 10 L 50 15') + line('M 90 50 L 85 50') + line('M 50 90 L 50 85') + line('M 10 50 L 15 50') },
  { name: 'log', w: 100, h: 100, bg: DOC, fg: DOC_FOLD + [40, 52, 64, 76].map((y, i) => line(`M 28 ${y} L ${[72, 60, 74, 50][i]} ${y}`)).join('') },
  { name: 'monitor', w: 100, h: 100, bg: path('M 4 10 L 96 10 L 96 78 L 4 78 Z'), fg: line('M 14 64 L 32 44 L 48 56 L 66 28 L 86 40') + line('M 30 92 L 70 92') + line('M 50 78 L 50 92') },
  { name: 'process', w: 100, h: 100, bg: path('M 4 14 L 96 14 L 96 86 L 4 86 Z'), fg: line('M 4 30 L 96 30') + circle(13, 22, 3) + circle(23, 22, 3) },
];

interface Bounds { x0: number; y0: number; x1: number; y1: number }
/** 스텐실이 실제로 그려지는 범위(곡선은 잘게 나눠 잰다). */
function bounds(xml: string): Bounds {
  const b: Bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number): void => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); };
  let cx = 0, cy = 0;
  for (const m of xml.matchAll(/<(move|line|quad|curve|rect|ellipse) ([^>]*)\/>/g)) {
    const a: Record<string, number> = {};
    for (const k of m[2]!.matchAll(/(\w+)="([-\d.]+)"/g)) a[k[1]!] = Number(k[2]);
    const g = (k: string): number => a[k] ?? 0;
    if (m[1] === 'rect' || m[1] === 'ellipse') { add(g('x'), g('y')); add(g('x') + g('w'), g('y') + g('h')); continue; }
    if (m[1] === 'move' || m[1] === 'line') { cx = g('x'); cy = g('y'); add(cx, cy); continue; }
    const p = m[1] === 'quad' ? [[cx, cy], [g('x1'), g('y1')], [g('x2'), g('y2')]] : [[cx, cy], [g('x1'), g('y1')], [g('x2'), g('y2')], [g('x3'), g('y3')]];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24; let q = p;
      while (q.length > 1) q = q.slice(1).map((v, k) => [q[k]![0]! + (v[0]! - q[k]![0]!) * t, q[k]![1]! + (v[1]! - q[k]![1]!) * t]);
      add(q[0]![0]!, q[0]![1]!);
    }
    const e = p[p.length - 1]!; cx = e[0]!; cy = e[1]!;
  }
  return b;
}
/** 빈 가장자리를 잘라, 연결선이 도형에 바로 닿게 한다. */
function crop(s: StencilDef): StencilDef {
  const b = bounds(s.bg + (s.fg ?? ''));
  const r = (v: number): string => String(Math.round(v * 1000) / 1000);
  const move = (x: string): string => x.replace(/\b(x\d?|y\d?)="([-\d.]+)"/g, (_m, k: string, v: string) => `${k}="${r(Number(v) - (k[0] === 'x' ? b.x0 : b.y0))}"`);
  return { name: s.name, w: Number(r(b.x1 - b.x0)), h: Number(r(b.y1 - b.y0)), bg: move(s.bg), ...(s.fg ? { fg: move(s.fg) } : {}) };
}
export const STENCILS: StencilDef[] = RAW.map(crop);
const byName = new Map(STENCILS.map((s) => [s.name, s]));
/** 긴 쪽이 size가 되도록 한 도형 크기 */
export function fitSize(name: string, size: number): [number, number] {
  const s = byName.get(name)!; const k = size / Math.max(s.w, s.h);
  return [Math.round(s.w * k), Math.round(s.h * k)];
}

/** 0.1.0은 도형 이름이 doan.으로 시작했다. 그때 만든 .drawio 파일도 그려지게 두 이름으로 등록한다. */
export const OLD_SET = 'doan';
export function stencilXml(set = 'daedalus'): string {
  const sides = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
  const conn = '<connections>' + sides.map(([x, y]) => `<constraint x="${x}" y="${y}" perimeter="1"/>`).join('') + '</connections>';
  return `<shapes name="${set}">` + STENCILS.map((s) => `<shape name="${s.name}" w="${s.w}" h="${s.h}" aspect="variable" strokewidth="inherit">${conn}<background>${s.bg}</background><foreground><fillstroke/>${s.fg ?? ''}</foreground></shape>`).join('') + '</shapes>';
}
