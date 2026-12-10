// Release gate run before every build: refuses a build whose solved library is missing, a pilot,
// or does not match its manifest (file count, sizes, sha256). See library-files.mjs.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkInstalledLibrary } from './library-files.mjs';

const LIBRARY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'library');
const problems = checkInstalledLibrary(LIBRARY);
if (problems.length) {
  console.error(`check-library: the installed library cannot ship.\n${problems.slice(0, 20).map((p) => `  ${p}`).join('\n')}`);
  if (problems.length > 20) console.error(`  and ${problems.length - 20} more`);
  console.error('Install it with: node scripts/install-library.mjs --from <library-out> --prune');
  process.exit(1);
}
console.log('check-library: the installed library matches its manifest');
