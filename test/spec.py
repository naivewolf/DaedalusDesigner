# Microsoft [MS-VSDX] 문서의 규칙으로 .vsdx를 검사한다: spec.py 파일...
# 스키마 파일 visio.xsd, oRel.xsd는 저작권 때문에 넣지 않았다. Microsoft [MS-VSDX] 부록 A에서 받아 이 파일 옆에 두고 실행한다(python + lxml).
#  - 부록 A XML 스키마, 2.3.3 부분별 콘텐츠 형식·관계, 2.3.4 요소별 필수 규칙(ID, 스타일, 마스터, 구역, 행, 단위)
import sys, re, zipfile, posixpath, os
from lxml import etree
HERE = os.path.dirname(os.path.abspath(__file__)); NS = '{http://schemas.microsoft.com/office/visio/2012/main}'; RID = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
XSD = etree.XMLSchema(etree.parse(os.path.join(HERE, 'visio.xsd')))
V = 'application/vnd.ms-visio.'; R = 'http://schemas.microsoft.com/visio/2010/relationships/'
PART = {'document': (R+'document', {V+'drawing.main+xml', V+'drawing.macroEnabled.main+xml'}, 'VisioDocument'), 'pages': (R+'pages', {V+'pages+xml'}, 'Pages'), 'page': (R+'page', {V+'page+xml'}, 'PageContents'),
        'masters': (R+'masters', {V+'masters+xml'}, 'Masters'), 'master': (R+'master', {V+'master+xml'}, 'MasterContents')}
IMG = {'image/bmp', 'image/x-emf', 'image/gif', 'image/jpeg', 'image/png', 'image/tiff'}; IMGREL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image'
UNITS = set('AC DEG DA AD RAD BOOL COLOR CY DATE ED EH EM ES EW HA CM DL FT F_I IN IN_F KM M MI MI_F MM NM PER YD DP PNT STR DE C_D C D DT P P_PT PT'.split()) | {'NURBS', 'GUID'}  # 뒤 둘은 문서에 없지만 실제 Visio 파일이 쓴다
NAMED = {'User', 'Property', 'Actions', 'Control', 'Hyperlink', 'ActionTag'}
SECTIONS = NAMED | {'Character', 'Field', 'FillGradient', 'Geometry', 'Layer', 'LineGradient', 'Paragraph', 'Reviewer', 'Scratch', 'Tabs', 'Connection', 'ConnectionABCD', 'Annotation'}
GEO = {'MoveTo': 'XY', 'LineTo': 'XY', 'ArcTo': 'XYA', 'EllipticalArcTo': 'XYABCD', 'Ellipse': 'XYABCD', 'InfiniteLine': 'XYAB', 'NURBSTo': 'XYABCDE', 'PolylineTo': 'XYA', 'SplineStart': 'XYABCD', 'SplineKnot': 'XYA',
       'RelMoveTo': 'XY', 'RelLineTo': 'XY', 'RelCubBezTo': 'XYABCD', 'RelQuadBezTo': 'XYAB', 'RelEllipticalArcTo': 'XYABCD'}
FIRST = {'MoveTo', 'RelMoveTo', 'Ellipse', 'InfiniteLine'}
q = lambda e: etree.QName(e).localname
def check(path):
    err = []; z = zipfile.ZipFile(path); names = z.namelist(); add = lambda *a: err.append(' '.join(map(str, a)))
    if len({n.lower() for n in names}) != len(names): add('같은 이름의 부분이 둘 이상')
    ct = etree.fromstring(z.read('[Content_Types].xml')); over = {o.get('PartName'): o.get('ContentType') for o in ct if q(o) == 'Override'}; dflt = {o.get('Extension').lower(): o.get('ContentType') for o in ct if q(o) == 'Default'}
    ctype = lambda p: over.get('/'+p) or dflt.get(p.rsplit('.', 1)[-1].lower())
    def rels(src):
        n = posixpath.join(posixpath.dirname(src), '_rels', posixpath.basename(src)+'.rels')
        if n not in names: return {}
        out = {}
        for r in etree.fromstring(z.read(n)):
            ext = r.get('TargetMode') == 'External'; t = r.get('Target'); t = t if ext else t.lstrip('/') if t.startswith('/') else posixpath.normpath(posixpath.join(posixpath.dirname(src), t))
            if not ext and t not in names: add(n, '없는 대상', t)
            if r.get('Id') in out: add(n, '관계 Id 중복', r.get('Id'))
            out[r.get('Id')] = (r.get('Type'), t)
        return out
    def part(kind, p):
        ty, cts, root = PART[kind]
        if ctype(p) not in cts: add(p, '콘텐츠 형식', ctype(p))
        t = etree.fromstring(z.read(p))
        if q(t) != root: add(p, '최상위 요소', q(t))
        t.attrib.pop('{http://www.w3.org/XML/1998/namespace}space', None)  # 실제 Visio 파일도 늘 붙이는 속성이라 넘어간다
        if not XSD.validate(t):
            for e in list(XSD.error_log)[:5]: add(p, f'스키마 {e.line}행', e.message[:220])
        return t
    top = [v for v in rels('').values() if v[0] == PART['document'][0]]
    if len(top) != 1: add('Document 부분이 정확히 하나가 아님'); return err
    dp = top[0][1]; doc = part('document', dp); dr = rels(dp); styles = {s.get('ID') for s in doc.iter(NS+'StyleSheet')}
    def sheet(p, s, kind):
        w = f'{p}#{s.get("ID", kind)}'
        for a in ('LineStyle', 'FillStyle', 'TextStyle'):
            if s.get(a) is not None and s.get(a) not in styles: add(w, a, s.get(a), '없는 스타일')
        seen = {}; cells = [c.get('N') for c in s if c.tag == NS+'Cell']
        if len(set(cells)) != len(cells): add(w, '셀 이름 중복')
        for sec in s:
            if sec.tag != NS+'Section': continue
            n = sec.get('N')
            if n not in SECTIONS: add(w, '모르는 구역', n)
            if n == 'Geometry':
                if kind != 'shape': add(w, 'Geometry 위치')
                ix = int(sec.get('IX', seen.get(n, -1)+1))
                if ix <= seen.get(n, -1): add(w, 'Geometry IX 순서')
                seen[n] = ix
            elif n in seen: add(w, '구역 중복', n)
            else: seen[n] = 0
            last = -1; rn = set(); rows = [r for r in sec if r.tag == NS+'Row']
            for k, r in enumerate(rows):
                if n in NAMED and r.get('N') is None and not (n == 'Hyperlink' or n == 'Actions'): add(w, n, '행 이름 없음')
                if r.get('N') is not None and r.get('IX') is not None: add(w, n, '행에 N과 IX가 함께 있음')
                if r.get('N') is not None:
                    if r.get('N') in rn: add(w, n, '행 이름 중복', r.get('N'))
                    rn.add(r.get('N'))
                if r.get('IX') is not None:
                    if int(r.get('IX')) <= last: add(w, n, '행 IX 순서')
                    last = int(r.get('IX'))
                cn = [c.get('N') for c in r if c.tag == NS+'Cell']
                if len(set(cn)) != len(cn): add(w, n, '행 안 셀 중복')
                if n == 'Geometry' and r.get('Del') != '1':
                    if r.get('T') not in GEO: add(w, '모르는 Geometry 행', r.get('T'))
                    elif set(cn)-set(GEO[r.get('T')]): add(w, r.get('T'), '허용되지 않은 셀', cn)
                    if k == 0 and r.get('T') not in FIRST and not s.get('Master') and not s.get('MasterShape'): add(w, '첫 Geometry 행', r.get('T'))
        for c in s.iter(NS+'Cell'):
            if c.getparent() is not s and c.getparent().getparent() is not s and c.getparent().getparent().getparent() is not s: continue
            u = c.get('U'); v = c.get('V')
            if u is not None and u not in UNITS: add(w, '단위', c.get('N'), u)
            if c.get('E') is not None: add(w, '오류 값', c.get('N'), c.get('E'))
            if v in ('NaN', 'Infinity', '-Infinity', 'undefined', 'null'): add(w, '값', c.get('N'), v)
            f = c.get('F')
            if f is not None and re.sub(r'"[^"]*"', '', f).count('(') != re.sub(r'"[^"]*"', '', f).count(')'): add(w, '수식 괄호', f)
    for s in doc.iter(NS+'StyleSheet'): sheet(dp, s, 'style')
    for s in doc.iter(NS+'DocumentSheet'): sheet(dp, s, 'doc')
    n_shapes = 0; masters = {}
    def contents(kind, p):
        nonlocal n_shapes
        t = part(kind, p); rr = rels(p); ids = set()
        for rid, (ty, tg) in rr.items():
            if ty == IMGREL and ctype(tg) not in IMG: add(p, '그림 형식', ctype(tg))
        for s in t.iter(NS+'Shape'):
            n_shapes += 1; i = s.get('ID')
            if i in ids: add(p, '도형 ID 중복', i)
            ids.add(i); sheet(p, s, 'shape')
            if int(i) < 4 : add(p, '도형 ID가 4보다 작음', i) if STRICT else None
            ty = s.get('Type'); kids = s.find(NS+'Shapes')
            if ty is not None and ty not in ('Group', 'Guide', 'Foreign', 'Shape'): add(p, i, 'Type', ty)
            if kids is not None and len(kids) and ty != 'Group': add(p, i, '하위 도형이 있는데 Group이 아님')
            if s.get('Master') is not None and s.get('Master') not in masters: add(p, i, '없는 마스터', s.get('Master'))
            fd = s.find(NS+'ForeignData')
            if fd is not None:
                if fd.get('ForeignType') not in ('Bitmap', 'EnhMetaFile', 'Ink', 'Object', 'Metafile'): add(p, i, 'ForeignType')
                rel = fd.find(NS+'Rel')
                if rel is None or rel.get(RID) not in rr: add(p, i, '그림 관계 없음')
            tx = s.find(NS+'Text')
            if tx is not None and s.get('Master') is None:
                for tag, sec in (('cp', 'Character'), ('pp', 'Paragraph')):
                    have = {r.get('IX') for x in s if x.get('N') == sec for r in x}
                    for e in tx.iter(NS+tag):
                        if e.get('IX') not in have and e.get('IX') != '0': add(p, i, tag, e.get('IX'), '없는 글자 모양')
        for c in t.iter(NS+'Connect'):
            if c.get('FromSheet') not in ids or c.get('ToSheet') not in ids: add(p, 'Connect 대상 없음')
    for ty, tg in dr.values():
        if ty != R+'masters': continue
        t = part('masters', tg); mr = rels(tg)
        u = [m.get('UniqueID') for m in t if m.tag == NS+'Master']
        if len(set(u)) != len(u): add(tg, 'UniqueID 중복')
        for m in t.iter(NS+'Master'): masters[m.get('ID')] = mr.get(m.find(NS+'Rel').get(RID))
        for s in t.iter(NS+'PageSheet'): sheet(tg, s, 'page')
        for k, v in masters.items():
            if v is None or v[0] != R+'master': add(tg, k, 'master 관계')
            else: contents('master', v[1])
    n = 0
    for ty, tg in dr.values():
        if ty != R+'pages': continue
        t = part('pages', tg); pr = rels(tg); ids = [p.get('ID') for p in t]; bg = {p.get('ID') for p in t if p.get('Background') == '1'}
        if len(set(ids)) != len(ids): add('페이지 ID 중복')
        for p in t:
            n += 1
            if len(p.findall(NS+'PageSheet')) != 1: add(tg, 'PageSheet 하나가 아님')
            else: sheet(tg, p.find(NS+'PageSheet'), 'page')
            if p.get('BackPage') is not None and p.get('BackPage') not in bg: add(tg, 'BackPage')
            rel = pr.get(p.find(NS+'Rel').get(RID))
            if rel is None or rel[0] != R+'page': add(tg, 'page 관계')
            else: contents('page', rel[1])
    if not n: add('페이지 없음')
    tp = doc.find(NS+'DocumentSettings')
    if tp is not None and tp.get('TopPage') is not None and STRICT and tp.get('TopPage') not in ids: add('TopPage', tp.get('TopPage'))
    return err, n, n_shapes
STRICT = '--real' not in sys.argv; bad = 0
for f in [a for a in sys.argv[1:] if not a.startswith('--')]:
    r = check(f); e, n, s = r if isinstance(r, tuple) else (r, 0, 0); bad += bool(e)
    print(('위반' if e else '이상 없음'), os.path.basename(f), f'쪽 {n}, 도형 {s}')
    kinds = {}
    for x in e: kinds.setdefault(re.sub(r'\d+', 'n', x), []).append(x)
    for k, v in list(kinds.items())[:12]: print('   ', len(v), '건:', v[0][:260])
sys.exit(1 if bad else 0)
