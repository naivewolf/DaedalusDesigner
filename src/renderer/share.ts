// 속성 공유: 묶어 둔 도형과 선 가운데 하나의 속성을 바꾸면 나머지도 함께 바뀐다. 묶음 번호는 스타일의 ddShare에 있어 저장과 복사를 따라간다.

const KEY = 'ddShare', MARK = 'dd-share-mark';
/** draw.io의 "스타일 복사"에 없는 속성창 항목 */
const MORE = ['fillOpacity', 'strokeOpacity', 'textOpacity', 'labelAngle', 'hoverColor', 'hoverScale'];

/** 묶음을 구분하는 이름표 색. 흰 글자가 읽히는 것만 쓴다. */
const COLORS = ['#1f5fa8', '#b3431e', '#2e7d32', '#7b3fa0', '#a3195b', '#00707a', '#7a5a00', '#4a5568'];

const idIn = (style: unknown): string | null => new RegExp(`(?:^|;)${KEY}=([^;]+)`).exec(String(style ?? ''))?.[1] ?? null;
const parse = (style: unknown): Record<string, string> => Object.fromEntries(String(style ?? '').split(';').filter((p) => p.includes('=')).map((p) => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));

/** 돌려주는 함수는 주어진 것이 든 묶음의 번호와 개수를 글로 적는다(화면 아래 줄에 쓴다). */
export function installShare(ui: any): (cells: any[]) => string {
  const graph = ui.editor.graph, model = graph.model;
  const edgeOnly = new Set<string>(Graph.edgeStyles), keys = [...new Set<string>([...Graph.cellStyles, ...MORE])];
  const fits = (key: string, from: any, to: any): boolean => !edgeOnly.has(key) || (!!from.edge && !!to.edge);

  /** 모든 탭에서 같은 묶음에 든 것 */
  const members = (id: string): { cell: any; page: any }[] => {
    const out: { cell: any; page: any }[] = [];
    const visit = (cell: any, page: any): void => { if (idIn(cell.style) === id) out.push({ cell, page }); for (const c of cell.children ?? []) visit(c, page); };
    visit(model.root, null);
    for (const page of ui.pages ?? []) if (page !== ui.currentPage) { ui.updatePageRoot(page); visit(page.root, page); }
    return out;
  };
  const write = (cell: any, page: any, style: string): void => {
    if (style === cell.style) return;
    if (!page) { model.setStyle(cell, style); return; }
    // 보고 있지 않은 탭은 바뀐 탭으로 표시해야 저장된다. 되돌릴 때는 execute가 다시 불려 두 값을 맞바꾼다.
    model.execute({ execute: () => { const old = cell.style; cell.style = style; style = old; page.invalidateNode(); } });
  };

  // 되돌리기 단계가 닫히기 직전에 나머지를 바꿔, 되돌리기 한 번으로 모두 돌아가게 한다.
  model.addListener(mxEvent.BEFORE_UNDO, (_s: any, e: any) => {
    const changes: { id: string; from: any; key: string; value: string | null }[] = [];
    for (const c of e.getProperty('edit').changes) {
      if (!(c instanceof mxStyleChange)) continue;
      const id = idIn(c.style);
      if (!id || idIn(c.previous) !== id) continue; // 방금 묶거나 푼 것
      const was = parse(c.previous), now = parse(c.style);
      for (const key of keys) if (was[key] !== now[key]) changes.push({ id, from: c.cell, key, value: now[key] ?? null });
    }
    for (const id of new Set(changes.map((c) => c.id))) for (const { cell, page } of members(id)) {
      if (!graph.isCellEditable(cell)) continue; // 잠긴 것은 바꾸지 않는다.
      write(cell, page, changes.filter((c) => c.id === id && fits(c.key, c.from, cell)).reduce((s, c) => mxUtils.setStyle(s, c.key, c.value), cell.style));
    }
  });

  const picked = (): any[] => graph.getEditableCells(graph.getSelectionCells());
  const update = (fn: () => void): void => { graph.stopEditing(false); model.beginUpdate(); try { fn(); } finally { model.endUpdate(); } };
  const share = ui.actions.addAction('ddShare', () => update(() => {
    const cells = picked(), from = cells.find((c) => idIn(c.style)) ?? cells[0], id = idIn(from.style) ?? Editor.guid(), look = graph.getCellStyle(from, false);
    for (const cell of cells) {
      if (idIn(cell.style) === id) continue;
      const mine = graph.getCellStyle(cell, false);
      let style = cell.style ?? '';
      if (cell !== from) for (const key of keys) if (fits(key, from, cell) && String(look[key]) !== String(mine[key])) style = mxUtils.setStyle(style, key, look[key] ?? null);
      model.setStyle(cell, mxUtils.setStyle(style, KEY, id));
    }
  }));
  share.label = '속성 공유'; share.isEnabled = () => picked().length > 1;
  const stop = ui.actions.addAction('ddUnshare', () => update(() => { for (const c of picked()) model.setStyle(c, mxUtils.setStyle(c.style, KEY, null)); }));
  stop.label = '속성 공유 해제'; stop.isEnabled = () => picked().some((c) => idIn(c.style));

  // 공유한 것마다 묶음 번호가 든 작은 아이콘이나 "공유 1" 이름표를 붙인다. 화면에만 그리므로 저장, 인쇄, 내보내기에는 들어가지 않는다.
  const numbers = new WeakMap<object, Map<string, number>>(); // 파일마다 묶음을 처음 본 순서. 다른 묶음을 풀어도 번호와 색이 바뀌지 않는다.
  const numberOf = (id: string): number => {
    const file = ui.getCurrentFile() ?? ui, all = numbers.get(file) ?? new Map<string, number>();
    numbers.set(file, all);
    if (!all.has(id)) all.set(id, all.size + 1);
    return all.get(id)!;
  };
  const mode = (): string => localStorage.getItem(MARK) ?? 'icon';
  const badges = new WeakMap<object, { key: string; overlay: any }>(), overlays = graph.getCellOverlays;
  const label = (cell: any, id: string): any => {
    const no = numberOf(id), small = mode() !== 'label', key = [id, no, small].join();
    const old = badges.get(cell);
    if (old?.key === key) return old.overlay;
    const text = small ? String(no) : `공유 ${no}`, w = small ? 9 + text.length * 6 : 28 + text.length * 5, h = small ? 15 : 17;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${small ? 7.5 : 4}" fill="${COLORS[(no - 1) % COLORS.length]}"/><text x="${w / 2}" y="${h - 4}" text-anchor="middle" font-family="Malgun Gothic,sans-serif" font-size="11" font-weight="bold" fill="#fff">${text}</text></svg>`;
    const overlay = new mxCellOverlay(new mxImage('data:image/svg+xml,' + encodeURIComponent(svg), w, h), `누르면 이 탭의 공유 ${no}을(를) 모두 고릅니다.`, null, null, null, 'pointer');
    // 축소해도 읽을 수 있는 크기로, 도형의 왼쪽 위나 선 가운데의 위에 둔다.
    const place = overlay.getBounds;
    overlay.getBounds = function (state: any): any {
      const k = Math.min(1.2, Math.max(0.85, state.view.scale)), edge = model.isEdge(state.cell), mid = edge ? place.call(this, state) : null;
      return new mxRectangle(edge ? mid.getCenterX() - w * k / 2 : state.x, (edge ? mid.getCenterY() : state.y) - h * k - 5, w * k, h * k);
    };
    overlay.addListener(mxEvent.CLICK, () => graph.setSelectionCells(members(id).filter((m) => !m.page).map((m) => m.cell)));
    badges.set(cell, { key, overlay });
    return overlay;
  };
  graph.getCellOverlays = function (this: any, cell: any): any {
    const own = overlays.apply(this, arguments), id = idIn(cell.style);
    return id && mode() !== 'off' ? [...(own ?? []), label(cell, id)] : own;
  };
  const redraw = (): void => { for (const s of graph.view.states.getValues()) if (idIn(s.cell.style)) graph.cellRenderer.redrawCellOverlays(s); };
  ui.menus.put('ddShareMark', new Menu((menu: any, parent: any) => {
    for (const [name, value] of [['아이콘', 'icon'], ['이름표', 'label'], ['끄기', 'off']] as const) {
      const it = menu.addItem(name, null, () => { localStorage.setItem(MARK, value); redraw(); }, parent);
      if (mode() === value) menu.addCheckmark(it, Editor.checkmarkImage);
    }
  }));
  const view = ui.menus.get('view'), viewItems = view.funct;
  view.funct = (menu: any, parent: any) => { ui.menus.addSubmenu('ddShareMark', menu, parent, '속성 공유 표시'); menu.addSeparator(parent); viewItems(menu, parent); };

  const items = ui.menus.addPopupMenuStyleItems;
  ui.menus.addPopupMenuStyleItems = function (this: any, menu: any, _cell: any, evt: any): void {
    items.apply(this, arguments);
    const names = ['ddShare', 'ddUnshare'].filter((n) => ui.actions.get(n).isEnabled());
    if (names.length) this.addMenuItems(menu, ['-', ...names], null, evt);
  };
  return (cells) => [...new Set(cells.map((c) => idIn(c.style)))].filter((id) => id !== null).map((id) => {
    const all = members(id), away = all.filter((m) => m.page).length;
    return `속성 공유 ${numberOf(id)}: ${all.length}개${away ? ` (다른 탭 ${away}개)` : ''}`;
  }).join(', ');
}
