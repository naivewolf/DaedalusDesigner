// 도형 글자(HTML일 수 있음)를 문단과 글자 조각으로 나누고 실제 크기를 잰다.
import type { Para, Run } from '../vsdx/model.ts';
import { PX, resolveColor } from './recorder.ts';

export interface LabelStyle {
  font: string; size: number; color: string; alpha: number; bold: boolean; italic: boolean; underline: boolean; strike: boolean;
  align: 'left' | 'center' | 'right'; wrapWidth: number | null;
  /** 글자 간격(px)과 줄 간격(배수) */
  gap?: number; lineHeight?: number;
}
export interface LabelResult { paras: Para[]; w: number; h: number; plain: string; rich: boolean }

export function firstFont(css: string): string {
  const f = (css.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, '');
  if (!f || f === 'Helvetica' || f === 'sans-serif') return 'Arial';
  if (f === 'serif') return 'Times New Roman';
  if (f === 'monospace') return 'Courier New';
  return f;
}

const BLOCK = new Set(['block', 'list-item', 'table', 'table-row', 'flex', 'grid', 'flow-root', 'table-caption']);
let host: HTMLDivElement | null = null;

export function readLabel(value: string, html: boolean, st: LabelStyle): LabelResult | null {
  if (!value || !value.trim()) return null;
  if (!host) {
    host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-20000px;top:0;visibility:hidden;color-scheme:light;line-height:1.2';
    document.body.appendChild(host);
  }
  const div = document.createElement('div');
  const s = div.style;
  s.fontFamily = /[,"']/.test(st.font) ? st.font : `"${st.font}"`;
  s.fontSize = st.size + 'px'; s.color = st.color; s.textAlign = st.align;
  s.fontWeight = st.bold ? 'bold' : 'normal'; s.fontStyle = st.italic ? 'italic' : 'normal';
  s.display = 'inline-block'; s.lineHeight = String(st.lineHeight ?? 1.2); if (st.gap) s.letterSpacing = st.gap + 'px';
  if (st.wrapWidth !== null) { s.width = Math.max(1, st.wrapWidth) + 'px'; s.whiteSpace = html ? 'normal' : 'pre-wrap'; s.overflowWrap = 'break-word'; } else s.whiteSpace = html ? 'nowrap' : 'pre';
  if (html) div.innerHTML = Graph.sanitizeHtml(value); else div.textContent = value;
  host.replaceChildren(div);

  const paras: Para[] = [];
  let cur: Para | null = null;
  let pendingSpace = false;
  const base = st.align;
  const alignOf = (el: Element): Para['align'] => {
    const a = getComputedStyle(el).textAlign;
    return a === 'center' || a === '-webkit-center' ? 'center' : a === 'right' || a === 'end' || a === '-webkit-right' ? 'right' : a === 'justify' ? 'justify' : a === 'left' || a === '-webkit-left' ? 'left' : base;
  };
  const lineOf = (el: Element): number => { const c = getComputedStyle(el), k = parseFloat(c.lineHeight) / parseFloat(c.fontSize); return k > 0 ? Math.round(k * 100) / 100 : 1.2; };
  const start = (el: Element, bullet = 0, indent = 0): Para => { cur = { runs: [], align: alignOf(el), bullet, indent, line: lineOf(el) }; paras.push(cur); pendingSpace = false; return cur; };
  const endBlock = (): void => { cur = null; pendingSpace = false; };

  const deco = (el: Element): { u: boolean; s: boolean; pos: Run['pos'] } => {
    let u = st.underline, k = st.strike; let pos: Run['pos'] = 'normal';
    for (let e: Element | null = el; e && e !== host; e = e.parentElement) {
      const t = e.tagName, d = getComputedStyle(e).textDecorationLine;
      if (d.includes('underline')) u = true;
      if (d.includes('line-through')) k = true;
      if (pos === 'normal' && t === 'SUP') pos = 'sup';
      if (pos === 'normal' && t === 'SUB') pos = 'sub';
    }
    return { u, s: k, pos };
  };
  const push = (el: Element, text: string): void => {
    const p = cur ?? start(blockOf(el));
    const cs = getComputedStyle(el);
    const c = resolveColor(cs.color, '#000000') ?? { color: '#000000', alpha: 0 };
    const d = deco(el);
    let size = parseFloat(cs.fontSize);
    if (d.pos !== 'normal') size = size / 0.83; // 위·아래 첨자는 Visio가 알아서 줄인다.
    const run: Run = { text, font: firstFont(cs.fontFamily), size: size / PX, color: c.color, alpha: c.alpha * st.alpha, bold: Number(cs.fontWeight) >= 600, italic: cs.fontStyle !== 'normal', underline: d.u, strike: d.s, pos: d.pos, gap: (parseFloat(cs.letterSpacing) || 0) / PX };
    const last = p.runs[p.runs.length - 1];
    if (last && !text.trim() && !run.underline && !last.underline) last.text += text; // 빈칸만 있는 조각은 앞 글자에 붙인다.
    else if (last && last.font === run.font && last.size === run.size && last.color === run.color && last.alpha === run.alpha && last.bold === run.bold && last.italic === run.italic &&
      last.underline === run.underline && last.strike === run.strike && last.pos === run.pos && last.gap === run.gap) last.text += text; else p.runs.push(run);
  };
  function blockOf(el: Element): Element { let e: Element = el; while (e !== div && !BLOCK.has(getComputedStyle(e).display)) e = e.parentElement!; return e; }

  const walk = (n: Node, depth: number): void => {
    if (n.nodeType === Node.TEXT_NODE) {
      const el = n.parentElement!;
      const ws = getComputedStyle(el).whiteSpace;
      const raw = n.nodeValue ?? '';
      if (ws.startsWith('pre')) {
        raw.split('\n').forEach((t, i) => { if (i > 0) { if (!cur) start(blockOf(el)); start(blockOf(el)); } if (t) push(el, t); });
        return;
      }
      let t = raw.replace(/[ \t\r\n\f]+/g, ' ');
      if (!t) return;
      if (!cur || pendingSpace) t = t.replace(/^ /, '');
      if (!t) return;
      push(el, t.replace(/\u00a0/g, ' '));
      pendingSpace = t.endsWith(' ');
      return;
    }
    if (!(n instanceof HTMLElement)) return;
    const tag = n.tagName;
    if (tag === 'BR') {
      const p = n.parentElement!;
      // 문단 끝의 <br>는 줄을 더하지 않는다.
      if (!cur) { start(blockOf(p)); endBlock(); } else { endBlock(); if (hasMore(n)) start(blockOf(p)); }
      return;
    }
    if (tag === 'STYLE' || tag === 'SCRIPT') return;
    const disp = getComputedStyle(n).display;
    if (disp === 'none') return;
    const block = BLOCK.has(disp);
    if (block) endBlock();
    if (tag === 'LI') {
      const ol = n.parentElement?.tagName === 'OL';
      start(n, ol ? 0 : 1, Math.max(0, depth - 1) * 0.2);
      if (ol) push(n, `${[...n.parentElement!.children].indexOf(n) + 1}. `);
    }
    for (const k of [...n.childNodes]) walk(k, tag === 'UL' || tag === 'OL' ? depth + 1 : depth);
    if (tag === 'TD' || tag === 'TH') { if (n.nextElementSibling && cur) push(n, '\t'); }
    if (block) endBlock();
  };
  const hasMore = (br: Node): boolean => { let s2 = br.nextSibling; while (s2) { if (s2.nodeType !== Node.TEXT_NODE || (s2.nodeValue ?? '').trim()) return true; s2 = s2.nextSibling; } return false; };
  for (const k of [...div.childNodes]) walk(k, 0);

  // 빈칸만 남은 조각(밑줄 글자 뒤의 빈칸)은 뒤 글자에 붙인다.
  for (const p of paras) p.runs = p.runs.filter((r, i) => {
    const next = p.runs[i + 1];
    if (r.text.trim() || !next || next.underline) return true;
    next.text = r.text + next.text; return false;
  });
  // 빈 줄에도 글자 모양이 있어야 높이가 맞는다.
  const c0 = resolveColor(st.color, '#000000');
  for (const p of paras) if (!p.runs.length) p.runs.push({ text: '', font: firstFont(st.font), size: st.size / PX, color: c0?.color ?? '#000000', alpha: st.alpha, bold: st.bold, italic: st.italic, underline: false, strike: false, pos: 'normal', gap: (st.gap ?? 0) / PX });
  while (paras.length && paras[paras.length - 1]!.runs.every((r) => !r.text.trim())) paras.pop();
  const w = div.offsetWidth, h = div.offsetHeight;
  host.replaceChildren();
  if (!paras.length) return null;
  const plain = paras.map((p) => p.runs.map((r) => r.text).join('')).join('\n');
  return { paras, w: w / PX, h: h / PX, plain, rich: html && /<(?!br\b|\/?div\b(?![^>]*\s))/i.test(value) };
}
