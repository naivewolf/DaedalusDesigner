// 직접 그어 두는 안내선. 위치는 페이지 뿌리 셀의 스타일(ddGuides=v100,h250.5)에 두어 저장과 되돌리기가 도형과 똑같이 된다.
export interface Guide { dir: 'v' | 'h'; at: number }

const KEY = 'ddGuides', NEAR = 4; // 마우스로 잡을 수 있는 거리(화면 픽셀)
const SVG = 'http://www.w3.org/2000/svg';
const round = (n: number): number => Math.round(n * 100) / 100;

export function readGuides(root: any): Guide[] {
  const s = new RegExp(`(?:^|;)${KEY}=([^;]*)`).exec(String(root?.style ?? ''))?.[1] ?? '';
  return [...s.matchAll(/([vh])(-?\d+(?:\.\d+)?)/g)].map((m) => ({ dir: m[1] as 'v' | 'h', at: Number(m[2]) }));
}
export function guidesStyle(style: string | null, list: Guide[]): string {
  return mxUtils.setStyle(style ?? '', KEY, list.length ? list.map((g) => g.dir + round(g.at)).join(',') : null);
}

export function installGuides(ui: any): void {
  const graph = ui.editor.graph, view = graph.view, model = graph.model, box = graph.container as HTMLElement;
  const list = (): Guide[] => readGuides(model.root);
  const save = (next: Guide[]): void => model.setStyle(model.root, guidesStyle(model.root.style, next));
  const screen = (g: Guide): number => (g.at + (g.dir === 'v' ? view.translate.x : view.translate.y)) * view.scale;
  /** 용지 전체(여러 장이면 모두)의 자리, 도면 단위 */
  const paper = (): { x: number; y: number; w: number; h: number } => {
    const p = graph.getPageLayout(), w = graph.pageFormat.width * graph.pageScale, h = graph.pageFormat.height * graph.pageScale;
    return { x: p.x * w, y: p.y * h, w: p.width * w, h: p.height * h };
  };

  const layer = document.createElementNS(SVG, 'g');
  layer.setAttribute('class', 'ddGuides');
  const tip = document.createElement('div'); tip.className = 'ddGuideTip'; document.body.append(tip);
  let drag: { i: number; g: Guide; out: boolean } | null = null;
  const draw = (): void => {
    const pane = view.getOverlayPane();
    if (layer.parentNode !== pane) pane.insertBefore(layer, pane.firstChild);
    const p = paper(), k = view.scale, x = (p.x + view.translate.x) * k, y = (p.y + view.translate.y) * k;
    layer.replaceChildren(...list().map((g, i) => {
      const it = drag?.i === i ? drag.g : g, at = String(screen(it)), l = document.createElementNS(SVG, 'line');
      const v = it.dir === 'v';
      l.setAttribute('x1', v ? at : String(x)); l.setAttribute('x2', v ? at : String(x + p.w * k)); l.setAttribute('y1', v ? String(y) : at); l.setAttribute('y2', v ? String(y + p.h * k) : at);
      if (drag?.i === i && drag.out) l.setAttribute('opacity', '0.3');
      return l;
    }));
  };
  model.addListener(mxEvent.CHANGE, draw); graph.addListener(mxEvent.SIZE, draw);
  for (const e of [mxEvent.SCALE, mxEvent.TRANSLATE, mxEvent.SCALE_AND_TRANSLATE]) view.addListener(e, draw);

  const point = (e: PointerEvent): any => mxUtils.convertPoint(box, e.clientX, e.clientY);
  /** 마우스 아래의 안내선. 도형이나 선이 있으면 그쪽이 먼저다(영역 상자의 빈 곳은 잡을 수 있다). */
  const hit = (e: PointerEvent): number => {
    if (!graph.isEnabled() || graph.isEditing() || ui.isDrawing?.() || !(e.target === box || (e.target instanceof SVGElement && !view.getOverlayPane().contains(e.target)))) return -1;
    const q = point(e), all = list();
    let best = -1, d = NEAR + 0.01;
    all.forEach((g, i) => { const n = Math.abs(screen(g) - (g.dir === 'v' ? q.x : q.y)); if (n < d) { d = n; best = i; } });
    if (best < 0) return -1;
    const cell = graph.getCellAt(q.x, q.y);
    return !cell || graph.isSwimlane(cell) || String(graph.getCurrentCellStyle(cell).container) === '1' ? best : -1;
  };
  const cursor = (dir: string): void => { box.classList.toggle('ddGuideV', dir === 'v'); box.classList.toggle('ddGuideH', dir === 'h'); };
  const stop = (): void => {
    drag = null; tip.style.display = 'none'; cursor('');
    window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', stop, true); window.removeEventListener('keydown', escape, true);
    draw();
  };
  const move = (e: PointerEvent): void => {
    if (!drag) return;
    e.stopImmediatePropagation();
    const q = point(e), v = drag.g.dir === 'v', p = paper();
    const raw = (v ? q.x / view.scale - view.translate.x : q.y / view.scale - view.translate.y);
    drag.g.at = graph.gridEnabled && !e.altKey ? graph.snap(raw) : Math.round(raw);
    drag.out = v ? raw < p.x || raw > p.x + p.w : raw < p.y || raw > p.y + p.h;
    tip.textContent = drag.out ? '놓으면 지워집니다' : `${v ? '가로' : '세로'} 위치 ${drag.g.at}`;
    tip.style.display = 'block'; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px';
    draw();
  };
  const up = (e: PointerEvent): void => {
    if (!drag) return;
    e.stopImmediatePropagation();
    const { i, g, out } = drag, all = list(), was = all[i];
    stop();
    if (!was || (!out && was.at === g.at)) return;
    save(out ? all.filter((_x, k) => k !== i) : all.map((x, k) => (k === i ? g : x)));
  };
  const escape = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(); } };
  box.addEventListener('pointermove', (e) => { if (!drag && !e.buttons) { const i = hit(e); cursor(i < 0 ? '' : list()[i]!.dir); } }, true);
  box.addEventListener('pointerdown', (e) => {
    const i = e.button === 0 ? hit(e) : -1;
    if (i < 0) return;
    e.preventDefault(); e.stopImmediatePropagation();
    drag = { i, g: { ...list()[i]! }, out: false };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', stop, true); window.addEventListener('keydown', escape, true);
  }, true);

  // 도형을 끌 때 안내선에도 붙는다. 다른 축으로는 붙지 않게 아주 먼 곳에 둔다.
  const handler = graph.graphHandler, states = handler.getGuideStates;
  handler.getGuideStates = function (): any[] {
    return states.apply(this, arguments).concat(list().map((g) => (g.dir === 'v' ? new mxRectangle(screen(g), -1e6, 0, 0) : new mxRectangle(-1e6, screen(g), 0, 0))));
  };

  /** 지금 보이는 곳의 가운데에 긋는다. 이미 선이 있으면 옆으로 비킨다. */
  const add = (dir: 'v' | 'h'): void => {
    const v = dir === 'v', p = paper(), all = list(), k = view.scale;
    const lo = v ? p.x : p.y, hi = lo + (v ? p.w : p.h), mid = v ? (box.scrollLeft + box.clientWidth / 2) / k - view.translate.x : (box.scrollTop + box.clientHeight / 2) / k - view.translate.y;
    let at = Math.round(Math.min(hi, Math.max(lo, mid)) / 10) * 10;
    while (all.some((g) => g.dir === dir && Math.abs(g.at - at) < 10)) at += at + 20 > hi ? lo - at : 20;
    save([...all, { dir, at }]);
  };
  const action = (key: string, label: string, fn: () => void, on: () => boolean = () => graph.isEnabled()): void => { const a = ui.actions.addAction(key, () => { if (on()) fn(); }); a.label = label; a.isEnabled = on; };
  action('ddGuideV', '세로 안내선 추가', () => add('v')); action('ddGuideH', '가로 안내선 추가', () => add('h'));
  action('ddGuideClear', '안내선 모두 지우기', () => save([]), () => graph.isEnabled() && list().length > 0);
  const menu = ui.menus.get('view'), items = menu.funct;
  menu.funct = (m: any, parent: any): void => { items(m, parent); ui.menus.addMenuItems(m, ['-', 'ddGuideV', 'ddGuideH', 'ddGuideClear'], parent); };
  draw();
}
