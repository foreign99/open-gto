import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const solverWasmDir = path.join(rootDir, 'solver-wasm');
const pkgOutDir = path.join(rootDir, 'app', 'src', 'wasm', 'pkg');

function buildCrate(crateName) {
  const crateDir = path.join(solverWasmDir, crateName);
  const outDir = path.join(pkgOutDir, crateName);
  console.log(`\nBuilding ${crateName} -> ${outDir}`);
  const result = spawnSync(
    'wasm-pack',
    ['build', '--release', '--target', 'web', '--out-dir', outDir],
    { cwd: crateDir, stdio: 'inherit', shell: process.platform === 'win32' },
  );
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

buildCrate('solver-st');
buildCrate('solver-mt');
console.log('\nWASM solver packages ready.');
