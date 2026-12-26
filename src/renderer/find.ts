// 찾기/바꾸기 창: 이 탭이나 모든 탭의 글자를 찾아 목록으로 보여 주고, 고른 도형으로 옮겨 가고, 글자를 바꾼다.
import { el } from './dialogs.ts';
import { same } from './sequenceText.ts';

interface Hit { page: any; cell: any; text: string; at: number; len: number; fixed: boolean }
const MAX = 500; // 목록에 그리는 줄 수. 모두 바꾸기는 찾은 것 전체에 한다.

/** 글자 하나하나가 어느 글 조각에 있는지 적어 두어, 굵게 같은 꾸밈을 두고 글자만 찾고 바꾼다. */
function read(label: string, html: boolean): { text: string; replace: (re: RegExp, to: string) => string } {
  if (!html || !/[<&]/.test(label)) return { text: label, replace: (re, to) => label.replace(re, () => (html ? mxUtils.htmlEntities(to, false) : to)) };
  const body = new DOMParser().parseFromString(label, 'text/html').body;
  let text = '', ended = false; const at: ([Text, number] | HTMLElement | null)[] = [];
  const add = (c: string, from: HTMLElement | null): void => { text += c; at.push(from); ended = false; };
  const walk = (n: Node): void => {
    if (n instanceof Text) {
      if (ended && n.data && !text.endsWith('\n')) add('\n', null);
      for (let i = 0; i < n.data.length; i++) { text += n.data[i]; at.push([n, i]); }
      if (n.data) ended = false;
      return;
    }
    const line = /^(DIV|P)$/.test(n.nodeName), block = line || /^(LI|TR|TD|H\d)$/.test(n.nodeName);
    if (n.nodeName === 'BR') add('\n', n as HTMLElement);
    else if (block && text && !/[\n\v]$/.test(text)) add(line ? '\n' : '\v', n as HTMLElement); // 표의 칸이나 목록의 항목끼리는(\v) 이어서 찾지 않는다.
    n.childNodes.forEach(walk);
    if (block) ended = true;
  };
  walk(body);
  return { text, replace: (re, to) => {
    for (const m of [...text.matchAll(re)].reverse()) {
      const first = at[m.index];
      if (!Array.isArray(first)) continue;
      for (let i = m.index + m[0].length - 1; i >= m.index; i--) {
        const p = at[i];
        if (Array.isArray(p)) p[0].deleteData(p[1], 1);
        else if (p?.nodeName === 'BR') p.remove();
        else if (p) { // 줄마다 나뉜 문단은 앞 문단에 합친다.
          const home = first[0].parentElement!.closest('div,p,li,td,h1,h2,h3,h4,h5,h6');
          if (home && !home.contains(p)) { home.append(...p.childNodes); p.remove(); } else p.replaceWith(...p.childNodes);
        }
      }
      first[0].insertData(first[1], to);
    }
    return body.innerHTML;
  } };
}

/** 줄이 나뉜 자리는 띄어 쓴 것으로도, 붙여 쓴 것으로도 본다. */
function toPattern(query: string, exact: boolean): RegExp {
  const gap = '[ \\u00a0]', line = `${gap}*\\n[ \\u00a0\\n]*`, chars = [...query];
  const body = chars.map((c, i) => (c === ' ' ? `(?:${line}|${gap})` : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (i < chars.length - 1 && chars[i + 1] !== ' ' ? `(?:${line})?` : ''))).join('');
  return new RegExp(body, exact ? 'g' : 'gi');
}

export function installFind(ui: any): void {
  const graph = ui.editor.graph, model = graph.model;
  const box = el('div'), find = el('input'), to = el('input'), scope = el('select'), exact = el('input'), list = el('div'), note = el('div');
  box.className = 'ddFind'; list.className = 'ddFindList'; note.className = 'ddFindNote'; note.setAttribute('role', 'status');
  for (const [i, name] of [[find, '찾을 글자'], [to, '바꿀 글자']] as const) { i.type = 'text'; i.placeholder = name; i.setAttribute('aria-label', name); i.spellcheck = false; }
  scope.append(new Option('이 탭만', 'page'), new Option('모든 탭', 'all')); scope.setAttribute('aria-label', '찾을 범위'); exact.type = 'checkbox';
  const button = (text: string, fn: () => void): HTMLButtonElement => { const b = el('button', '', text); b.className = 'geBtn'; b.onclick = fn; return b; };
  let hits: Hit[] = [], now = -1, drawn = '', timer = 0, win: any = null;

  const pattern = (): RegExp | null => (find.value.trim() ? toPattern(find.value, exact.checked) : null);
  const htmlOf = (cell: any): boolean => String(graph.getCurrentCellStyle(cell).html) === '1';
  const labelOf = (cell: any): string => String(graph.convertValueToString(cell) ?? '');
  const groupOf = (cell: any): any => { for (let c = cell.parent; c; c = c.parent) if (graph.getAttributeForCell(c, 'mermaidData')) return c; return null; };
  const idOf = (cell: any): string => String(graph.getAttributeForCell(cell, 'mermaidId') ?? '');
  /** 잠긴 것과, 시퀀스 다이어그램이 스스로 만드는 번호·틀 이름(alt, loop)은 바꾸지 않는다. */
  const isFixed = (cell: any): boolean => {
    for (let c = cell; c; c = c.parent) if (String(graph.getCurrentCellStyle(c).locked) === '1') return true;
    const id = idOf(cell);
    return String(graph.getCurrentCellStyle(cell).editable) === '0' || (!!groupOf(cell) && (id ? /^n:f\d+$/.test(id) : !/^(text|edgeLabel);/.test(cell.style ?? '')));
  };
  const search = (): Hit[] => {
    const re = pattern(), out: Hit[] = [];
    if (!re) return out;
    const visit = (page: any, cell: any): void => {
      if (cell.visible === false) return;
      if (cell.vertex || cell.edge) {
        const text = read(labelOf(cell), htmlOf(cell)).text; re.lastIndex = 0;
        const m = re.exec(text);
        if (m) out.push({ page, cell, text: text.replace(/\v/g, ' '), at: m.index, len: m[0].length, fixed: isFixed(cell) });
      }
      for (const c of cell.children ?? []) visit(page, c);
    };
    for (const page of scope.value === 'all' && ui.pages ? ui.pages : [ui.currentPage]) {
      if (page && page !== ui.currentPage) ui.updatePageRoot(page);
      visit(page, !page || page === ui.currentPage ? model.root : page.root);
    }
    return out;
  };

  const mark = (): void => { [...list.querySelectorAll('button')].forEach((b, i) => { b.classList.toggle('ddOn', i === now); b.setAttribute('aria-current', String(i === now)); if (i === now) b.scrollIntoView({ block: 'nearest' }); }); };
  const refresh = (): void => {
    clearTimeout(timer); timer = 0;
    const old = hits[now]?.cell; hits = search(); now = hits.findIndex((h) => h.cell === old);
    const pages = new Set(hits.map((h) => h.page)).size;
    note.textContent = !find.value ? '' : !hits.length ? '찾은 것이 없습니다.' : `${hits.length}개 찾음${scope.value === 'all' ? ` (탭 ${pages}개)` : ''}${hits.length > MAX ? `, 앞의 ${MAX}개만 표시` : ''}`;
    // 같은 결과면 다시 그리지 않아 목록에서 보던 자리와 초점을 지킨다.
    const key = JSON.stringify([find.value, hits.slice(0, MAX).map((h) => [h.page?.getId(), h.page?.getName(), h.cell.id, h.text, h.fixed])]);
    if (key !== drawn) {
      drawn = key; list.replaceChildren(); let page: any = null;
      hits.slice(0, MAX).forEach((h, i) => {
        if (scope.value === 'all' && h.page !== page) { page = h.page; list.append(el('div', 'font-weight:600;padding:6px 6px 2px;', page.getName())); }
        const b = el('button'), from = Math.max(0, h.at - 14); b.type = 'button';
        b.append((from ? '…' : '') + h.text.slice(from, h.at), el('mark', '', h.text.slice(h.at, h.at + h.len)), h.text.slice(h.at + h.len, h.at + h.len + 40));
        b.append(el('small', '', (h.cell.edge ? '연결선' : '도형') + (h.fixed ? ' · 바꿀 수 없음' : ''))); b.title = h.text;
        b.onclick = () => go(i); list.append(b);
      });
    }
    mark();
  };
  const later = (): void => { if (win?.isVisible()) { clearTimeout(timer); timer = window.setTimeout(refresh, 200); } };

  /** 찾은 도형이 있는 탭으로 가서, 접힌 묶음을 펴고, 도형을 골라 화면 가운데에 보인다. */
  const go = (i: number): void => {
    const h = hits[i]; if (!h) return;
    now = i;
    if (h.page && h.page !== ui.currentPage) ui.selectPage(h.page);
    if (!model.contains(h.cell)) { refresh(); return; }
    if (graph.view.currentRoot && !model.isAncestor(graph.view.currentRoot, h.cell)) graph.view.setCurrentRoot(null);
    const closed: any[] = []; for (let c = h.cell.parent; c; c = c.parent) if (graph.isCellCollapsed(c)) closed.push(c);
    if (closed.length) graph.foldCells(false, false, closed);
    if (graph.isCellSelectable(h.cell)) graph.setSelectionCell(h.cell); else { graph.clearSelection(); graph.highlightCell(h.cell); }
    graph.scrollCellToVisible(h.cell, true);
    mark();
  };
  const step = (d: number): void => { if (timer) refresh(); if (hits.length) go(now < 0 ? (d > 0 ? 0 : hits.length - 1) : (now + d + hits.length) % hits.length); };

  /** 여러 탭을 바꿔도 되돌리기 한 번으로 돌아가게 한 묶음으로 바꾼다. */
  const change = (targets: Hit[]): number => {
    const re = pattern(), home = ui.currentPage; let n = 0;
    if (!re) return 0;
    const put = (cell: any): void => { const old = labelOf(cell), next = read(old, htmlOf(cell)).replace(re, to.value); if (next !== old) { graph.labelChanged(cell, next); n++; } };
    const visit = (page: any): void => { if (page && page !== ui.currentPage) { model.execute(new SelectPage(ui, page)); graph.view.validate(); } };
    graph.stopEditing(false); model.beginUpdate();
    try {
      for (const page of new Set(targets.map((h) => h.page))) {
        visit(page);
        // 보고 있지 않은 탭의 변경은 저장에서 빠지므로 바뀐 탭으로 표시한다. 되돌릴 때도 실행되게 변경의 하나로 넣는다.
        if (page) model.execute({ execute: () => page.invalidateNode() });
        // 시퀀스 다이어그램은 하나를 바꿀 때마다 도형이 새로 만들어지므로, 도형 대신 무엇이었는지로 다시 찾는다. 같은 글자끼리는 뒤에서부터 바꿔야 순서가 밀리지 않는다.
        const twins = (group: any, self: boolean, label: string): any[] => model.getDescendants(group).filter((c: any) => /^(text|edgeLabel);/.test(c.style ?? '') && !idOf(c) && (c.parent === group) === self && same(labelOf(c), label)).sort((a: any, b: any) => model.getOrigin(a).y - model.getOrigin(b).y);
        const later: { group: any; id: string; self: boolean; label: string; nth: number }[] = [];
        for (const { cell } of targets.filter((h) => h.page === page && !h.fixed)) {
          const group = groupOf(cell);
          if (!group) { put(cell); continue; }
          const id = idOf(cell), self = cell.parent === group, label = labelOf(cell);
          later.push({ group, id, self, label, nth: id ? 0 : twins(group, self, label).indexOf(cell) });
        }
        // 클래스 이름을 바꾸면 이어진 선의 번호도 바뀌므로 이름은 맨 나중에 바꾼다.
        const named = (s: { id: string }): number => Number(s.id.startsWith('n:'));
        for (const s of later.sort((a, b) => named(a) - named(b) || b.nth - a.nth)) {
          const cell = s.id ? model.getDescendants(s.group).find((c: any) => idOf(c) === s.id) : twins(s.group, s.self, s.label)[s.nth];
          if (cell) put(cell);
        }
      }
    } finally { try { visit(home); } finally { model.endUpdate(); } }
    return n;
  };
  const report = (n: number, skipped: number): void => { note.textContent = `${n}개를 바꿨습니다.${skipped ? ` ${skipped}개는 바꿀 수 없어 그대로 두었습니다.` : ''}`; };
  const one = button('바꾸기', () => {
    if (timer) refresh();
    if (now < 0) { step(1); return; } // 무엇을 바꿀지 먼저 보여 준다.
    const i = now, h = hits[i]!, n = change([h]); refresh();
    if (hits.length) go(n ? Math.min(i, hits.length - 1) : (i + 1) % hits.length);
    report(n, h.fixed ? 1 : 0);
  });
  const all = button('모두 바꾸기', () => { refresh(); const skipped = hits.filter((h) => h.fixed).length, n = change(hits); refresh(); report(n, skipped); });

  const row = (...nodes: Node[]): HTMLElement => { const r = el('div', 'display:flex;gap:6px;align-items:center;'); r.append(...nodes); return r; };
  const check = el('label', 'display:flex;gap:4px;align-items:center;white-space:nowrap;'); check.append(exact, '대소문자 구분');
  box.append(row(find, button('이전', () => step(-1)), button('다음', () => step(1))), row(to, one, all), row(scope, check), note, list);
  find.oninput = () => { now = -1; later(); }; scope.onchange = exact.onchange = refresh;
  box.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { win.setVisible(false); graph.container.focus(); e.stopPropagation(); }
    else if (e.key === 'Enter' && e.target === find) { step(e.shiftKey ? -1 : 1); find.focus(); e.preventDefault(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.contains(e.target as Node)) { step(e.key === 'ArrowDown' ? 1 : -1); list.querySelectorAll('button')[now]?.focus(); e.preventDefault(); e.stopPropagation(); }
  });
  model.addListener(mxEvent.CHANGE, later);

  const action = ui.actions.get('findReplace');
  action.funct = () => {
    graph.stopEditing(false);
    if (!win) {
      const area = ui.diagramContainer.getBoundingClientRect();
      win = new mxWindow('찾기/바꾸기', box, Math.max(0, area.right - 400), area.top + 20, 380, 420, true, true);
      win.destroyOnClose = false; win.setMaximizable(false); win.setResizable(true); win.setClosable(true);
    }
    win.setVisible(true); refresh(); find.focus(); find.select();
  };
}
