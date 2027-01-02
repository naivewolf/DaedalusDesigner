// 글(Mermaid 문법)로 쓴 시퀀스 다이어그램, 순서도, C4 같은 그림을 도형으로 바꾸는 패널. 해석과 배치는 draw.io에 든 변환기가 한다.
import { el, thumb } from './dialogs.ts';
import { fontPrefs } from './font.ts';
import { breaks, DESC, describe, looks, markup, plain, relabel, reword, tagged, same, UNDER, type Spot } from './sequenceText.ts';
import { examplesOf, GUIDES } from './textGuides.ts';
import { badLines, edgeTexts, kind, kindOf, KINDS, renames, rewrites, withHead, withoutHead, type KindId } from './textKinds.ts';
import { fillGroups, fit, keyOf, labels, padBoxes } from './textShapes.ts';

// 변환기의 크기(글자 16, 상자 150×65, 간격 200)는 바꿀 수 없어 그린 뒤에 줄인다. 가로는 글자보다 더 줄인다.
const scale = () => { const { family, seq, line, wire } = fontPrefs(); return { family, line, wire, FONT: seq / 16, KX: seq / 20, HEAD: seq * 30 / 11 }; };
const SMALL = 0.8; // 참여자와 메시지 설명의 글자 크기(이름의 몇 배)
/** 메시지의 설명을 떼어 화살표 아래에 글자 도형으로 놓고, 그 아래의 것을 설명 높이만큼 내린다(크기를 바꾸기 전). */
function under(doc: XMLDocument): void {
  const num = (n: Element, k: string): number => Number(n.getAttribute(k) ?? 0);
  const cells = [...doc.querySelectorAll('mxCell[style]')], boxOf = (c: Element): Element => (c.hasAttribute('id') ? c : c.parentElement!);
  const gaps: { y: number; h: number }[] = [], made: (() => void)[] = [];
  for (const cell of cells) {
    const box = boxOf(cell), [, about] = (box.getAttribute('label') ?? box.getAttribute('value') ?? '').split(UNDER);
    if (about === undefined) continue;
    for (const k of ['label', 'value', 'mermaidBaseValue']) if (box.hasAttribute(k)) box.setAttribute(k, box.getAttribute(k)!.split(UNDER)[0]!.replace(/(\n|<br\s*\/?>)$/i, ''));
    const edge = cell.getAttribute('edge') === '1' ? box : box.previousElementSibling!; // 혼자 하는 일은 선 다음에 글자를 따로 그린다.
    const ends = [...edge.querySelectorAll('mxPoint:not([as="offset"])')], y = Math.max(...ends.map((p) => num(p, 'y'))), own = cell.querySelector('mxGeometry')!;
    const size = mxUtils.getSizeForString(mxUtils.htmlEntities(about).replace(/\n|&lt;br\s*\/?&gt;/gi, '<br>'), 16 * SMALL, ''), h = size.height + 4;
    const mid = edge === box ? ends.filter((p) => p.hasAttribute('as')).reduce((s, p) => s + num(p, 'x') / 2, 0) : num(own, 'x') + num(own, 'width') / 2;
    const style = cell.getAttribute('style')!, take = (k: string): string => new RegExp(`(?:^|;)${k}=([^;]*)`).exec(style)?.[1] ?? '';
    const look = `text;${take('html') ? 'html=1;' : ''}strokeColor=none;fillColor=none;align=center;verticalAlign=top;spacing=0;fontSize=${16 * SMALL};fontFamily=${take('fontFamily')};fontColor=${take('fontColor')};`;
    gaps.push({ y, h });
    made.push(() => {
      const at = doc.createElement('UserObject'), c = doc.createElement('mxCell'), g = doc.createElement('mxGeometry');
      for (const [n, all] of [[at, { label: about, mermaidId: 'd:' + edge.getAttribute('mermaidId')!.slice(2), mermaidBaseStyle: look, mermaidBaseValue: about, id: 'd' + edge.getAttribute('id') }], [c, { parent: '1', style: look, vertex: '1' }], [g, { x: mid - size.width / 2, y: move(y) + 3, width: size.width, height: h - 4, as: 'geometry' }]] as const) for (const [k, v] of Object.entries(all)) n.setAttribute(k, String(v));
      c.append(g); at.append(c); box.after(at);
    });
  }
  if (!gaps.length) return;
  // 화살표에서 끝나는 막대와 참여자는 1만큼 넘칠 수 있어 2까지는 그 자리로 본다.
  const move = (y: number): number => gaps.reduce((s, g) => s + (y > g.y + 2 ? g.h : 0), y);
  const tops = new Map(cells.map((c) => [boxOf(c).getAttribute('id'), c.querySelector('mxGeometry')!.getAttribute('relative') === '1' ? 0 : num(c.querySelector('mxGeometry')!, 'y')]));
  for (const cell of cells) {
    const geo = cell.querySelector('mxGeometry')!;
    if (geo.getAttribute('relative') === '1') { for (const p of geo.querySelectorAll('mxPoint:not([as="offset"])')) p.setAttribute('y', String(move(num(p, 'y')))); continue; }
    const up = tops.get(cell.getAttribute('parent')) ?? 0, y = up + num(geo, 'y'), h = num(geo, 'height'), dot = /^(ellipse|text);/.test(cell.getAttribute('style')!); // 번호와 글자는 늘리지 않는다.
    const top = dot ? y + move(y + h / 2) - (y + h / 2) : move(y);
    geo.setAttribute('y', String(top - move(up))); if (!dot) geo.setAttribute('height', String(move(y + h) - top));
  }
  for (const f of made) f();
}
const r1 = (v: number): number => Math.round(v * 10) / 10;
function compact(xml: string): string {
  const { family, line, wire, FONT, KX, HEAD } = scale();
  const doc = mxUtils.parseXml(xml) as XMLDocument;
  const num = (n: Element, k: string): number => Number(n.getAttribute(k) ?? 0);
  const set = (n: Element, k: string, v: number): void => { if (n.hasAttribute(k) || v) n.setAttribute(k, String(r1(v))); };
  // 묶음 이름이 여러 줄이면 묶음을 위로 늘린 만큼 나머지를 내린다.
  const boxes = [...doc.querySelectorAll('[mermaidId^="n:box:"]')]; let extra = 0;
  for (const b of boxes) for (const k of ['label', 'mermaidBaseValue']) { const rows = (b.getAttribute(k) ?? '').split(/<br\s*\/?>/i); b.setAttribute(k, rows.join('\n')); extra = Math.max(extra, (rows.length - 1) * 16 * 1.2); }
  if (extra) for (const cell of doc.querySelectorAll('mxCell[parent="1"]')) {
    const geo = cell.querySelector('mxGeometry')!;
    if (boxes.includes(cell.parentElement!)) set(geo, 'height', num(geo, 'height') + extra);
    else for (const n of geo.getAttribute('relative') === '1' ? geo.querySelectorAll('mxPoint:not([as="offset"])') : [geo]) set(n, 'y', num(n, 'y') + extra);
  }
  under(doc);
  const slim = new Map<string, number>(); // 머리 상자를 낮춘 참여자와 위로 줄인 만큼
  // 묶음 이름은 위쪽 크기 조절 손잡이에 가리지 않게 내린다(spacingTop은 묶음만 쓴다).
  // 변환기의 메시지 선 두께가 1.5라, 그것이 정한 두께가 되게 맞춘다.
  const small = (style: string, head: number, width: number): string => (width === 1 || /strokeWidth=|^text;/.test(style) ? style : `${style.replace(/;?$/, ';')}strokeWidth=1.5;`).replace(/fontFamily=[^;]*/g, 'fontFamily=' + family).replace('spacingTop=2;', 'spacingTop=8;')
    .replace(/(^|;)(fontSize|endSize|strokeWidth|spacingBottom|size|width|height)=([\d.]+)/g, (_m, p, k, v) => `${p}${k}=${k === 'size' && head ? r1(head) : k === 'fontSize' ? Math.round(v * FONT) : k === 'strokeWidth' ? r1(v / 1.5 * width) : r1(v * FONT)}`);
  for (const cell of doc.querySelectorAll('mxCell[style]')) {
    const box = cell.parentElement!.localName === 'UserObject' ? cell.parentElement! : cell, style = cell.getAttribute('style')!, geo = cell.querySelector('mxGeometry')!;
    const lifeline = /shape=umlLifeline/.test(style), plainHead = lifeline && !/participant=/.test(style) && (box.getAttribute('label') ?? '').split('\n').length < 3;
    for (const [n, k] of [[cell, 'style'], [box, 'mermaidBaseStyle']] as const) if (n.hasAttribute(k)) n.setAttribute(k, small(n.getAttribute(k)!, plainHead ? HEAD : 0, cell.getAttribute('edge') === '1' ? wire : line));
    // 메시지, 조건, 묶음 이름은 태그를 글자로 보이게 그리므로 꾸민 것만 바꾼다.
    if (!/(^|;)html=1/.test(style) && tagged(box.getAttribute('label') ?? box.getAttribute('value') ?? '')) {
      for (const k of ['label', 'value', 'mermaidBaseValue']) if (box.hasAttribute(k)) box.setAttribute(k, markup(box.getAttribute(k)!));
      for (const [n, k] of [[cell, 'style'], [box, 'mermaidBaseStyle']] as const) if (n.hasAttribute(k)) n.setAttribute(k, n.getAttribute(k)!.replace(/;?$/, ';html=1;'));
    }
    for (const k of ['label', 'mermaidBaseValue']) { const [name, about] = (box.getAttribute(k) ?? '').split(DESC); if (about) box.setAttribute(k, `${name}<font style="font-size: ${Math.round(16 * FONT * SMALL)}px;">${about}</font>`); }
    for (const p of geo.querySelectorAll('mxPoint')) { set(p, 'x', num(p, 'x') * KX); set(p, 'y', num(p, 'y') * FONT); }
    if (geo.getAttribute('relative') === '1') continue;
    const w = num(geo, 'width'), h = num(geo, 'height') * FONT, mark = /^ellipse|targetShapes=umlLifeline/.test(style); // 번호, 점, 활성 막대는 가운데를 두고 글자만큼만 줄인다.
    const cut = plainHead ? (65 * FONT - HEAD) / 2 : 0, width = w * (mark ? FONT : KX);
    if (cut) slim.set(box.getAttribute('id')!, cut);
    set(geo, 'x', (num(geo, 'x') + w / 2) * KX - width / 2); set(geo, 'y', num(geo, 'y') * FONT + cut - (slim.get(cell.getAttribute('parent')!) ?? 0));
    set(geo, 'width', width); set(geo, 'height', h - 2 * cut);
  }
  return mxUtils.getXml(doc) as string;
}

/** 그릴 것이 없으면 null. 쓰는 도중의 줄이 참여자로 튀어나오지 않게 모르는 줄은 비우고 넘긴다. */
function convert(text: string, bad: number[], id: KindId): string | null {
  const measure = mxUtils.getSizeForString, { family, FONT, KX } = scale(), sequence = id === 'sequence';
  // 가로를 더 줄여도 긴 글이 넘치지 않게, 변환기에는 글자 폭을 그만큼 넓게 알려 준다.
  mxUtils.getSizeForString = (t: string, size: number, _font: string, ...rest: unknown[]) => {
    // 변환기는 <b> 같은 태그도 글자로 재므로 꾸민 모습으로 잰다. 적은 글자 크기는 줄이지 않는 것이라 미리 키운다.
    if (sequence) t = String(t).replace(/&lt;(\/?(?:b|i|u|s|em|strong|sub|sup|font|span)(?:\s(?:(?!&[lg]t;).)*)?)&gt;/gi, (_m, tag) => `<${tag.replace(/&quot;/g, '"').replace(/(font-size:\s*)([\d.]+)px/gi, (_x: string, k: string, v: string) => `${k}${Number(v) / FONT}px`)}>`);
    const [said, below] = String(t).split(UNDER), [name, about] = said!.split(DESC), b = measure.call(mxUtils, name, size, family, ...rest);
    if (about) { const d = measure.call(mxUtils, about, size * SMALL, family, ...rest); b.width = Math.max(b.width, d.width); b.height += d.height; }
    if (below) b.width = Math.max(b.width, measure.call(mxUtils, below, size * SMALL, family, ...rest).width); // 높이는 그린 뒤에 벌린다.
    if (b.width > 0) b.width = sequence ? b.width * FONT / KX + 12 : b.width * 1.05 + 4;
    return b;
  };
  try {
    const clean = breaks(withHead(text.split('\n').map((l, i) => (bad.includes(i + 1) ? '' : l)).join('\n'), id));
    const xml = mxMermaidToDrawio.parseText(sequence ? describe(clean) : id === 'arch' ? fillGroups(clean) : id === 'req' ? padBoxes(clean) : clean, null)?.replace(/&amp;lt;br\s*\/?&amp;gt;|&amp;#xa;/g, '&lt;br&gt;') as string | undefined; // 아키텍처, 패킷, C4는 <br/>을 글자로 적는다.
    return xml && /\svertex="1"/.test(xml) ? (sequence ? compact(xml) : fit(xml, id)) : null;
  } finally { mxUtils.getSizeForString = measure; }
}

const ONLY_SHAPE = '도면에서 고친 이 글자는 글로 옮길 수 없어 도형에만 남겼습니다.';
/** 도면에서 고친 글자를 글에 옮긴다(시퀀스 제외). 다시 그렸을 때 그 도형의 글자만 달라지는 자리를 찾고, 없으면 null */
// shortcut: 40곳까지만 해 본다. 같은 글자가 아주 많은 그림에서 자주 막히면 종류별 해석이 필요하다.
function rewrite(text: string, id: KindId, key: string, before: string, after: string): { text: string; key: (k: string) => string } | null {
  const bad = badLines(text, id), base = labels(convert(text, bad, id) ?? '<x/>');
  if (!same(base.get(key) ?? '', before)) return null;
  const fits = (next: string, to = (k: string): string => k): boolean => {
    const wrong = badLines(next, id); if (wrong.length !== bad.length) return false;
    let made: Map<string, string>; try { made = labels(convert(next, wrong, id) ?? '<x/>'); } catch { return false; }
    return made.size === base.size && [...base].every(([k, v]) => made.has(to(k)) && same(made.get(to(k))!, k === key ? after : v));
  };
  const keep = (k: string): string => k, edge = key.startsWith('e:');
  function* all(): Generator<{ text: string; key: (k: string) => string }> {
    for (const t of rewrites(text, before, after)) yield { text: t, key: keep };
    if (edge) for (const t of edgeTexts(text, id, before, after)) yield { text: t, key: keep };
    else yield* renames(text, id, before, after);
  }
  let tries = 0;
  for (const next of all()) { if (++tries > 40) break; if (fits(next.text, next.key)) return next; }
  return null;
}

/** 도면 왼쪽에 붙는 글 패널. 쓰는 대로 도면의 그림이 바뀌고, 글로 그린 다른 그림을 고르면 그 글로 바뀐다. */
export function installSequence(ui: any): void {
  const graph = ui.editor.graph, model = graph.model, undo = ui.editor.undoManager;
  const panel = el('div'); panel.className = 'ddSeq'; panel.hidden = true;
  const button = (text: string, fn: () => void): HTMLButtonElement => { const b = el('button', '', text); b.className = 'geBtn'; b.onclick = fn; return b; };
  const top = el('div'), input = el('textarea'), note = el('div'), help = el('details');
  top.className = 'ddSeqTop'; input.className = 'ddSeqText'; note.className = 'ddSeqNote';
  input.spellcheck = false; input.setAttribute('aria-label', '그림으로 바꿀 글'); note.setAttribute('role', 'status');
  help.className = 'ddSeqHelp'; help.tabIndex = -1;
  help.append(el('summary', '', '문법 보기'));
  // 고른 글의 Ctrl+C가 도면의 복사로 넘어가지 않게 한다.
  help.addEventListener('keydown', (e) => e.stopPropagation());
  help.ontoggle = () => { if (help.open && !help.querySelector('h4')) fillHelp(); };

  let now: KindId = 'sequence'; // 쓰고 있는 종류
  let target: any = null; // 고치고 있는 그림(묶음)
  let applied = ''; // target에 들어 있는 글
  let timer = 0, busy = false, last: any = null; // last: 이어 쓴 글을 합칠 되돌리기 단계

  const textOf = (cell: any): string | null => {
    const data = graph.getAttributeForCell(cell, 'mermaidData');
    if (!data || graph.isCellLocked(cell)) return null;
    try { const t = String(JSON.parse(data).data ?? ''); return kindOf(t) ? t : null; } catch { return null; }
  };
  const around = (cell: any): any => { for (let c = cell; c; c = model.getParent(c)) if (textOf(c) !== null) return c; return null; };
  const first = (): any => Object.values(model.cells).find((c) => textOf(c) !== null) ?? null;

  const say = (msg = ''): void => {
    const bad = badLines(input.value, now);
    note.textContent = msg || (bad.length ? `알아보지 못한 줄: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? ` 외 ${bad.length - 5}개` : ''}` : '');
  };
  const write = (xml: string, src: string): void => {
    busy = true;
    // 글자를 칠 때마다 되돌리기 단계가 쌓이지 않게, 이어 쓴 것은 한 단계로 합친다.
    undo.undoableEditHappened = (e: any): void => {
      if (!last || undo.history[undo.indexOfNextAdd - 1] !== last) { last = e; mxUndoManager.prototype.undoableEditHappened.call(undo, e); return; }
      undo.trim(); last.changes.push(...e.changes); undo.fireEvent(new mxEventObject(mxEvent.ADD, 'edit', last));
    };
    try {
      if (target) {
        // 도형에서 글자를 꾸몄으면 그 모습을 지키느라 새 글이 들어가지 않는다. 글이 바뀐 것은 꾸밈을 둔 채 글만 바꾼다.
        const attr = (c: any, k: string): string => String(graph.getAttributeForCell(c, k) ?? ''), styled = new Map<string, string>();
        for (const c of model.getDescendants(target)) { const key = attr(c, 'mermaidId'), label = attr(c, 'label'), base = attr(c, 'mermaidBaseValue'); if (key && label !== base && same(label, base)) styled.set(key, label); }
        model.beginUpdate();
        try {
          ui.replaceLockedGroupChildren(target, xml, src, null);
          for (const c of model.getDescendants(target)) { const old = styled.get(attr(c, 'mermaidId')), base = attr(c, 'mermaidBaseValue'); if (old && !same(old, base)) graph.setAttributeForCell(c, 'label', reword(old, plain(base), /\n<font style="font-size: (\d+px);">/.exec(base)?.[1])); }
        } finally { model.endUpdate(); }
      }
      else {
        const p = graph.getFreeInsertPoint();
        target = ui.importXml(mxMermaidToDrawio.wrapGroup(xml, src, null), p.x, p.y, true).find((c: any) => textOf(c) !== null) ?? null;
        graph.clearSelection(); graph.scrollCellToVisible(target);
      }
      applied = src;
    } finally { delete undo.undoableEditHappened; busy = false; }
  };
  const apply = (): void => {
    clearTimeout(timer); timer = 0;
    setKind(kindOf(input.value) ?? now); // 다른 종류의 글을 붙여 넣으면 따라간다.
    const src = withHead(input.value, now);
    if (target && src === applied) { say(); return; }
    try {
      const xml = convert(input.value, badLines(input.value, now), now);
      if (xml) write(xml, src);
      say(xml || !target ? '' : '그릴 내용이 없어 도면은 그대로 두었습니다.');
    } catch (e) { console.error('sequence', e); say('그림으로 바꾸지 못했습니다. 마지막에 고친 줄을 확인해 주세요.'); }
  };
  const flush = (): void => { if (timer) apply(); };
  const show = (cell: any): void => {
    clearTimeout(timer); timer = 0; last = null;
    target = cell; applied = cell ? textOf(cell)! : '';
    if (cell) setKind(kindOf(applied)!);
    // 시퀀스는 첫 줄이 늘 같아 감춘다. 다른 종류는 방향이나 그림 종류를 첫 줄에서 고친다.
    input.value = now === 'sequence' ? applied.replace(/^\s*sequenceDiagram[ \t]*(\n|$)/, '') : applied;
    say();
  };
  /** 지금 그림은 두고 새 그림을 쓰기 시작한다. */
  const fresh = (id: KindId): void => {
    flush(); graph.clearSelection(); setKind(id); show(null);
    if (id !== 'sequence') input.value = kind(id).head + '\n';
    input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  };

  /** 커서가 있는 줄 다음에 예문을 넣는다. Ctrl+Z로 되돌릴 수 있게 입력한 것처럼 넣는다. */
  const insert = (code: string): void => {
    const v = input.value;
    // 첫 줄만 있으면 예문의 첫 줄(방향, C4의 종류)까지 통째로 바꾼다.
    if (now !== 'sequence' && !withoutHead(v).trim()) { input.focus(); input.select(); document.execCommand('insertText', false, withHead(code, now)); return; }
    if (now !== 'sequence') code = withoutHead(code);
    const end = v.indexOf('\n', input.selectionEnd), at = end < 0 ? v.length : end;
    input.focus(); input.setSelectionRange(at, at);
    document.execCommand('insertText', false, (v.slice(v.lastIndexOf('\n', at - 1) + 1, at).trim() ? '\n' : '') + code);
  };
  const fillHelp = (): void => {
    help.append(el('p', '', '예문을 골라 넣기를 누르면 위 글의 커서가 있는 줄 다음에 들어갑니다. 이름과 내용만 바꿔 쓰세요. 글자 안에서 줄을 바꾸려면 \\n을 씁니다.'));
    for (const [group, items] of GUIDES[now]) {
      help.append(el('h4', '', group));
      for (const [title, about, code] of items) {
        const card = el('section'), bar = el('div'), pic = el('div'); bar.className = 'ddSeqTop'; pic.className = 'ddSeqPic';
        const copy = button('복사', () => { void navigator.clipboard.writeText(code).then(() => { copy.textContent = '복사됨'; }, () => { copy.textContent = '복사 실패'; }).then(() => setTimeout(() => { copy.textContent = '복사'; }, 1200)); });
        bar.append(el('b', '', title), copy, button('넣기', () => insert(code)));
        card.append(bar, el('p', '', about), el('pre', '', code), pic); help.append(card);
        const id = now;
        setTimeout(() => { if (!pic.isConnected) return; try { const g = thumb(ui, convert(code, [], id)!); g.style.cssText = 'display:block;max-width:100%;max-height:170px;height:auto;margin:auto;pointer-events:none;'; pic.append(g); } catch (e) { console.error('sequence', e); } }, 0);
      }
    }
  };

  // 패널이 도면을 가리지 않게 자리를 비운다.
  let width = -1;
  const layout = (): void => {
    if (panel.offsetWidth === width) return;
    width = panel.offsetWidth;
    ui.diagramContainer.style.marginLeft = width ? width + 'px' : '';
    ui.tabContainer.style.marginLeft = width ? width - 10 + 'px' : ''; // index.html의 margin-left:-10px과 맞춘다.
    ui.checkTabScrollerOverflow(); graph.sizeDidChange();
  };
  const open = (cell: any): void => { flush(); panel.hidden = false; if (cell !== target || !cell) show(cell); layout(); input.focus(); };
  const close = (): void => { flush(); panel.hidden = true; layout(); graph.container.focus(); };

  // 종류를 고르면 쓰던 그림은 두고 새 그림을 시작한다.
  const pick = el('select'); pick.setAttribute('aria-label', '그림 종류');
  pick.append(...KINDS.map((k) => new Option(k.name, k.id)));
  pick.onchange = () => fresh(pick.value as KindId);
  // 쓰던 그림은 두고, 고른 예시를 새 그림으로 넣는다.
  const example = el('select'); example.setAttribute('aria-label', '예시 넣기');
  function setKind(id: KindId): void {
    if (id === now && example.length) return;
    now = id; pick.value = id; input.placeholder = kind(id).hint;
    example.replaceChildren(new Option('예시 넣기…', ''), ...examplesOf(id).map(([name], i) => new Option(name, String(i))));
    help.replaceChildren(help.querySelector('summary')!); if (help.open) fillHelp();
  }
  setKind(now);
  example.onchange = () => {
    const text = examplesOf(now)[Number(example.value)]![1]; example.selectedIndex = 0;
    flush(); graph.clearSelection(); show(null); input.value = now === 'sequence' ? text : withHead(text, now); apply(); last = null; input.focus();
  };
  const shut = button('×', close); shut.title = '닫기'; shut.setAttribute('aria-label', '닫기');
  top.append(el('b', '', '글로 그리기'), button('새 그림', () => fresh(now)), shut);
  panel.append(top, pick, example, input, note, help);
  ui.diagramContainer.parentNode.append(panel);
  new ResizeObserver(layout).observe(panel);

  input.oninput = () => { clearTimeout(timer); timer = window.setTimeout(apply, 250); };
  input.onblur = () => { flush(); last = null; };
  // Ctrl+S 같은 단축키가 방금 쓴 글을 빠뜨리지 않게 먼저 반영한다(installMenus의 단축키보다 먼저 등록해야 한다).
  window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.isComposing) flush(); }, true);
  graph.selectionModel.addListener(mxEvent.CHANGE, () => {
    if (busy || panel.hidden) return;
    const c = around(graph.getSelectionCell());
    if (c && c !== target) { flush(); show(c); }
  });
  // 되돌리기, 삭제, 페이지 이동, 다른 파일 열기로 그림이 바뀌면 글도 맞춘다.
  model.addListener(mxEvent.CHANGE, () => {
    if (busy || panel.hidden || !target) return;
    if (!model.contains(target)) show(first()); else if (textOf(target) !== applied) show(textOf(target) === null ? null : target);
  });

  // 메시지 글자를 덮는 이동 손잡이가 두 번 누르기를 가로채지 않게 한다. 옮기기는 글자를 직접 끌면 된다.
  const redraw = mxEdgeHandler.prototype.redrawHandles;
  mxEdgeHandler.prototype.redrawHandles = function (this: any): void {
    redraw.apply(this, arguments);
    if (!this.graph.getAttributeForCell(this.state.cell, 'mermaidId')) return;
    this.labelShape?.node.classList.add('ddThrough');
    // 축소해서 보면 선 가운데 손잡이도 글자를 덮는다.
    const box = this.state.text?.boundingBox;
    for (const h of [...(this.bends ?? []), ...(this.virtualBends ?? [])]) if (h?.node && h.bounds) h.node.classList.toggle('ddThrough', !!box && mxUtils.contains(h.bounds, box.getCenterX(), box.getCenterY()));
  };
  // 사람·화면 그림은 크기가 고정이고 DB 그림은 폭을 따라 커진다. 머리 상자에서 이름 줄을 뺀 자리에 맞게 줄여 이름과 겹치지 않게 한다.
  for (const [name, full, tall] of [['seqActorStick', 90, 65], ['seqBoundary', 80, 44], ['seqControl', 80, 44], ['seqEntity', 80, 44], ['seqDatabase', 0, 0]] as const) {
    const proto = mxCellRenderer.defaultShapes[name].prototype, paint = proto.paintVertexShape;
    proto.paintVertexShape = function (this: any, c: any, x: number, y: number, w: number, h: number): void {
      let k = 1;
      if (this.style?.shape === 'umlLifeline' && this.state) {
        const lines = String(this.state.view.graph.getLabel(this.state.cell) ?? '').split(/\n|<br\s*\/?>/i).length;
        k = Math.min(1, full ? h / full : 1, (h - lines * (this.style.fontSize ?? 12) * 1.2 - 5) / (tall || w / 3));
      }
      if (k === 1 || !(k > 0)) { paint.call(this, c, x, y, w, h); return; }
      c.save(); c.translate(c.state.dx * (1 / k - 1), c.state.dy * (1 / k - 1)); c.scale(k);
      paint.call(this, c, (x + w / 2) / k - w / 2, y / k, w, h / k); c.restore();
    };
  }
  // 맨 아래 이름은 줄바꿈 글자를 그대로 HTML로 그려 한 줄로 붙는다. 위쪽 이름처럼 줄을 나눈다.
  const life = mxCellRenderer.defaultShapes.umlLifeline.prototype, mirror = life.paintMirrorLabel;
  life.paintMirrorLabel = function (this: any, c: any, ...rest: unknown[]): void {
    const own = Object.getOwnPropertyDescriptor(c, 'text'), text = c.text;
    c.text = (x: number, y: number, w: number, h: number, str: string, align: string, valign: string, wrap: boolean, format: string, ...more: unknown[]) =>
      text.call(c, x, y, w, h, format === 'html' && this.style.nl2Br != '0' ? str.replace(/\r?\n/g, '<br>') : str, align, valign, wrap, format, ...more);
    try { mirror.call(this, c, ...rest); } finally { if (own) Object.defineProperty(c, 'text', own); else delete c.text; }
  };
  /** 도면에서 고친 글자를 글의 원래 줄에 되돌려 쓴다. 글자 편집과 같은 되돌리기 단계에 들어간다. */
  graph.addListener(mxEvent.LABEL_CHANGED, (_s: any, e: any) => {
    const cell = e.getProperty('cell'), before = e.getProperty('old'), group = around(model.getParent(cell));
    if (!group) return;
    const old = String(before?.getAttribute?.('label') ?? before ?? ''), label = String(graph.convertValueToString(cell) ?? '');
    if (same(old, label)) return; // 굵게처럼 꾸밈만 바꾼 것은 도형에만 남긴다.
    const text = textOf(group)!, type = kindOf(text)!;
    if (type !== 'sequence') {
      try {
        const next = rewrite(text, type, keyOf(graph, cell, group), old, label);
        if (!next) { say(ONLY_SHAPE); return; }
        if (graph.getAttributeForCell(cell, 'mermaidId')) graph.setAttributeForCell(cell, 'mermaidBaseValue', label);
        // 이름이 바뀐 도형과 선도 같은 것으로 알아보게 해, 따로 바꾼 색이나 자리를 지킨다.
        for (const c of model.getDescendants(group)) { const k = graph.getAttributeForCell(c, 'mermaidId'); if (k && next.key(k) !== k) graph.setAttributeForCell(c, 'mermaidId', next.key(k)); }
        ui.replaceLockedGroupChildren(group, convert(next.text, badLines(next.text, type), type), next.text, null);
      } catch (err) { console.error('sequence', err); say(ONLY_SHAPE); }
      return;
    }
    const id = graph.getAttributeForCell(cell, 'mermaidId') as string | null;
    const inside = (s: string): string => plain(s).replace(/^\[([^]*)\]$/, '$1');
    let spot: Spot | null = id ? { id } : null, from = plain(old), to = plain(breaks(label));
    if (!id && /^text;/.test(cell.style ?? '')) {
      const kind = cell.parent === group ? 'self' as const : 'section' as const;
      const twins = model.getDescendants(group).filter((c: any) => c === cell || (/^text;/.test(c.style ?? '') && !graph.getAttributeForCell(c, 'mermaidId') && (c.parent === group) === (kind === 'self') && same(String(graph.convertValueToString(c) ?? ''), old)));
      twins.sort((a: any, b: any) => model.getOrigin(a).y - model.getOrigin(b).y);
      spot = { kind, nth: twins.indexOf(cell) };
      if (kind === 'section') { from = inside(old); to = inside(breaks(label)); }
    }
    const next = spot && relabel(text, spot, from, to);
    try {
      const xml = next ? convert(next, badLines(next, type), type) : null;
      // 다시 읽어 고친 글자만 달라졌을 때만 반영한다.
      const ids = (x: string): any[] => [...mxUtils.parseXml(x).querySelectorAll('[mermaidId]')];
      const found: string[] = !xml ? [] : (id && !id.startsWith('n:box:') ? ids(xml).filter((n) => n.getAttribute('mermaidId') === id) : [...mxUtils.parseXml(xml).querySelectorAll('[label],[value]')]).map((n: Element) => n.getAttribute('label') ?? n.getAttribute('value') ?? '');
      const gone = !to && !!id?.startsWith('d:'); // 지운 설명
      if (!xml || (!gone && !found.some((l) => same(inside(l), to))) || ids(xml).length + Number(gone) !== ids(convert(text, badLines(text, type), type) ?? '<x/>').length) { say(ONLY_SHAPE); return; }
      // 꾸민 글자는 도형에 남기고, 아니면 글에서 새로 그린 것을 쓰게 한다.
      const made = ids(xml).find((n) => n.getAttribute('mermaidId') === id)?.getAttribute('label') ?? '';
      if (id && looks(label) === looks(made)) graph.setAttributeForCell(cell, 'mermaidBaseValue', label);
      ui.replaceLockedGroupChildren(group, xml, next, null);
    } catch (err) { console.error('sequence', err); say(ONLY_SHAPE); }
  });

  ui.actions.addAction('ddSequence', () => {
    if (!panel.hidden) { close(); return; }
    open(around(graph.getSelectionCell()) ?? (target && model.contains(target) && textOf(target) !== null ? target : first()));
    if (target) show(target); // 닫혀 있는 동안 바뀐 글을 읽는다.
  }).label = '글로 그리기';
  const editor = graph.cellEditor, edit = editor.editMermaidData;
  editor.editMermaidData = function (cell: any, trigger: any, data: string): void {
    if (textOf(cell) !== null) open(cell); else edit.call(this, cell, trigger, data);
  };
}
