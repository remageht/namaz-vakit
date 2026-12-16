// main.js — Electron-оболочка «Намаз» (Windows / macOS / Linux)
// Своё окно, трей, уведомления от PWA, автозапуск, офлайн из desktop/app.
const { app, BrowserWindow, Tray, Menu, nativeImage, session, shell, ipcMain, screen } = require('electron');
const path = require('path');
const fs = require('fs');

const SMOKE = process.argv.includes('--smoke');
let win = null;
let tray = null;
let quitting = false;
let latestTrayData = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWin());
}

app.setAppUserModelId('com.remageht.namazvakit');

function showWin() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// Состояние окна (геометрия + зум) переживает перезапуск: userData/window-state.json
function windowStatePath() { return path.join(app.getPath('userData'), 'window-state.json'); }
function loadWindowState() {
  try {
    const s = JSON.parse(fs.readFileSync(windowStatePath(), 'utf8'));
    if (!s || !(s.width >= 400) || !(s.height >= 600)) return null;
    // Позицию принимаем, только если окно оказалось на видимом экране (монитор могли отключить)
    if (typeof s.x === 'number' && typeof s.y === 'number') {
      const visible = screen.getAllDisplays().some(d => {
        const wa = d.workArea;
        return s.x >= wa.x - 50 && s.x < wa.x + wa.width && s.y >= wa.y && s.y < wa.y + wa.height;
      });
      if (!visible) { delete s.x; delete s.y; }
    }
    return s;
  } catch { return null; }
}
let saveTimer = null;
function saveWindowState() {
  if (!win || win.isDestroyed()) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const b = win.getBounds();
      fs.writeFileSync(windowStatePath(), JSON.stringify({ ...b, isMaximized: win.isMaximized(), zoom: win.webContents.getZoomLevel() }), 'utf8');
    } catch {}
  }, 300);
}

function createWindow() {
  const saved = loadWindowState();
  win = new BrowserWindow({
    width: saved ? saved.width : 520,
    height: saved ? saved.height : 840,
    x: saved ? saved.x : undefined,
    y: saved ? saved.y : undefined,
    minWidth: 400,
    minHeight: 600,
    backgroundColor: '#06281F',
    icon: path.join(__dirname, 'app', 'icon-512.png'),
    autoHideMenuBar: true,
    title: 'Намаз — время и Кибла',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false,
      spellcheck: false
    }
  });

  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));

  if (saved && saved.isMaximized) win.maximize();
  const wc = win.webContents;
  if (saved && typeof saved.zoom === 'number') wc.once('did-finish-load', () => wc.setZoomLevel(saved.zoom));
  wc.on('zoom-changed', saveWindowState);
  ['resize', 'move', 'maximize', 'unmaximize'].forEach(ev => win.on(ev, saveWindowState));
  // Масштаб интерфейса: Ctrl/⌘ + '+', '-', '0'
  wc.on('before-input-event', (event, input) => {
    const mod = process.platform === 'darwin' ? input.meta : input.control;
    if (!mod) return;
    const key = (input.key || '').toLowerCase();
    const level = wc.getZoomLevel();
    if (key === '=' || key === '+') { wc.setZoomLevel(Math.min(3, level + 0.5)); event.preventDefault(); }
    else if (key === '-') { wc.setZoomLevel(Math.max(-2, level - 0.5)); event.preventDefault(); }
    else if (key === '0') { wc.setZoomLevel(0); event.preventDefault(); }
  });

  win.on('close', (e) => {
    if (!quitting && !SMOKE) {
      e.preventDefault();
      win.hide();
      if (tray) tray.displayBalloon && tray.displayBalloon({
        title: 'Намаз',
        content: 'Приложение свёрнуто в трей и продолжает напоминать о намазах.'
      });
    }
  });

  win.webContents.on('console-message', (...args) => {
    const d = args[1];
    if (d && typeof d === 'object' && d.message !== undefined) {
      console.log(`[renderer:${d.level}] ${d.message}`);
    } else {
      console.log(`[renderer:${args[1]}] ${args[2]} (${args[4]}:${args[3]})`);
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  if (SMOKE) {
    let errors = 0;
    win.webContents.on('console-message', (...args) => {
      const d = args[1];
      const level = (d && typeof d === 'object') ? d.level : args[1];
      if (level === 'error' || level === 3) errors++;
    });
    setTimeout(() => {
      console.log(errors === 0 ? 'SMOKE-OK no renderer errors' : `SMOKE-FAIL ${errors} renderer errors`);
      app.quit();
    }, 9000);
  }
}

function allowPermissions() {
  const allow = new Set(['notifications', 'geolocation', 'media']);
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(allow.has(permission));
  });
  try {
    session.defaultSession.setPermissionCheckHandler((wc, permission) =>
      allow.has(permission)
    );
  } catch {}
}

function autostartEnabled() {
  try {
    return app.getLoginItemSettings().openAtLogin;
  } catch {
    return false;
  }
}

function updateJumpList() {
  // Jump List кнопки в панели задач (правый клик по иконке): следующий намаз + открыть
  if (process.platform !== 'win32') return;
  try {
    const d = latestTrayData;
    const exe = process.execPath;
    const tasks = [];
    if (d && d.nextName && d.nextTime) {
      tasks.push({
        type: 'task', title: `Следующий: ${d.nextName} в ${d.nextTime}${d.countdownText ? ` (осталось ${d.countdownText})` : ''}`,
        program: exe, path: exe, args: '', iconPath: exe, iconIndex: 0, description: 'Открыть Намаз'
      });
    }
    tasks.push({
      type: 'task', title: 'Открыть Намаз', program: exe, path: exe, args: '',
      iconPath: exe, iconIndex: 0, description: 'Открыть окно приложения'
    });
    app.setJumpList([{ name: 'Намаз', items: tasks }]);
  } catch {}
}

function updateTrayMenu() {
  updateJumpList();
  if (!tray) return;
  const items = [
    { label: '🕌 Открыть Намаз', click: () => showWin() },
    { type: 'separator' }
  ];

  if (latestTrayData && latestTrayData.times) {
    const t = latestTrayData.times;
    const nextKey = latestTrayData.nextKey;
    const list = [
      { key: 'Fajr', name: latestTrayData.labels?.Fajr || 'Фаджр', time: t.Fajr },
      { key: 'Sunrise', name: latestTrayData.labels?.Sunrise || 'Восход', time: t.Sunrise },
      { key: 'Dhuhr', name: latestTrayData.labels?.Dhuhr || 'Зухр', time: t.Dhuhr },
      { key: 'Asr', name: latestTrayData.labels?.Asr || 'Аср', time: t.Asr },
      { key: 'Maghrib', name: latestTrayData.labels?.Maghrib || 'Магриб', time: t.Maghrib },
      { key: 'Isha', name: latestTrayData.labels?.Isha || 'Иша', time: t.Isha }
    ];

    list.forEach(p => {
      const isNext = p.key === nextKey;
      const marker = isNext ? '▶ ' : '   ';
      const cd = isNext && latestTrayData.countdownText ? `  (${latestTrayData.countdownText})` : '';
      items.push({
        label: `${marker}${p.name}: ${p.time}${cd}`,
        click: () => showWin()
      });
    });

    items.push({ type: 'separator' });
  }

  items.push({
    label: 'Запускать при входе',
    type: 'checkbox',
    checked: autostartEnabled(),
    click: (mi) => {
      try {
        app.setLoginItemSettings({ openAtLogin: mi.checked });
      } catch {}
    }
  });
  items.push({ type: 'separator' });
  items.push({
    label: 'Выход',
    click: () => {
      quitting = true;
      app.quit();
    }
  });

  tray.setContextMenu(Menu.buildFromTemplate(items));
}

const THEME_BG = { gold: '#06281F', green: '#03231A', mono: '#121214', midnight: '#0A0E23', desert: '#F3EAD8', glass: '#241547' };
function trayIconPath(theme) {
  const p = path.join(__dirname, 'tray-icons', `tray-${theme}.png`);
  return fs.existsSync(p) ? p : path.join(__dirname, 'app', 'icon-192.png');
}
function applyTheme(theme) {
  if (!theme) return;
  try {
    if (tray) tray.setImage(nativeImage.createFromPath(trayIconPath(theme)).resize({ width: 16, height: 16 }));
  } catch {}
  try {
    if (win && !win.isDestroyed() && THEME_BG[theme]) win.setBackgroundColor(THEME_BG[theme]);
  } catch {}
}
function initialTheme() {
  try {
    const candidates = [path.join(__dirname, '..', 'config.json'), path.join(process.resourcesPath || '', '..', 'config.json')];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const c = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (c && c.theme) return c.theme;
      }
    }
  } catch {}
  return 'gold';
}

function createTray() {
  const img = nativeImage.createFromPath(trayIconPath(initialTheme()));
  tray = new Tray(img.resize({ width: 16, height: 16 }));
  tray.setToolTip('Намаз');
  updateTrayMenu();
  tray.on('double-click', () => showWin());
  if (process.platform === 'win32') {
    tray.on('click', () => showWin());
  }
}

ipcMain.on('update-tray', (event, data) => {
  if (!data) return;
  latestTrayData = data;
  try {
    if (tray) {
      const title = data.nextName && data.nextTime ?
        `Намаз · ${data.nextName} ${data.nextTime} (осталось ${data.countdownText || ''})` :
        'Намаз';
      tray.setToolTip(title);
      updateTrayMenu();
    }
    // Нативная кнопка в панели задач: прогресс до следующего намаза + бейдж с часами
    if (win && !win.isDestroyed()) {
      if (typeof data.progress === 'number' && isFinite(data.progress)) {
        try { win.setProgressBar(Math.max(0, Math.min(1, data.progress))); } catch {}
      }
      if (typeof data.hoursLeft === 'number') {
        try {
          const hrs = Math.max(0, Math.floor(data.hoursLeft));
          const name = hrs > 12 ? 'plus' : String(hrs);
          const p = path.join(__dirname, 'overlay', `overlay-${name}.png`);
          if (fs.existsSync(p)) win.setOverlayIcon(nativeImage.createFromPath(p), `До намаза: ${data.countdownText || ''}`);
        } catch {}
      }
    }
  } catch (e) {
    console.warn('Tray update error:', e);
  }
});

ipcMain.on('sync-config', (event, cfg) => {
  try {
    const candidates = [
      path.join(__dirname, '..', 'config.json'),
      path.join(process.resourcesPath || '', '..', 'config.json')
    ];
    for (const p of candidates) {
      const dir = path.dirname(p);
      if (fs.existsSync(dir)) {
        // Слияние с существующим конфигом: не затираем виджетные поля (dockTaskbar, compact, reminderMinutes)
        let merged = cfg;
        try {
          if (fs.existsSync(p)) merged = { ...JSON.parse(fs.readFileSync(p, 'utf8')), ...cfg };
        } catch {}
        fs.writeFileSync(p, JSON.stringify(merged, null, 2), 'utf8');
        break;
      }
    }
    if (cfg && cfg.theme) applyTheme(cfg.theme);
  } catch (e) {
    console.warn('Config sync error:', e);
  }
});

app.whenReady().then(() => {
  allowPermissions();
  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showWin();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && quitting) app.quit();
});

app.on('before-quit', () => {
  quitting = true;
});
