// 글로 그리는 다이어그램의 종류와 줄 해석: 종류 알아내기, 모르는 줄 찾기, 도면에서 고친 글자가 들어갈 자리 찾기. 규칙은 draw.io에 든 변환기와 맞춘다.
import { badLines as badSequence, breaks, HEADER, plain } from './sequenceText.ts';

export type KindId = 'sequence' | 'flow' | 'class' | 'state' | 'arch' | 'packet' | 'req' | 'block' | 'c4';
interface Kind {
  id: KindId; name: string;
  /** 첫 줄을 쓰지 않았을 때 붙이는 말 */
  head: string;
  word: RegExp;
  /** 변환기가 쓰는 본문 글자 크기. 정한 글자 크기를 이것으로 나눈 만큼 줄인다. */
  base: number;
  hint: string;
}
export const KINDS: Kind[] = [
  { id: 'sequence', name: '시퀀스 다이어그램', head: 'sequenceDiagram', word: /^sequenceDiagram\b/, base: 16, hint: '사용자->>서버: 요청\n서버-->>사용자: 응답' },
  { id: 'flow', name: '순서도', head: 'flowchart TD', word: /^(flowchart(-elk)?|graph)\b/, base: 16, hint: 'flowchart TD\nA[시작] --> B{확인}\nB -->|예| C[끝]' },
  { id: 'class', name: '클래스 다이어그램', head: 'classDiagram', word: /^classDiagram(-v2)?\b/, base: 16, hint: 'classDiagram\n동물 <|-- 개\n동물 : +이름' },
  { id: 'state', name: '상태 다이어그램', head: 'stateDiagram-v2', word: /^stateDiagram(-v2)?\b/, base: 16, hint: 'stateDiagram-v2\n[*] --> 대기\n대기 --> 처리 : 시작' },
  { id: 'arch', name: '아키텍처 다이어그램', head: 'architecture-beta', word: /^architecture(-beta)?\b/, base: 16, hint: 'architecture-beta\nservice web(server)[웹 서버]\nservice db(database)[DB]\nweb:R --> L:db' },
  { id: 'packet', name: '패킷 다이어그램', head: 'packet-beta', word: /^packet(-beta)?\b/, base: 12, hint: 'packet-beta\n0-15: "출발 포트"\n16-31: "도착 포트"' },
  { id: 'req', name: '요구사항 다이어그램', head: 'requirementDiagram', word: /^requirementDiagram\b/, base: 16, hint: 'requirementDiagram\nrequirement 로그인 {\n  id: 1\n  text: 로그인해야 한다\n}' },
  { id: 'block', name: '블록 다이어그램', head: 'block-beta', word: /^block(-beta)?(?!:)\b/, base: 16, hint: 'block-beta\ncolumns 2\na["화면"] b["서버"]\na --> b' },
  { id: 'c4', name: 'C4 다이어그램', head: 'C4Context', word: /^C4(Context|Container|Component|Dynamic|Deployment)\b/, base: 12, hint: 'C4Context\nPerson(u, "고객")\nSystem(s, "쇼핑몰")\nRel(u, s, "주문")' },
];
export const kind = (id: KindId): Kind => KINDS.find((k) => k.id === id)!;

/** 머리말(--- 사이)이 끝나는 줄. 없으면 0 */
const bodyStart = (lines: string[]): number => (lines[0]?.trim() === '---' ? lines.findIndex((l, i) => i > 0 && l.trim() === '---') + 1 : 0);
/** 종류를 적은 첫 줄. AI 답에서 함께 복사된 ``` 줄은 넘긴다. */
function headLine(lines: string[]): number {
  for (let i = bodyStart(lines); i < lines.length; i++) { const t = lines[i]!.trim(); if (t && !/^(%%|```)/.test(t)) return KINDS.some((k) => k.word.test(t)) ? i : -1; }
  return -1;
}
export function kindOf(text: string): KindId | null {
  const lines = text.split('\n'), i = headLine(lines);
  return i < 0 ? (HEADER.test(text) ? 'sequence' : null) : KINDS.find((k) => k.word.test(lines[i]!.trim()))!.id;
}
export const withHead = (text: string, id: KindId): string => (kindOf(text) ? text : `${kind(id).head}\n${text}`);
/** 첫 줄을 뺀 글. 이미 쓰던 글에 예문을 넣을 때 쓴다. */
export function withoutHead(text: string): string { const lines = text.split('\n'), i = headLine(lines); if (i >= 0) lines.splice(i, 1); return lines.join('\n'); }

const W = '\\w\\u0080-\\uffff', Q = '"[^"]*"', CSS = '(?::::[\\w-]+)?', re = (s: string, f = ''): RegExp => new RegExp(`^(?:${s})$`, f);
const STYLE = `(?:classDef|class|style)\\s+\\S.*\\s\\S+`;
// 상자 모양: 괄호마다 닫는 짝이 있어야 하고, 따옴표 안에는 괄호를 써도 된다.
const wrap = (a: string, b: string, not: string): string => `${a}(?:\\s*${Q}\\s*|[^"${not}]*)${b}`;
const SHAPES = [wrap('\\[\\[', '\\]\\]', '\\]'), wrap('\\[\\(', '\\)\\]', '\\]'), wrap('\\[[/\\\\]', '[/\\\\]\\]', '\\]'), wrap('\\[', '\\]', '\\]'), wrap('\\(\\(\\(', '\\)\\)\\)', ')'), wrap('\\(\\(', '\\)\\)', ')'), wrap('\\(\\[', '\\]\\)', '\\]'), wrap('\\(', '\\)', ')'), wrap('\\{\\{', '\\}\\}', '}'), wrap('\\{', '\\}', '}'), wrap('>', '\\]', '\\]')].join('|');

const flowId = `(?:${Q}|(?:[${W}]|-(?![->.]))+)`, flowNode = `${flowId}\\s*(?:${SHAPES}|@\\{[^}]*\\})?(?:@\\{[^}]*\\})?${CSS}`, flowNodes = `${flowNode}(?:\\s*&\\s*${flowNode})*`;
const flowLink = `(?:[\\w-]+@)?[<ox]?(?:--+[->ox]|==+[=>ox]|-\\.+-[>ox]?|~~~+|(?:--(?![->ox])|==(?![=>ox])|-\\.(?![-.]))(?:${Q}|(?!--|==|\\.-)[^"|])+(?:--+[->ox]|==+[=>ox]|\\.+-[>ox]?))(?:\\s*\\|[^|]*\\|)?`;
const flowLine = `${flowNodes}(?:\\s*${flowLink}\\s*${flowNodes})*`;
const FLOW = [re(`${flowLine}(?:\\s*;\\s*${flowLine})*\\s*;?`), re('subgraph(?:\\s.*)?|end\\s*;?|(?:click|linkStyle)\\s+\\S.*|direction\\s+(?:TB|TD|BT|RL|LR)\\s*;?|' + STYLE), re('[\\w-]+@\\{[^}]*\\}')];

const clsId = `(?:${Q}|\`[^\`]*\`|[${W}]+(?:[-./][${W}]+)*)(?:~[^~]*~{1,2})?`;
const CLASS = [
  re(`class\\s+${clsId}\\s*(?:\\[[^\\]]*\\])?\\s*${CSS}\\s*(?:<<.*>>)?\\s*(?:\\{[^}]*\\}?)?`), re(`namespace\\s+${clsId}\\s*(?:\\[[^\\]]*\\])?\\s*\\{`),
  re(`${clsId}${CSS}\\s*(?:${Q}\\s*)?(?:<\\||\\*|o|<|\\(\\))?(?:--|\\.\\.)(?:\\|>|\\*|o|>|\\(\\))?\\s*(?:${Q}\\s*)?${clsId}${CSS}\\s*(?::.*)?`), re(`${clsId}\\s*:(?!:).*\\S`),
  re(`<<.+>>\\s*${clsId}|note\\s+(?:for\\s+${clsId}\\s*)?${Q}|direction\\s+(?:TB|TD|BT|RL|LR)|(?:click|link|callback|cssClass)\\s+\\S.*|\\}|${STYLE}`),
];

const stId = `(?:\\[\\*\\]|(?:[${W}./]|-(?!-))+)${CSS}`;
const STATE = [re(`${stId}(?:\\s*-->\\s*${stId})?\\s*(?::(?!:).*)?`), re(`state\\s+(?:${Q}\\s+as\\s+${stId}|${stId})\\s*(?:<<(?:fork|join|choice)>>)?\\s*\\{?`), re(`note\\s+(?:left|right)\\s+of\\s+${stId}\\s*(?::.*)?|direction\\s+(?:TB|TD|BT|RL|LR)|\\}|--|click\\s+\\S.*|${STYLE}`, 'i')];

const arId = '\\w(?:[-\\w]*\\w)?', arIn = `(?:\\s+in\\s+(${arId}))?`, arName = `\\[(?:${Q}|'[^']*'|[^\\[\\]]+)\\]`;
const AR_NODE = re(`(?:group|service)\\s+(${arId})\\s*(?:\\([^)]*\\))?\\s*(?:${arName})?${arIn}`, 'i'), AR_JUNCTION = re(`junction\\s+(${arId})${arIn}`, 'i');
const AR_EDGE = re(`(${arId})(?:\\{group\\})?\\s*:\\s*[TBLR]\\s*<?\\s*(?:--|-\\s*${arName}\\s*-)\\s*>?\\s*[TBLR]\\s*:\\s*(${arId})(?:\\{group\\})?`, 'i');

const rqId = `(?:${Q}|[${W}\\-./]+)`, RQ_REL = '(?:traces|derives|satisfies|verifies|refines|contains|copies)';
const RQ_BOX = re(`(?:(?:functional|performance|interface|physical)?requirement|designConstraint|element)\\s+(${rqId})\\s*(?::::[\\w-]+(?:,[\\w-]+)*)?\\s*(\\{)?`, 'i');
const RQ_LINK = [re(`(${rqId})\\s+-\\s*${RQ_REL}\\s*->\\s*(${rqId})`, 'i'), re(`(${rqId})\\s+<-\\s*${RQ_REL}\\s*-\\s*(${rqId})`, 'i')];
const RQ_FIELD = /^((id|text|risk|verifymethod|type|docref)\s*:.*|\})$/i;

const blShape = `${SHAPES}|<\\[[^\\]]*\\]>(?:\\([^)]*\\))?`, blNode = `([\\w-]+)(?:${blShape})?(?::\\d+)?`, blEnd = `([\\w-]+?)(${blShape})?`;
const BL_NODES = re(`(?:${blNode.replace('(', '(?:')})(?:\\s+${blNode.replace('(', '(?:')})*`), BL_ARROW = '<?(?:--+[-xo>]|==+[=xo>]|-?\\.+-[xo>]?)';
const BL_EDGE = re(`${blEnd}\\s*(?:${BL_ARROW}\\s*(?:\\|[^|]*\\|\\s*)?|<?(?:--|==|-\\.)\\s*${Q}\\s*${BL_ARROW}\\s*)${blEnd}`);
const BL_OTHER = re(`columns\\s+(?:\\d+|auto)|block(?::[\\w-]+(?::\\d+)?)?(?:\\s+columns\\s+\\S+)?|end|${STYLE}`, 'i');

const C4_BOX = /^(?:(?:Person|(?:System|Container|Component)(?:Db|Queue)?)(?:_Ext)?|Node(?:_[LR])?|Deployment_Node|(?:(?:System|Enterprise|Container)_)?Boundary)\s*\(\s*([^,)]+).*\)\s*(\{?)$/i;
const C4_REL = /^(?:BiRel|Rel(?:_(?:U|Up|D|Down|L|Left|R|Right|Back))?|RelIndex\s*\(\s*[^,]+,(?=.*\)$))\s*\(?\s*([^,()]+),\s*([^,()]+?)\s*(?:,.*)?\)$/i;
const C4_OTHER = /^(?:Update(?:ElementStyle|RelStyle|LayoutConfig)\s*\(.*\)|SHOW_LEGEND\s*\(.*\)|LAYOUT\w*\s*\(.*\)|title\s+.+|\})$/i;

const bare = (s: string): string => s.trim().replace(/^"(.*)"$/, '$1').trim();
/** 한 줄이 만드는 이름과 가리키는 이름. 모르는 줄이면 null */
function names(id: KindId, t: string): { make?: string[]; use?: string[] } | null {
  let m: RegExpExecArray | null;
  if (id === 'arch') {
    if ((m = AR_NODE.exec(t)) || (m = AR_JUNCTION.exec(t))) return { make: [m[1]!], use: m[2] ? [m[2]] : [] };
    if ((m = AR_EDGE.exec(t))) return { use: [m[1]!, m[2]!] };
    return /^align\s+(row|column)(\s+\S+){2,}$/i.test(t) ? {} : null;
  }
  if (id === 'packet') { m = /^(?:\+([1-9]\d*)|(\d+)(?:-(\d+))?)\s*:\s*\S.*$/.exec(t); return /^title\s+\S/i.test(t) || (m && !(m[3] && Number(m[3]) < Number(m[2]))) ? {} : null; }
  if (id === 'req') {
    if ((m = RQ_BOX.exec(t))) return { make: [bare(m[1]!)] };
    for (const r of RQ_LINK) if ((m = r.exec(t))) return { use: [bare(m[1]!), bare(m[2]!)] };
    return re(`direction\\s+(?:TB|TD|BT|RL|LR)|${STYLE}`, 'i').test(t) ? {} : null;
  }
  if (id === 'block') {
    if ((m = /^block:([\w-]+)/.exec(t)) && BL_OTHER.test(t)) return { make: [m[1]!] };
    if (BL_OTHER.test(t)) return {};
    if ((m = BL_EDGE.exec(t))) return m[2] || m[4] ? { make: [m[1]!, m[3]!] } : { use: [m[1]!, m[3]!] };
    return BL_NODES.test(t) ? { make: [...t.matchAll(new RegExp(blNode, 'g'))].map((x) => x[1]!) } : null;
  }
  if (id === 'c4') { if ((m = C4_BOX.exec(t))) return { make: [bare(m[1]!)] }; if ((m = C4_REL.exec(t))) return { use: [bare(m[1]!), bare(m[2]!)] }; return C4_OTHER.test(t) ? {} : null; }
  return (id === 'flow' ? FLOW : id === 'class' ? CLASS : STATE).some((r) => r.test(t)) ? {} : null;
}
const OPEN: Partial<Record<KindId, RegExp>> = { flow: /^subgraph\b/, class: /^namespace\b/, state: /^state\b.*\{$/, block: /^block\b/i, c4: /\)\s*\{$/ };

/** 변환기는 모르는 줄이나 없는 이름을 말없이 건너뛰므로 따로 찾아 줄 번호를 알려 준다. */
// shortcut: 따옴표 안에서 줄을 바꾼 글은 한 줄씩 보므로 모르는 줄로 알린다. 많이 쓰게 되면 줄을 이어서 봐야 한다.
export function badLines(text: string, id: KindId): number[] {
  if (id === 'sequence') return badSequence(text);
  const lines = text.split('\n'), head = headLine(lines), bad: number[] = [], made = new Set<string>(), used: [number, string[]][] = [];
  let depth = 0, inside: RegExp | null = null; // inside: 내용을 그대로 적는 묶음(클래스 칸, 메모)이 끝나는 줄
  for (let i = bodyStart(lines); i < lines.length; i++) {
    const t = lines[i]!.trim(), n = i + 1;
    if (!t || t.startsWith('%%') || i === head) continue;
    if (inside) {
      if (inside.test(t)) inside = null;
      else if (id === 'req' ? !RQ_FIELD.test(t) : id === 'class' && /\{$/.test(t)) bad.push(n);
      continue;
    }
    if (/^acc(Title|Descr)\s*[:{]/.test(t)) { if (/\{[^}]*$/.test(t)) inside = /\}/; continue; }
    if (t === '}' || (/^end\s*;?$/i.test(t) && (id === 'flow' || id === 'block'))) { if (depth > 0) depth--; else bad.push(n); continue; }
    const found = names(id, t);
    if (!found) { bad.push(n); continue; }
    for (const x of found.make ?? []) made.add(x);
    if (found.use) used.push([n, found.use]);
    if (OPEN[id]?.test(t)) depth++;
    else if ((id === 'class' && /\{[^}]*$/.test(t)) || (id === 'req' && t.endsWith('{'))) inside = /^\}/;
    else if (id === 'state' && /^note\b[^:]*$/i.test(t)) inside = /^end\s+note$/i;
  }
  for (const [n, use] of used) if (use.some((x) => !made.has(x))) bad.push(n);
  return bad.sort((a, b) => a - b);
}

/** 도형 하나에 여러 줄이 들어 있으면 고친 줄만 고르고, 변환기가 붙인 "ID: "나 [ ]는 뗀 것도 함께 준다. */
function pieces(before: string, after: string): [string, string][] {
  const a = plain(before).split('\n'), b = plain(breaks(after)).split('\n'), out: [string, string][] = [];
  const at = a.length === b.length ? a.flatMap((l, i) => (l === b[i] ? [] : [i])) : [];
  if (at.length !== 1) return [[a.join('\n'), b.join('\n')]];
  const x = a[at[0]!]!, y = b[at[0]!]!; out.push([x, y]);
  const lead = /^[^:]*:\s+/.exec(x)?.[0];
  if (lead && y.startsWith(lead)) out.push([x.slice(lead.length), y.slice(lead.length)]);
  const box = /^\[(.*)\]$/, bx = box.exec(x), by = box.exec(y);
  if (bx && by) out.push([bx[1]!, by[1]!]);
  return out;
}
const BR = '\\s*(?:<br\\s*/?>|\\\\n)\\s*'; // 글에서 줄을 바꾸는 두 가지 표시
/** 글에서 고친 글자가 들어갈 만한 자리마다 바꾼 글. 어느 것이 맞는지는 다시 그려 보고 정한다. */
export function* rewrites(text: string, before: string, after: string): Generator<string> {
  for (const [from, to] of pieces(before, after)) {
    if (!from || !to || to.includes('"')) continue;
    const find = new RegExp(from.split('\n').map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(BR), 'g');
    for (const m of text.matchAll(find)) {
      const head = text.slice(0, m.index), tail = text.slice(m.index + m[0].length), put = to.replace(/\n/g, m[0].includes('\\n') ? '\\n' : '<br/>');
      if (/(?<!\\n)(?<=[\w\u0080-\uffff])$/.test(head) || /^[\w\u0080-\uffff]/.test(tail)) continue;
      const quoted = /"\s*$/.test(head) ? [] : [`${head}"${put}"${tail}`];
      yield* /[()[\]{}<>|;]/.test(to) ? [...quoted, head + put + tail] : [head + put + tail, ...quoted]; // 괄호 같은 기호는 따옴표로 감싸야 읽힌다.
    }
  }
}
type Rewrite = { text: string; key: (k: string) => string };
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LINK = '--+[->ox]|==+[=>ox]|-\\.+-[>ox]?';

/** 이름이 그대로 보이는 도형의 글자를 고친 글. 이름을 가리키는 자리만 모두 바꾸고, 이름으로 쓸 수 없으면 보일 이름을 붙인다. key는 옛 이름표를 새 이름표로 옮긴다. */
export function* renames(text: string, id: KindId, before: string, after: string): Generator<Rewrite> {
  const kindless = (s: string): string => s.replace(/<.*>$/, ''), asIs = (k: string): string => k;
  for (const [x, y] of pieces(before, after)) {
    const from = kindless(x), to = kindless(y);
    if (!from || !to || from === to || x.slice(from.length) !== y.slice(to.length) || to.includes('"')) continue;
    const lines = text.split('\n'), put = to.replace(/\n/g, '<br/>'), name = `(?<![${W}]|[${W}][./-])${esc(from)}(?![${W}]|[./-][${W}])`;
    // 이름을 가리키는 자리. 내용, 설명, 따옴표 안의 같은 글자는 뺀다.
    let inside: RegExp | null = null;
    const spots = lines.map((l): number[] => {
      const t = l.trim();
      if (inside) { if (inside.test(t)) inside = null; return []; }
      if ((id === 'class' && /^class\s.*\{[^}]*$/.test(t)) || (id === 'req' && t.endsWith('{'))) inside = /^\}/;
      else if (id === 'state' && /^note\b[^:]*$/i.test(t)) inside = /^end\s+note$/i;
      if (t.startsWith('%%')) return [];
      const hide = (m: string): string => '\0'.repeat(m.length);
      let shown = /^cssClass\b/.test(t) ? l : l.replace(/"([^"]*)"/g, (m, q) => (id === 'req' && q === from ? m : hide(m)));
      shown = shown.replace(/\[[^\]]*\]|~[^~]*~|<<.*?>>|\{.*|\|[^|]*\||(?<!:):(?!:).*/g, hide);
      if (id === 'flow') shown = shown.replace(/(?<![-=])(?:--|==|-\.)(?![-=.>ox]).*?(?=--|==|\.-)/g, hide); // 선 가운데에 쓴 글
      return [...shown.matchAll(new RegExp(name, 'g'))].map((m) => m.index);
    });
    /** 고른 자리마다 이름을 바꾼 글 */
    const swap = (pick: (i: number, n: number) => boolean, word: string): string => lines.map((l, i) => {
      let out = '', at = 0;
      for (const [n, k] of spots[i]!.entries()) if (pick(i, n)) { const q = id === 'req' && l[k - 1] === '"' ? 1 : 0; out += l.slice(at, k - q) + word; at = k + from.length + q; }
      return out + l.slice(at);
    }).join('\n');
    const valid = re({ class: clsId, state: stId, flow: flowId, req: rqId }[id as string] ?? '(?!)'), word = id === 'req' && !valid.test(to) ? `"${to}"` : to;
    if (valid.test(word) && !word.includes('\n')) {
      // 상태 묶음은 이름 뒤에 말을 붙여 시작 점, 나눈 칸, 메모와 묶은 틀의 번호로 쓴다.
      const own = (n: string): string => (n === from || (id === 'state' && n.startsWith(from) && /^((_r\d+)?_(start|end)|__region_\d+|-group)$/.test(n.slice(from.length))) ? to + n.slice(from.length) : n);
      yield { text: swap(() => true, word), key: (k) => k.replace(/^n:(.*?)((?:\/\d+)*)$/, (_m, n, rest) => `n:${own(n)}${rest}`).replace(/^e:(.*)->(.*)#/, (_m, a, b) => `e:${own(a)}->${own(b)}#`) };
    }
    // 띄어 쓴 이름이나 이미 있는 이름은 이름으로 쓸 수 없어, 화면에 보일 이름만 붙인다.
    const at = (head: string, change: (l: string, r: RegExp) => string, last: string | null): Rewrite[] => {
      const r = new RegExp(`^(\\s*${head})`, 'i'), i = lines.findIndex((l) => r.test(l));
      return i >= 0 ? [{ text: lines.map((l, n) => (n === i ? change(l, r) : l)).join('\n'), key: asIs }] : last === null ? [] : [{ text: `${text}\n${last}`, key: asIs }];
    };
    if (id === 'class') yield* at(`class\\s+${name}(?:~[^~]*~)?(?!\\s*\\[|~)`, (l, r) => l.replace(r, (m) => `${m}["${put}"]`), `class ${from}["${put}"]`);
    if (id === 'state') yield* at(`state\\s+(?=${name})`, (l, r) => l.replace(r, (m) => `${m}"${put}" as `), `state "${put}" as ${from}`);
    if (id === 'arch') yield* at(`(?:group|service)\\s+${name}\\s*(?:\\([^)]*\\))?(?!\\s*\\[)`, (l, r) => l.replace(r, (m) => `${m.trimEnd()}["${put}"]`), null);
    if (id === 'c4') yield* at(`\\w+\\s*\\(\\s*${name}(?=\\s*\\))`, (l, r) => l.replace(r, (m) => `${m}, "${put}"`), null);
    if (id === 'flow' || id === 'block') for (const [i, l] of spots.entries()) for (const n of l.keys()) yield { text: swap((a, b) => a === i && b === n, `${from}["${put}"]`), key: asIs };
  }
}

/** 글자가 없던 선에 쓰거나 있던 글자를 모두 지운 글 */
export function* edgeTexts(text: string, id: KindId, before: string, after: string): Generator<string> {
  const from = plain(before), to = plain(breaks(after)).replace(/\n/g, '<br/>');
  if (!from === !to || to.includes('"')) return;
  const old = `"?${from.split('\n').map(esc).join(BR)}"?`, line = id === 'class' || id === 'state';
  const find = to ? { flow: `(?:${LINK})(?!\\s*\\|)`, block: `(?:${LINK})(?!\\s*\\|)`, arch: '--', c4: '(?<=^\\s*(?:Bi)?Rel\\w*\\([^,()]+,[^,()]+)(?=\\))' }[id as string] ?? '(?<=\\S)[ \\t]*$'
    : line ? `\\s*:\\s*${old}\\s*$` : id === 'arch' ? `-\\s*\\[\\s*${old}\\s*\\]\\s*-` : id === 'c4' ? `"${esc(from.replace(/^\d+:\s*/, ''))}"` : `\\|\\s*${old}\\s*\\||(?:--|==|-\\.)\\s*${old}\\s*(?=[-=.])`;
  for (const m of text.matchAll(new RegExp(find, 'gm'))) {
    const w = m[0], head = text.slice(0, m.index), tail = text.slice(m.index + w.length);
    const news = to ? (id === 'arch' ? [`-[${to}]-`, `-["${to}"]-`] : id === 'c4' ? [`, "${to}"`] : line ? [` : ${to}`] : [`${w}|${to}|`, `${w}|"${to}"|`]) : [id === 'arch' ? '--' : id === 'c4' ? '""' : w.startsWith('-.') ? '-' : ''];
    for (const n of news) yield head + n + tail;
  }
}
