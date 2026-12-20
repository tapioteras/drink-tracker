// Publish dist/ to the gh-pages branch (GitHub Pages serves it at /drink-tracker/).
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'inherit' });
const remote = execFileSync('git', ['remote', 'get-url', 'origin']).toString().trim();
const dir = mkdtempSync(join(tmpdir(), 'tikka-pages-'));
try {
  cpSync('dist', dir, { recursive: true });
  writeFileSync(join(dir, '.nojekyll'), '');
  git(['init', '-q', '-b', 'gh-pages'], dir);
  git(['add', '-A'], dir);
  const author = execFileSync('git', ['log', '-1', '--format=%an%n%ae']).toString().trim().split('\n');
  git(['-c', `user.name=${author[0]}`, '-c', `user.email=${author[1]}`, 'commit', '-q', '-m', 'Deploy ' + new Date().toISOString()], dir);
  // gh-pages holds only build output, so it is replaced on every deploy
  git(['push', '-q', '--force', remote, 'gh-pages'], dir);
  console.log('Julkaistu: https://tapioteras.github.io/drink-tracker/');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
