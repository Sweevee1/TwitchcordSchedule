#!/usr/bin/env node
'use strict';
// Maintainer convenience, run automatically by `npm install` (see "prepare" in package.json).
//
// If - and only if - this clone's GitHub account can read the companion "<origin>-private"
// repository, restore the maintainer's private notes next to the code and wire up the sync hooks.
// For everyone else (contributors, forks, CI, Docker builds) this is a silent no-op.
// It never throws and never fails an install.

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const log = (m) => console.log(`[setup-private] ${m}`);

function git(args, extra = {}) {
  return spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    timeout: 60000,
    // never prompt for credentials: no access just means "skip"
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    ...extra,
  });
}

function findSh() {
  const candidates = ['sh'];
  if (process.platform === 'win32') {
    // Git for Windows ships sh, but npm's cmd.exe shell often doesn't have it on PATH
    const ep = (git(['--exec-path']).stdout || '').trim();
    if (ep) {
      const gitRoot = path.resolve(ep, '..', '..', '..');
      candidates.push(path.join(gitRoot, 'usr', 'bin', 'sh.exe'), path.join(gitRoot, 'bin', 'sh.exe'));
    }
  }
  return candidates.find((c) => spawnSync(c, ['-c', 'exit 0']).status === 0);
}

function main() {
  if (process.env.CI || process.env.TWITCHCORD_SKIP_PRIVATE_SETUP) return; // CI / opt-out
  if (!fs.existsSync(path.join(root, '.git'))) return; // Docker builds, tarballs
  if ((git(['config', '--get', 'private.sidecar']).stdout || '').trim()) return; // already set up

  const origin = (git(['remote', 'get-url', 'origin']).stdout || '').trim();
  if (!/^https:\/\/github\.com\//.test(origin)) return;
  const privateUrl = origin.replace(/(\.git)?\/?$/, '-private.git');

  // Can this machine's GitHub login read it? If not, this is simply not the maintainer: stay silent.
  if (git(['ls-remote', '--exit-code', privateUrl, 'HEAD']).status !== 0) return;

  if (fs.existsSync(path.join(root, 'CLAUDE.md')) || fs.existsSync(path.join(root, 'private-docs'))) {
    log('private files already exist here; not overwriting. Run: sh private-docs/bootstrap.sh');
    return;
  }

  const sidecar = path.join(path.dirname(root), '.sidecar', `${path.basename(root)}.git`);
  if (fs.existsSync(sidecar)) {
    log(`${sidecar} already exists; not touching it.`);
    return;
  }

  log('private repo is reachable - restoring private files...');
  fs.mkdirSync(path.dirname(sidecar), { recursive: true });
  if (git(['clone', '--bare', '-q', privateUrl, sidecar]).status !== 0) return log('clone failed; skipped.');
  // autocrlf=false: otherwise Windows gives the scripts CRLF endings and `sh` chokes on them
  const co = git(['-c', 'core.autocrlf=false', `--git-dir=${sidecar}`, `--work-tree=${root}`, 'checkout', '-f', 'master']);
  if (co.status !== 0) return log('checkout failed; skipped.');

  const sh = findSh();
  if (!sh) return log('could not find `sh` to finish setup; run: sh private-docs/bootstrap.sh');
  const r = spawnSync(sh, ['private-docs/bootstrap.sh'], { cwd: root, stdio: 'inherit' });
  log(r.status === 0 ? 'done. CLAUDE.md and private-docs/ restored; auto-sync is on.' : 'bootstrap reported a problem; run: sh private-docs/verify.sh');
}

try {
  main();
} catch (e) {
  // never break `npm install`
}
