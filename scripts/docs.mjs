// npm run docs: docs 폴더의 HTML 설명서를 PDF로 만든다.
import { electronPath, node, root } from './env.mjs';
import { spawnSync } from 'node:child_process';
const r = spawnSync(electronPath(), [...(process.env.DAEDALUS_ELECTRON_ARGS?.split(' ') ?? []), 'scripts/pdf.cjs', 'docs/manual.html', 'resources/docs/다이달로스_사용설명서.pdf', 'docs/vscode.html', 'docs/다이달로스_VSCode_작업안내서.pdf'], { stdio: 'inherit', cwd: root });
process.exit(r.status ?? 1);
