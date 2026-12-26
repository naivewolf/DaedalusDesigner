// 편집기(draw.io) 정적 파일과 이 프로젝트의 TypeScript 코드를 app/ 폴더로 모은다.
// --debug 를 붙이면 VS Code에서 TypeScript 줄에 중지점을 걸 수 있게 원본 위치를 함께 넣는다.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = process.env.DRAWIO_WEBAPP || path.join(root, 'vendor/drawio-webapp');
const out = path.join(root, 'app');
const dst = path.join(out, 'webapp');
const stampFile = path.join(out, '.vendor-stamp');
const stamp = web + ':' + fs.statSync(path.join(web, 'js/app.min.js')).size + ':v5';

if (!fs.existsSync(stampFile) || fs.readFileSync(stampFile, 'utf8') !== stamp) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  // 실행에 필요한 것만 복사한다(온라인 연동, 뷰어, 원본 소스, 클라우드 양식은 뺀다).
  const items = ['js/bootstrap.js', 'js/app.min.js', 'js/extensions.min.js', 'js/stencils.min.js',
    'js/shapes-14-6-5.min.js', 'js/PreConfig.js', 'js/PostConfig.js', 'styles', 'images', 'mxgraph/css',
    'mxgraph/images', 'mxgraph/mxClient.js', 'resources/dia.txt', 'resources/dia_ko.txt', 'shapes/LICENSE'];
  for (const i of items) {
    const s = path.join(web, i);
    if (fs.existsSync(s)) fs.cpSync(s, path.join(dst, i), { recursive: true, dereference: true });
  }
  fs.writeFileSync(stampFile, stamp);
}
fs.copyFileSync(path.join(root, 'src/renderer/index.html'), path.join(dst, 'index.html'));
if (fs.existsSync(path.join(root, 'assets/icon.png'))) fs.copyFileSync(path.join(root, 'assets/icon.png'), path.join(dst, 'icon.png'));

const debug = process.argv.includes('--debug');
for (const f of ['main.js.map', 'preload.js.map']) fs.rmSync(path.join(out, f), { force: true });
const common = { bundle: true, sourcemap: debug ? 'linked' : false, logLevel: 'warning', absWorkingDir: root, charset: 'utf8' };
await Promise.all([
  build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'app/main.js', platform: 'node', format: 'cjs', external: ['electron'], target: 'node22' }),
  build({ ...common, entryPoints: ['src/main/preload.ts'], outfile: 'app/preload.js', platform: 'node', format: 'cjs', external: ['electron'], target: 'node22' }),
  build({ ...common, entryPoints: ['src/renderer/start.ts'], outfile: 'app/webapp/daedalus.js', platform: 'browser', format: 'iife', target: 'chrome130', ...(debug ? { sourcemap: 'inline', sourceRoot: pathToFileURL(dst + path.sep).href } : {}) }),
]);
console.log(debug ? '디버깅용 빌드 끝:' : '빌드 끝:', out);
