// One-command desktop build (T-7.4.1):
//   npm run build:desktop
// runs the Vite web build, stages the built app with desktop/main.cjs, then
// packages it with Electron for the current platform/architecture into
// release/Stack-<platform>-<arch>/.
//
// Electron itself is downloaded/cached by @electron/packager on first run.

import { packager } from '@electron/packager';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stage = path.join(root, '.desktop-stage');
const release = path.join(root, 'release');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const electronPkg = JSON.parse(
  readFileSync(path.join(root, 'node_modules', 'electron', 'package.json'), 'utf8'),
);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}`);
  }
}

console.log('1/3 Building web bundle...');
run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build:web']);

console.log('2/3 Staging desktop app...');
rmSync(stage, { recursive: true, force: true });
mkdirSync(path.join(stage, 'dist'), { recursive: true });
cpSync(path.join(root, 'dist'), path.join(stage, 'dist'), { recursive: true });
cpSync(path.join(root, 'desktop', 'main.cjs'), path.join(stage, 'main.cjs'));
writeFileSync(
  path.join(stage, 'package.json'),
  JSON.stringify(
    {
      name: 'stack',
      productName: 'Stack',
      version: pkg.version,
      description: pkg.description,
      main: 'main.cjs',
      private: true,
    },
    null,
    2,
  ) + '\n',
);

try {
  console.log(`3/3 Packaging with Electron ${electronPkg.version}...`);
  const appPaths = await packager({
    dir: stage,
    out: release,
    name: 'Stack',
    appVersion: pkg.version,
    electronVersion: electronPkg.version,
    platform: process.platform,
    arch: process.arch,
    asar: true,
    overwrite: true,
    prune: true,
  });
  console.log('\nDesktop build ready:');
  for (const appPath of appPaths) console.log(`  ${appPath}`);
  if (process.platform === 'darwin') console.log('Open the .app bundle from Finder or with: open "<path above>"');
} finally {
  rmSync(stage, { recursive: true, force: true });
}
