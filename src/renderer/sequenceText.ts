// 시퀀스 다이어그램 글의 줄 해석: 모르는 줄 찾기, 도면에서 고친 글자를 원래 줄에 되돌려 쓰기. 규칙은 draw.io에 든 변환기와 맞춘다.
export const HEADER = /^\s*sequenceDiagram\b/m;

const NAME = `(?:"[^"]*"|'[^']*'|[^\\s\\-:;+#,"']+)`;
const MESSAGE = new RegExp(`^(${NAME})\\s*(?:-->>|->>|-->|->|--x|-x|--\\)|-\\))(?!>)\\s*[+-]?\\s*(?:\\(\\))?\\s*(${NAME})[^:]*`);
const NOTE = new RegExp(`^note\\s+(?:(?:right|left)\\s+of|over)\\s+(${NAME})(?:\\s*,\\s*(${NAME}))?\\s*`, 'i');
const ACTOR = /^((?:create\s+)?(?:participant|actor|boundary|control|entity|database|collections|queue)\s+)("[^"]*"|'[^']*'|[\w\-./\u0080-\uffff]+)\s*(@\{[^}]*\})?\s*(?:as\s+(.*?))?(?:\s+\|(?:\s+(.*))?)?$/i; // | 뒤는 이름 밑에 작게 쓰는 설명
const SECTION = /^(loop|alt|opt|par|critical|break|ref|else|and|option)(?:\s+(.*))?$/i;
const OTHER = /^(%%|(sequenceDiagram|end)\s*$|autonumber(\s|$)|(activate|deactivate|destroy|links?|properties|details)\s+\S|(box|rect)(\s|$)|acc(Title|Descr)\b)/i;

/** 변환기는 모르는 줄을 말없이 건너뛰거나 참여자로 만들므로 따로 찾아 빼고 줄 번호를 알려 준다. */
// shortcut: 한 줄씩만 본다. 여러 줄짜리 accDescr이나 머리말(---)을 쓰면 잘못 알릴 수 있고, 그때는 변환기 쪽 오류 정보가 필요하다.
export const badLines = (text: string): number[] => text.split('\n').flatMap((l, i) => { const t = l.trim(); return !t || [MESSAGE, NOTE, ACTOR, SECTION, OTHER].some((r) => r.test(t)) ? [] : [i + 1]; });

/** 글에 쓴 \n을 줄바꿈으로 읽는다. 순서도의 [\이름/]은 상자 모양이라 둔다. */
export const breaks = (text: string): string => text.replace(/(?<!\[)\\n/g, '<br/>');

const bare = (name: string): string => name.replace(/^(["'])(.*)\1$/, '$2').replace(/(.)\(\)$/, '$1');
/** 변환기는 설명을 모르므로 이름의 다음 줄로 넘기고, 그린 뒤에 찾아 작게 하도록 앞에 표시를 둔다. */
export const DESC = '\ue000';
/** 메시지 설명의 표시. 화살표 아래에 따로 놓으므로 참여자와 나눈다. */
export const UNDER = '\ue001';
/** 메시지 줄을 화살표까지(head)와 내용, 설명으로 나눈다. 메시지가 아니면 null */
const message = (l: string): { head: string; from: string; to: string; text: string; about: string } | null => {
  const m = MESSAGE.exec(l); if (!m || ACTOR.test(l) || NOTE.test(l) || SECTION.test(l)) return null;
  const [, text, about] = /^(.*?)(?:(?:^|\s+)\|(?:\s+(.*))?)?$/.exec(l.slice(m[0].length).replace(/^:\s*/, ''))!;
  return { head: m[0].trimEnd(), from: bare(m[1]!), to: bare(m[2]!), text: text!, about: about ?? '' };
};
export const describe = (text: string): string => text.split('\n').map((l) => {
  const said = message(l.trim()); if (said?.about) return `${said.head}: ${said.text}<br/>${UNDER}${said.about}`;
  const a = ACTOR.exec(l.trim()); if (!a?.[5]) return l;
  const name = bare(a[2]!), more = `<br/>${DESC}${a[5]}`, quoted = /^["']/.test(a[2]!);
  // 따옴표로 쓰면 변환기가 앞을 보이는 이름, as 뒤를 부르는 이름으로 읽는다.
  return a[1] + (quoted ? `"${name}${more}"${a[3] ?? ''} as ${a[4] || `"${name}"`}` : `${a[2]}${a[3] ?? ''} as ${a[4] || name}${more}`);
}).join('\n');

const NOT_TAG = /<(?!\/?(?:a|b|i|u|s|em|strong|strike|del|ins|small|big|sub|sup|font|span|br|hr|div|p|h[1-6]|ul|ol|li|table|t(?:head|body|foot|r|d|h)|col(?:group)?|img|pre|code|blockquote|center)(?:\s[^<>]*)?\/?>)/gi; // List<String>의 꺾쇠
/** 도형의 글자(HTML)를 보통 글로 바꾼다. */
export function plain(label: string): string {
  const html = label.replace(NOT_TAG, '&lt;').replace(/<br\s*\/?>/gi, '\n').replace(/<(div|p|li)\b/gi, '\n$&');
  return (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\u00a0/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}
export const same = (a: string, b: string): boolean => plain(breaks(a)).replace(/\s/g, '') === plain(breaks(b)).replace(/\s/g, '');

const TAG = 'b|i|u|s|em|strong|sub|sup|font|span';
/** 꾸미는 태그가 짝이 맞게 들어 있는지. List<String> 같은 꺾쇠는 글자로 본다. */
export const tagged = (text: string): boolean => new RegExp(`<(${TAG})(\\s[^<>]*)?>[^]*</\\1>`, 'i').test(text);
/** 꾸미는 태그와 줄바꿈만 태그로 두고 다른 꺾쇠는 글자로 보이게 한다. */
export const markup = (text: string): string => text.replace(new RegExp(`<(?!/?(?:${TAG}|br)(?:\\s[^<>]*)?/?>)`, 'gi'), '&lt;').replace(/\n/g, '<br>');
/** 글자에 준 꾸밈(태그). 줄을 나누는 태그는 뺀다. */
export const looks = (label: string): string => (label.match(/<(?!\/|(?:br|div|p)\b)[^>]+>/gi) ?? []).join('');
/** 꾸민 글자(HTML)에서 글만 text로 바꾼다. 줄마다 달라진 자리만 고쳐 그 자리의 꾸밈을 따르게 한다. extra: 늘어난 줄에 줄 크기 */
export function reword(html: string, text: string, extra = ''): string {
  const body = new DOMParser().parseFromString(html.replace(/\r?\n/g, '<br>'), 'text/html').body, walk = document.createTreeWalker(body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let rows: Text[][] = [[]];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeType === 3) rows.at(-1)!.push(n as Text); else if (/^(br|div|p)$/i.test(n.nodeName)) rows.push([]);
  rows = rows.filter((r) => r.some((t) => t.data.trim()));
  const lines = text.split('\n');
  for (const [i, row] of rows.entries()) {
    const old = row.map((t) => t.data).join(''), now = lines[i];
    if (now === undefined) { // 없어진 줄
      for (const t of row) t.data = '';
      [...body.querySelectorAll('br')].at(-1)?.remove(); continue;
    }
    let a = 0, z = 0, at = 0, put = false;
    while (a < old.length && a < now.length && old[a] === now[a]) a++;
    while (z < old.length - a && z < now.length - a && old[old.length - 1 - z] === now[now.length - 1 - z]) z++;
    const end = old.length - z, mid = now.slice(a, now.length - z);
    for (const t of row) {
      const s = t.data, from = at, to = at + s.length; at = to;
      const here = !put && (end > a ? to > a : to >= a); if (here) put = true; // 바뀐 글자가 있던 자리의 꾸밈을 따른다.
      t.data = s.slice(0, Math.max(0, a - from)) + (here ? mid : '') + s.slice(Math.max(0, end - from));
    }
  }
  for (const more of lines.slice(rows.length)) { const t = document.createElement(extra ? 'font' : 'span'); t.textContent = more; if (extra) t.style.fontSize = extra; body.append(document.createElement('br'), extra ? t : more); }
  return body.innerHTML;
}

/** 고친 글자가 어디 것인지: 변환기가 붙인 번호(id)나, 번호가 없으면 종류와 같은 글자 가운데 몇 번째인지(nth) */
export type Spot = { id: string } | { kind: 'section' | 'self'; nth: number };

/** 글에서 old를 쓴 줄을 찾아 value로 바꾼다. 찾지 못하면 null */
export function relabel(text: string, spot: Spot, old: string, value: string): string | null {
  const lines = text.split('\n'), now = value.replace(/\n/g, '<br/>');
  // 글에 쓴 <b> 같은 태그는 남긴다.
  const keep = (was: string, to: string): string => (to && tagged(was) ? reword(markup(breaks(was)), to) : to).replace(/\n|<br>/g, '<br/>');
  const put = (i: number, line: string): string => { const l = lines[i]!; lines[i] = l.slice(0, l.length - l.trimStart().length) + (l.includes('\\n') ? line.replace(/<br\/>/g, '\\n') : line); return lines.join('\n'); };
  const say = (m: { head: string }, said: string, about: string): string => `${m.head}: ${said}${about && ` | ${about}`}`;
  const all = lines.map((l) => l.trim());
  if (!('id' in spot)) {
    let n = spot.nth;
    for (const [i, l] of all.entries()) {
      const s = SECTION.exec(l), m = message(l);
      if (spot.kind === 'section' && s && same(s[2] ?? '', old) && n-- === 0) return put(i, `${s[1]} ${keep(s[2] ?? '', value)}`);
      if (spot.kind === 'self' && m && m.from === m.to && same(m.text, old) && n-- === 0) return put(i, say(m, keep(m.text, value), m.about));
    }
    return null;
  }
  const { id } = spot;
  if (/^[ed]:/.test(id)) { // d:는 화살표 아래 설명
    const count = new Map<string, number>();
    for (const [i, l] of all.entries()) {
      const m = message(l); if (!m) continue;
      const key = `${m.from}->${m.to}`, k = count.get(key) ?? 0; count.set(key, k + 1);
      if (`${key}#${k}` === id.slice(2)) return put(i, id[0] === 'd' ? say(m, m.text, keep(m.about, value)) : say(m, keep(m.text, value), m.about));
    }
    return null;
  }
  const note = /^n:note(\d+)$/.exec(id);
  if (note) {
    let n = Number(note[1]);
    for (const [i, l] of all.entries()) { const m = NOTE.exec(l); if (m && n-- === 0) return put(i, `${m[0].trimEnd()}: ${keep(l.slice(m[0].length).replace(/^:\s*/, ''), value)}`); }
    return null;
  }
  if (id.startsWith('n:box:')) {
    const own = id.slice(6), i = all.findIndex((l) => /^box\s/i.test(l) && breaks(l).endsWith(own));
    return i < 0 ? null : put(i, breaks(all[i]!).slice(0, -own.length) + keep(own, value));
  }
  if (!id.startsWith('n:')) return null;
  // 참여자: 선언이 있으면 이름표를 바꾸고, 없으면 처음 나오는 줄 앞에 선언을 넣는다(늘어선 순서가 바뀌지 않게).
  const who = id.slice(2), seen = new Set<string>();
  for (const [i, l] of all.entries()) {
    const a = ACTOR.exec(l);
    if (a) {
      const flipped = /^["']/.test(a[2]!) && a[4], key = flipped ? a[4]!.trim() : bare(a[2]!);
      if (key === who) {
        // 설명이 있던 참여자는 이름이 쓰던 줄 수만큼만 이름이고 나머지는 설명이다.
        const shown = flipped || !a[4] ? bare(a[2]!) : a[4], rows = value.split('\n'), cut = a[5] ? breaks(shown).split(/<br\s*\/?>/i).length : rows.length;
        const name = keep(shown, rows.slice(0, cut).join('\n')), about = keep(a[5] ?? '', rows.slice(cut).join('\n'));
        return put(i, `${a[1]}${flipped ? key : a[2]}${a[3] ?? ''}${a[5] && !a[4] && name === breaks(shown) ? '' : ` as ${name}`}${about && ` | ${about}`}`);
      }
      seen.add(key); continue;
    }
    const n = NOTE.exec(l), m = message(l), names = n ? [n[1], n[2]].flatMap((x) => (x ? [bare(x)] : [])) : m ? [m.from, m.to] : [];
    const at = names.indexOf(who);
    if (at >= 0) {
      const raw = lines[i]!, pad = raw.slice(0, raw.length - raw.trimStart().length);
      lines.splice(i, 0, ...names.slice(0, at).filter((x) => !seen.has(x)).map((x) => `${pad}participant ${x}`), `${pad}participant ${who} as ${now}`);
      return lines.join('\n');
    }
    names.forEach((x) => seen.add(x));
  }
  return null;
}
