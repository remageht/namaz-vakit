// check-js.js — синтаксическая проверка inline-JS в index.html и sw.js (без запуска кода).
// Дополнительно: контроль дрейфа копий PWA (корень == android assets).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
let failures = 0;

function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failures++;
    console.log('FAIL ' + name + ' :: ' + e.message);
  }
}

// 1) Синтаксис sw.js
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
check('sw.js syntax', () => new vm.Script(sw, { filename: 'sw.js' }));

// 2) Синтаксис каждого inline <script> в index.html (блоки с src пропускаются)
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
check(`index.html inline scripts (${blocks.length} blocks) syntax`, () => {
  blocks.forEach((code, i) => new vm.Script(code, { filename: `index.html:inline-${i}` }));
});

// 3) Android-копия идентична корневой (иначе APK собирается со старым кодом)
check('android assets in sync with root PWA', () => {
  for (const f of ['index.html', 'sw.js', 'manifest.json']) {
    const a = fs.readFileSync(path.join(root, f));
    const b = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'assets', 'namaz', f));
    if (!a.equals(b)) throw new Error(f + ' differs from android/app/src/main/assets/namaz/' + f + ' — run: node desktop/sync-assets.js');
  }
});

console.log(failures === 0 ? 'CHECK-OK all checks passed' : `CHECK-FAIL ${failures} check(s)`);
process.exit(failures === 0 ? 0 : 1);
