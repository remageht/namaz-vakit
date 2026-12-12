
// ==========================================
// 1. НАВИГАЦИЯ ПО РАЗДЕЛАМ (С МЯГКИМ ПЕРЕКЛЮЧЕНИЕМ)
// ==========================================
let activePageId = 'p-times';

function openPage(pageId) {
  activePageId = pageId;
  if (pageId !== 'p-quran' && document.body.classList.contains('quran-zen') && typeof toggleQuranZen === 'function') {
    toggleQuranZen(false);
  }
  if (pageId !== 'p-qibla') {
    if (typeof stopArCamera === 'function') stopArCamera();
    if (typeof compassPause === 'function') compassPause();
  } else {
    if (typeof compassResume === 'function') compassResume();
  }

  // Обновление состояния вкладок навигации
  document.querySelectorAll('nav.tabs button').forEach(b => {
    const isTarget = (b.dataset.page === pageId) || 
      (b.dataset.page === 'p-more' && ['p-mosques', 'p-names', 'p-qada', 'p-settings', 'p-quran', 'p-tasbih', 'p-dua', 'p-prophets', 'p-more'].includes(pageId));
    b.classList.toggle('active', isTarget);
    b.setAttribute('aria-selected', isTarget ? 'true' : 'false');
  });

  // Переключение активного экрана
  document.querySelectorAll('section.page').forEach(p => p.classList.remove('active'));
  const targetPage = document.getElementById(pageId);
  if (targetPage) {
    targetPage.classList.add('active');
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(e) {}
  }

  // Обновление карты при входе в раздел мечетей
  if (pageId === 'p-mosques' && typeof mosquesMapInstance !== 'undefined' && mosquesMapInstance) {
    setTimeout(() => mosquesMapInstance.invalidateSize(), 150);
  }
  if (pageId === 'p-quran') {
    if (typeof checkQuranResume === 'function') checkQuranResume();
    if (typeof refreshQuranOfflineStats === 'function') refreshQuranOfflineStats();
  }
  if (pageId === 'p-prophets' && typeof renderProphetsHub === 'function') {
    renderProphetsHub();
  }
  if (typeof updateQuranMiniBar === 'function') updateQuranMiniBar();
  if (pageId === 'p-tasbih' && typeof renderTasbih === 'function') {
    renderTasbih();
  }
  if (pageId === 'p-dua' && typeof renderDuaHub === 'function') {
    renderDuaHub();
  }
}

document.querySelectorAll('button[data-page]').forEach(btn => {
  btn.onclick = () => {
    if (btn.dataset.page) openPage(btn.dataset.page);
  };
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (typeof compassPause === 'function') compassPause();
  } else if (activePageId === 'p-qibla') {
    if (typeof compassResume === 'function') compassResume();
  }
});

// Toast уведомления вместо блокирующих alert
let toastTimer = null;
function showToast(msg, type = 'info') {
  let el = document.getElementById('appToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'appToast';
    el.className = 'app-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  if (type === 'error') {
    el.style.borderColor = '#ef4444';
    el.style.boxShadow = '0 8px 24px rgba(0,0,0,0.5), 0 0 12px rgba(239,68,68,0.3)';
  } else {
    el.style.borderColor = 'var(--gold)';
    el.style.boxShadow = '0 8px 24px rgba(0,0,0,0.5), 0 0 12px rgba(212,175,55,0.25)';
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 2800);
}

function onSelectCityChange(val) {
  if (!val) return;
  const parts = val.split(',');
  if (parts.length >= 3) {
    setCity(parseFloat(parts[0]), parseFloat(parts[1]), parts[2]);
  }
}

// ==========================================
// 2. СОСТОЯНИЕ И НАСТРОЙКИ (LOCALSTORAGE)
// ==========================================
const DEFAULT_LOC = { lat: 21.4225, lon: 39.8262 };

const store = {
  m: {},
  get(k) { try { const v = window['localStorage'].getItem(k); if (v !== null) return v; } catch (e) {} return (k in this.m) ? this.m[k] : null; },
  set(k, v) { try { window['localStorage'].setItem(k, v); } catch (e) {} try { this.m[k] = String(v); } catch (e2) {} }
};

function calcOfflinePrayerTimes(lat, lon, date, method = 3, school = 1) {
  const pi = Math.PI, dr = pi / 180.0;
  let yr = date.getFullYear(), mo = date.getMonth() + 1, dy = date.getDate();
  if (mo <= 2) { yr -= 1; mo += 12; }
  const A = Math.floor(yr / 100), B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (yr + 4716)) + Math.floor(30.6001 * (mo + 1)) + dy + B - 1524.5;
  const D = jd - 2451545.0;
  let g = (357.529 + 0.98560028 * D) % 360; if (g < 0) g += 360;
  let q = (280.459 + 0.98564736 * D) % 360; if (q < 0) q += 360;
  let L = (q + 1.915 * Math.sin(g * dr) + 0.020 * Math.sin(2 * g * dr)) % 360; if (L < 0) L += 360;
  const e = 23.439 - 0.00000036 * D;
  const dec = Math.asin(Math.sin(e * dr) * Math.sin(L * dr)) / dr;
  let RA = Math.atan2(Math.cos(e * dr) * Math.sin(L * dr), Math.cos(L * dr)) / dr;
  RA = (RA % 360 + 360) % 360;
  let EqT = (q - RA) / 15.0;
  while (EqT > 12) EqT -= 24; while (EqT < -12) EqT += 24;

  const tz = -date.getTimezoneOffset() / 60.0;
  const noon = 12 + tz - (lon / 15.0) - EqT;

  const sunAngleTime = (angle, dir) => {
    const phi = lat * dr, delta = dec * dr;
    const cosH = (-Math.sin(angle * dr) - Math.sin(phi) * Math.sin(delta)) / (Math.cos(phi) * Math.cos(delta));
    if (cosH > 1 || cosH < -1) return null;
    const H = Math.acos(cosH) / dr / 15.0;
    return dir ? (noon - H) : (noon + H);
  };

  const asrTime = (factor) => {
    const phi = lat * dr, delta = dec * dr;
    const acot = factor + Math.tan(Math.abs(phi - delta));
    const alt = Math.atan(1.0 / acot) / dr;
    return sunAngleTime(-alt, false);
  };

  const toHM = (decHours) => {
    if (decHours == null) return '--:--';
    let dh = (decHours % 24 + 24) % 24;
    const h = Math.floor(dh);
    const m = Math.round((dh - h) * 60);
    const rh = (m === 60) ? (h + 1) % 24 : h;
    const rm = (m === 60) ? 0 : m;
    return `${String(rh).padStart(2, '0')}:${String(rm).padStart(2, '0')}`;
  };

  let fajrDeg = 18.0, ishaDeg = 17.0;
  const mNum = parseInt(method, 10);
  if (mNum === 3) { fajrDeg = 19.5; ishaDeg = 17.5; }
  else if (mNum === 14) { fajrDeg = 16.0; ishaDeg = 15.0; }
  else if (mNum === 1) { fajrDeg = 18.0; ishaDeg = 18.0; }
  else if (mNum === 2 || mNum === 13) { fajrDeg = 18.0; ishaDeg = 17.0; }
  const asrFactor = (school === 1 || school === '1') ? 2.0 : 1.0;

  return {
    Fajr: toHM(sunAngleTime(fajrDeg, true)),
    Sunrise: toHM(sunAngleTime(0.8333, true)),
    Dhuhr: toHM(noon),
    Asr: toHM(asrTime(asrFactor)),
    Maghrib: toHM(sunAngleTime(0.8333, false)),
    Isha: toHM(sunAngleTime(ishaDeg, false))
  };
}

// Внутренняя нумерация методов (подписи в настройках) отличается от Aladhan API:
// у нас 2=MWL и 3=Egypt, у API 3=MWL и 5=Egypt — переводим только для сетевых запросов.
function apiMethodNumber(method) {
  const n = parseInt(method, 10);
  if (n === 2) return 3;
  if (n === 3) return 5;
  return isNaN(n) ? 3 : n;
}

const S = {
  lat: parseFloat(store.get('lat')) || DEFAULT_LOC.lat,
  lon: parseFloat(store.get('lon')) || DEFAULT_LOC.lon,
  acc: parseFloat(store.get('loc_acc')) || null,
  locSource: store.get('loc_source') || (store.get('lat') ? 'manual' : 'default'),
  locTime: parseInt(store.get('loc_time'), 10) || null,
  method: store.get('method') || '3',
  school: store.get('school') || '1',
  soundMode: store.get('sound_mode') || 'adhan',
  soundVolume: (parseInt(store.get('sound_volume'), 10) >= 0 && parseInt(store.get('sound_volume'), 10) <= 100) ? parseInt(store.get('sound_volume'), 10) : 80,
  respectDnd: store.get('respect_dnd') !== 'off',
  notif10: store.get('notif10') !== 'off',
  notif0: store.get('notif0') !== 'off',
};

var timings = null;
var timingsDate = null;
var timingsDay = null;
var nextPrayer = null;

// Мгновенный синхронный расчёт расписания на старте (0 мс, 100% готовность офлайн)
try {
  const _initOff = calcOfflinePrayerTimes(S.lat, S.lon, new Date(), parseInt(S.method, 10), parseInt(S.school, 10));
  timings = { ..._initOff };
  if (typeof window !== 'undefined') window.timings = timings;
} catch(e) {
  console.warn('Init offline calculation error:', e);
}

const PRAYERS_RU = {
  Fajr: 'Фаджр 🌅',
  Sunrise: 'Восход ☀️',
  Dhuhr: 'Зухр ☀️',
  Asr: 'Аср 🌤',
  Maghrib: 'Магриб 🌇',
  Isha: 'Иша 🌙'
};

const PRAYERS_TT = {
  Fajr: 'Иртәнге 🌅',
  Sunrise: 'Кояш чыгу ☀️',
  Dhuhr: 'Өйлә ☀️',
  Asr: 'Икенде 🌤',
  Maghrib: 'Ахшам 🌇',
  Isha: 'Ястү 🌙'
};

const PRAYERS_EN = {
  Fajr: 'Fajr 🌅',
  Sunrise: 'Sunrise ☀️',
  Dhuhr: 'Dhuhr ☀️',
  Asr: 'Asr 🌤',
  Maghrib: 'Maghrib 🌇',
  Isha: 'Isha 🌙'
};
const ORDER = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const TRACKER_PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const QADA_PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
var isQuranReady = false;
var isTasbihReady = false;
var isDuaReady = false;

const I18N = {
  ru: {
    appTitle: 'Намаз',
    appSubtitle: 'время и Кибла',
    tabTimes: 'Время',
    tabQibla: 'Кибла',
    tabLearn: 'Намаз',
    tabCal: 'Календарь',
    tabMore: 'Ещё',
    tabQuran: 'Коран',
    tabMosques: 'Мечети',
    tabNames: '99 Имён',
    tabQada: 'Каза',
    tabSettings: 'Настройки',
    tabTasbih: 'Тасбих',
    descTasbih: 'Электронные чётки, вирд после намаза и счётчик зикра',
    tabDua: 'Дуа (Хисн)',
    descDua: 'Крепость мусульманина: ежедневные дуа с переводом и аудио',
    tasbihTitle: 'Электронный Тасбих',
    tasbihSub: 'Поминание Аллаха с тактильным откликом и звуком',
    tasbihPresetLabel: 'Выберите вирд / зикр:',
    tasbihPresetPostPrayer: '🤲 После намаза (33×3 + 1)',
    tasbihPresetTahlil: '☝️ Тахлиль (100)',
    tasbihPresetIstighfar: '📿 Истигфар (100)',
    tasbihPresetSalawat: '💚 Салават (100)',
    tasbihPresetHawqala: '✨ Хаукаля (100)',
    tasbihPresetFree: '🔄 Свободный счёт',
    tasbihStage: 'Шаг {step} из {total}',
    tasbihTapHint: 'Коснитесь карточки для счёта',
    tasbihUndo: 'Назад',
    tasbihReset: 'Сброс',
    tasbihSoundOn: 'Звук включён',
    tasbihSoundOff: 'Звук выключен',
    tasbihVibrateOn: 'Вибрация включена',
    tasbihVibrateOff: 'Вибрация выключена',
    tasbihTodayStats: 'Статистика за сегодня',
    tasbihTodayCount: 'Зикров сегодня',
    tasbihCyclesDone: 'Полных кругов',
    tasbihTotalAllTime: 'Всего за всё время',
    tasbihCycleComplete: '🎉 Круг вирда успешно завершён! Ма ша Аллах!',
    duaTitle: 'Дуа — Крепость мусульманина',
    duaSub: 'Аутентичные пророческие мольбы на каждый день с аудио и транскрипцией',
    duaSearchPlaceholder: 'Поиск по названию, тексту или переводу…',
    duaCatAll: 'Все',
    duaCatMorning: '🌅 Утро',
    duaCatEvening: '🌇 Вечер',
    duaCatAfterPrayer: '🤲 После намаза',
    duaCatSleep: '🌙 Сон',
    duaCatHomeMosque: '🕌 Дом и Мечеть',
    duaCatDistress: '🛡️ Защита',
    duaCatFavs: '⭐ Избранное',
    duaRepetitionLeft: 'Осталось: {n}',
    duaCompleted: 'Выполнено',
    duaBtnListen: 'Слушать',
    duaBtnCopy: 'Копировать',
    duaCopied: 'Дуа скопировано в буфер обмена',
    duaBookmarkAdded: 'Добавлено в Избранное ⭐',
    duaBookmarkRemoved: 'Удалено из Избранного',
    duaNoFavs: 'Нет избранных дуа. Нажмите на звёздочку ⭐ на любой карточке, чтобы добавить её сюда.',
    duaNoResults: 'Ничего не найдено по вашему запросу.',
    moreTitle: 'Дополнительные разделы',
    moreSub: 'Полезные исламские инструменты и настройки приложения',
    backToMore: 'Все разделы',
    lblCity: 'Выбор города:',
    allCitiesOpt: '— Все города —',
    dataExportTitle: 'Данные и расписание',
    dataExportSub: 'Выгрузка расписания молитв на текущий месяц',
    btnExportCsv: '📥 Скачать CSV',
    btnPrintSchedule: '🖨 Печать расписания',
    btnPrintBtn: '🖨 Печать',
    nextPrayer: 'Следующий намаз',
    locAutoBtn: 'Определить автоматически (GPS)',
    gpsDetecting: '📍 Определение положения…',
    gpsSuccess: '📍 Координаты получены по GPS',
    gpsDenied: 'Доступ к геолокации запрещён. Разрешите доступ в настройках устройства или укажите координаты вручную.',
    gpsUnavailable: 'Служба геолокации недоступна на устройстве.',
    gpsTimeout: 'Таймаут получения координат GPS.',
    gpsError: 'Не удалось определить положение по GPS. Введите координаты вручную в Настройках.',
    gpsNotSupported: 'Геолокация не поддерживается вашим браузером',
    locIpSuccess: '📍 Координаты определены примерно по IP',
    locSourceGps: 'GPS',
    locSourceIp: 'примерно по IP',
    locSourceManual: 'вручную',
    locSourceDefault: 'по умолчанию (Мекка)',
    compassTitle: 'Компас Киблы (Кааба)',
    compassSub: 'Золотая стрелка указывает точное направление на Каабу. Держите устройство горизонтально.',
    compassOff: 'Компас выключен',
    compassDetecting: 'Определение курса…',
    compassNoSensor: 'Датчик ориентации недоступен на этом устройстве',
    compassRelativeOnly: 'Датчик абсолютного курса недоступен. Используйте ручной ползунок ниже.',
    compassCalibHint: '⚠️ Требуется калибровка: опишите телефоном восьмёрку в воздухе, вдали от металла и магнитов.',
    compassInaccurate: 'Курс неточен (±{n}°). Опишите восьмёрку телефоном.',
    compassMagneticInterference: '⚠️ Магнитные помехи рядом с устройством',
    compassAligned: '✅ <b>На Кибле!</b> Вы смотрите прямо на Каабу',
    compassTurnRight: 'Поверните устройство <b>вправо на {n}°</b>',
    compassTurnLeft: 'Поверните устройство <b>влево на {n}°</b>',
    compassTrueNorthNote: 'Север истинный (поправка WMM2025: {decl}°)',
    compassBtnTurnOn: '🧭 Включить компас (датчик устройства)',
    compassBtnTurnOff: '⏹ Выключить компас',
    compassTurnHint: 'Поворачивайте устройство к стрелке',
    qiblaBearingLabel: 'Направление Киблы:',
    qiblaHeadingLabel: 'Курс устройства:',
    qiblaDeltaLabel: 'Отклонение (дельта):',
    qiblaDistanceLabel: 'Дистанция до Каабы:',
    compassSimLabel: 'Симуляция курса (0° - 360°):',
    compassSimHint: 'Если датчик ориентации недоступен на компьютере, используйте ползунок для проверки направления.',
    arTitle: 'Дополненная реальность (AR-Кибла)',
    arTurnOn: '📷 Включить камеру',
    arTurnOff: '⏹ Отключить камеру',
    arAligned: '✅ <b>На Кибле!</b> Вы смотрите прямо на Каабу',
    arTurnRight: 'Поверните вправо на {n}°',
    arTurnLeft: 'Поверните влево на {n}°',
    arSub: 'Наведите камеру смартфона перед собой, чтобы увидеть направление на Каабу в реальном мире.',
    arBadgeTurn: 'Поворачивайтесь к стрелке',
    arNotice: '📱 Камера недоступна (требуется HTTPS / мобильное устройство). Доступен стандартный компас с датчиком ориентации выше.',
    prayersToday: 'Молитвы сегодня',
    statsHint: 'Отмечайте выполненные молитвы. Прогресс сохраняется в памяти.',
    completedOf: 'Выполнено: {c} из 5',
    weekLabel: 'Неделя:',
    streak: 'Серия',
    days: 'дн.',
    notifTitle: 'Уведомления о намазе',
    notifDesc: '• За 10 минут — напоминание совершить омовение (вуду).<br>• В начале намаза — сигнал о наступлении времени молитвы.',
    btnNotifOn: '🔔 Включить уведомления',
    btnTest10: 'Тест: за 10 мин',
    btnTest0: 'Тест: начало (00:00)',
    notifStatus: 'Статус: проверяется...',
    inspireTitle: 'Мудрость дня',
    inspireAyahBtn: 'Аят дня',
    inspireHadithBtn: 'Хадис дня',
    dayOfYear: 'День года: {n}',
    installPwaTip: '📲 <b>Установка как мобильное приложение (PWA):</b><br>• <b>Android Chrome:</b> меню ⋮ → «Установить приложение» / «Добавить на главный экран»<br>• <b>iPhone Safari:</b> кнопка «Поделиться» ⬆ → «На экран „Домой“»<br>• <b>Компьютер:</b> иконка установки ⬇ в адресной строке браузера',
    learnTitle: 'Обучение намазу: все 5 молитв и вуду',
    learnSub: 'Порядок обязательных (фард) молитв, схема ракаатов, правила громкого/тихого чтения, арабские тексты и транскрипция.',
    lessonTabWudu: '💧 Вуду',
    lessonTabFajr: '🌅 Фаджр (2)',
    lessonTabDhuhr: '☀️ Зухр (4)',
    lessonTabAsr: '🌤 Аср (4)',
    lessonTabMaghrib: '🌇 Магриб (3)',
    lessonTabIsha: '🌙 Иша (4)',
    lessonTabTexts: '🕋 Тексты и суры',
    calTodayBtn: 'Сегодня',
    calSelectedDay: 'Выбранный день',
    ramadanFastDay: '🌙 День поста Рамадана',
    regularDay: 'Обычный день',
    hijriPrefix: 'Хиджра:',
    descQuran: 'Чтение, 240+ чтецов, таймер сна, фоновые звуки и офлайн-кэш',
    quranTitle: 'Священный Коран',
    quranSelectSurah: 'Выберите суру:',
    quranSearchPlaceholder: 'Поиск суры (номер или название)…',
    quranPlayAll: 'Слушать суру',
    quranPause: 'Пауза',
    quranResumePlay: 'Продолжить',
    quranStop: 'Стоп',
    quranFont: 'Шрифт:',
    quranTranslitToggle: 'Транскрипция',
    quranTransToggle: 'Перевод',
    quranHifzToggle: '🧠 Хифз',
    quranResumeTitle: '🔖 Закладка',
    quranBtnResume: 'Читать ➔',
    quranAyahNumLabel: 'Аят {n}',
    quranAyahListen: 'Слушать',
    quranBookmarkSaved: 'Аят сохранён в закладках',
    quranPlayingSurah: 'Воспроизведение: Сура {s}, аят {a}',
    quranOfflineNotice: '⚠️ Нет подключения к интернету. Показана доступная офлайн-сура.',
    quranTotalAyahs: '{n} аятов',
    quranTabRead: '📖 Чтение',
    quranTabPlaylists: '🎧 Фокус',
    quranTabReciters: '🎙️ Чтецы',
    quranTabOffline: '📥 Офлайн',
    quranModeSurah: 'Сура',
    quranModeAyah: 'По аятам',
    quranExitZen: 'Выйти из Дзен',
    quranChangeReciter: 'Сменить',
    quranAmbientLbl: '🌿 Атмосферный фон (офлайн)',
    quranAmbOff: 'Выкл',
    quranAmbRain: '🌧 Дождь',
    quranAmbWind: '🌬 Ветер',
    quranAmbNight: '✨ Ночь',
    quranFilterAll: 'Все (114)',
    quranFilterMeccan: 'Мекканские',
    quranFilterMedinan: 'Мединские',
    quranFilterFav: '★ Избранные',
    quranFilterOff: '📥 Офлайн',
    quranPrevSurah: 'Пред.',
    quranNextSurah: 'След.',
    quranBtnSaveOff: '📥 Офлайн',
    quranBtnSavedOff: '✅ Офлайн',
    quranPlaylistsTitle: 'Подборки для прослушивания и фокуса',
    quranPlaylistsSub: 'Непрерывные тематические потоки сур для учёбы, дороги, умиротворения и сна',
    quranFavListTitle: 'Избранные суры',
    quranRecitersTitle: 'Библиотека чтецов',
    quranRecitersSub: 'Выберите чтеца для онлайн-потока и офлайн-загрузок',
    quranReciterSearchPh: 'Поиск чтеца по имени…',
    quranLoadAllReciters: 'Загрузить каталог 240+ чтецов мира (MP3Quran)',
    quranOfflineMgrTitle: 'Офлайн-загрузки Корана',
    quranBtnDlAllTexts: 'Скачать весь текст Корана (114 сур, 3 языка)',
    quranBtnDlJuzAmma: 'Джуз Амма (78–114)',
    quranBtnDlPopular: 'Избранные суры',
    quranCancel: 'Отмена',
    quranOfflineDownloadedList: 'Скачанные аудио и суры',
    quranBtnClearCache: '🗑 Очистить',
    tabProphets: 'Пророки',
    descProphets: 'Истории 25 пророков из Корана с уроками и аятами',
    prophetsTitle: 'Истории пророков в Коране',
    prophetsSub: 'Жизнеописания 25 пророков (мир им), уроки веры и ссылки на суры Священного Корана',
    prophetsSearchPh: 'Поиск пророка (имя, народ, сура)…',
    prophetsFilterAll: 'Все (25)',
    prophetsFilterUlul: '⭐ Улюль-Азм (5)',
    prophetsFilterUnread: 'Непрочитанные',
    descMosques: 'Поиск ближайших мечетей на карте OSM с дистанцией',
    descNames: 'Имя дня, счётчик зикра и тренажёр заучивания',
    descQada: 'Учёт и калькулятор пропущенных молитв',
    descSettings: 'Город, мазхаб, метод расчёта, тема и язык',
    mosquesSearchLabel: 'Поиск мечетей',
    mosquesTitle: 'Мечети рядом (до 25 км)',
    btnFind: '🔍 Найти',
    mosquesStatusInit: 'Нажмите «Найти» для загрузки мечетей вокруг текущих координат.',
    mosquesListLabel: 'Список мечетей',
    mosquesListEmpty: 'Список загрузится при поиске…',
    mosquesSearching: '🔍 Поиск мечетей через Overpass API (25 км)…',
    mosquesFound: '✅ Найдено мечетей рядом: {n}',
    mosquesFallbackNotice: '⚠️ Показаны известные ориентиры мечетей (офлайн/заглушка):',
    routeLink: 'Построить маршрут ↗',
    youAreHere: 'Вы здесь',
    nameDayLabelToday: 'Имя сегодняшнего дня',
    nameDayLabelSelected: 'Выбранное имя',
    nameNumOf: '№ {n} из 99',
    dhikrTitle: 'Зикр: повторение имени',
    dhikrGoal: 'цель — 99 раз',
    btnDhikrReset: 'Сбросить',
    quizTitle: 'Режим заучивания',
    quizSub: 'Угадай перевод по арабскому написанию',
    quizScoreLabel: 'Счёт:',
    btnQuizReset: 'Сбросить',
    allNamesTitle: 'Все 99 имён',
    allNamesSub: 'Нажми, чтобы открыть в карточке дня',
    qadaTitle: 'Возмещение пропущенных намазов (каза)',
    qadaSub: 'Отмечайте возмещённые намазы — счётчик покажет, сколько осталось.',
    qadaLeftToRepay: 'Осталось возместить: {n}',
    qadaNoDebt: 'Долгов нет — альхамдулиллях!',
    qadaCalcTitle: 'Калькулятор каза',
    qadaCalcSub: 'Посчитайте долг за период, когда намазы не совершались.',
    qadaFromLabel: 'С даты (начало периода):',
    qadaToLabel: 'По дату (начало регулярного совершения):',
    btnQadaCalc: 'Рассчитать',
    btnQadaAdd: '➕ Добавить к счётчику',
    qadaGuideTitle: 'Как возмещать',
    qadaGuideContent: '• Каза совершается так же, как обычный намаз, в любое дозволенное время.<br>• Удобный порядок: возмещать вместе с обязательными — один пропущенный после каждого совершённого.<br>• Желательно идти по дням подряд: Фаджр → Зухр → Аср → Магриб → Иша.',
    settingsTitle: 'Местоположение и метод расчёта',
    lblTheme: 'Тема оформления:',
    themeGold: 'Золотая',
    themeGreen: 'Изумруд',
    themeMono: 'Монохром',
    lblLat: 'Широта (latitude):',
    lblLon: 'Долгота (longitude):',
    lblMethod: 'Метод расчёта времени:',
    lblSchool: 'Мазхаб времени Аср:',
    schoolHanafi: '1: Ханафи (двойная тень) — стандарт РФ/СНГ',
    schoolShafi: '0: Шафии / стандартный (одинарная тень)',
    lblSound: 'Звуковой сигнал намаза:',
    soundAdhan: '🕌 Мелодичный перезвон (Азан)',
    soundBeep: '🔔 Короткий сигнал',
    soundOff: '🔇 Без звука',
    lblSoundVolume: 'Громкость звука:',
    lblRespectDnd: 'Режим «Не беспокоить»',
    subRespectDnd: 'Отключать звук при беззвучном режиме телефона и DND',
    soundToastOff: 'Звук намаза выключен 🔇',
    saveSettings: 'Сохранить и обновить расписание',
    settingsNote: 'Координаты сохраняются локально в памяти браузера. Расчёт времени выполняется через надёжный Aladhan API.',
    footerText: 'Намаз PWA • Время: Aladhan API • Кааба: 21.4225° N, 39.8262° E • Сверяйте время с местной мечетью',
    lblLang: 'Язык интерфейса:',
    remaining: 'Осталось',
    hours: 'ч',
    mins: 'мин',
    secs: 'сек',
    at: 'в',
    badgeNext: 'следующий',
    panelOn: 'Плашка в шторке: ВКЛ',
    panelOff: 'Плашка в шторке: выключена',
    btnTest: 'Тест',
    notifPrepTitle: 'Подготовка к молитве ⏳',
    notifPrepBody: 'Осталось 10 минут до {p}. Совершите омовение (вуду).',
    notifNowTitle: 'Время намаза 🕌',
    notifNowBody: 'Наступило время молитвы: {p}',
    prayers: {
      Fajr: 'Фаджр 🌅',
      Sunrise: 'Восход ☀️',
      Dhuhr: 'Зухр ☀️',
      Asr: 'Аср 🌤',
      Maghrib: 'Магриб 🌇',
      Isha: 'Иша 🌙'
    },
    prayersShort: {
      Fajr: 'Фаджр',
      Sunrise: 'Восход',
      Dhuhr: 'Зухр',
      Asr: 'Аср',
      Maghrib: 'Магриб',
      Isha: 'Иша'
    },
    qadaDaysCount: 'Дней: <b>{n}</b>',
    qadaTotalMissed: 'Всего пропущено: <b>{n}</b>',
    qadaAddedSuccess: '✔ Добавлено к счётчику',
    offlineTag: 'Офлайн',
    quizCorrect: '✅ Верно!',
    quizIncorrect: '❌ Нет.',
    kmUnit: 'км',
    inspireAyahLabel: 'Аят',
    inspireHadithLabel: 'Хадис',
    inspireOf: 'из',
    inspireDay: 'день'
  },
  tt: {
    appTitle: 'Намаз',
    appSubtitle: 'вакыт һәм Кыбла',
    tabTimes: 'Вакыт',
    tabQibla: 'Кыбла',
    tabLearn: 'Намаз',
    tabCal: 'Календарь',
    tabMore: 'Тагын',
    tabQuran: 'Коръән',
    tabMosques: 'Мәчетләр',
    tabNames: '99 Исем',
    tabQada: 'Каза',
    tabSettings: 'Көйләүләр',
    tabTasbih: 'Тәсбих',
    descTasbih: 'Электрон тәсбих, намаздан соңгы вирд һәм зикер санагыч',
    tabDua: 'Догалар (Хисн)',
    descDua: 'Мөселманның ныгытмасы: көндәлек догалар, тәрҗемә һәм аудио',
    tasbihTitle: 'Электрон Тәсбих',
    tasbihSub: 'Аллаһны зикер итү, тавыш һәм тибрәнү белән',
    tasbihPresetLabel: 'Вирд / зикер сайлагыз:',
    tasbihPresetPostPrayer: '🤲 Намаздан соң (33×3 + 1)',
    tasbihPresetTahlil: '☝️ Тәһлил (100)',
    tasbihPresetIstighfar: '📿 Истигъфар (100)',
    tasbihPresetSalawat: '💚 Салават (100)',
    tasbihPresetHawqala: '✨ Хаукалә (100)',
    tasbihPresetFree: '🔄 Ирекле санау',
    tasbihStage: 'Адым {step} / {total}',
    tasbihTapHint: 'Санау өчен карточкага басыгыз',
    tasbihUndo: 'Артка',
    tasbihReset: 'Яңарту',
    tasbihSoundOn: 'Тавыш кабынган',
    tasbihSoundOff: 'Тавыш сүнгән',
    tasbihVibrateOn: 'Тибрәнү кабынган',
    tasbihVibrateOff: 'Тибрәнү сүнгән',
    tasbihTodayStats: 'Бүгенге статистика',
    tasbihTodayCount: 'Бүген зикерләр',
    tasbihCyclesDone: 'Тулы цикллар',
    tasbihTotalAllTime: 'Барлык вакытта',
    tasbihCycleComplete: '🎉 Вирд циклы тәмамланды! МәшәАллаһ!',
    duaTitle: 'Догалар — Мөселманның ныгытмасы',
    duaSub: 'Көндәлек сөннәт догалары, аудио һәм транскрипция белән',
    duaSearchPlaceholder: 'Исем, текст яки тәрҗемә буенча эзләү…',
    duaCatAll: 'Барысы',
    duaCatMorning: '🌅 Иртә',
    duaCatEvening: '🌇 Кич',
    duaCatAfterPrayer: '🤲 Намаздан соң',
    duaCatSleep: '🌙 Йокы',
    duaCatHomeMosque: '🕌 Өй һәм Мәчет',
    duaCatDistress: '🛡️ Саклану',
    duaCatFavs: '⭐ Сайланганнар',
    duaRepetitionLeft: 'Калды: {n}',
    duaCompleted: 'Ясалды',
    duaBtnListen: 'Тыңлау',
    duaBtnCopy: 'Күчереп алу',
    duaCopied: 'Дога буферга күчерелде',
    duaBookmarkAdded: 'Сайланганнарга өстәлде ⭐',
    duaBookmarkRemoved: 'Сайланганнардан алынды',
    duaNoFavs: 'Сайланган догалар юк. Теләсә кайсы карточкадагы ⭐ билгесенә басыгыз.',
    duaNoResults: 'Сезнең сорау буенча бернәрсә табылмады.',
    moreTitle: 'Өстәмә бүлекләр',
    moreSub: 'Файдалы ислам кораллары һәм көйләүләр',
    backToMore: 'Барлык бүлекләр',
    lblCity: 'Шәһәр сайлау:',
    allCitiesOpt: '— Барлык шәһәрләр —',
    dataExportTitle: 'Мәгълүмат һәм вакытлар',
    dataExportSub: 'Агымдагы айга намаз вакытларын йөкләү',
    btnExportCsv: '📥 CSV йөкләү',
    btnPrintSchedule: '🖨 Бастыру',
    btnPrintBtn: '🖨 Бастыру',
    nextPrayer: 'Чираттагы намаз',
    locAutoBtn: 'Автоматик билгеләү (GPS)',
    gpsDetecting: '📍 Урнашуны билгеләү…',
    gpsSuccess: '📍 Координатлар GPS аша алынды',
    gpsDenied: 'Геолокациягә рөхсәт бирелмәгән. Көйләүләрдә рөхсәт итегез яки кулдан керетегез.',
    gpsUnavailable: 'Геолокация хезмәте бу җайланмада мөмкин түгел.',
    gpsTimeout: 'GPS буенча вакыт узды.',
    gpsError: 'GPS аша урнашуны билгеләп булмады. Көйләүләрдә кулдан керетегез.',
    gpsNotSupported: 'Сезнең браузер геолокацияне тәэмин итми',
    locIpSuccess: '📍 Координатлар якынча IP буенча билгеләнде',
    locSourceGps: 'GPS',
    locSourceIp: 'якынча IP буенча',
    locSourceManual: 'кулдан',
    locSourceDefault: 'гадәттәгечә (Мәккә)',
    compassTitle: 'Кыбла компасы (Кәгъбә)',
    compassSub: 'Алтын ук туры Кәгъбәгә юнәлешне күрсәтә. Җайланманы ятма тотыгыз.',
    compassOff: 'Компас сүндерелгән',
    compassDetecting: 'Курсны билгеләү…',
    compassNoSensor: 'Ориентация датчигы бу җайланмада юк',
    compassRelativeOnly: 'Абсолют курс датчигы юк. Түбәндәге кул көйләгечен кулланыгыз.',
    compassCalibHint: '⚠️ Калибрлау кирәк: телефонны һавада сигезле ясап йөртегез.',
    compassInaccurate: 'Курс төгәл түгел (±{n}°). Телефонны сигезле итеп әйләндерегез.',
    compassMagneticInterference: '⚠️ Магнит комачаулыклары бар',
    compassAligned: '✅ <b>Кыблада!</b> Сез туп-туры Кәгъбәгә карыйсыз',
    compassTurnRight: 'Җайланманы <b>уңга {n}°</b> борыгыз',
    compassTurnLeft: 'Җайланманы <b>сулга {n}°</b> борыгыз',
    compassTrueNorthNote: 'Төньяк чын (WMM2025 төзәтмәсе: {decl}°)',
    compassBtnTurnOn: '🧭 Компасны кабызу (җайланма датчигы)',
    compassBtnTurnOff: '⏹ Компасны сүндерү',
    compassTurnHint: 'Җайланманы укка таба борыгыз',
    qiblaBearingLabel: 'Кыбла юнәлеше:',
    qiblaHeadingLabel: 'Җайланма курсы:',
    qiblaDeltaLabel: 'Авышу (дельта):',
    qiblaDistanceLabel: 'Кәгъбәгә кадәр ара:',
    compassSimLabel: 'Курс симуляциясе (0° - 360°):',
    compassSimHint: 'Датчик булмаса, юнәлешне тикшерү өчен шудыргычны кулланыгыз.',
    arTitle: 'Өстәлмә чынбарлык (AR-Кыбла)',
    arTurnOn: '📷 Камераны кабызу',
    arTurnOff: '⏹ Камераны сүндерү',
    arAligned: '✅ <b>Кыблада!</b> Сез туп-туры Кәгъбәгә карыйсыз',
    arTurnRight: 'Уңга {n}° борыгыз',
    arTurnLeft: 'Сулга {n}° борыгыз',
    arSub: 'Кәгъбә юнәлешен чын дөньяда күрү өчен камераны алдыгызга каратыгыз.',
    arBadgeTurn: 'Укка таба борылыгыз',
    arNotice: '📱 Камера мөмкин түгел. Югарыдагы стандарт компасны кулланыгыз.',
    prayersToday: 'Бүгенге намазлар',
    statsHint: 'Укылган намазларны билгеләгез. Прогресс хәтердә саклана.',
    completedOf: 'Үтәлде: {c} / 5',
    weekLabel: 'Атна:',
    streak: 'Серия',
    days: 'көн',
    notifTitle: 'Намаз белдерүләре',
    notifDesc: '• 10 минут кала — тәһарәт алу турында искәртү.<br>• Намаз вакыты кергәндә — вакыт җитү турында сигнал.',
    btnNotifOn: '🔔 Белдерүләрне кабызу',
    btnTest10: 'Сынау: 10 мин кала',
    btnTest0: 'Сынау: вакыт кергәч',
    notifStatus: 'Статус: тикшерелә...',
    inspireTitle: 'Көн хикмәте',
    inspireAyahBtn: 'Көн аяте',
    inspireHadithBtn: 'Көн хәдисе',
    dayOfYear: 'Ел көне: {n}',
    installPwaTip: '📲 <b>Мобиль кушымта буларак урнаштыру (PWA):</b><br>• <b>Android Chrome:</b> меню ⋮ → «Кушымтаны урнаштыру» / «Баш экранга өстәү»<br>• <b>iPhone Safari:</b> төймә «Уртаклашу» ⬆ → «„Баш“ экранга»<br>• <b>Компьютер:</b> браузер адресы юлында урнаштыру иконкасы ⬇',
    learnTitle: 'Намаз уку тәртибе: 5 фарыз намаз һәм тәһарәт',
    learnSub: 'Фарыз намазлар тәртибе, рәкәгатьләр схемасы, кыйрәт кагыйдәләре, гарәпчә текстлар һәм транскрипция.',
    lessonTabWudu: '💧 Тәһарәт',
    lessonTabFajr: '🌅 Иртәнге (2)',
    lessonTabDhuhr: '☀️ Өйлә (4)',
    lessonTabAsr: '🌤 Икенде (4)',
    lessonTabMaghrib: '🌇 Ахшам (3)',
    lessonTabIsha: '🌙 Ястү (4)',
    lessonTabTexts: '🕋 Текстлар һәм сүрәләр',
    calTodayBtn: 'Бүген',
    calSelectedDay: 'Сайланган көн',
    ramadanFastDay: '🌙 Рамазан уразасы көне',
    regularDay: 'Гадәти көн',
    hijriPrefix: 'Һиҗри:',
    descQuran: 'Уку, 240+ карый, йокы таймеры, фон тавышлары һәм офлайн-кэш',
    quranTitle: 'Изге Коръән',
    quranSelectSurah: 'Сүрәне сайлагыз:',
    quranSearchPlaceholder: 'Сүрәне эзләү (номер яки исем)…',
    quranPlayAll: 'Сүрәне тыңлау',
    quranPause: 'Пауза',
    quranResumePlay: 'Дәвам итү',
    quranStop: 'Туктату',
    quranFont: 'Шрифт:',
    quranTranslitToggle: 'Транскрипция',
    quranTransToggle: 'Тәрҗемә',
    quranHifzToggle: '🧠 Хифз',
    quranResumeTitle: '🔖 Кыстыргыч',
    quranBtnResume: 'Уку ➔',
    quranAyahNumLabel: '{n} аять',
    quranAyahListen: 'Тыңлау',
    quranBookmarkSaved: 'Аять кыстыргычка сакланды',
    quranPlayingSurah: 'Яңгырый: {s} сүрәсе, {a} аять',
    quranOfflineNotice: '⚠️ Интернет юк. Офлайн сүрә күрсәтелде.',
    quranTotalAyahs: '{n} аять',
    quranTabRead: '📖 Уку',
    quranTabPlaylists: '🎧 Фокус',
    quranTabReciters: '🎙️ Карыйлар',
    quranTabOffline: '📥 Офлайн',
    quranModeSurah: 'Сүрә',
    quranModeAyah: 'Аятьләп',
    quranExitZen: 'Дзеннан чыгу',
    quranChangeReciter: 'Үзгәртү',
    quranAmbientLbl: '🌿 Атмосфер фон (офлайн)',
    quranAmbOff: 'Сүн.',
    quranAmbRain: '🌧 Яңгыр',
    quranAmbWind: '🌬 Җил',
    quranAmbNight: '✨ Төн',
    quranFilterAll: 'Барысы (114)',
    quranFilterMeccan: 'Мәккә',
    quranFilterMedinan: 'Мәдинә',
    quranFilterFav: '★ Сайланган',
    quranFilterOff: '📥 Офлайн',
    quranPrevSurah: 'Арт.',
    quranNextSurah: 'Алд.',
    quranBtnSaveOff: '📥 Офлайн',
    quranBtnSavedOff: '✅ Офлайн',
    quranPlaylistsTitle: 'Тыңлау һәм фокус өчен җыентыклар',
    quranPlaylistsSub: 'Уку, юл, тынычлык һәм йокы өчен өзлексез сүрәләр ташкыны',
    quranFavListTitle: 'Сайланган сүрәләр',
    quranRecitersTitle: 'Карыйлар китапханәсе',
    quranRecitersSub: 'Онлайн тыңлау һәм офлайн йөкләү өчен карыйны сайлагыз',
    quranReciterSearchPh: 'Карыйны исеме буенча эзләү…',
    quranLoadAllReciters: 'Дөньядагы 240+ карый каталогын йөкләү (MP3Quran)',
    quranOfflineMgrTitle: 'Коръәнне офлайн йөкләүләр',
    quranBtnDlAllTexts: 'Бөтен Коръән текстын йөкләү (114 сүрә, 3 тел)',
    quranBtnDlJuzAmma: 'Җүз Әммә (78–114)',
    quranBtnDlPopular: 'Сайланган сүрәләр',
    quranCancel: 'Баш тарту',
    quranOfflineDownloadedList: 'Йөкләнгән аудио һәм сүрәләр',
    quranBtnClearCache: '🗑 Чистарту',
    tabProphets: 'Пәйгамбәрләр',
    descProphets: 'Коръәндәге 25 пәйгамбәр тарихы, гыйбрәтләр һәм аятьләр',
    prophetsTitle: 'Коръәндә пәйгамбәрләр тарихы',
    prophetsSub: '25 пәйгамбәрнең (аларга сәлам булсын) тормыш юлы, иман дәресләре һәм Изге Коръән сүрәләренә сылтамалар',
    prophetsSearchPh: 'Пәйгамбәрне эзләү (исем, халык, сүрә)…',
    prophetsFilterAll: 'Барысы (25)',
    prophetsFilterUlul: '⭐ Үлүл-Газм (5)',
    prophetsFilterUnread: 'Укылмаганнар',
    descMosques: 'OSM картасында якындагы мәчетләрне һәм араны табу',
    descNames: 'Көн исеме, зикер исәпләгеч һәм өйрәнү тренажеры',
    descQada: 'Каза намазларын исәпләү һәм калькулятор',
    descSettings: 'Шәһәр, мәзһәб, исәпләү ысулы, тема һәм тел',
    mosquesSearchLabel: 'Мәчетләрне эзләү',
    mosquesTitle: 'Якын тирәдәге мәчетләр (25 км кадәр)',
    btnFind: '🔍 Табу',
    mosquesStatusInit: 'Агымдагы координатлар тирәсендә мәчетләрне табу өчен «Табу»га басыгыз.',
    mosquesListLabel: 'Мәчетләр исемлеге',
    mosquesListEmpty: 'Исемлек эзләгәндә йөкләнер…',
    mosquesSearching: '🔍 Overpass API аша мәчетләрне эзләү (25 км)…',
    mosquesFound: '✅ Якында табылган мәчетләр: {n}',
    mosquesFallbackNotice: '⚠️ Танылган мәчетләр күрсәтелде (офлайн):',
    routeLink: 'Маршрут сызу ↗',
    youAreHere: 'Сез монда',
    nameDayLabelToday: 'Бүгенге көн исеме',
    nameDayLabelSelected: 'Сайланган исем',
    nameNumOf: '99 дан № {n}',
    dhikrTitle: 'Зикер: исемне кабатлау',
    dhikrGoal: 'максат — 99 тапкыр',
    btnDhikrReset: 'Яңарту',
    quizTitle: 'Өйрәнү режимы',
    quizSub: 'Гарәпчә язылышы буенча тәрҗемәне тап',
    quizScoreLabel: 'Исәп:',
    btnQuizReset: 'Яңарту',
    allNamesTitle: 'Барлык 99 исем',
    allNamesSub: 'Көн карточкасында ачу өчен басыгыз',
    qadaTitle: 'Каза намазларын үтәү',
    qadaSub: 'Үтәлгән каза намазларын билгеләгез — исәпләгеч калганын күрсәтер.',
    qadaLeftToRepay: 'Үтисе калды: {n}',
    qadaNoDebt: 'Каза бурычлары юк — әлхәмдүлилләһ!',
    qadaCalcTitle: 'Каза калькуляторы',
    qadaCalcSub: 'Намаз укылмаган вакыт өчен бурычны исәпләгез.',
    qadaFromLabel: 'Башлангыч дата:',
    qadaToLabel: 'Ахыргы дата:',
    btnQadaCalc: 'Исәпләргә',
    btnQadaAdd: '➕ Исәпләгечкә өстәү',
    qadaGuideTitle: 'Казаны ничек үтәргә',
    qadaGuideContent: '• Каза гадәти намаз кебек үк, теләсә кайсы рөхсәт ителгән вакытта укыла.<br>• Уңайлы тәртип: һәр фарыз намазыннан соң бер каза намазын уку.<br>• Көннәр буенча рәтләп бару яхшырак: Иртәнге → Өйлә → Икенде → Ахшам → Ястү.',
    settingsTitle: 'Урнашу һәм исәпләү ысулы',
    lblTheme: 'Бизәлеш темасы:',
    themeGold: 'Алтын',
    themeGreen: 'Зөбәрҗәт',
    themeMono: 'Монохром',
    lblLat: 'Киңлек (latitude):',
    lblLon: 'Озынлык (longitude):',
    lblMethod: 'Вакытны исәпләү кагыйдәсе:',
    lblSchool: 'Икенде вакыты мәзһәбе:',
    schoolHanafi: '1: Хәнәфи (икеләтә күләгә) — РФ/БДБ стандарты',
    schoolShafi: '0: Шәфигый / стандарт (берләтә күләгә)',
    lblSound: 'Намаз вакытында тавыш:',
    soundAdhan: '🕌 Азан көе',
    soundBeep: '🔔 Кыска сигнал',
    soundOff: '🔇 Тавышсыз',
    lblSoundVolume: 'Тавыш дәрәҗәсе:',
    lblRespectDnd: '«Борчымагыз» режимы',
    subRespectDnd: 'Телефон тавышсыз яки DND режимында булганда тавышны сүндерү',
    soundToastOff: 'Намаз тавышы сүндерелде 🔇',
    saveSettings: 'Сакларга һәм яңартырга',
    settingsNote: 'Координатлар браузер хәтерендә саклана. Вакыт ышанычлы Aladhan API аша исәпләнә.',
    footerText: 'Намаз PWA • Вакыт: Aladhan API • Кәгъбә: 21.4225° N, 39.8262° E • Вакытны мәчет белән чагыштырыгыз',
    lblLang: 'Интерфейс теле:',
    remaining: 'Калды',
    hours: 'сәг',
    mins: 'мин',
    secs: 'сек',
    at: '',
    badgeNext: 'чираттагы',
    panelOn: 'Шторда плашка: кабынган',
    panelOff: 'Шторда плашка: сүнгән',
    btnTest: 'Сынау',
    notifPrepTitle: 'Намазга әзерлек ⏳',
    notifPrepBody: '{p} намазына 10 минут калды. Тәһарәт алыгыз.',
    notifNowTitle: 'Намаз вакыты җитте 🕌',
    notifNowBody: '{p} намазының вакыты керде',
    prayers: {
      Fajr: 'Иртәнге 🌅',
      Sunrise: 'Кояш чыгу ☀️',
      Dhuhr: 'Өйлә ☀️',
      Asr: 'Икенде 🌤',
      Maghrib: 'Ахшам 🌇',
      Isha: 'Ястү 🌙'
    },
    prayersShort: {
      Fajr: 'Иртәнге',
      Sunrise: 'Кояш',
      Dhuhr: 'Өйлә',
      Asr: 'Икенде',
      Maghrib: 'Ахшам',
      Isha: 'Ястү'
    },
    qadaDaysCount: 'Көннәр: <b>{n}</b>',
    qadaTotalMissed: 'Барлыгы калдырылган: <b>{n}</b>',
    qadaAddedSuccess: '✔ Исәпләгечкә өстәлде',
    offlineTag: 'Офлайн',
    quizCorrect: '✅ Дөрес!',
    quizIncorrect: '❌ Юк.',
    kmUnit: 'км',
    inspireAyahLabel: 'Аять',
    inspireHadithLabel: 'Хәдис',
    inspireOf: '/',
    inspireDay: 'көн'
  },
  en: {
    appTitle: 'Namaz',
    appSubtitle: 'times & Qibla',
    tabTimes: 'Times',
    tabQibla: 'Qibla',
    tabLearn: 'Lessons',
    tabCal: 'Calendar',
    tabMore: 'More',
    tabQuran: 'Quran',
    tabMosques: 'Mosques',
    tabNames: '99 Names',
    tabQada: 'Qada',
    tabSettings: 'Settings',
    tabTasbih: 'Tasbeeh',
    descTasbih: 'Digital tasbeeh, post-prayer wird & dhikr counter',
    tabDua: 'Duas (Hisn)',
    descDua: 'Fortress of the Muslim: daily supplications with audio',
    tasbihTitle: 'Digital Tasbeeh',
    tasbihSub: 'Remembrance of Allah with haptic and audio feedback',
    tasbihPresetLabel: 'Select wird / dhikr:',
    tasbihPresetPostPrayer: '🤲 Post-prayer wird (33×3 + 1)',
    tasbihPresetTahlil: '☝️ Tahlil (100)',
    tasbihPresetIstighfar: '📿 Istighfar (100)',
    tasbihPresetSalawat: '💚 Salawat (100)',
    tasbihPresetHawqala: '✨ Hawqala (100)',
    tasbihPresetFree: '🔄 Free counter',
    tasbihStage: 'Step {step} of {total}',
    tasbihTapHint: 'Tap card anywhere to count',
    tasbihUndo: 'Undo',
    tasbihReset: 'Reset',
    tasbihSoundOn: 'Sound on',
    tasbihSoundOff: 'Sound off',
    tasbihVibrateOn: 'Vibrate on',
    tasbihVibrateOff: 'Vibrate off',
    tasbihTodayStats: 'Today\'s statistics',
    tasbihTodayCount: 'Dhikr today',
    tasbihCyclesDone: 'Completed cycles',
    tasbihTotalAllTime: 'All-time total',
    tasbihCycleComplete: '🎉 Wird cycle completed! Ma sha Allah!',
    duaTitle: 'Duas — Fortress of the Muslim',
    duaSub: 'Authentic prophetic supplications for daily life with audio',
    duaSearchPlaceholder: 'Search by title, text, or translation…',
    duaCatAll: 'All',
    duaCatMorning: '🌅 Morning',
    duaCatEvening: '🌇 Evening',
    duaCatAfterPrayer: '🤲 After Prayer',
    duaCatSleep: '🌙 Sleep',
    duaCatHomeMosque: '🕌 Home & Mosque',
    duaCatDistress: '🛡️ Protection',
    duaCatFavs: '⭐ Favorites',
    duaRepetitionLeft: '{n} left',
    duaCompleted: 'Completed',
    duaBtnListen: 'Listen',
    duaBtnCopy: 'Copy',
    duaCopied: 'Dua copied to clipboard',
    duaBookmarkAdded: 'Added to Favorites ⭐',
    duaBookmarkRemoved: 'Removed from Favorites',
    duaNoFavs: 'No favorite duas yet. Click the star ⭐ on any dua card to add it here.',
    duaNoResults: 'No duas found matching your query.',
    moreTitle: 'More Services',
    moreSub: 'Islamic tools and application settings',
    backToMore: 'All Sections',
    lblCity: 'Select city:',
    allCitiesOpt: '— All cities —',
    dataExportTitle: 'Data & Schedule',
    dataExportSub: 'Export prayer timetable for the current month',
    btnExportCsv: '📥 Download CSV',
    btnPrintSchedule: '🖨 Print Schedule',
    btnPrintBtn: '🖨 Print',
    nextPrayer: 'Next Prayer',
    locAutoBtn: 'Auto-detect location (GPS)',
    gpsDetecting: '📍 Detecting location…',
    gpsSuccess: '📍 Location received via GPS',
    gpsDenied: 'Location access denied. Please grant permission in settings or set manually.',
    gpsUnavailable: 'Location service is unavailable on this device.',
    gpsTimeout: 'GPS location request timed out.',
    gpsError: 'Unable to determine GPS location. Please enter coordinates manually in Settings.',
    gpsNotSupported: 'Geolocation is not supported by your browser',
    locIpSuccess: '📍 Location estimated via IP',
    locSourceGps: 'GPS',
    locSourceIp: 'estimated via IP',
    locSourceManual: 'manual',
    locSourceDefault: 'default (Mecca)',
    compassTitle: 'Qibla Compass (Kaaba)',
    compassSub: 'The golden arrow points directly toward the Kaaba. Keep your device flat.',
    compassOff: 'Compass is off',
    compassDetecting: 'Determining heading…',
    compassNoSensor: 'Orientation sensor not available on this device',
    compassRelativeOnly: 'Absolute compass sensor not available. Use manual slider below.',
    compassCalibHint: '⚠️ Calibration required: wave your phone in a figure-8 motion away from metal.',
    compassInaccurate: 'Heading inaccurate (±{n}°). Wave phone in figure-8.',
    compassMagneticInterference: '⚠️ Magnetic interference nearby',
    compassAligned: '✅ <b>On Qibla!</b> You are facing the Kaaba',
    compassTurnRight: 'Turn device <b>right by {n}°</b>',
    compassTurnLeft: 'Turn device <b>left by {n}°</b>',
    compassTrueNorthNote: 'True North (WMM2025 declination: {decl}°)',
    compassBtnTurnOn: '🧭 Turn on compass (device sensor)',
    compassBtnTurnOff: '⏹ Turn off compass',
    compassTurnHint: 'Turn device towards the arrow',
    qiblaBearingLabel: 'Qibla Bearing:',
    qiblaHeadingLabel: 'Device Heading:',
    qiblaDeltaLabel: 'Offset (Delta):',
    qiblaDistanceLabel: 'Distance to Kaaba:',
    compassSimLabel: 'Heading simulation (0° - 360°):',
    compassSimHint: 'If orientation sensor is unavailable on computer, use the slider to check direction.',
    arTitle: 'Augmented Reality (AR Qibla)',
    arTurnOn: '📷 Start camera',
    arTurnOff: '⏹ Stop camera',
    arAligned: '✅ <b>On Qibla!</b> You are facing the Kaaba',
    arTurnRight: 'Turn right by {n}°',
    arTurnLeft: 'Turn left by {n}°',
    arSub: 'Point your smartphone camera ahead to see the Kaaba direction in the real world.',
    arBadgeTurn: 'Turn towards the arrow',
    arNotice: '📱 Camera not available. Standard compass with orientation sensor is available above.',
    prayersToday: 'Today\'s Prayers',
    statsHint: 'Check off completed prayers. Progress is saved locally.',
    completedOf: 'Completed: {c} of 5',
    weekLabel: 'Week:',
    streak: 'Streak',
    days: 'days',
    notifTitle: 'Prayer Notifications',
    notifDesc: '• 10 minutes before — reminder to perform wudu.<br>• At prayer time — alert for the prayer entrance.',
    btnNotifOn: '🔔 Enable Notifications',
    btnTest10: 'Test: 10m before',
    btnTest0: 'Test: prayer time',
    notifStatus: 'Status: checking...',
    inspireTitle: 'Daily Inspiration',
    inspireAyahBtn: 'Ayah of Day',
    inspireHadithBtn: 'Hadith of Day',
    dayOfYear: 'Day of year: {n}',
    installPwaTip: '📲 <b>Install as Mobile App (PWA):</b><br>• <b>Android Chrome:</b> menu ⋮ → "Install app" / "Add to Home screen"<br>• <b>iPhone Safari:</b> "Share" ⬆ → "Add to Home Screen"<br>• <b>Desktop:</b> install icon ⬇ in address bar',
    learnTitle: 'Prayer Guide: 5 daily prayers and wudu',
    learnSub: 'Order of obligatory (fard) prayers, rak\'ah structure, recitation rules, Arabic texts and transliteration.',
    lessonTabWudu: '💧 Wudu',
    lessonTabFajr: '🌅 Fajr (2)',
    lessonTabDhuhr: '☀️ Dhuhr (4)',
    lessonTabAsr: '🌤 Asr (4)',
    lessonTabMaghrib: '🌇 Maghrib (3)',
    lessonTabIsha: '🌙 Isha (4)',
    lessonTabTexts: '🕋 Texts & Surahs',
    calTodayBtn: 'Today',
    calSelectedDay: 'Selected Day',
    ramadanFastDay: '🌙 Ramadan Fasting Day',
    regularDay: 'Regular Day',
    hijriPrefix: 'Hijri:',
    descQuran: 'Reading, 240+ reciters, sleep timer, ambient sounds & offline cache',
    quranTitle: 'Holy Quran',
    quranSelectSurah: 'Select Surah:',
    quranSearchPlaceholder: 'Search surah (number or name)…',
    quranPlayAll: 'Play Surah',
    quranPause: 'Pause',
    quranResumePlay: 'Resume',
    quranStop: 'Stop',
    quranFont: 'Font:',
    quranTranslitToggle: 'Transliteration',
    quranTransToggle: 'Translation',
    quranHifzToggle: '🧠 Hifz',
    quranResumeTitle: '🔖 Bookmark',
    quranBtnResume: 'Read ➔',
    quranAyahNumLabel: 'Ayah {n}',
    quranAyahListen: 'Listen',
    quranBookmarkSaved: 'Ayah bookmarked',
    quranPlayingSurah: 'Playing: Surah {s}, Ayah {a}',
    quranOfflineNotice: '⚠️ Offline. Showing available offline surah.',
    quranTotalAyahs: '{n} verses',
    quranTabRead: '📖 Read',
    quranTabPlaylists: '🎧 Focus',
    quranTabReciters: '🎙️ Reciters',
    quranTabOffline: '📥 Offline',
    quranModeSurah: 'Surah',
    quranModeAyah: 'By Ayah',
    quranExitZen: 'Exit Zen',
    quranChangeReciter: 'Change',
    quranAmbientLbl: '🌿 Ambient Sound (Offline)',
    quranAmbOff: 'Off',
    quranAmbRain: '🌧 Rain',
    quranAmbWind: '🌬 Wind',
    quranAmbNight: '✨ Night',
    quranFilterAll: 'All (114)',
    quranFilterMeccan: 'Meccan',
    quranFilterMedinan: 'Medinan',
    quranFilterFav: '★ Favorites',
    quranFilterOff: '📥 Offline',
    quranPrevSurah: 'Prev',
    quranNextSurah: 'Next',
    quranBtnSaveOff: '📥 Offline',
    quranBtnSavedOff: '✅ Offline',
    quranPlaylistsTitle: 'Focus & Listening Collections',
    quranPlaylistsSub: 'Continuous thematic surah streams for study, commute, peace & sleep',
    quranFavListTitle: 'Favorite Surahs',
    quranRecitersTitle: 'Reciters Library',
    quranRecitersSub: 'Choose a reciter for streaming and offline downloads',
    quranReciterSearchPh: 'Search reciter by name…',
    quranLoadAllReciters: 'Load 240+ Global Reciters (MP3Quran)',
    quranOfflineMgrTitle: 'Quran Offline Downloads',
    quranBtnDlAllTexts: 'Download full Quran text (114 surahs, 3 langs)',
    quranBtnDlJuzAmma: 'Juz Amma (78–114)',
    quranBtnDlPopular: 'Selected Surahs',
    quranCancel: 'Cancel',
    quranOfflineDownloadedList: 'Downloaded Audio & Surahs',
    quranBtnClearCache: '🗑 Clear',
    tabProphets: 'Prophets',
    descProphets: 'Stories of all 25 Quranic Prophets with lessons and surahs',
    prophetsTitle: 'Stories of the Prophets in the Quran',
    prophetsSub: 'Biographies of the 25 Prophets (peace be upon them), lessons of faith, and direct Quranic surah links',
    prophetsSearchPh: 'Search prophet (name, nation, surah)…',
    prophetsFilterAll: 'All (25)',
    prophetsFilterUlul: '⭐ Ulul-Azm (5)',
    prophetsFilterUnread: 'Unread',
    descMosques: 'Find nearby mosques on OSM map with distances',
    descNames: 'Name of the day, dhikr counter and learning quiz',
    descQada: 'Tracker and calculator for missed prayers',
    descSettings: 'City, school, calculation method, theme and language',
    mosquesSearchLabel: 'Search Mosques',
    mosquesTitle: 'Nearby Mosques (up to 25 km)',
    btnFind: '🔍 Find',
    mosquesStatusInit: 'Tap "Find" to search for mosques around current coordinates.',
    mosquesListLabel: 'Mosque List',
    mosquesListEmpty: 'List will appear after search…',
    mosquesSearching: '🔍 Searching mosques via Overpass API (25 km)…',
    mosquesFound: '✅ Found nearby mosques: {n}',
    mosquesFallbackNotice: '⚠️ Showing known mosque landmarks (offline):',
    routeLink: 'Get Directions ↗',
    youAreHere: 'You are here',
    nameDayLabelToday: 'Name of the Day',
    nameDayLabelSelected: 'Selected Name',
    nameNumOf: '#{n} of 99',
    dhikrTitle: 'Dhikr: Reciting Name',
    dhikrGoal: 'goal: 99 times',
    btnDhikrReset: 'Reset',
    quizTitle: 'Learning Mode',
    quizSub: 'Guess the meaning from Arabic script',
    quizScoreLabel: 'Score:',
    btnQuizReset: 'Reset',
    allNamesTitle: 'All 99 Names',
    allNamesSub: 'Tap to view in day card',
    qadaTitle: 'Missed Prayers (Qada)',
    qadaSub: 'Track fulfilled prayers — the counter shows remaining debts.',
    qadaLeftToRepay: 'Remaining to repay: {n}',
    qadaNoDebt: 'No prayer debts — Alhamdulillah!',
    qadaCalcTitle: 'Qada Calculator',
    qadaCalcSub: 'Calculate prayer debt for missed period.',
    qadaFromLabel: 'From date (start):',
    qadaToLabel: 'To date (end):',
    btnQadaCalc: 'Calculate',
    btnQadaAdd: '➕ Add to Counter',
    qadaGuideTitle: 'How to Repay',
    qadaGuideContent: '• Qada is performed like regular prayer at any permissible time.<br>• Convenient order: pray one missed prayer after each obligatory prayer.<br>• Recommended sequence: Fajr → Dhuhr → Asr → Maghrib → Isha.',
    settingsTitle: 'Location & Calculation Method',
    lblTheme: 'Theme:',
    themeGold: 'Gold',
    themeGreen: 'Emerald',
    themeMono: 'Monochrome',
    lblLat: 'Latitude:',
    lblLon: 'Longitude:',
    lblMethod: 'Calculation method:',
    lblSchool: 'Asr school (Juristic):',
    schoolHanafi: '1: Hanafi (shadow x2) — standard in CIS',
    schoolShafi: '0: Shafi / standard (shadow x1)',
    lblSound: 'Prayer sound alert:',
    soundAdhan: '🕌 Melodic Adhan chime',
    soundBeep: '🔔 Short beep',
    soundOff: '🔇 Mute (Off)',
    lblSoundVolume: 'Alert volume:',
    lblRespectDnd: 'Do Not Disturb (DND)',
    subRespectDnd: 'Mute sound during Do Not Disturb & Silent mode',
    soundToastOff: 'Prayer sound muted 🔇',
    saveSettings: 'Save and update schedule',
    settingsNote: 'Coordinates are saved locally. Time calculations use the reliable Aladhan API.',
    footerText: 'Namaz PWA • Time: Aladhan API • Kaaba: 21.4225° N, 39.8262° E • Check times with your local mosque',
    lblLang: 'Language:',
    remaining: 'Remaining',
    hours: 'h',
    mins: 'm',
    secs: 's',
    at: 'at',
    badgeNext: 'next',
    panelOn: 'Panel in shade: ON',
    panelOff: 'Panel in shade: OFF',
    btnTest: 'Test',
    notifPrepTitle: 'Prayer reminder ⏳',
    notifPrepBody: '10 minutes left until {p}. Make wudu.',
    notifNowTitle: 'Prayer time 🕌',
    notifNowBody: 'It is time for {p} prayer',
    prayers: {
      Fajr: 'Fajr 🌅',
      Sunrise: 'Sunrise ☀️',
      Dhuhr: 'Dhuhr ☀️',
      Asr: 'Asr 🌤',
      Maghrib: 'Maghrib 🌇',
      Isha: 'Isha 🌙'
    },
    prayersShort: {
      Fajr: 'Fajr',
      Sunrise: 'Sunrise',
      Dhuhr: 'Dhuhr',
      Asr: 'Asr',
      Maghrib: 'Maghrib',
      Isha: 'Isha'
    },
    qadaDaysCount: 'Days: <b>{n}</b>',
    qadaTotalMissed: 'Total missed: <b>{n}</b>',
    qadaAddedSuccess: '✔ Added to counter',
    offlineTag: 'Offline',
    quizCorrect: '✅ Correct!',
    quizIncorrect: '❌ Incorrect.',
    kmUnit: 'km',
    inspireAyahLabel: 'Ayah',
    inspireHadithLabel: 'Hadith',
    inspireOf: 'of',
    inspireDay: 'day'
  }
};

let currentLang = store.get('app_lang') || store.get('lang') || 'ru';

function getPrayerName(k, lang = currentLang) {
  return (I18N[lang] && I18N[lang].prayers && I18N[lang].prayers[k]) || PRAYERS_RU[k] || k;
}

function getPrayerShortName(k, lang = currentLang) {
  return (I18N[lang] && I18N[lang].prayersShort && I18N[lang].prayersShort[k]) || (getPrayerName(k, lang).split(' ')[0]) || k;
}

function renderLessonTabs() {
  const dict = I18N[currentLang] || I18N.ru;
  const tabDefs = {
    wudu: dict.lessonTabWudu || '💧 Вуду',
    fajr: dict.lessonTabFajr || '🌅 Фаджр (2)',
    dhuhr: dict.lessonTabDhuhr || '☀️ Зухр (4)',
    asr: dict.lessonTabAsr || '🌤 Аср (4)',
    maghrib: dict.lessonTabMaghrib || '🌇 Магриб (3)',
    isha: dict.lessonTabIsha || '🌙 Иша (4)',
    texts: dict.lessonTabTexts || '🕋 Тексты и суры'
  };
  document.querySelectorAll('#lessonTabs button').forEach(b => {
    const key = b.dataset.l;
    if (tabDefs[key]) b.textContent = tabDefs[key];
  });
}

function setAppLang(lang) {
  if (!I18N[lang]) lang = 'ru';
  currentLang = lang;
  store.set('app_lang', lang);
  store.set('lang', lang);

  ['Ru', 'Tt', 'En'].forEach(l => {
    const b1 = document.getElementById('btnLang' + l);
    if (b1) b1.classList.toggle('active', l.toLowerCase() === lang);
    const b2 = document.getElementById('btnSetLang' + l);
    if (b2) b2.classList.toggle('active', l.toLowerCase() === lang);
  });

  const dict = I18N[lang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const k = el.getAttribute('data-i18n');
    if (dict && dict[k] !== undefined) {
      if (typeof dict[k] === 'string' && dict[k].includes('<')) {
        el.innerHTML = dict[k];
      } else {
        el.textContent = dict[k];
      }
    }
  });

  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const k = el.getAttribute('data-i18n-title');
    if (dict && dict[k] !== undefined) el.setAttribute('title', dict[k]);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const k = el.getAttribute('data-i18n-placeholder');
    if (dict && dict[k] !== undefined) el.setAttribute('placeholder', dict[k]);
  });

  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    const k = el.getAttribute('data-i18n-aria');
    if (dict && dict[k] !== undefined) el.setAttribute('aria-label', dict[k]);
  });

  const hijriEl = document.getElementById('hijriTag');
  if (hijriEl) {
    const now = new Date();
    const hDate = (typeof getHijriDate === 'function') ? getHijriDate(now) : { day: 1, month: 1, year: 1448 };
    const loc = (typeof CAL_LOCALES !== 'undefined' && (CAL_LOCALES[lang] || CAL_LOCALES.ru)) || null;
    const hMonth = (loc && loc.hijriMonths && loc.hijriMonths[hDate.month]) ? loc.hijriMonths[hDate.month] : hDate.month;
    const hSuffix = (loc && loc.yearSuffix) ? loc.yearSuffix : 'AH';
    hijriEl.textContent = `${dict.hijriPrefix || 'Хиджра:'} ${hDate.day} ${hMonth} ${hDate.year} ${hSuffix}`;
  }

  if (typeof updateLocInfoDisplay === 'function') updateLocInfoDisplay();
  if (typeof renderCompass === 'function') renderCompass();
  if (nextPrayer) calcNext();
  if (timings) renderPrayerList();
  if (typeof renderPrayerStats === 'function') renderPrayerStats();
  if (typeof renderLessonTabs === 'function') renderLessonTabs();
  if (typeof renderName === 'function') renderName();
  if (typeof renderQuizScore === 'function') renderQuizScore();
  if (typeof renderQada === 'function') renderQada();
  if (typeof renderQadaPicks === 'function') renderQadaPicks();
  if (typeof renderPanelBtn === 'function') renderPanelBtn();
  if (typeof renderDailyInspiration === 'function') renderDailyInspiration();
  if (typeof renderHijriCalendar === 'function') {
    try {
      renderHijriCalendar(calYear, calMonth);
    } catch (e) {
      console.error('Ошибка календаря:', e);
    }
  }
  if (typeof isQuranReady !== 'undefined' && isQuranReady && typeof renderQuranReader === 'function') renderQuranReader();
  if (typeof isQuranReady !== 'undefined' && isQuranReady && typeof checkQuranResume === 'function') checkQuranResume();
  if (typeof isQuranReady !== 'undefined' && isQuranReady && typeof renderRecitersList === 'function') renderRecitersList();
  if (typeof isQuranReady !== 'undefined' && isQuranReady && typeof renderQuranPlaylists === 'function') renderQuranPlaylists();
  if (typeof isProphetsReady !== 'undefined' && isProphetsReady && typeof refreshProphetsLang === 'function') refreshProphetsLang();
  if (typeof syncNativeLocation === 'function') syncNativeLocation();
  if (typeof isTasbihReady !== 'undefined' && isTasbihReady && typeof renderTasbih === 'function') renderTasbih();
  if (typeof isDuaReady !== 'undefined' && isDuaReady && typeof renderDuaHub === 'function') renderDuaHub();
}

function fmtTime(d) {
  return d.toTimeString().slice(0, 5);
}

function todayStr(offsetDays = 0) {
  const d = new Date();
  if (offsetDays !== 0) d.setDate(d.getDate() + offsetDays);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

function cleanPrayerTime(timeStr) {
  if (!timeStr) return '--:--';
  const m = String(timeStr).match(/(\d{1,2}):(\d{2})/);
  if (!m) return String(timeStr).slice(0, 5);
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

// ==========================================
// 3. ЗАГРУЗКА РАСПИСАНИЯ (ALADHAN API + ОФЛАЙН-ФОЛЛБЭК)
// ==========================================
async function loadTimings() {
  updateLocInfoDisplay();

  // Показываем дату и Хиджру сразу локально, не дожидаясь ответа сети
  const now = new Date();
  const dStr = todayStr();
  timingsDay = dStr;
  const hDate = (typeof getHijriDate === 'function') ? getHijriDate(now) : { day: 1, month: 1, year: 1448 };
  const loc = (typeof CAL_LOCALES !== 'undefined' && (CAL_LOCALES[currentLang] || CAL_LOCALES.ru)) || null;
  const hMonth = (loc && loc.hijriMonths && loc.hijriMonths[hDate.month]) ? loc.hijriMonths[hDate.month] : hDate.month;
  const hSuffix = (loc && loc.yearSuffix) ? loc.yearSuffix : 'AH';

  const dict = I18N[currentLang] || I18N.ru;
  const gregEl = document.getElementById('gregDate');
  const hijriEl = document.getElementById('hijriTag');
  if (gregEl && (!gregEl.textContent || gregEl.textContent.includes('Загрузка'))) {
    gregEl.textContent = dStr;
  }
  if (hijriEl && (!hijriEl.textContent || hijriEl.textContent.includes('...'))) {
    hijriEl.textContent = `${dict.hijriPrefix || 'Хиджра:'} ${hDate.day} ${hMonth} ${hDate.year} ${hSuffix}`;
  }

  // Мгновенный рендер расписания на старте (0 мс) до любых сетевых запросов
  calcNext();
  renderPrayerList();
  updateQiblaInfo();
  if (!timings && typeof calcOfflinePrayerTimes === 'function') {
    const off = calcOfflinePrayerTimes(S.lat, S.lon, now, parseInt(S.method, 10), parseInt(S.school, 10));
    timings = {
      Fajr: off.Fajr,
      Sunrise: off.Sunrise,
      Dhuhr: off.Dhuhr,
      Asr: off.Asr,
      Maghrib: off.Maghrib,
      Isha: off.Isha
    };
    calcNext();
    renderPrayerList();
    updateQiblaInfo();
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const url = `https://api.aladhan.com/v1/timings/${todayStr()}?latitude=${S.lat}&longitude=${S.lon}&method=${apiMethodNumber(S.method)}&school=${S.school}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.code !== 200 || !data.data || !data.data.timings) {
      throw new Error((data && (data.data || data.status)) || 'Invalid API timings payload');
    }

    const raw = data.data.timings;
    const clean = {};
    for (const k in raw) {
      clean[k] = cleanPrayerTime(raw[k]);
    }
    timings = clean;
    timingsDate = data.data.date;

    // Отображение дат
    if (gregEl) document.getElementById('gregDate').textContent = `${timingsDate.gregorian.date} (${timingsDate.gregorian.weekday.en})`;
    if (hijriEl) document.getElementById('hijriTag').textContent = `${dict.hijriPrefix || 'Хиджра:'} ${timingsDate.hijri.day} ${hMonth} ${timingsDate.hijri.year} ${hSuffix}`;

    calcNext();
    renderPrayerList();
    updateQiblaInfo();
    updateLocInfoDisplay();
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn('Ошибка загрузки Aladhan API, переключение на офлайн-расчёт:', err);
    updateLocInfoDisplay();
    try {
      if (typeof calcOfflinePrayerTimes === 'function') {
        const off = calcOfflinePrayerTimes(S.lat, S.lon, new Date(), parseInt(S.method, 10), parseInt(S.school, 10));
        timings = {
          Fajr: off.Fajr,
          Sunrise: off.Sunrise,
          Dhuhr: off.Dhuhr,
          Asr: off.Asr,
          Maghrib: off.Maghrib,
          Isha: off.Isha
        };
        const hDateOff = (typeof getHijriDate === 'function') ? getHijriDate(new Date()) : { day: 1, month: 1, year: 1448 };
        if (gregEl) gregEl.textContent = `${todayStr()} (${dict.offlineTag || 'Офлайн'})`;
        if (hijriEl) hijriEl.textContent = `${dict.hijriPrefix || 'Хиджра:'} ${hDateOff.day} ${hMonth} ${hDateOff.year} ${hSuffix}`;
        calcNext();
        renderPrayerList();
        updateQiblaInfo();
      }
    } catch(e2) {
      console.error('Ошибка офлайн расчёта:', e2);
      const locInfoEl = document.getElementById('locInfo');
      if (locInfoEl) locInfoEl.textContent = '⚠️ Не удалось связаться с Aladhan API. Проверьте интернет.';
    }
  }
}

function parsePrayerDate(timeStr, dayOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  if (!timeStr) return d;
  const m = String(timeStr).match(/(\d{1,2}):(\d{2})/);
  if (m) {
    d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), 0, 0);
  }
  return d;
}

function calcNext() {
  if (!timings) return;
  const now = new Date();
  let found = null;

  for (const k of ORDER) {
    if (k === 'Sunrise') continue; // Восход не является молитвой
    const d = parsePrayerDate(timings[k]);
    if (d > now) {
      found = { key: k, date: d };
      break;
    }
  }

  // Если все молитвы сегодня прошли — следующий завтрашний Фаджр
  if (!found) {
    const d = parsePrayerDate(timings['Fajr'], 1);
    found = { key: 'Fajr', date: d };
  }

  nextPrayer = found;
  const langObj = I18N[currentLang] || I18N.ru;
  document.getElementById('nextName').textContent = getPrayerName(found.key);
  document.getElementById('nextTime').textContent = `${langObj.at ? langObj.at + ' ' : ''}${fmtTime(found.date)}`;
}

function renderPrayerList() {
  const box = document.getElementById('prayerList');
  if (!timings) return;
  box.innerHTML = '';
  const langObj = I18N[currentLang] || I18N.ru;

  for (const k of ORDER) {
    const isNext = nextPrayer && nextPrayer.key === k;
    const row = document.createElement('div');
    row.className = 'prayer-row' + (isNext ? ' next-hl' : '');
    row.innerHTML = `
      <span>
        ${getPrayerName(k)}
        ${isNext ? `<span class="badge">${langObj.badgeNext}</span>` : ''}
      </span>
      <span class="t">${cleanPrayerTime(timings[k])}</span>
    `;
    box.appendChild(row);
  }
}

// ==========================================
// 4. ТАЙМЕР ОБРАТНОГО ОТСЧЁТА И УВЕДОМЛЕНИЯ
// ==========================================
setInterval(() => {
  // Смена суток: пересчитываем расписание (офлайн мгновенно + уточнение по API)
  if (timingsDay !== todayStr()) { loadTimings(); return; }
  if (!nextPrayer) return;
  const now = new Date();
  let diff = nextPrayer.date - now;

  const pNames = (currentLang === 'tt') ? PRAYERS_TT : (currentLang === 'en' ? PRAYERS_EN : PRAYERS_RU);

  if (diff <= 0) {
    checkNotifications(0);
    calcNext();
    renderPrayerList();
    return;
  }

  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);

  const langObj = I18N[currentLang] || I18N.ru;
  document.getElementById('countdown').textContent =
    `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  document.getElementById('nextSub').textContent = `${langObj.remaining}: ${h} ${langObj.hours} ${m} ${langObj.mins} ${s} ${langObj.secs}`;
  const tbEl = document.getElementById('tbText');
  if (tbEl && nextPrayer) tbEl.textContent = `${pNames[nextPrayer.key] || nextPrayer.name} ${nextPrayer.date.toTimeString().slice(0, 5)} · −${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  if (window.NamazDesktop && window.NamazDesktop.updateTray && (s === 0 || typeof _lastTraySent === 'undefined' || now - _lastTraySent > 25000)) {
    window._lastTraySent = now;
    const cdText = `${h > 0 ? h + ' ' + (langObj.hours || 'ч') + ' ' : ''}${m} ${langObj.mins || 'мин'}`;
    window.NamazDesktop.updateTray({
      nextKey: nextPrayer.key,
      nextName: pNames[nextPrayer.key] || nextPrayer.name,
      nextTime: nextPrayer.date.toTimeString().slice(0, 5),
      countdownText: cdText,
      times: timings,
      labels: pNames
    });
  }

  checkNotifications(diff);
}, 1000);

let _sharedAudioCtx = null;
function getAudioContext() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!_sharedAudioCtx || _sharedAudioCtx.state === 'closed') {
      _sharedAudioCtx = new AudioCtx();
    }
    if (_sharedAudioCtx.state === 'suspended') {
      _sharedAudioCtx.resume().catch(() => {});
    }
    return _sharedAudioCtx;
  } catch (e) {
    return null;
  }
}

function unlockAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}
['pointerdown', 'touchstart', 'keydown'].forEach(evt => {
  window.addEventListener(evt, unlockAudio, { once: true, passive: true });
});

function playBeep(volumeScale = 0.8) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.3);

    const peak = 0.25 * volumeScale;
    gain.gain.setValueAtTime(peak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.7);
  } catch (e) {
    console.warn('AudioContext beep error:', e);
  }
}

function playAdhanSound(mode = S.soundMode || 'adhan', force = false) {
  if (mode === 'off') return;
  if (!force && window.NamazHost && window.NamazHost.canPlaySound) {
    try {
      if (!window.NamazHost.canPlaySound()) return;
    } catch (e) {}
  }
  const volumePercent = (typeof S.soundVolume === 'number') ? S.soundVolume : 80;
  if (volumePercent <= 0) return;
  const volumeScale = Math.max(0.05, Math.min(1.0, volumePercent / 100));

  if (mode === 'beep') {
    playBeep(volumeScale);
    return;
  }
  try {
    const ctx = getAudioContext();
    if (!ctx) { playBeep(volumeScale); return; }

    const notes = [
      { f: 523.25, dur: 0.65, delay: 0.0 },
      { f: 392.00, dur: 0.65, delay: 0.65 },
      { f: 440.00, dur: 0.65, delay: 1.30 },
      { f: 349.23, dur: 0.95, delay: 1.95 }
    ];

    notes.forEach(({ f, dur, delay }) => {
      const startTime = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const oscHarmonic = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, startTime);

      oscHarmonic.type = 'sine';
      oscHarmonic.frequency.setValueAtTime(f * 2, startTime);

      const peak = 0.32 * volumeScale;
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      osc.connect(gain);
      oscHarmonic.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      oscHarmonic.start(startTime);
      osc.stop(startTime + dur);
      oscHarmonic.stop(startTime + dur);
    });
  } catch (e) {
    console.warn('playAdhanSound error:', e);
    playBeep(volumeScale);
  }
}

function triggerNotification(title, body, soundMode = S.soundMode || 'adhan') {
  playAdhanSound(soundMode);
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: 'icon-192.png' });
    } catch (e) {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then(reg => reg.showNotification(title, { body, icon: 'icon-192.png' }));
      }
    }
  }
}

function checkNotifications(diffMs) {
  if (!nextPrayer) return;
  const dayKey = todayStr();
  const k10 = `n10_${nextPrayer.key}_${dayKey}`;
  const k0 = `n0_${nextPrayer.key}_${dayKey}`;
  const langObj = I18N[currentLang] || I18N.ru;
  const pName = getPrayerName(nextPrayer.key, currentLang);

  // 10 минут до намаза (между 10:00 и 09:40)
  if (S.notif10 && diffMs <= 10 * 60 * 1000 && diffMs > 9 * 60 * 1000 && !store.get(k10)) {
    store.set(k10, '1');
    const title = langObj.notifPrepTitle || 'Подготовка к молитве ⏳';
    const body = (langObj.notifPrepBody || 'Осталось 10 минут до {p}. Совершите омовение (вуду).').replace('{p}', pName);
    triggerNotification(title, body, S.soundMode || 'adhan');
  }

  // 00:00 - наступление времени намаза
  if (S.notif0 && diffMs <= 1000 && !store.get(k0)) {
    store.set(k0, '1');
    const title = langObj.notifNowTitle || 'Время намаза 🕌';
    const body = (langObj.notifNowBody || 'Наступило время молитвы: {p}').replace('{p}', pName);
    triggerNotification(title, body, S.soundMode || 'adhan');
  }
}

document.getElementById('btnNotif').onclick = async () => {
  if (!('Notification' in window)) {
    showToast('Ваш браузер не поддерживает уведомления', 'error');
    return;
  }
  const p = await Notification.requestPermission();
  updateNotifStatus();
  if (p === 'granted') {
    triggerNotification('Уведомления включены ✅', 'Мы напомним о молитве за 10 минут и в начале времени.');
  }
};

function updateNotifStatus() {
  const el = document.getElementById('notifStatus');
  if (!('Notification' in window)) {
    el.textContent = 'Статус: не поддерживается браузером';
    return;
  }
  const p = Notification.permission;
  if (p === 'granted') {
    el.innerHTML = '<span style="color:#4ade80;">✅ Уведомления включены</span> (держите вкладку открытой или используйте как PWA)';
  } else if (p === 'denied') {
    el.innerHTML = '<span style="color:#ef4444;">❌ Заблокированы в настройках браузера</span>';
  } else {
    el.textContent = 'Статус: разрешение ещё не предоставлено';
  }
}
updateNotifStatus();

// Плашка намаза в шторке уведомлений (только в нативном Android-приложении)
function renderPanelBtn() {
  const btn = document.getElementById('btnPanel');
  if (!btn) return;
  let on = false;
  try { on = !!window.NamazHost.getPanel(); } catch (e) {}
  const dict = I18N[currentLang] || I18N.ru;
  btn.textContent = '📌 ' + (on ? dict.panelOn : dict.panelOff);
}
(function initPanelRow() {
  if (!window.NamazHost || !window.NamazHost.getPanel) return;
  const row = document.getElementById('panelRow');
  if (row) row.style.display = '';
  const btn = document.getElementById('btnPanel');
  if (btn) btn.onclick = () => {
    let on = false;
    try { on = !!window.NamazHost.getPanel(); } catch (e) {}
    try { window.NamazHost.setPanel(!on); } catch (e) {}
    renderPanelBtn();
  };
  renderPanelBtn();
})();

document.getElementById('btnTest10').onclick = () => {
  const dict = I18N[currentLang] || I18N.ru;
  const pName = (nextPrayer && getPrayerName(nextPrayer.key)) || getPrayerName('Fajr');
  triggerNotification(
    dict.notifPrepTitle || 'Подготовка к молитве ⏳',
    (dict.notifPrepBody || 'Осталось 10 минут до {p}. Совершите омовение (вуду).').replace('{p}', pName)
  );
};
document.getElementById('btnTest0').onclick = () => {
  const dict = I18N[currentLang] || I18N.ru;
  const pName = (nextPrayer && getPrayerName(nextPrayer.key)) || getPrayerName('Fajr');
  triggerNotification(
    dict.notifNowTitle || 'Время намаза 🕌',
    (dict.notifNowBody || 'Наступило время молитвы: {p}').replace('{p}', pName)
  );
};

// ==========================================
// ==========================================
// 5. ГЕОЛОКАЦИЯ И НАСТРОЙКИ
// ==========================================
function syncNativeLocation() {
  try {
    if (window.NamazHost) {
      if (window.NamazHost.syncSettings) {
        try {
          window.NamazHost.syncSettings(
            S.lat, S.lon, parseInt(S.method, 10), parseInt(S.school, 10), currentLang || 'ru',
            S.soundMode || 'adhan', typeof S.soundVolume === 'number' ? S.soundVolume : 80, S.respectDnd !== false
          );
        } catch (_) {
          window.NamazHost.syncSettings(S.lat, S.lon, parseInt(S.method, 10), parseInt(S.school, 10), currentLang || 'ru');
        }
      } else if (window.NamazHost.setLocation) {
        window.NamazHost.setLocation(S.lat, S.lon);
      }
    }
  } catch (e) {}
  try {
    if (window.NamazDesktop && window.NamazDesktop.syncConfig) {
      window.NamazDesktop.syncConfig({
        latitude: S.lat,
        longitude: S.lon,
        method: parseInt(S.method, 10),
        school: parseInt(S.school, 10),
        lang: currentLang || 'ru',
        place: store.get('city_name') || 'Мекка',
        theme: store.get('app_theme') || 'gold',
        showCountdown: true,
        showSeconds: true,
        startup: true
      });
    }
  } catch (e) {}
}

function syncNativeSound() {
  try {
    if (window.NamazHost && window.NamazHost.syncSound) {
      window.NamazHost.syncSound(
        S.soundMode || 'adhan',
        typeof S.soundVolume === 'number' ? S.soundVolume : 80,
        S.respectDnd !== false
      );
    }
  } catch (e) {}
}

function formatLocationInfo() {
  const dict = I18N[currentLang] || I18N.ru;
  const latStr = S.lat.toFixed(4);
  const lonStr = S.lon.toFixed(4);
  let srcStr = dict.locSourceDefault || 'по умолчанию (Мекка)';
  if (S.locSource === 'gps') {
    srcStr = dict.locSourceGps || 'GPS';
  } else if (S.locSource === 'ip') {
    srcStr = dict.locSourceIp || 'примерно по IP';
  } else if (S.locSource === 'manual') {
    srcStr = dict.locSourceManual || 'вручную';
  }
  let accStr = '';
  if (S.acc && S.locSource === 'gps') {
    const accM = Math.round(S.acc);
    accStr = ` · ±${accM} м`;
  }
  return `📍 ${latStr}, ${lonStr}${accStr} · ${srcStr}`;
}

function updateLocInfoDisplay() {
  const locEl = document.getElementById('locInfo');
  if (locEl) locEl.textContent = formatLocationInfo();
}

function saveLocationFix(lat, lon, acc, source) {
  const parsedLat = typeof lat === 'number' ? lat : parseFloat(String(lat).replace(',', '.'));
  const parsedLon = typeof lon === 'number' ? lon : parseFloat(String(lon).replace(',', '.'));
  if (!isNaN(parsedLat)) S.lat = parsedLat;
  if (!isNaN(parsedLon)) S.lon = parsedLon;
  S.acc = (acc !== null && acc !== undefined && !isNaN(acc)) ? acc : null;
  S.locSource = source;
  S.locTime = Date.now();
  store.set('lat', S.lat);
  store.set('lon', S.lon);
  if (S.acc !== null) store.set('loc_acc', S.acc);
  else try { window['localStorage'].removeItem('loc_acc'); } catch (e) {}
  store.set('loc_source', S.locSource);
  store.set('loc_time', S.locTime);

  const inLat = document.getElementById('inLat');
  const inLon = document.getElementById('inLon');
  if (inLat) inLat.value = S.lat.toFixed(4);
  if (inLon) inLon.value = S.lon.toFixed(4);

  updateLocInfoDisplay();
  syncNativeLocation();
  loadTimings();
}

function getBestLocation(options = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject({ code: 2, message: 'Geolocation not supported' });
    }

    let watchId = null;
    let timer = null;
    let bestFix = null;
    let fixCount = 0;
    const maxFixes = 3;
    const targetAccuracy = 50; // meters target
    const timeoutMs = options.timeout || 12000;

    function cleanup() {
      if (watchId !== null) {
        try { navigator.geolocation.clearWatch(watchId); } catch (e) {}
        watchId = null;
      }
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    }

    function finish(fix, lastErr) {
      cleanup();
      if (fix && fix.coords) {
        resolve({
          lat: fix.coords.latitude,
          lon: fix.coords.longitude,
          accuracy: fix.coords.accuracy,
          source: 'gps'
        });
      } else if (lastErr) {
        reject(lastErr);
      } else {
        reject({ code: 3, message: 'Timeout acquiring GPS coordinates' });
      }
    }

    timer = setTimeout(() => {
      finish(bestFix, bestFix ? null : { code: 3, message: 'Timeout' });
    }, timeoutMs);

    try {
      watchId = navigator.geolocation.watchPosition(
        pos => {
          if (!pos || !pos.coords) return;
          fixCount++;
          const acc = pos.coords.accuracy || 9999;
          if (!bestFix || acc < (bestFix.coords.accuracy || 9999)) {
            bestFix = pos;
          }
          if (acc <= targetAccuracy || fixCount >= maxFixes) {
            finish(bestFix, null);
          }
        },
        err => {
          if (err && err.code === 1) { // PERMISSION_DENIED
            finish(null, { code: 1, message: 'Permission denied' });
          } else if (bestFix) {
            finish(bestFix, null);
          } else if (fixCount === 0 && err && err.code === 2) {
            finish(null, { code: 2, message: 'Position unavailable' });
          }
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs }
      );
    } catch (e) {
      cleanup();
      reject({ code: 2, message: e.message || 'Geolocation error' });
    }
  });
}

async function getLocationByIp() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://ipwho.is/', { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && data.success && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
      return {
        lat: data.latitude,
        lon: data.longitude,
        accuracy: null,
        source: 'ip'
      };
    }
    throw new Error('Invalid IP geo response');
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function requestLocation() {
  const btn = document.getElementById('btnGeo');
  const dict = I18N[currentLang] || I18N.ru;
  const locEl = document.getElementById('locInfo');

  if (btn) {
    btn.disabled = true;
    btn.textContent = dict.gpsDetecting || '📍 Определение…';
  }
  if (locEl) locEl.textContent = dict.gpsDetecting || '📍 Определение положения…';

  try {
    const fix = await getBestLocation({ timeout: 12000 });
    saveLocationFix(fix.lat, fix.lon, fix.accuracy, 'gps');
    const accM = Math.round(fix.accuracy || 0);
    showToast(`${dict.gpsSuccess || '📍 Координаты получены по GPS'}${accM ? ` (±${accM} м)` : ''}`);
  } catch (err) {
    console.warn('GPS location failed (code ' + (err && err.code) + '):', err && err.message);
    if (err && err.code === 1) {
      showToast(dict.gpsDenied || 'Доступ к геолокации запрещён. Введите координаты вручную в Настройках.', 'error');
      updateLocInfoDisplay();
    } else {
      // Position unavailable (2) or timeout (3): try IP fallback
      try {
        const ipFix = await getLocationByIp();
        saveLocationFix(ipFix.lat, ipFix.lon, null, 'ip');
        showToast(dict.locIpSuccess || '📍 Координаты определены примерно по IP');
      } catch (ipErr) {
        console.warn('IP fallback failed:', ipErr && ipErr.message);
        showToast(dict.gpsError || 'Не удалось определить положение по GPS. Введите координаты вручную в Настройках.', 'error');
        updateLocInfoDisplay();
      }
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '📍 GPS';
    }
  }
}

document.getElementById('btnGeo').onclick = requestLocation;

function setCity(lat, lon, name) {
  store.set('city_name', name);
  saveLocationFix(lat, lon, null, 'manual');
  showToast(`Город установлен: ${name}`);
}

document.getElementById('inLat').value = S.lat.toFixed(4);
document.getElementById('inLon').value = S.lon.toFixed(4);
document.getElementById('inMethod').value = S.method;
document.getElementById('inSchool').value = S.school;
const inSoundEl = document.getElementById('inSound');
const inVolumeEl = document.getElementById('inSoundVolume');
const volumeValEl = document.getElementById('soundVolumeVal');
const volumeWrapEl = document.getElementById('soundVolumeWrap');
const inRespectDndEl = document.getElementById('inRespectDnd');

function updateSoundUIState() {
  const mode = inSoundEl ? inSoundEl.value : (S.soundMode || 'adhan');
  if (volumeWrapEl) {
    if (mode === 'off') {
      volumeWrapEl.style.opacity = '0.35';
      volumeWrapEl.style.pointerEvents = 'none';
    } else {
      volumeWrapEl.style.opacity = '1';
      volumeWrapEl.style.pointerEvents = 'auto';
    }
  }
}

if (inSoundEl) {
  inSoundEl.value = S.soundMode || 'adhan';
  inSoundEl.onchange = () => {
    S.soundMode = inSoundEl.value;
    store.set('sound_mode', S.soundMode);
    updateSoundUIState();
    syncNativeSound();
    if (S.soundMode === 'off') {
      const dict = I18N[currentLang] || I18N.ru;
      showToast(dict.soundToastOff || 'Звук намаза выключен 🔇');
    }
  };
}

if (inVolumeEl) {
  inVolumeEl.value = typeof S.soundVolume === 'number' ? S.soundVolume : 80;
  if (volumeValEl) volumeValEl.textContent = `${inVolumeEl.value}%`;
  inVolumeEl.oninput = () => {
    const v = parseInt(inVolumeEl.value, 10);
    if (volumeValEl) volumeValEl.textContent = `${v}%`;
    S.soundVolume = v;
    store.set('sound_volume', v);
    syncNativeSound();
  };
}

if (inRespectDndEl) {
  inRespectDndEl.checked = S.respectDnd !== false;
  inRespectDndEl.onchange = () => {
    S.respectDnd = inRespectDndEl.checked;
    store.set('respect_dnd', S.respectDnd ? 'on' : 'off');
    syncNativeSound();
  };
}
updateSoundUIState();

const btnTestSound = document.getElementById('btnTestSound');
if (btnTestSound) {
  btnTestSound.onclick = () => {
    const mode = (inSoundEl && inSoundEl.value) || 'adhan';
    if (mode === 'off') {
      const dict = I18N[currentLang] || I18N.ru;
      showToast(dict.soundToastOff || 'Звук намаза выключен 🔇');
      return;
    }
    playAdhanSound(mode, true);
  };
}

document.getElementById('btnSave').onclick = () => {
  const latVal = parseFloat(String(document.getElementById('inLat').value).replace(',', '.'));
  const lonVal = parseFloat(String(document.getElementById('inLon').value).replace(',', '.'));
  if (isNaN(latVal) || isNaN(lonVal)) {
    showToast('Введите корректные числовые координаты широты и долготы', 'error');
    return;
  }
  S.method = document.getElementById('inMethod').value;
  S.school = document.getElementById('inSchool').value;
  store.set('method', S.method);
  store.set('school', S.school);

  if (inSoundEl) {
    S.soundMode = inSoundEl.value;
    store.set('sound_mode', S.soundMode);
  }
  if (inVolumeEl) {
    S.soundVolume = parseInt(inVolumeEl.value, 10);
    store.set('sound_volume', S.soundVolume);
  }
  if (inRespectDndEl) {
    S.respectDnd = inRespectDndEl.checked;
    store.set('respect_dnd', S.respectDnd ? 'on' : 'off');
  }

  syncNativeSound();
  saveLocationFix(latVal, lonVal, null, 'manual');
  showToast('Настройки сохранены и расписание обновлено!');
};

// ==========================================
// 6. КИБЛА И КОМПАС (WMM2025 + TILT-COMPENSATION)
// ==========================================
const KAABA = { lat: 21.422487, lon: 39.826206 };

function toRad(deg) { return deg * Math.PI / 180; }
function toDeg(rad) { return rad * 180 / Math.PI; }

function calcQiblaBearing(lat, lon) {
  const dLon = toRad(KAABA.lon - lon);
  const lat1 = toRad(lat);
  const lat2 = toRad(KAABA.lat);

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function calcQiblaDist(lat, lon) {
  const R = 6371; // Earth radius km
  const dLat = toRad(KAABA.lat - lat);
  const dLon = toRad(KAABA.lon - lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat)) * Math.cos(toRad(KAABA.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

// Compact WMM2025 Spherical Harmonics model for offline magnetic declination
const WMM2025_COEFF = {
  epoch: 2025.0,
  n_max: 12,
  n_sec: 12,
  g: [0,-29351.8,-1410.8,-2556.6,2951.1,1649.3,1361,-2404.1,1243.8,453.6,895,799.5,55.7,-281.1,12.1,-233.2,368.9,187.2,-138.7,-142,20.9,64.4,63.8,76.9,-115.7,-40.9,14.9,-60.7,79.5,-77,-8.8,59.3,15.8,2.5,-11.1,14.2,23.2,10.8,-17.5,2,-21.7,16.9,15,-16.8,0.9,4.6,7.8,3,-0.2,-2.5,-13.1,2.4,8.6,-8.7,-12.9,-1.3,-6.4,0.2,2,-1,-0.6,-0.9,1.5,0.9,-2.7,-3.9,2.9,-1.5,-2.5,2.4,-0.6,-0.1,-0.6,-0.1,1.1,-1,-0.2,2.6,-2,-0.2,0.3,1.2,-1.3,0.6,0.6,0.5,-0.1,-0.4,-0.2,-1.3,-0.7],
  h: [0,0,4545.4,0,-3133.6,-815.1,0,-56.6,237.5,-549.5,0,278.6,-133.9,212,-375.6,0,45.4,220.2,-122.9,43,106.1,0,-18.4,16.8,48.8,-59.8,10.9,72.7,0,-48.9,-14.4,-1,23.4,-7.4,-25.1,-2.3,0,7.1,-12.6,11.4,-9.7,12.7,0.7,-5.2,3.9,0,-24.8,12.2,8.3,-3.3,-5.2,7.2,-0.6,0.8,10,0,3.3,0,2.4,5.3,-9.1,0.4,-4.2,-3.8,0.9,-9.1,0,0,2.9,-0.6,0.2,0.5,-0.3,-1.2,-1.7,-2.9,-1.8,-2.3,0,-1.3,0.7,1,-1.4,0,0.6,-0.1,0.8,0.1,-1,0.1,0.2],
  dg: [0,12,9.7,-11.6,-5.2,-8,-1.3,-4.2,0.4,-15.6,-1.6,-2.4,-6,5.6,-7,0.6,1.4,0,0.6,2.2,0.9,-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9,0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8,-0.1,0.2,0,0.5,-0.1,0.3,0.2,0,0.2,0,-0.1,0.1,0.3,-0.3,0,0.3,-0.1,0.1,-0.1,0.1,0,0.1,0.1,0,-0.3,0,-0.1,-0.1,0,0,0,0,0,0,0,-0.1,0,0,-0.1,-0.1,-0.1,-0.1,0,0,0,0,0,0,0.1,0,0,0,-0.1,0,-0.1],
  dh: [0,0,-21.5,0,-27.7,-12.1,0,4,-0.3,-4.1,0,-1.1,4.1,1.6,-4.4,0,-0.5,2.2,0.4,1.7,1.9,0,0.3,-1.6,-0.4,0.9,0.7,0.9,0,0.6,0.5,-0.8,0,-1,0.6,-0.2,0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2,0,-0.3,0.3,-0.3,0.3,0.2,-0.1,-0.2,0.4,0.1,0,0,0,-0.2,0.1,-0.1,0.1,0,-0.1,0.2,0,0,0,0.1,0,0.1,0,0,0.1,0,0,0,0,0,0,0,-0.1,0.1,0,0,0,0,0,0,0,-0.1]
};

function calcMagneticDeclination(lat, lon, date = new Date()) {
  const epoch = WMM2025_COEFF.epoch;
  const year_int = date.getUTCFullYear();
  const frac_year = (date.valueOf() - Date.UTC(year_int, 0, 1)) / (1000 * 3600 * 24 * 365.25);
  const dyear = (year_int + frac_year) - epoch;

  const n_max = WMM2025_COEFF.n_max;
  const n_sec = WMM2025_COEFF.n_sec;
  const bTerms = n_sec * (n_sec + 1) / 2 + n_sec;

  const g = [];
  const h = [];
  for (let n = 1; n <= n_max; n++) {
    for (let m = 0; m <= n; m++) {
      const i = n * (n + 1) / 2 + m;
      const g0 = WMM2025_COEFF.g[i] || 0;
      const h0 = WMM2025_COEFF.h[i] || 0;
      const dg = WMM2025_COEFF.dg[i] || 0;
      const dh = WMM2025_COEFF.dh[i] || 0;
      if (i <= bTerms) {
        g[i] = g0 + dyear * dg;
        h[i] = h0 + dyear * dh;
      } else {
        g[i] = g0;
        h[i] = h0;
      }
    }
  }

  const rad = Math.PI / 180;
  const coslat = Math.cos(lat * rad);
  const sinlat = Math.sin(lat * rad);
  const a_ell = 6378.137;
  const b_ell = 6356.7523142;
  const epssq = 1 - (b_ell * b_ell) / (a_ell * a_ell);
  const rc = a_ell / Math.sqrt(1 - epssq * sinlat * sinlat);
  const xp = rc * coslat;
  const zp = rc * (1 - epssq) * sinlat;
  const r_sph = Math.sqrt(xp * xp + zp * zp);
  const phig = (180 / Math.PI) * Math.asin(zp / r_sph);

  const x = Math.sin(phig * rad);
  const z = Math.sqrt((1 - x) * (1 + x));
  const pcup = [1.0];
  const dpcup = [0.0];
  const schmidt = [1.0];

  for (let n = 1; n <= n_max; n++) {
    for (let m = 0; m <= n; m++) {
      const i = n * (n + 1) / 2 + m;
      if (n === m) {
        const i1 = (n - 1) * n / 2 + m - 1;
        pcup[i] = z * pcup[i1];
        dpcup[i] = z * dpcup[i1] + x * pcup[i1];
      } else if (n === 1 && m === 0) {
        const i1 = (n - 1) * n / 2 + m;
        pcup[i] = x * pcup[i1];
        dpcup[i] = x * dpcup[i1] - z * pcup[i1];
      } else {
        const i1 = (n - 2) * (n - 1) / 2 + m;
        const i2 = (n - 1) * n / 2 + m;
        if (m > n - 2) {
          pcup[i] = x * pcup[i2];
          dpcup[i] = x * dpcup[i2] - z * pcup[i2];
        } else {
          const k = ((n - 1) * (n - 1) - m * m) / ((2 * n - 1) * (2 * n - 3));
          pcup[i] = x * pcup[i2] - k * pcup[i1];
          dpcup[i] = x * dpcup[i2] - z * pcup[i2] - k * dpcup[i1];
        }
      }
    }
  }

  for (let n = 1; n <= n_max; n++) {
    const i = n * (n + 1) / 2;
    const i1 = (n - 1) * n / 2;
    schmidt[i] = schmidt[i1] * (2 * n - 1) / n;
    for (let m = 1; m <= n; m++) {
      const idx = n * (n + 1) / 2 + m;
      const idx1 = n * (n + 1) / 2 + m - 1;
      schmidt[idx] = schmidt[idx1] * Math.sqrt(((n - m + 1) * (m === 1 ? 2 : 1)) / (n + m));
    }
  }

  for (let n = 1; n <= n_max; n++) {
    for (let m = 0; m <= n; m++) {
      const i = n * (n + 1) / 2 + m;
      pcup[i] *= schmidt[i];
      dpcup[i] *= -schmidt[i];
    }
  }

  const cos_lambda = Math.cos(rad * lon);
  const sin_lambda = Math.sin(rad * lon);
  const cos_mlambda = [1.0, cos_lambda];
  const sin_mlambda = [0.0, sin_lambda];
  const rel_r_power = [(6371.2 / r_sph) ** 2];

  for (let n = 1; n <= n_max; n++) rel_r_power[n] = rel_r_power[n - 1] * (6371.2 / r_sph);
  for (let m = 2; m <= n_max; m++) {
    cos_mlambda[m] = cos_mlambda[m - 1] * cos_lambda - sin_mlambda[m - 1] * sin_lambda;
    sin_mlambda[m] = cos_mlambda[m - 1] * sin_lambda + sin_mlambda[m - 1] * cos_lambda;
  }

  let bx = 0, by = 0, bz = 0;
  for (let n = 1; n <= n_max; n++) {
    for (let m = 0; m <= n; m++) {
      const i = n * (n + 1) / 2 + m;
      bz -= rel_r_power[n] * (g[i] * cos_mlambda[m] + h[i] * sin_mlambda[m]) * (n + 1) * pcup[i];
      by += rel_r_power[n] * (g[i] * sin_mlambda[m] - h[i] * cos_mlambda[m]) * m * pcup[i];
      bx -= rel_r_power[n] * (g[i] * cos_mlambda[m] + h[i] * sin_mlambda[m]) * dpcup[i];
    }
  }

  const cos_phig = Math.cos(rad * phig);
  if (Math.abs(cos_phig) > 1e-10) by = by / cos_phig;

  const psi = rad * (phig - lat);
  const bx_geo = bx * Math.cos(psi) - bz * Math.sin(psi);
  const by_geo = by;
  return (180 / Math.PI) * Math.atan2(by_geo, bx_geo);
}

function getScreenOrientationAngle() {
  if (typeof window !== 'undefined' && window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  if (typeof window !== 'undefined' && typeof window.orientation === 'number') {
    return window.orientation;
  }
  return 0;
}

function calcTiltCompensatedHeading(alpha, beta, gamma) {
  const degToRad = Math.PI / 180;
  const a = (alpha || 0) * degToRad;
  const b = (beta || 0) * degToRad;
  const g = (gamma || 0) * degToRad;

  const cA = Math.cos(a), sA = Math.sin(a);
  const cB = Math.cos(b), sB = Math.sin(b);
  const cG = Math.cos(g), sG = Math.sin(g);

  // Rotation matrix components R = Rz(a) * Rx(b) * Ry(g)
  const r12 = -sA * cB;
  const r22 = cA * cB;
  const r13 = cA * sG + sA * sB * cG;
  const r23 = sA * sG - cA * sB * cG;

  // Forward vector sightline projection on ground
  const Vx = r12 * cB - r13 * sB;
  const Vy = r22 * cB - r23 * sB;

  let heading = (180 / Math.PI) * Math.atan2(Vx, Vy);
  heading = ((heading % 360) + 360) % 360;

  // Compensate for screen orientation
  const screenAngle = getScreenOrientationAngle();
  heading = ((heading + screenAngle) % 360 + 360) % 360;

  return heading;
}

let deviceHeading = 0;
let qiblaBearingDeg = 0;
let currentMagneticDeclination = 0;

function updateQiblaInfo() {
  qiblaBearingDeg = calcQiblaBearing(S.lat, S.lon);
  const dist = calcQiblaDist(S.lat, S.lon);
  currentMagneticDeclination = calcMagneticDeclination(S.lat, S.lon);

  const qDegEl = document.getElementById('qiblaDeg');
  const qDistEl = document.getElementById('qiblaDistKm');
  const noteEl = document.getElementById('compassNorthNote');
  const dict = I18N[currentLang] || I18N.ru;

  if (qDegEl) qDegEl.textContent = qiblaBearingDeg.toFixed(1) + '°';
  if (qDistEl) qDistEl.textContent = `${dist} км`;
  if (noteEl) {
    const declSign = currentMagneticDeclination >= 0 ? '+' : '';
    const declText = declSign + currentMagneticDeclination.toFixed(1);
    noteEl.textContent = (dict.compassTrueNorthNote || 'Север истинный (поправка WMM2025: {decl}°)').replace('{decl}', declText);
  }

  renderCompass();
}

function renderCompass(sensorAccuracy = null) {
  const dict = I18N[currentLang] || I18N.ru;

  // Относительный угол поворота стрелки к Кибле
  const relAngle = (qiblaBearingDeg - deviceHeading + 360) % 360;
  // Кратчайшее отклонение
  const minDelta = relAngle > 180 ? 360 - relAngle : relAngle;
  const deltaRounded = Math.round(minDelta);
  const deltaSign = (deltaRounded === 0) ? '' : (relAngle > 180 ? '-' : '+');

  const headingEl = document.getElementById('headingVal');
  const deltaEl = document.getElementById('deltaVal');
  const dialEl = document.getElementById('dial');
  const qiblaArrowEl = document.getElementById('qiblaArrow');

  if (headingEl) headingEl.textContent = Math.round(deviceHeading) + '°';
  if (deltaEl) deltaEl.textContent = deltaSign + deltaRounded + '°';

  // Поворот шкалы компаса относительно севера
  if (dialEl) dialEl.style.transform = `rotate(${-deviceHeading}deg)`;
  // Поворот стрелки Киблы относительно устройства
  if (qiblaArrowEl) qiblaArrowEl.style.transform = `translate(-50%, -100%) rotate(${relAngle}deg)`;

  const statusEl = document.getElementById('qiblaStatusBox');
  if (statusEl) {
    if (!compassIsRunning && !compassSimulating) {
      statusEl.className = 'qibla-status';
      statusEl.innerHTML = dict.compassOff || 'Компас выключен';
    } else if (sensorAccuracy !== null && sensorAccuracy < 0) {
      statusEl.className = 'qibla-status';
      statusEl.innerHTML = dict.compassCalibHint || '⚠️ Требуется калибровка: опишите телефоном восьмёрку в воздухе';
    } else if (sensorAccuracy !== null && sensorAccuracy > 15) {
      statusEl.className = 'qibla-status';
      statusEl.innerHTML = (dict.compassInaccurate || 'Курс неточен (±{n}°). Опишите восьмёрку телефоном.').replace('{n}', Math.round(sensorAccuracy));
    } else if (minDelta < 8) {
      statusEl.className = 'qibla-status aligned';
      statusEl.innerHTML = dict.compassAligned || '✅ <b>На Кибле!</b> Вы смотрите прямо на Каабу';
    } else {
      statusEl.className = 'qibla-status';
      const tpl = relAngle > 180 ? (dict.compassTurnLeft || 'Поверните устройство <b>влево на {n}°</b>') : (dict.compassTurnRight || 'Поверните устройство <b>вправо на {n}°</b>');
      statusEl.innerHTML = tpl.replace('{n}', deltaRounded);
    }
  }

  // Обновление наложения в AR-режиме
  updateArOverlay(relAngle, minDelta, deltaRounded);
}

function updateArOverlay(relAngle, minDelta, deltaRounded) {
  const arArrow = document.getElementById('arArrow');
  const arBadge = document.getElementById('arBadge');
  const dict = I18N[currentLang] || I18N.ru;
  if (!arArrow || !arBadge) return;
  arArrow.style.transform = `rotate(${relAngle}deg)`;
  if (minDelta < 8) {
    arBadge.style.background = 'rgba(34,197,94,0.92)';
    arBadge.innerHTML = dict.arAligned || '✅ <b>На Кибле!</b> Вы смотрите прямо на Каабу';
  } else {
    arBadge.style.background = 'rgba(6,40,31,0.85)';
    const tpl = relAngle > 180 ? (dict.arTurnLeft || 'Поверните влево на {n}°') : (dict.arTurnRight || 'Поверните вправо на {n}°');
    arBadge.innerHTML = tpl.replace('{n}', deltaRounded);
  }
}

let arMediaStream = null;

async function toggleArCamera() {
  const btn = document.getElementById('btnToggleAr');
  const container = document.getElementById('arContainer');
  const notice = document.getElementById('arFallbackNotice');
  const video = document.getElementById('arVideo');
  const dict = I18N[currentLang] || I18N.ru;

  if (arMediaStream) {
    stopArCamera();
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (notice) notice.style.display = 'block';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
    arMediaStream = stream;
    if (video) video.srcObject = stream;
    if (container) container.style.display = 'block';
    if (notice) notice.style.display = 'none';
    if (btn) btn.textContent = dict.arTurnOff || '⏹ Отключить камеру';
    renderCompass();
  } catch (err) {
    console.warn('AR camera access failed:', err);
    if (notice) notice.style.display = 'block';
    if (container) container.style.display = 'none';
    if (btn) btn.textContent = dict.arTurnOn || '📷 Включить камеру';
  }
}

function stopArCamera() {
  const btn = document.getElementById('btnToggleAr');
  const container = document.getElementById('arContainer');
  const notice = document.getElementById('arFallbackNotice');
  const video = document.getElementById('arVideo');
  const dict = I18N[currentLang] || I18N.ru;

  if (arMediaStream) {
    try {
      arMediaStream.getTracks().forEach(t => t.stop());
    } catch (e) {}
    arMediaStream = null;
  }
  if (video) video.srcObject = null;
  if (container) container.style.display = 'none';
  if (notice) notice.style.display = 'none';
  if (btn) btn.textContent = dict.arTurnOn || '📷 Включить камеру';
}

document.getElementById('btnToggleAr').onclick = toggleArCamera;

let compassSimulating = false;
document.getElementById('simHeading').oninput = e => {
  compassSimulating = true;
  const val = parseFloat(e.target.value);
  deviceHeading = val;
  compassSmoothedDeg = val;
  compassLastRenderedDeg = val;
  compassJitterReset();
  const simV = document.getElementById('simVal');
  if (simV) simV.textContent = Math.round(val) + '°';
  renderCompass();
};

// --- Сглаживание компаса: круговая медиана из 3 отсчётов + адаптивный low-pass + deadband 1° ---
let compassIsRunning = false;
let compassActiveType = null;
let compassGotData = false;
let compassFallbackTimer = null;
let compassSmoothedDeg = null;
let compassLastRenderedDeg = null;
let compassJitterEvents = [];
let compassCalibShownAt = 0;
const compassRecentHeadings = [];

function circularMedian3(headings) {
  if (headings.length === 0) return 0;
  if (headings.length === 1) return headings[0];
  if (headings.length === 2) {
    const d = ((((headings[1] - headings[0] + 540) % 360 + 360) % 360) - 180);
    return ((((headings[0] + d * 0.5) % 360) + 360) % 360);
  }
  const a0 = headings[0];
  const d1 = ((((headings[1] - a0 + 540) % 360 + 360) % 360) - 180);
  const d2 = ((((headings[2] - a0 + 540) % 360 + 360) % 360) - 180);
  const sorted = [0, d1, d2].sort((a, b) => a - b);
  return ((((a0 + sorted[1]) % 360) + 360) % 360);
}

function compassAngDiff(a, b) {
  return Math.abs((((a - b + 540) % 360 + 360) % 360) - 180);
}

function compassLerpAngle(prev, next, alpha) {
  const d = ((((next - prev + 540) % 360 + 360) % 360) - 180);
  return ((((prev + d * alpha) % 360) + 360) % 360);
}

function compassEnsureCalibHint() {
  const box = document.getElementById('qiblaStatusBox');
  let hint = document.getElementById('compassCalibHint');
  const dict = I18N[currentLang] || I18N.ru;
  if (!hint && box && box.parentNode) {
    hint = document.createElement('div');
    hint.id = 'compassCalibHint';
    hint.className = 'sub';
    hint.style.cssText = 'margin-top:8px;padding:10px;border-radius:10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.5);font-size:13px;line-height:1.4;';
    hint.textContent = dict.compassCalibHint || '⚠️ Требуется калибровка: опишите телефоном восьмёрку в воздухе, вдали от металла и магнитов.';
    hint.style.display = 'none';
    box.parentNode.insertBefore(hint, box.nextSibling);
  }
  return hint;
}

function compassJitterReset() {
  compassJitterEvents = [];
  compassCalibShownAt = 0;
  const h = document.getElementById('compassCalibHint');
  if (h) h.style.display = 'none';
}

function compassNoteRaw(raw) {
  const now = Date.now();
  const base = (compassSmoothedDeg === null) ? raw : compassSmoothedDeg;
  const jump = compassAngDiff(raw, base);
  if (jump > 25) compassJitterEvents.push(now);
  compassJitterEvents = compassJitterEvents.filter(t => (now - t) < 3000);
  if (compassJitterEvents.length >= 5) {
    const hint = compassEnsureCalibHint();
    if (hint) hint.style.display = 'block';
    compassCalibShownAt = now;
    compassJitterEvents = [];
  } else if (compassCalibShownAt && (now - compassCalibShownAt) > 8000) {
    const h2 = document.getElementById('compassCalibHint');
    if (h2) h2.style.display = 'none';
    compassCalibShownAt = 0;
  }
}

function filterHeading(raw) {
  compassRecentHeadings.push(raw);
  if (compassRecentHeadings.length > 3) compassRecentHeadings.shift();

  const med = circularMedian3(compassRecentHeadings);
  if (compassSmoothedDeg === null) {
    compassSmoothedDeg = med;
    return compassSmoothedDeg;
  }

  const diff = compassAngDiff(med, compassSmoothedDeg);
  // Адаптивное сглаживание: сильнее (0.12) при дрожании, слабее (до 0.60) при повороте
  const alpha = 0.12 + 0.48 * Math.min(1.0, diff / 20.0);
  compassSmoothedDeg = compassLerpAngle(compassSmoothedDeg, med, alpha);
  return compassSmoothedDeg;
}

function compassApplyHeading(trueHeading, accuracy = null) {
  trueHeading = (((trueHeading % 360) + 360) % 360);
  compassNoteRaw(trueHeading);

  const filtered = filterHeading(trueHeading);

  // Deadband 1°: обновляем только при изменении >= 1°
  if (compassLastRenderedDeg === null || compassAngDiff(filtered, compassLastRenderedDeg) >= 1.0) {
    compassLastRenderedDeg = filtered;
    deviceHeading = filtered;
    const sim = document.getElementById('simHeading');
    const simV = document.getElementById('simVal');
    if (sim && document.activeElement !== sim) {
      try { sim.value = String(Math.round(filtered)); } catch (e2) {}
    }
    if (simV) simV.textContent = Math.round(filtered) + '°';
    renderCompass(accuracy);
  }
}

function compassStopAll() {
  try { window.removeEventListener('deviceorientationabsolute', onDeviceOrientation, true); } catch (e1) {}
  try { window.removeEventListener('deviceorientationabsolute', onDeviceOrientation, false); } catch (e2) {}
  try { window.removeEventListener('deviceorientation', onDeviceOrientation, true); } catch (e3) {}
  try { window.removeEventListener('deviceorientation', onDeviceOrientation, false); } catch (e4) {}
  if (compassFallbackTimer) { clearTimeout(compassFallbackTimer); compassFallbackTimer = null; }
}

function compassStart(type) {
  compassStopAll();
  compassGotData = false;
  compassActiveType = type;
  window.addEventListener(type, onDeviceOrientation, true);
  if (type === 'deviceorientationabsolute') {
    compassFallbackTimer = setTimeout(() => {
      if (!compassGotData && compassIsRunning) {
        compassStart('deviceorientation');
      }
    }, 1500);
  }
}

function compassPause() {
  if (compassIsRunning) {
    compassStopAll();
  }
}

function compassResume() {
  if (compassIsRunning && activePageId === 'p-qibla' && !document.hidden) {
    compassStart('deviceorientationabsolute');
  }
}

function updateCompassBtnState() {
  const btn = document.getElementById('btnCompass');
  const dict = I18N[currentLang] || I18N.ru;
  if (!btn) return;
  if (compassIsRunning) {
    btn.textContent = dict.compassBtnTurnOff || '⏹ Выключить компас';
    btn.className = 'btn btn-ghost';
  } else {
    btn.textContent = dict.compassBtnTurnOn || '🧭 Включить компас (датчик устройства)';
    btn.className = 'btn btn-gold';
  }
}

async function startCompass() {
  const dict = I18N[currentLang] || I18N.ru;
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const resp = await DeviceOrientationEvent.requestPermission();
      if (resp !== 'granted') {
        showToast(dict.gpsDenied || 'Доступ к датчикам ориентации был отклонён', 'error');
        return;
      }
    }
    compassIsRunning = true;
    compassSimulating = false;
    updateCompassBtnState();
    compassStart('deviceorientationabsolute');

    const statusEl = document.getElementById('qiblaStatusBox');
    if (statusEl) {
      statusEl.className = 'qibla-status';
      statusEl.innerHTML = dict.compassDetecting || 'Определение курса…';
    }
    showToast(dict.compassDetecting || 'Компас активирован. Медленно вращайте телефон.');
  } catch (err) {
    console.warn('Компас недоступен:', err);
    compassIsRunning = false;
    updateCompassBtnState();
    const statusEl = document.getElementById('qiblaStatusBox');
    if (statusEl) statusEl.innerHTML = dict.compassNoSensor || 'Датчик ориентации недоступен на этом устройстве';
  }
}

function stopCompass() {
  compassIsRunning = false;
  compassStopAll();
  compassRecentHeadings.length = 0;
  compassSmoothedDeg = null;
  compassLastRenderedDeg = null;
  compassJitterReset();
  updateCompassBtnState();
  renderCompass();
}

document.getElementById('btnCompass').onclick = () => {
  if (compassIsRunning) {
    stopCompass();
  } else {
    startCompass();
  }
};

function onDeviceOrientation(e) {
  if (!e) return;
  const dict = I18N[currentLang] || I18N.ru;
  let trueHeading = null;
  let accuracy = null;

  if (e.webkitCompassHeading !== undefined && e.webkitCompassHeading !== null && !isNaN(e.webkitCompassHeading)) {
    // iOS Safari
    const magHeading = e.webkitCompassHeading;
    accuracy = (typeof e.webkitCompassAccuracy === 'number') ? e.webkitCompassAccuracy : null;
    const decl = calcMagneticDeclination(S.lat, S.lon);
    trueHeading = ((magHeading + decl) % 360 + 360) % 360;
  } else {
    // Android / Chrome: проверка absolute
    if (('absolute' in e) && e.absolute !== undefined && e.absolute !== null && e.absolute !== true) {
      // Только относительный датчик
      const statusEl = document.getElementById('qiblaStatusBox');
      if (statusEl) {
        statusEl.className = 'qibla-status';
        statusEl.innerHTML = dict.compassRelativeOnly || 'Датчик абсолютного курса недоступен. Используйте ручной ползунок ниже.';
      }
      return;
    }
    if (e.alpha === null || e.alpha === undefined || isNaN(e.alpha)) return;

    // Tilt-compensated magnetic heading with rotation matrix & screen orientation
    const magTiltHeading = calcTiltCompensatedHeading(e.alpha, e.beta, e.gamma);
    const decl = calcMagneticDeclination(S.lat, S.lon);
    trueHeading = ((magTiltHeading + decl) % 360 + 360) % 360;
  }

  if (trueHeading !== null && !isNaN(trueHeading)) {
    compassGotData = true;
    compassApplyHeading(trueHeading, accuracy);
  }
}

// Слушатель изменения ориентации экрана
if (typeof window !== 'undefined') {
  window.addEventListener('orientationchange', () => {
    if (compassGotData) renderCompass();
  });
  if (window.screen && window.screen.orientation) {
    window.screen.orientation.addEventListener('change', () => {
      if (compassGotData) renderCompass();
    });
  }
}

// ==========================================
// 7. ОБУЧЕНИЕ: ТЕКСТЫ, ПРАВИЛА, ОЗВУЧКА
// ==========================================
const ARABIC_TEXTS = {
  fatiha: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ ۝ الرَّحْمَٰنِ الرَّحِيمِ ۝ مَالِكِ يَوْمِ الدِّينِ ۝ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ۝ اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ ۝ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ',
  fatiha_tr: 'Бисмилляхир-рахманир-рахим. Альхамду лилляхи раббиль-алямин. Ар-рахманир-рахим. Малики яумид-дин. Иййакя наъбуду ва иййакя настаъин. Ихдинас-сыраталь-мустакым. Сыратал-лязина анъамта аляйхим, гайриль-магдуби аляйхим ва ляд-даллин. Амин.',
  fatiha_la: 'Bismillāhir-Raḥmānir-Raḥīm. Al-ḥamdu lillāhi Rabbil-‘ālamīn. Ar-Raḥmānir-Raḥīm. Māliki yawmid-dīn. Iyyāka na‘budu wa iyyāka nasta‘īn. Ihdinaṣ-ṣirāṭal-mustaqīm. Ṣirāṭallaḏīna an‘amta ‘alayhim gayril-magḍūbi ‘alayhim walad-ḍāllīn. Āmīn.',
  fatiha_ru: 'Во имя Аллаха, Милостивого, Милосердного! Хвала Аллаху, Господу миров, Милостивому, Милосердному, Властелину Дня воздаяния! Тебе одному мы поклоняемся и Тебя одного молим о помощи. Веди нас прямым путем, путем тех, кого Ты облагодетельствовал, не тех, на кого пал гнев, и не заблудших.',

  ikhlas: 'قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ',
  ikhlas_tr: 'Куль хуваллаху ахад. Аллахус-самад. Лям ялид ва лям юляд. Ва лям йакул-ляху куфуван ахад.',
  ikhlas_la: 'Qul Huwallāhu Aḥad. Allāhuṣ-Ṣamad. Lam yalid wa lam yūlad. Wa lam yakun lahū kufuwan aḥad.',
  ikhlas_ru: 'Скажи: «Он — Аллах Единый, Аллах Самодостаточный. Он не родил и не был рожден, и нет никого, равного Ему».',

  tashahhud: 'التَّحِيَّاتُ لِلَّهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ، السَّلَامُ عَلَيْكَ أَيُّهَا النَّبِيُّ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ، السَّلَامُ عَلَيْنَا وَعَلَىٰ عِبَادِ اللَّهِ الصَّالِحِينَ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
  tashahhud_tr: 'Ат-тахиййату лилляхи вас-салявату ват-таййибат. Ас-саляму аляйкя аййухан-набиййу ва рахматуллахи ва баракятух. Ас-саляму аляйна ва аля гыбадилляхис-салихин. Ашхаду алля иляха илляллах ва ашхаду анна Мухаммадан абдуху ва расулюх.',
  tashahhud_la: 'At-taḥiyyātu lillāhi waṣ-ṣalawātu waṭ-ṭayyibāt. As-salāmu ‘alayka ayyuhan-Nabiyyu wa raḥmatullāhi wa barakātuh. As-salāmu ‘alaynā wa ‘alā ‘ibādillāhiṣ-ṣāliḥīn. Ashhadu allā ilāha illallāh, wa ashhadu anna Muḥammadan ‘abduhū wa rasūluh.',
  tashahhud_ru: 'Приветствия Аллаху, молитвы и добрые дела. Мир тебе, о Пророк, милость Аллаха и Его благословения. Мир нам и праведным рабам Аллаха. Свидетельствую, что нет божества кроме Аллаха, и свидетельствую, что Мухаммад — Его раб и посланник.',

  salawat: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ كَمَا صَلَّيْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ كَمَا بَارَكْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ',
  salawat_tr: 'Аллахумма салли аля Мухаммадин ва аля али Мухаммад, кяма салляйта аля Ибрахима ва аля али Ибрахим, иннакя хамидун маджид. Аллахумма барик аля Мухаммадин ва аля али Мухаммад, кяма баракта аля Ибрахима ва аля али Ибрахим, иннакя хамидун маджид.',
  salawat_la: 'Allāhumma ṣalli ‘alā Muḥammadin wa ‘alā āli Muḥammad, kamā ṣallayta ‘alā Ibrāhīma wa ‘alā āli Ibrāhīm, innaka Ḥamīdun Majīd. Allāhumma bārik ‘alā Muḥammadin wa ‘alā āli Muḥammad, kamā bārakta ‘alā Ibrāhīma wa ‘alā āli Ibrāhīm, innaka Ḥamīdun Majīd.',
  salawat_ru: 'О Аллах, благослови Мухаммада и семью Мухаммада, как благословил Ты Ибрахима и семью Ибрахима. Поистине, Ты — Достойный хвалы, Славный! О Аллах, ниспошли благодать на Мухаммада и семью Мухаммада, как ниспослал Ты благодать на Ибрахима и семью Ибрахима. Поистине, Ты — Достойный хвалы, Славный!',

  rabbana: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
  rabbana_tr: 'Раббана атина фид-дунья хасанатан ва филь-ахырати хасанатан ва кына газабан-нар.',
  rabbana_la: 'Rabbanā ātinā fid-dunyā ḥasanatan wa fīl-ākhirati ḥasanatan wa qinā ‘adhāban-nār.',
  rabbana_ru: 'Господь наш! Одари нас добром в этом мире и добром в Вечной жизни и защити нас от мучений в Огне.',

  wudu_dua: 'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ، اللَّهُمَّ اجْعَلْنِي مِنَ التَّوَّابِينَ وَاجْعَلْنِي مِنَ الْمُتَطَهِّرِينَ',
  wudu_dua_tr: 'Ашхаду алля иляха илляллаху вахдаху ля шарика лях, ва ашхаду анна Мухаммадан абдуху ва расулюх. Аллахумма-дж\'альни минат-таввабина вадж\'альни миналь-мутатагхирин.',
  wudu_dua_la: 'Ashhadu allā ilāha illallāhu waḥdahū lā sharīka lah, wa ashhadu anna Muḥammadan ‘abduhū wa rasūluh. Allāhummāj-‘alnī minat-tawwābīna waj-‘alnī minal-mutaṭahhirīn.',
  wudu_dua_ru: 'Свидетельствую, что нет божества кроме одного лишь Аллаха, у Которого нет сотоварищей, и свидетельствую, что Мухаммад — Его раб и посланник. О Аллах, сделай меня из кающихся и сделай меня из очищающихся.'
};

let translitScript = store.get('translit_script') || 'cyrl';

function setTranslitScript(s) {
  translitScript = s;
  store.set('translit_script', s);
  renderLesson('texts');
}

function speakArabic(text) {
  try {
    if (!('speechSynthesis' in window)) {
      showToast('Синтез речи не поддерживается в этом браузере', 'error');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ar-SA';
    u.rate = 0.82;
    window.speechSynthesis.speak(u);
  } catch (err) {
    console.warn('Ошибка озвучки SpeechSynthesis:', err);
  }
}

const SPEECH_TEXTS = [];
function makeTextCard(ar, tr_cyrl, tr_la, ru) {
  if (arguments.length === 3) {
    ru = tr_la;
    tr_la = tr_cyrl;
  }
  const tr = (translitScript === 'latn') ? (tr_la || tr_cyrl) : tr_cyrl;
  const scriptLabel = (translitScript === 'latn') ? 'Latin' : 'Кириллица';
  const idx = SPEECH_TEXTS.push(ar) - 1;
  return `
    <div class="ar">${ar}</div>
    <div class="tr">🗣 <b>Транскрипция (${scriptLabel}):</b> ${tr}</div>
    <div class="ru">📖 <b>Перевод:</b> ${ru}</div>
    <button class="speak-btn" data-speech="${idx}">
      🔊 Прослушать на арабском (ar-SA)
    </button>
  `;
}

function generateRakatSchema(prayerTitle, totalRakats, loudBadgeHtml, prayerNotes) {
  return `
    <div class="step">
      <h4>${prayerTitle} — ${totalRakats} ракаата фард</h4>
      ${loudBadgeHtml}
      <div class="ru">${prayerNotes}</div>
    </div>

    <div class="step">
      <h4>Пошаговая схема совершения ракаатов</h4>
      <div class="ru" style="line-height:1.7;">
        <b>1️⃣ Намерение (Ният) и Вступительный такбир:</b><br>
        Повернитесь лицом к Кибле. Сформулируйте искреннее намерение в сердце совершить фард намаза ${prayerTitle}.
        Поднимите руки к ушам со словами <i>«Аллаху Акбар»</i> и сложите их на груди/животе (правая поверх левой).<br><br>

        <b>2️⃣ Кыям (Стояние):</b><br>
        Прочтите дуа сана «Субханакя...», затем <b>суру Аль-Фатиха</b> и дополнительную суру (например, <b>Аль-Ихлас</b>).<br>
        • В 1-м и 2-м ракаатах читаются Фатиха + сура.<br>
        • В 3-м и 4-м ракаатах фарда читается <u>только Фатиха</u> (про себя).<br><br>

        <b>3️⃣ Руку (Поясной поклон):</b><br>
        Со словами <i>«Аллаху Акбар»</i> совершите поясной поклон (спина параллельна полу, ладони на коленях).
        3 раза произнесите: <i>«Субхана раббияль-Азым»</i>.<br><br>

        <b>4️⃣ Выпрямление (Кавма):</b><br>
        Выпрямитесь со словами: <i>«Самиъаллаху лиман хамидах»</i>. Встав прямо, скажите: <i>«Раббана ва лякаль-хамд»</i>.<br><br>

        <b>5️⃣ Суджуд (Земной поклон):</b><br>
        Со словами <i>«Аллаху Акбар»</i> опуститесь в земной поклон (лбом, носом, ладонями, коленями и пальцами ног касаясь пола).
        3 раза произнесите: <i>«Субхана раббияль-Аъля»</i>.<br><br>

        <b>6️⃣ Сидение между суджудами (Джальса):</b><br>
        Сядьте со словами <i>«Аллаху Акбар»</i>, произнесите: <i>«Раббигфирли»</i> (Господь, прости меня), затем снова совершите второй суджуд с трижды <i>«Субхана раббияль-Аъля»</i>.<br><br>

        <b>7️⃣ Завершение и сидения (Ташаххуд):</b><br>
        ${totalRakats === 2 
          ? 'После 2-го ракаата оставайтесь сидя: прочтите <b>Ташаххуд («Ат-тахиййат»)</b>, затем <b>Салават</b> и дуа. Завершите намаз Таслимом («Ас-саляму аляйкум ва рахматуллах» повернув голову направо, затем налево).'
          : totalRakats === 3
          ? 'После 2-го ракаата сядьте на первый Ташаххуд. Прочтите «Ат-тахиййат», затем встаньте на 3-й ракаат (читается только Фатиха про себя). После 3-го ракаата сядьте на финальный Ташаххуд + Салават + Таслим.'
          : 'После 2-го ракаата сядьте на первый Ташаххуд («Ат-тахиййат»), затем встаньте на 3-й и 4-й ракааты (в них только Фатиха про себя). В конце 4-го ракаата сядьте: прочтите Ташаххуд, Салават, дуа и отдайте Таслим.'}
      </div>
    </div>
  `;
}

const LESSONS_DATA = {
  wudu: `
    <div class="step">
      <h4>1. Намерение (Ният) и «Бисмиллях»</h4>
      <div class="ru">Намерение очиститься ради Аллаха. Скажите: <i>«Бисмилляхир-Рахманир-Рахим»</i>.</div>
    </div>
    <div class="step">
      <h4>2. Мытьё кистей рук (3 раза)</h4>
      <div class="ru">Тщательно вымойте кисти рук до запястий трижды, промывая между пальцами.</div>
    </div>
    <div class="step">
      <h4>3. Полоскание рта и носа (по 3 раза)</h4>
      <div class="ru">Наберите правой рукой воду в рот и прополощите (3 раза). Затем вдохните воду носом и высморкайтесь левой рукой (3 раза).</div>
    </div>
    <div class="step">
      <h4>4. Умывание лица (3 раза)</h4>
      <div class="ru">Вымойте всё лицо трижды: от линии роста волос на лбу до подбородка, и от мочки одного уха до другого.</div>
    </div>
    <div class="step">
      <h4>5. Мытьё рук до локтей (3 раза)</h4>
      <div class="ru">Вымойте правую руку от кончиков пальцев до локтя включительно трижды. Затем точно так же левую руку трижды.</div>
    </div>
    <div class="step">
      <h4>6. Масх (протирание) головы и ушей (1 раз)</h4>
      <div class="ru">Влажными ладонями проведите по всей голове от лба к затылку и обратно один раз. Указательными пальцами протрите уши внутри, а большими — снаружи.</div>
    </div>
    <div class="step">
      <h4>7. Мытьё ног до щиколоток (3 раза)</h4>
      <div class="ru">Тщательно вымойте правую ногу до щиколоток трижды, промывая между пальцами. Затем левую ногу трижды.</div>
    </div>
    <div class="step">
      <h4>Дуа после совершения вуду</h4>
      ${makeTextCard(ARABIC_TEXTS.wudu_dua, ARABIC_TEXTS.wudu_dua_tr, ARABIC_TEXTS.wudu_dua_la, ARABIC_TEXTS.wudu_dua_ru)}
    </div>
  `,

  fajr: generateRakatSchema(
    '🌅 Фаджр (Утренний)',
    2,
    '<span class="loud-badge loud-aloud">📢 ВСЛУХ (джахр) в обоих ракаатах</span>',
    '<b>Время:</b> от рассвета до восхода солнца.<br><b>Структура:</b> 2 сунна (желательно) + <b>2 фард (обязательно)</b>.<br>Чтение суры Аль-Фатиха и дополнительной суры в обоих ракаатах совершается <b>вслух</b>.'
  ),

  dhuhr: generateRakatSchema(
    '☀️ Зухр (Полуденный)',
    4,
    '<span class="loud-badge loud-silent">🤫 ТИХО (сирр) во всех 4 ракаатах</span>',
    '<b>Время:</b> после зенита солнца до начала времени Асра.<br><b>Структура:</b> 4 сунна + <b>4 фард</b> + 2 сунна.<br>Чтение Корана во всех 4 ракаатах фарда совершается <b>тихо (про себя)</b>.'
  ),

  asr: generateRakatSchema(
    '🌤 Аср (Послеполуденный)',
    4,
    '<span class="loud-badge loud-silent">🤫 ТИХО (сирр) во всех 4 ракаатах</span>',
    '<b>Время:</b> вторая половина дня до захода солнца.<br><b>Структура:</b> 4 сунна + <b>4 фард</b>.<br>Чтение Корана во всех 4 ракаатах фарда совершается <b>тихо (про себя)</b>.'
  ),

  maghrib: generateRakatSchema(
    '🌇 Магриб (Вечерний)',
    3,
    '<span class="loud-badge loud-aloud">📢 1-й и 2-й ракааты ВСЛУХ</span> <span class="loud-badge loud-silent">🤫 3-й ракаат ТИХО</span>',
    '<b>Время:</b> сразу после захода солнца до наступления темноты.<br><b>Структура:</b> <b>3 фард</b> + 2 сунна.<br>В первых двух ракаатах Коран читается <b>вслух</b>, в третьем ракаате — только Аль-Фатиха <b>тихо (про себя)</b>.'
  ),

  isha: generateRakatSchema(
    '🌙 Иша (Ночной)',
    4,
    '<span class="loud-badge loud-aloud">📢 1-й и 2-й ракааты ВСЛУХ</span> <span class="loud-badge loud-silent">🤫 3-й и 4-й ракааты ТИХО</span>',
    '<b>Время:</b> от исчезновения вечерней зари до рассвета (Фаджра).<br><b>Структура:</b> 4 сунна + <b>4 фард</b> + 2 сунна + 3 витр.<br>В первых двух ракаатах фарда Коран читается <b>вслух</b>, в 3-м и 4-м — только Аль-Фатиха <b>тихо (про себя)</b>.'
  ),

  texts: ''
};

function getTextsLessonHtml() {
  const isLat = (translitScript === 'latn');
  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; background:#082f25; padding:8px 12px; border-radius:10px; border:1px solid var(--border);">
      <span style="font-size:13px; font-weight:600;">Алфавит транскрипции:</span>
      <div style="display:flex; gap:6px;">
        <button class="btn btn-ghost ${!isLat ? 'active' : ''}" id="btnScriptCyrl" onclick="setTranslitScript('cyrl')" style="padding:4px 10px; font-size:12px;">Кириллица</button>
        <button class="btn btn-ghost ${isLat ? 'active' : ''}" id="btnScriptLatn" onclick="setTranslitScript('latn')" style="padding:4px 10px; font-size:12px;">Latin</button>
      </div>
    </div>

    <div class="step">
      <h4>1. Сура «Аль-Фатиха» (Открывающая)</h4>
      <div class="sub">Обязательно читается стоя в каждом ракаате каждого намаза.</div>
      ${makeTextCard(ARABIC_TEXTS.fatiha, ARABIC_TEXTS.fatiha_tr, ARABIC_TEXTS.fatiha_la, ARABIC_TEXTS.fatiha_ru)}
    </div>

    <div class="step">
      <h4>2. Сура «Аль-Ихлас» (Искренность)</h4>
      <div class="sub">Короткая сура, читаемая после Аль-Фатихи в 1-м и 2-м ракаатах.</div>
      ${makeTextCard(ARABIC_TEXTS.ikhlas, ARABIC_TEXTS.ikhlas_tr, ARABIC_TEXTS.ikhlas_la, ARABIC_TEXTS.ikhlas_ru)}
    </div>

    <div class="step">
      <h4>3. Ташаххуд («Ат-тахиййат»)</h4>
      <div class="sub">Читается сидя после 2-го ракаата и в финальном сидении перед окончанием молитвы.</div>
      ${makeTextCard(ARABIC_TEXTS.tashahhud, ARABIC_TEXTS.tashahhud_tr, ARABIC_TEXTS.tashahhud_la, ARABIC_TEXTS.tashahhud_ru)}
    </div>

    <div class="step">
      <h4>4. Салават Пророку ﷺ</h4>
      <div class="sub">Читается в финальном сидении после Ташаххуда перед словами приветствия (Таслим).</div>
      ${makeTextCard(ARABIC_TEXTS.salawat, ARABIC_TEXTS.salawat_tr, ARABIC_TEXTS.salawat_la, ARABIC_TEXTS.salawat_ru)}
    </div>

    <div class="step">
      <h4>5. Дуа «Раббана атина»</h4>
      <div class="sub">Кораническая молитва (2:201) в финальном сидении перед Таслимом и после молитвы.</div>
      ${makeTextCard(ARABIC_TEXTS.rabbana, ARABIC_TEXTS.rabbana_tr, ARABIC_TEXTS.rabbana_la, ARABIC_TEXTS.rabbana_ru)}
    </div>
  `;
}

let activeLessonTab = 'wudu';

function renderLesson(tabKey) {
  if (tabKey) activeLessonTab = tabKey;
  SPEECH_TEXTS.length = 0;
  const container = document.getElementById('lessons');
  container.innerHTML = (activeLessonTab === 'texts') ? getTextsLessonHtml() : (LESSONS_DATA[activeLessonTab] || '');
  container.querySelectorAll('[data-speech]').forEach(b => {
    b.onclick = () => speakArabic(SPEECH_TEXTS[+b.dataset.speech]);
  });
}

document.querySelectorAll('#lessonTabs button').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('#lessonTabs button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderLesson(btn.dataset.l);
  };
});
renderLesson('wudu');

// ==========================================
// 8. 99 ИМЁН АЛЛАХА — ИМЯ ДНЯ + ЗИКР
// ==========================================
const ALLAH_NAMES = [
["الله","Аллах","Бог — Единственный, достойный поклонения"],
["الرحمن","Ар-Рахман","Милостивый ко всем творениям"],
["الرحيم","Ар-Рахим","Милосердный к верующим"],
["الملك","Аль-Малик","Властелин всего сущего"],
["القدوس","Аль-Куддус","Святой, Пречистый от недостатков"],
["السلام","Ас-Салям","Дарующий мир и благополучие"],
["المؤمن","Аль-Мумин","Дарующий безопасность и веру"],
["المهيمن","Аль-Мухаймин","Хранитель и Наблюдающий за всем"],
["العزيز","Аль-Азиз","Могущественный, Непобедимый"],
["الجبار","Аль-Джаббар","Подчиняющий всё Своей воле"],
["المتكبر","Аль-Мутакаббир","Превознесённый над недостатками"],
["الخالق","Аль-Халик","Творец всего"],
["البارئ","Аль-Бари","Создатель из небытия"],
["المصور","Аль-Мусаввир","Дарующий облик творениям"],
["الغفار","Аль-Гаффар","Всепрощающий"],
["القهار","Аль-Каххар","Всеподчиняющий Своему могуществу"],
["الوهاب","Аль-Ваххаб","Дарующий безмерно"],
["الرزاق","Ар-Раззак","Наделяющий уделом"],
["الفتاح","Аль-Фаттах","Открывающий милость и победу"],
["العليم","Аль-Алим","Всезнающий"],
["القابض","Аль-Кабид","Удерживающий удел"],
["الباسط","Аль-Басит","Простирающий удел"],
["الخافض","Аль-Хафид","Унижающий высокомерных"],
["الرافع","Ар-Рафи","Возвышающий достойных"],
["المعز","Аль-Муизз","Дарующий могущество"],
["المذل","Аль-Музилль","Принижающий ослушников"],
["السميع","Ас-Сами","Всеслышащий"],
["البصير","Аль-Басир","Всевидящий"],
["الحكم","Аль-Хакам","Справедливый Судья"],
["العدل","Аль-Адль","Абсолютно Справедливый"],
["اللطيف","Аль-Латиф","Добрый и Проницательный"],
["الخبير","Аль-Хабир","Всесведущий о сокровенном"],
["الحليم","Аль-Халим","Снисходительный, не спешащий с наказанием"],
["العظيم","Аль-Азым","Великий"],
["الغفور","Аль-Гафур","Много прощающий"],
["الشكور","Аш-Шакур","Воздающий за малое многим"],
["العلي","Аль-Алий","Всевышний"],
["الكبير","Аль-Кабир","Величайший"],
["الحفيظ","Аль-Хафиз","Хранящий всё"],
["المقيت","Аль-Мукит","Дарующий пропитание, Всевластный"],
["الحسيب","Аль-Хасиб","Достаточный, Требующий отчёта"],
["الجليل","Аль-Джалиль","Величественный"],
["الكريم","Аль-Карим","Щедрый"],
["الرقيب","Ар-Ракиб","Наблюдающий за всем"],
["المجيب","Аль-Муджиб","Отвечающий на мольбы"],
["الواسع","Аль-Васи","Всеобъемлющий"],
["الحكيم","Аль-Хаким","Мудрый"],
["الودود","Аль-Вадуд","Любящий Своих рабов"],
["المجيد","Аль-Маджид","Славный"],
["الباعث","Аль-Баис","Воскрешающий мёртвых"],
["الشهيد","Аш-Шахид","Свидетель всего"],
["الحق","Аль-Хакк","Истинный, Вечная истина"],
["الوكيل","Аль-Вакиль","Попечитель, на Кого полагаются"],
["القوي","Аль-Кавий","Сильный"],
["المتين","Аль-Матин","Незыблемый, Прочный"],
["الولي","Аль-Валий","Покровитель верующих"],
["الحميد","Аль-Хамид","Достохвальный"],
["المحصي","Аль-Мухси","Исчисляющий всё"],
["المبدئ","Аль-Мубди","Начинающий творение"],
["المعيد","Аль-Муид","Возвращающий к жизни"],
["المحيي","Аль-Мухйи","Оживляющий"],
["المميت","Аль-Мумит","Умерщвляющий"],
["الحي","Аль-Хайй","Вечно Живой"],
["القيوم","Аль-Каййум","Сущий, Держатель всего"],
["الواجد","Аль-Ваджид","Находящий, ни в чём не нуждающийся"],
["الماجد","Аль-Мааджид","Благородный"],
["الواحد","Аль-Вахид","Единственный"],
["الصمد","Ас-Самад","Самодостаточный, к Кому обращаются"],
["القادر","Аль-Кадир","Всемогущий"],
["المقتدر","Аль-Муктадир","Могущественный во всём"],
["المقدم","Аль-Мукаддим","Выдвигающий вперёд, кого пожелает"],
["المؤخر","Аль-Муаххир","Отодвигающий, кого пожелает"],
["الأول","Аль-Авваль","Первый — до Него ничего не было"],
["الآخر","Аль-Ахир","Последний — после Него ничего не будет"],
["الظاهر","Аз-Захир","Явный, Очевидный"],
["الباطن","Аль-Батин","Скрытый от взоров"],
["الوالي","Аль-Вали","Правитель всего"],
["المتعالي","Аль-Мутаали","Превознесённый над всем"],
["البر","Аль-Барр","Благодетельный"],
["التواب","Ат-Тавваб","Принимающий покаяние"],
["المنتقم","Аль-Мунтаким","Воздающий непокорным"],
["العفو","Аль-Афувв","Изглаживающий грехи"],
["الرؤوف","Ар-Рауф","Сострадательный"],
["مالك الملك","Малик-уль-Мульк","Владыка всякого владычества"],
["ذو الجلال والإكرام","Зу-ль-Джаляли валь-Икрам","Обладатель величия и почёта"],
["المقسط","Аль-Муксит","Воздающий по справедливости"],
["الجامع","Аль-Джами","Собирающий людей в Судный день"],
["الغني","Аль-Ганий","Богатый, ни в чём не нуждающийся"],
["المغني","Аль-Мугни","Обогащающий, кого пожелает"],
["المانع","Аль-Мани","Удерживающий зло и вред"],
["الضار","Ад-Дарр","Вредящий по Своей мудрости"],
["النافع","Ан-Нафи","Приносящий пользу"],
["النور","Ан-Нур","Свет небес и земли"],
["الهادي","Аль-Хади","Ведущий прямым путём"],
["البديع","Аль-Бади","Бесподобный Творец"],
["الباقي","Аль-Баки","Вечный, Пребывающий"],
["الوارث","Аль-Варис","Наследующий всё сущее"],
["الرشيد","Ар-Рашид","Направляющий к правильному"],
["الصبور","Ас-Сабур","Терпеливый к ослушникам"]
];

function namesStart() {
  let s = store.get('names_start');
  if (!s) {
    const d = new Date();
    s = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    store.set('names_start', s);
  }
  return s;
}
function dayIdx() {
  const [y, m, dd] = namesStart().split('-').map(Number);
  const t0 = new Date(y, m - 1, dd);
  const t1 = new Date(); t1.setHours(0, 0, 0, 0);
  return (((Math.floor((t1 - t0) / 864e5)) % ALLAH_NAMES.length) + ALLAH_NAMES.length) % ALLAH_NAMES.length;
}
let nameIdx = dayIdx();

function renderName() {
  const [ar, tr, ru] = ALLAH_NAMES[nameIdx];
  const dict = I18N[currentLang] || I18N.ru;
  document.getElementById('nameAr').textContent = ar;
  document.getElementById('nameTr').textContent = tr;
  document.getElementById('nameRu').textContent = ru;
  document.getElementById('nameNum').textContent = (dict.nameNumOf || '№ {n} из 99').replace('{n}', nameIdx + 1);
  document.getElementById('nameDayLabel').textContent = (nameIdx === dayIdx())
    ? (dict.nameDayLabelToday || 'Имя сегодняшнего дня')
    : (dict.nameDayLabelSelected || 'Выбранное имя');
}
document.getElementById('btnNamePrev').onclick = () => { nameIdx = (nameIdx + ALLAH_NAMES.length - 1) % ALLAH_NAMES.length; renderName(); };
document.getElementById('btnNameNext').onclick = () => { nameIdx = (nameIdx + 1) % ALLAH_NAMES.length; renderName(); };
document.getElementById('btnNameListen').onclick = () => speakArabic(ALLAH_NAMES[nameIdx][0]);
document.getElementById('btnNameReset').onclick = () => {
  const d = new Date();
  store.set('names_start', `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
  nameIdx = dayIdx(); renderName();
};
renderName();

(function buildNamesGrid() {
  const g = document.getElementById('namesGrid');
  ALLAH_NAMES.forEach((nm, i) => {
    const b = document.createElement('button');
    b.className = 'btn btn-ghost';
    b.style.cssText = 'padding:8px 4px; font-size:13px; margin:0;';
    b.innerHTML = `<span style="font-size:16px;">${nm[0]}</span><br><small>${i + 1}. ${nm[1]}</small>`;
    b.onclick = () => {
      nameIdx = i; renderName();
      document.getElementById('p-names').scrollIntoView({ behavior: 'smooth' });
    };
    g.appendChild(b);
  });
})();

function dhikrKey() {
  const d = new Date();
  return `dhikr_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function renderDhikr() {
  const c = parseInt(store.get(dhikrKey()) || '0', 10);
  document.getElementById('dhikrCount').textContent = c;
  document.getElementById('dhikrBar').style.width = Math.min(100, c / 99 * 100) + '%';
}
document.getElementById('btnDhikr').onclick = () => {
  const k = dhikrKey();
  let c = parseInt(store.get(k) || '0', 10) + 1;
  store.set(k, String(c));
  renderDhikr();
  if (c === 99 && navigator.vibrate) navigator.vibrate(200);
};
document.getElementById('btnDhikrReset').onclick = () => { store.set(dhikrKey(), '0'); renderDhikr(); };
renderDhikr();

// ==========================================
// 8b. РЕЖИМ ЗАУЧИВАНИЯ (КВИЗ)
// ==========================================
let quizIdx = 0;
let quizAnswered = false;

function quizScore() {
  try { return JSON.parse(store.get('asma_score') || '{"c":0,"t":0}'); } catch { return {c:0,t:0}; }
}
function quizScoreSave(s) { store.set('asma_score', JSON.stringify(s)); }
function renderQuizScore() {
  const s = quizScore();
  const dict = I18N[currentLang] || I18N.ru;
  document.getElementById('quizScore').textContent = `${dict.quizScoreLabel || 'Счёт:'} ${s.c} / ${s.t}`;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startQuiz(idx) {
  quizIdx = idx;
  quizAnswered = false;
  const [ar, tr, ru] = ALLAH_NAMES[idx];
  document.getElementById('quizAr').textContent = ar;
  document.getElementById('quizResult').textContent = '';

  // 3 неправильных варианта из остальных имён
  const others = ALLAH_NAMES.map((n, i) => i).filter(i => i !== idx);
  const picked = shuffle(others).slice(0, 3).map(i => ALLAH_NAMES[i][2]);
  const options = shuffle([ru, ...picked]);

  const container = document.getElementById('quizOptions');
  container.innerHTML = '';
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost';
    btn.style.cssText = 'padding:10px 6px; font-size:13px; text-align:center; line-height:1.3;';
    btn.textContent = opt;
    btn.onclick = () => {
      if (quizAnswered) return;
      quizAnswered = true;
      const s = quizScore();
      s.t++;
      const correct = (opt === ru);
      if (correct) { s.c++; btn.style.background = '#166534'; btn.style.color = '#fff'; }
      else { btn.style.background = '#7f1d1d'; btn.style.color = '#fff'; }
      quizScoreSave(s);
      renderQuizScore();
      const dict = I18N[currentLang] || I18N.ru;
      document.getElementById('quizResult').innerHTML = correct
        ? `${dict.quizCorrect || '✅ Верно!'} <b>${tr}</b>`
        : `${dict.quizIncorrect || '❌ Нет.'} <b>${tr}</b> — ${ru}`;
      // Следующий вопрос через 1.5 сек
      setTimeout(() => startQuiz((quizIdx + 1) % ALLAH_NAMES.length), 1500);
    };
    container.appendChild(btn);
  });
  renderQuizScore();
}

startQuiz(dayIdx());

document.getElementById('btnQuizReset').onclick = () => {
  quizScoreSave({c:0,t:0});
  renderQuizScore();
  startQuiz(dayIdx());
};

// ==========================================
// 8c. ХИДЖРИ-КАЛЕНДАРЬ НА МЕСЯЦ
// ==========================================
const HIJRI_MONTHS_RU = ['', 'Мухаррам', 'Сафар', 'Раби аль-авваль', 'Раби ас-сани', 'Джумада аль-уля', 'Джумада аль-ахира', 'Раджаб', 'Шаабан', 'Рамадан', 'Шавваль', 'Зуль-каада', 'Зуль-хиджа'];
const GREG_MONTHS_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

const CAL_LOCALES = {
  ru: {
    weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    gregMonths: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    hijriMonths: ['', 'Мухаррам', 'Сафар', 'Раби аль-авваль', 'Раби ас-сани', 'Джумада аль-уля', 'Джумада аль-ахира', 'Раджаб', 'Шаабан', 'Рамадан', 'Шавваль', 'Зуль-каада', 'Зуль-хиджа'],
    yearSuffix: 'г.х.'
  },
  tt: {
    weekdays: ['Дш', 'Сш', 'Чш', 'Пҗ', 'Җм', 'Шб', 'Як'],
    gregMonths: ['Гыйнвар', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    hijriMonths: ['', 'Мөхәррәм', 'Сәфәр', 'Рабигыль-әүвәл', 'Рабигыль-ахыр', 'Җөмәдел-әүвәл', 'Җөмәдел-ахыр', 'Рәҗәб', 'Шәгъбан', 'Рамазан', 'Шәүвәл', 'Зөлкәгъдә', 'Зөлхиҗҗә'],
    yearSuffix: 'һ.ел'
  },
  en: {
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    gregMonths: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    hijriMonths: ['', 'Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Sha\'ban', 'Ramadan', 'Shawwal', 'Dhu al-Qi\'dah', 'Dhu al-Hijjah'],
    yearSuffix: 'AH'
  }
};

let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();

function getHijriDate(date) {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
    const parts = fmt.formatToParts(date);
    let hd = 1, hm = 1, hy = 1448;
    for (const p of parts) {
      if (p.type === 'day') hd = parseInt(p.value, 10);
      if (p.type === 'month') hm = parseInt(p.value, 10);
      if (p.type === 'year') hy = parseInt(p.value, 10);
    }
    return { day: hd, month: hm, year: hy };
  } catch(e) {
    return { day: 1, month: 1, year: 1448 };
  }
}

const ISLAMIC_EVENTS = {
  ru: {
    qadr: 'Ляйлятуль-кадр (Ночь Могущества) ⭐',
    ramadan: 'Священный месяц Рамадан (Пост) 🌙',
    eidFitr: 'Ураза-байрам (Ид аль-Фитр) 🎉',
    arafa: 'День Арафа 🕋',
    eidAdha: 'Курбан-байрам (Ид аль-Адха) 🐑',
    newYear: 'Мусульманский Новый Год 🌙',
    ashura: 'День Ашура 🤲',
    mawlid: 'Мавлид ан-Наби (Рождение Пророка ﷺ) 🌸',
    isra: 'Исра и Мирадж 🌌',
    baraat: 'Ночь Бараат 🕊️'
  },
  tt: {
    qadr: 'Кадер кичәсе ⭐',
    ramadan: 'Изге Рамазан ае (Ураза) 🌙',
    eidFitr: 'Ураза гаете (Гайдел-фитыр) 🎉',
    arafa: 'Гарәфә көне 🕋',
    eidAdha: 'Корбан гаете (Гайдел-әдха) 🐑',
    newYear: 'Мөселманнарның Яңа елы 🌙',
    ashura: 'Гайшүрә көне 🤲',
    mawlid: 'Мәүлид бәйрәме 🌸',
    isra: 'Исра вә Мигъраҗ 🌌',
    baraat: 'Бәраәт кичәсе 🕊️'
  },
  en: {
    qadr: 'Laylat al-Qadr (Night of Power) ⭐',
    ramadan: 'Holy Month of Ramadan (Fasting) 🌙',
    eidFitr: 'Eid al-Fitr 🎉',
    arafa: 'Day of Arafah 🕋',
    eidAdha: 'Eid al-Adha 🐑',
    newYear: 'Islamic New Year 🌙',
    ashura: 'Day of Ashura 🤲',
    mawlid: 'Mawlid an-Nabi (Prophet\'s Birthday) 🌸',
    isra: 'Isra and Mi\'raj 🌌',
    baraat: 'Mid-Sha\'ban (Laylat al-Bara\'at) 🕊️'
  }
};

function getIslamicEvent(hd, hm, lang = currentLang) {
  const evs = ISLAMIC_EVENTS[lang] || ISLAMIC_EVENTS.ru;
  if (hm === 9) {
    if (hd === 27) return evs.qadr;
    return evs.ramadan;
  }
  if (hm === 10 && hd === 1) return evs.eidFitr;
  if (hm === 12) {
    if (hd === 9) return evs.arafa;
    if (hd >= 10 && hd <= 13) return evs.eidAdha;
  }
  if (hm === 1 && hd === 1) return evs.newYear;
  if (hm === 1 && hd === 10) return evs.ashura;
  if (hm === 3 && hd === 12) return evs.mawlid;
  if (hm === 7 && hd === 27) return evs.isra;
  if (hm === 8 && hd === 15) return evs.baraat;
  return null;
}

function renderHijriCalendar(year, month) {
  calYear = year;
  calMonth = month;
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const totalDays = lastDay.getDate();

  const hFirst = getHijriDate(firstDay);
  const hLast = getHijriDate(lastDay);

  const loc = CAL_LOCALES[currentLang] || CAL_LOCALES.ru;
  const monthTitle = `${loc.gregMonths[month]} ${year}`;
  const hijriTitle = (hFirst.month === hLast.month)
    ? `${loc.hijriMonths[hFirst.month]} ${hFirst.year} ${loc.yearSuffix}`
    : `${loc.hijriMonths[hFirst.month]} / ${loc.hijriMonths[hLast.month]} ${hLast.year} ${loc.yearSuffix}`;

  document.getElementById('calMonthTitle').textContent = monthTitle;
  document.getElementById('calHijriTitle').textContent = hijriTitle;

  const wkGrid = document.getElementById('calWeekdays');
  if (wkGrid) {
    wkGrid.innerHTML = loc.weekdays.map(w => `<div class="cal-head">${w}</div>`).join('');
  }

  const grid = document.getElementById('calDaysGrid');
  grid.innerHTML = '';

  let startDayOfWeek = (firstDay.getDay() + 6) % 7;

  const prevMonthLastDay = new Date(year, month, 0).getDate();
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const d = prevMonthLastDay - i;
    const dateObj = new Date(year, month - 1, d);
    const h = getHijriDate(dateObj);
    const el = document.createElement('div');
    el.className = 'cal-day other-month';
    el.innerHTML = `<div>${d}</div><div class="cal-hijri-num">${h.day}</div>`;
    grid.appendChild(el);
  }

  const today = new Date();
  const isCurrentMonth = (today.getFullYear() === year && today.getMonth() === month);

  for (let day = 1; day <= totalDays; day++) {
    const dateObj = new Date(year, month, day);
    const h = getHijriDate(dateObj);
    const ev = getIslamicEvent(h.day, h.month);

    const el = document.createElement('div');
    let cls = 'cal-day';
    if (isCurrentMonth && today.getDate() === day) cls += ' today';
    if (h.month === 9) cls += ' ramadan';
    if ((h.month === 9 && h.day === 27) || (h.month === 10 && h.day === 1) || (h.month === 12 && h.day >= 9 && h.day <= 13)) cls += ' holiday';
    el.className = cls;

    let badge = '';
    if (h.month === 9 && h.day === 27) badge = '<span class="cal-badge">⭐</span>';
    else if (h.month === 9) badge = '<span class="cal-badge">🌙</span>';
    else if (h.month === 10 && h.day === 1) badge = '<span class="cal-badge">🎉</span>';
    else if (h.month === 12 && h.day >= 10 && h.day <= 13) badge = '<span class="cal-badge">🐑</span>';

    el.innerHTML = `<div>${day}</div><div class="cal-hijri-num">${h.day}</div>${badge}`;
    el.onclick = () => {
      const d = I18N[currentLang] || I18N.ru;
      document.getElementById('calDetailGreg').textContent = `${day} ${loc.gregMonths[month]} ${year}`;
      document.getElementById('calDetailHijri').textContent = `${h.day} ${loc.hijriMonths[h.month]} ${h.year} ${loc.yearSuffix}`;
      const evEl = document.getElementById('calDetailEvent');
      evEl.textContent = ev ? `✨ ${ev}` : (h.month === 9 ? (d.ramadanFastDay || '🌙 День поста Рамадана') : (d.regularDay || 'Обычный день'));
    };
    grid.appendChild(el);
  }

  const selectDay = isCurrentMonth ? today.getDate() : 1;
  const initDate = new Date(year, month, selectDay);
  const initH = getHijriDate(initDate);
  const initEv = getIslamicEvent(initH.day, initH.month);
  const d = I18N[currentLang] || I18N.ru;
  document.getElementById('calDetailGreg').textContent = `${selectDay} ${loc.gregMonths[month]} ${year}`;
  document.getElementById('calDetailHijri').textContent = `${initH.day} ${loc.hijriMonths[initH.month]} ${initH.year} ${loc.yearSuffix}`;
  document.getElementById('calDetailEvent').textContent = initEv ? `✨ ${initEv}` : (initH.month === 9 ? (d.ramadanFastDay || '🌙 День поста Рамадана') : (d.regularDay || 'Обычный день'));
}

document.getElementById('btnCalPrev').onclick = () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderHijriCalendar(calYear, calMonth);
};
document.getElementById('btnCalNext').onclick = () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderHijriCalendar(calYear, calMonth);
};
document.getElementById('btnCalToday').onclick = () => {
  const n = new Date();
  renderHijriCalendar(n.getFullYear(), n.getMonth());
};

try {
  renderHijriCalendar(calYear, calMonth);
} catch (e) {
  console.error('Ошибка инициализации календаря:', e);
}

// ==========================================
// 8d. МЕЧЕТИ РЯДОМ (OVERPASS API + LEAFLET + FALLBACK)
// ==========================================
let mosquesMapInstance = null;
let mosquesLayerGroup = null;

const FALLBACK_MOSQUES = [
  { name: 'Масджид аль-Харам', lat: 21.4225, lon: 39.8262, addr: 'Мекка' },
  { name: 'Масджид ан-Набави', lat: 24.4672, lon: 39.6111, addr: 'Медина' },
  { name: 'Мечеть Аль-Акса', lat: 31.7761, lon: 35.2358, addr: 'Иерусалим' },
  { name: 'Голубая мечеть (Султанахмет)', lat: 41.0054, lon: 28.9768, addr: 'Стамбул' },
  { name: 'Мечеть Кул Шариф', lat: 55.7826, lon: 49.1216, addr: 'Казань, Кремль' },
  { name: 'Московская Соборная мечеть', lat: 55.7791, lon: 37.6269, addr: 'г. Москва, Выползов пер., 7' },
  { name: 'Историческая мечеть', lat: 55.7410, lon: 37.6339, addr: 'г. Москва, Большая Татарская ул., 28' },
  { name: 'Мемориальная мечеть', lat: 55.7314, lon: 37.5050, addr: 'г. Москва, Поклонная гора' },
  { name: 'Мечеть «Ярдәм»', lat: 55.8596, lon: 37.6018, addr: 'г. Москва, ул. Хачатуряна, 8' }
];

function calcHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Имена/адреса мечетей приходят из публичных OSM-данных — экранируем перед innerHTML
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function initMosquesMap(centerLat, centerLon) {
  if (typeof L === 'undefined') return;
  const mapEl = document.getElementById('mosquesMap');
  if (!mapEl) return;
  if (!mosquesMapInstance) {
    try {
      mosquesMapInstance = L.map('mosquesMap').setView([centerLat, centerLon], 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '© OpenStreetMap'
      }).addTo(mosquesMapInstance);
      mosquesLayerGroup = L.layerGroup().addTo(mosquesMapInstance);
    } catch(e) {
      console.warn('Leaflet init error:', e);
    }
  } else {
    try {
      mosquesMapInstance.setView([centerLat, centerLon], 12);
      mosquesMapInstance.invalidateSize();
    } catch(e) {}
  }
}

async function searchNearbyMosques() {
  const dict = I18N[currentLang] || I18N.ru;
  const statusEl = document.getElementById('mosquesStatus');
  const listEl = document.getElementById('mosquesList');
  statusEl.textContent = dict.mosquesSearching || '🔍 Поиск мечетей через Overpass API (25 км)…';

  const userLat = S.lat;
  const userLon = S.lon;
  initMosquesMap(userLat, userLon);

  let mosques = [];
  const opController = new AbortController();
  const opTimeout = setTimeout(() => opController.abort(), 15000);
  try {
    const q = `[out:json][timeout:12];(node["amenity"="place_of_worship"]["religion"="muslim"](around:25000,${userLat},${userLon});way["amenity"="place_of_worship"]["religion"="muslim"](around:25000,${userLat},${userLon}););out center 25;`;
    const res = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q), { signal: opController.signal });
    if (!res.ok) throw new Error('Overpass status ' + res.status);
    const data = await res.json();
    if (data && data.elements && data.elements.length > 0) {
      mosques = data.elements.map(el => {
        const mLat = el.lat || (el.center && el.center.lat);
        const mLon = el.lon || (el.center && el.center.lon);
        const name = (el.tags && (el.tags.name || el.tags['name:ru'] || el.tags['name:en'])) || 'Мечеть';
        const addr = (el.tags && (el.tags['addr:street'] || el.tags['addr:city'])) || '';
        return { name, lat: mLat, lon: mLon, addr };
      }).filter(m => m.lat && m.lon);
    }
  } catch(e) {
    console.warn('Overpass fetch failed, using fallback:', e);
  } finally {
    clearTimeout(opTimeout);
  }

  // Fallback if 0 found or offline
  if (mosques.length === 0) {
    statusEl.innerHTML = dict.mosquesFallbackNotice || '⚠️ Показаны известные ориентиры мечетей (офлайн/заглушка):';
    mosques = FALLBACK_MOSQUES;
  } else {
    statusEl.textContent = (dict.mosquesFound || '✅ Найдено мечетей рядом: {n}').replace('{n}', mosques.length);
  }

  // Calculate distance & sort
  mosques.forEach(m => {
    m.dist = calcHaversineKm(userLat, userLon, m.lat, m.lon);
  });
  mosques.sort((a, b) => a.dist - b.dist);

  // Update map markers
  if (mosquesLayerGroup && typeof L !== 'undefined') {
    mosquesLayerGroup.clearLayers();
    try {
      L.circleMarker([userLat, userLon], { radius: 8, color: '#d4af37', fillColor: '#22c55e', fillOpacity: 0.9 })
        .addTo(mosquesLayerGroup)
        .bindPopup(`<b>${dict.youAreHere || 'Вы здесь'}</b>`);

      mosques.slice(0, 15).forEach(m => {
        L.marker([m.lat, m.lon])
          .addTo(mosquesLayerGroup)
          .bindPopup(`<b>${escapeHtml(m.name)}</b><br>${m.dist.toFixed(1)} ${dict.kmUnit || 'км'}<br><a href="https://maps.google.com/?q=${m.lat},${m.lon}" target="_blank" rel="noopener">${dict.routeLink || 'Маршрут'}</a>`);
      });
    } catch(e) {}
  }

  // Render list
  listEl.innerHTML = '';
  mosques.slice(0, 15).forEach(m => {
    const item = document.createElement('div');
    item.className = 'mosque-item';
    const mapUrl = `https://maps.google.com/?q=${m.lat},${m.lon}`;
    item.innerHTML = `
      <div>
        <div class="mosque-name">🕌 ${escapeHtml(m.name)}</div>
        <div class="sub" style="margin-top:2px;">${m.addr ? escapeHtml(m.addr) + ' • ' : ''}<a href="${mapUrl}" target="_blank" rel="noopener" style="color:var(--gold); text-decoration:none;">${dict.routeLink || 'Построить маршрут ↗'}</a></div>
      </div>
      <div class="mosque-dist">${m.dist.toFixed(1)} ${dict.kmUnit || 'км'}</div>
    `;
    listEl.appendChild(item);
  });
}

document.getElementById('btnFindMosques').onclick = searchNearbyMosques;

// ==========================================
// 8e. СТАТИСТИКА И ТРЕКЕР НАМАЗОВ (STREAK)
// ==========================================
// TRACKER_PRAYERS is defined globally above

function getTodayTrackerKey(offsetDays = 0) {
  const d = new Date();
  if (offsetDays !== 0) d.setDate(d.getDate() + offsetDays);
  return `pt_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadTodayPrayers() {
  try {
    const raw = store.get(getTodayTrackerKey(0));
    return raw ? JSON.parse(raw) : {};
  } catch(e) {
    return {};
  }
}

function saveTodayPrayers(data) {
  store.set(getTodayTrackerKey(0), JSON.stringify(data));
}

function togglePrayerCheck(key) {
  const data = loadTodayPrayers();
  data[key] = !data[key];
  saveTodayPrayers(data);
  renderPrayerStats();
}

function renderPrayerStats() {
  const data = loadTodayPrayers();
  let completed = 0;
  const dict = I18N[currentLang] || I18N.ru;

  TRACKER_PRAYERS.forEach(k => {
    const btn = document.getElementById(`chk_${k}`);
    const shortName = getPrayerShortName(k, currentLang);
    const isDone = !!data[k];
    if (isDone) completed++;
    if (btn) {
      btn.innerHTML = `${shortName}<br><span id="chkIcon_${k}">${isDone ? '✓' : '○'}</span>`;
      btn.setAttribute('aria-label', shortName);
      btn.classList.toggle('checked', isDone);
    }
  });

  const bar = document.getElementById('prayerProgressBar');
  if (bar) bar.style.width = `${(completed / 5) * 100}%`;

  const txt = document.getElementById('prayerProgressText');
  if (txt) {
    const tpl = dict.completedOf || 'Выполнено: {c} из 5';
    txt.textContent = tpl.replace('{c}', completed);
  }

  let streak = 0;
  let d = 0;
  while (d < 365) {
    const dayKey = getTodayTrackerKey(-d);
    let dayCount = 0;
    try {
      const raw = store.get(dayKey);
      if (raw) {
        const obj = JSON.parse(raw);
        TRACKER_PRAYERS.forEach(k => { if (obj[k]) dayCount++; });
      }
    } catch(e) {}
    if (dayCount >= 3 || (d === 0 && dayCount > 0)) {
      streak++;
      d++;
    } else {
      break;
    }
  }

  const dotsContainer = document.getElementById('weekStreakDots');
  if (dotsContainer) {
    dotsContainer.innerHTML = '';
    for (let i = 6; i >= 0; i--) {
      const dayKey = getTodayTrackerKey(-i);
      let dayCount = 0;
      try {
        const raw = store.get(dayKey);
        if (raw) {
          const obj = JSON.parse(raw);
          TRACKER_PRAYERS.forEach(k => { if (obj[k]) dayCount++; });
        }
      } catch(e) {}
      const isDone = (dayCount >= 3);
      const dot = document.createElement('div');
      dot.className = isDone ? 'streak-dot active' : 'streak-dot';
      dot.title = (i === 0) ? `Сегодня: ${dayCount}/5` : `${i} дн. назад: ${dayCount}/5`;
      dotsContainer.appendChild(dot);
    }
  }

  const badge = document.getElementById('streakBadge');
  const sLang = I18N[currentLang] || I18N.ru;
  if (badge) badge.textContent = `🔥 ${sLang.streak}: ${streak} ${sLang.days}`;
}

renderPrayerStats();

// ==========================================
// 8f. АЯТ ДНЯ И ХАДИС ДНЯ (ПО 30, РОТАЦИЯ ПО ДНЮ ГОДА)
// ==========================================
const DAILY_AYAHS = [
  { ar: 'إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا', ru: 'Поистине, молитва предписана верующим в определенное время.', src: 'Сура Ан-Ниса, 4:103' },
  { ar: 'وَأَقِمِ الصَّلَاةَ لِذِكْرِي', ru: 'И совершай молитву, чтобы помнить обо Мне.', src: 'Сура Та Ха, 20:14' },
  { ar: 'فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ', ru: 'Поминайте Меня, и Я буду помнить о вас; благодарите Меня и не будьте неблагодарны.', src: 'Сура Аль-Бакара, 2:152' },
  { ar: 'وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ', ru: 'Обратитесь за помощью к терпению и молитве.', src: 'Сура Аль-Бакара, 2:45' },
  { ar: 'إِنَّ مَعَ الْعُسْرِ يُسْرًا', ru: 'Поистине, за каждой тягостью наступает облегчение.', src: 'Сура Аш-Шарх, 94:6' },
  { ar: 'وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ', ru: 'Тому, кто уповает на Аллаха, достаточно Его.', src: 'Сура Ат-Таляк, 65:3' },
  { ar: 'وَقُل رَّبِّ زِدْنِي عِلْمًا', ru: 'И говори: «Господи! Приумножь мои знания».', src: 'Сура Та Ха, 20:114' },
  { ar: 'إِنَّ اللَّهَ مَعَ الصَّابِرِينَ', ru: 'Поистине, Аллах — с терпеливыми.', src: 'Сура Аль-Бакара, 2:153' },
  { ar: 'ادْعُونِي أَسْتَجِبْ لَكُمْ', ru: 'Взывайте ко Мне, и Я отвечу вам.', src: 'Сура Гафир, 40:60' },
  { ar: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ', ru: 'Разве не поминанием Аллаха утешаются сердца?', src: 'Сура Ар-Раад, 13:28' },
  { ar: 'وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ', ru: 'А если Мои рабы спросят тебя обо Мне, то ведь Я близок.', src: 'Сура Аль-Бакара, 2:186' },
  { ar: 'وَرَحْمَتِي وَسِعَتْ كُلَّ شَيْءٍ', ru: 'Моя милость объемлет всякую вещь.', src: 'Сура Аль-Аграф, 7:156' },
  { ar: 'قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا عَلَىٰ أَنفُسِهِمْ لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ', ru: 'Скажи: «О рабы Мои, которые преступили против самих себя! Не отчаивайтесь в милости Аллаха».', src: 'Сура Аз-Зумар, 39:53' },
  { ar: 'وَقُولُوا لِلنَّاسِ حُسْنًا', ru: 'Говорите людям благое.', src: 'Сура Аль-Бакара, 2:83' },
  { ar: 'هَلْ جَزَاءُ الْإِحْسَانِ إِلَّا الْإِحْسَانُ', ru: 'Воздают ли за добро чем-либо, кроме добра?', src: 'Сура Ар-Рахман, 55:60' },
  { ar: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ', ru: 'Если вы будете благодарны, то Я непременно умножу вам благо.', src: 'Сура Ибрахим, 14:7' },
  { ar: 'وَتَوَكَّلْ عَلَى الْحَيِّ الَّذِي لَا يَمُوتُ', ru: 'И уповай на Живого, Который не умирает.', src: 'Сура Аль-Фуркан, 25:58' },
  { ar: 'إِنَّ اللَّهَ يُحِبُّ الْمُحْسِنِينَ', ru: 'Поистине, Аллах любит творящих добро.', src: 'Сура Аль-Бакара, 2:195' },
  { ar: 'وَأَحْسِنُوا إِنَّ اللَّهَ يُحِبُّ الْمُحْسِنِينَ', ru: 'И творите добро, ведь Аллах любит благодетелей.', src: 'Сура Аль-Бакара, 2:195' },
  { ar: 'فَسَبِّحْ بِحَمْدِ رَبِّكَ وَاسْتَغْفِرْهُ', ru: 'Восславь же хвалой Господа своего и проси у Него прощения.', src: 'Сура Ан-Наср, 110:3' },
  { ar: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ', ru: 'Достаточно нам Аллаха, и прекрасный Он Покровитель!', src: 'Сура Аль-Имран, 3:173' },
  { ar: 'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا', ru: 'Господь наш! Не уклоняй наши сердца после того, как наставил нас.', src: 'Сура Аль-Имран, 3:8' },
  { ar: 'إِنَّمَا الْمُؤْمِنُونَ إِخْوَةٌ', ru: 'Поистине, верующие — братья.', src: 'Сура Аль-Худжурат, 49:10' },
  { ar: 'وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ', ru: 'И нет мне успеха, кроме как от Аллаха.', src: 'Сура Худ, 11:88' },
  { ar: 'وَسَارِعُوا إِلَىٰ مَغْفِرَةٍ مِّن رَّبِّكُمْ', ru: 'И спешите к прощению от вашего Господа.', src: 'Сура Аль-Имран, 3:133' },
  { ar: 'وَتَعَاوَنُوا عَلَى الْبِرِّ وَالتَّقْوَىٰ', ru: 'Помогайте друг другу в благочестии и богобоязненности.', src: 'Сура Аль-Маида, 5:2' },
  { ar: 'إِنَّ اللَّهَ غَفُورٌ رَّحِيمٌ', ru: 'Поистине, Аллах — Прощающий, Милосердный.', src: 'Сура Аль-Бакара, 2:173' },
  { ar: 'وَالصُّبْحِ إِذَا تَنَفَّسَ', ru: 'И клянусь утром, когда оно начинает дышать!', src: 'Сура Ат-Таквир, 81:18' },
  { ar: 'وَمَا خَلَقْتُ الْجِنَّ وَالْإِنسَ إِلَّا لِيَعْبُدُونِ', ru: 'Я сотворил джиннов и людей только для того, чтобы они поклонялись Мне.', src: 'Сура Аз-Зарият, 51:56' },
  { ar: 'سَلَامٌ هِيَ حَتَّىٰ مَطْلَعِ الْفَجْرِ', ru: 'Она — мир и благополучие вплоть до наступления зари!', src: 'Сура Аль-Кадр, 97:5' }
];

const DAILY_HADITHS = [
  { ar: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ', ru: 'Поистине, дела оцениваются по намерениям.', src: 'Сахих аль-Бухари, 1' },
  { ar: 'أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ', ru: 'Самые любимые дела перед Аллахом — постоянные, даже если они малы.', src: 'Сахих аль-Бухари, 6464' },
  { ar: 'الطَّهُورُ شَطْرُ الإِيمَانِ', ru: 'Чистота — половина веры.', src: 'Сахих Муслим, 223' },
  { ar: 'الصَّلَاةُ نُورٌ', ru: 'Молитва — это свет.', src: 'Сахих Муслим, 223' },
  { ar: 'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ', ru: 'Кто верует в Аллаха и в Судный день, пусть говорит благое или молчит.', src: 'Сахих аль-Бухари, 6018' },
  { ar: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ', ru: 'Лучший из вас тот, кто изучает Коран и обучает ему других.', src: 'Сахих аль-Бухари, 5027' },
  { ar: 'لاَ يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ', ru: 'Не уверует никто из вас истинно, пока не пожелает брату того же, чего желает себе.', src: 'Сахих аль-Бухари, 13' },
  { ar: 'تَبَسُّمُكَ فِي وَجْهِ أَخِيكَ لَكَ صَدَقَةٌ', ru: 'Твоя улыбка брату — это милостыня (садака).', src: 'Джами ат-Тирмизи, 1956' },
  { ar: 'الْكَلِمَةُ الطَّيِّبَةُ صَدَقَةٌ', ru: 'Доброе слово — это милостыня.', src: 'Сахих аль-Бухари, 2989' },
  { ar: 'مَنْ لاَ يَرْحَمُ لاَ يُرْحَمُ', ru: 'Кто не проявляет милосердия, к тому не будет проявлено милосердие.', src: 'Сахих аль-Бухари, 5997' },
  { ar: 'الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ', ru: 'Истинный мусульманин — тот, от чьего языка и рук защищены другие.', src: 'Сахих аль-Бухари, 10' },
  { ar: 'يَسِّرُوا وَلاَ تُعَسِّرُوا، وَبَشِّرُوا وَلاَ تُنَفِّرُوا', ru: 'Облегчайте и не усложняйте; радуйте добрыми вестями и не отталкивайте.', src: 'Сахих аль-Бухари, 69' },
  { ar: 'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ طَرِيقًا إِلَى الْجَنَّةِ', ru: 'Кто вступил на путь поиска знаний, тому Аллах облегчит путь в Рай.', src: 'Сахих Муслим, 2699' },
  { ar: 'الدُّعَاءُ هُوَ الْعِبَادَةُ', ru: 'Мольба (дуа) — это суть поклонения.', src: 'Сунан Абу Дауд, 1479' },
  { ar: 'أَقْرَبُ مَا يَكُونُ الْعَبْدُ مِنْ رَبِّهِ وَهُوَ سَاجِدٌ', ru: 'Ближе всего раб к своему Господу находится во время земного поклона (суджуда).', src: 'Сахих Муслим, 482' },
  { ar: 'خِيَارُكُمْ خِيَارُكُمْ لِنِسَائِهِمْ', ru: 'Лучшие из вас — лучшие по отношению к своим семьям.', src: 'Джами ат-Тирмизи, 1162' },
  { ar: 'لاَ تَغْضَبْ', ru: 'Не гневайся.', src: 'Сахих аль-Бухари, 6116' },
  { ar: 'الْحَيَاءُ شُعْبَةٌ مِنَ الإِيمَانِ', ru: 'Скромность — ветвь веры.', src: 'Сахих Муслим, 35' },
  { ar: 'اتَّقِ اللَّهَ حَيْثُمَا كُنْتَ', ru: 'Бойся Аллаха, где бы ты ни был.', src: 'Джами ат-Тирмизи, 1987' },
  { ar: 'وَأَتْبِعِ السَّيِّئَةَ الْحَسَنَةَ تَمْحُهَا', ru: 'И вслед за плохим деянием соверши благое — оно сотрет его.', src: 'Джами ат-Тирмизи, 1987' },
  { ar: 'وَخَالِقِ النَّاسَ بِخُلُقٍ حَسَنٍ', ru: 'И относись к людям с наилучшим нравом.', src: 'Джами ат-Тирмизи, 1987' },
  { ar: 'كُلُّ مَعْرُوفٍ صَدَقَةٌ', ru: 'Всякое доброе дело — это садака (милостыня).', src: 'Сахих аль-Бухари, 6021' },
  { ar: 'الصَّبْرُ ضِيَاءٌ', ru: 'Терпение — это сияние.', src: 'Сахих Муслим, 223' },
  { ar: 'مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ', ru: 'Указавшему на благое полагается такая же награда, как и совершившему его.', src: 'Сахих Муслим, 1893' },
  { ar: 'عَجَبًا لأَمْرِ الْمُؤْمِنِ إِنَّ أَمْرَهُ كُلَّهُ خَيْرٌ', ru: 'Удивительно положение верующего: любое его дело обращается во благо.', src: 'Сахих Муслим, 2999' },
  { ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى', ru: 'О Аллах, поистине, я прошу у Тебя верного пути, богобоязненности, целомудрия и достатка.', src: 'Сахих Муслим, 2721' },
  { ar: 'مَنْ صَلَّى عَلَيَّ صَلاَةً صَلَّى اللَّهُ عَلَيْهِ بِهَا عَشْرًا', ru: 'Кто призовет на меня благословение один раз, того Аллах благословит десятикратно.', src: 'Сахих Муслим, 384' },
  { ar: 'رِضَا الرَّبِّ فِي رِضَا الْوَالِدِ', ru: 'Довольство Господа — в довольстве родителей.', src: 'Джами ат-Тирмизи, 1899' },
  { ar: 'الْجَنَّةُ تَحْتَ أَقْدَامِ الأُمَّهَاتِ', ru: 'Рай находится под ногами матерей.', src: 'Сунан ан-Насаи, 3104' },
  { ar: 'أَفْشُوا السَّلاَمَ بَيْنَكُمْ', ru: 'Распространяйте мир (салям) между собой.', src: 'Сахих Муслим, 54' }
];

let inspireMode = 'ayah';
let inspireOffset = 0;

function getDayOfYear(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date - start;
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.floor(diff / oneDay);
}

function renderDailyInspiration() {
  const dayOfYear = getDayOfYear();
  const idx = ((dayOfYear + inspireOffset) % 30 + 30) % 30;
  const item = (inspireMode === 'ayah') ? DAILY_AYAHS[idx] : DAILY_HADITHS[idx];

  const arEl = document.getElementById('inspireAr');
  const ruEl = document.getElementById('inspireRu');
  const srcEl = document.getElementById('inspireSource');
  const numEl = document.getElementById('inspireNum');
  const dict = I18N[currentLang] || I18N.ru;

  if (arEl) arEl.textContent = item.ar;
  if (ruEl) ruEl.textContent = item.ru;
  if (srcEl) srcEl.textContent = item.src;
  if (numEl) {
    const typeLabel = (inspireMode === 'ayah') ? (dict.inspireAyahLabel || 'Аят') : (dict.inspireHadithLabel || 'Хадис');
    const ofLabel = dict.inspireOf || 'из';
    const dayLabel = dict.inspireDay || 'день';
    numEl.textContent = `${typeLabel} ${idx + 1} ${ofLabel} 30 (${dayLabel} ${dayOfYear})`;
  }

  const btnA = document.getElementById('btnInspireAyah');
  const btnH = document.getElementById('btnInspireHadith');
  if (btnA) btnA.className = 'btn btn-ghost ' + (inspireMode === 'ayah' ? 'active' : '');
  if (btnH) btnH.className = 'btn btn-ghost ' + (inspireMode === 'hadith' ? 'active' : '');
}

function switchInspireMode(mode) {
  inspireMode = mode;
  renderDailyInspiration();
}

function stepInspire(d) {
  inspireOffset += d;
  renderDailyInspiration();
}

renderDailyInspiration();

// ==========================================
// 8g. ТЕМЫ ОФОРМЛЕНИЯ (GOLD / GREEN / MONO)
// ==========================================
function setAppTheme(theme) {
  document.body.classList.remove('theme-green', 'theme-mono');
  if (theme === 'green') document.body.classList.add('theme-green');
  if (theme === 'mono') document.body.classList.add('theme-mono');
  store.set('app_theme', theme);
  ['Gold', 'Green', 'Mono'].forEach(t => {
    const b = document.getElementById('btnTheme' + t);
    if (b) b.classList.toggle('active', t.toLowerCase() === theme);
  });
}
const savedAppTheme = store.get('app_theme') || 'gold';
setAppTheme(savedAppTheme);
setAppLang(currentLang);

// ==========================================
// 8h. ОФЛАЙН-РАСЧЁТ, CSV ЭКСПОРТ И ПЕЧАТЬ РАСПИСАНИЯ
// ==========================================
// calcOfflinePrayerTimes moved to top for instant 0ms offline availability

async function getMonthScheduleData(year, month) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  let apiDays = null;
  const calController = new AbortController();
  const calTimeout = setTimeout(() => calController.abort(), 10000);
  try {
    const url = `https://api.aladhan.com/v1/calendar/${year}/${month + 1}?latitude=${S.lat}&longitude=${S.lon}&method=${apiMethodNumber(S.method)}&school=${S.school}`;
    const res = await fetch(url, { signal: calController.signal });
    if (res.ok) {
      const data = await res.json();
      if (data && data.data) apiDays = data.data;
    }
  } catch (e) {
    console.warn('Aladhan calendar API offline, using local math fallback:', e);
  } finally {
    clearTimeout(calTimeout);
  }

  const daysList = [];
  for (let day = 1; day <= lastDay; day++) {
    const dateObj = new Date(year, month, day);
    const h = getHijriDate(dateObj);
    let t = null;
    if (apiDays && apiDays[day - 1] && apiDays[day - 1].timings) {
      const at = apiDays[day - 1].timings;
      t = {
        Fajr: cleanPrayerTime(at.Fajr),
        Sunrise: cleanPrayerTime(at.Sunrise),
        Dhuhr: cleanPrayerTime(at.Dhuhr),
        Asr: cleanPrayerTime(at.Asr),
        Maghrib: cleanPrayerTime(at.Maghrib),
        Isha: cleanPrayerTime(at.Isha)
      };
    } else {
      t = calcOfflinePrayerTimes(S.lat, S.lon, dateObj, S.method, S.school);
    }
    daysList.push({
      day,
      dateObj,
      dateStr: `${String(day).padStart(2, '0')}.${String(month + 1).padStart(2, '0')}.${year}`,
      weekday: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][dateObj.getDay()],
      hijriStr: `${h.day} ${HIJRI_MONTHS_RU[h.month]} ${h.year} г.х.`,
      timings: t
    });
  }
  return daysList;
}

async function exportMonthlyCsv() {
  const y = (typeof calYear !== 'undefined') ? calYear : new Date().getFullYear();
  const m = (typeof calMonth !== 'undefined') ? calMonth : new Date().getMonth();
  const schedule = await getMonthScheduleData(y, m);

  let csv = '\uFEFF';
  csv += 'Дата;День;Хиджри;Фаджр;Восход;Зухр;Аср;Магриб;Иша\r\n';
  schedule.forEach(row => {
    csv += `${row.dateStr};${row.weekday};${row.hijriStr};${row.timings.Fajr};${row.timings.Sunrise};${row.timings.Dhuhr};${row.timings.Asr};${row.timings.Maghrib};${row.timings.Isha}\r\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `namaz_timetable_${String(m + 1).padStart(2, '0')}_${y}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function printSchedule() {
  const y = (typeof calYear !== 'undefined') ? calYear : new Date().getFullYear();
  const m = (typeof calMonth !== 'undefined') ? calMonth : new Date().getMonth();
  const schedule = await getMonthScheduleData(y, m);

  const container = document.getElementById('printScheduleContainer');
  if (!container) return;

  const monthName = GREG_MONTHS_RU[m];
  let html = `
    <div class="print-title">🕌 Расписание намаза — ${monthName} ${y}</div>
    <div class="print-sub">📍 Координаты: ${S.lat.toFixed(4)}, ${S.lon.toFixed(4)} • Метод: ${S.method} • Школа: Ханафи (1)</div>
    <table class="print-table">
      <thead>
        <tr>
          <th>Дата</th>
          <th>День</th>
          <th>Хиджри</th>
          <th>Фаджр</th>
          <th>Восход</th>
          <th>Зухр</th>
          <th>Аср</th>
          <th>Магриб</th>
          <th>Иша</th>
        </tr>
      </thead>
      <tbody>
  `;
  schedule.forEach(r => {
    html += `
      <tr>
        <td><b>${r.dateStr}</b></td>
        <td>${r.weekday}</td>
        <td>${r.hijriStr}</td>
        <td><b>${r.timings.Fajr}</b></td>
        <td>${r.timings.Sunrise}</td>
        <td><b>${r.timings.Dhuhr}</b></td>
        <td><b>${r.timings.Asr}</b></td>
        <td><b>${r.timings.Maghrib}</b></td>
        <td><b>${r.timings.Isha}</b></td>
      </tr>
    `;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;
  window.print();
}

// ==========================================
// 9. SERVICE WORKER И СТАРТ
// ==========================================
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js')
    .then(reg => console.log('SW зарегистрирован:', reg.scope))
    .catch(err => console.warn('Ошибка SW:', err));
}

// Загрузка расписания при запуске
loadTimings();
syncNativeLocation();

// Фоновое уточнение координат — ТОЛЬКО если разрешение уже было выдано и фиксация старше 24 ч
if (navigator.permissions && navigator.permissions.query) {
  try {
    navigator.permissions.query({ name: 'geolocation' }).then(result => {
      if (result && result.state === 'granted') {
        const lastFixTime = parseInt(store.get('loc_time'), 10) || 0;
        const hoursAgo = (Date.now() - lastFixTime) / (1000 * 60 * 60);
        if (hoursAgo > 24) {
          getBestLocation({ timeout: 12000 })
            .then(fix => {
              saveLocationFix(fix.lat, fix.lon, fix.accuracy, 'gps');
            })
            .catch(() => {});
        }
      }
    }).catch(() => {});
  } catch (e) {}
}

// ==========================================
// 11. КАЗА: ТРЕКЕР И КАЛЬКУЛЯТОР
// ==========================================
// QADA_PRAYERS is defined globally above
let qadaCalcTotals = null;

function qadaGet(k) {
  return Math.max(0, parseInt(store.get('qada_' + k) || '0', 10) || 0);
}

function qadaSet(k, v) {
  store.set('qada_' + k, Math.max(0, v));
  renderQada();
}

function qadaStep(k, d) {
  qadaSet(k, qadaGet(k) + d);
}

function renderQada() {
  const box = document.getElementById('qadaList');
  if (!box) return;
  box.innerHTML = '';
  let total = 0;
  const dict = I18N[currentLang] || I18N.ru;
  QADA_PRAYERS.forEach(k => {
    const n = qadaGet(k);
    total += n;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid #0d3b30;';
    row.innerHTML = `<span style="flex:1; font-size:14px;">${getPrayerName(k, currentLang)}</span>
      <b style="min-width:56px; text-align:right; color:${n > 0 ? 'var(--gold)' : 'var(--muted)'}; font-size:15px;">${n}</b>
      <button class="btn btn-ghost" style="padding:2px 12px;" onclick="qadaStep('${k}',-1)">−1</button>
      <button class="btn btn-ghost" style="padding:2px 12px;" onclick="qadaStep('${k}',1)">+1</button>`;
    box.appendChild(row);
  });
  const txt = document.getElementById('qadaTotal');
  if (txt) {
    txt.textContent = total > 0
      ? (dict.qadaLeftToRepay || 'Осталось возместить: {n}').replace('{n}', total)
      : (dict.qadaNoDebt || 'Долгов нет — альхамдулиллях!');
  }
}

function renderQadaPicks() {
  const box = document.getElementById('qadaPicks');
  if (!box) return;
  box.innerHTML = QADA_PRAYERS.map(k => {
    const prevCb = document.getElementById('qp_' + k);
    const checked = prevCb ? prevCb.checked : true;
    return `<label style="display:flex; align-items:center; gap:6px; font-size:13px;">
      <input type="checkbox" id="qp_${k}" ${checked ? 'checked' : ''}> ${getPrayerName(k, currentLang)}
    </label>`;
  }).join('');
}

const btnQadaCalc = document.getElementById('btnQadaCalc');
if (btnQadaCalc) {
  const toInput = document.getElementById('qadaTo');
  if (toInput) toInput.value = new Date().toISOString().slice(0, 10);
  renderQadaPicks();
  renderQada();

  btnQadaCalc.onclick = () => {
    const fromV = document.getElementById('qadaFrom').value;
    const toV = document.getElementById('qadaTo').value;
    const res = document.getElementById('qadaCalcResult');
    if (!fromV || !toV) { showToast('Укажите обе даты', 'error'); return; }
    const from = new Date(fromV + 'T00:00:00');
    const to = new Date(toV + 'T00:00:00');
    if (to < from) { showToast('Дата окончания раньше даты начала', 'error'); return; }
    const days = Math.floor((to - from) / 86400000) + 1;
    const picked = QADA_PRAYERS.filter(k => {
      const cb = document.getElementById('qp_' + k);
      return cb && cb.checked;
    });
    if (!picked.length) { showToast('Выберите хотя бы один намаз', 'error'); return; }
    qadaCalcTotals = { days, picked };
    const dict = I18N[currentLang] || I18N.ru;
    const daysStr = (dict.qadaDaysCount || 'Дней: <b>{n}</b>').replace('{n}', days);
    const totalStr = (dict.qadaTotalMissed || 'Всего пропущено: <b>{n}</b>').replace('{n}', days * picked.length);
    res.innerHTML = `${daysStr}<br>` +
      picked.map(k => `${getPrayerName(k, currentLang)}: <b>${days}</b>`).join('<br>') +
      `<br>${totalStr}`;
    document.getElementById('btnQadaAdd').disabled = false;
  };

  document.getElementById('btnQadaAdd').onclick = () => {
    if (!qadaCalcTotals) return;
    const { days, picked } = qadaCalcTotals;
    picked.forEach(k => qadaSet(k, qadaGet(k) + days));
    qadaCalcTotals = null;
    const dict = I18N[currentLang] || I18N.ru;
    document.getElementById('btnQadaAdd').disabled = true;
    document.getElementById('qadaCalcResult').textContent = dict.qadaAddedSuccess || '✔ Добавлено к счётчику';
    showToast(dict.qadaAddedSuccess || '✔ Добавлено к счётчику каза');
  };
}


// ==========================================
// 12. ЧТЕНИЕ КОРАНА (ТЕСТОВАЯ ВЕРСИЯ / MVP)
// ==========================================
const QURAN_SURAHS_INDEX = [[1,"Аль-Фатиха","Al-Faatiha","ٱلْفَاتِحَةِ",7,0,1],[2,"Аль-Бакара","Al-Baqara","البَقَرَةِ",286,7,0],[3,"Аль Имран","Aal-i-Imraan","آلِ عِمۡرَانَ",200,293,0],[4,"Ан-Ниса","An-Nisaa","النِّسَاءِ",176,493,0],[5,"Аль-Маида","Al-Maaida","المَائـِدَةِ",120,669,0],[6,"Аль-Анам","Al-An'aam","الأَنۡعَامِ",165,789,1],[7,"Аль-Араф","Al-A'raaf","الأَعۡرَافِ",206,954,1],[8,"Аль-Анфаль","Al-Anfaal","الأَنفَالِ",75,1160,0],[9,"Ат-Тауба","At-Tawba","التَّوۡبَةِ",129,1235,0],[10,"Юнус","Yunus","يُونُسَ",109,1364,1],[11,"Худ","Hud","هُودٍ",123,1473,1],[12,"Юсуф","Yusuf","يُوسُفَ",111,1596,1],[13,"Ар-Раад","Ar-Ra'd","الرَّعۡدِ",43,1707,0],[14,"Ибрахим","Ibrahim","إِبۡرَاهِيمَ",52,1750,1],[15,"Аль-Хиджр","Al-Hijr","الحِجۡرِ",99,1802,1],[16,"Ан-Нахль","An-Nahl","النَّحۡلِ",128,1901,1],[17,"Аль-Исра","Al-Israa","الإِسۡرَاءِ",111,2029,1],[18,"Аль-Кахф","Al-Kahf","الكَهۡفِ",110,2140,1],[19,"Марьям","Maryam","مَرۡيَمَ",98,2250,1],[20,"Та Ха","Taa-Haa","طه",135,2348,1],[21,"Аль-Анбия","Al-Anbiyaa","الأَنبِيَاءِ",112,2483,1],[22,"Аль-Хадж","Al-Hajj","الحَجِّ",78,2595,0],[23,"Аль-Муминун","Al-Muminoon","المُؤۡمِنُونَ",118,2673,1],[24,"Ан-Нур","An-Noor","النُّورِ",64,2791,0],[25,"Аль-Фуркан","Al-Furqaan","الفُرۡقَانِ",77,2855,1],[26,"Аш-Шуара","Ash-Shu'araa","الشُّعَرَاءِ",227,2932,1],[27,"Ан-Намль","An-Naml","النَّمۡلِ",93,3159,1],[28,"Аль-Касас","Al-Qasas","القَصَصِ",88,3252,1],[29,"Аль-Анкабут","Al-Ankaboot","العَنكَبُوتِ",69,3340,1],[30,"Ар-Рум","Ar-Room","الرُّومِ",60,3409,1],[31,"Лукман","Luqman","لُقۡمَانَ",34,3469,1],[32,"Ас-Саджда","As-Sajda","السَّجۡدَةِ",30,3503,1],[33,"Аль-Ахзаб","Al-Ahzaab","الأَحۡزَابِ",73,3533,0],[34,"Саба","Saba","سَبَإٍ",54,3606,1],[35,"Фатыр","Faatir","فَاطِرٍ",45,3660,1],[36,"Йа Син","Yaseen","يسٓ",83,3705,1],[37,"Ас-Саффат","As-Saaffaat","الصَّافَّاتِ",182,3788,1],[38,"Сад","Saad","صٓ",88,3970,1],[39,"Аз-Зумар","Az-Zumar","الزُّمَرِ",75,4058,1],[40,"Гафир","Ghafir","غَافِرٍ",85,4133,1],[41,"Фуссылят","Fussilat","فُصِّلَتۡ",54,4218,1],[42,"Аш-Шура","Ash-Shura","الشُّورَىٰ",53,4272,1],[43,"Аз-Зухруф","Az-Zukhruf","الزُّخۡرُفِ",89,4325,1],[44,"Ад-Духан","Ad-Dukhaan","الدُّخَانِ",59,4414,1],[45,"Аль-Джасия","Al-Jaathiya","الجَاثِيَةِ",37,4473,1],[46,"Аль-Ахкаф","Al-Ahqaf","الأَحۡقَافِ",35,4510,1],[47,"Мухаммад","Muhammad","مُحَمَّدٍ",38,4545,0],[48,"Аль-Фатх","Al-Fath","الفَتۡحِ",29,4583,0],[49,"Аль-Худжурат","Al-Hujuraat","الحُجُرَاتِ",18,4612,0],[50,"Каф","Qaaf","قٓ",45,4630,1],[51,"Аз-Зарият","Adh-Dhaariyat","الذَّارِيَاتِ",60,4675,1],[52,"Ат-Тур","At-Tur","الطُّورِ",49,4735,1],[53,"Ан-Наджм","An-Najm","النَّجۡمِ",62,4784,1],[54,"Аль-Камар","Al-Qamar","القَمَرِ",55,4846,1],[55,"Ар-Рахман","Ar-Rahmaan","الرَّحۡمَٰن",78,4901,0],[56,"Аль-Вакиа","Al-Waaqia","الوَاقِعَةِ",96,4979,1],[57,"Аль-Хадид","Al-Hadid","الحَدِيدِ",29,5075,0],[58,"Аль-Муджадила","Al-Mujaadila","المُجَادلَةِ",22,5104,0],[59,"Аль-Хашр","Al-Hashr","الحَشۡرِ",24,5126,0],[60,"Аль-Мумтахана","Al-Mumtahana","المُمۡتَحنَةِ",13,5150,0],[61,"Ас-Сафф","As-Saff","الصَّفِّ",14,5163,0],[62,"Аль-Джумуа","Al-Jumu'a","الجُمُعَةِ",11,5177,0],[63,"Аль-Мунафикун","Al-Munaafiqoon","المُنَافِقُونَ",11,5188,0],[64,"Ат-Тагабун","At-Taghaabun","التَّغَابُنِ",18,5199,0],[65,"Ат-Талак","At-Talaaq","الطَّلَاقِ",12,5217,0],[66,"Ат-Тахрим","At-Tahrim","التَّحۡرِيمِ",12,5229,0],[67,"Аль-Мульк","Al-Mulk","المُلۡكِ",30,5241,1],[68,"Аль-Калям","Al-Qalam","القَلَمِ",52,5271,1],[69,"Аль-Хакка","Al-Haaqqa","الحَاقَّةِ",52,5323,1],[70,"Аль-Мааридж","Al-Ma'aarij","المَعَارِجِ",44,5375,1],[71,"Нух","Nooh","نُوحٍ",28,5419,1],[72,"Аль-Джинн","Al-Jinn","الجِنِّ",28,5447,1],[73,"Аль-Муззаммиль","Al-Muzzammil","المُزَّمِّلِ",20,5475,1],[74,"Аль-Муддассир","Al-Muddaththir","المُدَّثِّرِ",56,5495,1],[75,"Аль-Кыяма","Al-Qiyaama","القِيَامَةِ",40,5551,1],[76,"Аль-Инсан","Al-Insaan","الإِنسَانِ",31,5591,0],[77,"Аль-Мурсалят","Al-Mursalaat","المُرۡسَلَاتِ",50,5622,1],[78,"Ан-Наба","An-Naba","النَّبَإِ",40,5672,1],[79,"Ан-Назиат","An-Naazi'aat","النَّازِعَاتِ",46,5712,1],[80,"Абаса","Abasa","عَبَسَ",42,5758,1],[81,"Ат-Таквир","At-Takwir","التَّكۡوِيرِ",29,5800,1],[82,"Аль-Инфитар","Al-Infitaar","الانفِطَارِ",19,5829,1],[83,"Аль-Мутаффифин","Al-Mutaffifin","المُطَفِّفِينَ",36,5848,1],[84,"Аль-Иншикак","Al-Inshiqaaq","الانشِقَاقِ",25,5884,1],[85,"Аль-Бурудж","Al-Burooj","البُرُوجِ",22,5909,1],[86,"Ат-Тарик","At-Taariq","الطَّارِقِ",17,5931,1],[87,"Аль-Аля","Al-A'laa","الأَعۡلَىٰ",19,5948,1],[88,"Аль-Гашия","Al-Ghaashiya","الغَاشِيَةِ",26,5967,1],[89,"Аль-Фаджар","Al-Fajr","الفَجۡرِ",30,5993,1],[90,"Аль-Баляд","Al-Balad","البَلَدِ",20,6023,1],[91,"Аш-Шамс","Ash-Shams","الشَّمۡسِ",15,6043,1],[92,"Аль-Лейл","Al-Lail","اللَّيۡلِ",21,6058,1],[93,"Ад-Духа","Ad-Dhuhaa","الضُّحَىٰ",11,6079,1],[94,"Аш-Шарх","Ash-Sharh","الشَّرۡحِ",8,6090,1],[95,"Ат-Тин","At-Tin","التِّينِ",8,6098,1],[96,"Аль-Аляк","Al-Alaq","العَلَقِ",19,6106,1],[97,"Аль-Кадр","Al-Qadr","القَدۡرِ",5,6125,1],[98,"Аль-Баййина","Al-Bayyina","البَيِّنَةِ",8,6130,0],[99,"Аз-Зальзаля","Az-Zalzala","الزَّلۡزَلَةِ",8,6138,0],[100,"Аль-Адият","Al-Aadiyaat","العَادِيَاتِ",11,6146,1],[101,"Аль-Кариа","Al-Qaari'a","القَارِعَةِ",11,6157,1],[102,"Ат-Такасур","At-Takaathur","التَّكَاثُرِ",8,6168,1],[103,"Аль-Аср","Al-Asr","العَصۡرِ",3,6176,1],[104,"Аль-Хумаза","Al-Humaza","الهُمَزَةِ",9,6179,1],[105,"Аль-Филь","Al-Fil","الفِيلِ",5,6188,1],[106,"Курайш","Quraish","قُرَيۡشٍ",4,6193,1],[107,"Аль-Маун","Al-Maa'un","المَاعُونِ",7,6197,1],[108,"Аль-Каусар","Al-Kawthar","الكَوۡثَرِ",3,6204,1],[109,"Аль-Кафирун","Al-Kaafiroon","الكَافِرُونَ",6,6207,1],[110,"Ан-Наср","An-Nasr","النَّصۡرِ",3,6213,0],[111,"Аль-Масад","Al-Masad","المَسَدِ",5,6216,1],[112,"Аль-Ихлас","Al-Ikhlaas","الإِخۡلَاصِ",4,6221,1],[113,"Аль-Фаляк","Al-Falaq","الفَلَقِ",5,6225,1],[114,"Ан-Нас","An-Naas","النَّاسِ",6,6230,1]];
const OFFLINE_QURAN_DATA = {"1":[{"n":1,"g":1,"ar":"﻿بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ","ru":"Во имя Аллаха, Милостивого, Милосердного!","en":"In the name of Allah, the Entirely Merciful, the Especially Merciful.","tt":"Рәхимле, шәфкатьле Аллаһ исеме белән.","tr":"Бисмилляхир-Рахманир-Рахим"},{"n":2,"g":2,"ar":"ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ","ru":"Хвала Аллаху, Господу миров,","en":"[All] praise is [due] to Allah, Lord of the worlds -","tt":"Барча мактау галәмнәрнең Раббысы Аллаһка булсын.","tr":"Альхамду лилляхи Раббиль-алямин"},{"n":3,"g":3,"ar":"ٱلرَّحْمَٰنِ ٱلرَّحِيمِ","ru":"Милостивому, Милосердному,","en":"The Entirely Merciful, the Especially Merciful,","tt":"Ул — Рәхимле һәм Шәфкатьле.","tr":"Ар-Рахманир-Рахим"},{"n":4,"g":4,"ar":"مَٰلِكِ يَوْمِ ٱلدِّينِ","ru":"Властелину Дня воздаяния!","en":"Sovereign of the Day of Recompense.","tt":"Хисап (җәза) көненең Хуҗасы.","tr":"Малики яумид-дин"},{"n":5,"g":5,"ar":"إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ","ru":"Тебе одному мы поклоняемся и Тебя одного молим о помощи.","en":"It is You we worship and You we ask for help.","tt":"Бары тик Сиңа гына гыйбадәт кылабыз һәм Сиңа гына ярдәм сорап мөрәҗәгать итәбез.","tr":"Иййака наъбуду ва иййака настаъин"},{"n":6,"g":6,"ar":"ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ","ru":"Веди нас прямым путем,","en":"Guide us to the straight path -","tt":"Безне туры юлга күндер,","tr":"Ихдинас-сыраталь-мустакым"},{"n":7,"g":7,"ar":"صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ","ru":"путем тех, кого Ты облагодетельствовал, не тех, на кого пал гнев, и не заблудших.","en":"The path of those upon whom You have bestowed favor, not of those who have evoked [Your] anger or of those who are astray.","tt":"Үзең нигъмәт биргән кешеләрнең юлына, Үзең ачуланган һәм адашканнарның юлына түгел.","tr":"Сыраталь-лязина анъамта аляйхим, гайриль-магдуби аляйхим ва ляд-даллин"}],"36":[{"n":1,"g":3706,"ar":"بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ يسٓ","ru":"Йа. Син.","en":"Ya, Seen."},{"n":2,"g":3707,"ar":"وَٱلْقُرْءَانِ ٱلْحَكِيمِ","ru":"Клянусь мудрым Кораном!","en":"By the wise Qur'an."},{"n":3,"g":3708,"ar":"إِنَّكَ لَمِنَ ٱلْمُرْسَلِينَ","ru":"Воистину, ты - один из посланников","en":"Indeed you, [O Muhammad], are from among the messengers,"},{"n":4,"g":3709,"ar":"عَلَىٰ صِرَٰطٍۢ مُّسْتَقِيمٍۢ","ru":"на прямом пути.","en":"On a straight path."},{"n":5,"g":3710,"ar":"تَنزِيلَ ٱلْعَزِيزِ ٱلرَّحِيمِ","ru":"Он ниспослан Могущественным, Милосердным,","en":"[This is] a revelation of the Exalted in Might, the Merciful,"},{"n":6,"g":3711,"ar":"لِتُنذِرَ قَوْمًۭا مَّآ أُنذِرَ ءَابَآؤُهُمْ فَهُمْ غَٰفِلُونَ","ru":"чтобы ты предостерег людей, отцов которых никто не предостерег, из-за чего они оставались беспечными невеждами.","en":"That you may warn a people whose forefathers were not warned, so they are unaware."},{"n":7,"g":3712,"ar":"لَقَدْ حَقَّ ٱلْقَوْلُ عَلَىٰٓ أَكْثَرِهِمْ فَهُمْ لَا يُؤْمِنُونَ","ru":"Относительно большинства из них сбылось Слово, и они не уверуют.","en":"Already the word has come into effect upon most of them, so they do not believe."},{"n":8,"g":3713,"ar":"إِنَّا جَعَلْنَا فِىٓ أَعْنَٰقِهِمْ أَغْلَٰلًۭا فَهِىَ إِلَى ٱلْأَذْقَانِ فَهُم مُّقْمَحُونَ","ru":"Воистину, Мы наложили на их шеи оковы до самого подбородка, и их головы задраны.","en":"Indeed, We have put shackles on their necks, and they are to their chins, so they are with heads [kept] aloft."},{"n":9,"g":3714,"ar":"وَجَعَلْنَا مِنۢ بَيْنِ أَيْدِيهِمْ سَدًّۭا وَمِنْ خَلْفِهِمْ سَدًّۭا فَأَغْشَيْنَٰهُمْ فَهُمْ لَا يُبْصِرُونَ","ru":"Мы установили преграду перед ними и преграду позади них и накрыли их покрывалом, и они не видят.","en":"And We have put before them a barrier and behind them a barrier and covered them, so they do not see."},{"n":10,"g":3715,"ar":"وَسَوَآءٌ عَلَيْهِمْ ءَأَنذَرْتَهُمْ أَمْ لَمْ تُنذِرْهُمْ لَا يُؤْمِنُونَ","ru":"Им все равно, предостерег ты их или не предостерег. Они не веруют.","en":"And it is all the same for them whether you warn them or do not warn them - they will not believe."},{"n":11,"g":3716,"ar":"إِنَّمَا تُنذِرُ مَنِ ٱتَّبَعَ ٱلذِّكْرَ وَخَشِىَ ٱلرَّحْمَٰنَ بِٱلْغَيْبِ ۖ فَبَشِّرْهُ بِمَغْفِرَةٍۢ وَأَجْرٍۢ كَرِيمٍ","ru":"Ты можешь предостеречь только того, кто последовал за Напоминанием и устрашился Милостивого, не видя Его воочию. Обрадуй его вестью о прощении и щедрой награде.","en":"You can only warn one who follows the message and fears the Most Merciful unseen. So give him good tidings of forgiveness and noble reward."},{"n":12,"g":3717,"ar":"إِنَّا نَحْنُ نُحْىِ ٱلْمَوْتَىٰ وَنَكْتُبُ مَا قَدَّمُوا۟ وَءَاثَٰرَهُمْ ۚ وَكُلَّ شَىْءٍ أَحْصَيْنَٰهُ فِىٓ إِمَامٍۢ مُّبِينٍۢ","ru":"Воистину, Мы оживляем мертвых и записываем то, что они совершили, и то, что они оставили после себя. Всякую вещь Мы подсчитали в ясном руководстве (Хранимой скрижали).","en":"Indeed, it is We who bring the dead to life and record what they have put forth and what they left behind, and all things We have enumerated in a clear register."},{"n":13,"g":3718,"ar":"وَٱضْرِبْ لَهُم مَّثَلًا أَصْحَٰبَ ٱلْقَرْيَةِ إِذْ جَآءَهَا ٱلْمُرْسَلُونَ","ru":"В качестве притчи приведи им жителей селения, к которым явились посланники.","en":"And present to them an example: the people of the city, when the messengers came to it -"},{"n":14,"g":3719,"ar":"إِذْ أَرْسَلْنَآ إِلَيْهِمُ ٱثْنَيْنِ فَكَذَّبُوهُمَا فَعَزَّزْنَا بِثَالِثٍۢ فَقَالُوٓا۟ إِنَّآ إِلَيْكُم مُّرْسَلُونَ","ru":"Когда Мы отправили к ним двух посланников, они сочли их лжецами, и тогда Мы подкрепили их третьим. Они сказали: «Воистину, мы посланы к вам».","en":"When We sent to them two but they denied them, so We strengthened them with a third, and they said, \"Indeed, we are messengers to you.\""},{"n":15,"g":3720,"ar":"قَالُوا۟ مَآ أَنتُمْ إِلَّا بَشَرٌۭ مِّثْلُنَا وَمَآ أَنزَلَ ٱلرَّحْمَٰنُ مِن شَىْءٍ إِنْ أَنتُمْ إِلَّا تَكْذِبُونَ","ru":"Они сказали: «Вы - такие же люди, как и мы. Милостивый ничего не ниспосылал, а вы всего лишь лжете».","en":"They said, \"You are not but human beings like us, and the Most Merciful has not revealed a thing. You are only telling lies.\""},{"n":16,"g":3721,"ar":"قَالُوا۟ رَبُّنَا يَعْلَمُ إِنَّآ إِلَيْكُمْ لَمُرْسَلُونَ","ru":"Они сказали: «Наш Господь знает, что мы действительно посланы к вам.","en":"They said, \"Our Lord knows that we are messengers to you,"},{"n":17,"g":3722,"ar":"وَمَا عَلَيْنَآ إِلَّا ٱلْبَلَٰغُ ٱلْمُبِينُ","ru":"На нас возложена только ясная передача откровения».","en":"And we are not responsible except for clear notification.\""},{"n":18,"g":3723,"ar":"قَالُوٓا۟ إِنَّا تَطَيَّرْنَا بِكُمْ ۖ لَئِن لَّمْ تَنتَهُوا۟ لَنَرْجُمَنَّكُمْ وَلَيَمَسَّنَّكُم مِّنَّا عَذَابٌ أَلِيمٌۭ","ru":"Они сказали: «Воистину, мы увидели в вас дурное предзнаменование. Если вы не прекратите, то мы непременно побьем вас камнями и вас коснутся мучительные страдания от нас».","en":"They said, \"Indeed, we consider you a bad omen. If you do not desist, we will surely stone you, and there will surely touch you, from us, a painful punishment.\""},{"n":19,"g":3724,"ar":"قَالُوا۟ طَٰٓئِرُكُم مَّعَكُمْ ۚ ��َئِن ذُكِّرْتُم ۚ بَلْ أَنتُمْ قَوْمٌۭ مُّسْرِفُونَ","ru":"Они сказали: «Ваше дурное предзнаменование обратится против вас самих. Неужели, если вас предостерегают, вы считаете это дурным предзнаменованием? О нет! Вы - народ излишествующий.","en":"They said, \"Your omen is with yourselves. Is it because you were reminded? Rather, you are a transgressing people.\""},{"n":20,"g":3725,"ar":"وَجَآءَ مِنْ أَقْصَا ٱلْمَدِينَةِ رَجُلٌۭ يَسْعَىٰ قَالَ يَٰقَوْمِ ٱتَّبِعُوا۟ ٱلْمُرْسَلِينَ","ru":"С окраины города второпях пришел мужчина и сказал: «О мой народ! Последуйте за посланниками.","en":"And there came from the farthest end of the city a man, running. He said, \"O my people, follow the messengers."},{"n":21,"g":3726,"ar":"ٱتَّبِعُوا۟ مَن لَّا يَسْـَٔلُكُمْ أَجْرًۭا وَهُم مُّهْتَدُونَ","ru":"Последуйте за теми, кто не просит у вас награды и следует прямым путем.","en":"Follow those who do not ask of you [any] payment, and they are [rightly] guided."},{"n":22,"g":3727,"ar":"وَمَا لِىَ لَآ أَعْبُدُ ٱلَّذِى فَطَرَنِى وَإِلَيْهِ تُرْجَعُونَ","ru":"И почему бы мне не поклоняться Тому, Кто сотворил меня и к Кому вы будете возвращены?","en":"And why should I not worship He who created me and to whom you will be returned?"},{"n":23,"g":3728,"ar":"ءَأَتَّخِذُ مِن دُونِهِۦٓ ءَالِهَةً إِن يُرِدْنِ ٱلرَّحْمَٰنُ بِضُرٍّۢ لَّا تُغْنِ عَنِّى شَفَٰعَتُهُمْ شَيْـًۭٔا وَلَا يُنقِذُونِ","ru":"Неужели я стану поклоняться другим богам помимо Него? Ведь если Милостивый пожелает причинить мне зло, то их заступничество ничем не поможет мне, и они не спасут меня.","en":"Should I take other than Him [false] deities [while], if the Most Merciful intends for me some adversity, their intercession will not avail me at all, nor can they save me?"},{"n":24,"g":3729,"ar":"إِنِّىٓ إِذًۭا لَّفِى ضَلَٰلٍۢ مُّبِينٍ","ru":"Вот тогда я окажусь в очевидном заблуждении.","en":"Indeed, I would then be in manifest error."},{"n":25,"g":3730,"ar":"إِنِّىٓ ءَامَنتُ بِرَبِّكُمْ فَٱسْمَعُونِ","ru":"Воистину, я уверовал в вашего Господа. Послушайте же меня».","en":"Indeed, I have believed in your Lord, so listen to me.\""},{"n":26,"g":3731,"ar":"قِيلَ ٱدْخُلِ ٱلْجَنَّةَ ۖ قَالَ يَٰلَيْتَ قَوْمِى يَعْلَمُونَ","ru":"Ему было сказано: «Войди в Рай!». Он сказал: «О, если бы мой народ знал,","en":"It was said, \"Enter Paradise.\" He said, \"I wish my people could know"},{"n":27,"g":3732,"ar":"بِمَا غَفَرَ لِى رَبِّى وَجَعَلَنِى مِنَ ٱلْمُكْرَمِينَ","ru":"за что мой Господь простил меня (или что мой Господь простил меня) и что Он сделал меня одним из почитаемых!».","en":"Of how my Lord has forgiven me and placed me among the honored.\""},{"n":28,"g":3733,"ar":"۞ وَمَآ أَنزَلْنَا عَلَىٰ قَوْمِهِۦ مِنۢ بَعْدِهِۦ مِن جُندٍۢ مِّنَ ٱلسَّمَآءِ وَمَا كُنَّا مُنزِلِينَ","ru":"После него Мы не ниспослали на его народ никакого войска с неба и не собирались делать этого.","en":"And We did not send down upon his people after him any soldiers from the heaven, nor would We have done so."},{"n":29,"g":3734,"ar":"إِن كَانَتْ إِلَّا صَيْحَةًۭ وَٰحِدَةًۭ فَإِذَا هُمْ خَٰمِدُونَ","ru":"Был всего лишь один глас, и они затухли.","en":"It was not but one shout, and immediately they were extinguished."},{"n":30,"g":3735,"ar":"يَٰحَسْرَةً عَلَى ٱلْعِبَادِ ۚ مَا يَأْتِيهِم مِّن رَّسُولٍ إِلَّا كَانُوا۟ بِهِۦ يَسْتَهْزِءُونَ","ru":"О горе рабам! Не приходил к ним ни один посланник, над которым бы они не издевались.","en":"How regretful for the servants. There did not come to them any messenger except that they used to ridicule him."},{"n":31,"g":3736,"ar":"أَلَمْ يَرَوْا۟ كَمْ أَهْلَكْنَا قَبْلَهُم مِّنَ ٱلْقُرُونِ أَنَّهُمْ إِلَيْهِمْ لَا يَرْجِعُونَ","ru":"Неужели они не видят, сколько поколений Мы погубили до них и что они не вернутся к ним?","en":"Have they not considered how many generations We destroyed before them - that they to them will not return?"},{"n":32,"g":3737,"ar":"وَإِن كُلٌّۭ لَّمَّا جَمِيعٌۭ لَّدَيْنَا مُحْضَرُونَ","ru":"Воистину, все они будут собраны у Нас.","en":"And indeed, all of them will yet be brought present before Us."},{"n":33,"g":3738,"ar":"وَءَايَةٌۭ لَّهُمُ ٱلْأَرْضُ ٱلْمَيْتَةُ أَحْيَيْنَٰهَا وَأَخْرَجْنَا مِنْهَا حَبًّۭا فَمِنْهُ يَأْكُلُونَ","ru":"Знамением для них является мертвая земля, которую Мы оживили и извлекли из нее зерно, которым они питаются.","en":"And a sign for them is the dead earth. We have brought it to life and brought forth from it grain, and from it they eat."},{"n":34,"g":3739,"ar":"وَجَعَلْنَا فِيهَا جَنَّٰتٍۢ مِّن نَّخِيلٍۢ وَأَعْنَٰبٍۢ وَفَجَّرْنَا فِيهَا مِنَ ٱلْعُيُونِ","ru":"Мы создали на ней сады из финико��ых пальм и винограда и заставили биться в них источники,","en":"And We placed therein gardens of palm trees and grapevines and caused to burst forth therefrom some springs -"},{"n":35,"g":3740,"ar":"لِيَأْكُلُوا۟ مِن ثَمَرِهِۦ وَمَا عَمِلَتْهُ أَيْدِيهِمْ ۖ أَفَلَا يَشْكُرُونَ","ru":"чтобы они вкушали их плоды и то, что создали своими руками (или чтобы они вкушали плоды, которые они не создали своими руками). Неужели они не будут благодарны?","en":"That they may eat of His fruit. And their hands have not produced it, so will they not be grateful?"},{"n":36,"g":3741,"ar":"سُبْحَٰنَ ٱلَّذِى خَلَقَ ٱلْأَزْوَٰجَ كُلَّهَا مِمَّا تُنۢبِتُ ٱلْأَرْضُ وَمِنْ أَنفُسِهِمْ وَمِمَّا لَا يَعْلَمُونَ","ru":"Пречист Тот, Кто сотворил парами то, что растит земля, их самих и то, чего они не знают.","en":"Exalted is He who created all pairs - from what the earth grows and from themselves and from that which they do not know."},{"n":37,"g":3742,"ar":"وَءَايَةٌۭ لَّهُمُ ٱلَّيْلُ نَسْلَخُ مِنْهُ ٱلنَّهَارَ فَإِذَا هُم مُّظْلِمُونَ","ru":"Знамением для них является ночь, которую Мы отделяем ото дня, и вот они погружаются во мрак.","en":"And a sign for them is the night. We remove from it [the light of] day, so they are [left] in darkness."},{"n":38,"g":3743,"ar":"وَٱلشَّمْسُ تَجْرِى لِمُسْتَقَرٍّۢ لَّهَا ۚ ذَٰلِكَ تَقْدِيرُ ٱلْعَزِيزِ ٱلْعَلِيمِ","ru":"Солнце плывет к своему местопребыванию. Так предопределил Могущественный, Знающий.","en":"And the sun runs [on course] toward its stopping point. That is the determination of the Exalted in Might, the Knowing."},{"n":39,"g":3744,"ar":"وَٱلْقَمَرَ قَدَّرْنَٰهُ مَنَازِلَ حَتَّىٰ عَادَ كَٱلْعُرْجُونِ ٱلْقَدِيمِ","ru":"Мы предопределили для луны положения, пока она вновь не становится подобна старой пальмовой ветви.","en":"And the moon - We have determined for it phases, until it returns [appearing] like the old date stalk."},{"n":40,"g":3745,"ar":"لَا ٱلشَّمْسُ يَنۢبَغِى لَهَآ أَن تُدْرِكَ ٱلْقَمَرَ وَلَا ٱلَّيْلُ سَابِقُ ٱلنَّهَارِ ۚ وَكُلٌّۭ فِى فَلَكٍۢ يَسْبَحُونَ","ru":"Солнцу не надлежит догонять луну, и ночь не опережает день. Каждый плывет по орбите.","en":"It is not allowable for the sun to reach the moon, nor does the night overtake the day, but each, in an orbit, is swimming."},{"n":41,"g":3746,"ar":"وَءَايَةٌۭ لَّهُمْ أَنَّا حَمَلْنَا ذُرِّيَّتَهُمْ فِى ٱلْفُلْكِ ٱلْمَشْحُونِ","ru":"Знамением для них является то, что Мы перенесли их потомство в переполненном ковчеге.","en":"And a sign for them is that We carried their forefathers in a laden ship."},{"n":42,"g":3747,"ar":"وَخَلَقْنَا لَهُم مِّن مِّثْلِهِۦ مَا يَرْكَبُونَ","ru":"Мы создали для них по его подобию то, на что они садятся.","en":"And We created for them from the likes of it that which they ride."},{"n":43,"g":3748,"ar":"وَإِن نَّشَأْ نُغْرِقْهُمْ فَلَا صَرِيخَ لَهُمْ وَلَا هُمْ يُنقَذُونَ","ru":"Если Мы пожелаем, то потопим их, и тогда никто не спасет их, и сами они не спасутся,","en":"And if We should will, We could drown them; then no one responding to a cry would there be for them, nor would they be saved"},{"n":44,"g":3749,"ar":"إِلَّا رَحْمَةًۭ مِّنَّا وَمَتَٰعًا إِلَىٰ حِينٍۢ","ru":"если только Мы не окажем им милость и не позволим им пользоваться благами до определенного времени.","en":"Except as a mercy from Us and provision for a time."},{"n":45,"g":3750,"ar":"وَإِذَا قِيلَ لَهُمُ ٱتَّقُوا۟ مَا بَيْنَ أَيْدِيكُمْ وَمَا خَلْفَكُمْ لَعَلَّكُمْ تُرْحَمُونَ","ru":"Когда им говорят: «Бойтесь того, что перед вами, и того, что после вас, чтобы вы были помилованы», - они не отвечают.","en":"But when it is said to them, \"Beware of what is before you and what is behind you; perhaps you will receive mercy... \""},{"n":46,"g":3751,"ar":"وَمَا تَأْتِيهِم مِّنْ ءَايَةٍۢ مِّنْ ءَايَٰتِ رَبِّهِمْ إِلَّا كَانُوا۟ عَنْهَا مُعْرِضِينَ","ru":"Какое бы знамение из знамений их Господа не явилось к ним, они непременно отворачиваются от него.","en":"And no sign comes to them from the signs of their Lord except that they are from it turning away."},{"n":47,"g":3752,"ar":"وَإِذَا قِيلَ لَهُمْ أَنفِقُوا۟ مِمَّا رَزَقَكُمُ ٱللَّهُ قَالَ ٱلَّذِينَ كَفَرُوا۟ لِلَّذِينَ ءَامَنُوٓا۟ أَنُطْعِمُ مَن لَّوْ يَشَآءُ ٱللَّهُ أَطْعَمَهُۥٓ إِنْ أَنتُمْ إِلَّا فِى ضَلَٰلٍۢ مُّبِينٍۢ","ru":"Когда им говорят: «Расходуйте из того, чем вас наделил Аллах», - неверующие говорят верующим: «Неужели мы будем кормить того, кого накормил бы Аллах, если бы пожелал? Воистину, вы лишь находитесь в очевидном заблуждении».","en":"And when it is said to them, \"Spend from that which Allah has provided for you,\" those who disbelieve say to those who believe, \"Should we feed one whom, if Allah had willed, He would have fed? You are not but in clear error.\""},{"n":48,"g":3753,"ar":"وَيَقُولُونَ مَتَىٰ هَٰذَا ٱلْوَعْدُ إِن كُنتُمْ صَٰدِقِينَ","ru":"Они говорят: «Когда сбудется это обещание, если вы говорите правду?».","en":"And they say, \"When is this promise, if you should be truthful?\""},{"n":49,"g":3754,"ar":"مَا يَنظُرُونَ إِلَّا صَيْحَةًۭ وَٰحِدَةًۭ تَأْخُذُهُمْ وَهُمْ يَخِصِّمُونَ","ru":"Им нечего ожидать, кроме одного только гласа, который поразит их тогда, когда они будут препираться.","en":"They do not await except one blast which will seize them while they are disputing."},{"n":50,"g":3755,"ar":"فَلَا يَسْتَطِيعُونَ تَوْصِيَةًۭ وَلَآ إِلَىٰٓ أَهْلِهِمْ يَرْجِعُونَ","ru":"Они не смогут ни оставить завещание, ни вернуться к своим семьям.","en":"And they will not be able [to give] any instruction, nor to their people can they return."},{"n":51,"g":3756,"ar":"وَنُفِخَ فِى ٱلصُّورِ فَإِذَا هُم مِّنَ ٱلْأَجْدَاثِ إِلَىٰ رَبِّهِمْ يَنسِلُونَ","ru":"Протрубят в Рог, и вот они устремляются к своему Господу из могил.","en":"And the Horn will be blown; and at once from the graves to their Lord they will hasten."},{"n":52,"g":3757,"ar":"قَالُوا۟ يَٰوَيْلَنَا مَنۢ بَعَثَنَا مِن مَّرْقَدِنَا ۜ ۗ هَٰذَا مَا وَعَدَ ٱلرَّحْمَٰنُ وَصَدَقَ ٱلْمُرْسَلُونَ","ru":"Они скажут: «О горе нам! Кто поднял нас с места, где мы спали?». Это - то, что обещал Милостивый, и посланники говорили правду».","en":"They will say, \"O woe to us! Who has raised us up from our sleeping place?\" [The reply will be], \"This is what the Most Merciful had promised, and the messengers told the truth.\""},{"n":53,"g":3758,"ar":"إِن كَانَتْ إِلَّا صَيْحَةًۭ وَٰحِدَةًۭ فَإِذَا هُمْ جَمِيعٌۭ لَّدَيْنَا مُحْضَرُونَ","ru":"Будет один только глас, и все они будут собраны у Нас.","en":"It will not be but one blast, and at once they are all brought present before Us."},{"n":54,"g":3759,"ar":"فَٱلْيَوْمَ لَا تُظْلَمُ نَفْسٌۭ شَيْـًۭٔا وَلَا تُجْزَوْنَ إِلَّا مَا كُنتُمْ تَعْمَلُونَ","ru":"Сегодня ни одной душе не будет причинено никакой несправедливости, и вам воздастся только за то, что вы совершали.","en":"So today no soul will be wronged at all, and you will not be recompensed except for what you used to do."},{"n":55,"g":3760,"ar":"إِنَّ أَصْحَٰبَ ٱلْجَنَّةِ ٱلْيَوْمَ فِى شُغُلٍۢ فَٰكِهُونَ","ru":"Воистину, обитатели Рая сегодня будут заняты тем, что будут наслаждаться.","en":"Indeed the companions of Paradise, that Day, will be amused in [joyful] occupation -"},{"n":56,"g":3761,"ar":"هُمْ وَأَزْوَٰجُهُمْ فِى ظِلَٰلٍ عَلَى ٱلْأَرَآئِكِ مُتَّكِـُٔونَ","ru":"Они и их супруги будут лежать в тенях на ложах, прислонившись.","en":"They and their spouses - in shade, reclining on adorned couches."},{"n":57,"g":3762,"ar":"لَهُمْ فِيهَا فَٰكِهَةٌۭ وَلَهُم مَّا يَدَّعُونَ","ru":"Там для них есть фрукты и все, что они потребуют.","en":"For them therein is fruit, and for them is whatever they request [or wish]"},{"n":58,"g":3763,"ar":"سَلَٰمٌۭ قَو��لًۭا مِّن رَّبٍّۢ رَّحِيمٍۢ","ru":"Милосердный Господь приветствует их словом: «Мир!».","en":"[And] \"Peace,\" a word from a Merciful Lord."},{"n":59,"g":3764,"ar":"وَٱمْتَٰزُوا۟ ٱلْيَوْمَ أَيُّهَا ٱلْمُجْرِمُونَ","ru":"Отделитесь сегодня, грешники!","en":"[Then He will say], \"But stand apart today, you criminals."},{"n":60,"g":3765,"ar":"۞ أَلَمْ أَعْهَدْ إِلَيْكُمْ يَٰبَنِىٓ ءَادَمَ أَن لَّا تَعْبُدُوا۟ ٱلشَّيْطَٰنَ ۖ إِنَّهُۥ لَكُمْ عَدُوٌّۭ مُّبِينٌۭ","ru":"Разве Я не завещал вам, сыны Адама, не поклоняться дьяволу, который является вашим явным врагом,","en":"Did I not enjoin upon you, O children of Adam, that you not worship Satan - [for] indeed, he is to you a clear enemy -"},{"n":61,"g":3766,"ar":"وَأَنِ ٱعْبُدُونِى ۚ هَٰذَا صِرَٰطٌۭ مُّسْتَقِيمٌۭ","ru":"и поклоняться Мне? Это - прямой путь.","en":"And that you worship [only] Me? This is a straight path."},{"n":62,"g":3767,"ar":"وَلَقَدْ أَضَلَّ مِنكُمْ جِبِلًّۭا كَثِيرًا ۖ أَفَلَمْ تَكُونُوا۟ تَعْقِلُونَ","ru":"Он уже ввел в заблуждение многих из вас. Неужели вы не разумеете?","en":"And he had already led astray from among you much of creation, so did you not use reason?"},{"n":63,"g":3768,"ar":"هَٰذِهِۦ جَهَنَّمُ ٱلَّتِى كُنتُمْ تُوعَدُونَ","ru":"Вот Геенна, которая была вам обещана.","en":"This is the Hellfire which you were promised."},{"n":64,"g":3769,"ar":"ٱصْلَوْهَا ٱلْيَوْمَ بِمَا كُنتُمْ تَكْفُرُونَ","ru":"Горите в ней сегодня за то, что вы не веровали».","en":"[Enter to] burn therein today for what you used to deny.\""},{"n":65,"g":3770,"ar":"ٱلْيَوْمَ نَخْتِمُ عَلَىٰٓ أَفْوَٰهِهِمْ وَتُكَلِّمُنَآ أَيْدِيهِمْ وَتَشْهَدُ أَرْجُلُهُم بِمَا كَانُوا۟ يَكْسِبُونَ","ru":"Сегодня Мы запечатаем их уста. Их руки будут говорить с Нами, а их ноги будут свидетельствовать о том, что они приобретали.","en":"That Day, We will seal over their mouths, and their hands will speak to Us, and their feet will testify about what they used to earn."},{"n":66,"g":3771,"ar":"وَلَوْ نَشَآءُ لَطَمَسْنَا عَلَىٰٓ أَعْيُنِهِمْ فَٱسْتَبَقُوا۟ ٱلصِّرَٰطَ فَأَنَّىٰ يُبْصِرُونَ","ru":"Если Мы пожелаем, то лишим их зрения, и тогда они бросятся к Пути. Но как они будут видеть?","en":"And if We willed, We could have obliterated their eyes, and they would race to [find] the path, and how could they see?"},{"n":67,"g":3772,"ar":"وَلَوْ نَشَآءُ لَمَسَخْنَٰهُمْ عَلَىٰ مَكَانَتِهِمْ فَمَا ٱسْتَطَٰعُوا۟ مُضِيًّۭا وَلَا يَرْجِعُونَ","ru":"Если Мы пожелаем, то обезобразим их на их местах, и тогда они не смогут ни двинуться вперед, ни вернуться.","en":"And if We willed, We could have deformed them, [paralyzing them] in their places so they would not be able to proceed, nor could they return."},{"n":68,"g":3773,"ar":"وَمَن نُّعَمِّرْهُ نُنَكِّسْهُ فِى ٱلْخَلْقِ ۖ أَفَلَا يَعْقِلُونَ","ru":"Тому, кому Мы даруем долгую жизнь, Мы придаем противоположный облик. Неужели они не разумеют?","en":"And he to whom We grant long life We reverse in creation; so will they not understand?"},{"n":69,"g":3774,"ar":"وَمَا عَلَّمْنَٰهُ ٱلشِّعْرَ وَمَا يَنۢبَغِى لَهُۥٓ ۚ إِنْ هُوَ إِلَّا ذِكْرٌۭ وَقُرْءَانٌۭ مُّبِينٌۭ","ru":"Мы не учили его (Мухаммада) поэзии, и не подобает ему это. Это - не что иное, как Напоминание и ясный Коран,","en":"And We did not give Prophet Muhammad, knowledge of poetry, nor is it befitting for him. It is not but a message and a clear Qur'an"},{"n":70,"g":3775,"ar":"لِّيُنذِرَ مَن كَانَ حَيًّۭا وَيَحِقَّ ٱلْقَوْلُ عَلَى ٱلْكَٰفِرِينَ","ru":"чтобы он предостерегал тех, кто жив, и чтобы сбылось Слово относительно неверующих.","en":"To warn whoever is alive and justify the word against the disbelievers."},{"n":71,"g":3776,"ar":"أَوَلَمْ يَرَوْا۟ أَنَّا خَلَقْنَا لَهُم مِّمَّا عَمِلَتْ أَيْدِينَآ أَنْعَٰمًۭا فَهُمْ لَهَا مَٰلِكُونَ","ru":"Неужели они не видят, что из того, что совершили Наши руки (Мы Сами), Мы создали для них скот, и что они им владеют?","en":"Do they not see that We have created for them from what Our hands have made, grazing livestock, and [then] they are their owners?"},{"n":72,"g":3777,"ar":"وَذَلَّلْنَٰهَا لَهُمْ فَمِنْهَا رَكُوبُهُمْ وَمِنْهَا يَأْكُلُونَ","ru":"Мы сделали его подвластным им. На одних из них они ездят верхом, а другими питаются.","en":"And We have tamed them for them, so some of them they ride, and some of them they eat."},{"n":73,"g":3778,"ar":"وَلَهُمْ فِيهَا مَنَٰفِعُ وَمَشَارِبُ ۖ أَفَلَا يَشْكُرُونَ","ru":"Они приносят им пользу и питье. Неужели они не будут благодарны?","en":"And for them therein are [other] benefits and drinks, so will they not be grateful?"},{"n":74,"g":3779,"ar":"وَٱتَّخَذُوا۟ مِن دُونِ ٱللَّهِ ءَالِهَةًۭ لَّعَلَّهُمْ يُنصَرُونَ","ru":"Но они поклоняются вместо Аллаха другим богам в надежде на то, что им окажут помощь.","en":"But they have taken besides Allah [false] deities that perhaps they would be helped."},{"n":75,"g":3780,"ar":"لَا يَسْتَطِيعُونَ نَصْرَهُمْ وَهُمْ لَهُمْ جُندٌۭ مُّحْضَرُونَ","ru":"Они не могут помочь им, хотя они являются для них готовым войском (язычники готовы сражаться за своих идолов, или идолы будут в Последней жизни готовым войском против язычников).","en":"They are not able to help them, and they [themselves] are for them soldiers in attendance."},{"n":76,"g":3781,"ar":"فَلَا يَحْزُنكَ قَوْلُهُمْ ۘ إِنَّا نَعْلَمُ مَا يُسِرُّونَ وَمَا يُعْلِنُونَ","ru":"Пусть их речи не печалят тебя. Мы знаем то, что они скрывают, и то, что они обнаруживают.","en":"So let not their speech grieve you. Indeed, We know what they conceal and what they declare."},{"n":77,"g":3782,"ar":"أَوَلَمْ يَرَ ٱلْإِنسَٰنُ أَنَّا خَلَقْنَٰهُ مِن نُّطْفَةٍۢ فَإِذَا هُوَ خَصِيمٌۭ مُّبِينٌۭ","ru":"Неужели человек не видит, что Мы сотворили его из капли? И вот он открыто препирается!","en":"Does man not consider that We created him from a [mere] sperm-drop - then at once he is a clear adversary?"},{"n":78,"g":3783,"ar":"وَضَرَبَ لَنَا مَثَلًۭا وَنَسِىَ خَلْقَهُۥ ۖ قَالَ مَن يُحْىِ ٱلْعِظَٰمَ وَهِىَ رَمِيمٌۭ","ru":"Он привел Нам притчу и забыл о своем сотворении. Он сказал: «Кто оживит кости, которые истлели?».","en":"And he presents for Us an example and forgets his [own] creation. He says, \"Who will give life to bones while they are disintegrated?\""},{"n":79,"g":3784,"ar":"قُلْ يُحْيِيهَا ٱلَّذِىٓ أَنشَأَهَآ أَوَّلَ مَرَّةٍۢ ۖ وَهُوَ بِكُلِّ خَلْقٍ عَلِيمٌ","ru":"Скажи: «Оживит их Тот, Кто создал их в первый раз. Он ведает о всяком творении».","en":"Say, \"He will give them life who produced them the first time; and He is, of all creation, Knowing.\""},{"n":80,"g":3785,"ar":"ٱلَّذِى جَعَلَ لَكُم مِّنَ ٱلشَّجَرِ ٱلْأَخْضَرِ نَارًۭا فَإِذَآ أَنتُم مِّنْهُ تُوقِدُونَ","ru":"Он создал для вас огонь из зеленого дерева, и теперь вы разжигаете огонь от него.","en":"[It is] He who made for you from the green tree, fire, and then from it you ignite."},{"n":81,"g":3786,"ar":"أَوَلَيْسَ ٱلَّذِى خَلَقَ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضَ بِقَٰدِرٍ عَلَىٰٓ أَن يَخْلُقَ مِثْلَهُم ۚ بَلَىٰ وَهُوَ ٱلْخَلَّٰقُ ٱلْعَلِيمُ","ru":"Неужели Тот, Кто сотворил небеса и землю, не способен создать подобных им? Конечно, ведь Он - Творец, Знающий.","en":"Is not He who created the heavens and the earth Able to create the likes of them? Yes, [it is so]; and He is the Knowing Creator."},{"n":82,"g":3787,"ar":"إِنَّمَآ أَمْرُهُۥٓ إِذَآ أَرَادَ شَيْـًٔا أَن يَقُولَ لَهُۥ كُن فَيَكُونُ","ru":"Когда Он желает чего-либо, то стоит Ему сказать: «Будь!». - как это сбывается.","en":"His command is only when He intends a thing that He says to it, \"Be,\" and it is."},{"n":83,"g":3788,"ar":"فَسُبْحَٰنَ ٱلَّذِى بِيَدِهِۦ مَلَكُوتُ كُلِّ شَىْءٍۢ وَإِلَيْهِ تُرْجَعُونَ","ru":"Пречист Тот, в Чьей Руке власть над всякой вещью! К Нему вы будете возвращены.","en":"So exalted is He in whose hand is the realm of all things, and to Him you will be returned."}],"55":[{"n":1,"g":4902,"ar":"بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ٱلرَّحْمَٰنُ","ru":"Милостивый","en":"The Most Merciful"},{"n":2,"g":4903,"ar":"عَلَّمَ ٱلْقُرْءَانَ","ru":"научил Корану,","en":"Taught the Qur'an,"},{"n":3,"g":4904,"ar":"خَلَقَ ٱلْإِنسَٰنَ","ru":"создал человека","en":"Created man,"},{"n":4,"g":4905,"ar":"عَلَّمَهُ ٱلْبَيَانَ","ru":"и научил его изъясняться.","en":"[And] taught him eloquence."},{"n":5,"g":4906,"ar":"ٱلشَّمْسُ وَٱلْقَمَرُ بِحُسْبَانٍۢ","ru":"Солнце и луна движутся согласно рассчитанному порядку.","en":"The sun and the moon [move] by precise calculation,"},{"n":6,"g":4907,"ar":"وَٱلنَّجْمُ وَٱلشَّجَرُ يَسْجُدَانِ","ru":"Травы (или звезды) и деревья совершают поклоны.","en":"And the stars and trees prostrate."},{"n":7,"g":4908,"ar":"وَٱلسَّمَآءَ رَفَعَهَا وَوَضَعَ ٱلْمِيزَانَ","ru":"Он возвысил небо и установил весы,","en":"And the heaven He raised and imposed the balance"},{"n":8,"g":4909,"ar":"أَلَّا تَطْغَوْا۟ فِى ٱلْمِيزَانِ","ru":"чтобы вы не преступали границы дозволенного на весах.","en":"That you not transgress within the balance."},{"n":9,"g":4910,"ar":"وَأَقِيمُوا۟ ٱلْوَزْنَ بِٱلْقِسْطِ وَلَا تُخْسِرُوا۟ ٱلْمِيزَانَ","ru":"Взвешивайте беспристрастно и не занижайте вес.","en":"And establish weight in justice and do not make deficient the balance."},{"n":10,"g":4911,"ar":"وَٱلْأَرْضَ وَضَعَهَا لِلْأَنَامِ","ru":"Он установил землю для тварей.","en":"And the earth He laid [out] for the creatures."},{"n":11,"g":4912,"ar":"فِيهَا فَٰكِهَةٌۭ وَٱلنَّخْلُ ذَاتُ ٱلْأَكْمَامِ","ru":"На ней есть фрукты и финиковые пальмы с чашечками (или волокнами),","en":"Therein is fruit and palm trees having sheaths [of dates]"},{"n":12,"g":4913,"ar":"وَٱلْحَبُّ ذُو ٱلْعَصْفِ وَٱلرَّيْحَانُ","ru":"а также злаки с листьями и травы благоуханные.","en":"And grain having husks and scented plants."},{"n":13,"g":4914,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":14,"g":4915,"ar":"خَلَقَ ٱلْإِنسَٰنَ مِن صَلْصَٰلٍۢ كَٱلْفَخَّارِ","ru":"Он создал человека из сухой (или звенящей) глины, подобной гончарной,","en":"He created man from clay like [that of] pottery."},{"n":15,"g":4916,"ar":"وَخَلَقَ ٱلْجَآنَّ مِن مَّارِجٍۢ مِّن نَّارٍۢ","ru":"и создал джиннов из чистого пламени (или из пламени, смешанного с дымом).","en":"And He created the jinn from a smokeless flame of fire."},{"n":16,"g":4917,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":17,"g":4918,"ar":"رَبُّ ٱلْمَشْرِقَيْنِ وَرَبُّ ٱلْمَغْرِبَيْنِ","ru":"Господь обоих востоков и Господь обоих западов!","en":"[He is] Lord of the two sunrises and Lord of the two sunsets."},{"n":18,"g":4919,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":19,"g":4920,"ar":"مَرَجَ ٱلْبَحْرَيْنِ يَلْتَقِيَانِ","ru":"Он смешал два моря, которые встречаются друг с другом.","en":"He released the two seas, meeting [side by side];"},{"n":20,"g":4921,"ar":"بَيْنَهُمَا بَرْزَخٌۭ لَّا يَبْغِيَانِ","ru":"Между ними существует преграда, которую они не могут преступить.","en":"Between them is a barrier [so] neither of them transgresses."},{"n":21,"g":4922,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":22,"g":4923,"ar":"يَخْرُجُ مِنْهُمَا ٱللُّؤْلُؤُ وَٱلْمَرْجَانُ","ru":"Из них обоих вылавливают жемчуг и кораллы.","en":"From both of them emerge pearl and coral."},{"n":23,"g":4924,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":24,"g":4925,"ar":"وَلَهُ ٱلْجَوَارِ ٱلْمُنشَـَٔاتُ فِى ٱلْبَحْرِ كَٱلْأَعْلَٰمِ","ru":"Ему принадлежат плывущие по морю с поднятыми парусами корабли, подобные горам.","en":"And to Him belong the ships [with sails] elevated in the sea like mountains."},{"n":25,"g":4926,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":26,"g":4927,"ar":"كُلُّ مَنْ عَلَيْهَا فَانٍۢ","ru":"Все на ней (земле) смертны.","en":"Everyone upon the earth will perish,"},{"n":27,"g":4928,"ar":"وَيَبْقَىٰ وَجْهُ رَبِّكَ ذُو ٱلْجَلَٰلِ وَٱلْإِكْرَامِ","ru":"Вечен лишь Лик Господа твоего, обладающий величием и великодушием.","en":"And there will remain the Face of your Lord, Owner of Majesty and Honor."},{"n":28,"g":4929,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":29,"g":4930,"ar":"يَسْـَٔلُهُۥ مَن فِى ٱلسَّمَٰوَٰتِ وَٱلْأَرْضِ ۚ كُلَّ يَوْمٍ هُوَ فِى شَأْنٍۢ","ru":"Его просят те, кто на небесах и на земле, и каждый день Он занят делом.","en":"Whoever is within the heavens and earth asks Him; every day He is bringing about a matter."},{"n":30,"g":4931,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":31,"g":4932,"ar":"سَنَفْرُغُ لَكُمْ أَيُّهَ ٱلثَّقَلَانِ","ru":"Скоро Мы займемся только вами, о два весомых (или обремененных) рода!","en":"We will attend to you, O prominent beings."},{"n":32,"g":4933,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":33,"g":4934,"ar":"يَٰمَعْشَرَ ٱلْجِنِّ وَٱلْإِنسِ إِنِ ٱسْتَطَعْتُمْ أَن تَنفُذُوا۟ مِنْ أَقْطَارِ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضِ فَٱنفُذُوا۟ ۚ لَا تَنفُذُونَ إِلَّا بِسُلْطَٰنٍۢ","ru":"О сонмище джиннов и людей! Если вы можете проникнуть за пределы небес и земли, то проникните. Но вы не проникните, не обладая властью (или ясным доводом)!","en":"O company of jinn and mankind, if you are able to pass beyond the regions of the heavens and the earth, then pass. You will not pass except by authority [from Allah]."},{"n":34,"g":4935,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":35,"g":4936,"ar":"يُرْسَلُ عَلَيْكُمَا شُوَاظٌۭ مِّن نَّارٍۢ وَنُحَاسٌۭ فَلَا تَنتَصِرَانِ","ru":"На в��с нашлют зеленое пламя (или пламя без дыма) и расплавленную медь (или дым), и вы не поможете друг другу.","en":"There will be sent upon you a flame of fire and smoke, and you will not defend yourselves."},{"n":36,"g":4937,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":37,"g":4938,"ar":"فَإِذَا ٱنشَقَّتِ ٱلسَّمَآءُ فَكَانَتْ وَرْدَةًۭ كَٱلدِّهَانِ","ru":"И вот небо разверзнется и станет красным, как кипящее масло (или покрасневшая кожа; или расплавленный свинец).","en":"And when the heaven is split open and becomes rose-colored like oil -"},{"n":38,"g":4939,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny? -"},{"n":39,"g":4940,"ar":"فَيَوْمَئِذٍۢ لَّا يُسْـَٔلُ عَن ذَنۢبِهِۦٓ إِنسٌۭ وَلَا جَآنٌّۭ","ru":"В тот день ни человек, ни джинн не будет спрошен о его грехе.","en":"Then on that Day none will be asked about his sin among men or jinn."},{"n":40,"g":4941,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":41,"g":4942,"ar":"يُعْرَفُ ٱلْمُجْرِمُونَ بِسِيمَٰهُمْ فَيُؤْخَذُ بِٱلنَّوَٰصِى وَٱلْأَقْدَامِ","ru":"Грешников будут узнавать по их признакам, а затем хватать за хохлы и стопы.","en":"The criminals will be known by their marks, and they will be seized by the forelocks and the feet."},{"n":42,"g":4943,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":43,"g":4944,"ar":"هَٰذِهِۦ جَهَنَّمُ ٱلَّتِى يُكَذِّبُ بِهَا ٱلْمُجْرِمُونَ","ru":"Вот Геенна, которую грешники считали ложью.","en":"This is Hell, which the criminals deny."},{"n":44,"g":4945,"ar":"يَطُوفُونَ بَيْنَهَا وَبَيْنَ حَمِيمٍ ءَانٍۢ","ru":"Они будут ходить между нею и кипящей водой.","en":"They will go around between it and scalding water, heated [to the utmost degree]."},{"n":45,"g":4946,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":46,"g":4947,"ar":"وَلِمَنْ خَافَ مَقَامَ رَبِّهِۦ جَنَّتَانِ","ru":"Тем же, которые боялись предстать перед своим Господом, уготовано два сада.","en":"But for he who has feared the position of his Lord are two gardens -"},{"n":47,"g":4948,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny? -"},{"n":48,"g":4949,"ar":"ذَوَاتَآ أَفْنَانٍۢ","ru":"В них обоих есть ветви.","en":"Having [spreading] branches."},{"n":49,"g":4950,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":50,"g":4951,"ar":"فِيهِمَا عَيْنَانِ تَجْرِيَانِ","ru":"В них обоих текут два источника.","en":"In both of them are two springs, flowing."},{"n":51,"g":4952,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":52,"g":4953,"ar":"فِيهِمَا مِن كُلِّ فَٰكِهَةٍۢ زَوْجَانِ","ru":"В них обоих есть от всех фруктов по паре.","en":"In both of them are of every fruit, two kinds."},{"n":53,"g":4954,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":54,"g":4955,"ar":"مُتَّكِـِٔينَ عَلَىٰ فُرُشٍۭ بَطَآئِنُهَا مِنْ إِسْتَبْرَقٍۢ ۚ وَجَنَى ٱلْجَنَّتَيْنِ دَانٍۢ","ru":"Они будут лежать, прислонившись, на матрацах, выстланных снизу парчой, а свежие плоды этих двух садов будут склоняться низко.","en":"[They are] reclining on beds whose linings are of silk brocade, and the fruit of the two gardens is hanging low."},{"n":55,"g":4956,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":56,"g":4957,"ar":"فِيهِنَّ قَٰصِرَٰتُ ٱلطَّرْفِ لَمْ يَطْمِثْهُنَّ إِنسٌۭ قَبْلَهُمْ وَلَا جَآنٌّۭ","ru":"Там будут девы, потупляющие взоры, с которыми прежде не имели близости ни человек, ни джинн.","en":"In them are women limiting [their] glances, untouched before them by man or jinni -"},{"n":57,"g":4958,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny? -"},{"n":58,"g":4959,"ar":"كَأَنَّهُنَّ ٱلْيَاقُوتُ وَٱلْمَرْجَانُ","ru":"Они подобны рубинам и кораллам.","en":"As if they were rubies and coral."},{"n":59,"g":4960,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":60,"g":4961,"ar":"هَلْ جَزَآءُ ٱلْإِحْسَٰنِ إِلَّا ٱلْإِحْسَٰنُ","ru":"Воздают ли за добро иначе, чем добром?","en":"Is the reward for good [anything] but good?"},{"n":61,"g":4962,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":62,"g":4963,"ar":"وَمِن دُونِهِمَا جَنَّتَانِ","ru":"А перед теми двумя есть еще два сада.","en":"And below them both [in excellence] are two [other] gardens -"},{"n":63,"g":4964,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny? -"},{"n":64,"g":4965,"ar":"مُدْهَآمَّتَانِ","ru":"Они оба - темно-зеленые.","en":"Dark green [in color]."},{"n":65,"g":4966,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":66,"g":4967,"ar":"فِيهِمَا عَيْنَانِ نَضَّاخَتَانِ","ru":"В них обоих бурлят два источника.","en":"In both of them are two springs, spouting."},{"n":67,"g":4968,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":68,"g":4969,"ar":"فِيهِمَا فَٰكِهَةٌۭ وَنَخْلٌۭ وَرُمَّانٌۭ","ru":"В них обоих есть фрукты, финиковые пальмы, гранаты.","en":"In both of them are fruit and palm trees and pomegranates."},{"n":69,"g":4970,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":70,"g":4971,"ar":"فِيهِنَّ خَيْرَٰتٌ حِسَانٌۭ","ru":"Там есть девы хорошие, прекрасные.","en":"In them are good and beautiful women -"},{"n":71,"g":4972,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из ми��остей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny? -"},{"n":72,"g":4973,"ar":"حُورٌۭ مَّقْصُورَٰتٌۭ فِى ٱلْخِيَامِ","ru":"Они - черноокие и большеглазые, удерживаемые в шатрах.","en":"Fair ones reserved in pavilions -"},{"n":73,"g":4974,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny? -"},{"n":74,"g":4975,"ar":"لَمْ يَطْمِثْهُنَّ إِنسٌۭ قَبْلَهُمْ وَلَا جَآنٌّۭ","ru":"С ними прежде не имели близости ни человек, ни джинн.","en":"Untouched before them by man or jinni -"},{"n":75,"g":4976,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny? -"},{"n":76,"g":4977,"ar":"مُتَّكِـِٔينَ عَلَىٰ رَفْرَفٍ خُضْرٍۢ وَعَبْقَرِىٍّ حِسَانٍۢ","ru":"Они будут лежать, прислонившись, на зеленых подушках и прекрасных матрацах.","en":"Reclining on green cushions and beautiful fine carpets."},{"n":77,"g":4978,"ar":"فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ","ru":"Какую же из милостей вашего Господа вы считаете ложью?","en":"So which of the favors of your Lord would you deny?"},{"n":78,"g":4979,"ar":"تَبَٰرَكَ ٱسْمُ رَبِّكَ ذِى ٱلْجَلَٰلِ وَٱلْإِكْرَامِ","ru":"Благословенно имя Господа твоего, Обладающего величием и великодушием!","en":"Blessed is the name of your Lord, Owner of Majesty and Honor."}],"67":[{"n":1,"g":5242,"ar":"بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ تَبَٰرَكَ ٱلَّذِى بِيَدِهِ ٱلْمُلْكُ وَهُوَ عَلَىٰ كُلِّ شَىْءٍۢ قَدِيرٌ","ru":"Благословен Тот, в Чьей Руке власть, Кто способен на всякую вещь,","en":"Blessed is He in whose hand is dominion, and He is over all things competent -"},{"n":2,"g":5243,"ar":"ٱلَّذِى خَلَقَ ٱلْمَوْتَ وَٱلْحَيَوٰةَ لِيَبْلُوَكُمْ أَيُّكُمْ أَحْسَنُ عَمَلًۭا ۚ وَهُوَ ٱلْعَزِيزُ ٱلْغَفُورُ","ru":"Кто сотворил смерть и жизнь, чтобы испытать вас и увидеть, чьи деяния окажутся лучше. Он - Могущественный, Прощающий.","en":"[He] who created death and life to test you [as to] which of you is best in deed - and He is the Exalted in Might, the Forgiving -"},{"n":3,"g":5244,"ar":"ٱلَّذِى خَلَقَ سَبْعَ سَمَٰوَٰتٍۢ طِبَاقًۭا ۖ مَّا تَرَىٰ فِى خَلْقِ ٱلرَّحْمَٰنِ مِن تَفَٰوُتٍۢ ۖ فَٱرْجِعِ ٱلْبَصَرَ هَلْ تَرَىٰ مِن فُطُورٍۢ","ru":"Он создал семь небес одно над другим. В творении Милостивого ты не увидишь никакой несообразности. Взгляни еще раз. Видишь ли ты какую-нибудь трещину?","en":"[And] who created seven heavens in layers. You do not see in the creation of the Most Merciful any inconsistency. So return [your] vision [to the sky]; do you see any breaks?"},{"n":4,"g":5245,"ar":"ثُمَّ ٱرْجِعِ ٱلْبَصَرَ كَرَّتَيْنِ يَنقَلِبْ إِلَيْكَ ٱلْبَصَرُ خَاسِئًۭا وَهُوَ حَسِيرٌۭ","ru":"Потом взгляни еще раз и еще раз, и твой взор вернется к тебе униженным, утомленным.","en":"Then return [your] vision twice again. [Your] vision will return to you humbled while it is fatigued."},{"n":5,"g":5246,"ar":"وَلَقَدْ زَيَّنَّا ٱلسَّمَآءَ ٱلدُّنْيَا بِمَصَٰبِيحَ وَجَعَلْنَٰهَا رُجُومًۭا لِّلشَّيَٰطِينِ ۖ وَأَعْتَدْنَا لَهُمْ عَذَابَ ٱلسَّعِيرِ","ru":"Воистину, Мы украсили ближайшее небо светильниками и установили их для метания в дьяволов. Мы приготовили для них мучения в Пламени.","en":"And We have certainly beautified the nearest heaven with stars and have made [from] them what is thrown at the devils and have prepared for them the punishment of the Blaze."},{"n":6,"g":5247,"ar":"وَلِلَّذِينَ كَفَرُوا۟ بِرَبِّهِمْ عَذَابُ جَهَنَّمَ ۖ وَبِئْسَ ٱلْمَصِيرُ","ru":"Для тех, кто не уверовал в своего Господа, приготовлены мучения в Геенне. Как же скверно это место прибытия!","en":"And for those who disbelieved in their Lord is the punishment of Hell, and wretched is the destination."},{"n":7,"g":5248,"ar":"إِذَآ أُلْقُوا۟ فِيهَا سَمِعُوا۟ لَهَا شَهِيقًۭا وَهِىَ تَفُورُ","ru":"Когда их бросят туда, они услышат, как она ревет, когда кипит.","en":"When they are thrown into it, they hear from it a [dreadful] inhaling while it boils up."},{"n":8,"g":5249,"ar":"تَكَادُ تَمَيَّزُ مِنَ ٱلْغَيْظِ ۖ كُلَّمَآ أُلْقِىَ فِيهَا فَوْجٌۭ سَأَلَهُمْ خَزَنَتُهَآ أَلَمْ يَأْتِكُمْ نَذِيرٌۭ","ru":"Она готова разорваться от ярости. Каждый раз, когда туда будут бросать толпу, ее стражи будут спрашивать их: «Разве к вам не приходил предостерегающий увещеватель?».","en":"It almost bursts with rage. Every time a company is thrown into it, its keepers ask them, \"Did there not come to you a warner?\""},{"n":9,"g":5250,"ar":"قَالُوا۟ بَلَىٰ قَدْ جَآءَنَا نَذِيرٌۭ فَكَذَّبْنَا وَقُلْنَا مَا نَزَّلَ ٱللَّهُ مِن شَىْءٍ إِنْ أَنتُمْ إِلَّا فِى ضَلَٰلٍۢ كَبِيرٍۢ","ru":"Они скажут: «Конечно, предостерегающий увещеватель приходил к нам, но мы сочли его лжецом и сказали: «Аллах ничего не ниспосылал, а вы лишь пребываете в большом заблуждении»».","en":"They will say,\" Yes, a warner had come to us, but we denied and said, 'Allah has not sent down anything. You are not but in great error.'\""},{"n":10,"g":5251,"ar":"وَقَالُوا۟ لَوْ كُنَّا نَسْمَعُ أَوْ نَعْقِلُ مَا كُنَّا فِىٓ أَصْحَٰبِ ٱلسَّعِيرِ","ru":"Они скажут: «Если бы мы прислушивались и были рассудительны, то не оказались бы среди обитателей Пламени».","en":"And they will say, \"If only we had been listening or reasoning, we would not be among the companions of the Blaze.\""},{"n":11,"g":5252,"ar":"فَٱعْتَرَفُوا۟ بِذَنۢبِهِمْ فَسُحْقًۭا لِّأَصْحَٰبِ ٱلسَّعِيرِ","ru":"Они признаются в своем грехе. Прочь же, обитатели Пламени!","en":"And they will admit their sin, so [it is] alienation for the companions of the Blaze."},{"n":12,"g":5253,"ar":"إِنَّ ٱلَّذِينَ يَخْشَوْنَ رَبَّهُم بِٱلْغَيْبِ لَهُم مَّغْفِرَةٌۭ وَأَجْرٌۭ كَبِيرٌۭ","ru":"Воистину, тем, которые боятся своего Господа, не видя Его воочию, уготованы прощение и великая награда.","en":"Indeed, those who fear their Lord unseen will have forgiveness and great reward."},{"n":13,"g":5254,"ar":"وَأَسِرُّوا۟ قَوْلَكُمْ أَوِ ٱجْهَرُوا۟ بِهِۦٓ ۖ إِنَّهُۥ عَلِيمٌۢ بِذَاتِ ٱلصُّدُورِ","ru":"Храните ли вы свои речи в секрете или же говорите о них вслух, Он ведает о том, что в груди.","en":"And conceal your speech or publicize it; indeed, He is Knowing of that within the breasts."},{"n":14,"g":5255,"ar":"أَلَا يَعْلَمُ مَنْ خَلَقَ وَهُوَ ٱللَّطِيفُ ٱلْخَبِيرُ","ru":"Неужели этого не будет знать Тот, Кто сотворил, если Он - Проницательный (или Добрый), Ведающий?","en":"Does He who created not know, while He is the Subtle, the Acquainted?"},{"n":15,"g":5256,"ar":"هُوَ ٱلَّذِى جَعَلَ لَكُمُ ٱلْأَرْضَ ذَلُولًۭا فَٱمْشُوا۟ فِى مَنَاكِبِهَا وَكُلُوا۟ مِن رِّزْقِهِۦ ۖ وَإِلَيْهِ ٱلنُّشُورُ","ru":"Он - Тот, Кто сделал для вас землю покорной. Ступайте же по свету и вкушайте из Его удела, и к Нему вы явитесь после воскрешения.","en":"It is He who made the earth tame for you - so walk among its slopes and eat of His provision - and to Him is the resurrection."},{"n":16,"g":5257,"ar":"ءَأَمِنتُم مَّن فِى ٱلسَّمَآءِ أَن يَخْسِفَ بِكُمُ ٱلْأَرْضَ فَإِذَا هِىَ تَمُورُ","ru":"Неужели вы уверены, что Тот, Кто на небе, не заставит землю поглотить вас? Ведь тогда она заколеблется.","en":"Do you feel secure that He who [holds authority] in the heaven would not cause the earth to swallow you and suddenly it would sway?"},{"n":17,"g":5258,"ar":"أَمْ أَمِنتُم مَّن فِى ٱلسَّمَآءِ أَن يُرْسِلَ عَلَيْكُمْ حَاصِبًۭا ۖ فَسَتَعْلَمُونَ كَيْفَ نَذِيرِ","ru":"Неужели вы уверены, что Тот, Кто на небе, не нашлет на вас ураган с камнями? Скоро вы узнаете, каково Мое предостережение!","en":"Or do you feel secure that He who [holds authority] in the heaven would not send against you a storm of stones? Then you would know how [severe] was My warning."},{"n":18,"g":5259,"ar":"وَلَقَدْ كَذَّبَ ٱلَّذِينَ مِن قَبْلِهِمْ فَكَيْفَ كَانَ نَكِيرِ","ru":"Жившие до них сочли это ложью. Каким же было Мое обличение!","en":"And already had those before them denied, and how [terrible] was My reproach."},{"n":19,"g":5260,"ar":"أَوَلَمْ يَرَوْا۟ إِلَى ٱلطَّيْرِ فَوْقَهُمْ صَٰٓفَّٰتٍۢ وَيَقْبِضْنَ ۚ مَا يُمْسِكُهُنَّ إِلَّا ٱلرَّحْمَٰنُ ۚ إِنَّهُۥ بِكُلِّ شَىْءٍۭ بَصِيرٌ","ru":"Неужели они не видели над собой птиц, которые простирают и складывают крылья? Никто не удерживает их, кроме Милостивого. Воистину, Он види�� всякую вещь.","en":"Do they not see the birds above them with wings outspread and [sometimes] folded in? None holds them [aloft] except the Most Merciful. Indeed He is, of all things, Seeing."},{"n":20,"g":5261,"ar":"أَمَّنْ هَٰذَا ٱلَّذِى هُوَ جُندٌۭ لَّكُمْ يَنصُرُكُم مِّن دُونِ ٱلرَّحْمَٰنِ ۚ إِنِ ٱلْكَٰفِرُونَ إِلَّا فِى غُرُورٍ","ru":"Кто может стать вашим войском и помочь вам без Милостивого? Воистину, нев��рующие обольщены!","en":"Or who is it that could be an army for you to aid you other than the Most Merciful? The disbelievers are not but in delusion."},{"n":21,"g":5262,"ar":"أَمَّنْ هَٰذَا ٱلَّذِى يَرْزُقُكُمْ إِنْ أَمْسَكَ رِزْقَهُۥ ۚ بَل لَّجُّوا۟ فِى عُتُوٍّۢ وَنُفُورٍ","ru":"Кто может наделить вас уделом, если Он перестанет наделять вас Своим уделом? Но они продолжают ослушаться и убегать.","en":"Or who is it that could provide for you if He withheld His provision? But they have persisted in insolence and aversion."},{"n":22,"g":5263,"ar":"أَفَمَن يَمْشِى مُكِبًّا عَلَىٰ وَجْهِهِۦٓ أَهْدَىٰٓ أَمَّن يَمْشِى سَوِيًّا عَلَىٰ صِرَٰطٍۢ مُّسْتَقِيمٍۢ","ru":"Кто же следует более правильным путем: блуждающий с опущенным лицом или идущий по прямому пути, выпрямившись?","en":"Then is one who walks fallen on his face better guided or one who walks erect on a straight path?"},{"n":23,"g":5264,"ar":"قُلْ هُوَ ٱلَّذِىٓ أَنشَأَكُمْ وَجَعَلَ لَكُمُ ٱلسَّمْعَ وَٱلْأَبْصَٰرَ وَٱلْأَفْـِٔدَةَ ۖ قَلِيلًۭا مَّا تَشْكُرُونَ","ru":"Скажи: «Он - Тот, Кто создал вас и наделил вас слухом, зрением и сердцами. Как же мала ваша благодарность!».","en":"Say, \"It is He who has produced you and made for you hearing and vision and hearts; little are you grateful.\""},{"n":24,"g":5265,"ar":"قُلْ هُوَ ٱلَّذِى ذَرَأَكُمْ فِى ٱلْأَرْضِ وَإِلَيْهِ تُحْشَرُونَ","ru":"Скажи: «Он - Тот, Кто расселил вас по земле, и к Нему вы будете собраны».","en":"Say, \"It is He who has multiplied you throughout the earth, and to Him you will be gathered.\""},{"n":25,"g":5266,"ar":"وَيَقُولُونَ مَتَىٰ هَٰذَا ٱلْوَعْدُ إِن كُنتُمْ صَٰدِقِينَ","ru":"Они говорят: «Когда же наступит обещанное, если вы говорите правду?».","en":"And they say, \"When is this promise, if you should be truthful?\""},{"n":26,"g":5267,"ar":"قُلْ إِنَّمَا ٱلْعِلْمُ عِندَ ٱللَّهِ وَإِنَّمَآ أَنَا۠ نَذِيرٌۭ مُّبِينٌۭ","ru":"Скажи: «Знание об этом - у Аллаха, а я - всего лишь предостерегающий и разъясняющий увещеватель».","en":"Say, \"The knowledge is only with Allah, and I am only a clear warner.\""},{"n":27,"g":5268,"ar":"فَلَمَّا رَأَوْهُ زُلْفَةًۭ سِيٓـَٔتْ وُجُوهُ ٱلَّذِينَ كَفَرُوا۟ وَقِيلَ هَٰذَا ٱلَّذِى كُنتُم بِهِۦ تَدَّعُونَ","ru":"Когда они увидят его (наказание в День воскресения) вблизи от себя, лица неверующих опечалятся, и тогда им скажут: «Вот то, что вы призывали!».","en":"But when they see it approaching, the faces of those who disbelieve will be distressed, and it will be said, \"This is that for which you used to call.\""},{"n":28,"g":5269,"ar":"قُلْ أَرَءَيْتُمْ إِنْ أَهْلَكَنِىَ ٱللَّهُ وَمَن مَّعِىَ أَوْ رَحِمَنَا فَمَن يُجِيرُ ٱلْكَٰفِرِينَ مِنْ عَذَابٍ أَلِيمٍۢ","ru":"Скажи: «Как вы думаете, кто защитит от мучительных страданий неверующих, если Аллах погубит меня и тех, кто со мной, или помилует нас?».","en":"Say, [O Muhammad], \"Have you considered: whether Allah should cause my death and those with me or have mercy upon us, who can protect the disbelievers from a painful punishment?\""},{"n":29,"g":5270,"ar":"قُلْ هُوَ ٱلرَّحْمَٰنُ ءَامَنَّا بِهِۦ وَعَلَيْهِ تَوَكَّلْنَا ۖ فَسَتَعْلَمُونَ مَنْ هُوَ فِى ضَلَٰلٍۢ مُّبِينٍۢ","ru":"Скажи: «Он - Милостивый! Мы уверовали в Него и уповаем только на Него, и вы узнаете, кто пребывает в очевидном заблуждении».","en":"Say, \"He is the Most Merciful; we have believed in Him, and upon Him we have relied. And you will [come to] know who it is that is in clear error.\""},{"n":30,"g":5271,"ar":"قُلْ أَرَءَيْتُمْ إِنْ أَصْبَحَ مَآؤُكُمْ غَوْرًۭا فَمَن يَأْتِيكُم بِمَآءٍۢ مَّعِينٍۭ","ru":"Скажи: «Как вы думаете, кто одарит вас родниковой водой, если ваша вода уйдет под землю?».","en":"Say, \"Have you considered: if your water was to become sunken [into the earth], then who could bring you flowing water?\""}],"112":[{"n":1,"g":6222,"ar":"بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ قُلْ هُوَ ٱللَّهُ أَحَدٌ","ru":"Скажи: «Он - Аллах Единый,","en":"Say, \"He is Allah, [who is] One,","tt":"Әйт: «Ул — Аллаһ Бер!","tr":"Куль хуваллаху ахад"},{"n":2,"g":6223,"ar":"ٱللَّهُ ٱلصَّمَدُ","ru":"Аллах Самодостаточный.","en":"Allah, the Eternal Refuge.","tt":"Аллаһ Мәңгелек, бернәрсәгә дә мохтаҗ түгел (һәркем Аңа мохтаҗ).","tr":"Аллахус-самад"},{"n":3,"g":6224,"ar":"لَمْ يَلِدْ وَلَمْ يُولَدْ","ru":"Он не родил и не был рожден,","en":"He neither begets nor is born,","tt":"Ул тудырмады да һәм тудырылмады да.","tr":"Лям ялид ва лям юляд"},{"n":4,"g":6225,"ar":"وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ","ru":"и нет никого равного Ему».","en":"Nor is there to Him any equivalent.\"","tt":"Һәм беркем дә Аңа тиң булмады».","tr":"Ва лям йакул-ляху куфуван ахад"}],"113":[{"n":1,"g":6226,"ar":"بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ","ru":"Скажи: «Прибегаю к защите Господа рассвета","en":"Say, \"I seek refuge in the Lord of daybreak","tt":"Әйт: «Таңның Раббысына сыенам,","tr":"Куль агузу би-Раббиль-фаляк"},{"n":2,"g":6227,"ar":"مِن شَرِّ مَا خَلَقَ","ru":"от зла того, что Он сотворил,","en":"From the evil of that which He created","tt":"Ул бар иткән нәрсәләрнең явызлыгыннан,","tr":"Мин шарри ма халяк"},{"n":3,"g":6228,"ar":"وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ","ru":"от зла мрака, когда он наступает,","en":"And from the evil of darkness when it settles","tt":"Һәм караңгылыгы баскан вакытта төннең явызлыгыннан,","tr":"Ва мин шарри гасикин иза вакаб"},{"n":4,"g":6229,"ar":"وَمِن شَرِّ ٱلنَّفَّٰثَٰتِ فِى ٱلْعُقَدِ","ru":"от зла колдуний, поплевывающих на узлы,","en":"And from the evil of the blowers in knots","tt":"Һәм төеннәргә өрүчеләрнең явызлыгыннан,","tr":"Ва мин шаррин-наффасати филь-укад"},{"n":5,"g":6230,"ar":"وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ","ru":"от зла завистника, когда он завидует».","en":"And from the evil of an envier when he envies.\"","tt":"Һәм көнләшүче көнләшкән вакытта аның явызлыгыннан».","tr":"Ва мин шарри хасидин иза хасад"}],"114":[{"n":1,"g":6231,"ar":"بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ","ru":"Скажи: «Прибегаю к защите Господа людей,","en":"Say, \"I seek refuge in the Lord of mankind,","tt":"Әйт: «Кешеләрнең Раббысына сыенам,","tr":"Куль агузу би-Раббин-нас"},{"n":2,"g":6232,"ar":"مَلِكِ ٱلنَّاسِ","ru":"Царя людей,","en":"The Sovereign of mankind.","tt":"Кешеләрнең Патшасына,","tr":"Маликин-нас"},{"n":3,"g":6233,"ar":"إِلَٰهِ ٱلنَّاسِ","ru":"Бога людей,","en":"The God of mankind,","tt":"Кешеләрнең Илаһына,","tr":"Иляхин-нас"},{"n":4,"g":6234,"ar":"مِن شَرِّ ٱلْوَسْوَاسِ ٱلْخَنَّاسِ","ru":"от зла искусителя отступающего (или сжимающегося) при поминании Аллаха,","en":"From the evil of the retreating whisperer -","tt":"Вәсвәсә салучы, качучы шайтанның явызлыгыннан,","tr":"Мин шарриль-васвасиль-ханнас"},{"n":5,"g":6235,"ar":"ٱلَّذِى يُوَسْوِسُ فِى صُدُورِ ٱلنَّاسِ","ru":"который наущает в груди людей","en":"Who whispers [evil] into the breasts of mankind -","tt":"Ул кешеләрнең күкрәкләренә вәсвәсә сала,","tr":"Аллязи йувасвису фи судурин-нас"},{"n":6,"g":6236,"ar":"مِنَ ٱلْجِنَّةِ وَٱلنَّاسِ","ru":"и бывает из джиннов и людей».","en":"From among the jinn and mankind.\"","tt":"Җеннәрдән дә, кешеләрдән дә булган шайтаннардан».","tr":"Миналь-джиннати ван-нас"}]};

let currentQuranSurah = parseInt(store.get('quran_last_surah'), 10) || 1;
let currentQuranAyahs = [];
let quranFontSize = parseInt(store.get('quran_font_size'), 10) || 24;
let quranShowTranslit = store.get('quran_show_translit') !== 'false';
let quranShowTrans = store.get('quran_show_trans') !== 'false';
let quranHifzMode = store.get('quran_hifz_mode') === 'true';
let activeQuranAyah = null;
let quranAudio = null;
let quranAudioObjectUrl = null;
let isSurahPlaying = false;
let isAudioPaused = false;
let quranAudioMode = store.get('quran_audio_mode') || 'surah'; // 'surah' | 'ayah'
let quranPlaybackRate = parseFloat(store.get('quran_speed')) || 1.0;
let quranRepeatMode = store.get('quran_repeat') || 'off'; // 'off' | 'surah' | 'ayah3' | 'ayah5' | 'ayahInf'
let ayahRepeatCounter = 0;
let quranSleepMinutes = 0; // 0 | 10 | 20 | 30 | 60 | -1 ('end')
let quranSleepEndTs = 0;
let quranSleepInterval = null;
let quranSurahFilter = 'all';
let activeQuranTab = 'read';
let activePlaylist = null; // { id, surahs: [], index: 0 }
let isBatchDownloading = false;
let batchCancelRequested = false;
const quranCache = {};

const QURAN_JUZ_STARTS = [
  [1,1,1],[2,2,142],[3,2,253],[4,3,93],[5,4,24],[6,4,148],[7,5,82],[8,6,111],[9,7,88],[10,8,41],
  [11,9,93],[12,11,6],[13,12,53],[14,15,1],[15,17,1],[16,18,75],[17,21,1],[18,23,1],[19,25,21],[20,27,56],
  [21,29,46],[22,33,31],[23,36,28],[24,39,32],[25,41,47],[26,46,1],[27,51,31],[28,58,1],[29,67,1],[30,78,1]
];

const CURATED_RECITERS = [
  { id:'alafasy', ru:'Мишари Рашид Аль-Афаси', tt:'Мишари Рәшит Әл-Афаси', en:'Mishary Rashid Alafasy', ar:'مشاري راشد العفاسي', style:'Murattal • Без VPN (РФ)', qa:'qdc/mishari_al_afasy/murattal/{n}.mp3', isNet:'ar.alafasy', mp3Server:'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/', everyAyah:'Alafasy_128kbps', versesPath:'Alafasy/mp3' },
  { id:'sudais', ru:'Абдуррахман Ас-Судайс', tt:'Габдрахман Әс-Сүдәйс', en:'Abdurrahman As-Sudais', ar:'عبد الرحمن السديس', style:'Мекка • Без VPN (РФ)', qa:'qdc/abdurrahmaan_as_sudais/murattal/{n}.mp3', qaAlt:'quran/abdurrahmaan_as-sudays/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/', everyAyah:'Abdurrahmaan_As-Sudais_192kbps', versesPath:'Sudais/mp3' },
  { id:'muaiqly', ru:'Махер Аль-Муайкли', tt:'Маһир Әл-Муайкли', en:'Maher Al Muaiqly', ar:'ماهر المعيقلي', style:'Нараспев • Без VPN (РФ)', qa:'quran/maher_256/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/maher-muaiqly/r3/', everyAyah:'MaherAlMuaiqly128kbps' },
  { id:'dosari', ru:'Ясир Ад-Досари', tt:'Ясир Әд-Дәүсәри', en:'Yasser Al-Dosari', ar:'ياسر الدوسري', style:'Эмоциональный • Без VPN (РФ)', qa:'quran/yasser_ad-dussary/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/yasser-dosari/r1/', everyAyah:'Yasser_Ad-Dussary_128kbps' },
  { id:'husary', ru:'Махмуд Халиль Аль-Хусари', tt:'Мәхмүт Хәлил Әл-Хусари', en:'Mahmoud Khalil Al-Husary', ar:'محمود خليل الحصري', style:'Классика таджвида • Без VPN', qa:'qdc/khalil_al_husary/murattal/{n}.mp3', qaAlt:'quran/mahmood_khaleel_al-husaree/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/mahmoud-husary/r2/', everyAyah:'Husary_128kbps' },
  { id:'minshawi', ru:'Мухаммад Сиддик Аль-Миншави', tt:'Мөхәммәд Сиддыйк Әл-Миншави', en:'Mohamed Siddiq Al-Minshawi', ar:'محمد صديق المنشاوي', style:'Классика • Без VPN (РФ)', qa:'qdc/siddiq_minshawi/murattal/{n}.mp3', qaAlt:'quran/muhammad_siddeeq_al-minshaawee/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/muhammad-minshawi/r3/', everyAyah:'Minshawy_Murattal_128kbps', versesPath:'Minshawi/Murattal/mp3' },
  { id:'abdulbasit', ru:'Абдуль-Басит Абдус-Самад', tt:'Габделбасит Габдессамәд', en:'Abdul Basit Abdus Samad', ar:'عبد الباسط عبد الصمد', style:'Муратталь • Без VPN (РФ)', qa:'qdc/abdul_baset/murattal/{n}.mp3', qaAlt:'quran/abdul_basit_murattal/{p3}.mp3', isNet:'ar.abdulbasitmurattal', mp3Server:'https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r3/', everyAyah:'Abdul_Basit_Murattal_192kbps', versesPath:'AbdulBaset/Murattal/mp3' },
  { id:'ghamdi', ru:'Саад Аль-Гамиди', tt:'Сәгд Әл-Гамиди', en:'Saad Al-Ghamdi', ar:'سعد الغامدي', style:'Спокойный • Без VPN (РФ)', qa:'quran/sa3d_al-ghaamidi/complete/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/saad-ghamdi/r1/', everyAyah:'Ghamadi_40kbps' },
  { id:'shuraim', ru:'Сауд Аш-Шурайм', tt:'Сәгуд Әш-Шөрәйм', en:'Saud Al-Shuraim', ar:'سعود الشريم', style:'Мекка • Без VPN (РФ)', qa:'qdc/saud_ash-shuraym/murattal/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/saud-shuraim/r1/', everyAyah:'Saood_ash-Shuraym_128kbps' },
  { id:'shatri', ru:'Абу Бакр Аш-Шатри', tt:'Әбу Бәкер Әш-Шатри', en:'Abu Bakr Al-Shatri', ar:'أبو بكر الشاطري', style:'Мелодичный • Без VPN (РФ)', qa:'qdc/abu_bakr_shatri/murattal/{n}.mp3', qaAlt:'quran/abu_bakr_ash-shaatree/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/abubakr-shatri/r1/', everyAyah:'Abu_Bakr_Ash-Shaatree_128kbps', versesPath:'Shatri/mp3' },
  { id:'ajmi', ru:'Ахмад Аль-Аджами', tt:'Әхмәд Әл-Аҗәми', en:'Ahmad Al-Ajmi', ar:'أحمد العجمي', style:'Глубокий • Без VPN (РФ)', qa:'quran/ahmed_ibn_3ali_al-3ajamy/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/ahmad-ajmi/r1/', everyAyah:'ahmed_ibn_ali_al_ajamy_128kbps' },
  { id:'qatami', ru:'Насер Аль-Катами', tt:'Насыйр Әл-Катами', en:'Nasser Al-Qatami', ar:'ناصر القطامي', style:'Проникновенный • Без VPN (РФ)', qa:'quran/nasser_bin_ali_alqatami/{p3}.mp3', mp3Server:'https://cdn.mp3quran.net/audio/nasser-qatami/r1/', everyAyah:'Nasser_Alqatami_128kbps' },
  { id:'ayyoob', ru:'Мухаммад Айюб', tt:'Мөхәммәд Әюп', en:'Muhammad Ayyub', ar:'محمد أيوب', style:'Мединский • Без VPN (РФ)', qa:'quran/muhammad_ayyoob/{p3}.mp3', everyAyah:'Muhammad_Ayyoub_128kbps' },
  { id:'rifai', ru:'Хани Ар-Рифаи', tt:'Һани Әр-Рифагый', en:'Hani Ar-Rifai', ar:'هاني الرفاعي', style:'Мягкий • Без VPN (РФ)', qa:'qdc/hani_ar_rifai/murattal/{n}.mp3', everyAyah:'Hani_Rifai_192kbps' },
  { id:'tunaiji', ru:'Халифа Ат-Тунайджи', tt:'Хәлифә Әт-Төнәйҗи', en:'Khalifah Al Tunaiji', ar:'خليفة الطنيجي', style:'Чёткий • Без VPN (РФ)', qa:'qdc/khalifah_taniji/murattal/{n}.mp3', everyAyah:'khalefa_al_tunaiji_64kbps' }
];
let dynamicReciters = [];
try {
  const savedRec = JSON.parse(store.get('quran_dynamic_reciters') || '[]');
  if (Array.isArray(savedRec)) dynamicReciters = savedRec;
} catch (e) {}
let selectedReciterId = store.get('quran_reciter_id') || 'alafasy';

const QURAN_PLAYLISTS = [
  { id:'sleep', icon:'🌙', surahs:[67, 55, 112, 113, 114],
    ru:{ title:'Перед сном и Покой', desc:'Сура Аль-Мульк (защита от мук могилы), Ар-Рахман и три оберегающие суры' },
    tt:{ title:'Йокы алдыннан тынычлык', desc:'Әл-Мүлк, Әр-Рахман һәм саклаучы сүрәләр' },
    en:{ title:'Peaceful Sleep & Rest', desc:'Surah Al-Mulk, Ar-Rahman & the Three Quls for tranquility' }
  },
  { id:'focus', icon:'🎧', surahs:[36, 50, 78, 87, 93, 94],
    ru:{ title:'Глубокий фокус и Работа', desc:'Ровное чтение для концентрации, учёбы и вдумчивых дел' },
    tt:{ title:'Тирән фокус һәм Эш', desc:'Уку һәм эш вакытында игътибар туплау өчен' },
    en:{ title:'Deep Focus & Study', desc:'Steady recitation for deep work, studying, and reflection' }
  },
  { id:'friday', icon:'🕌', surahs:[18, 62, 112],
    ru:{ title:'Пятничный свет (Джума)', desc:'Сура Аль-Кахф — свет между двумя пятницами, и сура Аль-Джумуа' },
    tt:{ title:'Җомга нуры', desc:'Әл-Кәһф һәм Әл-Җомга сүрәләре' },
    en:{ title:'Friday Blessing (Jumuah)', desc:'Surah Al-Kahf & Al-Jumuah for your Friday routine' }
  },
  { id:'heart', icon:'💚', surahs:[36, 56, 76, 1],
    ru:{ title:'Сердце Корана и Благодарность', desc:'Йа Син, Аль-Вакиа и Аль-Инсан для духовного обновления' },
    tt:{ title:'Коръән йөрәге һәм Шөкер', desc:'Йәсин, Әл-Вәкыя һәм Әл-Инсан сүрәләре' },
    en:{ title:'Heart of the Quran', desc:'Ya-Sin, Al-Waqiah & Al-Insan for spiritual renewal' }
  },
  { id:'protection', icon:'🛡️', surahs:[1, 109, 112, 113, 114],
    ru:{ title:'Утренняя и вечерняя защита', desc:'Аль-Фатиха и суры защиты от всякого зла и тревог' },
    tt:{ title:'Иртәнге һәм кичке саклану', desc:'Әл-Фатиха һәм бәлаләрдән саклаучы сүрәләр' },
    en:{ title:'Morning & Evening Protection', desc:'Al-Fatihah, Al-Kafirun, and the protective surahs' }
  }
];

function getAllReciters() {
  return [...CURATED_RECITERS, ...dynamicReciters];
}
function getActiveReciter() {
  return getAllReciters().find(r => r.id === selectedReciterId) || CURATED_RECITERS[0];
}
function getReciterDisplayName(rec) {
  if (!rec) return 'Alafasy';
  return rec[currentLang] || rec.ru || rec.en || rec.name || rec.id;
}
function pad3(n) { return String(n).padStart(3, '0'); }
function getSurahAudioKey(recId, surahNum) { return 's_' + recId + '_' + pad3(surahNum); }
function getAyahAudioKey(recId, surahNum, ayahNum) { return 'a_' + recId + '_' + pad3(surahNum) + '_' + pad3(ayahNum); }
function getSurahRemoteAudioUrls(rec, surahNum, forBrowserFetch = false) {
  const p3 = pad3(surahNum);
  const urls = [];
  const pushQa = (tpl) => {
    if (!tpl) return;
    urls.push('https://download.quranicaudio.com/' + tpl.replace('{n}', String(surahNum)).replace('{p3}', p3));
  };
  // 1. Приоритет — прямой BunnyCDN (работает в РФ без VPN и Cloudflare, CORS=*)
  if (rec) {
    pushQa(rec.qa);
    pushQa(rec.qaAlt);
    // 2. Прямой сервер Hetzner (без Cloudflare; подходит для <audio> и нативного Android-загрузчика)
    if (rec.isNet && (!forBrowserFetch || QuranOffline.isNative())) {
      urls.push('https://cdn.islamic.network/quran/audio-surah/128/' + rec.isNet + '/' + surahNum + '.mp3');
    }
    // 3. Дополнительный резерв MP3Quran
    if (rec.mp3Server) {
      const base = rec.mp3Server.endsWith('/') ? rec.mp3Server : (rec.mp3Server + '/');
      urls.push(base + p3 + '.mp3');
    }
  }
  if (!urls.length) {
    urls.push('https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/' + surahNum + '.mp3');
  }
  return [...new Set(urls)];
}
function getSurahRemoteAudioUrl(rec, surahNum) {
  return getSurahRemoteAudioUrls(rec, surahNum, true)[0];
}
function getAyahRemoteAudioUrls(rec, surahNum, ayahNum, gNum, forBrowserFetch = false) {
  const p3s = pad3(surahNum);
  const p3a = pad3(ayahNum);
  const urls = [];
  const ea = (rec && rec.everyAyah) ? rec.everyAyah : 'Alafasy_128kbps';
  urls.push('https://everyayah.com/data/' + ea + '/' + p3s + p3a + '.mp3');
  if (rec && rec.versesPath) {
    urls.push('https://verses.quran.com/' + rec.versesPath + '/' + p3s + p3a + '.mp3');
    urls.push('https://audio.qurancdn.com/' + rec.versesPath + '/' + p3s + p3a + '.mp3');
  }
  if ((!forBrowserFetch || QuranOffline.isNative()) && gNum) {
    const isId = (rec && rec.isNet) ? rec.isNet : 'ar.alafasy';
    urls.push('https://cdn.islamic.network/quran/audio/128/' + isId + '/' + gNum + '.mp3');
  }
  return [...new Set(urls)];
}
function getAyahRemoteAudioUrl(rec, surahNum, ayahNum, gNum) {
  return getAyahRemoteAudioUrls(rec, surahNum, ayahNum, gNum, true)[0];
}

// ==========================================
// ОФЛАЙН-ХРАНИЛИЩЕ КОРАНА (Android Native + IndexedDB)
// ==========================================
const QuranOffline = {
  dbPromise: null,
  offlineTexts: new Set(),
  offlineAudioMap: {}, // key -> { bytes }
  totalBytes: 0,
  isNative() {
    return !!(window.NamazHost && typeof window.NamazHost.hasNativeQuranCache === 'function' && window.NamazHost.hasNativeQuranCache());
  },
  openDb() {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      try {
        const req = window.indexedDB.open('namaz_quran_offline', 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('texts')) db.createObjectStore('texts', { keyPath: 'surah' });
          if (!db.objectStoreNames.contains('audios')) db.createObjectStore('audios', { keyPath: 'key' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IDB error'));
      } catch (err) {
        reject(err);
      }
    });
    return this.dbPromise;
  },
  async saveText(surahNum, ayahs) {
    if (this.isNative()) {
      const ok = window.NamazHost.saveQuranText(surahNum, JSON.stringify(ayahs));
      if (ok) this.offlineTexts.add(surahNum);
      return ok;
    }
    try {
      const db = await this.openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction('texts', 'readwrite');
        tx.objectStore('texts').put({ surah: surahNum, ayahs, ts: Date.now() });
        tx.oncomplete = () => { this.offlineTexts.add(surahNum); resolve(true); };
        tx.onerror = () => resolve(false);
      });
    } catch (e) { return false; }
  },
  async getText(surahNum) {
    if (this.isNative()) {
      try {
        const raw = window.NamazHost.getQuranText(surahNum);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) return parsed;
        }
      } catch (e) {}
      return null;
    }
    try {
      const db = await this.openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction('texts', 'readonly');
        const req = tx.objectStore('texts').get(surahNum);
        req.onsuccess = () => resolve(req.result ? req.result.ayahs : null);
        req.onerror = () => resolve(null);
      });
    } catch (e) { return null; }
  },
  async getAudioPlayUrl(key) {
    if (this.isNative()) {
      const url = window.NamazHost.getOfflineAudioUrl(key);
      return url || null;
    }
    try {
      const db = await this.openDb();
      const rec = await new Promise((resolve) => {
        const tx = db.transaction('audios', 'readonly');
        const req = tx.objectStore('audios').get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      if (rec && rec.blob) {
        if (quranAudioObjectUrl) {
          try { URL.revokeObjectURL(quranAudioObjectUrl); } catch (e) {}
          quranAudioObjectUrl = null;
        }
        quranAudioObjectUrl = URL.createObjectURL(rec.blob);
        return quranAudioObjectUrl;
      }
      return null;
    } catch (e) { return null; }
  },
  hasAudio(key) {
    if (this.isNative()) return !!window.NamazHost.hasOfflineAudio(key);
    return !!this.offlineAudioMap[key];
  },
  async downloadAudio(key, urlsOrUrl, onProgress) {
    const urls = Array.isArray(urlsOrUrl) ? urlsOrUrl.filter(Boolean) : [urlsOrUrl].filter(Boolean);
    if (!urls.length) throw new Error('No mirror URL');

    if (this.isNative()) {
      if (window.NamazHost.hasOfflineAudio(key)) {
        if (onProgress) onProgress(100);
        return true;
      }
      return await new Promise((resolve, reject) => {
        window.__nativeAudioCallbacks = window.__nativeAudioCallbacks || {};
        window.__nativeAudioCallbacks[key] = { onProgress, resolve, reject };
        window.NamazHost.downloadQuranAudio(key, urls.join('|'));
      });
    }
    const db = await this.openDb();
    let lastErr = new Error('Download failed');
    for (const mirrorUrl of urls) {
      const ctrl = new AbortController();
      const hdrTimer = setTimeout(() => ctrl.abort(), 14000);
      try {
        const res = await fetch(mirrorUrl, { signal: ctrl.signal });
        clearTimeout(hdrTimer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const total = parseInt(res.headers.get('content-length') || '0', 10);
        let blob;
        if (res.body && res.body.getReader && total > 0) {
          const reader = res.body.getReader();
          const chunks = [];
          let received = 0;
          while (true) {
            const chunkTimer = setTimeout(() => ctrl.abort(), 20000);
            const { done, value } = await reader.read().finally(() => clearTimeout(chunkTimer));
            if (done) break;
            chunks.push(value);
            received += value.length;
            if (onProgress) onProgress(Math.min(100, Math.round((received * 100) / total)));
          }
          blob = new Blob(chunks, { type: 'audio/mpeg' });
        } else {
          blob = await res.blob();
          if (onProgress) onProgress(100);
        }
        if (!blob || blob.size < 256) throw new Error('Empty audio');
        await new Promise((resolve, reject) => {
          const tx = db.transaction('audios', 'readwrite');
          tx.objectStore('audios').put({ key, blob, bytes: blob.size, ts: Date.now() });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
        this.offlineAudioMap[key] = { bytes: blob.size };
        return true;
      } catch (e) {
        clearTimeout(hdrTimer);
        lastErr = e;
      }
    }
    throw lastErr;
  },
  async deleteAudio(key) {
    if (this.isNative()) {
      window.NamazHost.deleteOfflineAudio(key);
      delete this.offlineAudioMap[key];
      return true;
    }
    try {
      const db = await this.openDb();
      await new Promise((resolve) => {
        const tx = db.transaction('audios', 'readwrite');
        tx.objectStore('audios').delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
      delete this.offlineAudioMap[key];
      return true;
    } catch (e) { return false; }
  },
  async refreshStats() {
    this.offlineTexts.clear();
    this.offlineAudioMap = {};
    this.totalBytes = 0;
    if (this.isNative()) {
      try {
        const stats = JSON.parse(window.NamazHost.getOfflineStatsJson() || '{}');
        (stats.textSurahs || []).forEach(n => this.offlineTexts.add(Number(n)));
        (stats.audioFiles || []).forEach(f => { this.offlineAudioMap[f.key] = { bytes: f.bytes || 0 }; });
        this.totalBytes = stats.totalBytes || 0;
      } catch (e) {}
      return;
    }
    try {
      const db = await this.openDb();
      await new Promise((resolve) => {
        const tx = db.transaction(['texts', 'audios'], 'readonly');
        const tReq = tx.objectStore('texts').getAllKeys();
        tReq.onsuccess = () => { (tReq.result || []).forEach(k => this.offlineTexts.add(Number(k))); };
        const aReq = tx.objectStore('audios').getAll();
        aReq.onsuccess = () => {
          (aReq.result || []).forEach(item => {
            const b = item.bytes || (item.blob ? item.blob.size : 0);
            this.offlineAudioMap[item.key] = { bytes: b };
            this.totalBytes += b;
          });
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (e) {}
  },
  async clearAll() {
    if (this.isNative()) {
      window.NamazHost.clearQuranOfflineCache();
    } else {
      try {
        const db = await this.openDb();
        await new Promise((resolve) => {
          const tx = db.transaction(['texts', 'audios'], 'readwrite');
          tx.objectStore('texts').clear();
          tx.objectStore('audios').clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch (e) {}
    }
    await this.refreshStats();
  }
};

window.__onNativeAudioProgress = function(key, pct) {
  const cb = window.__nativeAudioCallbacks && window.__nativeAudioCallbacks[key];
  if (cb && cb.onProgress) cb.onProgress(pct);
};
window.__onNativeAudioDone = function(key, ok, msg) {
  const cb = window.__nativeAudioCallbacks && window.__nativeAudioCallbacks[key];
  if (cb) {
    delete window.__nativeAudioCallbacks[key];
    if (ok) cb.resolve(true);
    else cb.reject(new Error(msg || 'download_failed'));
  }
};

// ==========================================
// УТИЛИТЫ КОРАНА, ЗАКЛАДКИ, ИЗБРАННОЕ, ДЖУЗЫ
// ==========================================
function getFavoriteSurahs() {
  try { return JSON.parse(store.get('quran_fav_surahs') || '[]'); } catch (e) { return []; }
}
function isFavoriteSurah(n) { return getFavoriteSurahs().includes(n); }
function toggleFavoriteSurah(n) {
  const favs = getFavoriteSurahs();
  const idx = favs.indexOf(n);
  if (idx >= 0) favs.splice(idx, 1); else favs.push(n);
  store.set('quran_fav_surahs', JSON.stringify(favs));
  updateQuranSurahActionButtons();
  renderQuranPlaylists();
  if (quranSurahFilter === 'fav') filterQuranSurahs(document.getElementById('quranSearch')?.value || '');
}

function renderJuzSelect() {
  const sel = document.getElementById('quranJuzSelect');
  if (!sel) return;
  const lbl = currentLang === 'tt' ? 'Җүз' : (currentLang === 'en' ? 'Juz' : 'Джуз');
  sel.innerHTML = QURAN_JUZ_STARTS.map(j => '<option value="' + j[0] + '">' + lbl + ' ' + j[0] + '</option>').join('');
}

function jumpToQuranJuz(juzNum) {
  const j = QURAN_JUZ_STARTS.find(x => x[0] === juzNum);
  if (!j) return;
  openQuranSurah(j[1], j[2]);
}

function setQuranSurahFilter(mode) {
  quranSurahFilter = mode;
  ['all', 'meccan', 'medinan', 'fav', 'offline'].forEach(m => {
    const btn = document.getElementById('qSurahFilter_' + m);
    if (btn) btn.classList.toggle('active', m === mode);
  });
  filterQuranSurahs(document.getElementById('quranSearch')?.value || '');
}

function getFilteredSurahs(query) {
  const q = (query || '').trim().toLowerCase();
  const favs = getFavoriteSurahs();
  return QURAN_SURAHS_INDEX.filter(s => {
    if (quranSurahFilter === 'meccan' && s[6] !== 1) return false;
    if (quranSurahFilter === 'medinan' && s[6] !== 0) return false;
    if (quranSurahFilter === 'fav' && !favs.includes(s[0])) return false;
    if (quranSurahFilter === 'offline' && !OFFLINE_QURAN_DATA[String(s[0])] && !QuranOffline.offlineTexts.has(s[0])) return false;
    if (!q) return true;
    return String(s[0]) === q || s[1].toLowerCase().includes(q) || s[2].toLowerCase().includes(q) || s[3].includes(q);
  });
}

function renderQuranSurahOptions(list) {
  const select = document.getElementById('quranSurahSelect');
  if (!select) return;
  const items = list || getFilteredSurahs(document.getElementById('quranSearch')?.value || '');
  const dict = I18N[currentLang] || I18N.ru;
  const rec = getActiveReciter();

  if (!items.length) {
    select.innerHTML = '<option value="' + currentQuranSurah + '">—</option>';
    return;
  }
  select.innerHTML = items.map(s => {
    const sName = (currentLang === 'en') ? s[2] : s[1];
    const totalLabel = (dict.quranTotalAyahs || '{n} аятов').replace('{n}', s[4]);
    const hasTxt = !!(OFFLINE_QURAN_DATA[String(s[0])] || QuranOffline.offlineTexts.has(s[0]));
    const hasAud = QuranOffline.hasAudio(getSurahAudioKey(rec.id, s[0]));
    const badge = hasAud ? ' 🎧' : (hasTxt ? ' 📄' : '');
    return '<option value="' + s[0] + '">' + s[0] + '. ' + sName + ' (' + s[2] + ') • ' + totalLabel + badge + '</option>';
  }).join('');

  if (items.some(s => s[0] === currentQuranSurah)) {
    select.value = String(currentQuranSurah);
  }
}

function filterQuranSurahs(query) {
  renderQuranSurahOptions(getFilteredSurahs(query));
}

async function fetchGitHubMirrorSurah(surahNum) {
  const base = 'https://raw.githubusercontent.com/fawazahmed0/quran-api/1/editions/';
  const ctrl = new AbortController();
  const tm = setTimeout(() => ctrl.abort(), 14000);
  try {
    const [arJ, ruJ, ttJ, enJ, trJ] = await Promise.all([
      fetch(base + 'ara-quranuthmanihaf/' + surahNum + '.json', { signal: ctrl.signal }).then(r => { if (!r.ok) throw new Error('gh_ar'); return r.json(); }),
      fetch(base + 'rus-elmirkuliev/' + surahNum + '.json', { signal: ctrl.signal }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(base + 'tat-yakubibnnugman/' + surahNum + '.json', { signal: ctrl.signal }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(base + 'eng-ummmuhammad/' + surahNum + '.json', { signal: ctrl.signal }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(base + 'ara-quranphoneticst-la/' + surahNum + '.json', { signal: ctrl.signal }).then(r => r.ok ? r.json() : null).catch(() => null)
    ]);
    const arList = arJ && arJ.chapter ? arJ.chapter : [];
    if (!arList.length) throw new Error('Malformed GH Quran mirror');
    const surahInfo = QURAN_SURAHS_INDEX.find(s => s[0] === surahNum);
    const offset = surahInfo ? surahInfo[5] : 0;
    const ruList = ruJ && ruJ.chapter ? ruJ.chapter : [];
    const ttList = ttJ && ttJ.chapter ? ttJ.chapter : [];
    const enList = enJ && enJ.chapter ? enJ.chapter : [];
    const trList = trJ && trJ.chapter ? trJ.chapter : [];
    return arList.map((item, idx) => ({
      n: item.verse || (idx + 1),
      g: offset + (item.verse || (idx + 1)),
      ar: item.text || '',
      ru: ruList[idx] ? ruList[idx].text : '',
      tt: ttList[idx] ? ttList[idx].text : '',
      en: enList[idx] ? enList[idx].text : '',
      tr: trList[idx] ? trList[idx].text : ''
    }));
  } finally {
    clearTimeout(tm);
  }
}

async function fetchOnlineSurah(surahNum) {
  if (quranCache[surahNum]) return quranCache[surahNum];

  // Проверяем локальное офлайн-хранилище (IndexedDB / Android filesDir)
  const stored = await QuranOffline.getText(surahNum);
  if (stored && stored.length) {
    quranCache[surahNum] = stored;
    return stored;
  }

  let ayahs = null;
  const surahController = new AbortController();
  const surahTimeout = setTimeout(() => surahController.abort(), 10000);
  try {
    const res = await fetch('https://api.alquran.cloud/v1/surah/' + surahNum + '/editions/quran-uthmani,ru.kuliev,tt.nugman,en.sahih,en.transliteration', { signal: surahController.signal });
    if (!res.ok) throw new Error('HTTP error ' + res.status);
    const data = await res.json();
    if (!data || !data.data || data.data.length < 4) throw new Error('Malformed API response');

    const arEdition = data.data[0].ayahs;
    const ruEdition = data.data[1].ayahs;
    const ttEdition = data.data[2].ayahs;
    const enEdition = data.data[3].ayahs;
    const trEdition = data.data[4] ? data.data[4].ayahs : [];
    const surahInfo = QURAN_SURAHS_INDEX.find(s => s[0] === surahNum);
    const offset = surahInfo ? surahInfo[5] : 0;

    ayahs = arEdition.map((item, idx) => ({
      n: item.numberInSurah,
      g: offset + item.numberInSurah,
      ar: item.text,
      ru: ruEdition[idx] ? ruEdition[idx].text : '',
      tt: ttEdition[idx] ? ttEdition[idx].text : '',
      en: enEdition[idx] ? enEdition[idx].text : '',
      tr: trEdition[idx] ? trEdition[idx].text : ''
    }));
  } catch (e) {
    // Резервный GitHub CDN (работает в РФ без Cloudflare и VPN)
    ayahs = await fetchGitHubMirrorSurah(surahNum);
  } finally {
    clearTimeout(surahTimeout);
  }

  quranCache[surahNum] = ayahs;
  QuranOffline.saveText(surahNum, ayahs);
  return ayahs;
}

// ==========================================
// QURANIFY АУДИОПЛЕЕР, СКОРОСТЬ, ПОВТОР, СОН, AMBIENT
// ==========================================
function formatSec(sec) {
  if (!isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

function switchQuranTab(tab) {
  activeQuranTab = tab;
  ['read', 'playlists', 'reciters', 'offline'].forEach(t => {
    const btn = document.getElementById('qTabBtn_' + t);
    const panel = document.getElementById('qPanel_' + t);
    if (btn) btn.classList.toggle('active', t === tab);
    if (panel) panel.style.display = (t === tab) ? 'block' : 'none';
  });
  if (tab === 'reciters') renderRecitersList();
  if (tab === 'playlists') renderQuranPlaylists();
  if (tab === 'offline') refreshQuranOfflineStats();
}

function setQuranAudioMode(mode) {
  quranAudioMode = (mode === 'ayah') ? 'ayah' : 'surah';
  store.set('quran_audio_mode', quranAudioMode);
  const bS = document.getElementById('btnAudioModeSurah');
  const bA = document.getElementById('btnAudioModeAyah');
  if (bS) bS.classList.toggle('active', quranAudioMode === 'surah');
  if (bA) bA.classList.toggle('active', quranAudioMode === 'ayah');
  updateQuranSurahActionButtons();
}

function cycleQuranSpeed() {
  const speeds = [0.75, 1.0, 1.25, 1.5];
  const idx = speeds.indexOf(quranPlaybackRate);
  quranPlaybackRate = speeds[(idx + 1) % speeds.length];
  store.set('quran_speed', String(quranPlaybackRate));
  if (quranAudio) {
    try { quranAudio.playbackRate = quranPlaybackRate; } catch (e) {}
  }
  const btn = document.getElementById('btnQuranSpeed');
  if (btn) btn.textContent = quranPlaybackRate + '×';
}

function cycleQuranRepeat() {
  const order = ['off', 'surah', 'ayah3', 'ayah5', 'ayahInf'];
  const idx = order.indexOf(quranRepeatMode);
  quranRepeatMode = order[(idx + 1) % order.length];
  store.set('quran_repeat', quranRepeatMode);
  ayahRepeatCounter = 0;
  updateRepeatButton();
}

function updateRepeatButton() {
  const btn = document.getElementById('btnQuranRepeat');
  if (!btn) return;
  const labels = {
    off: '🔁 Выкл',
    surah: '🔁 Сура',
    ayah3: '🔂 Аят ×3',
    ayah5: '🔂 Аят ×5',
    ayahInf: '🔂 Аят ∞'
  };
  btn.textContent = labels[quranRepeatMode] || '🔁 Выкл';
  btn.classList.toggle('active', quranRepeatMode !== 'off');
}

function cycleQuranSleep() {
  const seq = [0, 10, 20, 30, 60, -1];
  const idx = seq.indexOf(quranSleepMinutes);
  quranSleepMinutes = seq[(idx + 1) % seq.length];
  if (quranSleepInterval) { clearInterval(quranSleepInterval); quranSleepInterval = null; }
  const btn = document.getElementById('btnQuranSleep');
  const badge = document.getElementById('quranSleepBadge');
  if (quranSleepMinutes === 0) {
    quranSleepEndTs = 0;
    if (btn) { btn.textContent = '🌙 Сон'; btn.classList.remove('active'); }
    if (badge) badge.style.display = 'none';
    return;
  }
  if (quranSleepMinutes === -1) {
    quranSleepEndTs = 0;
    if (btn) { btn.textContent = '🌙 До конца'; btn.classList.add('active'); }
    if (badge) { badge.textContent = '🌙 До конца суры'; badge.style.display = 'inline-block'; }
    return;
  }
  quranSleepEndTs = Date.now() + quranSleepMinutes * 60000;
  if (btn) { btn.textContent = '🌙 ' + quranSleepMinutes + 'м'; btn.classList.add('active'); }
  if (badge) badge.style.display = 'inline-block';
  const tickSleep = () => {
    const rem = Math.max(0, quranSleepEndTs - Date.now());
    if (rem <= 0) {
      clearInterval(quranSleepInterval);
      quranSleepInterval = null;
      quranSleepMinutes = 0;
      if (btn) { btn.textContent = '🌙 Сон'; btn.classList.remove('active'); }
      if (badge) badge.style.display = 'none';
      stopQuranAudio();
      setAmbientSound('off');
      showToast('🌙 Таймер сна сработал');
      return;
    }
    const mm = Math.floor(rem / 60000);
    const ss = Math.floor((rem % 60000) / 1000);
    if (badge) badge.textContent = '🌙 ' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  };
  tickSleep();
  quranSleepInterval = setInterval(tickSleep, 1000);
}

// --- Атмосферный фон (Web Audio API, 100% офлайн) ---
let ambientNodes = null;
let currentAmbient = 'off';
let ambientVolume = parseInt(store.get('quran_ambient_vol'), 10) || 35;

function setAmbientVolume(val) {
  ambientVolume = Math.max(5, Math.min(100, parseInt(val, 10) || 35));
  store.set('quran_ambient_vol', String(ambientVolume));
  if (ambientNodes && ambientNodes.gain && ambientNodes.ctx) {
    try {
      ambientNodes.gain.gain.setTargetAtTime((ambientVolume / 100) * 0.22, ambientNodes.ctx.currentTime, 0.1);
    } catch (e) {}
  }
}

function stopAmbientNodes() {
  if (!ambientNodes) return;
  try {
    if (ambientNodes.src) ambientNodes.src.stop();
    if (ambientNodes.lfo) ambientNodes.lfo.stop();
    if (ambientNodes.osc2) ambientNodes.osc2.stop();
  } catch (e) {}
  ambientNodes = null;
}

function setAmbientSound(kind) {
  currentAmbient = kind;
  ['off', 'rain', 'wind', 'night'].forEach(k => {
    const b = document.getElementById('ambBtn_' + k);
    if (b) b.classList.toggle('active', k === kind);
  });
  stopAmbientNodes();
  if (kind === 'off') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();

    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = kind === 'rain' ? (white * 0.45 + lastOut * 1.4) : (lastOut * 2.6);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    gain.gain.value = (ambientVolume / 100) * 0.22;

    if (kind === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.7;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      ambientNodes = { ctx, src, filter, gain };
    } else if (kind === 'wind') {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 210;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      lfo.start();
      ambientNodes = { ctx, src, filter, gain, lfo };
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      const osc2 = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.value = 136.1;
      oscGain.gain.value = 0.06;
      src.connect(filter);
      filter.connect(gain);
      osc2.connect(oscGain);
      oscGain.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      osc2.start();
      ambientNodes = { ctx, src, filter, gain, osc2 };
    }
  } catch (e) {
    console.warn('Ambient error:', e);
  }
}

function toggleQuranPickerDrawer(force) {
  const drawer = document.getElementById('quranPickerDrawer');
  const btn = document.getElementById('btnToggleQuranPicker');
  if (!drawer) return;
  const open = (typeof force === 'boolean') ? force : (drawer.style.display === 'none' || !drawer.style.display);
  drawer.style.display = open ? 'block' : 'none';
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function toggleQuranViewPanel(force) {
  const panel = document.getElementById('quranViewPanel');
  const btn = document.getElementById('btnToggleViewPanel');
  if (!panel) return;
  const open = (typeof force === 'boolean') ? force : (panel.style.display === 'none' || !panel.style.display);
  panel.style.display = open ? 'block' : 'none';
  if (btn) btn.classList.toggle('active', open);
}

function openQuranStudio() {
  const sheet = document.getElementById('quranStudioSheet');
  if (!sheet) return;
  sheet.classList.add('open');
  updatePlayerHeader();
  updatePlayButtonUI();
  updateQuranMiniBar();
}

function closeQuranStudio() {
  const sheet = document.getElementById('quranStudioSheet');
  if (sheet) sheet.classList.remove('open');
  updateQuranMiniBar();
}

function toggleQuranZen(force) {
  const next = (typeof force === 'boolean') ? force : !document.body.classList.contains('quran-zen');
  document.body.classList.toggle('quran-zen', next);
  const btn = document.getElementById('btnQuranZen');
  if (btn) btn.classList.toggle('active', next);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const sheet = document.getElementById('quranStudioSheet');
    if (sheet && sheet.classList.contains('open')) closeQuranStudio();
    if (document.body.classList.contains('quran-zen')) toggleQuranZen(false);
  }
});

function updatePlayerHeader() {
  const rec = getActiveReciter();
  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === currentQuranSurah) || QURAN_SURAHS_INDEX[0];
  const sName = (currentLang === 'en') ? surah[2] : surah[1];
  const recEl = document.getElementById('quranPlayerReciterName');
  const trEl = document.getElementById('quranPlayerTrackTitle');
  const chipEl = document.getElementById('quranQuickReciterChip');
  if (recEl) recEl.textContent = getReciterDisplayName(rec) + (rec.style ? ' • ' + rec.style : '');
  if (chipEl) chipEl.textContent = '🎙️ ' + getReciterDisplayName(rec);
  if (trEl) {
    const suffix = activeQuranAyah ? (' • Аят ' + activeQuranAyah + '/' + surah[4]) : (' • ' + surah[4] + ' аятов');
    const plText = activePlaylist ? ' [Плейлист]' : '';
    trEl.textContent = surah[0] + '. ' + sName + suffix + plText;
  }
  updateQuranMiniBar();
}

function updateQuranMiniBar() {
  const bar = document.getElementById('quranMiniBar');
  if (!bar) return;
  const sheet = document.getElementById('quranStudioSheet');
  const sheetOpen = sheet && sheet.classList.contains('open');
  const shouldShow = (isSurahPlaying || isAudioPaused) && !sheetOpen;
  bar.style.display = shouldShow ? 'flex' : 'none';
  if (!shouldShow) return;
  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === currentQuranSurah) || QURAN_SURAHS_INDEX[0];
  const sName = (currentLang === 'en') ? surah[2] : surah[1];
  const rec = getActiveReciter();
  const titleEl = document.getElementById('quranMiniTitle');
  const subEl = document.getElementById('quranMiniSub');
  const btnEl = document.getElementById('quranMiniPlayBtn');
  if (titleEl) titleEl.textContent = '📖 ' + surah[0] + '. ' + sName + (activeQuranAyah ? (' (' + activeQuranAyah + ')') : '');
  if (subEl) subEl.textContent = getReciterDisplayName(rec);
  if (btnEl) btnEl.textContent = isSurahPlaying ? '⏸' : '▶';
}

function updateMediaSession(surah, rec, ayahNum) {
  if (!('mediaSession' in navigator)) return;
  try {
    const sName = (currentLang === 'en') ? surah[2] : surah[1];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: surah[0] + '. ' + sName + (ayahNum ? (' • Аят ' + ayahNum) : ''),
      artist: getReciterDisplayName(rec),
      album: 'Священный Коран • Намаз'
    });
    navigator.mediaSession.setActionHandler('play', () => { if (isAudioPaused) toggleSurahPlayback(); });
    navigator.mediaSession.setActionHandler('pause', () => { if (isSurahPlaying) toggleSurahPlayback(); });
    navigator.mediaSession.setActionHandler('previoustrack', () => prevQuranTrack());
    navigator.mediaSession.setActionHandler('nexttrack', () => nextQuranTrack());
  } catch (e) {}
}

function highlightActiveAyah(ayahNum) {
  document.querySelectorAll('.quran-ayah-item').forEach(el => el.classList.remove('active-ayah'));
  if (ayahNum) {
    const el = document.getElementById('ayah-' + ayahNum);
    if (el) {
      el.classList.add('active-ayah');
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
}

function stopQuranAudio() {
  clearQuranAudioWatchdog();
  if (quranAudio) {
    try { quranAudio.pause(); } catch (e) {}
    quranAudio.onended = null;
    quranAudio.onerror = null;
    quranAudio.ontimeupdate = null;
    quranAudio.oncanplay = null;
    quranAudio = null;
  }
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
  isSurahPlaying = false;
  isAudioPaused = false;
  activeQuranAyah = null;
  ayahRepeatCounter = 0;
  highlightActiveAyah(null);
  const seek = document.getElementById('quranSeekBar');
  if (seek) seek.value = 0;
  const curEl = document.getElementById('quranTimeCur');
  const durEl = document.getElementById('quranTimeDur');
  const miniProg = document.getElementById('quranMiniProg');
  if (curEl) curEl.textContent = '00:00';
  if (durEl) durEl.textContent = '00:00';
  if (miniProg) miniProg.style.width = '0%';
  updatePlayButtonUI();
  updatePlayerHeader();
}

function updatePlayButtonUI() {
  const dict = I18N[currentLang] || I18N.ru;
  const label = isSurahPlaying
    ? (dict.quranPause || 'Пауза')
    : (isAudioPaused ? (dict.quranResumePlay || 'Продолжить') : (dict.quranPlayAll || 'Слушать'));
  const icon = isSurahPlaying ? '⏸ ' : '▶ ';
  const playBtn = document.getElementById('btnQuranPlayAll');
  if (playBtn) playBtn.innerHTML = icon + '<span>' + label + '</span>';
  const studioBtn = document.getElementById('btnQuranPlayStudio');
  if (studioBtn) studioBtn.innerHTML = icon + '<span id="lblQuranPlayStudio">' + label + '</span>';
}

function seekQuranAudio(pctVal) {
  if (!quranAudio) return;
  const pct = Math.max(0, Math.min(100, parseFloat(pctVal) || 0));
  if (quranAudioMode === 'surah' && isFinite(quranAudio.duration) && quranAudio.duration > 0) {
    quranAudio.currentTime = (pct / 100) * quranAudio.duration;
  }
}

let quranAudioWatchdog = null;
function clearQuranAudioWatchdog() {
  if (quranAudioWatchdog) { clearTimeout(quranAudioWatchdog); quranAudioWatchdog = null; }
}

async function playFullSurahStream(surahNum, mirrorIdx = 0) {
  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === surahNum);
  if (!surah) return;
  const rec = getActiveReciter();
  clearQuranAudioWatchdog();
  if (quranAudio) {
    try { quranAudio.pause(); } catch (e) {}
    quranAudio.onended = null; quranAudio.onerror = null; quranAudio.ontimeupdate = null; quranAudio.oncanplay = null;
    quranAudio = null;
  }

  activeQuranAyah = null;
  highlightActiveAyah(null);
  isSurahPlaying = true;
  isAudioPaused = false;
  updatePlayButtonUI();
  updatePlayerHeader();
  updateMediaSession(surah, rec, null);

  const key = getSurahAudioKey(rec.id, surahNum);
  const offlineUrl = await QuranOffline.getAudioPlayUrl(key);
  const mirrors = offlineUrl ? [offlineUrl] : getSurahRemoteAudioUrls(rec, surahNum, false);
  const audioUrl = mirrors[mirrorIdx];
  if (!audioUrl) {
    showToast('⚠️ Не удалось загрузить аудио суры. Попробуйте режим «По аятам» или скачайте офлайн.', 'error');
    stopQuranAudio();
    return;
  }

  let audioLoaded = false;
  let movedNext = false;
  const tryNextMirror = () => {
    if (movedNext || !isSurahPlaying) return;
    movedNext = true;
    clearQuranAudioWatchdog();
    if (mirrorIdx + 1 < mirrors.length) {
      playFullSurahStream(surahNum, mirrorIdx + 1);
    } else {
      showToast('⚠️ Серверы аудио не отвечают. Попробуйте сменить чтеца или режим «По аятам».', 'error');
      stopQuranAudio();
    }
  };

  quranAudio = new Audio(audioUrl);
  quranAudio.playbackRate = quranPlaybackRate;
  quranAudio.oncanplay = () => {
    audioLoaded = true;
    clearQuranAudioWatchdog();
  };
  quranAudioWatchdog = setTimeout(() => {
    if (!audioLoaded && isSurahPlaying) tryNextMirror();
  }, 11000);

  quranAudio.ontimeupdate = () => {
    if (!quranAudio) return;
    const cur = quranAudio.currentTime || 0;
    const dur = quranAudio.duration || 0;
    if (cur > 0.2) { audioLoaded = true; clearQuranAudioWatchdog(); }
    const curEl = document.getElementById('quranTimeCur');
    const durEl = document.getElementById('quranTimeDur');
    const seek = document.getElementById('quranSeekBar');
    const miniProg = document.getElementById('quranMiniProg');
    if (curEl) curEl.textContent = formatSec(cur);
    if (durEl) durEl.textContent = formatSec(dur);
    if (dur > 0) {
      const pct = Math.round((cur / dur) * 100);
      if (seek) seek.value = pct;
      if (miniProg) miniProg.style.width = pct + '%';
    }
  };
  quranAudio.onended = () => {
    clearQuranAudioWatchdog();
    if (quranSleepMinutes === -1) {
      quranSleepMinutes = 0;
      const sb = document.getElementById('btnQuranSleep');
      const bd = document.getElementById('quranSleepBadge');
      if (sb) { sb.textContent = '🌙 Сон'; sb.classList.remove('active'); }
      if (bd) bd.style.display = 'none';
      stopQuranAudio();
      setAmbientSound('off');
      showToast('🌙 Чтение завершено по таймеру');
      return;
    }
    if (quranRepeatMode === 'surah') {
      playFullSurahStream(surahNum, 0);
      return;
    }
    if (activePlaylist && activePlaylist.surahs.length) {
      activePlaylist.index++;
      if (activePlaylist.index >= activePlaylist.surahs.length) activePlaylist.index = 0;
      const nextS = activePlaylist.surahs[activePlaylist.index];
      openQuranSurah(nextS, 1, true).then(() => playFullSurahStream(nextS, 0));
      return;
    }
    if (surahNum < 114) {
      const nextS = surahNum + 1;
      openQuranSurah(nextS, 1, true).then(() => playFullSurahStream(nextS, 0));
    } else {
      stopQuranAudio();
    }
  };
  quranAudio.onerror = () => tryNextMirror();
  quranAudio.play().catch((err) => {
    if (err && err.name === 'NotAllowedError') {
      showToast('▶ Нажмите «Слушать суру» ещё раз для старта звука');
      stopQuranAudio();
    } else {
      tryNextMirror();
    }
  });
}

async function playAyahAudio(surahNum, ayahNum, gNum, mirrorIdx = 0) {
  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === surahNum);
  if (!surah) return;
  if (!gNum) gNum = surah[5] + ayahNum;

  const rec = getActiveReciter();
  activeQuranAyah = ayahNum;
  isSurahPlaying = true;
  isAudioPaused = false;
  highlightActiveAyah(ayahNum);
  updatePlayButtonUI();
  updatePlayerHeader();
  updateMediaSession(surah, rec, ayahNum);

  const curEl = document.getElementById('quranTimeCur');
  const durEl = document.getElementById('quranTimeDur');
  const seek = document.getElementById('quranSeekBar');
  const miniProg = document.getElementById('quranMiniProg');
  if (curEl) curEl.textContent = String(ayahNum);
  if (durEl) durEl.textContent = String(surah[4]);
  const pct = Math.round((ayahNum / surah[4]) * 100);
  if (seek) seek.value = pct;
  if (miniProg) miniProg.style.width = pct + '%';

  clearQuranAudioWatchdog();
  if (quranAudio) {
    try { quranAudio.pause(); } catch (e) {}
    quranAudio.onended = null; quranAudio.onerror = null; quranAudio.ontimeupdate = null; quranAudio.oncanplay = null;
    quranAudio = null;
  }

  const ayahKey = getAyahAudioKey(rec.id, surahNum, ayahNum);
  const offlineUrl = await QuranOffline.getAudioPlayUrl(ayahKey);
  const mirrors = offlineUrl ? [offlineUrl] : getAyahRemoteAudioUrls(rec, surahNum, ayahNum, gNum, false);
  const audioUrl = mirrors[mirrorIdx];

  let hasEnded = false;
  let fallbackUsed = false;
  const onAyahEnd = () => {
    if (hasEnded) return;
    hasEnded = true;
    clearQuranAudioWatchdog();
    const maxRep = quranRepeatMode === 'ayah3' ? 3 : (quranRepeatMode === 'ayah5' ? 5 : (quranRepeatMode === 'ayahInf' ? 9999 : 1));
    if (isSurahPlaying && ayahRepeatCounter + 1 < maxRep) {
      ayahRepeatCounter++;
      playAyahAudio(surahNum, ayahNum, gNum, 0);
      return;
    }
    ayahRepeatCounter = 0;
    if (isSurahPlaying && ayahNum < surah[4]) {
      playAyahAudio(surahNum, ayahNum + 1);
    } else if (isSurahPlaying && quranSleepMinutes === -1) {
      quranSleepMinutes = 0;
      stopQuranAudio();
      setAmbientSound('off');
    } else if (isSurahPlaying && quranRepeatMode === 'surah') {
      playAyahAudio(surahNum, 1);
    } else if (isSurahPlaying && activePlaylist && activePlaylist.surahs.length) {
      activePlaylist.index = (activePlaylist.index + 1) % activePlaylist.surahs.length;
      const nextS = activePlaylist.surahs[activePlaylist.index];
      openQuranSurah(nextS, 1, true).then(() => playAyahAudio(nextS, 1));
    } else {
      stopQuranAudio();
    }
  };

  const speakFallback = () => {
    if (hasEnded || fallbackUsed) return;
    clearQuranAudioWatchdog();
    if (mirrorIdx + 1 < mirrors.length) {
      playAyahAudio(surahNum, ayahNum, gNum, mirrorIdx + 1);
      return;
    }
    fallbackUsed = true;
    const curAyah = currentQuranAyahs.find(a => a.n === ayahNum);
    if (curAyah && curAyah.ar && typeof speakArabic === 'function') {
      speakArabic(curAyah.ar);
      setTimeout(onAyahEnd, 4000);
    } else {
      onAyahEnd();
    }
  };

  if (!audioUrl) { speakFallback(); return; }
  quranAudio = new Audio(audioUrl);
  quranAudio.playbackRate = quranPlaybackRate;
  let loaded = false;
  quranAudio.oncanplay = () => { loaded = true; clearQuranAudioWatchdog(); };
  quranAudioWatchdog = setTimeout(() => { if (!loaded && isSurahPlaying) speakFallback(); }, 10000);
  quranAudio.onended = onAyahEnd;
  quranAudio.onerror = () => speakFallback();
  quranAudio.play().catch(() => speakFallback());
}

function toggleSurahPlayback() {
  if (isSurahPlaying && quranAudio) {
    try { quranAudio.pause(); } catch (e) {}
    isSurahPlaying = false;
    isAudioPaused = true;
    updatePlayButtonUI();
    updateQuranMiniBar();
    return;
  }
  if (isAudioPaused && quranAudio) {
    quranAudio.play().then(() => {
      isSurahPlaying = true;
      isAudioPaused = false;
      updatePlayButtonUI();
      updateQuranMiniBar();
    }).catch(() => stopQuranAudio());
    return;
  }
  if (quranAudioMode === 'surah') {
    playFullSurahStream(currentQuranSurah);
  } else {
    isSurahPlaying = true;
    playAyahAudio(currentQuranSurah, activeQuranAyah || 1);
  }
}

function prevQuranTrack() {
  if (quranAudioMode === 'ayah' && activeQuranAyah && activeQuranAyah > 1) {
    playAyahAudio(currentQuranSurah, activeQuranAyah - 1);
    return;
  }
  const target = currentQuranSurah > 1 ? currentQuranSurah - 1 : 114;
  const keepPlaying = isSurahPlaying;
  openQuranSurah(target, 1, keepPlaying).then(() => {
    if (keepPlaying) toggleSurahPlayback();
  });
}

function nextQuranTrack() {
  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === currentQuranSurah);
  if (quranAudioMode === 'ayah' && surah && activeQuranAyah && activeQuranAyah < surah[4]) {
    playAyahAudio(currentQuranSurah, activeQuranAyah + 1);
    return;
  }
  const target = currentQuranSurah < 114 ? currentQuranSurah + 1 : 1;
  const keepPlaying = isSurahPlaying;
  openQuranSurah(target, 1, keepPlaying).then(() => {
    if (keepPlaying) toggleSurahPlayback();
  });
}

// ==========================================
// РЕНДЕР АЯТОВ, ХИФЗ, ЗАКЛАДКИ, ПЛЕЙЛИСТЫ, ЧТЕЦЫ
// ==========================================
function toggleQuranHifz(on) {
  quranHifzMode = !!on;
  store.set('quran_hifz_mode', String(quranHifzMode));
  renderQuranAyahs();
}

function copyQuranAyah(ayahNum) {
  const a = currentQuranAyahs.find(x => x.n === ayahNum);
  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === currentQuranSurah);
  if (!a || !surah) return;
  const sName = currentLang === 'en' ? surah[2] : surah[1];
  const tr = currentLang === 'en' ? (a.en || a.ru) : (currentLang === 'tt' ? (a.tt || a.ru) : (a.ru || a.en));
  const text = `${a.ar}\n\n${tr || ''}\n(Сура ${surah[0]} «${sName}», аят ${a.n})`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast('📋 Аят скопирован'));
  } else {
    showToast('📋 ' + text.slice(0, 60) + '…');
  }
}

function renderQuranAyahs() {
  const container = document.getElementById('quranAyahsList');
  if (!container) return;

  const dict = I18N[currentLang] || I18N.ru;
  const numPattern = dict.quranAyahNumLabel || 'Аят {n}';
  const listenLabel = dict.quranAyahListen || 'Слушать';
  const blurCls = quranHifzMode ? ' quran-hifz-blur' : '';

  container.innerHTML = currentQuranAyahs.map(a => {
    const numLabel = numPattern.replace('{n}', a.n);
    const transText = (currentLang === 'en')
      ? (a.en || a.ru || '')
      : ((currentLang === 'tt') ? (a.tt || a.ru || '') : (a.ru || a.en || ''));
    const trText = a.tr || '';

    return '<div class="quran-ayah-item' + (activeQuranAyah === a.n ? ' active-ayah' : '') + '" id="ayah-' + a.n + '">' +
      '<div class="quran-ayah-header">' +
        '<span class="quran-ayah-num">' + numLabel + '</span>' +
        '<div class="quran-ayah-actions">' +
          '<button type="button" class="quran-act-ico" onclick="playAyahAudio(' + currentQuranSurah + ', ' + a.n + ', ' + a.g + ')" title="' + listenLabel + '" aria-label="' + listenLabel + '">▶</button>' +
          '<button type="button" class="quran-act-ico" onclick="saveQuranBookmark(' + currentQuranSurah + ', ' + a.n + ')" title="Закладка" aria-label="Закладка">🔖</button>' +
          '<button type="button" class="quran-act-ico" onclick="copyQuranAyah(' + a.n + ')" title="Копировать" aria-label="Копировать">📋</button>' +
        '</div>' +
      '</div>' +
      '<div class="quran-ayah-ar' + blurCls + '" style="font-size:' + quranFontSize + 'px;" onclick="if(quranHifzMode)this.classList.toggle(\'revealed\')">' + a.ar + '</div>' +
      ((quranShowTranslit && trText) ? '<div class="quran-ayah-tr' + blurCls + '" onclick="if(quranHifzMode)this.classList.toggle(\'revealed\')">' + trText + '</div>' : '') +
      (quranShowTrans ? '<div class="quran-ayah-trans">' + transText + '</div>' : '') +
    '</div>';
  }).join('');
}

function updateQuranSurahActionButtons() {
  const favBtn = document.getElementById('btnQuranFavSurah');
  if (favBtn) {
    const isFav = isFavoriteSurah(currentQuranSurah);
    favBtn.textContent = isFav ? '★' : '☆';
    favBtn.classList.toggle('active', isFav);
  }
  const dlBtn = document.getElementById('btnDownloadCurrentSurah');
  if (dlBtn) {
    const rec = getActiveReciter();
    const hasAud = QuranOffline.hasAudio(getSurahAudioKey(rec.id, currentQuranSurah));
    const dict = I18N[currentLang] || I18N.ru;
    dlBtn.textContent = hasAud ? '✅' : '📥';
    dlBtn.title = hasAud ? (dict.quranBtnSavedOff || '✅ Офлайн') : (dict.quranBtnSaveOff || '📥 Офлайн');
    dlBtn.classList.toggle('active', hasAud);
  }
}

async function openQuranSurah(surahNum, targetAyah = 1, keepAudio = false) {
  if (surahNum < 1 || surahNum > 114) surahNum = 1;
  currentQuranSurah = surahNum;
  store.set('quran_last_surah', String(surahNum));

  const surahInfo = QURAN_SURAHS_INDEX.find(s => s[0] === surahNum) || QURAN_SURAHS_INDEX[0];
  const dict = I18N[currentLang] || I18N.ru;

  const select = document.getElementById('quranSurahSelect');
  if (select && select.value !== String(surahNum)) select.value = String(surahNum);

  const sName = (currentLang === 'en') ? surahInfo[2] : surahInfo[1];
  const totalLabel = (dict.quranTotalAyahs || '{n} аятов').replace('{n}', surahInfo[4]);
  const typeLabel = surahInfo[6] ? (currentLang === 'en' ? 'Meccan' : (currentLang === 'tt' ? 'Мәккә' : 'Мекканская')) : (currentLang === 'en' ? 'Medinan' : (currentLang === 'tt' ? 'Мәдинә' : 'Мединская'));

  const arEl = document.getElementById('quranSurahAr');
  const titleEl = document.getElementById('quranSurahTitle');
  const barTitleEl = document.getElementById('quranBarTitle');
  const metaEl = document.getElementById('quranSurahMeta');
  const badgeEl = document.getElementById('quranModeBadge');
  const bismillahEl = document.getElementById('quranBismillah');

  if (arEl) arEl.textContent = surahInfo[3];
  if (titleEl) titleEl.textContent = surahNum + '. ' + sName + ' (' + surahInfo[2] + ')';
  if (barTitleEl) barTitleEl.textContent = surahNum + '. ' + sName + ' ▾';
  if (metaEl) metaEl.textContent = totalLabel + ' • ' + typeLabel;
  if (bismillahEl) bismillahEl.style.display = (surahNum === 9 || surahNum === 1) ? 'none' : 'block';

  if (!keepAudio) stopQuranAudio();
  updatePlayerHeader();
  updateQuranSurahActionButtons();

  const container = document.getElementById('quranAyahsList');
  const embedded = OFFLINE_QURAN_DATA[String(surahNum)];
  if (embedded && !quranCache[surahNum] && !QuranOffline.offlineTexts.has(surahNum)) {
    currentQuranAyahs = embedded;
    renderQuranAyahs();
    if (targetAyah > 1) setTimeout(() => highlightActiveAyah(targetAyah), 150);
    if (badgeEl) {
      badgeEl.textContent = 'Офлайн (встроено)';
      badgeEl.style.color = '#4ade80';
      badgeEl.style.borderColor = '#22c55e';
    }
    if (navigator.onLine === false) return;
  } else {
    if (badgeEl) {
      badgeEl.textContent = 'Загрузка…';
      badgeEl.style.color = 'var(--gold)';
      badgeEl.style.borderColor = 'var(--gold)';
    }
    if (container && !quranCache[surahNum]) {
      container.innerHTML = '<div style="text-align:center; padding:30px; color:var(--muted);"><span class="badge" style="background:rgba(212,175,55,0.15); color:var(--gold);">Загрузка аятов… ⏳</span></div>';
    }
  }

  try {
    currentQuranAyahs = await fetchOnlineSurah(surahNum);
    if (currentQuranSurah !== surahNum) return;
    const rec = getActiveReciter();
    const isAudOff = QuranOffline.hasAudio(getSurahAudioKey(rec.id, surahNum));
    if (badgeEl) {
      badgeEl.textContent = isAudOff ? '✅ Офлайн (текст + аудио)' : (QuranOffline.offlineTexts.has(surahNum) ? '📄 Текст офлайн' : '🌐 Онлайн');
      badgeEl.style.color = '#4ade80';
      badgeEl.style.borderColor = '#22c55e';
    }
    renderQuranAyahs();
    if (targetAyah > 1) setTimeout(() => highlightActiveAyah(targetAyah), 150);
  } catch (err) {
    if (OFFLINE_QURAN_DATA[String(surahNum)]) {
      currentQuranAyahs = OFFLINE_QURAN_DATA[String(surahNum)];
      if (badgeEl) {
        badgeEl.textContent = 'Офлайн (встроено)';
        badgeEl.style.color = '#4ade80';
        badgeEl.style.borderColor = '#22c55e';
      }
      renderQuranAyahs();
      if (targetAyah > 1) setTimeout(() => highlightActiveAyah(targetAyah), 150);
      return;
    }
    showToast(dict.quranOfflineNotice || '⚠️ Нет подключения к интернету. Показана доступная офлайн-сура.', 'error');
    if (badgeEl) {
      badgeEl.textContent = 'Офлайн';
      badgeEl.style.color = '#f87171';
      badgeEl.style.borderColor = '#ef4444';
    }
    openQuranSurah(1);
  }
}

function renderQuranReader() {
  const dict = I18N[currentLang] || I18N.ru;
  renderJuzSelect();
  renderQuranSurahOptions();
  const surahInfo = QURAN_SURAHS_INDEX.find(s => s[0] === currentQuranSurah) || QURAN_SURAHS_INDEX[0];
  const sName = (currentLang === 'en') ? surahInfo[2] : surahInfo[1];
  const totalLabel = (dict.quranTotalAyahs || '{n} аятов').replace('{n}', surahInfo[4]);
  const typeLabel = surahInfo[6] ? (currentLang === 'en' ? 'Meccan' : (currentLang === 'tt' ? 'Мәккә' : 'Мекканская')) : (currentLang === 'en' ? 'Medinan' : (currentLang === 'tt' ? 'Мәдинә' : 'Мединская'));

  const arEl = document.getElementById('quranSurahAr');
  const titleEl = document.getElementById('quranSurahTitle');
  const barTitleEl = document.getElementById('quranBarTitle');
  const metaEl = document.getElementById('quranSurahMeta');
  if (arEl) arEl.textContent = surahInfo[3];
  if (titleEl) titleEl.textContent = currentQuranSurah + '. ' + sName + ' (' + surahInfo[2] + ')';
  if (barTitleEl) barTitleEl.textContent = currentQuranSurah + '. ' + sName + ' ▾';
  if (metaEl) metaEl.textContent = totalLabel + ' • ' + typeLabel;

  renderQuranAyahs();
  checkQuranResume();
  updatePlayerHeader();
  updateQuranSurahActionButtons();
}

function getBookmarksList() {
  try { return JSON.parse(store.get('quran_bookmarks_list') || '[]'); } catch (e) { return []; }
}

function saveQuranBookmark(surahNum, ayahNum) {
  const data = { surah: surahNum, ayah: ayahNum, timestamp: Date.now() };
  store.set('quran_bookmark', JSON.stringify(data));
  const list = getBookmarksList().filter(b => !(b.surah === surahNum && b.ayah === ayahNum));
  list.unshift(data);
  store.set('quran_bookmarks_list', JSON.stringify(list.slice(0, 30)));
  const dict = I18N[currentLang] || I18N.ru;
  showToast(dict.quranBookmarkSaved || 'Аят сохранён в закладках');
  checkQuranResume();
}

function removeBookmarkItem(surahNum, ayahNum) {
  const list = getBookmarksList().filter(b => !(b.surah === surahNum && b.ayah === ayahNum));
  store.set('quran_bookmarks_list', JSON.stringify(list));
  checkQuranResume();
}

function toggleBookmarksDrawer() {
  const el = document.getElementById('quranBookmarksList');
  if (!el) return;
  el.style.display = (el.style.display === 'none' || !el.style.display) ? 'block' : 'none';
}

function checkQuranResume() {
  const card = document.getElementById('quranResumeCard');
  const txt = document.getElementById('quranResumeText');
  const listEl = document.getElementById('quranBookmarksList');
  const cntEl = document.getElementById('quranBmCount');
  if (!card) return;

  const list = getBookmarksList();
  let last = null;
  try { last = JSON.parse(store.get('quran_bookmark') || 'null'); } catch (e) {}
  if (!last && list.length) last = list[0];
  if (!last) { card.style.display = 'none'; return; }

  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === last.surah);
  if (!surah) { card.style.display = 'none'; return; }

  const dict = I18N[currentLang] || I18N.ru;
  const sTitle = (currentLang === 'en') ? surah[2] : surah[1];
  const ayahLabel = (dict.quranAyahNumLabel || 'Аят {n}').replace('{n}', last.ayah);
  if (txt) txt.textContent = 'Сура ' + last.surah + ' (' + sTitle + '), ' + ayahLabel;
  if (cntEl) cntEl.textContent = String(list.length || 1);
  if (listEl) {
    listEl.innerHTML = list.map(bm => {
      const s = QURAN_SURAHS_INDEX.find(x => x[0] === bm.surah);
      const t = s ? ((currentLang === 'en') ? s[2] : s[1]) : ('Сура ' + bm.surah);
      return '<div style="display:flex; justify-content:space-between; align-items:center; padding:5px 0; border-bottom:1px solid rgba(255,255,255,0.06);">' +
        '<span style="font-size:12.5px; cursor:pointer;" onclick="openQuranSurah(' + bm.surah + ',' + bm.ayah + ')">🔖 ' + bm.surah + '. ' + t + ' • Аят ' + bm.ayah + '</span>' +
        '<button type="button" class="quran-pill" style="padding:2px 6px; font-size:10px;" onclick="removeBookmarkItem(' + bm.surah + ',' + bm.ayah + ')">✕</button>' +
      '</div>';
    }).join('');
  }
  card.style.display = 'block';
}

function resumeQuranBookmark() {
  try {
    const bm = JSON.parse(store.get('quran_bookmark') || 'null');
    if (bm) openQuranSurah(bm.surah, bm.ayah);
  } catch (e) {}
}

function changeQuranFontSize(delta) {
  quranFontSize = Math.max(18, Math.min(38, quranFontSize + delta));
  store.set('quran_font_size', String(quranFontSize));
  document.querySelectorAll('.quran-ayah-ar').forEach(el => { el.style.fontSize = quranFontSize + 'px'; });
}
function toggleQuranTranslit(show) {
  quranShowTranslit = !!show;
  store.set('quran_show_translit', String(quranShowTranslit));
  renderQuranAyahs();
}
function toggleQuranTranslation(show) {
  quranShowTrans = !!show;
  store.set('quran_show_trans', String(quranShowTrans));
  renderQuranAyahs();
}

// --- Плейлисты Quranify ---
function renderQuranPlaylists() {
  const grid = document.getElementById('quranPlaylistsGrid');
  if (grid) {
    grid.innerHTML = QURAN_PLAYLISTS.map(pl => {
      const loc = pl[currentLang] || pl.ru;
      const isAct = activePlaylist && activePlaylist.id === pl.id;
      const surahNames = pl.surahs.map(n => {
        const s = QURAN_SURAHS_INDEX.find(x => x[0] === n);
        return s ? (s[0] + '. ' + ((currentLang === 'en') ? s[2] : s[1])) : n;
      }).join(' • ');
      return '<div class="quran-playlist-card' + (isAct ? ' active' : '') + '" onclick="startQuranPlaylist(\'' + pl.id + '\')">' +
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
          '<b style="font-size:14.5px;">' + pl.icon + ' ' + loc.title + '</b>' +
          '<span class="badge" style="background:rgba(212,175,55,0.16); color:var(--gold);">▶ ' + pl.surahs.length + ' сур</span>' +
        '</div>' +
        '<div class="sub" style="font-size:12.5px; margin:4px 0 6px;">' + loc.desc + '</div>' +
        '<div style="font-size:11px; color:var(--gold-light); opacity:0.85;">' + surahNames + '</div>' +
      '</div>';
    }).join('');
  }

  const favBox = document.getElementById('quranFavSurahsList');
  if (favBox) {
    const favs = getFavoriteSurahs();
    if (!favs.length) {
      favBox.innerHTML = '<div class="sub" style="font-size:12.5px;">Нажмите ☆ в ридере суры, чтобы добавить в избранное.</div>';
    } else {
      favBox.innerHTML = '<div style="display:flex; flex-wrap:wrap; gap:6px;">' + favs.map(n => {
        const s = QURAN_SURAHS_INDEX.find(x => x[0] === n);
        const name = s ? (s[0] + '. ' + ((currentLang === 'en') ? s[2] : s[1])) : ('Сура ' + n);
        return '<button type="button" class="city-chip" onclick="switchQuranTab(\'read\');openQuranSurah(' + n + ')">★ ' + name + '</button>';
      }).join('') + '</div>';
    }
  }
}

function startQuranPlaylist(plId) {
  const pl = QURAN_PLAYLISTS.find(p => p.id === plId);
  if (!pl) return;
  activePlaylist = { id: pl.id, surahs: [...pl.surahs], index: 0 };
  setQuranAudioMode('surah');
  renderQuranPlaylists();
  const firstS = pl.surahs[0];
  openQuranSurah(firstS, 1, true).then(() => playFullSurahStream(firstS));
}

// --- Библиотека чтецов ---
function renderRecitersList() {
  const box = document.getElementById('quranRecitersList');
  const badge = document.getElementById('recitersCountBadge');
  if (!box) return;
  const all = getAllReciters();
  const q = (document.getElementById('reciterSearchInput')?.value || '').trim().toLowerCase();
  const filtered = q ? all.filter(r => {
    return (r.ru || '').toLowerCase().includes(q) ||
      (r.en || '').toLowerCase().includes(q) ||
      (r.tt || '').toLowerCase().includes(q) ||
      (r.ar || '').includes(q);
  }) : all;
  if (badge) badge.textContent = String(filtered.length);

  box.innerHTML = filtered.slice(0, 120).map(r => {
    const isSel = r.id === selectedReciterId;
    const name = getReciterDisplayName(r);
    const ayahBadge = r.everyAyah ? ' • 🔤 По аятам' : '';
    return '<div class="quran-reciter-card' + (isSel ? ' active' : '') + '" onclick="selectQuranReciter(\'' + r.id + '\')">' +
      '<div style="min-width:0;">' +
        '<div style="font-size:14px; font-weight:700;">' + (isSel ? '✅ ' : '🎙️ ') + name + '</div>' +
        '<div class="sub" style="font-size:11.5px; margin-top:2px;">' + (r.style || 'Murattal') + ayahBadge + '</div>' +
      '</div>' +
      (r.ar ? '<div style="font-family:\'Amiri\',serif; font-size:16px; color:var(--gold); flex-shrink:0;">' + r.ar + '</div>' : '') +
    '</div>';
  }).join('') + (filtered.length > 120 ? '<div class="sub" style="text-align:center; padding:8px;">Показаны первые 120 чтецов — уточните поиск.</div>' : '');
}

function selectQuranReciter(recId) {
  selectedReciterId = recId;
  store.set('quran_reciter_id', recId);
  const rec = getActiveReciter();
  if (!rec.everyAyah && quranAudioMode === 'ayah') {
    setQuranAudioMode('surah');
  }
  renderRecitersList();
  renderQuranSurahOptions();
  updatePlayerHeader();
  updateQuranSurahActionButtons();
  showToast('🎙️ Выбран чтец: ' + getReciterDisplayName(rec));
  if (isSurahPlaying) {
    if (quranAudioMode === 'surah') playFullSurahStream(currentQuranSurah);
    else playAyahAudio(currentQuranSurah, activeQuranAyah || 1);
  }
}

async function loadMp3QuranCatalog() {
  const btn = document.getElementById('btnLoadAllReciters');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Загрузка доп. каталога…'; }
  const ctrl = new AbortController();
  const tm = setTimeout(() => ctrl.abort(), 9000);
  try {
    const apiLang = currentLang === 'en' ? 'eng' : 'ru';
    const res = await fetch('https://www.mp3quran.net/api/v3/reciters?language=' + apiLang, { signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = (data.reciters || []).map(r => {
      const m = (r.moshaf || []).find(x => x.surah_total === 114 && x.rewaya_id === 1) ||
                (r.moshaf || []).find(x => x.surah_total >= 50) || (r.moshaf || [])[0];
      if (!m || !m.server) return null;
      return {
        id: 'mp3q_' + r.id,
        ru: r.name,
        en: r.name,
        tt: r.name,
        style: m.name || 'MP3Quran',
        mp3Server: m.server
      };
    }).filter(Boolean);

    const existingServers = new Set(CURATED_RECITERS.map(c => c.mp3Server).filter(Boolean));
    dynamicReciters = list.filter(x => !existingServers.has(x.mp3Server));
    try { store.set('quran_dynamic_reciters', JSON.stringify(dynamicReciters)); } catch (e) {}
    renderRecitersList();
    showToast('✅ Загружено чтецов: ' + getAllReciters().length);
  } catch (e) {
    showToast('⚠️ Доп. каталог MP3Quran недоступен без VPN; все 15 основных чтецов работают напрямую!', 'error');
  } finally {
    clearTimeout(tm);
    if (btn) {
      btn.disabled = false;
      const dict = I18N[currentLang] || I18N.ru;
      btn.innerHTML = '🌐 <span>' + (dict.quranLoadAllReciters || 'Обновить каталог (240+)') + '</span>';
    }
  }
}

// ==========================================
// ОФЛАЙН-СКАЧИВАНИЕ СУР И АУДИО
// ==========================================
async function downloadCurrentSurahOffline() {
  const surah = QURAN_SURAHS_INDEX.find(s => s[0] === currentQuranSurah);
  if (!surah) return;
  const rec = getActiveReciter();
  const key = getSurahAudioKey(rec.id, surah[0]);

  const wrap = document.getElementById('quranSurahDlWrap');
  const lbl = document.getElementById('quranSurahDlLabel');
  const pctEl = document.getElementById('quranSurahDlPct');
  const bar = document.getElementById('quranSurahDlBar');
  if (wrap) wrap.style.display = 'block';
  if (lbl) lbl.textContent = '📥 Загрузка текста и аудио (' + getReciterDisplayName(rec) + ')…';
  if (pctEl) pctEl.textContent = '5%';
  if (bar) bar.style.width = '5%';

  try {
    await fetchOnlineSurah(surah[0]);
    const mirrorUrls = getSurahRemoteAudioUrls(rec, surah[0], !QuranOffline.isNative());
    await QuranOffline.downloadAudio(key, mirrorUrls, (pct) => {
      if (pctEl) pctEl.textContent = pct + '%';
      if (bar) bar.style.width = pct + '%';
    });
    showToast('✅ Сура ' + surah[0] + ' полностью сохранена офлайн!');
    await refreshQuranOfflineStats();
    renderQuranSurahOptions();
    updateQuranSurahActionButtons();
    const badgeEl = document.getElementById('quranModeBadge');
    if (badgeEl) { badgeEl.textContent = '✅ Офлайн (текст + аудио)'; badgeEl.style.color = '#4ade80'; }
  } catch (e) {
    showToast('⚠️ Ошибка скачивания: ' + (e.message || 'проверьте сеть'), 'error');
  } finally {
    setTimeout(() => { if (wrap) wrap.style.display = 'none'; }, 1000);
  }
}

function cancelBatchDownload() {
  batchCancelRequested = true;
}

async function runBatchDownload(surahsList, includeAudio) {
  if (isBatchDownloading) return;
  isBatchDownloading = true;
  batchCancelRequested = false;

  const wrap = document.getElementById('quranBatchDlWrap');
  const txt = document.getElementById('quranBatchDlText');
  const bar = document.getElementById('quranBatchDlBar');
  if (wrap) wrap.style.display = 'block';

  const rec = getActiveReciter();
  let done = 0;
  const total = surahsList.length;

  try {
    for (const sNum of surahsList) {
      if (batchCancelRequested) break;
      if (txt) txt.textContent = `⏳ Сура ${sNum} (${done + 1} / ${total})…`;
      if (bar) bar.style.width = Math.round((done / total) * 100) + '%';
      try {
        await fetchOnlineSurah(sNum);
        if (includeAudio) {
          const key = getSurahAudioKey(rec.id, sNum);
          if (!QuranOffline.hasAudio(key)) {
            await QuranOffline.downloadAudio(key, getSurahRemoteAudioUrls(rec, sNum, !QuranOffline.isNative()));
          }
        }
      } catch (e) {}
      done++;
    }
    if (bar) bar.style.width = Math.round((done / total) * 100) + '%';
    showToast(batchCancelRequested ? '⏹ Загрузка остановлена' : '✅ Пакетная загрузка завершена!');
  } finally {
    isBatchDownloading = false;
    await refreshQuranOfflineStats();
    renderQuranSurahOptions();
    updateQuranSurahActionButtons();
    setTimeout(() => { if (wrap) wrap.style.display = 'none'; }, 1200);
  }
}

function downloadAllQuranTexts() {
  const all = QURAN_SURAHS_INDEX.map(s => s[0]);
  runBatchDownload(all, false);
}
function downloadJuzAmmaPack() {
  const juz30 = [];
  for (let i = 78; i <= 114; i++) juz30.push(i);
  runBatchDownload(juz30, true);
}
function downloadPopularSurahsPack() {
  const favs = getFavoriteSurahs();
  const base = favs.length ? favs : [1, 18, 36, 55, 56, 67, 112, 113, 114];
  runBatchDownload(base, true);
}

async function deleteOfflineAudioEntry(key) {
  await QuranOffline.deleteAudio(key);
  await refreshQuranOfflineStats();
  updateQuranSurahActionButtons();
  renderQuranSurahOptions();
}

async function clearAllQuranOffline() {
  await QuranOffline.clearAll();
  await refreshQuranOfflineStats();
  updateQuranSurahActionButtons();
  renderQuranSurahOptions();
  showToast('🗑 Офлайн-кэш Корана очищен');
}

async function refreshQuranOfflineStats() {
  await QuranOffline.refreshStats();
  const sumEl = document.getElementById('quranOfflineSummary');
  const sizeBadge = document.getElementById('quranOfflineSizeBadge');
  const listEl = document.getElementById('quranOfflineItemsList');

  const textCount = QuranOffline.offlineTexts.size;
  const audioEntries = Object.entries(QuranOffline.offlineAudioMap);
  const mb = (QuranOffline.totalBytes / (1024 * 1024)).toFixed(1);

  if (sizeBadge) sizeBadge.textContent = mb + ' МБ';
  if (sumEl) {
    sumEl.textContent = `Скачано текстов сур: ${textCount} / 114 (+11 встроено) • Аудио-файлов: ${audioEntries.length}`;
  }
  if (listEl) {
    if (!audioEntries.length && !textCount) {
      listEl.innerHTML = '<div class="sub">Пока ничего не скачано. Скачайте суру кнопкой «📥 Офлайн» или выберите пакет выше.</div>';
      return;
    }
    const itemsHtml = audioEntries.map(([key, info]) => {
      const m = key.match(/^s_(.+)_(\d{3})$/);
      let label = key;
      if (m) {
        const sNum = parseInt(m[2], 10);
        const s = QURAN_SURAHS_INDEX.find(x => x[0] === sNum);
        const r = getAllReciters().find(x => x.id === m[1]);
        label = `🎧 ${sNum}. ${s ? s[1] : ''} (${r ? getReciterDisplayName(r) : m[1]})`;
      }
      const kb = info.bytes ? ((info.bytes / (1024 * 1024)).toFixed(2) + ' МБ') : '';
      return '<div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.06);">' +
        '<span style="font-size:12.5px;">' + label + ' <span class="sub">(' + kb + ')</span></span>' +
        '<button type="button" class="quran-pill" style="padding:2px 8px; font-size:11px;" onclick="deleteOfflineAudioEntry(\'' + key + '\')">🗑</button>' +
      '</div>';
    }).join('');
    listEl.innerHTML = itemsHtml || '<div class="sub">Тексты сур сохранены (' + textCount + ' шт.). Аудио можно скачать для любой суры.</div>';
  }
}

updateRepeatButton();
setQuranAudioMode(quranAudioMode);
const ambVolEl = document.getElementById('ambientVolSlider');
if (ambVolEl) ambVolEl.value = ambientVolume;
const spdBtn = document.getElementById('btnQuranSpeed');
if (spdBtn) spdBtn.textContent = quranPlaybackRate + '×';
const chkHifz = document.getElementById('chkQuranHifz');
if (chkHifz) chkHifz.checked = quranHifzMode;

// ==========================================
// 12. ИНТЕРАКТИВНЫЙ ТАСБИХ И ХИСН АЛЬ-МУСЛИМ
// ==========================================

var isTasbihReady = false;
var isDuaReady = false;

// --- ПРОЦЕДУРНЫЙ ЗВУК И ТАКТИЛЬНЫЙ ОТКЛИК (WEB AUDIO & HAPTICS) ---

function playTasbihClickSound() {
  if (store.get('tasbih_sound') === 'off') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Процедурный синтез деревянного щелчка бусины
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    const baseFreq = 760 + Math.random() * 80;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.035);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq, now);
    filter.Q.setValueAtTime(3.8, now);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.04);
  } catch (e) {}
}

function playTasbihChimeSound() {
  if (store.get('tasbih_sound') === 'off') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Мелодичный кристальный перезвон завершения этапа / круга (C5, G5, C6)
    const chord = [523.25, 783.99, 1046.50];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const peak = 0.16 / (idx + 1);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 1.3);
    });
  } catch (e) {}
}

function triggerTasbihVibration(isMilestone) {
  if (store.get('tasbih_vibrate') === 'off') return;
  if (!('vibrate' in navigator)) return;
  try {
    if (isMilestone) {
      navigator.vibrate([40, 60, 90]);
    } else {
      navigator.vibrate(20);
    }
  } catch (e) {}
}

// --- ПРЕСЕТЫ И СОСТОЯНИЕ ТАСБИХА ---

const TASBIH_PRESETS = {
  post_prayer: {
    id: 'post_prayer',
    multiStage: true,
    stages: [
      {
        target: 33,
        ar: 'سُبْحَانَ اللَّهِ',
        tr: 'Субханаллах',
        title: { ru: 'Субханаллах', tt: 'Сөбханаллаһ', en: 'SubhanAllah' },
        meaning: {
          ru: 'Пречист Аллах от всех недостатков',
          tt: 'Аллаһ һәр кимчелектән пакь',
          en: 'Glory be to Allah'
        }
      },
      {
        target: 33,
        ar: 'الْحَمْدُ لِلَّهِ',
        tr: 'Альхамдулиллях',
        title: { ru: 'Альхамдулиллях', tt: 'Әлхәмдүлилләһ', en: 'Alhamdulillah' },
        meaning: {
          ru: 'Вся хвала принадлежит Аллаху',
          tt: 'Барлык мактау Аллаһка',
          en: 'All praise is due to Allah'
        }
      },
      {
        target: 33,
        ar: 'اللَّهُ أَكْبَرُ',
        tr: 'Аллаху Акбар',
        title: { ru: 'Аллаху Акбар', tt: 'Аллаһу Әкбәр', en: 'Allahu Akbar' },
        meaning: {
          ru: 'Аллах — Превелик',
          tt: 'Аллаһ иң бөек',
          en: 'Allah is the Greatest'
        }
      },
      {
        target: 1,
        ar: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
        tr: 'Ля иляха илля-Ллаху вахдаху ля шарика лях, ляхуль-мульку ва ляхуль-хамду ва хува ‘аля кулли шей’ин кадир',
        title: { ru: 'Тахлиль (завершение)', tt: 'Тәһлил (тәмамлау)', en: 'Tahlil (Conclusion)' },
        meaning: {
          ru: 'Нет божества, кроме Единого Аллаха, у Которого нет сотоварища. Ему принадлежит власть и Ему хвала, и Он над всякой вещью властен!',
          tt: 'Бер Аллаһтан башка илаһ юк, Ул Үзе генә, Аның тиңдәше юк. Хакимият һәм мактау Аңа гына, һәм Ул һәрнәрсәгә кадир!',
          en: 'None has the right to be worshipped except Allah alone without partner. His is the dominion and His is the praise, and He has power over all things.'
        }
      }
    ]
  },
  tahlil: {
    id: 'tahlil',
    multiStage: false,
    target: 100,
    ar: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    tr: 'Ля иляха илля-Ллаху вахдаху ля шарика лях, ляхуль-мульку ва ляхуль-хамду ва хува ‘аля кулли шей’ин кадир',
    title: { ru: 'Тахлиль', tt: 'Тәһлил', en: 'Tahlil' },
    meaning: {
      ru: 'Нет божества, кроме Единого Аллаха, у Которого нет сотоварища. Ему принадлежит власть и хвала, и Он над всякой вещью властен.',
      tt: 'Бер Аллаһтан башка илаһ юк, Ул Үзе генә...',
      en: 'None has the right to be worshipped except Allah alone without partner. To Him belongs the kingdom and to Him is praise.'
    }
  },
  istighfar: {
    id: 'istighfar',
    multiStage: false,
    target: 100,
    ar: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    tr: 'Астагфиру-Ллаха ва атубу иляйх',
    title: { ru: 'Истигфар', tt: 'Истигъфар', en: 'Istighfar' },
    meaning: {
      ru: 'Прошу прощения у Аллаха и каюсь перед Ним',
      tt: 'Аллаһтан гафу итүне сорыйм һәм Аңа тәүбә итәм',
      en: 'I seek forgiveness from Allah and repent to Him'
    }
  },
  salawat: {
    id: 'salawat',
    multiStage: false,
    target: 100,
    ar: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ',
    tr: 'Аллахумма салли ‘аля Мухаммадин ва ‘аля али Мухаммад',
    title: { ru: 'Салават', tt: 'Салават', en: 'Salawat' },
    meaning: {
      ru: 'О Аллах, благослови Мухаммада и его семейство',
      tt: 'И Аллаһ, Мөхәммәдкә һәм аның гаиләсенә бәрәкәт бир',
      en: 'O Allah, bestow blessings upon Muhammad and his family'
    }
  },
  hawqala: {
    id: 'hawqala',
    multiStage: false,
    target: 100,
    ar: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ',
    tr: 'Ля хавля ва ля куввата илля билляхиль-‘Алиййиль-‘Азым',
    title: { ru: 'Хаукаля', tt: 'Хаукалә', en: 'Hawqala' },
    meaning: {
      ru: 'Нет силы и мощи ни у кого, кроме Аллаха, Высокого, Великого',
      tt: 'Бөек Аллаһтан башка һичбер көч һәм куәт юк',
      en: 'There is no might and no power except with Allah, the Most High, the Supreme'
    }
  },
  free: {
    id: 'free',
    multiStage: false,
    target: 0,
    ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
    tr: 'Субханаллахи ва бихамдихи, Субханаллахиль-‘Азым',
    title: { ru: 'Свободный счёт', tt: 'Ирекле санау', en: 'Free Counter' },
    meaning: {
      ru: 'Пречист Аллах и хвала Ему, Пречист Аллах Великий',
      tt: 'Аллаһ һәр кимчелектән пакь, барлык мактау Аңа, Бөек Аллаһ пакь',
      en: 'Glory be to Allah and His is the praise, Glory be to Allah the Supreme'
    }
  }
};

let tasbihCurrentPresetId = store.get('tasbih_preset') || 'post_prayer';
let tasbihCurrentStage = parseInt(store.get('tasbih_stage') || '0', 10);
let tasbihCurrentCount = parseInt(store.get('tasbih_count') || '0', 10);

function getTasbihDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getTasbihStats() {
  const dateKey = getTasbihDateKey();
  const savedDate = store.get('tasbih_today_date');
  if (savedDate !== dateKey) {
    store.set('tasbih_today_date', dateKey);
    store.set('tasbih_today_count', '0');
    store.set('tasbih_today_cycles', '0');
  }
  return {
    todayCount: parseInt(store.get('tasbih_today_count') || '0', 10),
    todayCycles: parseInt(store.get('tasbih_today_cycles') || '0', 10)
  };
}

function updateTasbihStats(addCount, addCycles) {
  const stats = getTasbihStats();
  if (addCount !== 0) {
    stats.todayCount = Math.max(0, stats.todayCount + addCount);
    store.set('tasbih_today_count', String(stats.todayCount));
    if (typeof dhikrKey === 'function') {
      const dk = dhikrKey();
      const existing = parseInt(store.get(dk) || '0', 10);
      store.set(dk, String(Math.max(0, existing + addCount)));
      if (typeof renderDhikr === 'function') renderDhikr();
    }
  }
  if (addCycles !== 0) {
    stats.todayCycles = Math.max(0, stats.todayCycles + addCycles);
    store.set('tasbih_today_cycles', String(stats.todayCycles));
  }
}

function selectTasbihPreset(presetId) {
  if (!TASBIH_PRESETS[presetId]) presetId = 'post_prayer';
  tasbihCurrentPresetId = presetId;
  tasbihCurrentStage = 0;
  tasbihCurrentCount = 0;
  store.set('tasbih_preset', presetId);
  store.set('tasbih_stage', '0');
  store.set('tasbih_count', '0');
  renderTasbih();
}

function handleTasbihTap(evt) {
  if (evt && evt.target && evt.target.closest('.tasbih-ctrl-btn')) return;

  const card = document.getElementById('tasbihTapCard');
  if (card) {
    card.classList.add('pulse');
    setTimeout(() => card.classList.remove('pulse'), 130);
  }

  const preset = TASBIH_PRESETS[tasbihCurrentPresetId] || TASBIH_PRESETS.post_prayer;
  const dict = I18N[currentLang] || I18N.ru;

  if (preset.multiStage) {
    const curStage = preset.stages[tasbihCurrentStage] || preset.stages[0];
    tasbihCurrentCount++;
    updateTasbihStats(1, 0);

    if (tasbihCurrentCount >= curStage.target) {
      playTasbihChimeSound();
      triggerTasbihVibration(true);

      if (tasbihCurrentStage < preset.stages.length - 1) {
        tasbihCurrentStage++;
        tasbihCurrentCount = 0;
        const nextStage = preset.stages[tasbihCurrentStage];
        const nextTitle = (nextStage.title && nextStage.title[currentLang]) || nextStage.tr;
        showToast(`✅ ${curStage.tr} завершено! Следующий: ${nextTitle}`, 'info');
      } else {
        updateTasbihStats(0, 1);
        tasbihCurrentStage = 0;
        tasbihCurrentCount = 0;
        showToast(dict.tasbihCycleComplete || '🎉 Круг вирда успешно завершён! Ма ша Аллах!', 'info');
      }
    } else {
      playTasbihClickSound();
      triggerTasbihVibration(false);
    }
  } else {
    tasbihCurrentCount++;
    updateTasbihStats(1, 0);

    if (preset.target > 0 && tasbihCurrentCount >= preset.target) {
      playTasbihChimeSound();
      triggerTasbihVibration(true);
      updateTasbihStats(0, 1);
      tasbihCurrentCount = 0;
      showToast(dict.tasbihCycleComplete || '🎉 Цикл зикра завершён!', 'info');
    } else {
      playTasbihClickSound();
      triggerTasbihVibration(false);
      if (preset.target === 0 && tasbihCurrentCount % 100 === 0) {
        playTasbihChimeSound();
        triggerTasbihVibration(true);
      }
    }
  }

  store.set('tasbih_stage', String(tasbihCurrentStage));
  store.set('tasbih_count', String(tasbihCurrentCount));
  renderTasbih();
}

function undoTasbihCount() {
  if (tasbihCurrentCount > 0) {
    tasbihCurrentCount--;
    updateTasbihStats(-1, 0);
    store.set('tasbih_count', String(tasbihCurrentCount));
    playTasbihClickSound();
    renderTasbih();
  } else if (tasbihCurrentStage > 0) {
    const preset = TASBIH_PRESETS[tasbihCurrentPresetId];
    if (preset && preset.multiStage) {
      tasbihCurrentStage--;
      const prevStage = preset.stages[tasbihCurrentStage];
      tasbihCurrentCount = prevStage.target > 0 ? prevStage.target - 1 : 0;
      updateTasbihStats(-1, 0);
      store.set('tasbih_stage', String(tasbihCurrentStage));
      store.set('tasbih_count', String(tasbihCurrentCount));
      playTasbihClickSound();
      renderTasbih();
    }
  }
}

function resetTasbihCount() {
  tasbihCurrentCount = 0;
  tasbihCurrentStage = 0;
  store.set('tasbih_count', '0');
  store.set('tasbih_stage', '0');
  renderTasbih();
  const dict = I18N[currentLang] || I18N.ru;
  showToast(dict.tasbihReset || 'Счётчик сброшен', 'info');
}

function toggleTasbihSound() {
  const isOff = store.get('tasbih_sound') === 'off';
  const nextVal = isOff ? 'on' : 'off';
  store.set('tasbih_sound', nextVal);
  updateTasbihControlIcons();
  const dict = I18N[currentLang] || I18N.ru;
  showToast(nextVal === 'on' ? (dict.tasbihSoundOn || 'Звук включён') : (dict.tasbihSoundOff || 'Звук выключен'));
}

function toggleTasbihVibrate() {
  const isOff = store.get('tasbih_vibrate') === 'off';
  const nextVal = isOff ? 'on' : 'off';
  store.set('tasbih_vibrate', nextVal);
  updateTasbihControlIcons();
  if (nextVal === 'on' && 'vibrate' in navigator) {
    navigator.vibrate(30);
  }
  const dict = I18N[currentLang] || I18N.ru;
  showToast(nextVal === 'on' ? (dict.tasbihVibrateOn || 'Вибрация включена') : (dict.tasbihVibrateOff || 'Вибрация выключена'));
}

function updateTasbihControlIcons() {
  const soundIcon = document.getElementById('tasbihSoundIcon');
  if (soundIcon) {
    const isOff = store.get('tasbih_sound') === 'off';
    soundIcon.textContent = isOff ? '🔇' : '🔊';
  }
  const vibIcon = document.getElementById('tasbihVibrateIcon');
  if (vibIcon) {
    const isOff = store.get('tasbih_vibrate') === 'off';
    vibIcon.textContent = isOff ? '📴' : '📳';
  }
}

function renderTasbih() {
  if (typeof TASBIH_PRESETS === 'undefined') return;
  const preset = TASBIH_PRESETS[tasbihCurrentPresetId] || TASBIH_PRESETS.post_prayer;
  const dict = I18N[currentLang] || I18N.ru;

  document.querySelectorAll('.tasbih-chip').forEach(btn => {
    btn.classList.toggle('active', btn.id === 'chipPreset_' + preset.id);
  });

  const badge = document.getElementById('tasbihActivePresetBadge');
  if (badge) {
    const titleObj = preset.title || (preset.stages && preset.stages[0].title);
    badge.textContent = (titleObj && titleObj[currentLang]) || preset.id;
  }

  const stagesBar = document.getElementById('tasbihStagesBar');
  if (stagesBar) {
    if (preset.multiStage) {
      stagesBar.style.display = 'flex';
      stagesBar.innerHTML = preset.stages.map((stg, idx) => {
        let cls = 'tasbih-stage-step';
        if (idx < tasbihCurrentStage) cls += ' done';
        else if (idx === tasbihCurrentStage) cls += ' active';
        const stgTitle = (stg.title && stg.title[currentLang]) || stg.tr;
        return `<div class="${cls}">${idx + 1}/${preset.stages.length} ${stgTitle}</div>`;
      }).join('');
    } else {
      stagesBar.style.display = 'none';
      stagesBar.innerHTML = '';
    }
  }

  let curAr = '', curTr = '', curMeaning = '', curTarget = 33, stageLabel = '';
  if (preset.multiStage) {
    const stg = preset.stages[tasbihCurrentStage] || preset.stages[0];
    curAr = stg.ar;
    curTr = stg.tr;
    curMeaning = (stg.meaning && stg.meaning[currentLang]) || stg.meaning.ru;
    curTarget = stg.target;
    stageLabel = `${tasbihCurrentStage + 1}/${preset.stages.length} ${(stg.title && stg.title[currentLang]) || stg.tr}`;
  } else {
    curAr = preset.ar;
    curTr = preset.tr;
    curMeaning = (preset.meaning && preset.meaning[currentLang]) || preset.meaning.ru;
    curTarget = preset.target;
    stageLabel = (preset.title && preset.title[currentLang]) || preset.id;
  }

  const arEl = document.getElementById('tasbihArabicText');
  if (arEl) arEl.textContent = curAr;
  const trEl = document.getElementById('tasbihTranslitText');
  if (trEl) trEl.textContent = curTr;
  const meanEl = document.getElementById('tasbihMeaningText');
  if (meanEl) meanEl.textContent = curMeaning;
  const stageEl = document.getElementById('tasbihStageText');
  if (stageEl) stageEl.textContent = stageLabel;

  const countDisplay = document.getElementById('tasbihCountDisplay');
  if (countDisplay) countDisplay.textContent = tasbihCurrentCount;
  const targetDisplay = document.getElementById('tasbihTargetDisplay');
  if (targetDisplay) targetDisplay.textContent = curTarget > 0 ? `/ ${curTarget}` : '∞';

  const circle = document.getElementById('tasbihProgressCircle');
  if (circle) {
    const circum = 722.57;
    const progress = curTarget > 0 ? Math.min(1, tasbihCurrentCount / curTarget) : ((tasbihCurrentCount % 100) / 100);
    const offset = circum * (1 - progress);
    circle.style.strokeDashoffset = offset;
  }

  const stats = getTasbihStats();
  const statCount = document.getElementById('tasbihStatTodayCount');
  if (statCount) statCount.textContent = stats.todayCount;
  const statCycles = document.getElementById('tasbihStatTodayCycles');
  if (statCycles) statCycles.textContent = stats.todayCycles;

  updateTasbihControlIcons();
}

// --- БАЗА ДАННЫХ ДУА (ХИСН АЛЬ-МУСЛИМ) ---

const DUA_DATASET = [
  {
    id: 'dua_ayatal_kursi',
    categories: ['after_prayer', 'morning', 'evening', 'sleep'],
    source: 'Коран 2:255 / Сахих аль-Бухари, 2311',
    targetCount: 1,
    title: {
      ru: 'Аят аль-Курси (Аят Трона)',
      tt: 'Аятел-көрси',
      en: 'Ayat al-Kursi (The Throne Verse)'
    },
    arabic: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ',
    translit: 'Алла́ху ля́ иля́ха илля́ хуваль-Хаййуль-Каййу́м, ля́ та’хузуху́ си́натув-ва ля́ наум, ляху́ ма́ фис-сама́ва́ти ва ма́ филь-ард, ман зал-лязи́ йашфа‘у ‘индаху́ илля́ би-изних, йа‘ляму ма́ байна айди́хим ва ма́ хальфахум, ва ля́ йухи́ту́на бишай’им-мин ‘ильмихи́ илля́ бима́ ша́’, васи‘а курсиййухус-сама́ва́ти валь-ард, ва ля́ йа’у́духу́ хифзухума́, ва хуваль-‘Алиййуль-‘Азы́м.',
    translation: {
      ru: 'Аллах — нет божества, кроме Него, Живого, Вседержителя. Им не овладевают ни дремота, ни сон. Ему принадлежит то, что на небесах, и то, что на земле. Кто станет заступаться перед Ним без Его дозволения? Он знает их будущее и прошлое, тогда как они постигают из Его знания лишь то, что Он пожелает. Его Престол объемлет небеса и землю, и не тяготит Его оберегание их. Он — Возвышенный, Великий!',
      tt: 'Аллаһ — Аннан башка һичбер илаһ юк, Ул Мәңге Тере, Җир һәм Күкләрне тотып торучы. Аны йокымсырау да, йокы да басмый. Җирдә һәм Күктә булган бөтен нәрсә Аныкы...',
      en: 'Allah! There is no deity except Him, the Ever-Living, the Sustainer of all existence. Neither drowsiness overtakes Him nor sleep. To Him belongs whatever is in the heavens and whatever is on the earth. Who is it that can intercede with Him except by His permission? He knows what is before them and what will be after them...'
    },
    benefit: {
      ru: 'Кто читает его после каждого обязательного намаза, того от входа в Рай отделяет только смерть (ан-Насаи).',
      tt: 'Кем аны һәр фарыз намаздан соң укыса, аны Җәннәткә керүдән үлем генә тоткарлап тора (ән-Нәсәи).',
      en: 'Whoever recites it after every obligatory prayer, nothing prevents him from entering Paradise except death (an-Nasai).'
    }
  },
  {
    id: 'dua_sayyid_istighfar',
    categories: ['morning', 'evening'],
    source: 'Сахих аль-Бухари, 6306',
    targetCount: 1,
    title: {
      ru: 'Саййидуль-Истигфар (Господин покаяния)',
      tt: 'Сәйдүл-истигъфар (Тәүбәнең хуҗасы)',
      en: 'Sayyid al-Istighfar (The Master of Forgiveness)'
    },
    arabic: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    translit: 'Аллаху́мма Анта Рабби́ ля́ иля́ха илля́ Ант, халяктани́ ва ана ‘абдук, ва ана ‘аля́ ‘ахдика ва ва‘дика мастата‘т, а‘у́зу бика мин шарри ма́ сана‘т, абу́’у ляка бини‘матика ‘аляййа ва абу́’у бизанби́ фагфир ли́ фа’иннаху́ ля́ йагфируз-зуну́ба илля́ Ант.',
    translation: {
      ru: 'О Аллах! Ты — мой Господь, нет божества, кроме Тебя. Ты сотворил меня, и я — Твой раб. Я храню верность завету с Тобой, насколько могу. Прибегаю к Тебе от зла того, что я совершил. Признаю Твою милость ко мне и признаю свой грех. Прости же меня, ведь никто не прощает грехов, кроме Тебя!',
      tt: 'И Аллаһ! Син — минем Раббым, Синнән башка илаһ юк. Син мине яраттың һәм мин — Синең колың. Көчем җиткән кадәр Синең белән төзелгән килешүдә торам. Үзем кылган гөнаһларның яманлыгыннан Сиңа сыенам...',
      en: 'O Allah, You are my Lord, there is no deity except You. You created me and I am Your servant, and I abide by Your covenant and promise as best I can. I seek refuge in You from the evil of what I have done. I admit to Your blessings upon me, and I confess to my sin, so forgive me, for none forgives sins except You.'
    },
    benefit: {
      ru: 'Кто произнесёт эти слова днём с убеждённостью и умрёт до вечера, тот станет обитателем Рая. И так же ночью.',
      tt: 'Кем моны иртән ихласлык белән әйтеп кичкә кадәр вафат булса — Җәннәт әһеленнән булыр. Кичен дә шулай.',
      en: 'Whoever recites this during the day with conviction and dies before evening will be of the people of Paradise, and likewise at night.'
    }
  },
  {
    id: 'dua_morn_asbahna',
    categories: ['morning'],
    source: 'Сахих Муслим, 2723',
    targetCount: 1,
    title: {
      ru: 'Утреннее свидетельство и хвала',
      tt: 'Иртәнге шәһадәт һәм мактау',
      en: 'Morning Affirmation and Praise'
    },
    arabic: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    translit: 'Асбахна́ ва асбахаль-му́льку лилля́х, валь-хамду лилля́х, ля́ иля́ха илля-Лла́ху вахдаху́ ля́ шари́ка лях, ляхуль-му́льку ва ляхуль-ха́мду ва хува ‘аля́ ку́лли шей’ин кади́р.',
    translation: {
      ru: 'Мы дожили до утра, и этим утром владычество принадлежит Аллаху. Хвала Аллаху, нет божества, кроме Единого Аллаха, у Которого нет сотоварища. Ему принадлежит власть, Ему хвала, и Он над всякой вещью властен!',
      tt: 'Иртәгә ирештек, бу иртәдә бөтен хакимият Аллаһныкы. Барлык мактау Аллаһка, Бер Аллаһтан башка илаһ юк, Аның тиңдәше юк...',
      en: 'We have reached the morning and the kingdom belongs to Allah. All praise is for Allah, there is no deity except Allah alone without partner. His is the kingdom and His is the praise, and He has power over all things.'
    },
    benefit: {
      ru: 'Сунна утреннего поминания, приносящая благословение и защиту на весь день.',
      tt: 'Көнгә яклау һәм бәрәкәт бирүче сөннәт иртәнге зикер.',
      en: 'Prophetic morning remembrance bringing blessing and protection throughout the day.'
    }
  },
  {
    id: 'dua_eve_amsayna',
    categories: ['evening'],
    source: 'Сахих Муслим, 2723',
    targetCount: 1,
    title: {
      ru: 'Вечернее свидетельство и мольба',
      tt: 'Кичке шәһадәт һәм дога',
      en: 'Evening Affirmation and Supplication'
    },
    arabic: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    translit: 'Амсайна́ ва амсаль-му́льку лилля́х, валь-хамду лилля́х, ля́ иля́ха илля-Лла́ху вахдаху́ ля́ шари́ка лях, ляхуль-му́льку ва ляхуль-ха́мду ва хува ‘аля́ ку́лли шей’ин кади́р.',
    translation: {
      ru: 'Мы дожили до вечера, и этим вечером владычество принадлежит Аллаху. Хвала Аллаху, нет божества, кроме Единого Аллаха, у Которого нет сотоварища...',
      tt: 'Кичкә ирештек, бу кичтә бөтен хакимият Аллаһныкы. Барлык мактау Аллаһка...',
      en: 'We have reached the evening and the kingdom belongs to Allah. All praise is for Allah, there is no deity except Allah alone without partner...'
    },
    benefit: {
      ru: 'Пророческая защита и благословение на всю ночь до рассвета.',
      tt: 'Таң атканчы төнгә яклау һәм бәрәкәт сорау.',
      en: 'Prophetic evening remembrance for peace and divine care through the night.'
    }
  },
  {
    id: 'dua_bismillah_alladhi',
    categories: ['morning', 'evening', 'distress'],
    source: 'Абу Дауд, 5088; ат-Тирмизи, 3388',
    targetCount: 3,
    title: {
      ru: 'Защита от всякого вреда (3 раза)',
      tt: 'Һәрбер зыяннан саклану (3 тапкыр)',
      en: 'Protection from All Harm (3 times)'
    },
    arabic: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    translit: 'Бисми-Лля́хил-лязи́ ля́ йаду́рру ма‘асмихи́ шей’ун филь-арди ва ля́ фис-сама́’и ва хувас-Сами́‘уль-‘Али́м.',
    translation: {
      ru: 'С именем Аллаха, с именем Которого ничто не причинит вреда ни на земле, ни на небе, ведь Он — Слышащий, Знающий.',
      tt: 'Җирдә һәм Күктә исеме белән бернәрсә дә зыян китерә алмаган Аллаһның исеме белән башлыйм, һәм Ул — Ишетүче, Белүче!',
      en: 'In the Name of Allah, with Whose Name nothing can cause harm on earth nor in the heavens, and He is the All-Hearing, the All-Knowing.'
    },
    benefit: {
      ru: 'Кто произнесёт это трижды утром и вечером, тому ничто не причинит вреда.',
      tt: 'Кем моны иртән һәм кичен өч тапкыр укыса, аңа берни дә зыян салмас.',
      en: 'Whoever recites this three times morning and evening will not be harmed by anything.'
    }
  },
  {
    id: 'dua_raditu_billahi',
    categories: ['morning', 'evening'],
    source: 'Абу Дауд, 5072; ат-Тирмизи, 3389',
    targetCount: 3,
    title: {
      ru: 'Довольство Аллахом и Исламом (3 раза)',
      tt: 'Аллаһ, Ислам һәм Пәйгамбәр белән ризалык (3 тапкыр)',
      en: 'Contentment with Allah and Islam (3 times)'
    },
    arabic: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
    translit: 'Ради́ту билля́хи Раббан, ва биль-Исля́ми ди́нан, ва би-Мухаммадин салля-Лла́ху ‘аляйхи ва салляма набиййа.',
    translation: {
      ru: 'Доволен я Аллахом как Господом, исламом — как религией и Мухаммадом ﷺ — как пророком!',
      tt: 'Раббым — Аллаһ, динем — Ислам, пәйгамбәрем — Мөхәммәд ﷺ булуы белән тулысынча ризамын!',
      en: 'I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad (pbuh) as my Prophet.'
    },
    benefit: {
      ru: 'Аллах обязался непременно удовлетворить в Судный день того, кто произнесёт это трижды.',
      tt: 'Кем моны өч тапкыр әйтсә, Аллаһ кыямәт көнендә аны һичшиксез риза кылыр.',
      en: 'Allah has promised that whoever recites this thrice, He will surely please him on the Day of Resurrection.'
    }
  },
  {
    id: 'dua_subhanallah_bihamdihi_100',
    categories: ['morning', 'evening'],
    source: 'Сахих аль-Бухари, 6405; Сахих Муслим, 2691',
    targetCount: 100,
    title: {
      ru: 'Прощение грехов (100 раз)',
      tt: 'Гөнаһларны ярлыкау (100 тапкыр)',
      en: 'Forgiveness of Sins (100 times)'
    },
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    translit: 'Субха́на-Лла́хи ва бихамди́хи.',
    translation: {
      ru: 'Пречист Аллах и хвала Ему!',
      tt: 'Аллаһ һәр кимчелектән пакь, һәм барлык мактау Аңа!',
      en: 'Glory be to Allah and His is the praise.'
    },
    benefit: {
      ru: 'Кто скажет это сто раз в день, тому простятся прегрешения, даже если они подобны пене морской.',
      tt: 'Кем моны көненә 100 тапкыр әйтсә, аның бөтен гөнаһлары диңгез күбеге кадәр булса да ярлыканыр.',
      en: 'Whoever says this 100 times a day, his sins will be forgiven even if they were like the foam of the sea.'
    }
  },
  {
    id: 'dua_after_prayer_astaghfirullah',
    categories: ['after_prayer'],
    source: 'Сахих Муслим, 591',
    targetCount: 3,
    title: {
      ru: 'Истигфар и мольба о мире после намаза',
      tt: 'Намаздан соң истигъфар һәм тынычлык сорау',
      en: 'Seeking Forgiveness and Peace after Prayer'
    },
    arabic: 'أَسْتَغْفِرُ اللَّهَ، أَسْتَغْفِرُ اللَّهَ، أَسْتَغْفِرُ اللَّهَ، اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
    translit: 'Астагфиру-Лла́х (3р). Аллаху́мма Антас-Саля́му ва минкас-саля́м, таба́ракта йа́ Заль-Джаля́ли валь-Икра́м.',
    translation: {
      ru: 'Прошу прощения у Аллаха (3 раза). О Аллах, Ты — Мир (Безупречный), и от Тебя исходит мир. Благословен Ты, о Обладатель величия и щедрости!',
      tt: 'Аллаһтан гафу сорыйм (3 тапкыр). И Аллаһ! Син — Иминлек, һәм бөтен тынычлык Синнән генә. Син бөексең, и Олуглык һәм Юмартлык Иясе!',
      en: 'I seek forgiveness of Allah (3 times). O Allah, You are Peace and from You comes peace. Blessed are You, O Possessor of majesty and honor.'
    },
    benefit: {
      ru: 'Сунна произносить сразу после завершения обязательного намаза вслед за таслимом.',
      tt: 'Фарыз намаздан сәлам биргәч үк әйтелә торган беренче зикер.',
      en: 'Sunnah to recite immediately following the conclusion of the obligatory prayer.'
    }
  },
  {
    id: 'dua_after_prayer_la_ilaha',
    categories: ['after_prayer'],
    source: 'Сахих аль-Бухари, 844; Сахих Муслим, 593',
    targetCount: 1,
    title: {
      ru: 'Восхваление и признание предопределения',
      tt: 'Намаздан соң Аллаһны мактау',
      en: 'Praise and Divine Decree after Prayer'
    },
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ',
    translit: 'Ля́ иля́ха илля-Лла́ху вахдаху́ ля́ шари́ка лях, ляхуль-му́льку ва ляхуль-ха́мду ва хува ‘аля́ ку́лли шей’ин кади́р. Аллаху́мма ля́ ма́ни‘а лима́ а‘тайта, ва ля́ му‘тыйа лима́ мана‘та, ва ля́ йанфа‘у заль-джа́дди минкаль-джадд.',
    translation: {
      ru: 'Нет божества, кроме Единого Аллаха, у Которого нет сотоварища. Ему принадлежит власть и Ему хвала, и Он над всякой вещью властен! О Аллах, никто не лишит того, что Ты даровал, и никто не дарует того, чего Ты лишил, и бесполезно перед Тобой богатство обладателя богатства.',
      tt: 'Бер Аллаһтан башка илаһ юк... И Аллаһ, Син биргәнне беркем дә тыя алмас, Син тыйганны беркем бирә алмас, һәм Синнән башка беркемнең дә абруе файда бирмәс.',
      en: 'None has the right to be worshipped except Allah alone... O Allah, none can prevent what You give and none can give what You withhold, and no fortune can benefit its possessor against You.'
    },
    benefit: {
      ru: 'Постоянное поминание Пророка ﷺ после каждого предписанного намаза.',
      tt: 'Пәйгамбәребез ﷺ һәр намаздан соң укыган сөннәт дога.',
      en: 'The Prophet\'s constant remembrance after every prescribed prayer.'
    }
  },
  {
    id: 'dua_after_prayer_shukr',
    categories: ['after_prayer'],
    source: 'Абу Дауд, 1522; ан-Насаи, 1303',
    targetCount: 1,
    title: {
      ru: 'Мольба о помощи в поминании и поклонении',
      tt: 'Зикер һәм гыйбадәттә ярдәм сорау',
      en: 'Supplication for Aid in Remembrance and Worship'
    },
    arabic: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ',
    translit: 'Аллаху́мма а‘инни́ ‘аля́ зи́крика, ва шу́крика, ва ху́сни ‘иба́датик.',
    translation: {
      ru: 'О Аллах, помоги мне поминать Тебя, благодарить Тебя и наилучшим образом поклоняться Тебе!',
      tt: 'И Аллаһ! Сине зикер итүдә, Сиңа шөкер итүдә һәм Сиңа күркәм рәвештә гыйбадәт кылуда миңа ярдәм ит!',
      en: 'O Allah, help me to remember You, to thank You, and to worship You in the best manner!'
    },
    benefit: {
      ru: 'Пророк ﷺ завещал Му‘азу никогда не оставлять эту мольбу после намаза.',
      tt: 'Пәйгамбәребез ﷺ Мөгазгә бу доганы беркайчан да калдырмаска васыять иткән.',
      en: 'The Prophet (pbuh) advised Mu\'adh never to omit this supplication after each prayer.'
    }
  },
  {
    id: 'dua_sleep_bismika',
    categories: ['sleep'],
    source: 'Сахих аль-Бухари, 6324',
    targetCount: 1,
    title: {
      ru: 'Перед сном: С Твоим именем умираю и оживаю',
      tt: 'Йокы алдыннан: Исемең белән үләм һәм тереләм',
      en: 'Before Sleeping: In Your Name I die and live'
    },
    arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    translit: 'Бисмика-Ллаху́мма аму́ту ва ахйа́.',
    translation: {
      ru: 'С именем Твоим, о Аллах, я умираю и оживаю.',
      tt: 'И Аллаһ! Синең исемең белән үләм һәм тереләм.',
      en: 'In Your Name, O Allah, I die and I live.'
    },
    benefit: {
      ru: 'Сунна перед сном после омовения.',
      tt: 'Йокларга ятканда әйтелә торган сөннәт дога.',
      en: 'Prophetic bedtime prayer upon laying down to rest.'
    }
  },
  {
    id: 'dua_wake_up',
    categories: ['sleep'],
    source: 'Сахих аль-Бухари, 6312',
    targetCount: 1,
    title: {
      ru: 'При пробуждении ото сна',
      tt: 'Йокыдан уянганда',
      en: 'Upon Waking Up'
    },
    arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    translit: 'Аль-хамду лилля́хил-лязи́ ахйа́на́ ба‘да ма́ ама́тана́ ва иляйхин-нушу́р.',
    translation: {
      ru: 'Хвала Аллаху, Который оживил нас после того, как умертвил нас, и к Нему предстоит возвращение!',
      tt: 'Безне йокыда үтергәннән соң кабат терелткән Аллаһка барлык мактау, һәм Аңа гына кайтуыбыз!',
      en: 'All praise is for Allah who gave us life after having caused us to die, and unto Him is the resurrection.'
    },
    benefit: {
      ru: 'Первые слова верующего при утреннем пробуждении.',
      tt: 'Иртән уянгач беренче әйтелә торган шөкер сүзләре.',
      en: 'The first words upon waking in the morning.'
    }
  },
  {
    id: 'dua_home_exit',
    categories: ['home_mosque'],
    source: 'Абу Дауд, 5095; ат-Тирмизи, 3426',
    targetCount: 1,
    title: {
      ru: 'При выходе из дома: Упование на Аллаха',
      tt: 'Өйдән чыкканда: Аллаһка тәвәккәл кылу',
      en: 'Leaving the House: Reliance on Allah'
    },
    arabic: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    translit: 'Бисми-Лля́хи, тавакка́льту ‘аля-Лла́х, ва ля́ хавля ва ля́ куввата илля́ билля́х.',
    translation: {
      ru: 'С именем Аллаха, уповаю на Аллаха! Нет силы и мощи ни у кого, кроме Аллаха.',
      tt: 'Аллаһның исеме белән, Аллаһка тәвәккәл кылдым. Аллаһтан башка һичбер көч һәм куәт юк.',
      en: 'In the Name of Allah, I trust in Allah; there is no might and no power except with Allah.'
    },
    benefit: {
      ru: 'Человеку возвещается: «Ты ведом прямым путём, защищён и избавлен от бед», и шайтан отступает.',
      tt: 'Чыкканда укыган кешегә тулы яклау бирелер һәм шайтан чигенер.',
      en: 'It is said: \'You are guided, defended and protected\', and Satan moves away.'
    }
  },
  {
    id: 'dua_home_enter',
    categories: ['home_mosque'],
    source: 'Абу Дауд, 5096; Сахих Муслим, 2018',
    targetCount: 1,
    title: {
      ru: 'При входе в дом: Мир и поминание',
      tt: 'Өйгә кергәндә: Иминлек',
      en: 'Entering the House: Peace and Blessing'
    },
    arabic: 'بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى رَبِّنَا تَوَكَّلْنَا',
    translit: 'Бисми-Лля́хи валяджна́, ва бисми-Лля́хи хараджна́, ва ‘аля́ Раббина́ таваккальна́.',
    translation: {
      ru: 'С именем Аллаха мы вошли, с именем Аллаха вышли и на Господа нашего уповаем.',
      tt: 'Аллаһ исеме белән кердек, Аллаһ исеме белән чыктык һәм Раббыбызга тәвәккәл иттек.',
      en: 'In the Name of Allah we enter, in the Name of Allah we leave, and upon our Lord we rely.'
    },
    benefit: {
      ru: 'Шайтан лишается возможности провести ночь и разделить трапезу в этом доме.',
      tt: 'Өйгә сәлам һәм дога белән кергәндә шайтан ул өйдә кала алмый.',
      en: 'Satan is prevented from lodging or eating in this home.'
    }
  },
  {
    id: 'dua_mosque_enter',
    categories: ['home_mosque'],
    source: 'Сахих Муслим, 713',
    targetCount: 1,
    title: {
      ru: 'При входе в мечеть: Врата милости',
      tt: 'Мәчеткә кергәндә: Рәхмәт капкалары',
      en: 'Entering the Mosque: Gates of Mercy'
    },
    arabic: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ',
    translit: 'Аллаху́мма-фтах ли́ абва́ба рахматик.',
    translation: {
      ru: 'О Аллах, открой для меня врата Своей милости!',
      tt: 'И Аллаһ! Миңа Үзеңнең рәхмәт капкаларыңны ач!',
      en: 'O Allah, open the gates of Your mercy for me!'
    },
    benefit: {
      ru: 'Сунна входить с правой ноги, вознося мольбу о милости Всевышнего.',
      tt: 'Мәчеткә уң аяк белән кергәндә укыла.',
      en: 'Recited when entering the mosque with the right foot.'
    }
  },
  {
    id: 'dua_distress_yunus',
    categories: ['distress'],
    source: 'Коран 21:87; ат-Тирмизи, 3505',
    targetCount: 1,
    title: {
      ru: 'Мольба пророка Юнуса (в печали и стеснении)',
      tt: 'Юныс пәйгамбәр догасы (кыенлыкта)',
      en: 'Supplication of Prophet Yunus (In Distress)'
    },
    arabic: 'لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ',
    translit: 'Ля́ иля́ха илля́ Анта, субха́нака инни́ ку́нту миназ-за́лими́н.',
    translation: {
      ru: 'Нет божества, кроме Тебя! Пречист Ты, поистине, я был одним из несправедливых!',
      tt: 'Синнән башка һичбер илаһ юк! Син һәр кимчелектән пакьсең, дөреслектә мин залимнәрдән булдым!',
      en: 'There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers.'
    },
    benefit: {
      ru: 'Какой бы мусульманин ни воззвал этой мольбой в печали или беде, Аллах обязательно ответит ему.',
      tt: 'Кем генә кыенлыкта бу дога белән ялварса, Аллаһ аның догасын һичшиксез кабул итәр.',
      en: 'No Muslim ever calls upon Allah with this supplication in distress, except that Allah answers him.'
    }
  }
];

let duaActiveCategory = 'all';
let duaSearchQuery = '';
let duaSessionProgress = {};

function getDuaBookmarks() {
  try {
    return JSON.parse(store.get('dua_bookmarks') || '[]');
  } catch (e) {
    return [];
  }
}

function setDuaCategory(cat) {
  duaActiveCategory = cat;
  document.querySelectorAll('.dua-cat-btn').forEach(b => {
    b.classList.toggle('active', b.id === 'duaCat_' + cat);
  });
  renderDuaList();
}

function filterDuas(query) {
  duaSearchQuery = (query || '').trim().toLowerCase();
  const clearBtn = document.getElementById('btnDuaSearchClear');
  if (clearBtn) clearBtn.style.display = duaSearchQuery ? 'block' : 'none';
  renderDuaList();
}

function clearDuaSearch() {
  const input = document.getElementById('duaSearch');
  if (input) input.value = '';
  filterDuas('');
}

function toggleDuaBookmark(duaId) {
  let bms = getDuaBookmarks();
  const idx = bms.indexOf(duaId);
  const dict = I18N[currentLang] || I18N.ru;
  if (idx >= 0) {
    bms.splice(idx, 1);
    showToast(dict.duaBookmarkRemoved || 'Удалено из Избранного', 'info');
  } else {
    bms.push(duaId);
    showToast(dict.duaBookmarkAdded || 'Добавлено в Избранное ⭐', 'info');
  }
  store.set('dua_bookmarks', JSON.stringify(bms));
  renderDuaList();
}

function decrementDuaCounter(duaId) {
  const dua = DUA_DATASET.find(d => d.id === duaId);
  if (!dua) return;
  if (duaSessionProgress[duaId] === undefined) {
    duaSessionProgress[duaId] = dua.targetCount;
  }
  if (duaSessionProgress[duaId] > 0) {
    duaSessionProgress[duaId]--;
    playTasbihClickSound();
    triggerTasbihVibration(false);
    if (duaSessionProgress[duaId] === 0) {
      playTasbihChimeSound();
      triggerTasbihVibration(true);
    }
  } else {
    duaSessionProgress[duaId] = dua.targetCount;
  }
  renderDuaList();
}

function playDuaAudio(duaId) {
  const dua = DUA_DATASET.find(d => d.id === duaId);
  if (dua && typeof speakArabic === 'function') {
    speakArabic(dua.arabic);
  }
}

function fallbackCopy(text, dict) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast(dict.duaCopied || 'Дуа скопировано в буфер обмена', 'info');
  } catch (e) {
    showToast('Не удалось скопировать', 'error');
  }
}

function copyDuaText(duaId) {
  const dua = DUA_DATASET.find(d => d.id === duaId);
  if (!dua) return;
  const dict = I18N[currentLang] || I18N.ru;
  const title = (dua.title && dua.title[currentLang]) || dua.title.ru;
  const trans = (dua.translation && dua.translation[currentLang]) || dua.translation.ru;

  const textToCopy = `${title}\n\n${dua.arabic}\n\n${dua.translit}\n\n${trans}\n\nИсточник: ${dua.source}\n(Намаз PWA)`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(textToCopy).then(() => {
      showToast(dict.duaCopied || 'Дуа скопировано в буфер обмена', 'info');
    }).catch(() => fallbackCopy(textToCopy, dict));
  } else {
    fallbackCopy(textToCopy, dict);
  }
}

function renderDuaList() {
  if (typeof DUA_DATASET === 'undefined') return;
  const container = document.getElementById('duaListContainer');
  if (!container) return;

  const dict = I18N[currentLang] || I18N.ru;
  const bms = getDuaBookmarks();

  let list = DUA_DATASET.filter(dua => {
    if (duaActiveCategory === 'favorites') {
      if (!bms.includes(dua.id)) return false;
    } else if (duaActiveCategory !== 'all') {
      if (!dua.categories.includes(duaActiveCategory)) return false;
    }

    if (duaSearchQuery) {
      const title = ((dua.title && (dua.title[currentLang] || dua.title.ru)) || '').toLowerCase();
      const ar = (dua.arabic || '').toLowerCase();
      const tr = (dua.translit || '').toLowerCase();
      const trans = ((dua.translation && (dua.translation[currentLang] || dua.translation.ru)) || '').toLowerCase();
      const src = (dua.source || '').toLowerCase();
      return title.includes(duaSearchQuery) || ar.includes(duaSearchQuery) || tr.includes(duaSearchQuery) || trans.includes(duaSearchQuery) || src.includes(duaSearchQuery);
    }
    return true;
  });

  const totalBadge = document.getElementById('duaTotalBadge');
  if (totalBadge) {
    totalBadge.textContent = `${list.length} / ${DUA_DATASET.length}`;
  }

  if (list.length === 0) {
    if (duaActiveCategory === 'favorites') {
      container.innerHTML = `<div class="sub" style="text-align:center; padding:32px 16px; line-height:1.6;">${dict.duaNoFavs || 'Нет избранных дуа. Нажмите на звёздочку ⭐ на любой карточке, чтобы добавить её сюда.'}</div>`;
    } else {
      container.innerHTML = `<div class="sub" style="text-align:center; padding:32px 16px;">${dict.duaNoResults || 'Ничего не найдено по вашему запросу.'}</div>`;
    }
    return;
  }

  const catNames = {
    morning: dict.duaCatMorning || '🌅 Утро',
    evening: dict.duaCatEvening || '🌇 Вечер',
    after_prayer: dict.duaCatAfterPrayer || '🤲 После намаза',
    sleep: dict.duaCatSleep || '🌙 Сон',
    home_mosque: dict.duaCatHomeMosque || '🕌 Дом/Мечеть',
    distress: dict.duaCatDistress || '🛡️ Защита'
  };

  container.innerHTML = list.map(dua => {
    const isBookmarked = bms.includes(dua.id);
    const starIcon = isBookmarked ? '⭐' : '☆';
    const starClass = isBookmarked ? 'dua-star-btn active' : 'dua-star-btn';

    const title = (dua.title && dua.title[currentLang]) || dua.title.ru;
    const translation = (dua.translation && dua.translation[currentLang]) || dua.translation.ru;
    const benefit = (dua.benefit && dua.benefit[currentLang]) || dua.benefit.ru;

    const mainCat = dua.categories[0] || 'all';
    const catLabel = catNames[mainCat] || mainCat;

    const remaining = (duaSessionProgress[dua.id] !== undefined) ? duaSessionProgress[dua.id] : dua.targetCount;
    const isDone = remaining === 0;
    const countBtnText = isDone ? `✅ ${dict.duaCompleted || 'Выполнено'}` : `🔁 ${remaining > 1 ? remaining + 'x' : '1x'}`;
    const countBtnClass = isDone ? 'dua-count-btn done' : 'dua-count-btn';

    return `
      <div class="dua-card" id="card_${dua.id}">
        <div class="dua-header">
          <div class="dua-meta">
            <span class="dua-badge">${catLabel}</span>
            <span class="dua-source">${dua.source}</span>
          </div>
          <button type="button" class="${starClass}" onclick="toggleDuaBookmark('${dua.id}')" title="Избранное" aria-label="Избранное">${starIcon}</button>
        </div>

        <div class="dua-title">${title}</div>

        <div class="dua-arabic-box">${dua.arabic}</div>

        <div class="dua-translit">${dua.translit}</div>

        <div class="dua-trans">${translation}</div>

        ${benefit ? `<div class="dua-benefit">💡 ${benefit}</div>` : ''}

        <div class="dua-actions">
          <button type="button" class="${countBtnClass}" onclick="decrementDuaCounter('${dua.id}')">
            ${countBtnText}
          </button>

          <div class="dua-act-group">
            <button type="button" class="btn btn-ghost" style="padding:4px 10px; font-size:12px;" onclick="playDuaAudio('${dua.id}')" title="Прослушать">
              🔊 <span>${dict.duaBtnListen || 'Слушать'}</span>
            </button>
            <button type="button" class="btn btn-ghost" style="padding:4px 10px; font-size:12px;" onclick="copyDuaText('${dua.id}')" title="Скопировать">
              📋 <span>${dict.duaBtnCopy || 'Копировать'}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderDuaHub() {
  renderDuaList();
}

function initTasbih() {
  isTasbihReady = true;
  renderTasbih();
}

function initDuaHub() {
  isDuaReady = true;
  renderDuaList();
}

initTasbih();
initDuaHub();


// ==========================================
// 13. ИСТОРИИ ПРОРОКОВ (25 ПРОРОКОВ КОРАНА)
// ==========================================
const PROPHETS_DATA = [
  {
    id:1, ar:'آدَم عَلَيْهِ السَّلَام', ululAzm:false, surahs:[2,7,20],
    verse:{ ref:'2:37', ar:'فَتَلَقَّىٰ آدَمُ مِن رَّبِّهِ كَلِمَاتٍ فَتَابَ عَلَيْهِ ۚ إِنَّهُ هُوَ التَّوَّابُ الرَّحِيمُ',
      ru:'Адам принял слова от своего Господа, и Он принял его покаяние. Воистину, Он — Принимающий покаяние, Милосердный.',
      tt:'Шуннан соң Адәм Раббысыннан сүзләр кабул итте, һәм Аллаһ аның тәүбәсен кабул кылды.',
      en:'Then Adam received from his Lord words, and He accepted his repentance. Indeed, He is the Accepting of repentance, the Merciful.' },
    ru:{ name:'Адам', title:'Абуль-Башар — первый человек и первый пророк', nation:'Раи / Первое поколение людей',
      summary:'Сотворение из глины, преклонение ангелов, испытание запретным деревом и великий пример искреннего покаяния.',
      story:['Всевышний Аллах сотворил Адама своими руками, вдохнул в него дух и научил его именам всех вещей, почтив его выше ангелов знанием и разумом.','Все ангелы пали ниц перед Адамом по велению Аллаха, и лишь Иблис отказался из-за гордыни, став явным врагом рода человеческого.','Адам и Хавва жили в Раю в достатке, но шайтан наущал их вкусить от запретного дерева. Осознав ошибку, они не стали оправдываться, как Иблис, а искренне воззвали: «Господь наш! Мы поступили несправедливо по отношению к себе, и если Ты не простишь нас, мы непременно окажемся среди потерпевших урон».','Аллах принял их покаяние и ниспослал человечество на землю как наместников, дав обещание: кто последует Его верному руководству, не познает страха и печали.'],
      lessons:['Искреннее признание ошибки и покаяние (тауба) возвышают раба перед Аллахом.','Гордыня и зависть — корень падения Иблиса; смирение — путь к прощению.','Земная жизнь — временное испытание, в котором главная опора — руководство Творца.'] },
    tt:{ name:'Адәм', title:'Беренче кеше һәм беренче пәйгамбәр', nation:'Беренче буын',
      summary:'Балчыктан яратылу, фәрештәләрнең сәҗдәсе, җәннәттәге сынау һәм ихлас тәүбә үрнәге.',
      story:['Аллаһ Тәгалә Адәмне Үз куллары белән яратты, аңа рух өрде һәм барлык нәрсәләрнең исемнәрен өйрәтте.','Фәрештәләр Аллаһ әмере белән Адәмгә сәҗдә кылды, бары Иблис тәкәбберләнеп баш тартты.','Адәм белән Һава сынауны үтеп, ихлас тәүбә кылгач, Аллаһ аларны гафу итте һәм җир йөзендә хәлифә кылды.'],
      lessons:['Ихлас тәүбә Аллаһның рәхмәтенә илтә.','Тәкәбберлек — Иблис сыйфаты, ә тәвәзүъ — мөэмин сыйфаты.'] },
    en:{ name:'Adam', title:'First Human & First Prophet', nation:'First Generation of Mankind',
      summary:'Creation with honor, the knowledge of names, the test of the forbidden tree, and sincere repentance.',
      story:['Allah created Adam from clay, breathed life into him, and taught him the names of all things, honoring him above the angels.','When Satan deceived Adam and Hawwa, they immediately turned to Allah in sincere repentance (Quran 7:23), unlike Iblis who persisted in arrogance.','Allah forgave them and sent mankind to earth with a promise that whoever follows His guidance shall have no fear nor grief.'],
      lessons:['Immediate, sincere repentance elevates the believer.','Arrogance leads to ruin; humility opens Allah’s mercy.'] }
  },
  {
    id:2, ar:'إِدْرِيس عَلَيْهِ السَّلَام', ululAzm:false, surahs:[19,21],
    verse:{ ref:'19:56-57', ar:'وَٱذْكُرْ فِى ٱلْكِتَٰبِ إِدْرِيسَ ۚ إِنَّهُۥ كَانَ صِدِّيقًا نَّبِيًّا ۝ وَرَفَعْنَٰهُ مَكَانًا عَلِيًّا',
      ru:'Помяни в Писании Идриса. Воистину, он был правдивейшим человеком и пророком. Мы вознесли его на высокое место.',
      tt:'Китапта Идрисне искә ал. Чыннан да, ул тугры сүзле пәйгамбәр иде. Без аны биек дәрәҗәгә күтәрдек.',
      en:'And mention in the Book Idris. Indeed, he was a man of truth and a prophet. And We raised him to a high station.' },
    ru:{ name:'Идрис', title:'Правдивейший пророк знания и мудрости', nation:'Потомки Адама',
      summary:'Один из древнейших пророков, прославленный правдивостью, усердием в поклонении и обучением людей ремёслам и письму.',
      story:['Пророк Идрис (мир ему) жил в эпоху между Адамом и Нухом и стал светочем знания и чистого единобожия среди первых поколений человечества.','В Коране Всевышний описал его двумя великими качествами — «сиддик» (абсолютно правдивый) и «набий» (пророк), а также сообщил, что вознёс его на высокое место.','Согласно исламскому преданию, он первым стал писать тростниковым пером, изучал счёт времени и движение светил, призывая людей к труду, науке и покорности Аллаху.'],
      lessons:['Ислам высоко почитает стремление к знаниям, грамоте и созидательному труду.','Правдивость в слове и деле возвышает человека перед Творцом.'] },
    tt:{ name:'Идрис', title:'Тугрылык һәм гыйлем пәйгамбәре', nation:'Адәм нәселе',
      summary:'Беренче буыннар арасында тәүхид, гыйлем һәм хезмәт таратучы.',
      story:['Идрис галәйһиссәлам Адәм белән Нух арасында яшәгән, кешеләрне белемгә, язуга һәм бер Аллаһка гыйбадәткә өндәгән.'],
      lessons:['Гыйлем эзләү һәм тугрылык — югары дәрәҗә нигезе.'] },
    en:{ name:'Idris', title:'Prophet of Truth & Wisdom', nation:'Early Mankind',
      summary:'Praised in the Quran as a truthful prophet raised to an exalted station.',
      story:['Idris (peace be upon him) called early generations to monotheism, knowledge, and craftsmanship, and Allah raised him to an elevated station.'],
      lessons:['Truthfulness in speech and devotion to knowledge are deeply honored by Allah.'] }
  },
  {
    id:3, ar:'نُوح عَلَيْهِ السَّلَام', ululAzm:true, surahs:[71,11,23],
    verse:{ ref:'71:10', ar:'فَقُلْتُ ٱسْتَغْفِرُوا۟ رَبَّكُمْ إِنَّهُۥ كَانَ غَفَّارًا',
      ru:'Я говорил: «Просите у вашего Господа прощения, ведь Он — Всепрощающий».',
      tt:'Мин әйттем: «Раббыгыздан ярлыкау сорагыз, чөнки Ул — бик Гафу итүче».',
      en:'And said, "Ask forgiveness of your Lord. Indeed, He is ever a Perpetual Forgiver."' },
    ru:{ name:'Нух', title:'Первый из Улюль-Азм — 950 лет призыва', nation:'Народ Нуха',
      summary:'Несокрушимое терпение на протяжении 950 лет призыва, строительство Ковчега и спасение верующих от Всемирного потопа.',
      story:['Пророк Нух (мир ему) призывал свой народ к единобожию 950 лет — днём и ночью, тайно и явно, напоминая о милостях Всевышнего и прощении грехов.','Знать высокомерно отвергла его, называя простых верующих «низами общества», и даже закрывала уши пальцами, не желая слушать истину.','По велению Аллаха Нух начал строить огромный Ковчег посреди суши под насмешки неверующих. Когда настал назначенный час, забили источники земли и полил дождь с неба.','В Ковчеге спаслись Нух и уверовавшие с каждой парой существ, а земля обновилась, став домом для благодарных верующих.'],
      lessons:['Верность истине измеряется стойкостью, а не мгновенным одобрением толпы.','Просьба о прощении (истигфар) открывает двери дождя, удела и спасения.','В день испытания спасает только искренняя вера, а не родство по крови.'] },
    tt:{ name:'Нух', title:'Үлүл-Газм пәйгамбәре — 950 ел дәгъват', nation:'Нух кавеме',
      summary:'950 ел буе сабырлык белән чакыру, Көймә төзү һәм мөэминнәрнең котылуы.',
      story:['Нух галәйһиссәлам халкын 950 ел буе бер Аллаһка чакырды. Аллаһ әмере белән Көймә төзеп, Туфан бәласеннән мөэминнәрне коткарды.'],
      lessons:['Иман өчен озак сабырлык һәм истигъфар зур бәрәкәт китерә.'] },
    en:{ name:'Nuh (Noah)', title:'First of Ulul-Azm — 950 Years of Call', nation:'People of Nuh',
      summary:'Unwavering patience over 950 years, building the Ark by revelation, and deliverance of the believers.',
      story:['Prophet Nuh called his people day and night for 950 years to worship Allah alone and seek forgiveness.','Commanded by Allah, he built the Ark despite mockery, and when the Flood came, Allah saved Nuh and the believers.'],
      lessons:['Steadfastness on truth matters far more than numbers or mockery.','Seeking forgiveness (Istighfar) brings Allah’s mercy and provision.'] }
  },
  {
    id:4, ar:'هُود عَلَيْهِ السَّلَام', ululAzm:false, surahs:[11,7,46],
    verse:{ ref:'11:56', ar:'إِنِّى تَوَكَّلْتُ عَلَى ٱللَّهِ رَبِّى وَرَبِّكُم',
      ru:'Воистину, я уповаю на Аллаха, моего Господа и вашего Господа.',
      tt:'Чыннан да, мин үземнең дә, сезнең дә Раббыгыз булган Аллаһка тәвәккәл кылдым.',
      en:'Indeed, I have relied upon Allah, my Lord and your Lord.' },
    ru:{ name:'Худ', title:'Пророк племени Ад и упования', nation:'Народ Ад (аль-Ахкаф)',
      summary:'Призыв могущественного народа строителей отказаться от идолов и гордыни перед силой Всевышнего.',
      story:['Народ Ад славился огромной физической силой, высокими каменными строениями и плодородными садами. Их богатство обернулось надменностью: «Кто превосходит нас силой?».','Худ (мир ему), их благородный соплеменник, мягко призывал их поклоняться Аллаху и не сеять нечестие, ничего не требуя взамен.','Когда они отвергли истину, на семь ночей и восемь дней поднялся губительный ураганный ветер, а Худ и верующие были спасены по милости Аллаха.'],
      lessons:['Никакая земная мощь и технологии не защитят от гордыни, если забыть Творца.','Смелость верующего перед угрозами рождается из чистого упования (таваккуль).'] },
    tt:{ name:'Һуд', title:'Гад кавеме пәйгамбәре', nation:'Гад кавеме',
      summary:'Көчле Гад халкын тәкәбберлектән һәм потлардан тыелуга чакыру.',
      story:['Гад кавеме биек биналар төзеп масаеп яшәде. Һуд галәйһиссәлам аларны Аллаһка тәвәккәл итеп туры юлга чакырды.'],
      lessons:['Дөнья көче белән мактану түгел, Аллаһка таяну коткара.'] },
    en:{ name:'Hud', title:'Prophet to the People of Ad', nation:'People of Ad',
      summary:'Calling a mighty civilization away from arrogance and idolatry toward pure reliance on Allah.',
      story:['The people of Ad boasted of their strength and monuments. Prophet Hud stood alone against their threats with complete trust in Allah.'],
      lessons:['Worldly strength is nothing without gratitude and humility before the Creator.'] }
  },
  {
    id:5, ar:'صَالِح عَلَيْهِ السَّلَام', ululAzm:false, surahs:[7,11,26,91],
    verse:{ ref:'7:73', ar:'هَٰذِهِۦ نَاقَةُ ٱللَّهِ لَكُمْ ءَايَةً ۖ فَذَرُوهَا تَأْكُلْ فِىٓ أَرْضِ ٱللَّهِ',
      ru:'Вот верблюдица Аллаха — знамение для вас. Не мешайте ей пастись на земле Аллаха и не причиняйте ей зла.',
      tt:'Менә сезгә могҗиза буларак Аллаһның дөясе — аңа зыян китермәгез.',
      en:'This is the she-camel of Allah as a sign for you. So leave her to eat within Allah’s land and do not touch her with harm.' },
    ru:{ name:'Салих', title:'Пророк народа Самуд — знамение верблюдицы', nation:'Народ Самуд (аль-Хиджр)',
      summary:'Чудесное явление верблюдицы из скалы как ясное знамение для искусных резчиков по камню.',
      story:['Народ Самуд высекал дворцы прямо в горах, но погряз в идолопоклонстве. Пророк Салих (мир ему) призывал их к единобожию и справедливости.','Они потребовали явного чуда — и Аллах вывел из скалы чудесную верблюдицу с условием, что она будет пить из источника по очереди с жителями.','Однако заговорщики подрезали ей сухожилия, бросив вызов предостережению. Спустя три дня каменистую долину сотряс громовой крик, а Салих с верующими спаслись.'],
      lessons:['Искусство и процветание должны вести к благодарности, а не к бунту против Бога.','Нарушение явного завета с Аллахом лишает народ благодати.'] },
    tt:{ name:'Салих', title:'Сәмуд кавеме пәйгамбәре', nation:'Сәмуд халкы',
      summary:'Кыя таштан могҗизалы дөя чыгуы һәм Сәмуд кавеменең сыналуы.',
      story:['Сәмуд халкы тауларны уеп йортлар салган, әмма Салих пәйгамбәрнең кисәтүен тыңламыйча могҗизалы дөяне үтергән.'],
      lessons:['Аллаһның билгеләренә хөрмәт һәм шөкер итү зарур.'] },
    en:{ name:'Salih', title:'Prophet to Thamud & the Sign of the She-Camel', nation:'People of Thamud',
      summary:'The miraculous she-camel brought forth as a clear sign to the stone-carving civilization of Thamud.',
      story:['Salih called the skilled people of Thamud to worship Allah alone, offering the miraculous she-camel as a clear sign which the arrogant leaders later killed.'],
      lessons:['Clear signs demand gratitude and restraint, not defiance.'] }
  },
  {
    id:6, ar:'إِبْرَاهِيم عَلَيْهِ السَّلَام', ululAzm:true, surahs:[2,6,14,21,37],
    verse:{ ref:'21:69', ar:'قُلْنَا يَٰنَارُ كُونِى بَرْدًا وَسَلَٰمًا عَلَىٰٓ إِبْرَٰهِيمَ',
      ru:'Мы сказали: «О огонь! Стань для Ибрахима прохладой и спасением!».',
      tt:'Без әйттек: «И ут! Ибраһим өчен салкын һәм имин бул!».',
      en:'We said, "O fire, be coolness and safety upon Ibrahim."' },
    ru:{ name:'Ибрахим', title:'Халилуллах — Друг Аллаха, отец пророков', nation:'Вавилон, Ханаан и Мекка',
      summary:'Логика в споре со звёздопоклонниками, спасение из пламени костра, великое испытание жертвоприношением и возведение стен Каабы.',
      story:['Юный Ибрахим (мир ему) разумными доводами доказал отцу и народу бессилие звёзд, луны и каменных идолов перед Вечным Творцом.','Разгневанный царь Нимрод велел бросить его в гигантский костёр, но по слову Аллаха огонь стал для него прохладой и миром.','Позже Всевышний испытал Ибрахима самым трудным повелением — готовностью принести в жертву долгожданного сына Исмаила, и когда оба проявили полную покорность, Аллах заменил жертву жертвенным животным, заложив традицию Курбан-байрама.','Вместе с Исмаилом Ибрахим заново возвёл основание Дома Аллаха — Каабы в Мекке — и вознёс молитву о ниспослании последнего пророка.'],
      lessons:['«Хасбуналлаху ва нималь-вакиль» («Достаточно нам Аллаха») превращает любой огонь испытаний в прохладу.','Истинное гостеприимство, мягкость сердца и готовность отдать ради Бога самое дорогое — путь Друга Аллаха.'] },
    tt:{ name:'Ибраһим', title:'Хәлилуллаһ — Пәйгамбәрләр атасы', nation:'Бабил, Кәнгань, Мәккә',
      summary:'Ут эченнән котылу, сабырлык сынавы һәм Исмәгыйль белән Кәгъбәне торгызу.',
      story:['Ибраһим галәйһиссәлам яшь чагыннан ук ялгыз хәлдә потларга каршы чыкты. Аллаһ аны уттан коткарды, ә Исмәгыйль белән Мәккәдә Кәгъбәне төзеделәр.'],
      lessons:['Аллаһка тулы тапшырылу (ислам) теләсә нинди утны сүндерә.'] },
    en:{ name:'Ibrahim (Abraham)', title:'Khalilullah — Friend of Allah', nation:'Babylon, Canaan & Makkah',
      summary:'Reasoning against idolatry, saved from the blazing fire, the ultimate test of sacrifice, and rebuilding the Kaaba.',
      story:['Ibrahim logically refuted the worship of idols and celestial bodies, survived the raging fire by Allah’s command, passed the test of sacrifice, and raised the foundations of the Kaaba with Ismail.'],
      lessons:['Complete trust in Allah turns even fiery trials into peace.','True devotion prioritizes the Creator above all worldly attachments.'] }
  },
  {
    id:7, ar:'لُوط عَلَيْهِ السَّلَام', ululAzm:false, surahs:[11,15,26,29],
    verse:{ ref:'26:169', ar:'رَبِّ نَجِّنِى وَأَهْلِى مِمَّا يَعْمَلُونَ',
      ru:'Господи! Спаси меня и мою семью от того, что они совершают.',
      tt:'Раббым! Мине һәм гаиләмне алар кылган явызлыктан коткар.',
      en:'My Lord, save me and my family from what they do.' },
    ru:{ name:'Лут', title:'Пророк нравственной чистоты', nation:'Селения Содома и Гоморры',
      summary:'Племянник Ибрахима, бесстрашно отстаивавший чистоту нравов и семейных устоев среди всеобщего разложения.',
      story:['Пророк Лут (мир ему) уверовал вместе с Ибрахимом и был направлен к жителям богатых городов, которые перешли все границы разврата, насилия и грабежа путников.','Когда жители прогнали его лишь за слова: «Будьте же чисты!», Аллах послал ангелов в облике прекрасных юношей, велев Луту вывести семью ночью перед рассветом.','На рассвете города были перевёрнуты и засыпаны камнями из обожжённой глины, став вечным предостережением против утраты стыдливости.'],
      lessons:['Нравственная чистота и стыдливость (хая) — опора здорового общества.','Даже оставаясь в одиночестве среди порока, верующий хранит верность заповедям Аллаха.'] },
    tt:{ name:'Лут', title:'Әхлакый сафлык пәйгамбәре', nation:'Садум шәһәрләре',
      summary:'Бозыклыкка каршы көрәш һәм мөэминнәрнең таң алдыннан котылуы.',
      story:['Лут галәйһиссәлам халкын гөнаһтан тыелырга өндәде, Аллаһ аны һәм гаиләсен җәзадан коткарды.'],
      lessons:['Оят һәм әхлак — җәмгыятьнең нигезе.'] },
    en:{ name:'Lut (Lot)', title:'Prophet of Moral Purity', nation:'People of Sodom',
      summary:'Nephew of Ibrahim who stood firm for human dignity and moral purity.',
      story:['Prophet Lut fearlessly warned his corrupt society against indecency and oppression until Allah rescued him and the believers before dawn.'],
      lessons:['Faithful believers preserve moral integrity even when society normalizes corruption.'] }
  },
  {
    id:8, ar:'إِسْمَاعِيل عَلَيْهِ السَّلَام', ululAzm:false, surahs:[2,14,19,37],
    verse:{ ref:'37:102', ar:'يَٰٓأَبَتِ ٱفْعَلْ مَا تُؤْمَرُ ۖ سَتَجِدُنِىٓ إِن شَآءَ ٱللَّهُ مِنَ ٱلصَّٰبِرِينَ',
      ru:'Отец мой! Сделай то, что тебе велено. Если Аллах пожелает, ты найдёшь меня среди терпеливых.',
      tt:'И әткәем! Сиңа ни боерылган булса, шуны эшлә. Аллаһ теләсә, мине сабырлардан табарсың.',
      en:'O my father, do as you are commanded. You will find me, if Allah wills, of the steadfast.' },
    ru:{ name:'Исмаил', title:'Верный обещанию и строитель Каабы', nation:'Мекка (долина Бекка)',
      summary:'Чудо источника Замзам под пяточками младенца, кроткое согласие с волей Аллаха и участие в строительстве Священной Каабы.',
      story:['В бесплодной долине Мекки младенец Исмаил и его мать Хаджар остались лишь с упованием на Аллаха — и за их терпение и бег матери между холмами Сафа и Марва под ногами ребёнка забил благословенный источник Замзам.','Повзрослев, Исмаил проявил поразительное почтение к отцу и покорность Аллаху в испытании жертвоприношением.','Позже он вместе с Ибрахимом возвёл стены Каабы и учил жителей Аравии молитве и закяту, став прародителем арабов и предком пророка Мухаммада ﷺ.'],
      lessons:['Там, где кажется бесплодная пустыня, искреннее упование рождает источник Замзам.','Почтительность к родителям и верность данному слову — признаки благородного сердца.'] },
    tt:{ name:'Исмәгыйль', title:'Вәгъдәсенә тугры һәм Кәгъбә төзүче', nation:'Мәккә',
      summary:'Зәмзәм чишмәсе могҗизасы, тирән сабырлык һәм Кәгъбә торгызу.',
      story:['Сабый Исмәгыйль белән анасы Һәҗәр өчен Зәмзәм чишмәсе ачылды. Ул үскәч әтисе Ибраһим белән Кәгъбәне төзеде.'],
      lessons:['Аллаһка тәвәккәл итүче өчен чүлдә дә бәрәкәт чишмәсе ачыла.'] },
    en:{ name:'Ismail (Ishmael)', title:'Keeper of Promise & Builder of the Kaaba', nation:'Makkah',
      summary:'Miracle of Zamzam well, extraordinary patience in submission, and raising the Kaaba alongside Ibrahim.',
      story:['Left in the barren valley of Makkah with Hajar, Ismail witnessed the miracle of Zamzam. Later he faithfully accepted Allah’s command and helped rebuild the Sacred House.'],
      lessons:['Allah opens springs of relief in the most barren trials for those who trust Him.'] }
  },
  {
    id:9, ar:'إِسْحَاق عَلَيْهِ السَّلَام', ululAzm:false, surahs:[11,19,21,37],
    verse:{ ref:'37:112', ar:'وَبَشَّرْنَٰهُ بِإِسْحَٰقَ نَبِيًّا مِّنَ ٱلصَّٰلِحِينَ',
      ru:'Мы обрадовали его вестью об Исхаке — пророке из числа праведников.',
      tt:'Һәм Без аңа изгеләрдән булачак пәйгамбәр Исхак турында сөенеч хәбәр бирдек.',
      en:'And We gave him good tidings of Ishaq, a prophet from among the righteous.' },
    ru:{ name:'Исхак', title:'Благая весть для старых родителей', nation:'Земля Шам (Ханаан)',
      summary:'Дарованный по милости Аллаха уже в преклонные годы Ибрахима и Сары, благословенный праведный пророк и отец пророка Якуба.',
      story:['Ангелы принесли Саре и престарелому Ибрахиму удивительную благую весть о рождении Исхака и внука Якуба, показав, что для воли Всевышнего нет ничего невозможного.','В Коране Аллах назвал Исхака и Якуба имамами, ведущими по прямому пути, наделив их мудростью, любовью к добру, молитве и закяту.'],
      lessons:['Никогда не отчаивайтесь в милости Аллаха, какими бы невозможными ни казались обстоятельства.','Праведное потомство и преемственность веры — великое благо.'] },
    tt:{ name:'Исхак', title:'Олы яшьтә бүләк ителгән пәйгамбәр', nation:'Шәм җире',
      summary:'Ибраһим белән Сараның олы яшендә туган сөенечле улы, Якуб пәйгамбәрнең атасы.',
      story:['Аллаһ олы яшьтәге Ибраһим белән Сарага изге пәйгамбәр Исхакны бүләк итте.'],
      lessons:['Аллаһның кодрәтенә чик юк — беркайчан да өмет өзмәгез.'] },
    en:{ name:'Ishaq (Isaac)', title:'Blessed Gift in Old Age', nation:'Canaan',
      summary:'A miraculous glad tiding to elderly Ibrahim and Sarah, guiding people to righteous deeds.',
      story:['Born as a miracle in old age, Ishaq continued the legacy of pure monotheism and was blessed with prophet-descendants including Yaqub.'],
      lessons:['Nothing is impossible for Allah; never despair of His grace.'] }
  },
  {
    id:10, ar:'يَعْقُوب عَلَيْهِ السَّلَام', ululAzm:false, surahs:[2,12,19,21],
    verse:{ ref:'12:86', ar:'إِنَّمَآ أَشْكُوا۟ بَثِّى وَحُزْنِىٓ إِلَى ٱللَّهِ',
      ru:'Я жалуюсь на свою скорбь и печаль только Аллаху!',
      tt:'Мин кайгымны һәм хәсрәтемне бары тик Аллаһка гына сөйлим!',
      en:'I only complain of my suffering and my grief to Allah.' },
    ru:{ name:'Якуб (Исраиль)', title:'Образец прекрасного терпения и надежды', nation:'Ханаан и Египет',
      summary:'Долгие годы разлуки с любимым сыном Юсуфом, ослепшие от слёз глаза, но непоколебимое упование на воссоединение от Аллаха.',
      story:['Потеряв Юсуфа и затем Вениамина, пророк Якуб (мир ему) переживал глубочайшую отцовскую боль, однако не произнёс ни слова ропота против Творца, выбрав «прекрасное терпение» (сабрун джамиль).','Он говорил сыновьям: «Идите и разузнайте о Юсуфе и его брате и не отчаивайтесь в милости Аллаха, ибо в милости Аллаха отчаиваются только люди неверующие».','И в награду за верность и надежду к нему вернулись и зрение, и семья, объединившись в Египте.'],
      lessons:['Прекрасное терпение (сабрун джамиль) — жаловаться на свою боль Творцу, а не роптать людям.','Отчаяние чуждо сердцу верующего: за долгой разлукой Аллах посылает утешение.'] },
    tt:{ name:'Якуб', title:'Күркәм сабырлык үрнәге', nation:'Кәнгань',
      summary:'Юсыф белән аерылу хәсрәтендә дә Аллаһтан өмет өзмәгән пәйгамбәр.',
      story:['Улы Юсыфны югалтып кайгыдан күзләре сукырайса да, Якуб бары Аллаһка гына сыенды һәм соңыннан гаиләсе белән кавышты.'],
      lessons:['Иң авыр хәсрәттә дә өметне бары Аллаһка баглау зарур.'] },
    en:{ name:'Yaqub (Jacob)', title:'Model of Beautiful Patience', nation:'Canaan',
      summary:'Enduring years of grief over Yusuf with unwavering hope in Allah’s mercy.',
      story:['Despite losing his beloved sons and going blind from grief, Yaqub complained only to Allah and forbade his sons from despairing before a joyous reunion.'],
      lessons:['Complain of your sorrow to Allah alone, and never lose hope in His mercy.'] }
  },
  {
    id:11, ar:'يُوسُف عَلَيْهِ السَّلَام', ululAzm:false, surahs:[12],
    verse:{ ref:'12:90', ar:'إِنَّهُۥ مَن يَتَّقِ وَيَصْبِرْ فَإِنَّ ٱللَّهَ لَا يُضِيعُ أَجْرَ ٱلْمُحْسِنِينَ',
      ru:'Воистину, кто боится Аллаха и терпит, тому Аллах не погубит награду творящих добро.',
      tt:'Чыннан да, кем Аллаһтан курка һәм сабыр итә, Аллаһ изгелек кылучыларның әҗерен югалтмас.',
      en:'Indeed, he who fears Allah and is patient, then indeed, Allah does not allow to be lost the reward of those who do good.' },
    ru:{ name:'Юсуф', title:'«Прекраснейший из рассказов» Корана', nation:'Ханаан и Древний Египет',
      summary:'Из тёмного колодца и рабства, через несправедливую темницу — к милосердию, мудрому управлению страной и великодушному прощению братьев.',
      story:['Зависть родных братьев привела маленького Юсуфа на дно колодца, откуда караван продал его в рабство в Египте.','Отвергнув греховный соблазн словами «Прибегаю к Аллаху!», он выбрал несправедливую тюрьму вместо измены чести, где проявил дар толкования снов и призывал заключённых к единобожию.','Когда страна столкнулась с семью голодными годами, царь освободил честного и мудрого Юсуфа, доверив ему казну и спасение людей от голода.','Встретив своих братьев, когда вся власть была в его руках, Юсуф не стал мстить, а простил их: «Сегодня нет у вас упрёка! Да простит вас Аллах».'],
      lessons:['Чистота совести (таква) и терпение выводят даже из глубокого колодца и темницы на вершину чести.','Истинное величие победителя проявляется в великодушном прощении, когда есть власть отомстить.'] },
    tt:{ name:'Юсыф', title:'Коръәндәге иң гүзәл кыйсса', nation:'Мисер',
      summary:'Кое төбеннән һәм зинданнан гыйффәт, сабырлык аша югары дәрәҗәгә ирешү.',
      story:['Туганнарының хөседлеге аркасында коега ташланган Юсыф сабырлык һәм тәкъвалык белән Мисыр хәзинәсе башлыгы булып, абыйларын гафу итте.'],
      lessons:['Сабырлык һәм намус саклау ахыр чиктә җиңүгә китерә.'] },
    en:{ name:'Yusuf (Joseph)', title:'The Best of Stories', nation:'Canaan & Egypt',
      summary:'From betrayal and a dark well, through unjust imprisonment and chastity, to leadership and forgiving his brothers.',
      story:['Thrown into a well out of envy and sold into slavery, Yusuf chose prison over sin, earned freedom through wisdom and integrity, saved Egypt from famine, and forgave his brothers wholeheartedly.'],
      lessons:['Chastity, taqwa, and patience turn every apparent setback into Allah’s hidden elevation.'] }
  },
  {
    id:12, ar:'أَيُّوب عَلَيْهِ السَّلَام', ululAzm:false, surahs:[21,38],
    verse:{ ref:'21:83', ar:'أَنِّى مَسَّنِىَ ٱلضُّرُّ وَأَنتَ أَرْحَمُ ٱلرَّٰحِمِينَ',
      ru:'Воистину, меня коснулось зло, а ведь Ты — Милосерднейший из милосердных.',
      tt:'Миңа бәла кагылды, ә Син — мәрхәмәтлеләрнең иң Мәрхәмәтлесе.',
      en:'Indeed, adversity has touched me, and You are the Most Merciful of the merciful.' },
    ru:{ name:'Айюб', title:'Символ непоколебимого терпения в болезни', nation:'Область Хауран (Шам)',
      summary:'Утрата имущества, детей и здоровья на долгие годы — и кроткая благодарность без единого слова обиды на Судьбу.',
      story:['Богатый и щедрый пророк Айюб (мир ему) лишился своего достатка, всех детей и поразился тяжёлой болезнью, от которой многие отвернулись, кроме верной и заботливой жены.','Семь или восемнадцать лет он терпел недуг с поминанием Аллаха на устах, не теряя благодарности за прошлые годы благополучия.','Его короткая деликатная мольба («Меня коснулась беда, а Ты — Милосерднейший») получила немедленный ответ: Аллах велел ударить ногой о землю — забил прохладный целебный источник, вернув ему здоровье, семью и достаток вдвойне.'],
      lessons:['В благополучии помни о Создателе, а в болезни не теряй надежды и деликатности в мольбе.','Верность близких и терпение всегда вознаграждаются сторицей.'] },
    tt:{ name:'Әюп', title:'Сабырлык символы', nation:'Шәм',
      summary:'Мал, балалар һәм сәламәтлек сынауларында Аллаһка тугрылык.',
      story:['Озак еллар авыру белән сыналса да, Әюп пәйгамбәр сабыр итте. Аллаһ аңа шифа чишмәсе биреп, сәламәтлеген һәм нигъмәтләрен икеләтә кайтарды.'],
      lessons:['Сынау вакытында сабырлык һәм дога шифа китерә.'] },
    en:{ name:'Ayyub (Job)', title:'Symbol of Unshakeable Patience', nation:'Hauran',
      summary:'Enduring loss of wealth, family, and health for years with gentle dignity and gratitude.',
      story:['Tested with severe illness and loss, Ayyub turned gently to Allah without complaint, and Allah gave him a healing spring and restored his family and blessings twofold.'],
      lessons:['Dignified patience during prolonged hardship ends in abundant renewal.'] }
  },
  {
    id:13, ar:'شُعَيْب عَلَيْهِ السَّلَام', ululAzm:false, surahs:[7,11,26],
    verse:{ ref:'11:88', ar:'إِنْ أُرِيدُ إِلَّا ٱلْإِصْلَٰحَ مَا ٱسْتَطَعْتُ ۚ وَمَا تَوْفِيقِىٓ إِلَّا بِٱللَّهِ',
      ru:'Я хочу лишь исправить всё, что в моих силах. А успех мой — только от Аллаха.',
      tt:'Мин булдыра алганча төзәтергә генә телим. Уңышым — бары тик Аллаһтан гына.',
      en:'I only intend reform as much as I am able. And my success is not but through Allah.' },
    ru:{ name:'Шуайб', title:'Оратор пророков и борец за честную торговлю', nation:'Мадьян (люди Зарослей)',
      summary:'Красноречивый призыв совмещать молитву и поклонение с безупречной честностью на весах и в сделках.',
      story:['Жители богатого торгового города Мадьян поклонялись идолам и обманывали покупателей: себе отмеривали с избытком, а людям недовешивали.','Шуайб (мир ему), получивший за силу и красоту речи прозвище «Хат̣иб аль-Анбия» (Оратор пророков), объяснял, что вера неразрывно связана с честностью в экономике и делах.','Упрямая верхушка отказалась от покаяния, и народ постигло наказание с неба, тогда как Шуайб впоследствии стал тестем пророка Мусы (мир ему).'],
      lessons:['Намаз без честности в работе, весах и деньгах неполноценен — вера должна проявляться в делах.','Истинный реформатор полагается не на самонадеянность, а на помощь (тауфик) Аллаха.'] },
    tt:{ name:'Шөгәеп', title:'Сәүдәдә гаделлек пәйгамбәре', nation:'Мәдъян',
      summary:'Үлчәүдә гаделлеккә һәм чиста тәүхидкә чакыру.',
      story:['Мәдъян халкын сәүдәдә алдамаска һәм бер Аллаһка гыйбадәт итәргә өндәде.'],
      lessons:['Иман белән эштәге намус аерылгысыз.'] },
    en:{ name:'Shuaib', title:'The Orator of the Prophets', nation:'People of Madyan',
      summary:'Uniting pure worship with absolute honesty in trade, weights, and economic justice.',
      story:['Called the eloquent Orator of the Prophets, Shuaib urged Madyan to stop cheating in measures and turn back to Allah, reminding them that true reform seeks Allah’s help alone.'],
      lessons:['Faith requires integrity in business and fairness in every transaction.'] }
  },
  {
    id:14, ar:'مُوسَىٰ عَلَيْهِ السَّلَام', ululAzm:true, surahs:[20,28,7,26],
    verse:{ ref:'26:62', ar:'قَالَ كَلَّآ ۖ إِنَّ مَعِىَ رَبِّى سَيَهْدِينِ',
      ru:'Он сказал: «О нет! Со мной — мой Господь, и Он укажет мне прямой путь».',
      tt:'Ул әйтте: «Юк! Минем белән Раббым бар, Ул миңа юл күрсәтәчәк».',
      en:'He said, "No! Indeed, with me is my Lord; He will guide me."' },
    ru:{ name:'Муса', title:'Калимуллах — Собеседник Аллаха, чаще всех упомянутый в Коране', nation:'Египет и Сыны Исраиль',
      summary:'Чудесное спасение младенца в корзине по водам Нила, беседа у священного огня горы Тур, победа над чарами Фараона, расступившееся море и ниспослание Торы.',
      story:['Чтобы спасти новорождённого от резни Фараона, мать доверила младенца Мусу водам Нила — и Аллах устроил так, что он вырос во дворце самого врага на руках своей родной матери!','Заступившись за слабого, Муса провёл десятилетие в Мадьяне у пророка Шуайба, а на обратном пути у горы Тур услышал прямое обращение Господа миров и получил знамения посоха и сияющей руки.','Вооружённый верой, он смело вышел перед тираном Фараоном. Когда армия тирана прижала верующих к самому морю и люди отчаялись, Муса произнёс великие слова уверенности: «Со мной — мой Господь!» — и море расступилось перед ними.','На горе Тур Муса получил Скрижали Торы и провёл свой народ через пустыню, оставаясь самым часто упоминаемым в Коране пророком как живой урок мужества и борьбы с тиранией.'],
      lessons:['Когда позади враг, а впереди море — сердце верующего спасают слова: «Со мной — мой Господь!».','Помощь угнетённым и защита правды требуют мужества и мягкого слова одновременно.'] },
    tt:{ name:'Муса', title:'Кәлимуллаһ — Үлүл-Газм пәйгамбәре', nation:'Мисыр һәм Исраил уллары',
      summary:'Нил елгасында саклану, Тур тавында сөйләшү, Фиргавенне җиңү һәм диңгезнең аерылуы.',
      story:['Фиргавен гаскәре куып диңгез ярына китереп кысрыклагач, Муса «Минем белән Раббым!» диде һәм Аллаһ диңгезне икегә аерды.'],
      lessons:['Иң авыр чиктә дә Аллаһның ярдәменә шикләнмәү җиңү китерә.'] },
    en:{ name:'Musa (Moses)', title:'Kalimullah — Most Mentioned Prophet in the Quran', nation:'Egypt & Children of Israel',
      summary:'Saved as an infant in Pharaoh’s palace, spoken to directly at Mount Tur, confronting tyranny, and parting the sea.',
      story:['Protected in the Nile as an infant, Musa received revelation at Mount Tur, confronted Pharaoh with clear signs, and when trapped at the sea declared: "Indeed, with me is my Lord; He will guide me."'],
      lessons:['Unshakeable certainty in Allah opens a path even across the sea.'] }
  },
  {
    id:15, ar:'هَارُون عَلَيْهِ السَّلَام', ululAzm:false, surahs:[19,20,28],
    verse:{ ref:'20:29-30', ar:'وَٱجْعَل لِّى وَزِيرًا مِّنْ أَهْلِى ۝ هَٰرُونَ أَخِى',
      ru:'Назначь мне помощника из моей семьи — брата моего Харуна.',
      tt:'Гаиләмнән миңа ярдәмче бир — абыем Һарунны.',
      en:'And appoint for me a helper from my family — Harun, my brother.' },
    ru:{ name:'Харун', title:'Верный брат и красноречивый помощник', nation:'Сыны Исраиль',
      summary:'Разделивший тяжёлую миссию с Мусой перед лицом Фараона — символ братской поддержки и мягкосердечия ради сохранения единства уммы.',
      story:['По молитве Мусы Всевышний сделал его старшего брата Харуна (мир ему) пророком и соратником, отметив его спокойный нрав и ясную речь.','Пока Муса уходил на гору Тур, Харун оберегал общину от смуты, стараясь не допустить кровопролития и раскола до возвращения брата.'],
      lessons:['Искренняя братская поддержка в благих делах — великий дар и опора.','В служении религии ценны как твёрдость, так и мудрость и мягкость.'] },
    tt:{ name:'Һарун', title:'Тугры туган һәм ярдәмче пәйгамбәр', nation:'Исраил уллары',
      summary:'Мусага Фиргавен каршында ярдәм итүче туганлык үрнәге.',
      story:['Мусаның догасы буенча Аллаһ абыйсы Һарунга пәйгамбәрлек бирде, алар бергә халыкны җитәкләде.'],
      lessons:['Изге эштә туганнарның таянычы — зур нигъмәт.'] },
    en:{ name:'Harun (Aaron)', title:'Loyal Brother & Co-Prophet with Musa', nation:'Children of Israel',
      summary:'Appointed by Allah at Musa’s prayer to support him with eloquence, gentleness, and brotherhood.',
      story:['Selected as Musa’s partner before Pharaoh, Harun prioritized community unity and gentle persuasion during Musa’s absence at Mount Tur.'],
      lessons:['Brotherhood and mutual support strengthen righteous missions.'] }
  },
  {
    id:16, ar:'ذُو ٱلْكِفْل عَلَيْهِ السَّلَام', ululAzm:false, surahs:[21,38],
    verse:{ ref:'21:85', ar:'وَإِسْمَٰعِيلَ وَإِدْرِيسَ وَذَا ٱلْكِفْلِ ۖ كُلٌّ مِّنَ ٱلصَّٰبِرِينَ',
      ru:'И Исмаила, Идриса и Зуль-Кифля — все они были из числа терпеливых.',
      tt:'Исмәгыйльне, Идрисне һәм Зөлкифелне искә ал — алар барысы да сабырлардан иде.',
      en:'And Ismail and Idris and Dhul-Kifl; all were of the patient.' },
    ru:{ name:'Зуль-Кифль', title:'«Взявший на себя обязательство» — праведный судья', nation:'Сыны Исраиль',
      summary:'Пророк, безупречно исполнивший взятый на себя обет: судить людей по справедливости, соблюдать ночную молитву и не гневаться.',
      story:['Имя «Зуль-Кифль» означает «взявший на себя ответственность». По преданию, он вызвался продолжить праведное руководство народом на строгих условиях — молиться по ночам, поститься днём и не поддаваться гневу при разборе тяжб.','Несмотря на все козни шайтана, пытавшегося вывести его из себя в самый неподходящий момент, Зуль-Кифль сдержал слово, за что Аллах воспел его среди терпеливых и праведников Корана.'],
      lessons:['Контроль над гневом и верность слову даже в мелочах возводят человека в ранг избранных.','Ответственность руководителя — испытание характера и справедливости.'] },
    tt:{ name:'Зөлкифел', title:'Сабырлык һәм гаделлек пәйгамбәре', nation:'Исраил уллары',
      summary:'Ачуны тыю, гадел хөкем итү һәм биргән сүзен үтәү үрнәге.',
      story:['Зөлкифел галәйһиссәлам төнлә гыйбадәт итәргә, көндез ураза тотарга һәм ачуланмаска ант итеп, сүзендә нык торды.'],
      lessons:['Ачуны җиңә белү — зур сабырлык билгесе.'] },
    en:{ name:'Dhul-Kifl', title:'Keeper of Covenant & Patient Judge', nation:'Children of Israel',
      summary:'Renowned in the Quran among the patient and righteous for upholding justice and mastering anger.',
      story:['True to his title "He of the Covenant", Dhul-Kifl judged fairly among his people by day, prayed by night, and never gave in to anger.'],
      lessons:['Self-restraint against anger and keeping one’s word reflect deep piety.'] }
  },
  {
    id:17, ar:'دَاوُود عَلَيْهِ السَّلَام', ululAzm:false, surahs:[21,34,38],
    verse:{ ref:'38:26', ar:'يَٰدَاوُۥدُ إِنَّا جَعَلْنَٰكَ خَلِيفَةً فِى ٱلْأَرْضِ فَٱحْكُم بَيْنَ ٱلنَّاسِ بِٱلْحَقِّ',
      ru:'О Дауд! Мы сделали тебя наместником на земле. Суди же людей по истине и не следуй страстям.',
      tt:'И Давыт! Без сине җирдә хәлифә кылдык. Кешеләр арасында хаклык белән хөкем ит.',
      en:'O Dawud, indeed We have made you a successor upon the earth, so judge between the people in truth.' },
    ru:{ name:'Дауд', title:'Пророк-царь, Забур и честный труд', nation:'Иерусалим и Сыны Исраиль',
      summary:'Победа юного Дауда над великаном Джалутом, Псалтирь (Забур), послушное железо в руках и привычка есть только заработанное собственным трудом.',
      story:['Будучи юным воином в армии Талута, Дауд бесстрашно сразился с грозным Джалутом (Голиафом) и победил с помощью Аллаха.','Аллах даровал ему царство, мудрость, Писание Забур и дивный голос: горы и птицы вторили ему в восхвалении Творца, а железо становилось мягким в его руках для ковки кольчуг.','Несмотря на царский престол, Дауд ел только то, что зарабатывал своими руками, постился через день и проводил треть каждой ночи в молитве.'],
      lessons:['Лучшая пища — заработанная честным трудом своих рук, независимо от статуса человека.','Власть и красота даны не для гордыни, а для справедливого служения и прославления Аллаха.'] },
    tt:{ name:'Давыт', title:'Патша-пәйгамбәр һәм Зәбур', nation:'Иерусалим',
      summary:'Хак хөкем, Зәбур укуы һәм үз кулы белән хезмәт итеп көн күрү.',
      story:['Давыт галәйһиссәлам патша булса да, тимерчелек белән шөгыльләнеп, үз хезмәте белән тукланган һәм көн аралаш ураза тоткан.'],
      lessons:['Иң хәерле ризык — үз кулың белән тапкан хәләл ризык.'] },
    en:{ name:'Dawud (David)', title:'Prophet-King & the Psalms (Zabur)', nation:'Jerusalem',
      summary:'Defeating Jalut in youth, receiving the Zabur, softening iron, and earning his living by his own hands.',
      story:['Given kingship, wisdom, and the Zabur, Dawud praised Allah in harmony with the mountains and birds, fashioned armor with his own hands to eat from his own labor, and fasted every other day.'],
      lessons:['Honor lies in fair leadership and earning an honest living through your own work.'] }
  },
  {
    id:18, ar:'سُلَيْمَان عَلَيْهِ السَّلَام', ululAzm:false, surahs:[21,27,34,38],
    verse:{ ref:'27:19', ar:'رَبِّ أَوْزِعْنِىٓ أَنْ أَشْكُرَ نِعْمَتَكَ ٱلَّتِىٓ أَنْعَمْتَ عَلَىَّ وَعَلَىٰ وَٰلِدَىَّ',
      ru:'Господи! Внуши мне благодарность за Твои милости, которыми Ты облагодетельствовал меня и моих родителей.',
      tt:'Раббым! Миңа һәм ата-анама биргән нигъмәтләреңә шөкер итәргә илһам бир.',
      en:'My Lord, enable me to be grateful for Your favor which You have bestowed upon me and upon my parents.' },
    ru:{ name:'Сулейман', title:'Мудрейший правитель ветров, джиннов и языка птиц', nation:'Иерусалим и Саба',
      summary:'Небывалое в истории царство, знание речи муравьёв и птиц, возведение Иерусалимского храма и обращение царицы Савской к единобожию.',
      story:['Наследовав Дауду мудрость и царство, Сулейман (мир ему) получил от Аллаха власть над ветрами, джиннами и понимание языка птиц и животных.','Услышав предупреждение крохотного муравья своей колонии перед проходом армии, царь Сулейман улыбнулся и вознёс знаменитую молитву благодарности: «Это — из милости моего Господа, чтобы испытать меня, благодарен ли я или неблагодарен».','Призвав мудрым посланием царицу Сабы (Билкис), он привёл целое царство к покорности единому Господу миров без пролития крови.'],
      lessons:['Чем выше успех и возможности — тем глубже должна быть благодарность Аллаху.','Забота даже о самом малом творении (муравье) — признак истинного величия души.'] },
    tt:{ name:'Сөләйман', title:'Хикмәт һәм шөкер падишаһы', nation:'Иерусалим',
      summary:'Кошлар һәм кырмыскалар телен аңлау, Сәбә патшабикәсен тәүхидкә китерү.',
      story:['Җилләр һәм җеннәр буйсынган падишаһ булса да, Сөләйман кечкенә кырмыска сүзен ишетеп елмайды һәм Аллаһка шөкер догасы кылды.'],
      lessons:['Байлык һәм дәрәҗә — шөкер итү өчен сынау.'] },
    en:{ name:'Sulaiman (Solomon)', title:'Prophet of Unmatched Wisdom & Gratitude', nation:'Jerusalem',
      summary:'Commanding the wind, understanding birds and ants, and guiding the Queen of Sheba to monotheism.',
      story:['Despite wielding a kingdom unmatched in history, Sulaiman smiled at an ant’s warning and thanked Allah, reminding himself that greatness is a test of gratitude.'],
      lessons:['True power humbles the believer into deeper gratitude toward Allah.'] }
  },
  {
    id:19, ar:'إِلْيَاس عَلَيْهِ السَّلَام', ululAzm:false, surahs:[6,37],
    verse:{ ref:'37:125-126', ar:'أَتَدْعُونَ بَعْلًا وَتَذَرُونَ أَحْسَنَ ٱلْخَٰلِقِينَ ۝ ٱللَّهَ رَبَّكُمْ وَرَبَّ ءَابَآئِكُمُ ٱلْأَوَّلِينَ',
      ru:'Неужели вы взываете к Баалу и оставляете Наилучшего из творцов — Аллаха, вашего Господа?',
      tt:'Ничек сез Багъл потына ялварып, иң гүзәл Яратучы Аллаһны ташлыйсыз?',
      en:'Do you call upon Ba\'l and leave the best of creators — Allah, your Lord?' },
    ru:{ name:'Ильяс', title:'Бесстрашный борец с поклонением Ваалу', nation:'Баальбек (Левант)',
      summary:'Твёрдое слово против культа идола Баала среди правителей и народа, вознаграждённое благой славой в веках.',
      story:['Пророк Ильяс (мир ему) был послан к потомкам Исраиля в районе Баальбека, когда правители насаждали поклонение каменному идолу Баалу.','Ильяс призывал сограждан одуматься и вернуться к Господу их праотцев, не боясь преследований и изгнания.','В Коране Всевышний особо приветствовал его: «Мир Ильясину! Воистину, так Мы воздаём творящим добро».'],
      lessons:['Не страшитесь говорить правду даже тогда, когда мода или власть навязывают ложь.','Искренность перед Аллахом оставляет светлую память во всех поколениях.'] },
    tt:{ name:'Ильяс', title:'Бәгъл потына каршы торучы', nation:'Бәгълбәк',
      summary:'Хак сүзне курыкмыйча җиткерүче пәйгамбәр.',
      story:['Ильяс галәйһиссәлам хакимияттә потларга табыну көчәйгәндә дә бер Аллаһка чакырды.'],
      lessons:['Дөреслекне яклау өчен кыюлык кирәк.'] },
    en:{ name:'Ilyas (Elijah)', title:'Defender of Pure Monotheism', nation:'Baalbek',
      summary:'Confronting the widespread worship of Ba\'l with courage and steadfast devotion.',
      story:['Ilyas challenged both rulers and populace to abandon the idol Ba\'l and return to the Creator, earning Allah’s eternal salutation of peace.'],
      lessons:['Stand firm for Allah’s truth even when falsehood is institutionalized.'] }
  },
  {
    id:20, ar:'ٱلْيَسَع عَلَيْهِ السَّلَام', ululAzm:false, surahs:[6,38],
    verse:{ ref:'38:48', ar:'وَٱذْكُرْ إِسْمَٰعِيلَ وَٱلْيَسَعَ وَذَا ٱلْكِفْلِ ۖ وَكُلٌّ مِّنَ ٱلْأَخْيَارِ',
      ru:'Помяни Исмаила, Аль-Яса и Зуль-Кифля — все они из числа наилучших.',
      tt:'Исмәгыйльне, Әлъясәгны һәм Зөлкифелне искә ал — алар барысы да иң яхшылардан.',
      en:'And remember Ismail, Al-Yasa, and Dhul-Kifl, and all are among the outstanding.' },
    ru:{ name:'Аль-Яса', title:'Преемник Ильяса среди избранных', nation:'Сыны Исраиль',
      summary:'Благородный ученик и преемник Ильяса, бережно сохранивший свет Откровения и справедливости после ухода учителя.',
      story:['Пророк Аль-Яса (мир ему) перенял дело Ильяса (мир ему), продолжив наставлять народ Исраиля по Книге Завета и удерживать людей от возврата к идолам.','Всевышний в Коране удостоил его двух великих похвал: включил в число превознесённых над мирами и назвал среди «наилучших» рабов.'],
      lessons:['Сохранять и бережно передавать полученное от наставников благо — великое служение.'] },
    tt:{ name:'Әлъясәг', title:'Ильяс пәйгамбәрнең дәвамчысы', nation:'Исраил уллары',
      summary:'Устазы Ильяс юлын дәвам иткән иң изге пәйгамбәрләрнең берсе.',
      story:['Ильяс пәйгамбәрдән соң халыкны туры юлда тотуны дәвам итте.'],
      lessons:['Изге мирасны саклау һәм дәвам итү — зур хезмәт.'] },
    en:{ name:'Al-Yasa (Elisha)', title:'Successor of Ilyas Among the Best', nation:'Children of Israel',
      summary:'Faithfully carrying forward the prophetic guidance of Ilyas and honored among Allah’s outstanding servants.',
      story:['Al-Yasa succeeded Ilyas, guiding his people firmly upon revelation and earning praise in the Quran among the finest of mankind.'],
      lessons:['Preserving and continuing righteous guidance across generations is deeply valued.'] }
  },
  {
    id:21, ar:'يُونُس عَلَيْهِ السَّلَام', ululAzm:false, surahs:[10,21,37,68],
    verse:{ ref:'21:87', ar:'لَّآ إِلَٰهَ إِلَّآ أَنتَ سُبْحَٰنَكَ إِنِّى كُنتُ مِنَ ٱلظَّٰلِمِينَ',
      ru:'Нет божества, достойного поклонения, кроме Тебя! Пречист Ты! Воистину, я был одним из несправедливых.',
      tt:'Синнән башка илаһ юк, Син пакьсең! Чыннан да, мин залимнәрдән булдым.',
      en:'There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers.' },
    ru:{ name:'Юнус', title:'Сахибуль-Хут — молитва из трёх мраков', nation:'Ниневия (Ассирия)',
      summary:'Преждевременный уход от неверующих жителей Ниневии, три мрака во чреве кита, покаяние целого города из 100 тысяч человек и спасительный тасбих.',
      story:['Разгневавшись на упрямство жителей огромной Ниневии, Юнус (мир ему) ушёл из города, не дождавшись дозволения Аллаха, и сел на корабль.','Когда корабль настигла буря, жребий трижды указал на Юнуса. В темноте океанской ночи и внутри огромного кита, окружённый тремя мраками, он воззвал с великим признанием: «Нет божества кроме Тебя, Пречист Ты, воистину я был из числа несправедливых!».','Аллах услышал его, выбросил на берег и вырастил над ним укрывшее его тыквенное дерево. А тем временем жители Ниневии в последний миг искренне раскаялись — и более ста тысяч человек были прощены и спасены!'],
      lessons:['Мольба Юнуса «Ля иляха илля Анта…» — ключ избавления из любой безысходности.','Никогда не бросайте начатое ради Аллаха дело раньше времени и не отчаивайтесь в людях.'] },
    tt:{ name:'Юныс', title:'Кит эченнән котылу догасы', nation:'Ниневия',
      summary:'Өч караңгылыкта кылган тәүбә догасы һәм 100 мең халыкның котылуы.',
      story:['Рөхсәтсез китеп диңгездә кит карынына эләккәч, Юныс тәсбих һәм тәүбә әйтте — Аллаһ аны коткарды, ә Ниневия халкы тәүбә итеп иман китерде.'],
      lessons:['Юныс догасы һәрбер авыр хәлдән чыгу ачкычы.'] },
    en:{ name:'Yunus (Jonah)', title:'Caller from the Three Darknesses', nation:'Nineveh',
      summary:'Leaving without divine permission, calling out to Allah from inside the whale, and the rare repentance of 100,000+ people.',
      story:['Swallowed by a great fish after leaving Nineveh prematurely, Yunus turned to Allah in the famous supplication (Quran 21:87), was rescued, and returned to see over 100,000 people repent.'],
      lessons:['The supplication of Yunus opens doors of relief from the darkest despair.'] }
  },
  {
    id:22, ar:'زَكَرِيَّا عَلَيْهِ السَّلَام', ululAzm:false, surahs:[3,19,21],
    verse:{ ref:'19:4', ar:'وَلَمْ أَكُنۢ بِدُعَآئِكَ رَبِّ شَقِيًّا',
      ru:'Господи! Я никогда не был несчастен, обращаясь к Тебе с мольбой.',
      tt:'Раббым! Сиңа дога кылганда мин беркайчан да бәхетсез булмадым.',
      en:'And never have I been in my supplication to You, my Lord, unhappy.' },
    ru:{ name:'Закария', title:'Опекун Марьям и тайна тихой мольбы', nation:'Иерусалим (Бейт аль-Макдис)',
      summary:'Искренняя тихая мольба седовласого старца о праведном наследнике, услышанная прямо в михрабе храма.',
      story:['Праведный священник Закария (мир ему) опекал юную Марьям в святилище. Видя, как Всевышний чудесным образом посылает ей несезонные плоды, он воспрянул надеждой.','Когда голова уже покрылась сединой и кости ослабли, Закария тайно взмолился в михрабе о даровании праведного сына-продолжателя веры.','Не успел он выйти от алтаря, как ангелы возвестили ему весть о рождении сына Яхьи, чистого и благочестивого с ранних лет.'],
      lessons:['Не смотрите на возраст и статистику — взывайте к Дающему надежду в тишине ночи.','Просите не просто детей и благ, а чтобы они были праведными и угодными Аллаху.'] },
    tt:{ name:'Зәкәрия', title:'Ихлас яшерен дога пәйгамбәре', nation:'Иерусалим',
      summary:'Мәрьямнең тәрбиячесе һәм олы яшьтә дога аша Яхъяны бүләк ителүе.',
      story:['Олыгайган чагында Зәкәрия михрабта яшерен дога кылды һәм Аллаһ аңа изге пәйгамбәр Яхъяны бирде.'],
      lessons:['Аллаһка яшерен ихлас дога беркайчан да бушка китми.'] },
    en:{ name:'Zakariya (Zechariah)', title:'Guardian of Maryam & the Whispered Prayer', nation:'Jerusalem',
      summary:'Witnessing Allah’s miracle for Maryam and making a quiet, heartfelt prayer in old age answered with Yahya.',
      story:['Inspired by the unseasonal sustenance Allah provided to Maryam in her sanctuary, elderly Zakariya whispered a tender prayer for a righteous heir and was gifted Prophet Yahya.'],
      lessons:['Heartfelt du\'a whispered with certainty is answered beyond human limits.'] }
  },
  {
    id:23, ar:'يَحْيَىٰ عَلَيْهِ السَّلَام', ululAzm:false, surahs:[3,19],
    verse:{ ref:'19:12-13', ar:'يَٰيَحْيَىٰ خُذِ ٱلْكِتَٰبَ بِقُوَّةٍ ۖ وَءَاتَيْنَٰهُ ٱلْحُكْمَ صَبِيًّا',
      ru:'О Яхья! Крепко держись Писания! Мы даровали ему мудрость ещё в детстве.',
      tt:'И Яхъя! Китапка нык ябыш! Без аңа бала чагында ук хикмәт бирдек.',
      en:'O Yahya, take the Scripture with determination. And We gave him judgement while yet a boy.' },
    ru:{ name:'Яхья', title:'Юный мудрец, мягкость и стойкость за истину', nation:'Иудея (Палестина)',
      summary:'Сын Закарии, наделённый мудростью с детства, мягкостью сердца, почтительностью к родителям и отдавший жизнь за защиту Божьего Закона.',
      story:['Всевышний Сам назвал его именем Яхья и одарил удивительной рассудительностью ещё в детстве, велев крепко держаться Писания.','Его сердце было исполнено нежности, целомудрия и сострадания; он почитал престарелых родителей и был свободен от высокомерия.','Подобно Ильясу, он смело обличал несправедливость правителя и принял мученическую смерть, отказавшись одобрить беззаконие.'],
      lessons:['Молодость можно посвятить знанию, чистоте и мудрости — не нужно ждать старости, чтобы служить Истине.'] },
    tt:{ name:'Яхъя', title:'Яшь чагыннан хикмәтле пәйгамбәр', nation:'Фәләстыйн',
      summary:'Ата-анага хөрмәт, йомшак күңел һәм Хак өчен ныклык.',
      story:['Бала чагыннан ук Китапны нык тоткан Яхъя галәйһиссәлам чисталык һәм хаклык үрнәге булды.'],
      lessons:['Яшьлекне гыйлемгә һәм пакълеккә багышлау — зур бәхет.'] },
    en:{ name:'Yahya (John)', title:'Gifted With Wisdom in Youth', nation:'Palestine',
      summary:'Son of Zakariya, honored with wisdom as a child, compassion, devotion to parents, and martyrdom for truth.',
      story:['Granted scriptural wisdom in childhood, Yahya lived a life of purity, tenderness, and filial piety, steadfastly upholding Allah’s law before unjust rulers.'],
      lessons:['Youth is the finest season for holding firmly to scripture, purity, and courage.'] }
  },
  {
    id:24, ar:'عِيسَىٰ عَلَيْهِ السَّلَام', ululAzm:true, surahs:[3,5,19,61],
    verse:{ ref:'19:30', ar:'قَالَ إِنِّى عَبْدُ ٱللَّهِ ءَاتَىٰنِىَ ٱلْكِتَٰبَ وَجَعَلَنِى نَبِيًّا',
      ru:'Он сказал: «Воистину, я — раб Аллаха. Он даровал мне Писание и сделал меня пророком».',
      tt:'Ул әйтте: «Чыннан да, мин Аллаһның колы. Ул миңа Китап бирде һәм мине пәйгамбәр итте».',
      en:'He said, "Indeed, I am the servant of Allah. He has given me the Scripture and made me a prophet."' },
    ru:{ name:'Иса (аль-Масих)', title:'Улюль-Азм — Слово Аллаха и пророк Инджиля', nation:'Сыны Исраиль (Назарет, Иерусалим)',
      summary:'Чудесное рождение от непорочной Марьям, речь в колыбели в защиту матери, исцеление слепых и прокажённых с дозволения Аллаха, вознесение живым.',
      story:['По Слову Творца «Будь!» праведная Марьям родила Ису без земного отца — и когда люди осудили её, сам младенец из колыбели заговорил, защитив честь матери и объявив себя рабом и пророком Аллаха.','С дозволения Аллаха Иса совершал великие чудеса милосердия: оживлял птиц из глины, исцелял слепорождённых и прокажённых, возвещая людям Евангелие (Инджиль) любви, милости и чистоты сердца.','Он предсказал приход после себя посланника по имени Ахмад (Мухаммад ﷺ), а когда заговорщики решили его схватить, Аллах защитил Своего пророка и вознёс его к Себе.'],
      lessons:['Иса — один из величайших посланников и верный раб Единого Творца, образец аскетизма и милосердия.','Истинное почитание пророков — следование их чистому призыву к Единобожию и добрым делам.'] },
    tt:{ name:'Гайсә (Мәсих)', title:'Үлүл-Газм пәйгамбәре — Инҗил иясе', nation:'Фәләстыйн',
      summary:'Бишектән сөйләшү, дәвалау могҗизалары һәм саф тәүхид дәгъваты.',
      story:['Пакь Мәрьям анадан могҗизалы рәвештә туган Гайсә бишектән үк Аллаһ колы икәнен белдерде, авыруларны савыктырды һәм үзеннән соң Әхмәд пәйгамбәр киләчәген хәбәр итте.'],
      lessons:['Мәрхәмәтлелек, зөһед һәм бер Аллаһка коллык — Гайсә юлы.'] },
    en:{ name:'Isa (Jesus)', title:'Al-Masih — Prophet of the Gospel (Injil)', nation:'Palestine',
      summary:'Miraculous virgin birth, speaking from the cradle, healing miracles by Allah’s leave, and foretelling Ahmad ﷺ.',
      story:['Born miraculously to righteous Maryam, infant Isa spoke from the cradle declaring himself the servant of Allah. Granted the Injil, he healed the blind and leprous by Allah’s permission until Allah raised him unto Himself.'],
      lessons:['Compassion, humility, and devotion to the One God are at the heart of every prophet’s message.'] }
  },
  {
    id:25, ar:'مُحَمَّد ﷺ', ululAzm:true, surahs:[1,33,47,48,93,94,108,110],
    verse:{ ref:'21:107', ar:'وَمَآ أَرْسَلْنَٰكَ إِلَّا رَحْمَةً لِّلْعَٰلَمِينَ',
      ru:'Мы отправили тебя только в качестве милости для миров.',
      tt:'Без сине бары тик галәмнәр өчен рәхмәт итеп кенә җибәрдек.',
      en:'And We have not sent you, except as a mercy to the worlds.' },
    ru:{ name:'Мухаммад ﷺ', title:'Печать пророков — Милость для миров', nation:'Мекка, Медина и всё человечество',
      summary:'От сироты аль-Амина в пещере Хира, через годы терпения и Хиджру в Медину — к ниспосланию последнего Писания (Корана) и прощению Мекки.',
      story:['Рождённый сиротой в Мекке, Мухаммад ﷺ с юности носил прозвище аль-Амин («Заслуживающий доверия»). В сорок лет в пещере Хира ангел Джибриль принёс ему первые аяты Священного Корана: «Читай во имя Господа твоего…».','Тринадцать лет он терпеливо переносил бойкот, осмеяние и гонения в Мекке, потеряв верную супругу Хадиджу и защитника Абу Талиба, затем совершил переселение (Хиджру) в Медину, построив общество братства, милосердия и знания.','Через восемь лет армия мусульман мирно вступила в Мекку — и Пророк ﷺ, обладая полной властью над бывшими врагами, простил жителей словами Юсуфа: «Идите, вы свободны!». Его Сунна и Коран сохранились в первозданной чистоте как вечное руководство до Судного дня.'],
      lessons:['Истинная сила мусульманина — в благородстве нрава, правдивости, терпении и милосердии даже к врагам.','Чтение Корана, намаз и следование Сунне Мухаммада ﷺ соединяют умму с наследием всех 25 пророков.'] },
    tt:{ name:'Мөхәммәд ﷺ', title:'Пәйгамбәрләр мөһере — Галәмнәргә рәхмәт', nation:'Мәккә, Мәдинә һәм бөтен кешелек',
      summary:'Хира мәгарәсендә Коръән иңүе, Һиҗрәт, Мәккәнең гафу ителүе һәм Сөннәт нуры.',
      story:['Ятимлектә үскән Мөхәммәд ﷺ яшьтән үк «Әл-Әмин» (ышанычлы) исемен алды. 23 ел буе Коръән нуры белән кешелекне туры юлга чакырып, Мәккә алынганда дошманнарын да гафу итте.'],
      lessons:['Күркәм холык, мәрхәмәт һәм Коръәнгә тугрылык — пәйгамбәребез юлы.'] },
    en:{ name:'Muhammad ﷺ', title:'Seal of the Prophets — Mercy to the Worlds', nation:'Makkah, Madinah & All Mankind',
      summary:'From orphan Al-Amin in Cave Hira through the Hijrah to Madinah, revelation of the Final Quran, and the merciful forgiveness of Makkah.',
      story:['Known since youth as Al-Amin (the Trustworthy), Muhammad ﷺ received the first Quranic revelation at age forty in Cave Hira. After enduring persecution and the Hijrah to Madinah, he entered Makkah peacefully and pardoned former enemies, leaving the preserved Quran and Sunnah as eternal guidance.'],
      lessons:['Noble character, mercy, patience, and devotion to Allah are the crown of prophetic guidance.'] }
  }
];

let prophetFilter = 'all';
let activeProphetId = null;

function getReadProphets() {
  try { return JSON.parse(store.get('prophets_read_ids') || '[]'); } catch (e) { return []; }
}
function isProphetRead(id) { return getReadProphets().includes(id); }
function toggleProphetRead(id) {
  const list = getReadProphets();
  const idx = list.indexOf(id);
  if (idx >= 0) list.splice(idx, 1); else list.push(id);
  store.set('prophets_read_ids', JSON.stringify(list));
  updateProphetsProgress();
  if (activeProphetId === id) openProphetDetail(id);
  renderProphetsList();
}

function updateProphetsProgress() {
  const badge = document.getElementById('prophetsProgressBadge');
  if (badge) {
    const cnt = getReadProphets().length;
    badge.textContent = cnt + ' / ' + PROPHETS_DATA.length;
  }
}

function setProphetFilter(mode) {
  prophetFilter = mode;
  ['all', 'ululazm', 'unread'].forEach(m => {
    const b = document.getElementById('pFilter_' + m);
    if (b) b.classList.toggle('active', m === mode);
  });
  renderProphetsList();
}

function renderProphetsList() {
  const box = document.getElementById('prophetsCardsContainer');
  if (!box) return;
  updateProphetsProgress();
  const q = (document.getElementById('prophetSearchInput')?.value || '').trim().toLowerCase();
  const ululLbl = currentLang === 'tt' ? 'Үлүл-Газм' : (currentLang === 'en' ? 'Ulul-Azm' : 'Улюль-Азм');
  const readLbl = currentLang === 'tt' ? '✓ Укылды' : (currentLang === 'en' ? '✓ Read' : '✓ Прочитано');

  const items = PROPHETS_DATA.filter(p => {
    if (prophetFilter === 'ululazm' && !p.ululAzm) return false;
    if (prophetFilter === 'unread' && isProphetRead(p.id)) return false;
    if (!q) return true;
    const loc = p[currentLang] || p.ru;
    return String(p.id) === q ||
      loc.name.toLowerCase().includes(q) ||
      loc.title.toLowerCase().includes(q) ||
      loc.nation.toLowerCase().includes(q) ||
      p.ar.includes(q);
  });

  if (!items.length) {
    box.innerHTML = '<div class="card sub" style="text-align:center;">Ничего не найдено по фильтру.</div>';
    return;
  }

  box.innerHTML = items.map(p => {
    const loc = p[currentLang] || p.ru;
    const read = isProphetRead(p.id);
    return '<div class="prophet-card' + (read ? ' read' : '') + '" onclick="openProphetDetail(' + p.id + ')">' +
      '<div class="prophet-top">' +
        '<div style="display:flex; align-items:flex-start; gap:10px; min-width:0; flex:1;">' +
          '<span class="prophet-num">' + p.id + '</span>' +
          '<div style="min-width:0;">' +
            '<div style="font-size:15.5px; font-weight:700;">' + loc.name + (read ? ' <span style="font-size:11px; color:#4ade80;">' + readLbl + '</span>' : '') + '</div>' +
            '<div class="sub" style="font-size:12px; color:var(--gold-light); margin-top:1px;">' + loc.title + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="prophet-ar" lang="ar" dir="rtl">' + p.ar.split(' ')[0] + '</div>' +
      '</div>' +
      '<div class="sub" style="font-size:12.5px; margin:8px 0 6px; line-height:1.45;">' + loc.summary + '</div>' +
      '<div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">' +
        (p.ululAzm ? '<span class="prophet-badge">⭐ ' + ululLbl + '</span>' : '') +
        '<span class="sub" style="font-size:11px;">📍 ' + loc.nation + '</span>' +
      '</div>' +
    '</div>';
  }).join('');
}

function openQuranFromProphet(surahNum) {
  openPage('p-quran');
  switchQuranTab('read');
  openQuranSurah(surahNum);
}

function speakProphetVerse(id) {
  const p = PROPHETS_DATA.find(x => x.id === id);
  if (p && p.verse && typeof speakArabic === 'function') speakArabic(p.verse.ar);
}

function closeProphetDetail() {
  activeProphetId = null;
  const listV = document.getElementById('prophetsListView');
  const detV = document.getElementById('prophetDetailView');
  if (listV) listV.style.display = 'block';
  if (detV) detV.style.display = 'none';
}

function openProphetDetail(id) {
  const p = PROPHETS_DATA.find(x => x.id === id);
  if (!p) return;
  activeProphetId = id;
  const loc = p[currentLang] || p.ru;
  const read = isProphetRead(id);
  const vText = p.verse[currentLang] || p.verse.ru;
  const ululLbl = currentLang === 'tt' ? '⭐ Үлүл-Газм пәйгамбәре' : (currentLang === 'en' ? '⭐ Ulul-Azm Prophet' : '⭐ Пророк решимости (Улюль-Азм)');
  const surahChips = (p.surahs || []).map(sn => {
    const s = QURAN_SURAHS_INDEX.find(x => x[0] === sn);
    const sTitle = s ? (s[0] + '. ' + ((currentLang === 'en') ? s[2] : s[1])) : ('Сура ' + sn);
    return '<button type="button" class="city-chip" onclick="openQuranFromProphet(' + sn + ')">📖 ' + sTitle + '</button>';
  }).join('');

  const backTxt = currentLang === 'tt' ? '← Барлык пәйгамбәрләр' : (currentLang === 'en' ? '← All Prophets' : '← К списку пророков');
  const markTxt = read ? (currentLang === 'tt' ? '✅ Укылды' : (currentLang === 'en' ? '✅ Read' : '✅ Прочитано')) : (currentLang === 'tt' ? '✓ Укылды дип билгеләргә' : (currentLang === 'en' ? '✓ Mark as Read' : '✓ Отметить прочитанным'));
  const lessonsHdr = currentLang === 'tt' ? 'Иман дәресләре:' : (currentLang === 'en' ? 'Key Lessons:' : 'Главные уроки:');
  const surahsHdr = currentLang === 'tt' ? 'Коръәндәге сүрәләр (ачу өчен басыгыз):' : (currentLang === 'en' ? 'Quranic Surahs (tap to read):' : 'Связанные суры Корана (открыть в ридере):');

  const detV = document.getElementById('prophetDetailView');
  const listV = document.getElementById('prophetsListView');
  if (listV) listV.style.display = 'none';
  if (!detV) return;

  detV.style.display = 'block';
  detV.innerHTML =
    '<div class="card">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">' +
        '<button type="button" class="quran-pill" onclick="closeProphetDetail()">' + backTxt + '</button>' +
        '<button type="button" class="quran-pill' + (read ? ' active' : '') + '" onclick="toggleProphetRead(' + p.id + ')">' + markTxt + '</button>' +
      '</div>' +
      '<div style="text-align:center; padding:6px 0 12px; border-bottom:1px solid rgba(212,175,55,0.2);">' +
        '<div class="prophet-ar" style="font-size:28px;" lang="ar" dir="rtl">' + p.ar + '</div>' +
        '<h2 style="margin:6px 0 2px; font-size:19px;">' + p.id + '. ' + loc.name + '</h2>' +
        '<div class="sub" style="color:var(--gold-light);">' + loc.title + ' • ' + loc.nation + '</div>' +
        (p.ululAzm ? '<div style="margin-top:6px;"><span class="prophet-badge">' + ululLbl + '</span></div>' : '') +
      '</div>' +
      '<div style="background:rgba(212,175,55,0.08); border:1px solid rgba(212,175,55,0.28); border-radius:10px; padding:10px 12px; margin:12px 0;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">' +
          '<span style="font-size:11px; color:var(--gold); font-weight:700;">📖 Коран ' + p.verse.ref + '</span>' +
          '<button type="button" class="quran-pill" style="padding:2px 8px; font-size:11px;" onclick="speakProphetVerse(' + p.id + ')">🔊</button>' +
        '</div>' +
        '<div lang="ar" dir="rtl" style="font-family:\'Amiri\',serif; font-size:20px; line-height:1.8; color:#fff; text-align:right;">' + p.verse.ar + '</div>' +
        '<div class="sub" style="font-size:12.5px; margin-top:4px; color:var(--text);">' + vText + '</div>' +
      '</div>' +
      '<div class="prophet-story-body">' + loc.story.map(par => '<p>' + par + '</p>').join('') + '</div>' +
      '<div style="margin-top:12px; padding-top:10px; border-top:1px dashed rgba(255,255,255,0.12);">' +
        '<b style="font-size:13.5px; color:var(--gold);">💎 ' + lessonsHdr + '</b>' +
        '<ul class="prophet-lesson-list">' + loc.lessons.map(l => '<li>' + l + '</li>').join('') + '</ul>' +
      '</div>' +
      '<div style="margin-top:12px; padding-top:10px; border-top:1px dashed rgba(255,255,255,0.12);">' +
        '<div class="sub" style="font-size:12px; margin-bottom:6px;">' + surahsHdr + '</div>' +
        '<div style="display:flex; flex-wrap:wrap; gap:6px;">' + surahChips + '</div>' +
      '</div>' +
      '<div style="display:flex; justify-content:space-between; margin-top:14px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.08);">' +
        '<button type="button" class="btn btn-ghost" style="font-size:12.5px;" onclick="openProphetDetail(' + (p.id > 1 ? p.id - 1 : 25) + ')">← Пред.</button>' +
        '<button type="button" class="btn btn-ghost" style="font-size:12.5px;" onclick="openProphetDetail(' + (p.id < 25 ? p.id + 1 : 1) + ')">След. →</button>' +
      '</div>' +
    '</div>';
}

var isProphetsReady = false;
function renderProphetsHub() {
  if (!isProphetsReady) return;
  if (activeProphetId) openProphetDetail(activeProphetId);
  else renderProphetsList();
}
function refreshProphetsLang() {
  renderProphetsHub();
}

function initQuranReader() {
  isQuranReady = true;
  const chkTr = document.getElementById('chkQuranTranslit');
  if (chkTr) chkTr.checked = quranShowTranslit;

  const chkTrans = document.getElementById('chkQuranTranslation');
  if (chkTrans) chkTrans.checked = quranShowTrans;

  renderJuzSelect();
  renderRecitersList();
  renderQuranPlaylists();
  QuranOffline.refreshStats().then(() => {
    renderQuranSurahOptions();
    updateQuranSurahActionButtons();
  });
  checkQuranResume();
  openQuranSurah(currentQuranSurah || 1);
}

initQuranReader();
isProphetsReady = true;
renderProphetsList();

(function hidePwaBannerIfInstalled() {
  const banner = document.getElementById('installPwaBanner');
  if (!banner) return;
  const isNativeUa = /NamazApp/i.test(navigator.userAgent || '');
  const isDesktop = !!(window.NamazDesktop && window.NamazDesktop.isDesktop);
  const isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  if (isNativeUa || isDesktop || isStandalone) banner.style.display = 'none';
})();


window.addEventListener('beforeprint', () => {
  const container = document.getElementById('printScheduleContainer');
  if (container && !container.innerHTML.trim() && typeof printSchedule === 'function') {
    printSchedule();
  }
});

// ==========================================
// 12. INTRO ПЕРВОГО ЭКРАНА: аят дня (интегрировано в приложение, без splash-оверлея)
// ==========================================
(function initIntro() {
  const arEl = document.getElementById('introAyahAr');
  const trEl = document.getElementById('introAyahTr');
  const srcEl = document.getElementById('introAyahSrc');
  if (!arEl || !trEl || !srcEl) return;
  const hadithEl = document.getElementById('introHadith');
  const hadithSrcEl = document.getElementById('introHadithSrc');
  // Пул аятов дня: 30 цитат, ротация по локальной дате (без повторов внутри месяца)
  const INTRO_AYAHS = [
    {
      ar: 'إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا',
      ru: 'Поистине, молитва предписана верующим в определённое время.',
      tt: 'Чыннан да, намаз мөэминнәргә билгеле вакытта фарыз кылынды.',
      en: 'Indeed, prayer has been decreed upon the believers a decree of specified times.',
      src: { ru: 'Ан-Ниса · 4:103', tt: 'Ан-Ниса · 4:103', en: 'An-Nisa · 4:103' }
    },
    {
      ar: 'وَأَقِمِ الصَّلَاةَ لِذِكْرِي',
      ru: 'И совершай молитву, чтобы помнить обо Мне.',
      tt: 'Мине искә алу өчен намазны үтә.',
      en: 'And establish prayer for My remembrance.',
      src: { ru: 'Та Ха · 20:14', tt: 'Та Ха · 20:14', en: 'Ta-Ha · 20:14' }
    },
    {
      ar: 'فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ',
      ru: 'Поминайте Меня, и Я буду помнить о вас; благодарите Меня и не будьте неблагодарны.',
      tt: 'Мине искә алыгыз, Мин дә сезне искә алырмын; Миңа шөкер итегез.',
      en: 'So remember Me; I will remember you. And be grateful to Me and do not deny Me.',
      src: { ru: 'Аль-Бакара · 2:152', tt: 'Аль-Бакара · 2:152', en: 'Al-Baqarah · 2:152' }
    },
    {
      ar: 'وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ',
      ru: 'Ищите помощи в терпении и молитве. Воистину, Аллах — с терпеливыми.',
      tt: 'Сабыр һәм намаз аша ярдәм эзләгез. Дөресендә, Аллаһ сабырлар белән.',
      en: 'Seek help through patience and prayer. Indeed, Allah is with the patient.',
      src: { ru: 'Аль-Бакара · 2:45', tt: 'Аль-Бакара · 2:45', en: 'Al-Baqarah · 2:45' }
    },
    {
      ar: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
      ru: 'Разве не в поминании Аллаха находят успокоение сердца?',
      tt: 'Аллаһны искә алуда күңелләр тынычлык таба бит.',
      en: 'Verily, in the remembrance of Allah do hearts find rest.',
      src: { ru: 'Ар-Рад · 13:28', tt: 'Әр-Рәгъд · 13:28', en: 'Ar-Rad · 13:28' }
    },
    {
      ar: 'إِنَّ مَعَ الْعُسْرِ يُسْرًا',
      ru: 'Воистину, с трудностью — лёгкость.',
      tt: 'Дөресендә, авырлык белән бергә җиңеллек тә бар.',
      en: 'Indeed, with hardship comes ease.',
      src: { ru: 'Аш-Шарх · 94:6', tt: 'Әш-Шәрх · 94:6', en: 'Ash-Sharh · 94:6' }
    },
    {
      ar: 'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا',
      ru: 'Аллах не возлагает на душу больше, чем она может вынести.',
      tt: 'Аллаһ җанга көченнән артык йөк салмый.',
      en: 'Allah does not burden a soul beyond that it can bear.',
      src: { ru: 'Аль-Бакара · 2:286', tt: 'Аль-Бакара · 2:286', en: 'Al-Baqarah · 2:286' }
    },
    {
      ar: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ',
      ru: 'Если вы будете благодарны, Я приумножу вам.',
      tt: 'Сез шөкер итсәгез, мин сезгә арттырырмын.',
      en: 'If you are grateful, I will surely increase you in favor.',
      src: { ru: 'Ибрахим · 14:7', tt: 'Ибраһим · 14:7', en: 'Ibrahim · 14:7' }
    },
    {
      ar: 'وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ',
      ru: 'Кто уповает на Аллаха — тому Он достаточен.',
      tt: 'Аллаһка тәвәккәл иткәнгә Ул җитәрлек.',
      en: 'Whoever relies upon Allah — then He is sufficient for him.',
      src: { ru: 'Ат-Талак · 65:3', tt: 'Әт-Талак · 65:3', en: 'At-Talaq · 65:3' }
    },
    {
      ar: 'وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا',
      ru: 'Кто боится Аллаха, тому Он сделает выход.',
      tt: 'Аллаһтан курыкканга Ул чыгу юлы ясар.',
      en: 'Whoever is mindful of Allah — He will make for him a way out.',
      src: { ru: 'Ат-Талак · 65:2', tt: 'Әт-Талак · 65:2', en: 'At-Talaq · 65:2' }
    },
    {
      ar: 'وَقَالَ رَبُّكُمُ ادْعُونِي أَسْتَجِبْ لَكُمْ',
      ru: 'Ваш Господь сказал: «Взывайте ко Мне — Я отвечу вам».',
      tt: 'Раббыгыз әйтте: «Миңа дога кылыгыз — мин сезгә җавап бирермен».',
      en: 'Your Lord says: Call upon Me; I will respond to you.',
      src: { ru: 'Гафир · 40:60', tt: 'Гафир · 40:60', en: 'Ghafir · 40:60' }
    },
    {
      ar: 'فَإِنِّي قَرِيبٌ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ',
      ru: 'Я близко и отвечаю на мольбу взывающего, когда он взывает ко Мне.',
      tt: 'Мин якынмын һәм Миңа дога кылганның догасын кабул итәм.',
      en: 'I am near; I respond to the call of the caller when he calls upon Me.',
      src: { ru: 'Аль-Бакара · 2:186', tt: 'Аль-Бакара · 2:186', en: 'Al-Baqarah · 2:186' }
    },
    {
      ar: 'وَلَا تَهِنُوا وَلَا تَحْزَنُوا وَأَنتُمُ الْأَعْلَوْنَ إِن كُنتُم مُّؤْمِنِينَ',
      ru: 'Не слабейте и не печальтесь: вы будете на высоте, если вы верующие.',
      tt: 'Хәлсезләнмәгез һәм кайгырмагыз: сез өстен булачаксыз, әгәр сез мөэмин булсагыз.',
      en: 'Do not weaken or grieve; you will be superior if you are believers.',
      src: { ru: 'Аль Имран · 3:139', tt: 'Әли Гыймран · 3:139', en: 'Ali Imran · 3:139' }
    },
    {
      ar: 'إِنَّ الصَّلَاةَ تَنْهَىٰ عَنِ الْفَحْشَاءِ وَالْمُنكَرِ وَلَذِكْرُ اللَّهِ أَكْبَرُ',
      ru: 'Молитва удерживает от мерзости и предосудительного. А поминание Аллаха — больше.',
      tt: 'Намаз оятсызлыктан һәм начар эштән тыя. Аллаһны искә алу исә бөегрәк.',
      en: 'Prayer prohibits immorality and wrongdoing, and the remembrance of Allah is greater.',
      src: { ru: 'Аль-Анкабут · 29:45', tt: 'Әл-Гәнкәбут · 29:45', en: 'Al-Ankabut · 29:45' }
    },
    {
      ar: 'وَأَقِمِ الصَّلَاةَ طَرَفَيِ النَّهَارِ وَزُلَفًا مِّنَ اللَّيْلِ إِنَّ الْحَسَنَاتِ يُذْهِبْنَ السَّيِّئَاتِ',
      ru: 'Совершай молитву в начале и конце дня и в первые часы ночи. Воистину, добрые дела удаляют злые.',
      tt: 'Көннең ике башында һәм төннең беренче сәгатьләрендә намаз кыл. Дөресендә, изге эшләр яман эшләрне бетерә.',
      en: 'Establish prayer at the two ends of the day and at the approach of the night. Indeed, good deeds do away with misdeeds.',
      src: { ru: 'Худ · 11:114', tt: 'Һуд · 11:114', en: 'Hud · 11:114' }
    },
    {
      ar: 'أَقِمِ الصَّلَاةَ لِدُلُوكِ الشَّمْسِ إِلَىٰ غَسَقِ اللَّيْلِ',
      ru: 'Совершай молитву от склонения солнца к наступлению ночи.',
      tt: 'Кояш авышканнан төн куерганчы намаз кыл.',
      en: 'Establish prayer at the declination of the sun until the darkness of the night.',
      src: { ru: 'Аль-Исра · 17:78', tt: 'Әл-Исра · 17:78', en: 'Al-Isra · 17:78' }
    },
    {
      ar: 'فَسُبْحَانَ اللَّهِ حِينَ تُمْسُونَ وَحِينَ تُصْبِحُونَ',
      ru: 'Слава Аллаху, когда вы вступаете в вечер и когда наступает утро.',
      tt: 'Кич кергәндә һәм иртән торганда Аллаһка дан.',
      en: 'So exalted is Allah when you reach the evening and when you reach the morning.',
      src: { ru: 'Ар-Рум · 30:17', tt: 'Әр-Рум · 30:17', en: 'Ar-Rum · 30:17' }
    },
    {
      ar: 'فَسَبِّحْ بِحَمْدِ رَبِّكَ قَبْلَ طُلُوعِ الشَّمْسِ وَقَبْلَ غُرُوبِهَا',
      ru: 'Восхваляй Господа твоего до восхода солнца и до его заката.',
      tt: 'Кояш чыкканчы һәм батканчы Раббыңны макта.',
      en: 'Glorify the praises of your Lord before the rising of the sun and before its setting.',
      src: { ru: 'Та Ха · 20:130', tt: 'Та Ха · 20:130', en: 'Ta-Ha · 20:130' }
    },
    {
      ar: 'يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا نُودِيَ لِلصَّلَاةِ مِن يَوْمِ الْجُمُعَةِ فَاسْعَوْا إِلَىٰ ذِكْرِ اللَّهِ',
      ru: 'О те, которые уверовали! Когда возглашают молитву в пятницу, устремляйтесь к поминанию Аллаха.',
      tt: 'Ий мөэминнәр! Җомга көнне намазга чакырганда Аллаһны искә алуга ашыгыгыз.',
      en: 'O you who have believed, when the adhan is called for prayer on Friday, hasten to the remembrance of Allah.',
      src: { ru: 'Аль-Джума · 62:9', tt: 'Әл-Җөмга · 62:9', en: 'Al-Jumuah · 62:9' }
    },
    {
      ar: 'اللَّهُ نُورُ السَّمَاوَاتِ وَالْأَرْضِ',
      ru: 'Аллах — Свет небес и земли.',
      tt: 'Аллаһ — күкләрнең һәм җирнең Нуры.',
      en: 'Allah is the Light of the heavens and the earth.',
      src: { ru: 'Ан-Нур · 24:35', tt: 'Ән-Нур · 24:35', en: 'An-Nur · 24:35' }
    },
    {
      ar: 'مَنْ عَمِلَ صَالِحًا مِّن ذَكَرٍ أَوْ أُنثَىٰ وَهُوَ مُؤْمِنٌ فَلَنُحْيِيَنَّهُ حَيَاةً طَيِّبَةً',
      ru: 'Кто совершал праведные дела — мужчина или женщина — будучи верующим, Мы даруем ему благую жизнь.',
      tt: 'Мөэмин булган хәлдә изге эшләр кылган ир-атка да, хатын-кызга да Без яхшы тормыш бүләк итәрбез.',
      en: 'Whoever does righteousness, whether male or female, while he is a believer — We will surely give him a good life.',
      src: { ru: 'Ан-Нахль · 16:97', tt: 'Ән-Нәхел · 16:97', en: 'An-Nahl · 16:97' }
    },
    {
      ar: 'وَجَعَلَنِي مُبَارَكًا أَيْنَمَا كُنتُ وَأَوْصَانِي بِالصَّلَاةِ وَالزَّكَاةِ مَا دُمْتُ حَيًّا',
      ru: 'Он сделал меня благословенным, где бы я ни был, и заповедал мне молитву и закят, пока я жив.',
      tt: 'Ул мине кайда гына булсам да мөбәрәк итте һәм исән чагымда намаз һәм зәкят кылырга васыять итте.',
      en: 'He has made me blessed wherever I am and has enjoined upon me prayer and zakah as long as I remain alive.',
      src: { ru: 'Марьям · 19:31', tt: 'Мәрйәм · 19:31', en: 'Maryam · 19:31' }
    },
    {
      ar: 'وَمَا مِن دَابَّةٍ فِي الْأَرْضِ إِلَّا عَلَى اللَّهِ رِزْقُهَا',
      ru: 'Нет на земле ни одного существа, которого Аллах не обеспечивал бы пропитанием.',
      tt: 'Җирдә Аллаһ ризыгын үз өстенә алмаган бер җан иясе дә юк.',
      en: 'There is no creature on earth but that upon Allah is its provision.',
      src: { ru: 'Худ · 11:6', tt: 'Һуд · 11:6', en: 'Hud · 11:6' }
    },
    {
      ar: 'فَامْشُوا فِي مَنَاكِبِهَا وَكُلُوا مِن رِّزْقِهِ',
      ru: 'Ходите по её просторам и питайтесь от Его удела.',
      tt: 'Аның киңлекләрендә йөрегез һәм ризыгыннан ашагыз.',
      en: 'Walk upon its shoulders and eat of His provision.',
      src: { ru: 'Аль-Мульк · 67:15', tt: 'Әл-Мөлк · 67:15', en: 'Al-Mulk · 67:15' }
    },
    {
      ar: 'وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ',
      ru: 'Господь твой даст тебе, и ты будешь доволен.',
      tt: 'Раббың сиңа бирәчәк һәм син канәгать булырсың.',
      en: 'And your Lord is going to give you, and you will be satisfied.',
      src: { ru: 'Ад-Духа · 93:5', tt: 'Әд-Духа · 93:5', en: 'Ad-Duha · 93:5' }
    },
    {
      ar: 'وَاذْكُر رَّبَّكَ فِي نَفْسِكَ تَضَرُّعًا وَخِيفَةً',
      ru: 'Поминай Господа своего в душе смиренно и со страхом.',
      tt: 'Раббыңны күңелеңдә түбәнчелек һәм курку белән искә ал.',
      en: 'Remember your Lord within yourself in humility and fear.',
      src: { ru: 'Аль-Араф · 7:205', tt: 'Әл-Әъраф · 7:205', en: 'Al-Araf · 7:205' }
    },
    {
      ar: 'قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا عَلَىٰ أَنفُسِهِمْ لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ',
      ru: 'Скажи: «О рабы Мои, которые излишествовали во вред себе! Не отчаивайтесь в милости Аллаха».',
      tt: 'Әйт: «Ий үз-үзләренә зыян салган колларым! Аллаһның рәхмәтеннән өмет өзмәгез».',
      en: 'Say: O My servants who have transgressed against themselves, do not despair of the mercy of Allah.',
      src: { ru: 'Аз-Зумар · 39:53', tt: 'Әз-Зөмәр · 39:53', en: 'Az-Zumar · 39:53' }
    },
    {
      ar: 'وَاذْكُرُوا اللَّهَ كَثِيرًا لَّعَلَّكُمْ تُفْلِحُونَ',
      ru: 'Поминайте Аллаха много, чтобы преуспеть.',
      tt: 'Аллаһны күп искә алыгыз — бәлки уңарсыз.',
      en: 'And remember Allah much that you may be successful.',
      src: { ru: 'Аль-Анфаль · 8:46', tt: 'Әл-Әнфал · 8:46', en: 'Al-Anfal · 8:46' }
    },
    {
      ar: 'إِن يَنصُرْكُمُ اللَّهُ فَلَا غَالِبَ لَكُمْ',
      ru: 'Если Аллах поможет вам, никто не одолеет вас.',
      tt: 'Аллаһ ярдәм итсә, сезне беркем җиңә алмас.',
      en: 'If Allah should aid you, no one can overcome you.',
      src: { ru: 'Аль Имран · 3:160', tt: 'Әли Гыймран · 3:160', en: 'Ali Imran · 3:160' }
    },
    {
      ar: 'وَلَا تَيْأَسُوا مِن رَّوْحِ اللَّهِ إِنَّهُ لَا يَيْأَسُ مِن رَّوْحِ اللَّهِ إِلَّا الْقَوْمُ الْكَافِرُونَ',
      ru: 'Не теряйте надежды на милость Аллаха: не теряют её лишь люди неверующие.',
      tt: 'Аллаһның рәхмәтеннән өмет өзмәгез: аны фәкать кәфер кавем генә өзә.',
      en: 'Do not despair of relief from Allah. Indeed, no one despairs of relief from Allah except the disbelieving people.',
      src: { ru: 'Юсуф · 12:87', tt: 'Йосыф · 12:87', en: 'Yusuf · 12:87' }
    }
  ];
  // Пул хадисов дня: 15 хадисов, ротация со сдвигом относительно аятов
  const INTRO_HADITHS = [
    {
      ru: 'Самое любимое дело для Аллаха — молитва, совершённая в своё время.',
      tt: 'Аллаһка иң сөекле эш — вакытында кылынган намаз.',
      en: 'The most beloved deed to Allah is prayer offered at its time.',
      src: { ru: 'Пророк ﷺ · аль-Бухари 527 · Муслим 85', tt: 'Пәйгамбәр ﷺ · Әл-Бохари 527 · Мөслим 85', en: 'The Prophet ﷺ · Bukhari 527 · Muslim 85' }
    },
    {
      ru: 'Пример пяти молитв — как река у дверей дома: человек купается в ней пять раз в день.',
      tt: 'Биш намаз мисалы — йорт ишеге төбендәге елга кебек: кеше көненә биш тапкыр шунда коена.',
      en: 'The example of the five prayers is like a river at the door of your house; a man bathes in it five times a day.',
      src: { ru: 'Пророк ﷺ · Муслим 668', tt: 'Пәйгамбәр ﷺ · Мөслим 668', en: 'The Prophet ﷺ · Muslim 668' }
    },
    {
      ru: 'Чистота — половина веры, а молитва — свет.',
      tt: 'Чисталык — иманның яртысы, ә намаз — нур.',
      en: 'Purity is half of faith, and prayer is a light.',
      src: { ru: 'Пророк ﷺ · Муслим 223', tt: 'Пәйгамбәр ﷺ · Мөслим 223', en: 'The Prophet ﷺ · Muslim 223' }
    },
    {
      ru: 'Кто верует в Аллаха и Последний день, пусть говорит благое или молчит.',
      tt: 'Аллаһка һәм Ахирәт көненә ышанган кеше яхшы сүз әйтсен яисә дәшми торсын.',
      en: 'Whoever believes in Allah and the Last Day should speak good or remain silent.',
      src: { ru: 'Пророк ﷺ · аль-Бухари 6018 · Муслим 47', tt: 'Пәйгамбәр ﷺ · Әл-Бохари 6018 · Мөслим 47', en: 'The Prophet ﷺ · Bukhari 6018 · Muslim 47' }
    },
    {
      ru: 'Не уверует никто из вас, пока не пожелает брату тому же, чего желает себе.',
      tt: 'Беркемегез дә үзе өчен теләгәнен туганы өчен дә теләмәгәнче мөэмин булмас.',
      en: 'None of you truly believes until he loves for his brother what he loves for himself.',
      src: { ru: 'Пророк ﷺ · аль-Бухари 13 · Муслим 45', tt: 'Пәйгамбәр ﷺ · Әл-Бохари 13 · Мөслим 45', en: 'The Prophet ﷺ · Bukhari 13 · Muslim 45' }
    },
    {
      ru: 'Молитва в коллективе лучше одиночной в двадцать семь раз.',
      tt: 'Җәмәгать белән кылынган намаз ялгыз кылынганнан егерме җиде тапкыр артык.',
      en: 'Prayer in congregation is twenty-seven times better than praying alone.',
      src: { ru: 'Пророк ﷺ · аль-Бухари 645 · Муслим 650', tt: 'Пәйгамбәр ﷺ · Әл-Бохари 645 · Мөслим 650', en: 'The Prophet ﷺ · Bukhari 645 · Muslim 650' }
    },
    {
      ru: 'Кто построит мечеть ради Аллаха, тому Аллах построит дом в Раю.',
      tt: 'Аллаһ ризалыгы өчен мәчет төзегән кешегә Аллаһ җәннәттә йорт төзер.',
      en: 'Whoever builds a mosque for Allah, Allah will build for him a house in Paradise.',
      src: { ru: 'Пророк ﷺ · аль-Бухари 450 · Муслим 533', tt: 'Пәйгамбәр ﷺ · Әл-Бохари 450 · Мөслим 533', en: 'The Prophet ﷺ · Bukhari 450 · Muslim 533' }
    },
    {
      ru: 'Лучший из вас — тот, кто изучает Коран и обучает ему.',
      tt: 'Сезнең иң хәерлесегез — Коръәнне өйрәнеп, аны өйрәткән кеше.',
      en: 'The best of you are those who learn the Quran and teach it.',
      src: { ru: 'Пророк ﷺ · аль-Бухари 5027', tt: 'Пәйгамбәр ﷺ · Әл-Бохари 5027', en: 'The Prophet ﷺ · Bukhari 5027' }
    },
    {
      ru: 'Дела — по намерениям: каждому человеку — то, что он намеревался.',
      tt: 'Эшләр ниятләргә карап: һәр кешегә — ниятләгәне.',
      en: 'Actions are but by intentions, and every man shall have only that which he intended.',
      src: { ru: 'Пророк ﷺ · аль-Бухари 1 · Муслим 1907', tt: 'Пәйгамбәр ﷺ · Әл-Бохари 1 · Мөслим 1907', en: 'The Prophet ﷺ · Bukhari 1 · Muslim 1907' }
    },
    {
      ru: 'Милосердные будут помилованы Милостивым. Милуйте тех, кто на земле, — и вас помилует Тот, Кто над небесами.',
      tt: 'Мәрхәмәтлеләрне Мәрхәмәтле мәрхәмәт итәр. Җирдәгеләргә мәрхәмәт күрсәтегез — сезне күкләр Хуҗасы мәрхәмәт итәр.',
      en: 'The merciful are shown mercy by the Most Merciful. Be merciful to those on earth, and the One above the heavens will be merciful to you.',
      src: { ru: 'Пророк ﷺ · Абу Дауд 4941 · ат-Тирмизи 1924', tt: 'Пәйгамбәр ﷺ · Әбу Дауд 4941 · Әт-Тирмизи 1924', en: 'The Prophet ﷺ · Abu Dawud 4941 · At-Tirmidhi 1924' }
    },
    {
      ru: 'Два слова легки на языке, но тяжелы на Весах: «Слава Аллаху и хвала Ему, слава Аллаху Великому».',
      tt: 'Ике сүз телгә җиңел, ә мизанга авыр: «Аллаһка дан һәм мактау, бөек Аллаһка дан».',
      en: 'Two words are light on the tongue but heavy on the Scale: Glory and praise be to Allah, Glory be to Allah the Magnificent.',
      src: { ru: 'Пророк ﷺ · Муслим 2694', tt: 'Пәйгамбәр ﷺ · Мөслим 2694', en: 'The Prophet ﷺ · Muslim 2694' }
    },
    {
      ru: 'Когда человек умирает, его дела завершаются, кроме трёх: милостыни, знания, которым пользуются, и праведного ребёнка, который молится за него.',
      tt: 'Кеше үлгәч, аның эшләре өзелә, өч нәрсәдән башка: садака, файдаланыла торган гыйлем һәм ата-анасы өчен дога кыла торган хәерле бала.',
      en: 'When a person dies, his deeds come to an end except for three: ongoing charity, knowledge benefited from, and a righteous child who prays for him.',
      src: { ru: 'Пророк ﷺ · Муслим 1631', tt: 'Пәйгамбәр ﷺ · Мөслим 1631', en: 'The Prophet ﷺ · Muslim 1631' }
    },
    {
      ru: 'Лучший день, в который восходит солнце, — пятница.',
      tt: 'Кояш чыккан көннәрнең иң хәерлесе — җомга.',
      en: 'The best day on which the sun rises is Friday.',
      src: { ru: 'Пророк ﷺ · Муслим 854', tt: 'Пәйгамбәр ﷺ · Мөслим 854', en: 'The Prophet ﷺ · Muslim 854' }
    },
    {
      ru: 'Ближе всего раб к его Господу, когда он совершает земной поклон, — так совершайте же побольше мольб в земном поклоне.',
      tt: 'Колның Раббына иң якын вакыты — сәҗдәдә булган чагы; шуңа сәҗдәдә доганы күбрәк кылыгыз.',
      en: 'The closest a servant is to his Lord is when he is prostrating, so make many supplications in prostration.',
      src: { ru: 'Пророк ﷺ · Муслим 482', tt: 'Пәйгамбәр ﷺ · Мөслим 482', en: 'The Prophet ﷺ · Muslim 482' }
    },
    {
      ru: 'Мольба мусульманина за своего брата в его отсутствие будет услышана: ангел рядом и говорит: «Амин. И тебе — то же».',
      tt: 'Мөселманның туганы өчен читтә кылган догасы кабул була: янәшәсендә фәрештә «амин, сиңа да шуны» ди.',
      en: 'The supplication of a Muslim for his brother in his absence is answered: at his head is an angel who says: Ameen, and for you the same.',
      src: { ru: 'Пророк ﷺ · Муслим 2732', tt: 'Пәйгамбәр ﷺ · Мөслим 2732', en: 'The Prophet ﷺ · Muslim 2732' }
    }
  ];
  const lang = (typeof currentLang !== 'undefined' && currentLang) || 'ru';
  const pick = (o) => o[lang] || o.ru;
  // Ротация по локальной календарной дате (а не по границе суток UTC)
  const now = new Date();
  const dayIndex = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  const ayah = INTRO_AYAHS[dayIndex % INTRO_AYAHS.length];
  arEl.textContent = ayah.ar;
  trEl.textContent = pick(ayah);
  srcEl.textContent = pick(ayah.src);
  if (hadithEl && hadithSrcEl) {
    const hadith = INTRO_HADITHS[(dayIndex + 11) % INTRO_HADITHS.length];
    hadithEl.textContent = pick(hadith);
    hadithSrcEl.textContent = pick(hadith.src);
  }
})();
