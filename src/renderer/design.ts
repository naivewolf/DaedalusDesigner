// 도면을 Claude Code 같은 코딩 도구가 읽을 설계 문서(.md)로 바꾼다. 색과 위치는 버리고 구성 요소, 포함 관계, 연결, 속성, Mermaid 글을 남긴다.
import { LIBRARY } from '../it/library.ts';
import { popupText } from './effects.ts';
import { mxfileOf, withPage } from './pages.ts';
import { plain } from './sequenceText.ts';

const INTRO = `이 문서는 다이달로스 도면에서 뽑은 설계입니다. 코드를 만들 때 이렇게 읽어 주세요.

- 구성 요소의 들여쓰기는 포함 관계입니다(망 > 서버 > 서비스). \`[1-2]\`는 1쪽의 2번 요소이고, 연결에서 같은 번호로 가리킵니다.
- 연결의 화살표는 도면에 그린 방향입니다. \`→\` 한쪽, \`↔\` 양쪽, \`—\` 방향 없음.
- 시퀀스 다이어그램의 참여자나 메시지 줄에서 \`|\` 뒤는 그 참여자나 메시지의 설명입니다.
- 언어, 프레임워크, API 형식, 테이블 구조처럼 여기에 없는 것은 짐작해서 정하지 말고 먼저 물어보세요.
- 구현하기 전에 이해한 구조와 작업 순서를 짧게 정리해 확인을 받으세요.`;

const HIDDEN = /^(label|link|linkTarget|tags|placeholders?|tooltip|mermaid.*)$/;
const PLAIN_SHAPES = ['label', 'rectangle', 'text', 'image', 'group'];
const PLAIN_EDGES = ['edge-basic', 'edge-both', 'edge-line']; // 화살표만으로 뜻이 드러난다.
const PLAIN_ENDS = ['none', 'classic', 'block', 'open', 'oval'];

const tokens = (style: string): string[] => style.split(';').filter((t) => t && !/^(fontFamily|fontSize|strokeWidth)=/.test(t)); // 글꼴과 선 굵기는 설정에 따라 바뀐다.
const ITEMS = LIBRARY.flatMap((g) => g.items).map((i) => ({ ...i, tokens: tokens(i.style) })).sort((a, b) => b.tokens.length - a.tokens.length);
/** 우리 도형 목록에서 온 것이면 그 항목. 아이콘은 모양 이름으로, 나머지는 스타일로 알아본다. */
function known(style: string, edge: boolean): (typeof ITEMS)[number] | undefined {
  const key = /(?:^|;)shape=daedalus\.([^;]+)/.exec(style)?.[1];
  if (key) return ITEMS.find((i) => i.key === key);
  const own = new Set(tokens(style));
  return ITEMS.find((i) => !!i.edge === edge && i.tokens.every((t) => own.has(t)));
}

const line = (s: string): string => s.trim().replace(/\s*\n\s*/g, ' / ');

function pageText(g: any, page: number, pageNames: Map<string, string>): string {
  const model = g.model, ids = new Map<any, string>(), parts: string[] = [], edges: any[] = [], drawings: string[] = [];
  const label = (c: any): string => { const s = String(g.getLabel(c) ?? ''); return line(g.isHtmlLabel(c) ? plain(s) : s); };
  // AI 답에서 함께 복사된 ``` 줄은 문서의 코드 블록을 끊으므로 뺀다.
  const mermaid = (c: any): string | null => {
    try { return String(JSON.parse(g.getAttributeForCell(c, 'mermaidData')).data ?? '').replace(/^\s*```.*$/gm, '').trim() || null; } catch { return null; }
  };
  const facts = (c: any): string[] => {
    const out = c.value?.attributes ? ([...c.value.attributes] as Attr[]).filter((a) => !HIDDEN.test(a.name) && a.value.trim()).map((a) => `${a.name}: ${line(a.value)}`) : [];
    const tip = g.getAttributeForCell(c, 'tooltip'), link = g.getAttributeForCell(c, 'link') as string | null;
    if (tip) out.push('설명: ' + line(plain(tip)));
    const to = popupText(link) ?? (link?.startsWith('data:page/id,') ? pageNames.get(link.slice(13)) : link?.startsWith('data:') ? null : link);
    if (to) out.push('링크: ' + line(to));
    return out;
  };
  const visit = (c: any, depth: number): void => {
    if (!model.isVisible(c)) return;
    const src = mermaid(c);
    if (src) { drawings.push(src); return; }
    if (model.isEdge(c)) { edges.push(c); return; }
    let next = depth;
    if (model.isVertex(c)) {
      const shape = String(g.getCellStyle(c).shape ?? ''), kind = known(String(c.style ?? ''), false)?.name ?? (PLAIN_SHAPES.includes(shape) ? '' : shape);
      const name = label(c), info = facts(c);
      // 이름도 뜻도 없는 장식은 뺀다.
      if (name || kind || info.length || c.children?.length || c.edges?.length) {
        const id = `[${page}-${ids.size + 1}]`;
        ids.set(c, `${id} ${name || kind || '(이름 없음)'}`);
        parts.push(`${'  '.repeat(depth)}- ${id} ${name || '(이름 없음)'}${kind && kind !== name ? ` (${kind})` : ''}${info.length ? ' — ' + info.join('; ') : ''}`);
        next++;
      }
    }
    for (const x of c.children ?? []) visit(x, next);
  };
  visit(model.getRoot(), 0);

  const end = (c: any): string => (!c ? '(도형에 붙지 않음)' : ids.get(c) ?? (model.isEdge(c) ? '(다른 연결선)' : label(c) || '(이름 없음)'));
  const links = edges.flatMap((e) => {
    // 선 위에 따로 얹은 글자는 선의 자식 도형으로 들어 있다.
    const name = [label(e), ...(e.children ?? []).map(label)].filter(Boolean).join(' / ');
    if (!e.source && !e.target && !name) return [];
    const st = g.getCellStyle(e), a = String(st.startArrow ?? 'none'), b = String(st.endArrow ?? 'none'), item = known(String(e.style ?? ''), true);
    const kind = item ? (PLAIN_EDGES.includes(item.key) ? '' : item.name) : String(st.dashed) === '1' ? '점선' : '';
    // UML과 ER의 선 끝은 상속이나 개수를 뜻하므로 그대로 적는다.
    const odd = (n: string, fill: unknown): boolean => !PLAIN_ENDS.includes(n) || (n === 'block' && String(fill) === '0');
    const tip = (n: string, fill: unknown): string => n + (String(fill) === '0' ? '(빈 모양)' : '');
    const ends = odd(a, st.startFill) || odd(b, st.endFill) ? `선 끝 ${tip(a, st.startFill)} / ${tip(b, st.endFill)}` : '';
    const arrow = a !== 'none' ? (b !== 'none' ? '↔' : '←') : b !== 'none' ? '→' : '—';
    const info = [kind === name ? '' : kind, ends, ...facts(e)].filter(Boolean).join('; ');
    return [`- ${end(e.source)} ${arrow} ${end(e.target)}${name ? `: ${name}` : ''}${info ? ` (${info})` : ''}`];
  });
  return [
    parts.length ? '### 구성 요소\n\n' + parts.join('\n') : '',
    links.length ? '### 연결\n\n' + links.join('\n') : '',
    ...drawings.map((d) => '### 글로 그린 그림\n\n```mermaid\n' + d + '\n```'),
  ].filter(Boolean).join('\n\n') || '(빈 페이지)';
}

/** keep(0부터 세는 쪽 번호)을 주면 그 쪽만 넣는다. */
export function designFile(ui: any, title: string, keep?: number[]): string {
  const names = new Map<string, string>(ui.pages.map((p: any) => [String(p.getId()), String(p.getName())]));
  const pages = mxfileOf(ui, keep).map((d, i) => {
    const n = (keep?.[i] ?? i) + 1;
    return `## ${n}. ${line(d.getAttribute('name') ?? '')}\n\n${withPage(ui, d, (g) => pageText(g, n, names))}`;
  });
  return `# ${title} 설계\n\n${INTRO}\n\n${pages.join('\n\n')}\n`;
}
