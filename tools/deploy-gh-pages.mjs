// Publish dist/ to the gh-pages branch (GitHub Pages serves it at /drink-tracker/).
// Each deploy is a normal commit on top of gh-pages (no force-push).
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (args, cwd, quiet) => execFileSync('git', args, { cwd, stdio: quiet ? 'pipe' : 'inherit' });
const remote = execFileSync('git', ['remote', 'get-url', 'origin']).toString().trim();
const [name, email] = execFileSync('git', ['log', '-1', '--format=%an%n%ae']).toString().trim().split('\n');
const dir = mkdtempSync(join(tmpdir(), 'tikka-pages-'));
try {
  let exists = true;
  try { run(['clone', '-q', '--depth', '1', '--branch', 'gh-pages', remote, dir], undefined, true); } catch { exists = false; }
  if (!exists) run(['init', '-q', '-b', 'gh-pages'], dir);
  for (const f of readdirSync(dir)) if (f !== '.git') rmSync(join(dir, f), { recursive: true, force: true });
  cpSync('dist', dir, { recursive: true });
  writeFileSync(join(dir, '.nojekyll'), '');
  run(['add', '-A'], dir);
  try {
    run(['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-m', 'Deploy ' + new Date().toISOString()], dir);
  } catch { console.log('Ei muutoksia julkaistavaksi.'); process.exit(0); }
  run(['push', '-q', remote, 'HEAD:gh-pages'], dir);
  console.log('Julkaistu: https://tapioteras.github.io/drink-tracker/');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
