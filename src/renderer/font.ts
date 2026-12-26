// 새로 그리는 것에 쓸 기본 글꼴, 크기, 선 두께. 한 번 정하면 다음에 켜도 그대로 쓴다.
import { el } from './dialogs.ts';

export interface FontPrefs { family: string; size: number; edge: number; seq: number; line: number; wire: number }
const STORE = 'dd-font', FIRST: FontPrefs = { family: 'Malgun Gothic', size: 14, edge: 12, seq: 11, line: 1, wire: 1 };
const okFont = (v: unknown): v is string => typeof v === 'string' && /^[^;=<>&"',]{1,60}$/.test(v); // 스타일 글과 XML에 그대로 들어간다.
const okSize = (v: unknown): v is number => typeof v === 'number' && v >= 6 && v <= 72;
const okLine = (v: unknown): v is number => typeof v === 'number' && v >= 0.25 && v <= 12;

export function fontPrefs(): FontPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    const line = okLine(p?.line) ? p.line : 1; // 칸을 나누기 전에 저장한 크기와 두께는 연결선에도 쓴다.
    if (p && okFont(p.family) && okSize(p.size) && okSize(p.seq)) return { family: p.family, size: p.size, edge: okSize(p.edge) ? p.edge : p.size, seq: p.seq, line, wire: okLine(p.wire) ? p.wire : line };
  } catch { /* 망가진 기록은 버린다 */ }
  return FIRST;
}

/** 원래 다른 선보다 굵은 도형(망·구역, VPN)은 배수로 적어 두고, 놓을 때 정한 두께에 곱한다. */
export const relativeLine = (style: string): string => style.replace(/strokeWidth=/, 'ddLine=');
export function installLine(ui: any): void {
  const g = ui.editor.graph;
  g.addListener('cellsInserted', (_s: any, e: any) => {
    for (const c of e.getProperty('cells') ?? []) {
      const k = /(?:^|;)ddLine=([\d.]+)/.exec(c.style ?? '')?.[1];
      if (k) g.model.setStyle(c, mxUtils.setStyle(mxUtils.setStyle(c.style, 'ddLine', null), 'strokeWidth', Number(k) * fontPrefs()[c.edge ? 'wire' : 'line']));
    }
  });
}

/** 새 도형과 선이 정한 글꼴과 두께를 쓰게 한다. 이미 그린 것은 바꾸지 않는다. */
export function applyFont(ui: any): void {
  const p = fontPrefs(), g = ui.editor.graph;
  for (const o of [Graph.prototype, g]) {
    for (const k of ['defaultVertexStyle', 'currentVertexStyle']) if (o[k]) o[k] = { ...o[k], fontFamily: p.family, fontSize: String(p.size) };
    for (const k of ['defaultEdgeStyle', 'currentEdgeStyle']) if (o[k]) o[k] = { ...o[k], fontFamily: p.family, fontSize: String(p.edge) };
    for (const [k, w] of [['defaultVertexStyle', p.line], ['currentVertexStyle', p.line], ['defaultEdgeStyle', p.wire], ['currentEdgeStyle', p.wire]] as const) if (o[k]) { if (w === 1) delete o[k].strokeWidth; else o[k].strokeWidth = String(w); }
  }
}

/** 양식의 글자와 선을 정한 글꼴과 두께로 바꾼다. 제목과 설명의 크기 차이는 비율로 지킨다. */
export function withFont(xml: string): string {
  const p = fontPrefs();
  return xml.replace(/style="([^"]*)"( edge="1")?/g, (_m, s: string, edge = '') => {
    const w = edge ? p.wire : p.line, k = edge ? p.edge / FIRST.edge : p.size / FIRST.size;
    let t = s.replace(/fontFamily=Malgun Gothic;fontSize=(\d+)/, (_x, n) => `fontFamily=${p.family};fontSize=${Math.round(Number(n) * k)}`);
    if (w !== 1) t = /strokeWidth=/.test(t) ? t.replace(/strokeWidth=([\d.]+)/, (_x, n) => `strokeWidth=${Number(n) * w}`) : `${t.replace(/;?$/, ';')}strokeWidth=${w};`;
    return `style="${t}"${edge}`;
  });
}

export function fontDialog(ui: any): void {
  const now = fontPrefs(), OTHER = '\n';
  const box = el('form', 'font:14px "Malgun Gothic",sans-serif;line-height:1.5;display:flex;flex-direction:column;gap:10px;height:100%;box-sizing:border-box;'); box.noValidate = true;
  const row = (name: string, ...nodes: Node[]): HTMLElement => { const r = el('label', 'display:flex;align-items:center;gap:8px;'); r.append(el('span', 'width:170px;flex:none;', name), ...nodes); return r; };
  const family = el('select', 'flex:1;min-width:0;'), other = el('input', 'flex:1;min-width:0;'), note = el('div', 'color:#b04340;min-height:21px;'); note.setAttribute('role', 'alert');
  const fonts = [...new Set([...(Menus.prototype.defaultFonts as (string | { fontFamily: string })[]).map((f) => (typeof f === 'string' ? f : f.fontFamily)), now.family])];
  const names: Record<string, string> = { 'Malgun Gothic': '맑은 고딕', Gulim: '굴림', Dotum: '돋움', Batang: '바탕' };
  family.append(...fonts.map((f) => new Option(names[f] ?? f, f)), new Option('직접 입력…', OTHER)); family.value = now.family;
  other.placeholder = 'PC에 설치된 글꼴 이름'; other.setAttribute('aria-label', '글꼴 이름');
  const typed = row('글꼴 이름', other); typed.style.display = 'none';
  family.onchange = () => { typed.style.display = family.value === OTHER ? 'flex' : 'none'; if (family.value === OTHER) other.focus(); };
  const number = (v: number): HTMLInputElement => { const i = el('input', 'width:70px;'); i.type = 'number'; i.min = '6'; i.max = '72'; i.value = String(v); return i; };
  const size = number(now.size), edge = number(now.edge), seq = number(now.seq), line = number(now.line), wire = number(now.wire);
  for (const i of [line, wire]) { i.min = '0.25'; i.max = '12'; i.step = '0.25'; }
  const button = (text: string, main = false): HTMLButtonElement => { const b = el('button', 'padding:0 16px;min-width:80px;', text); b.type = main ? 'submit' : 'button'; b.className = main ? 'geBtn gePrimaryBtn' : 'geBtn'; return b; };
  const done = (): void => { applyFont(ui); ui.hideDialog(); };
  const reset = button('처음 값으로'), cancel = button('취소'), bar = el('div', 'display:flex;justify-content:flex-end;gap:8px;margin-top:auto;');
  reset.onclick = () => { localStorage.removeItem(STORE); done(); }; cancel.onclick = () => ui.hideDialog();
  box.onsubmit = (e) => {
    e.preventDefault();
    const p = { family: family.value === OTHER ? other.value.trim() : family.value, size: size.valueAsNumber, edge: edge.valueAsNumber, seq: seq.valueAsNumber, line: line.valueAsNumber, wire: wire.valueAsNumber };
    if (!okFont(p.family)) { note.textContent = '글꼴 이름을 확인해 주세요.'; return; }
    if (!okSize(p.size) || !okSize(p.edge) || !okSize(p.seq)) { note.textContent = '크기는 6에서 72 사이로 적어 주세요.'; return; }
    if (!okLine(p.line) || !okLine(p.wire)) { note.textContent = '두께는 0.25에서 12 사이로 적어 주세요.'; return; }
    localStorage.setItem(STORE, JSON.stringify(p)); done();
  };
  bar.append(reset, cancel, button('확인', true));
  box.append(el('div', 'font-weight:bold;font-size:16px;', '기본 글꼴과 선'), row('글꼴', family), typed, row('도형 글자 크기', size, el('span', '', 'pt')), row('연결선 글자 크기', edge, el('span', '', 'pt')), row('글로 그린 그림 크기', seq, el('span', '', 'pt')), row('도형 테두리 두께', line, el('span', '', 'pt')), row('연결선 두께', wire, el('span', '', 'pt')),
    el('div', 'color:#5a6472;font-size:12px;', '지금부터 새로 그리는 것에 쓰고, 다음에 켜도 기억합니다. 이미 그린 것은 그대로 둡니다.'), note, bar);
  ui.showDialog(box, 440, 410, true, true); family.focus();
}
