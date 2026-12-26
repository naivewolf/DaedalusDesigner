// 시퀀스 다이어그램 글의 줄 해석: 모르는 줄 찾기, 도면에서 고친 글자를 원래 줄에 되돌려 쓰기. 규칙은 draw.io에 든 변환기와 맞춘다.
export const HEADER = /^\s*sequenceDiagram\b/m;

const NAME = `(?:"[^"]*"|'[^']*'|[^\\s\\-:;+#,"']+)`;
const MESSAGE = new RegExp(`^(${NAME})\\s*(?:-->>|->>|-->|->|--x|-x|--\\)|-\\))(?!>)\\s*[+-]?\\s*(?:\\(\\))?\\s*(${NAME})[^:]*`);
const NOTE = new RegExp(`^note\\s+(?:(?:right|left)\\s+of|over)\\s+(${NAME})(?:\\s*,\\s*(${NAME}))?\\s*`, 'i');
const ACTOR = /^((?:create\s+)?(?:participant|actor|boundary|control|entity|database|collections|queue)\s+)("[^"]*"|'[^']*'|[\w\-./\u0080-\uffff]+)\s*(@\{[^}]*\})?\s*(?:as\s+(.*))?$/i;
const SECTION = /^(loop|alt|opt|par|critical|break|ref|else|and|option)(?:\s+(.*))?$/i;
const OTHER = /^(%%|(sequenceDiagram|end)\s*$|autonumber(\s|$)|(activate|deactivate|destroy|links?|properties|details)\s+\S|(box|rect)(\s|$)|acc(Title|Descr)\b)/i;

/** 변환기는 모르는 줄을 말없이 건너뛰거나 참여자로 만들므로 따로 찾아 빼고 줄 번호를 알려 준다. */
// shortcut: 한 줄씩만 본다. 여러 줄짜리 accDescr이나 머리말(---)을 쓰면 잘못 알릴 수 있고, 그때는 변환기 쪽 오류 정보가 필요하다.
export const badLines = (text: string): number[] => text.split('\n').flatMap((l, i) => { const t = l.trim(); return !t || [MESSAGE, NOTE, ACTOR, SECTION, OTHER].some((r) => r.test(t)) ? [] : [i + 1]; });

const bare = (name: string): string => name.replace(/^(["'])(.*)\1$/, '$2').replace(/(.)\(\)$/, '$1');
/** 도형의 글자(HTML)를 보통 글로 바꾼다. */
export function plain(label: string): string {
  const html = label.replace(/<br\s*\/?>/gi, '\n').replace(/<(div|p|li)\b/gi, '\n$&');
  return (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\u00a0/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}
export const same = (a: string, b: string): boolean => plain(a).replace(/\s/g, '') === plain(b).replace(/\s/g, '');

/** 고친 글자가 어디 것인지: 변환기가 붙인 번호(id)나, 번호가 없으면 종류와 같은 글자 가운데 몇 번째인지(nth) */
export type Spot = { id: string } | { kind: 'section' | 'self'; nth: number };

/** 글에서 old를 쓴 줄을 찾아 value로 바꾼다. 찾지 못하면 null */
export function relabel(text: string, spot: Spot, old: string, value: string): string | null {
  const lines = text.split('\n'), now = value.replace(/\n/g, '<br/>');
  const put = (i: number, line: string): string => { const l = lines[i]!; lines[i] = l.slice(0, l.length - l.trimStart().length) + line; return lines.join('\n'); };
  const message = (l: string): { head: string; from: string; to: string; text: string } | null => {
    const m = MESSAGE.exec(l); if (!m || ACTOR.test(l) || NOTE.test(l) || SECTION.test(l)) return null;
    return { head: m[0].trimEnd(), from: bare(m[1]!), to: bare(m[2]!), text: l.slice(m[0].length).replace(/^:\s*/, '') };
  };
  const all = lines.map((l) => l.trim());
  if (!('id' in spot)) {
    let n = spot.nth;
    for (const [i, l] of all.entries()) {
      const s = SECTION.exec(l), m = message(l);
      if (spot.kind === 'section' && s && same(s[2] ?? '', old) && n-- === 0) return put(i, `${s[1]} ${now}`);
      if (spot.kind === 'self' && m && m.from === m.to && same(m.text, old) && n-- === 0) return put(i, `${m.head}: ${now}`);
    }
    return null;
  }
  const { id } = spot;
  if (id.startsWith('e:')) {
    const count = new Map<string, number>();
    for (const [i, l] of all.entries()) {
      const m = message(l); if (!m) continue;
      const key = `e:${m.from}->${m.to}`, k = count.get(key) ?? 0; count.set(key, k + 1);
      if (`${key}#${k}` === id) return put(i, `${m.head}: ${now}`);
    }
    return null;
  }
  const note = /^n:note(\d+)$/.exec(id);
  if (note) {
    let n = Number(note[1]);
    for (const [i, l] of all.entries()) { const m = NOTE.exec(l); if (m && n-- === 0) return put(i, `${m[0].trimEnd()}: ${now}`); }
    return null;
  }
  if (id.startsWith('n:box:')) {
    const i = all.findIndex((l) => /^box\s/i.test(l) && l.endsWith(id.slice(6)));
    return i < 0 ? null : put(i, all[i]!.slice(0, all[i]!.length - id.slice(6).length) + now);
  }
  if (!id.startsWith('n:')) return null;
  // 참여자: 선언이 있으면 이름표를 바꾸고, 없으면 처음 나오는 줄 앞에 선언을 넣는다(늘어선 순서가 바뀌지 않게).
  const who = id.slice(2), seen = new Set<string>();
  for (const [i, l] of all.entries()) {
    const a = ACTOR.exec(l);
    if (a) {
      const flipped = /^["']/.test(a[2]!) && a[4], key = flipped ? a[4]!.trim() : bare(a[2]!);
      if (key === who) return put(i, `${a[1]}${flipped ? key : a[2]}${a[3] ?? ''} as ${now}`);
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
