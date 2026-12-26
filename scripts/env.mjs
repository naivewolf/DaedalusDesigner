// 다른 스크립트가 함께 쓰는 준비 작업. Windows에서도 셸 없이 node만으로 돌아가게 한다.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
// 내려받은 도구를 프로젝트 안에 둔다. 폴더째 옮기면 인터넷 없는 PC에서도 쓸 수 있다.
process.env.electron_config_cache ||= path.join(root, '.cache', 'electron');
process.env.ELECTRON_BUILDER_CACHE ||= path.join(root, '.cache', 'electron-builder');
// VS Code 확장이 띄운 터미널에는 이 값이 남아 있을 때가 있다. 있으면 Electron이 창을 띄우지 않는다.
delete process.env.ELECTRON_RUN_AS_NODE;

const need = [22, 12], have = process.versions.node.split('.').map(Number);
if (have[0] < need[0] || (have[0] === need[0] && have[1] < need[1])) {
  console.error(`Node.js ${need.join('.')} 이상이 필요합니다. 지금 버전: ${process.versions.node}`); process.exit(1);
}
if (!fs.existsSync(path.join(root, 'node_modules/electron/package.json'))) {
  console.error('부품이 없습니다. 먼저 npm ci 를 실행하세요.'); process.exit(1);
}

/** node로 스크립트를 실행하고, 실패하면 여기서 끝낸다. */
export function node(...args) {
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: root });
  if (r.error) console.error(r.error.message);
  if (r.status !== 0) process.exit(r.status ?? 1);
}
export const electronVersion = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/electron/package.json'), 'utf8')).version;
/** Electron 실행 파일의 위치. 없으면 내려받는다. */
export function electronPath() {
  const dir = path.join(root, 'node_modules/electron');
  const ready = () => { try { return path.join(dir, 'dist', fs.readFileSync(path.join(dir, 'path.txt'), 'utf8').trim()); } catch { return ''; } };
  if (!fs.existsSync(ready() || path.join(dir, '없음'))) { console.log(`Electron ${electronVersion} 준비하는 중(처음에는 약 150MB를 내려받습니다)...`); node(path.join(dir, 'install.js')); }
  return ready();
}
