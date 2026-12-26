// 속성창에 더하는 칸: 모서리 반경, 도형 간격, 그림자, 배경 그림, 글자 위치·간격·회전·효과, 클릭 동작
import { popupLink, popupText } from './effects.ts';
import { translateProperties } from './words.ts';

type Value = string | number;
type Change = Record<string, string | null>;
const num = (v: unknown, d: number): number => { const n = parseFloat(String(v)); return Number.isFinite(n) ? n : d; };
const round = (v: number): number => Math.round(v * 10) / 10;

export function row(label: string, ...parts: (Node | string)[]): HTMLElement {
  const r = document.createElement('div'), l = document.createElement('div');
  r.className = 'ddRow'; l.textContent = label; r.append(l, ...parts);
  return r;
}
function input(type: string, name: string): HTMLInputElement {
  const i = document.createElement('input'); i.type = type; i.title = name; i.setAttribute('aria-label', name);
  // Enter가 도면으로 넘어가면 글자 편집이 시작되므로 막는다.
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); i.blur(); } });
  return i;
}
function select(name: string, options: [string, string][]): HTMLSelectElement {
  const s = document.createElement('select'); s.title = name; s.setAttribute('aria-label', name);
  for (const [v, t] of options) s.add(new Option(t, v));
  return s;
}

/** 속성창 한 부분에서 고른 도형의 스타일을 읽고 쓴다. */
class Fields {
  readonly ui: any; readonly graph: any; readonly cells: any[];
  private shows: (() => void)[] = [];
  constructor(panel: any) {
    this.ui = panel.editorUi; this.graph = this.ui.editor.graph; this.cells = this.graph.getSelectionCells();
    const show = (): void => this.shows.forEach((f) => f());
    this.graph.model.addListener(mxEvent.CHANGE, show);
    panel.listeners.push({ destroy: () => this.graph.model.removeListener(show) });
  }
  states(): any[] { return this.cells.map((c) => this.graph.view.getState(c)).filter(Boolean); }
  onShow(f: () => void): void { this.shows.push(f); f(); }
  set(make: Change | ((state: any) => Change)): void {
    const cells = this.graph.getEditableCells(this.cells), done: Change = {};
    if (!cells.length) return;
    this.graph.stopEditing(false);
    this.graph.model.beginUpdate();
    try {
      for (const c of cells) {
        const st = this.graph.view.getState(c);
        if (!st) continue;
        for (const [k, v] of Object.entries(typeof make === 'function' ? make(st) : make)) { this.graph.setCellStyles(k, v, [c]); done[k] = v; }
      }
      const keys = Object.keys(done);
      // 배경 그림과 클릭 효과처럼 도형마다 다른 것은 새 도형의 기본값으로 물려주지 않는다.
      if (keys.every((k) => !/^(image|hover|label|text|letter|line)/.test(k))) this.ui.fireEvent(new mxEventObject('styleChanged', 'keys', keys, 'values', keys.map((k) => done[k]), 'cells', cells));
    } finally { this.graph.model.endUpdate(); }
  }
  /** 고른 도형의 값이 서로 다르면 "혼합"으로 보인다. */
  bind(i: HTMLInputElement | HTMLSelectElement, get: (state: any) => Value, put: (value: string) => void, valid = (v: string): boolean => v !== ''): void {
    const show = (): void => {
      if (document.activeElement === i && i instanceof HTMLInputElement && i.type === 'number' && !done) return;
      const all = new Set(this.states().map((s) => String(get(s))));
      i.value = all.size === 1 ? [...all][0]! : i.type === 'color' ? '#808080' : '';
      if (i instanceof HTMLInputElement) i.placeholder = all.size > 1 ? '혼합' : '';
    };
    let done = false;
    i.addEventListener('change', () => { done = true; if (valid(i.value)) put(i.value); show(); done = false; });
    this.onShow(show);
  }
  number(name: string, min: number, max: number, get: (state: any) => number, put: (v: number) => void): HTMLInputElement {
    const i = input('number', name); i.min = String(min); i.max = String(max);
    this.bind(i, (s) => round(get(s)), (v) => put(Math.min(max, Math.max(min, Number(v)))));
    return i;
  }
  color(name: string, get: (state: any) => unknown, put: (v: string) => void): HTMLInputElement {
    const i = input('color', name);
    this.bind(i, (s) => { const v = String(get(s) ?? ''); return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '#808080'; }, put);
    return i;
  }
}

function shadowRows(f: Fields, out: HTMLElement, text: boolean): void {
  const pre = text ? 'textShadow' : 'shadow', on: Change = { [pre]: '1' }, title = text ? '글자 그림자 ' : '그림자 ';
  const get = (s: any): any => ((text ? s.text : s.shape) ?? s.shape).getShadowStyle();
  const polar = (s: any): { angle: number; far: number } => { const d = get(s), x = num(d.dx, 0), y = num(d.dy, 0); return { angle: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, far: Math.hypot(x, y) }; };
  // 방향을 잃지 않도록 거리는 0보다 조금 크게 둔다.
  const place = (angle: number, far: number): Change => { const a = angle * Math.PI / 180, d = Math.max(0.01, far); return { ...on, [pre + 'OffsetX']: String(Math.round(Math.cos(a) * d * 1000) / 1000), [pre + 'OffsetY']: String(Math.round(Math.sin(a) * d * 1000) / 1000) }; };
  out.append(
    row(title + '색', f.color(title + '색', (s) => get(s).color, (v) => f.set({ ...on, [pre + 'Color']: v }))),
    row(title + '방향', f.number(title + '방향', 0, 360, (s) => polar(s).angle, (v) => f.set((s) => place(v, polar(s).far))), '°'),
    row(title + '거리', f.number(title + '거리', 0, 200, (s) => polar(s).far, (v) => f.set((s) => place(polar(s).angle, v))), 'pt'),
    row(title + '흐림', f.number(title + '흐림', 0, 100, (s) => num(get(s).blur, 0), (v) => f.set({ ...on, [pre + 'Blur']: String(v) })), 'pt'),
    row(title + '진하기', f.number(title + '진하기', 0, 100, (s) => num(get(s).opacity, 100), (v) => f.set({ ...on, [pre + 'Opacity']: String(v) })), '%'),
  );
}

/** 그림 파일을 도면에 넣을 크기(긴 쪽 1600px까지)로 줄여 읽는다. */
async function readPicture(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const w = img.naturalWidth || 400, h = img.naturalHeight || 400, k = Math.min(1, 1600 / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    // 스타일에서는 ;가 구분자라 ;base64를 뺀다(draw.io 방식).
    return c.toDataURL(/jpe?g$/i.test(file.type) ? 'image/jpeg' : 'image/png', 0.9).replace(';base64,', ',');
  } finally { URL.revokeObjectURL(url); }
}

function pictureRows(f: Fields, out: HTMLElement): void {
  // 처음부터 그림인 도형은 draw.io의 그림 편집을 쓴다.
  if (!f.states().length || f.states().some((s) => !f.graph.model.isVertex(s.cell) || s.cell.geometry?.relative || (s.style.image && !s.style.imageScale))) return;
  const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.style.display = 'none'; file.className = 'ddPicture';
  file.onchange = async () => {
    const one = file.files?.[0]; file.value = '';
    if (!one) return;
    try {
      const image = await readPicture(one);
      // 네모가 아닌 도형은 그림이 모서리로 삐져나오지 않게 작게 시작한다.
      f.set((s) => ({ image, imageAspect: s.style.imageAspect ?? '1', imageScale: s.style.imageScale ?? (s.shape instanceof mxRectangleShape ? '100' : '70') }));
    } catch { f.ui.alert('그림 파일을 읽지 못했습니다. PNG, JPG, GIF, BMP, SVG 파일인지 확인해 주세요.'); }
  };
  const pick = mxUtils.button('고르기…', () => file.click()), clear = mxUtils.button('지우기', () => f.set({ image: null, imageScale: null, imageAspect: null }));
  const has = (): boolean => f.states().some((s) => s.style.image && s.style.imageScale);
  const size = row('그림 크기', f.number('그림 크기', 5, 100, (s) => num(s.style.imageScale, 100), (v) => f.set({ imageScale: String(v) })), '%');
  const fit = select('그림 맞춤', [['1', '비율 유지'], ['0', '도형에 꽉 채우기']]);
  f.bind(fit, (s) => String(s.style.imageAspect ?? 1), (v) => f.set({ imageAspect: v }));
  const fitRow = row('그림 맞춤', fit);
  f.onShow(() => { const on = has(); clear.style.display = on ? '' : 'none'; size.hidden = fitRow.hidden = !on; });
  out.append(row('배경 그림', file, pick, clear), size, fitRow);
}

const PLACES: [string, string][] = [['left top', '왼쪽 상단'], ['center top', '위쪽'], ['right top', '오른쪽 상단'], ['left middle', '왼쪽'], ['center middle', '가운데'], ['right middle', '오른쪽'], ['left bottom', '왼쪽 하단'], ['center bottom', '아래쪽'], ['right bottom', '오른쪽 하단'],
  ['out center top', '도형 바깥 위'], ['out center bottom', '도형 바깥 아래'], ['out left middle', '도형 바깥 왼쪽'], ['out right middle', '도형 바깥 오른쪽']];
const OPPOSITE: Record<string, string> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top', center: 'center', middle: 'middle' };

function resetOffset(f: Fields): void {
  for (const c of f.graph.getEditableCells(f.cells)) {
    const g = c.geometry;
    if (!g?.offset || g.relative) continue;
    const n = g.clone(); n.offset = null; f.graph.model.setGeometry(c, n);
  }
}
/** draw.io의 위치 목록은 글자를 도형 밖으로 보낸다. 안쪽 자리를 기본으로 하는 목록으로 바꾼다. */
function placeSelect(f: Fields, old: HTMLSelectElement): void {
  const s = select('위치', PLACES); s.style.cssText = old.style.cssText; s.className = old.className;
  f.bind(s, ({ style: q }) => {
    const h = q.labelPosition ?? 'center', v = q.verticalLabelPosition ?? 'middle';
    return h === 'center' && v === 'middle' ? `${q.align ?? 'center'} ${q.verticalAlign ?? 'middle'}` : `out ${h} ${v}`;
  }, (value) => {
    const [h, v] = value.replace('out ', '').split(' ') as [string, string], out = value.startsWith('out');
    f.graph.model.beginUpdate();
    try {
      resetOffset(f);
      f.set((st) => ({
        labelPosition: out ? h : 'center', verticalLabelPosition: out ? v : 'middle', align: out ? OPPOSITE[h]! : h, verticalAlign: out ? OPPOSITE[v]! : v,
        ...(out && h !== 'center' ? (String(st.style.labelPerimeter) === '0' ? {} : { labelPerimeter: '1' }) : { labelPerimeter: null }),
      }));
    } finally { f.graph.model.endUpdate(); }
  });
  old.replaceWith(s);
}

/** 서식 없는 글자는 간격을 줄 수 없으므로 서식 있는 글자로 바꾼다. */
function makeRich(f: Fields): void {
  for (const c of f.graph.getEditableCells(f.cells)) {
    const st = f.graph.view.getState(c);
    if (!st || f.graph.isHtmlLabel(c)) continue;
    f.graph.cellLabelChanged(c, mxUtils.htmlEntities(f.graph.convertValueToString(c) ?? '', false).replace(/\n/g, '<br>'));
    f.graph.setCellStyles('html', '1', [c]);
  }
}

function textRows(f: Fields, out: HTMLElement): void {
  const spacing = (key: string, v: number, none: number): void => { f.graph.model.beginUpdate(); try { makeRich(f); f.set({ [key]: v === none ? null : String(v) }); } finally { f.graph.model.endUpdate(); } };
  out.append(
    row('글자 간격', f.number('글자 간격', -10, 100, (s) => num(s.style.letterSpacing, 0), (v) => spacing('letterSpacing', v, 0)), 'pt'),
    row('줄 간격', f.number('줄 간격', 50, 500, (s) => num(s.style.lineHeight, 120), (v) => spacing('lineHeight', v, 120)), '%'),
  );
  if (f.cells.every((c) => f.graph.model.isVertex(c) && !c.geometry?.relative)) {
    const move = input('checkbox', '글자 끌어 옮기기');
    f.onShow(() => { move.checked = f.states().length > 0 && f.states().every((s) => String(s.style.movableLabel) === '1'); });
    move.onchange = () => {
      f.graph.model.beginUpdate();
      try { if (!move.checked) resetOffset(f); f.set({ movableLabel: move.checked ? '1' : null }); } finally { f.graph.model.endUpdate(); }
      f.graph.selectionCellsHandler.refresh(); };
    out.append(
      row('글자 회전', f.number('글자 회전', -360, 360, (s) => num(s.style.labelAngle, 0), (v) => f.set({ labelAngle: v % 360 ? String(v) : null })), '°'),
      row('글자 끌어 옮기기', move),
    );
  }
  shadowRows(f, out, true);

  const hover = input('checkbox', '마우스 오버 효과');
  const color = row('오버 색', f.color('오버 색', (s) => s.style.hoverColor, (v) => f.set({ hoverColor: v })));
  const scale = row('오버 크기', f.number('오버 크기', 50, 300, (s) => num(s.style.hoverScale, 100), (v) => f.set({ hoverScale: String(v) })), '%');
  hover.onchange = () => f.set(hover.checked ? { hoverColor: '#1f4e87', hoverScale: '110' } : { hoverColor: null, hoverScale: null });
  f.onShow(() => { hover.checked = f.states().some((s) => s.style.hoverColor || s.style.hoverScale); color.hidden = scale.hidden = !hover.checked; });
  out.append(row('마우스 오버 효과', hover), color, scale);
}

/** 한 도형을 눌렀을 때 할 일. draw.io의 링크 자리에 저장한다. */
function clickRows(f: Fields, out: HTMLElement): void {
  if (f.cells.length !== 1) return;
  const cell = f.cells[0], link = (): string => f.graph.getLinkForCell(cell) ?? '';
  const kindOf = (l: string): string => (!l ? '' : popupText(l) !== null ? 'popup' : l.startsWith('data:page/id,') ? 'page' : l.startsWith('data:') ? 'other' : 'url');
  const kind = select('클릭 동작', [['', '없음'], ['url', '웹 주소 열기'], ['page', '페이지 이동'], ['popup', '팝업 글 보기'], ['other', '사용자 지정']]);
  const text = input('text', '클릭 내용'), pages = select('이동할 페이지', []), line = row('', text, pages);
  const put = (v: string): void => { if (f.graph.isCellEditable(cell)) f.graph.setLinkForCell(cell, v || null); };
  const show = (): void => {
    const l = link(), k = kind.value;
    line.hidden = k === '' || k === 'other'; text.hidden = k === 'page'; pages.hidden = k !== 'page';
    line.firstElementChild!.textContent = k === 'url' ? '주소' : k === 'page' ? '페이지' : '글';
    text.placeholder = k === 'url' ? 'https://' : '';
    pages.replaceChildren(...(f.ui.pages ?? []).map((p: any) => new Option(p.getName(), p.getId())));
    if (kindOf(l) === k) { if (k === 'page') pages.value = l.slice('data:page/id,'.length); else text.value = popupText(l) ?? (k === 'url' ? l : ''); } else text.value = '';
  };
  let last = '';
  f.onShow(() => { const l = link(); if (l === last && kind.value) return; last = l; kind.value = kindOf(l); show(); });
  kind.onchange = () => {
    if (kind.value === 'other') { f.ui.actions.get('editLink').funct(); return; }
    show();
    if (kind.value === 'page') put('data:page/id,' + pages.value); else if (!kind.value) put('');
  };
  pages.onchange = () => put('data:page/id,' + pages.value);
  text.onchange = () => {
    const v = text.value.trim();
    put(!v ? '' : kind.value === 'popup' ? popupLink(v) : /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v);
  };
  out.append(row('클릭 동작', kind), line);
}

/** draw.io 속성창의 각 부분 끝에 칸을 붙이고, 접힌 부분을 처음부터 펼친다. */
export function extendPanels(): void {
  const section = BaseFormatPanel.prototype.createCollapsibleSection;
  BaseFormatPanel.prototype.createCollapsibleSection = function (this: any, title: string): any { return section.call(this, title, false); };
  EditorUi.prototype.propertiesCollapsed = false;
  translateProperties();

  const options = DiagramFormatPanel.prototype.addOptions;
  DiagramFormatPanel.prototype.addOptions = function (this: any): any {
    const out = options.apply(this, arguments), run = (key: string) => (): void => this.editorUi.actions.get(key).funct();
    out.append(row('안내선', mxUtils.button('세로', run('ddGuideV')), mxUtils.button('가로', run('ddGuideH'))));
    return out;
  };

  // draw.io는 어두운 화면에서 견본을 밝은 색과 어두운 색으로 반씩 나눠 칠한다. 도면에 보이는 색 하나로만 칠한다.
  StyleFormatPanel.prototype.initColorSchemeButton = function (button: HTMLElement, scheme: any): void {
    if (!scheme?.fill || scheme.fill === 'none' || scheme.gradient) return;
    button.style.background = mxUtils.getLightDarkColor(scheme.fill).cssText;
    if (scheme.stroke) button.style.borderColor = mxUtils.getLightDarkColor(scheme.stroke).cssText;
  };

  const stroke = StyleFormatPanel.prototype.addStroke;
  StyleFormatPanel.prototype.addStroke = function (this: any): any {
    const out = stroke.apply(this, arguments);
    if (!this.editorUi.getSelectionState().rounded) return out;
    const f = new Fields(this);
    out.append(row('모서리 반경', f.number('모서리 반경', 0, 999, (s) => radiusOf(f.graph, s), (r) => f.set(r ? { rounded: '1', absoluteArcSize: '1', arcSize: String(r * 2) } : { rounded: '0' })), 'pt'));
    return out;
  };

  const effects = StyleFormatPanel.prototype.addEffects;
  StyleFormatPanel.prototype.addEffects = function (this: any): any {
    const out = effects.apply(this, arguments), f = new Fields(this);
    if (f.states().length) { shadowRows(f, out, false); pictureRows(f, out); }
    return out;
  };

  const font = TextFormatPanel.prototype.addFont;
  TextFormatPanel.prototype.addFont = function (this: any): any {
    const out = font.apply(this, arguments), f = new Fields(this);
    if (f.graph.isEditing() || !f.states().length) return out;
    const old = [...out.querySelectorAll('select')].find((s) => s.title === mxResources.get('position'));
    if (old && f.cells.every((c) => f.graph.model.isVertex(c) && !c.geometry?.relative)) placeSelect(f, old);
    textRows(f, out); clickRows(f, out);
    return out;
  };

  const distribute = ArrangePanel.prototype.addDistribute;
  ArrangePanel.prototype.addDistribute = function (this: any): any {
    const out = distribute.apply(this, arguments), graph = this.editorUi.editor.graph;
    const i = input('number', '도형 간격'); i.min = '0'; i.value = localStorage.getItem('dd-gap') || '20';
    const button = (text: string, across: boolean): HTMLElement => mxUtils.button(text, () => {
      const gap = Number(i.value);
      if (i.value === '' || !(gap >= 0)) { i.value = '20'; return; }
      localStorage.setItem('dd-gap', i.value);
      spaceCells(graph, across, gap);
    });
    out.append(row('도형 간격', i, 'pt', button('가로', true), button('세로', false)));
    return out;
  };
}

/** 화면에 그려지는 모서리 반경(pt). draw.io는 사각형 계열만 기본값을 짧은 변의 비율(%)로 적는다. */
function radiusOf(graph: any, s: any): number {
  const st = s.style, short = Math.min(s.width, s.height) / graph.view.scale;
  if (String(st.rounded ?? 0) !== '1') return 0;
  const box = graph.model.isVertex(s.cell) && (s.shape instanceof mxRectangleShape || s.shape instanceof mxSwimlane);
  return !box ? num(st.arcSize, 20) / 2 : String(st.absoluteArcSize ?? 0) === '1' ? Math.min(short / 2, num(st.arcSize, 20) / 2) : short * Math.min(50, num(st.arcSize, 15)) / 100;
}

/** 맨 왼쪽(맨 위) 도형은 그대로 두고, 나머지를 정한 간격으로 차례로 놓는다. */
function spaceCells(graph: any, across: boolean, gap: number): void {
  const at = across ? 'x' : 'y', size = across ? 'width' : 'height', k = graph.view.scale;
  const list = graph.getMovableCells(graph.model.getTopmostCells(graph.getSelectionCells())).filter((c: any) => graph.model.isVertex(c) && !c.geometry?.relative)
    .map((c: any) => graph.view.getState(c)).filter(Boolean).map((s: any) => ({ cell: s.cell, at: s[at] / k, size: s[size] / k })).sort((a: any, b: any) => a.at - b.at);
  if (list.length < 2) return;
  const undo = graph.beginArrange();
  try {
    let next = list[0].at + list[0].size + gap;
    for (const s of list.slice(1)) {
      const d = Math.round((next - s.at) * 100) / 100;
      graph.translateCell(s.cell, across ? d : 0, across ? 0 : d);
      next += s.size + gap;
    }
  } finally { graph.endArrange(undo); }
}
