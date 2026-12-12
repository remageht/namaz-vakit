// split-monolith.js — ОДНОРАЗОВАЯ процедура (2026-12): разрезает монолитный index.html
// на src/index.template.html + src/styles.css + src/splash.js + src/app.js.
// Повторный запуск на собранном index.html воспроизводит те же файлы (идемпотентно),
// но штатная правка кода — только в src/, затем: node scripts/build.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src');
fs.mkdirSync(srcDir, { recursive: true });

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// --- CSS: содержимое первого <style>...</style>
const cssOpen = html.indexOf('<style>') + '<style>'.length;
const cssClose = html.indexOf('</style>', cssOpen);
if (cssOpen < 7 || cssClose < 0) throw new Error('style block not found');
const css = html.slice(cssOpen, cssClose);
fs.writeFileSync(path.join(srcDir, 'styles.css'), css);

// --- Inline-скрипты (без src): 1-й = splash, 2-й = приложение. Больше/меньше — стоп.
const tags = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)];
if (tags.length !== 2) throw new Error(`expected 2 inline scripts, found ${tags.length}`);
const parts = tags.map((m) => {
  const start = m.index + m[0].length;
  const end = html.indexOf('</script>', start);
  return { start, end, code: html.slice(start, end) };
});
fs.writeFileSync(path.join(srcDir, 'splash.js'), parts[0].code);
fs.writeFileSync(path.join(srcDir, 'app.js'), parts[1].code);

// --- Шаблон: заменяем вырезанное токенами, с конца файла к началу (индексы не плывут)
let template = html;
const replacements = [
  { start: cssOpen, end: cssClose, token: '__NAMAZ_CSS__' },
  { start: parts[0].start, end: parts[0].end, token: '__NAMAZ_SPLASH_JS__' },
  { start: parts[1].start, end: parts[1].end, token: '__NAMAZ_APP_JS__' },
].sort((a, b) => b.start - a.start);
for (const r of replacements) {
  template = template.slice(0, r.start) + r.token + template.slice(r.end);
}
fs.writeFileSync(path.join(srcDir, 'index.template.html'), template);

console.log('split done: src/styles.css', css.length, '| src/splash.js', parts[0].code.length,
  '| src/app.js', parts[1].code.length, '| src/index.template.html', template.length);
