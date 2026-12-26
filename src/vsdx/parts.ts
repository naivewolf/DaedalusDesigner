// 문서마다 내용이 거의 같은 부분들: 스타일, 연결선 마스터, 속성, 목록 파일.
import { NO_STYLE } from './nostyle.ts';
import { attr, cell, esc, HEAD, NS } from './xml.ts';

export const DEFAULT_FONT = 'Malgun Gothic';
export const CONNECTOR_MASTER = 2;
const MM = 0.03937007874015748;

export function charCells(font: string, size: number): string {
  return cell('Font', font) + cell('Color', '#000000') + cell('Style', '0') + cell('Case', '0') + cell('Pos', '0') + cell('FontScale', '1') +
    cell('Size', size) + cell('DblUnderline', '0') + cell('Overline', '0') + cell('Strikethru', '0') + cell('DoubleStrikethrough', '0') +
    cell('Letterspace', '0') + cell('ColorTrans', '0') + cell('AsianFont', font) + cell('ComplexScriptFont', font) + cell('ComplexScriptSize', '-1') + cell('LangID', 'ko-KR');
}
const paraCells = (align: string): string =>
  cell('IndFirst', '0') + cell('IndLeft', '0') + cell('IndRight', '0') + cell('SpLine', '-1.2') + cell('SpBefore', '0') + cell('SpAfter', '0') +
  cell('HorzAlign', align) + cell('Bullet', '0') + cell('BulletStr', '') + cell('BulletFont', '0') + cell('BulletFontSize', '-1') +
  cell('TextPosAfterBullet', '0') + cell('Flags', '0');

function styleSheets(): string {
  const base = NO_STYLE.map(([n, v, nf]) => cell(n, v, nf ? 'No Formula' : undefined)).join('');
  const enable = cell('EnableLineProps', '1') + cell('EnableFillProps', '1') + cell('EnableTextProps', '1') + cell('HideForApply', '0');
  const head = (id: number, name: string, parent: number | null): string =>
    `<StyleSheet ID='${id}' NameU='${name}' IsCustomNameU='1' Name='${name}' IsCustomName='1'${parent === null ? '' : ` LineStyle='${parent}' FillStyle='${parent}' TextStyle='${parent}'`}>`;
  const margin = 4 / 72;
  return `<StyleSheets>` +
    head(0, 'No Style', null) + base +
    `<Section N='Character'><Row IX='0'>${charCells(DEFAULT_FONT, 12 / 72)}</Row></Section>` +
    `<Section N='Paragraph'><Row IX='0'>${paraCells('1')}</Row></Section><Section N='Tabs'><Row IX='0'/></Section></StyleSheet>` +
    head(1, 'Text Only', 3) + enable + cell('LinePattern', '0') + cell('FillPattern', '0') + '</StyleSheet>' +
    head(2, 'None', 3) + enable + cell('LinePattern', '0') + cell('FillPattern', '0') + '</StyleSheet>' +
    head(3, 'Normal', 0) + enable + cell('LeftMargin', margin) + cell('RightMargin', margin) + cell('TopMargin', margin) + cell('BottomMargin', margin) + '</StyleSheet>' +
    head(4, 'Guide', 3) + enable + cell('LinePattern', '23') + cell('LineColor', '4') + cell('FillPattern', '0') + cell('NonPrinting', '1') + '</StyleSheet>' +
    head(7, 'Connector', 3) + enable + cell('FillPattern', '0') + '</StyleSheet>' +
    `</StyleSheets>`;
}

export function documentXml(firstPage: number): string {
  return HEAD + `<VisioDocument ${NS}><DocumentSettings TopPage='${firstPage}' DefaultTextStyle='3' DefaultLineStyle='3' DefaultFillStyle='3' DefaultGuideStyle='4'>` +
    `<GlueSettings>9</GlueSettings><SnapSettings>65847</SnapSettings><SnapExtensions>34</SnapExtensions><SnapAngles/><DynamicGridEnabled>1</DynamicGridEnabled>` +
    `<ProtectStyles>0</ProtectStyles><ProtectShapes>0</ProtectShapes><ProtectMasters>0</ProtectMasters><ProtectBkgnds>0</ProtectBkgnds></DocumentSettings>` +
    `<FaceNames><FaceName NameU='${DEFAULT_FONT}'/></FaceNames>` + styleSheets() +
    `<DocumentSheet NameU='TheDoc' IsCustomNameU='1' Name='TheDoc' IsCustomName='1' LineStyle='0' FillStyle='0' TextStyle='0'>` +
    cell('OutputFormat', '0') + cell('LockPreview', '0') + cell('AddMarkup', '0') + cell('ViewMarkup', '0') + cell('PreviewQuality', '0') +
    cell('PreviewScope', '0') + cell('DocLangID', 'ko-KR') + `</DocumentSheet></VisioDocument>`;
}

/** 쪽 크기처럼 문서 단위를 mm로 두는 공통 셀 */
export function pageCells(w: number, h: number, sizeType: string): string {
  return cell('PageWidth', w) + cell('PageHeight', h) + cell('ShdwOffsetX', 0.1181102362204724) + cell('ShdwOffsetY', -0.1181102362204724) +
    cell('PageScale', MM, undefined, 'MM') + cell('DrawingScale', MM, undefined, 'MM') + cell('DrawingSizeType', sizeType) + cell('DrawingScaleType', '0') +
    cell('InhibitSnap', '0') + cell('PageLockReplace', '0', undefined, 'BOOL') + cell('PageLockDuplicate', '0', undefined, 'BOOL') + cell('UIVisibility', '0') +
    cell('ShdwType', '0') + cell('ShdwObliqueAngle', '0') + cell('ShdwScaleFactor', '1') + cell('DrawingResizeType', '0');
}

export function mastersXml(): string {
  return HEAD + `<Masters ${NS}><Master ID='${CONNECTOR_MASTER}' NameU='Dynamic connector' IsCustomNameU='1' Name='Dynamic connector' IsCustomName='1' ` +
    `Prompt='' IconSize='1' AlignName='2' MatchByName='1' IconUpdate='1' UniqueID='{002A9508-0000-0000-8E40-00608CF305B2}' ` +
    `BaseID='{F7290A45-E3AD-11D2-AE4F-006008C9F5A9}' PatternFlags='0' Hidden='0' MasterType='541'>` +
    `<PageSheet LineStyle='0' FillStyle='0' TextStyle='0'>${pageCells(3.937007874015748, 3.937007874015748, '4')}</PageSheet><Rel r:id='rId1'/></Master></Masters>`;
}

export function connectorMasterXml(): string {
  const c = cell;
  return HEAD + `<MasterContents ${NS}><Shapes><Shape ID='5' Type='Shape' LineStyle='7' FillStyle='7' TextStyle='7'>` +
    c('PinX', 1.771653543307087, 'GUARD((BeginX+EndX)/2)') + c('PinY', 1.771653543307087, 'GUARD((BeginY+EndY)/2)') +
    c('Width', 1.181102362204724, 'GUARD(EndX-BeginX)') + c('Height', -1.181102362204724, 'GUARD(EndY-BeginY)') +
    c('LocPinX', 0.5905511811023622, 'GUARD(Width*0.5)') + c('LocPinY', -0.5905511811023622, 'GUARD(Height*0.5)') +
    c('Angle', '0', 'GUARD(0DA)') + c('FlipX', '0', 'GUARD(FALSE)') + c('FlipY', '0', 'GUARD(FALSE)') + c('ResizeMode', '0') +
    c('BeginX', 1.181102362204724) + c('BeginY', 2.362204724409449) + c('EndX', 2.362204724409449) + c('EndY', 1.181102362204724) +
    c('TxtPinX', '0', 'SETATREF(Controls.TextPosition)') + c('TxtPinY', -1.181102362204724, 'SETATREF(Controls.TextPosition.Y)') +
    c('TxtWidth', 0.5555555555555556, 'MAX(TEXTWIDTH(TheText),5*Char.Size)') + c('TxtHeight', 0.2444444444444444, 'TEXTHEIGHT(TheText,TxtWidth)') +
    c('TxtLocPinX', 0.2777777777777778, 'TxtWidth*0.5') + c('TxtLocPinY', 0.1222222222222222, 'TxtHeight*0.5') + c('TxtAngle', '0') +
    c('LockHeight', '1') + c('LockCalcWH', '1') + c('NoAlignBox', '1') + c('DynFeedback', '2') + c('GlueType', '2') + c('ObjType', '2') +
    c('NoLiveDynamics', '1') + c('ShapeSplittable', '1') +
    `<Section N='Control'><Row N='TextPosition'>` + c('X', '0') + c('Y', -1.181102362204724) + c('XDyn', '0', 'Controls.TextPosition') +
    c('YDyn', -1.181102362204724, 'Controls.TextPosition.Y') + c('XCon', '5', 'IF(OR(STRSAME(SHAPETEXT(TheText),""),HideText),5,0)') + c('YCon', '0') +
    c('CanGlue', '0') + c('Prompt', 'Reposition Text') + `</Row></Section>` +
    `<Section N='Geometry' IX='0'>` + c('NoFill', '1') + c('NoLine', '0') + c('NoShow', '0') + c('NoSnap', '0') + c('NoQuickDrag', '0') +
    `<Row T='MoveTo' IX='1'>${c('X', '0')}${c('Y', '0')}</Row><Row T='LineTo' IX='2'>${c('X', '0')}${c('Y', -1.181102362204724)}</Row>` +
    `<Row T='LineTo' IX='3'>${c('X', 1.181102362204724)}${c('Y', -1.181102362204724)}</Row></Section></Shape></Shapes></MasterContents>`;
}

const PKG = 'http://schemas.openxmlformats.org/package/2006';
const XMLH = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;

export function contentTypes(pages: number, exts: Set<string>, masters: boolean): string {
  const V = 'application/vnd.ms-visio.';
  let s = XMLH + `<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>`;
  for (const e of exts) s += `<Default Extension="${e}" ContentType="image/${e}"/>`;
  const o = (p: string, t: string): string => `<Override PartName="${p}" ContentType="${t}"/>`;
  s += o('/visio/document.xml', V + 'drawing.main+xml');
  if (masters) s += o('/visio/masters/masters.xml', V + 'masters+xml') + o('/visio/masters/master1.xml', V + 'master+xml');
  s += o('/visio/pages/pages.xml', V + 'pages+xml');
  for (let i = 1; i <= pages; i++) s += o(`/visio/pages/page${i}.xml`, V + 'page+xml');
  return s + o('/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml') +
    o('/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml') + `</Types>`;
}
export function rels(items: { id: string; type: string; target: string; external?: boolean }[]): string {
  return XMLH + `<Relationships xmlns="${PKG}/relationships">` + items.map((r) =>
    `<Relationship Id="${r.id}" Type="${r.type}" Target="${attr(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('') + `</Relationships>`;
}
export const REL = {
  core: PKG + '/relationships/metadata/core-properties',
  app: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties',
  image: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
  visio: (n: string): string => 'http://schemas.microsoft.com/visio/2010/relationships/' + n,
};
export function coreXml(title: string, creator: string, when: string): string {
  return XMLH + `<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ` +
    `xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(creator)}</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified><dc:language>ko-KR</dc:language></cp:coreProperties>`;
}
export function appXml(pageNames: string[]): string {
  return XMLH + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">` +
    `<Application>DaedalusDesigner</Application><ScaleCrop>false</ScaleCrop><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Pages</vt:lpstr></vt:variant>` +
    `<vt:variant><vt:i4>${pageNames.length}</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts><vt:vector size="${pageNames.length}" baseType="lpstr">` +
    pageNames.map((n) => `<vt:lpstr>${esc(n)}</vt:lpstr>`).join('') + `</vt:vector></TitlesOfParts><AppVersion>16.0000</AppVersion></Properties>`;
}
