const { spawnSync } = require('node:child_process');
const { realpathSync } = require('node:fs');
const path = require('node:path');

const cwd = realpathSync(path.join(__dirname, '..'));
// Patches target this package's node_modules, including in an EAS source archive.
const env = { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(cwd) };
for (const patch of ['patches/expo-dev-launcher-56.0.25.patch', 'patches/expo-log-box-56.0.14.patch']) {
  const alreadyApplied = spawnSync('git', ['apply', '--no-index', '--reverse', '--check', patch], { cwd, env });
  if (alreadyApplied.status === 0) continue;

  const result = spawnSync('git', ['apply', '--no-index', patch], { cwd, env, stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`Could not apply ${patch}. Check it against the installed Expo package.`, { cause: result.error });
  }
}
