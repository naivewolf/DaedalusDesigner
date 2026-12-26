// npm run dist: dist 폴더에 설치 파일(-setup.exe)과 압축본(.zip)을 만든다.
import fs from 'node:fs';
import path from 'node:path';
import { electronVersion, node, root } from './env.mjs';
node('scripts/build.mjs');
// 검사 값을 미리 적어 두면, 한 번 받아 둔 뒤에는 인터넷 없이도 만들 수 있다.
const cache = process.env.electron_config_cache;
const sums = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/electron/checksums.json'), 'utf8'));
fs.mkdirSync(cache, { recursive: true });
fs.writeFileSync(path.join(cache, `SHASUMS256.txt-${electronVersion}`), Object.entries(sums).map(([f, h]) => `${h} *${f}`).join('\n') + '\n');
node('node_modules/electron-builder/cli.js', '--win', '--x64', '--config', 'electron-builder.yml', `-c.electronDownload.cache=${cache}`, ...process.argv.slice(2));
console.log('\n만든 파일:');
for (const f of fs.readdirSync(path.join(root, 'dist')).filter((n) => /\.(exe|zip)$/.test(n))) console.log('  dist/' + f, Math.round(fs.statSync(path.join(root, 'dist', f)).size / 1048576) + 'MB');
