// 속성창: 옮기고 크기를 바꾸는 창, 속성 설명, 최근 바꾼 속성, 도형 위 빠른 크기 칸
import { extendPanels } from './format.ts';
import { helpFor } from './helpText.ts';

/** 최근 목록에 남기는 속성. only는 도형이나 선에만 뜻이 있는 속성이다. */
const PROPS: Record<string, { name: string; only?: 'vertex' | 'edge' }> = {
  fillColor: { name: '채우기', only: 'vertex' }, gradientColor: { name: '그라데이션', only: 'vertex' }, strokeColor: { name: '선 색' }, strokeWidth: { name: '선 두께' }, dashed: { name: '점선' },
  rounded: { name: '둥근 모서리' }, shadow: { name: '그림자' }, sketch: { name: '스케치' }, opacity: { name: '불투명도' }, fontColor: { name: '글꼴 색' }, fontSize: { name: '글꼴 크기' }, fontFamily: { name: '글꼴' },
  align: { name: '글자 가로' }, verticalAlign: { name: '글자 세로' }, startArrow: { name: '선 시작', only: 'edge' }, endArrow: { name: '선 끝', only: 'edge' }, jumpStyle: { name: '선 점프', only: 'edge' },
};
const SWITCH = new Set(['dashed', 'rounded', 'shadow', 'sketch']);
const WORDS: Record<string, string> = { none: '없음', left: '왼쪽', center: '가운데', right: '오른쪽', top: '위', middle: '중간', bottom: '아래', arc: '반원', gap: '끊김', sharp: '꺾임' };
const STORE = 'dd-recent-props', MAX = 6;

const div = (cls: string, text = ''): HTMLDivElement => { const e = document.createElement('div'); e.className = cls; e.textContent = text; return e; };

export function installPanel(ui: any): void {
  extendPanels();
  mxResources.parse('format=속성');
  const first = !mxSettings.getWindowState('format');
  ui.createFormatWindow();
  const win = ui.formatWindow.window, holder = ui.formatContainer.parentNode as HTMLElement;
  holder.classList.add('ddPanel');
  const recent = div('ddRecent'), help = div('ddHelp');
  holder.prepend(recent); holder.append(help);
  installRecent(ui, recent);
  installHelp(ui.formatContainer, help);

  // 오른쪽에 붙이면 도구 모음 아래를 채우고, 도면이 가려지지 않게 자리를 비운다.
  const layout = (): void => {
    const side = /right/.test(win.dockState ?? '') && win.isVisible() && !win.minimized;
    if (side) {
      const top = ui.toolbarContainer.getBoundingClientRect().bottom, bottom = ui.container.getBoundingClientRect().bottom;
      mxWindow.prototype.setSize.call(win, win.div.offsetWidth, bottom - top);
      win.dockState = 'right'; win._dockAnchorBottom = false; win._dockOffsetY = top;
      ui.dockManager.pinToEdge(win);
    }
    // 화면 높이 그대로 떼면 아래쪽 끝에 닿아 다시 붙어 버리므로 줄인다.
    else if (!win.dockState && win.div.classList.contains('ddSide')) mxWindow.prototype.setSize.call(win, win.div.offsetWidth, Math.min(win.div.offsetHeight, 560));
    win.div.classList.toggle('ddSide', side);
    const margin = side ? win.div.offsetWidth + 'px' : '';
    if (ui.diagramContainer.style.marginRight !== margin) { ui.diagramContainer.style.marginRight = ui.tabContainer.style.marginRight = margin; ui.checkTabScrollerOverflow(); ui.editor.graph.sizeDidChange(); }
  };
  if (first) { win.setSize(270, 600); ui.dockManager.dock(win, 'right'); win.setVisible(true); }
  for (const e of [mxEvent.DOCK, mxEvent.UNDOCK, mxEvent.SHOW, mxEvent.HIDE, mxEvent.RESIZE, mxEvent.RESIZE_END, mxEvent.MINIMIZE, mxEvent.NORMALIZE]) win.addListener(e, layout);
  const watch = new ResizeObserver(layout);
  watch.observe(ui.container); watch.observe(ui.menubarContainer);
  ui.refresh(); layout();
  keepCentered(ui);
}

/** 창이나 속성창 크기가 바뀌어도 화면 가로 가운데에 있던 곳을 가운데에 둔다. draw.io는 왼쪽 끝을 붙잡아 용지가 한쪽으로 쏠린다. */
function keepCentered(ui: any): void {
  const box = ui.diagramContainer as HTMLElement, half = (): number => Math.floor(box.clientWidth / 2); // 정수로 나눠야 1px씩 줄여도 오차가 쌓이지 않는다.
  let was = half();
  new ResizeObserver(() => {
    const now = half();
    if (now === was) return;
    ui.editor.graph.sizeDidChange(); // 스크롤 범위를 새 크기에 먼저 맞춘다.
    box.scrollLeft += was - now; was = now;
  }).observe(box);
}

function installHelp(root: HTMLElement, out: HTMLElement): void {
  const idle = '속성 위에 마우스를 올리면 여기에 설명이 나옵니다.';
  const show = (e: Event | null): void => {
    const h = e && helpFor(e.target as Element, root);
    out.replaceChildren(...(h ? [div('ddHelpName', h.name), div('', h.text)] : [div('', idle)]));
  };
  root.addEventListener('mouseover', show); root.addEventListener('focusin', show); root.addEventListener('mouseleave', () => show(null));
  show(null);
}

function installRecent(ui: any, out: HTMLElement): void {
  const graph = ui.editor.graph;
  let list: [string, string][] = [];
  try { list = (JSON.parse(localStorage.getItem(STORE) ?? '[]') as [string, string][]).filter(([k, v]) => Object.hasOwn(PROPS, k) && typeof v === 'string'); } catch { /* 망가진 기록은 버린다 */ }
  const targets = (key: string): any[] => graph.getEditableCells(graph.getSelectionCells()).filter((c: any) => { const only = PROPS[key]!.only; return !only || (only === 'edge') === graph.model.isEdge(c); });
  const apply = (key: string, value: string): void => {
    const cells = targets(key);
    if (!cells.length) return;
    graph.stopEditing(false);
    graph.setCellStyles(key, value, cells);
    ui.fireEvent(new mxEventObject('styleChanged', 'keys', [key], 'values', [value], 'cells', cells));
  };
  const draw = (): void => {
    // 고른 것이 있으면 거기에 쓸 수 있는 속성만 보인다.
    const shown = graph.isSelectionEmpty() ? list : list.filter(([k]) => targets(k).length);
    out.replaceChildren(div('ddRecentTitle', '최근 바꾼 속성'));
    if (!shown.length) out.append(div('ddRecentEmpty', list.length ? '고른 대상에 쓸 수 있는 최근 속성이 없습니다.' : '속성을 바꾸면 여기에 모입니다.'));
    for (const [key, value] of shown) {
      const name = PROPS[key]!.name, b = document.createElement('button');
      const text = SWITCH.has(key) ? (value === '1' ? '켬' : '끔') : WORDS[value] ?? value;
      b.className = 'ddChip'; b.disabled = !targets(key).length;
      b.title = b.disabled ? '적용할 도형이나 선을 먼저 골라 주세요.' : `고른 대상에 “${name}: ${text}”을(를) 적용합니다.`;
      b.append(name);
      if (/color$/i.test(key) && value !== 'none') { const s = document.createElement('span'); s.className = 'ddSwatch'; s.style.background = value; s.title = value; b.append(s); } else b.append(' ' + text);
      b.onclick = () => apply(key, value);
      out.append(b);
    }
  };
  ui.addListener('styleChanged', (_s: any, e: any) => {
    if (e.getProperty('force')) return; // 기본 스타일을 정하거나 지울 때
    const keys: string[] = e.getProperty('keys') ?? [], values: any[] = e.getProperty('values') ?? [];
    keys.forEach((k, i) => { if (Object.hasOwn(PROPS, k) && values[i] != null) list = [[k, String(values[i])] as [string, string], ...list.filter(([x]) => x !== k)].slice(0, MAX); });
    localStorage.setItem(STORE, JSON.stringify(list));
    draw();
  });
  graph.selectionModel.addListener(mxEvent.CHANGE, draw);
  draw();
}

/** 도형을 고르면 나오는 빠른 도구에 너비와 높이 칸을 더한다. */
export function installQuickSize(ui: any): void {
  const graph = ui.editor.graph, bar = ui.inlineToolbar.toolbar as HTMLElement;
  const box = document.createElement('span'); box.className = 'ddSize';
  const cells = (): any[] => graph.getSelectionCells().filter((c: any) => graph.model.isVertex(c) && !c.geometry?.relative && graph.isCellResizable(c));
  const field = (name: string, key: 'width' | 'height'): HTMLInputElement => {
    const i = document.createElement('input'); i.type = 'number'; i.min = '1'; i.title = name; i.setAttribute('aria-label', name);
    i.onchange = () => {
      const v = Number(i.value), list = cells();
      if (!(v >= 1) || !list.length) { update(); return; }
      graph.resizeCells(list, list.map((c) => { const g = c.geometry; return new mxRectangle(g.x, g.y, key === 'width' ? v : g.width, key === 'height' ? v : g.height); }));
    };
    // 도면 안에 있는 칸이라, 입력이 도형 이동이나 단축키(Delete 등)로 넘어가지 않게 막는다.
    for (const t of ['mousedown', 'pointerdown', 'dblclick', 'keyup', 'keypress']) i.addEventListener(t, (e) => e.stopPropagation());
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); });
    return i;
  };
  const w = field('너비', 'width'), h = field('높이', 'height');
  const update = (): void => {
    const g = cells()[0]?.geometry;
    box.style.display = g ? 'inline-flex' : 'none';
    if (g) { w.value = String(Math.round(g.width)); h.value = String(Math.round(g.height)); }
  };
  box.append(w, '×', h); bar.append(box);
  graph.selectionModel.addListener(mxEvent.CHANGE, update); graph.model.addListener(mxEvent.CHANGE, update);
  update();
}
