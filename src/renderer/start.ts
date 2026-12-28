// 화면 쪽 시작점: draw.io 편집기를 띄우고 Visio 저장·열기와 IT 도형을 붙인다.
import { OLD_SET, stencilXml } from '../it/stencils.ts';
import { TEMPLATES, catalogXml } from '../it/templates.ts';
import { HUES, LIBRARY } from '../it/library.ts';
import { Documents, toPptx, toVsdx } from './document.ts';
import { importVisio } from './importer.ts';
import { installMenus, installPalettes, installToolbar, patchPrototypes } from './menus.ts';
import { installEffects, patchDrawing, patchSnap } from './effects.ts';
import { installFind } from './find.ts';
import { applyFont, installLine } from './font.ts';
import { installGuides } from './guides.ts';
import { installSequence } from './sequence.ts';
import { installShare } from './share.ts';
import { installStatus } from './status.ts';
import { installPanel, installQuickSize } from './panel.ts';
import { pngFile, svgFile, printPages } from './pages.ts';

const w = window as any;
const load = (src: string): Promise<void> => new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src; s.onload = () => ok(); s.onerror = () => no(new Error(src + ' 파일을 읽지 못했습니다.')); document.head.appendChild(s);
});

// [이름, 채우기, 선, 글자, 그라데이션 끝 색]. 선 색을 none으로 두면 연결선에 썼을 때 선이 사라지므로 채우기와 같은 색을 쓴다.
const PALETTES = [
  [['파스텔 하늘', '#bae6fd', '#bae6fd', '#0c4a6e'], ['파스텔 민트', '#a7f3d0', '#a7f3d0', '#064e3b'], ['파스텔 라임', '#d9f99d', '#d9f99d', '#365314'], ['파스텔 레몬', '#fde68a', '#fde68a', '#78350f'], ['파스텔 살구', '#fed7aa', '#fed7aa', '#7c2d12'], ['파스텔 분홍', '#fbcfe8', '#fbcfe8', '#831843'], ['파스텔 라벤더', '#ddd6fe', '#ddd6fe', '#4c1d95']],
  [['선명한 남색', '#4338ca', '#4338ca', '#ffffff'], ['선명한 파랑', '#2563eb', '#2563eb', '#ffffff'], ['선명한 청록', '#0e7490', '#0e7490', '#ffffff'], ['선명한 초록', '#047857', '#047857', '#ffffff'], ['선명한 주황', '#c2410c', '#c2410c', '#ffffff'], ['선명한 장미', '#e11d48', '#e11d48', '#ffffff'], ['선명한 자주', '#a21caf', '#a21caf', '#ffffff']],
  [['차분한 돌', '#e7e5e4', '#a8a29e', '#44403c'], ['차분한 안개', '#dbe4ea', '#8fa5b3', '#334a58'], ['차분한 세이지', '#dde5d8', '#94a888', '#3f5136'], ['차분한 모래', '#efe6d5', '#c2ab80', '#5f4b25'], ['차분한 테라코타', '#f0dcd2', '#c98f76', '#74402a'], ['차분한 장미', '#eedadd', '#bd8a93', '#6d3a44'], ['차분한 자두', '#e4dbe8', '#a48bb0', '#523c5e']],
  [['어두운 흰색', '#1e293b', '#cbd5e1', '#f1f5f9'], ['어두운 하늘', '#1e293b', '#38bdf8', '#bae6fd'], ['어두운 민트', '#1e293b', '#34d399', '#a7f3d0'], ['어두운 노랑', '#1e293b', '#fbbf24', '#fde68a'], ['어두운 주황', '#1e293b', '#fb923c', '#fed7aa'], ['어두운 분홍', '#1e293b', '#f472b6', '#fbcfe8'], ['어두운 보라', '#1e293b', '#a78bfa', '#ddd6fe']],
  [['그라데이션 새벽', '#4338ca', '#4338ca', '#ffffff', '#7e22ce'], ['그라데이션 바다', '#1d4ed8', '#1d4ed8', '#ffffff', '#0e7490'], ['그라데이션 숲', '#0f766e', '#0f766e', '#ffffff', '#166534'], ['그라데이션 노을', '#be123c', '#be123c', '#ffffff', '#c2410c'], ['그라데이션 베리', '#7e22ce', '#7e22ce', '#ffffff', '#be185d'], ['그라데이션 흙', '#b45309', '#b45309', '#ffffff', '#92400e'], ['그라데이션 밤', '#475569', '#475569', '#ffffff', '#0f172a']],
];
// 아무것도 고르지 않았을 때 나오는 도면 전체 스타일. 연결선은 흰 바탕에서 보이도록 글자색과 채우기 가운데 어두운 쪽을 쓴다.
const THEMES = PALETTES.flat().map(([, fillColor, strokeColor, fontColor, gradientColor]) => ({
  vertexStyle: { fillColor, strokeColor, fontColor, ...(gradientColor && { gradientColor }) },
  edgeStyle: { strokeColor: parseInt(fontColor.slice(1, 3), 16) < 0x90 ? fontColor : fillColor },
}));
// 스타일 탭의 색 견본. 앞의 세 쪽은 같은 색 차례를 쓴다. 10쪽을 넘기면 draw.io가 아래 쪽 표시 점을 없앤다.
const COLORS = Object.values(HUES);
const PLAIN = { title: '기본', fill: '', stroke: '' };
const SCHEMES = [
  [PLAIN, ...COLORS.map((c) => ({ title: '연한 ' + c.name, fill: c.fill, stroke: c.line, font: c.font }))],
  [PLAIN, ...COLORS.map((c) => ({ title: '진한 ' + c.name, fill: c.deep, stroke: c.deep, font: '#ffffff' }))],
  [{ title: '채우기 없음', fill: 'none', stroke: '' }, ...COLORS.map((c) => ({ title: c.name + ' 테두리', fill: '#ffffff', stroke: c.deep, font: c.font }))],
  ...PALETTES.map((page) => [PLAIN, ...page.map(([title, fill, stroke, font, gradient]) => ({ title, fill, stroke, font, gradient }))]),
];
const LIBS = 'general;basic;arrows2;flowchart;uml;er;network;rack';
function configure(): void {
  mxStencilRegistry.allowEval = false;
  EditorUi.enableDrafts = false; // 복구용 사본은 main.ts가 따로 저장한다.
  Editor.defaultCompressed = false;
  Graph.zoomWheel = false; // 휠은 스크롤. 확대·축소는 Ctrl과 함께 쓴다.
  Editor.configure({
    enableShapeInlineToolbar: true,
    defaultFonts: ['Malgun Gothic', 'Gulim', 'Dotum', 'Batang', 'Arial', 'Calibri', 'Times New Roman', 'Verdana', 'Consolas', 'Courier New'],
    defaultVertexStyle: { fontFamily: 'Malgun Gothic', fontSize: '14' },
    defaultEdgeStyle: { edgeStyle: 'orthogonalEdgeStyle', rounded: '0', jettySize: 'auto', orthogonalLoop: '1', libavoidRouting: '1', libavoidLanes: '1', jumpStyle: 'arc', fontFamily: 'Malgun Gothic', fontSize: '12' },
    defaultColorSchemes: SCHEMES,
    defaultLibraries: LIBS,
  });
  // 한 쪽에 10개씩 나온다. draw.io처럼 쪽마다 첫 칸은 기본 모양({})이다.
  for (let i = 0; i < THEMES.length; i += 9) Editor.styles.push({}, ...THEMES.slice(i, i + 9));
  if (mxSettings.settings?.isNew) mxSettings.settings.libraries = LIBS; // 처음 켰을 때만

}

async function ready(ui: any): Promise<void> {
  if (!ui.doImportVisio) for (const f of ['extensions.min.js', 'stencils.min.js', 'shapes-14-6-5.min.js']) await load('js/' + f);
  for (const set of ['daedalus', OLD_SET]) mxStencilRegistry.parseStencilSet(mxUtils.parseXml(stencilXml(set)).documentElement);
  const doc = new Documents(ui);
  applyFont(ui); installLine(ui);
  installSequence(ui);
  const sharing = installShare(ui);
  installMenus(ui, doc);
  installFind(ui);
  installPalettes(ui);
  installToolbar(ui);
  installEffects(ui);
  installGuides(ui);
  installStatus(ui, sharing);
  installPanel(ui);
  installQuickSize(ui);
  if (ui.appIcon) { ui.appIcon.style.backgroundImage = 'url(icon.png)'; ui.appIcon.style.backgroundColor = 'transparent'; ui.appIcon.style.cursor = 'default'; ui.appIcon.style.pointerEvents = 'none'; }
  daedalusHost.onCloseRequest(() => { void doc.close(); });
  w.Daedalus = {
    ui, doc, TEMPLATES, catalog: () => catalogXml(LIBRARY), printPages: () => printPages(ui), svg: (i?: number) => svgFile(ui, i), png: (s: number, i?: number) => pngFile(ui, s, i),
    fromVsdx: (b: Uint8Array, n: string) => importVisio(ui, b, n), toVsdx: async (xml: string) => { const r = await toVsdx(ui, xml, 't'); return { b: r.data, w: r.warnings }; }, toPptx: async (xml: string) => (await toPptx(ui, xml, 't')).data,
  };
  w.ui = ui;
  console.log('READY');
  doc.blank();
  const first = await daedalusHost.initialFile().catch((e) => { ui.alert('파일을 열지 못했습니다. ' + String(e?.message ?? e)); return null; });
  if (first) { await doc.load(first).catch((e) => ui.alert('파일을 열지 못했습니다. ' + String(e?.message ?? e))); return; }
  if (await doc.recover()) return;
  if (!new URLSearchParams(location.search).has('nostart')) await doc.start(true);
}

w.checkAllLoaded = (): void => {
  if (!w.mxScriptsLoaded || !w.mxWinLoaded) return;
  configure();
  patchPrototypes();
  patchDrawing(); patchSnap();
  App.main((ui: any) => { ready(ui).catch((e) => { console.error(e); document.body.textContent = '프로그램을 시작하지 못했습니다: ' + String(e?.message ?? e); }); });
};
window.addEventListener('load', () => { w.mxWinLoaded = true; w.checkAllLoaded(); });
