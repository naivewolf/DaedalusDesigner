// 메뉴, 단축키, 도형 목록을 이 프로그램에 맞춘다.
import { LIBRARY } from '../it/library.ts';
import { el } from './dialogs.ts';
import type { Documents } from './document.ts';
import { fontDialog, relativeLine } from './font.ts';

/** 인터넷이나 다른 서비스가 있어야 하거나 이 프로그램에서 뜻이 없는 메뉴 */
const HIDDEN = ['generate', 'mermaid', 'insertTemplate', 'plantUml', 'formatSql', 'plugins', 'configuration', 'organizationAdmin', 'allSettings', 'autosave', 'synchronize',
  'comments', 'publishLink', 'share', 'upload', 'myDiagrams', 'makeCopy', 'rename', 'revisionHistory', 'exportOptionsDisabled', 'mathematicalTypesetting', 'liveCursors', 'shareCursor',
  'showRemoteCursors', 'presentationMode', 'exploreMode', 'copyAsSvg', 'editNote', 'insertNote', 'animation', 'website', 'support', 'editDiagram'];
/** 그림 파일을 따로 두는 도형 묶음은 넣지 않았으므로 목록에서도 뺀다. */
const NO_LIB = new Set(['active_directory', 'atlassian', 'atlassian2', 'allied_telesis', 'azure2', 'cumulus', 'dynamics365', 'ibm', 'mscae', 'sap', 'webicons', 'cloudflare', 'clipart']);

type Fn = () => unknown;
/** 도형 목록에서 지금 고른 묶음. 다음에 켤 때도 쓴다. */
const GROUP = 'dd-shape-group';
const group = (): string => localStorage.getItem(GROUP) ?? 'general';

/** 화면이 만들어지기 전에 바꿔야 하는 것 */
export function patchPrototypes(): void {
  const init = Menus.prototype.init;
  Menus.prototype.init = function (this: any): void {
    init.apply(this, arguments);
    this.hiddenMenuItems = { ...(this.hiddenMenuItems ?? {}), ...Object.fromEntries(HIDDEN.map((k) => [k, true])) };
    this.addLinkToItem = () => undefined;
    this.addCollaborationItems = () => undefined;
  };
  // 도움말 링크는 모두 인터넷 주소라 그리지 않는다.
  EditorUi.prototype.createHelpIcon = () => { const s = document.createElement('span'); s.style.display = 'none'; return s; };
  App.prototype.updateDocumentTitle = () => undefined; // 창 제목은 main.ts가 정한다.
  App.prototype.appIconClicked = () => undefined;
  // 도형 묶음은 고른 하나만 펼친다.
  EditorUi.prototype.defaultSidebarWidth = EditorUi.prototype.hsplitPosition = 324;
  EditorUi.prototype.getLibraryExpanded = (id: string | null) => id === group();
  EditorUi.prototype.setLibraryExpanded = (id: string | null, on: boolean) => { if (id && on) localStorage.setItem(GROUP, id); };
  const entries = Sidebar.prototype.updateEntries;
  Sidebar.prototype.updateEntries = function (this: any): void {
    entries.apply(this, arguments);
    for (const g of this.entries) g.entries = g.entries.filter((e: any) => !NO_LIB.has(e.id));
  };
}

export function installMenus(ui: any, doc: Documents): void {
  const menus = ui.menus;
  const add = (menu: any, parent: any, label: string, fn: Fn, shortcut?: string, enabled = true): any => {
    const it = menu.addItem(label, null, () => { void fn(); }, parent, null, enabled);
    if (it && shortcut) menus.addShortcut(it, { shortcut });
    return it;
  };
  const put = (name: string, fn: (menu: any, parent: any) => void): void => { const old = menus.get(name); if (old) old.funct = fn; else menus.put(name, new Menu(fn)); };

  put('ddRecent', (menu, parent) => {
    const wait = menu.addItem('찾는 중…', null, () => undefined, parent, null, false);
    void daedalusHost.recent().then((list) => {
      const td = wait?.querySelectorAll?.('td')[1] as HTMLElement | undefined;
      if (!list.length) { if (td) td.textContent = '아직 연 파일이 없습니다'; return; }
      wait?.remove();
      for (const p of list) {
        const name = p.split(/[\\/]/).pop()!, dir = p.slice(0, -name.length - 1);
        const it = add(menu, parent, name.length > 60 ? name.slice(0, 59) + '…' : name, () => doc.openPath(p));
        it.title = p;
        it.querySelectorAll('td')[1].append(el('span', 'margin-left:12px;font-size:11px;opacity:.65;', dir.length > 40 ? '…' + dir.slice(-39) : dir));
      }
    });
  });
  put('ddExport', (menu, parent) => {
    add(menu, parent, 'PNG 그림…', () => doc.exportAs('png'));
    add(menu, parent, 'SVG 그림…', () => doc.exportAs('svg'));
    add(menu, parent, 'PDF 문서…', () => doc.exportAs('pdf'));
    add(menu, parent, 'PowerPoint 문서…', () => doc.exportAs('pptx'));
    add(menu, parent, 'Claude Code용 설계 문서…', () => doc.exportAs('md'));
  });
  put('ddAutosave', (menu, parent) => {
    for (const [name, sec] of [['끄기', 0], ['5초', 5], ['30초', 30], ['1분', 60], ['5분', 300], ['10분', 600]] as const) {
      const it = add(menu, parent, name, () => { doc.autosave = sec; });
      if (doc.autosave === sec) menu.addCheckmark(it, Editor.checkmarkImage);
    }
  });
  put('file', (menu, parent) => {
    add(menu, parent, '새 도면·양식…', () => doc.start(), 'Ctrl+N');
    add(menu, parent, '새 창', () => daedalusHost.newWindow());
    add(menu, parent, '열기…', () => doc.open(), 'Ctrl+O');
    menus.addSubmenu('ddRecent', menu, parent, '최근 파일');
    menu.addSeparator(parent);
    add(menu, parent, '저장', () => doc.save(), 'Ctrl+S');
    add(menu, parent, '다른 이름으로 저장…', () => doc.saveAs(), 'Ctrl+Shift+S');
    menus.addSubmenu('ddAutosave', menu, parent, '자동 저장');
    menus.addSubmenu('ddExport', menu, parent, '내보내기');
    menu.addSeparator(parent);
    menus.addMenuItems(menu, ['pageSetup'], parent);
    add(menu, parent, '인쇄…', () => doc.print(), 'Ctrl+P');
    menu.addSeparator(parent);
    add(menu, parent, '끝내기', () => doc.close(), 'Alt+F4');
  });
  put('extras', (menu, parent) => {
    add(menu, parent, '기본 글꼴과 선…', () => fontDialog(ui));
    menus.addSubmenu('units', menu, parent);
    menus.addMenuItems(menu, ['collapseExpand', 'copyConnect', 'tooltips'], parent);
  });
  put('help', (menu, parent) => {
    add(menu, parent, '사용 설명서(PDF)', async () => { if (!(await daedalusHost.showDocs('manual'))) ui.alert('설명서 파일을 열 수 없습니다. PC에 PDF를 여는 프로그램이 있는지 확인해 주세요.'); }, 'F1');
    menus.addMenuItems(menu, ['keyboardShortcuts'], parent);
    menu.addSeparator(parent);
    add(menu, parent, '라이선스', async () => { if (!(await daedalusHost.showDocs('licenses'))) ui.alert('라이선스 폴더를 열 수 없습니다.'); });
    add(menu, parent, '다이달로스 정보', () => doc.about());
  });

  const tidy = ui.actions.addAction('ddTidy', () => tidyEdges(ui)); tidy.label = '선 겹침 정리';
  const arrange = menus.get('arrange'), arrangeItems = arrange.funct;
  arrange.funct = (menu: any, parent: any) => { menus.addMenuItems(menu, ['ddSequence', 'ddTidy', '-', 'ddShare', 'ddUnshare', '-'], parent); arrangeItems(menu, parent); };

  // 단축키와 도구 모음은 기존 동작 이름을 그대로 쓰므로 하는 일만 바꾼다.
  const act = (key: string, fn: Fn): void => { const a = ui.actions.get(key); if (a) { a.funct = () => { void fn(); }; a.isEnabled = () => true; } };
  act('new', () => doc.start()); act('open', () => doc.open()); act('save', () => doc.save()); act('saveAs', () => doc.saveAs()); act('print', () => doc.print());
  act('about', () => doc.about());
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    let fn: Fn | null = null;
    if (e.key === 'F1') fn = () => daedalusHost.showDocs('manual');
    else if (c && !e.altKey && !e.shiftKey) fn = ({ s: () => doc.save(), o: () => doc.open(), n: () => doc.start(), p: () => doc.print(), f: () => ui.actions.get('findReplace').funct() } as Record<string, Fn>)[k] ?? null;
    else if (c && e.shiftKey && !e.altKey && k === 's') fn = () => doc.saveAs();
    if (!fn) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!ui.dialog) void fn();
  }, true);

  // 창에 끌어다 놓은 도면 파일은 연다(그림 파일은 원래대로 도면에 넣는다).
  window.addEventListener('drop', (e) => {
    const files = [...(e.dataTransfer?.files ?? [])];
    const f = files.find((x) => /\.(vsdx|vsd|vsdm|vstx|drawio)$/i.test(x.name));
    if (!f) return;
    e.preventDefault(); e.stopImmediatePropagation();
    document.querySelectorAll('.geDropTarget').forEach((x) => x.remove());
    void doc.openPath(daedalusHost.pathForFile(f));
  }, true);
}

/** 고른 연결선(없으면 이 페이지의 꺾인 연결선 전체)이 도형과 다른 선을 피해 가게 한다. */
function tidyEdges(ui: any): void {
  const g = ui.editor.graph, picked = g.getSelectionCells().filter((c: any) => g.model.isEdge(c));
  const edges = g.getEditableCells(picked.length ? picked : g.model.getDescendants(g.getDefaultParent()).filter((c: any) => g.model.isEdge(c) && g.getCurrentCellStyle(c).edgeStyle === 'orthogonalEdgeStyle'));
  if (!edges.length) { ui.alert('정리할 연결선이 없습니다. 곧은 선은 먼저 고른 뒤 실행해 주세요.'); return; }
  g.model.beginUpdate();
  try {
    for (const [k, v] of [['edgeStyle', 'orthogonalEdgeStyle'], ['curved', null], ['jumpStyle', 'arc'], ['libavoidLanes', '1'], ['libavoidRouting', '1']]) g.setCellStyles(k, v, edges);
    LibavoidRouting.autoReroute(g, edges);
  } finally { g.model.endUpdate(); }
}

const svg = (d: string): string => 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`);
const ICONS: Record<string, string> = {
  new: 'M14 3H6v18h12V7zM14 3v4h4M12 11v6M9 14h6', open: 'M3 19V5h6l2 2h8v3M3 19l3-9h16l-3 9z', save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M7 20v-7h10v7', print: 'M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', paste: 'M8 5H5v16h14V5h-3M9 3h6v4H9z', group: 'M4 4h9v9H4zM11 11h9v9h-9z', alignCellsLeft: 'M4 3v18M8 6h12v4H8zM8 14h7v4H8z', alignCellsMiddle: 'M3 12h18M6 5h4v14H6zM14 8h4v8h-4z',
  ddSequence: 'M3 3h6v4H3zM15 3h6v4h-6zM6 7v14M18 7v14M6 12h12M15 9l3 3-3 3',
  ddTidy: 'M3 8h18M8 21v-9a4 4 0 0 1 0-8V3M15 21V12M15 5V3',
};
/** 자주 쓰는 기능을 위쪽 도구 모음에 꺼내 둔다. */
export function installToolbar(ui: any): void {
  const tb = ui.toolbar, bar = tb.container as HTMLElement, start = bar.firstChild;
  const files = tb.addItems(['new', 'open', 'save', 'print', '-'], null, null, ['new', 'open', 'save', 'print'].map((k) => svg(ICONS[k]!)), 900);
  for (const n of files) bar.insertBefore(n, start);
  const more = ['-', 'copy', 'paste', '-', 'alignCellsLeft', 'alignCellsMiddle', 'group', 'ddTidy', 'ddSequence'];
  tb.addItems(more, null, null, more.map((k) => (ICONS[k] ? svg(ICONS[k]) : null)), 1240);
}

/** 왼쪽 도형 목록에서 일반 도형 바로 아래에 IT 도형을 넣는다. */
export function installPalettes(ui: any): void {
  const sb = ui.sidebar, root = sb.getEntryContainer() as HTMLElement;
  root.classList.add('ddShapes');
  // 누르면 draw.io가 펼치기 전에 다른 묶음을 접는다. 이미 펼친 묶음은 접지 않는다.
  root.addEventListener('click', (e) => {
    const at = e.target as Element, title = at.closest('.geTitle');
    if (!title || at.closest('.geLibraryButton')) return;
    const body = (t: Element): HTMLElement | null => t.nextElementSibling?.firstElementChild as HTMLElement | null;
    const mine = body(title);
    if (mine && mine.style.display !== 'none') { e.stopPropagation(); return; }
    for (const t of root.querySelectorAll(':scope > .geTitle')) {
      const b = body(t);
      if (t === title || !b || b.style.display === 'none') continue;
      b.style.display = 'none'; t.querySelector('.geTitleLabel')?.setAttribute('aria-expanded', 'false');
    }
    root.scrollTop = 0;
  }, true);
  const next = sb.palettes.general?.at(-1)?.nextSibling as Node | null | undefined;
  for (const g of LIBRARY) {
    // 글꼴을 빼 두면 놓을 때 기본 글꼴이 들어간다.
    const plain = (s: string): string => relativeLine(s.replace(/fontFamily=[^;]*;fontSize=\d+;/, ''));
    const fns = g.items.map((i) => i.edge
      ? sb.createEdgeTemplateEntry(plain(i.style) + 'libavoidRouting=1;libavoidLanes=1;', i.w, 0, i.value, i.name, false, i.tags + ' ' + i.name)
      : sb.createVertexTemplateEntry(plain(i.style), i.w, i.h, i.value, i.name, false, true, i.tags + ' ' + i.name));
    sb.addPaletteFunctions(g.id, g.title, g.open, fns);
    for (const n of sb.palettes[g.id] ?? []) if (next?.parentNode) next.parentNode.insertBefore(n, next);
  }
}
