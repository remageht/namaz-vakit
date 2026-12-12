// build.js — собирает корневой index.html из исходников в src/:
//   src/index.template.html (+ токены __NAMAZ_CSS__ / __NAMAZ_SPLASH_JS__ / __NAMAZ_APP_JS__)
//   + src/styles.css + src/splash.js + src/app.js
// После сборки синхронизирует PWA-копии (desktop/app, android assets) через desktop/sync-assets.js.
// Флаги: --no-sync (не копировать), --watch (пересборка при изменениях в src/)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src');

const TOKENS = {
  '__NAMAZ_CSS__': 'styles.css',
  '__NAMAZ_SPLASH_JS__': 'splash.js',
  '__NAMAZ_APP_JS__': 'app.js',
};

function build() {
  let out = fs.readFileSync(path.join(srcDir, 'index.template.html'), 'utf8');
  for (const [token, file] of Object.entries(TOKENS)) {
    const parts = out.split(token);
    if (parts.length !== 2) throw new Error(`token ${token} must appear exactly once in template, found ${parts.length - 1}`);
    const content = fs.readFileSync(path.join(srcDir, file), 'utf8');
    if (content.includes('__NAMAZ_')) throw new Error(`${file} contains a build token — aborting`);
    out = parts[0] + content + parts[1];
  }
  fs.writeFileSync(path.join(root, 'index.html'), out);
  console.log('built index.html:', out.length, 'bytes');
  if (!process.argv.includes('--no-sync')) {
    execFileSync(process.execPath, [path.join(root, 'desktop', 'sync-assets.js')], { stdio: 'inherit' });
  }
}

build();

if (process.argv.includes('--watch')) {
  console.log('watching src/ ... (Ctrl+C to stop)');
  let timer = null;
  fs.watch(srcDir, () => {
    clearTimeout(timer);
    timer = setTimeout(() => { try { build(); } catch (e) { console.error('BUILD-FAIL', e.message); } }, 150);
  });
}
