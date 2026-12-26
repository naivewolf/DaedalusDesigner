// npm run setup: 부품이 제대로 있는지 보고, Electron을 내려받고, 한 번 빌드한다.
import { electronPath, electronVersion, node } from './env.mjs';
const exe = electronPath();
node('scripts/build.mjs');
console.log(`\n준비 끝\n  Node.js   ${process.versions.node}\n  Electron  ${electronVersion}\n  위치      ${exe}`);
