// npm start: 빌드하고 개발용 창을 띄운다. 뒤에 파일 이름을 붙이면 그 파일을 연다(npm start -- 도면.vsdx).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { electronPath, node, root } from './env.mjs';
const exe = electronPath();
node('scripts/build.mjs');
// 설치한 다이달로스와 설정 폴더를 나눠 써서, 둘을 함께 켜도 부딪히지 않는다.
const p = spawn(exe, ['--user-data-dir=' + path.join(root, '.dev-data'), '.', ...process.argv.slice(2)], { stdio: 'inherit', cwd: root });
p.on('error', (e) => { console.error(e.message); process.exit(1); });
p.on('exit', (code) => process.exit(code ?? 1));
