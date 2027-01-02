// npm test: 빌드한 뒤 화면 흐름, 저장·열기 왕복, PowerPoint 내보내기, Claude Code용 설계 문서, 내보낼 페이지 고르기, 0.1.0 파일 열기, 속성창과 휠·선 정리, 도형 편집, 글자와 그림자 효과, 맞춰 붙기, 안내선과 속성 이름, 글로 쓰는 시퀀스 다이어그램과 참여자 설명, 글 안의 줄바꿈(\n), 글로 쓰는 나머지 여덟 가지, 기본 글꼴 설정, 찾기/바꾸기, 속성 공유, 자동 저장, 창 크기 기억을 차례로 시험한다.
import { spawnSync } from 'node:child_process';
import { electronPath, node } from '../scripts/env.mjs';
electronPath(); node('scripts/build.mjs');
const list = [['test/app.mjs'], ['test/roundtrip.mjs', 'test/scenes/basic.xml'], ['test/roundtrip.mjs', 'tpl:all'], ['test/roundtrip.mjs', 'catalog'], ['test/pptx.mjs'], ['test/design.mjs'], ['test/exportpages.mjs'], ['test/old010.mjs'], ['test/panel.mjs'], ['test/shapes.mjs'], ['test/text.mjs'], ['test/snap.mjs'], ['test/guides.mjs'], ['test/sequence.mjs'], ['test/seqdesc.mjs'], ['test/breaks.mjs'], ['test/textkinds.mjs', 'flow,class,state,arch'], ['test/textkinds.mjs', 'packet,req,block,c4'], ['test/font.mjs'], ['test/find.mjs'], ['test/share.mjs'], ['test/autosave.mjs'], ['test/window.mjs']];
const bad = [];
for (const a of list) { console.log('==', a.join(' ')); if (spawnSync(process.execPath, a, { stdio: 'inherit' }).status) bad.push(a.join(' ')); }
console.log(bad.length ? `\n실패한 시험 ${bad.length}개: ${bad.join(', ')}` : '\n전체 시험 통과');
process.exit(bad.length ? 1 : 0);
