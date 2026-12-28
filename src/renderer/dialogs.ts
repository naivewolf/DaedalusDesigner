// 화면에 띄우는 작은 창들
import { TEMPLATES } from '../it/templates.ts';

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, css = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e;
};
const FONT = 'font:14px "Malgun Gothic",sans-serif;line-height:1.5;';

export interface Choice<T> { label: string; value: T; main?: boolean }

/** 단추를 하나 고르는 창. 닫으면 null을 돌려준다. */
export function ask<T>(ui: any, title: string, lines: string[], choices: Choice<T>[]): Promise<T | null> {
  return new Promise((resolve) => {
    const box = el('div', FONT + 'display:flex;flex-direction:column;height:100%;box-sizing:border-box;');
    box.append(el('div', 'font-weight:bold;font-size:16px;margin-bottom:10px;', title));
    const body = el('div', 'flex:1;overflow:auto;user-select:text;');
    for (const l of lines) body.append(el('div', 'margin-bottom:6px;white-space:pre-wrap;overflow-wrap:anywhere;', l));
    const bar = el('div', 'display:flex;justify-content:flex-end;gap:8px;margin-top:12px;');
    let done = false;
    const finish = (v: T | null): void => { if (done) return; done = true; ui.hideDialog(); resolve(v); };
    let focus: HTMLButtonElement | null = null;
    for (const c of choices) {
      const b = el('button', 'padding:0 16px;min-width:80px;', c.label);
      b.className = c.main ? 'geBtn gePrimaryBtn' : 'geBtn';
      b.onclick = () => finish(c.value);
      if (c.main) focus = b;
      bar.append(b);
    }
    box.append(body, bar);
    const h = Math.min(420, 120 + lines.reduce((a, l) => a + 28 * Math.max(1, Math.ceil(l.length / 34)), 0));
    ui.showDialog(box, 460, h, true, true, () => { if (!done) { done = true; resolve(null); } });
    focus?.focus();
  });
}
export const tell = (ui: any, title: string, lines: string[]): Promise<unknown> => ask(ui, title, lines, [{ label: '확인', value: true, main: true }]);

/** 내보낼 쪽을 고르는 창. 고른 쪽 번호(0부터)를 돌려주고, 닫으면 null을 돌려준다. note는 창 아래에 적을 안내다. */
export function pagesDialog(ui: any, first: 'all' | 'now', note = ''): Promise<number[] | null> {
  return new Promise((resolve) => {
    const names: string[] = ui.pages.map((p: any) => String(p.getName())), current: number = ui.pages.indexOf(ui.currentPage);
    const box = el('form', FONT + 'display:flex;flex-direction:column;gap:8px;height:100%;box-sizing:border-box;');
    const line = (type: string, text: string, checked: boolean): [HTMLLabelElement, HTMLInputElement] => {
      const l = el('label', 'display:flex;align-items:center;gap:8px;overflow-wrap:anywhere;'), i = el('input', 'flex:none;');
      i.type = type; i.checked = checked; if (type === 'radio') i.name = 'dd-range';
      l.append(i, el('span', '', text)); return [l, i];
    };
    const [allRow, all] = line('radio', `전체 페이지 (${names.length}쪽)`, first === 'all'), [nowRow, now] = line('radio', `현재 페이지 (${names[current]})`, first === 'now'), [someRow, some] = line('radio', '페이지 지정', false);
    const list = el('fieldset', 'flex:1;min-height:0;overflow:auto;margin:0;border:1px solid #c9d1da;border-radius:5px;padding:6px 10px;'); list.setAttribute('aria-label', '내보낼 페이지');
    const checks = names.map((n, i) => { const [l, c] = line('checkbox', `${i + 1}. ${n}`, i === current); list.append(l); return c; });
    const go = el('button', 'padding:0 16px;min-width:80px;', '다음…'), cancel = el('button', 'padding:0 16px;min-width:80px;', '취소'), bar = el('div', 'display:flex;justify-content:flex-end;gap:8px;');
    go.className = 'geBtn gePrimaryBtn'; cancel.className = 'geBtn'; cancel.type = 'button'; bar.append(cancel, go);
    const picked = (): number[] => names.map((_n, i) => i).filter((i) => all.checked || (now.checked ? i === current : checks[i]!.checked));
    const update = (): void => { list.disabled = !some.checked; list.style.opacity = some.checked ? '' : '.5'; go.disabled = !picked().length; };
    let done = false;
    const finish = (v: number[] | null): void => { if (done) return; done = true; ui.hideDialog(); resolve(v); };
    box.onchange = update; cancel.onclick = () => finish(null);
    box.onsubmit = (e) => { e.preventDefault(); finish(picked()); };
    box.append(el('div', 'font-weight:bold;font-size:16px;', '어느 페이지를 내보낼까요?'), allRow, nowRow, someRow, list); if (note) box.append(el('div', 'color:#5a6472;font-size:12px;', note)); box.append(bar); update();
    ui.showDialog(box, 400, 380, true, true, () => { if (!done) { done = true; resolve(null); } });
    (first === 'all' ? all : now).focus();
  });
}

export type StartChoice = { kind: 'blank' } | { kind: 'template'; id: string } | { kind: 'open' } | { kind: 'recent'; path: string };

/** 새 도면을 고르는 창: 빈 도면, 양식, 최근 파일 */
export async function startDialog(ui: any, closable: boolean): Promise<StartChoice | null> {
  const recent = await daedalusHost.recent();
  return new Promise((resolve) => {
    const box = el('div', FONT + 'display:flex;flex-direction:column;height:100%;box-sizing:border-box;');
    box.append(el('div', 'font-weight:bold;font-size:18px;margin-bottom:12px;', '무엇을 그릴까요?'));
    const row = el('div', 'display:flex;gap:18px;flex:1;min-height:0;');
    const grid = el('div', 'flex:1;display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;align-content:start;overflow:auto;padding:2px;');
    let done = false;
    const finish = (v: StartChoice | null): void => { if (done) return; done = true; ui.hideDialog(); resolve(v); };
    const card = (title: string, desc: string, key: string, on: () => void): void => {
      const b = el('button', 'all:unset;box-sizing:border-box;cursor:pointer;border:1px solid #c9d1da;border-radius:8px;background:#fff;color:#222;overflow:hidden;display:flex;flex-direction:column;' + FONT);
      const pic = el('div', 'height:118px;background:#f7f9fb;display:flex;align-items:center;justify-content:center;border-bottom:1px solid #e3e8ee;padding:6px;box-sizing:border-box;');
      const cap = el('div', 'padding:8px 10px;');
      cap.append(el('div', 'font-weight:bold;', title), el('div', 'color:#5a6472;font-size:12px;', desc));
      b.append(pic, cap); b.dataset.key = key; b.onclick = on;
      b.onmouseenter = () => { b.style.borderColor = '#2f6fb3'; }; b.onmouseleave = () => { b.style.borderColor = '#c9d1da'; };
      b.onfocus = b.onmouseenter as any; b.onblur = b.onmouseleave as any;
      grid.append(b);
      const t = TEMPLATES.find((x) => x.id === key);
      if (t) setTimeout(() => { try { pic.append(thumb(ui, t.xml())); } catch { /* 미리보기가 없어도 쓸 수 있다 */ } }, 0);
      else pic.append(el('div', 'width:120px;height:84px;background:#fff;border:1px solid #c9d1da;'));
    };
    card('빈 도면', 'A4 가로 한 장', 'blank', () => finish({ kind: 'blank' }));
    for (const t of TEMPLATES) card(t.title, t.desc, t.id, () => finish({ kind: 'template', id: t.id }));
    const side = el('div', 'width:240px;display:flex;flex-direction:column;min-height:0;');
    const open = el('button', 'width:100%;margin:0 0 14px 0;', '파일 열기…'); open.className = 'geBtn gePrimaryBtn';
    open.onclick = () => finish({ kind: 'open' });
    side.append(open, el('div', 'font-weight:bold;margin-bottom:6px;', '최근 파일'));
    const list = el('div', 'flex:1;overflow:auto;');
    for (const p of recent) {
      const a = el('button', 'all:unset;box-sizing:border-box;cursor:pointer;display:block;width:100%;padding:5px 6px;border-radius:5px;' + FONT);
      a.append(el('div', 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', p.split(/[\\/]/).pop()), el('div', 'font-size:11px;color:#7a838f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', p));
      a.title = p; a.onclick = () => finish({ kind: 'recent', path: p });
      a.onmouseenter = () => { a.style.background = '#e8f0f9'; }; a.onmouseleave = () => { a.style.background = ''; };
      list.append(a);
    }
    if (!recent.length) list.append(el('div', 'color:#7a838f;font-size:12px;', '아직 연 파일이 없습니다.'));
    side.append(list); row.append(grid, side); box.append(row);
    ui.showDialog(box, 860, 440, true, closable, () => { if (!done) { done = true; resolve(null); } });
  });
}

/** 양식 첫 쪽의 작은 그림 */
export function thumb(ui: any, xml: string): SVGElement {
  const doc = mxUtils.parseXml(xml);
  const own = mxUtils.parseXml(mxUtils.getXml(doc.getElementsByTagName('mxGraphModel')[0]));
  const g = Graph.createOffscreenGraph(ui.editor.graph.getStylesheet());
  document.body.appendChild(g.container);
  try {
    new mxCodec(own).decode(own.documentElement, g.getModel());
    const svg = g.getSvg(null, 1, 8, false, null, true) as SVGElement;
    svg.setAttribute('viewBox', `0 0 ${parseFloat(svg.getAttribute('width')!)} ${parseFloat(svg.getAttribute('height')!)}`);
    svg.style.cssText = 'width:100%;height:100%;pointer-events:none;';
    return svg;
  } finally { g.container.remove(); g.destroy?.(); }
}

export async function aboutDialog(ui: any): Promise<void> {
  const i = await daedalusHost.info();
  await tell(ui, `다이달로스 ${i.version}`, [
    'Visio 형식(.vsdx)으로 저장하는 IT 설계 편집기입니다.',
    '화면 편집기는 draw.io(Apache License 2.0)를 바탕으로 합니다. 이 프로그램은 draw.io나 Microsoft와 관계가 없습니다.',
    `이번 실행에서 막은 외부 통신 시도: ${i.blocked.length}건`,
    `Electron ${i.electron}, Chromium ${i.chrome}`,
  ]);
}
