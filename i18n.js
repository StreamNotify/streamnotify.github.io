(() => {
  const STORAGE_KEY = "streamhub.language.v1";
  const translations = {
    "Идет загрузка сайта...":"Website is loading...",
    "Выйти":"Log out",
    "Войти через":"Log in with",
    "Войди через Kick.":"Log in with Kick first.","стримера":"streamer","Режим просмотра":"View mode","Стримеры":"Streamers","Клипы":"Clips","Статистика":"Statistics",
    "Войди через Kick — твой личный список стримеров будет доступен только в твоём аккаунте.":"Log in with Kick — your personal streamer list will only be available in your account.",
    
    
    
    
    
    
    
    "Канал":"Channel",
    
    "TWITCH · KICK · NOTIFICATIONS":"TWITCH · KICK · NOTIFICATIONS","Ни одного":"Never miss","пропущенного эфира.":"a stream you care about.",
    "опущенного эфира.":"a stream you care about.",
    "Отслеживай любимых стримеров на Twitch и Kick. Получай уведомления о начале трансляций и узнавай о новых эфирах прямо в Telegram.":"Follow your favorite streamers on Twitch and Kick. Get notified when they go live, including right in Telegram.",
    "СТРИМЕРОВ":"STREAMERS","В ЭФИРЕ НА TWITCH":"LIVE ON TWITCH","В ЭФИРЕ НА KICK":"LIVE ON KICK","Показать всех стримеров":"Show all streamers","Показать стримеров Twitch в эфире":"Show live Twitch streamers","Показать стримеров Kick в эфире":"Show live Kick streamers","Поиск по имени или каналу…":"Search by name or channel…","Добавить стримера":"Add streamer","Добавить":"Add","Выбрать стримеров для удаления":"Select streamers to remove",
    "Выберите стримеров для удаления":"Select streamers to remove","Удалить выбранные (0)":"Delete selected (0)",
    "Изменить порядок":"Reorder streamers","Сохранить порядок":"Save order","Перетащи карточки за значок с точками, затем сохрани порядок.":"Drag cards using the dotted handle, then save the order.","Перетащить карточку":"Drag card","Фильтр по платформе":"Filter by platform","Все":"All",
    "Добавь первого стримера — соберём все каналы в одной ленте.":"Add your first streamer to bring all channels into one feed.",
    "Выберите одного стримера":"Select one streamer","Период":"Period","Загрузить клипы":"Load clips",
    "Поиск по описанию":"Search descriptions","Например, лучший момент…":"e.g. best moment…","Просмотры":"Views",
    "От":"Min","До":"Max","Выбери стримера и нажми «Найти клипы».":"Select a streamer and click “Find clips”.",
    "Показать ещё 20 клипов":"Show 20 more clips","Клипы не найдены":"No clips found",
    "Измени фильтры или выбери другого стримера.":"Change the filters or choose another streamer.",
    "Единая лента стримеров":"One feed for all your streamers","НОВЫЙ КАНАЛ":"NEW CHANNEL",
    "Добавить канал":"Add channel","Ссылка на канал":"Channel URL","Отмена":"Cancel","Сохранить канал":"Save channel","Закрыть":"Close",
    "Push не поддерживается":"Push is not supported",
    "Здесь пока пусто":"Nothing here yet","Клипы пока не загружены":"Clips haven't been loaded yet",
    
    "За 24 часа":"Last 24 hours","За неделю":"Last week","За месяц":"Last month",
    "За всё время":"All time","В эфире":"Live","Не в эфире":"Offline","Ошибка проверки":"Status check failed",
    "Загружается...":"Loading...","Не проверяется":"Not monitored","Последний эфир закончился":"Last stream ended",
    "Эфир начался":"Stream started","зрителей":"viewers","Открыть канал":"Open channel","Открыть плеер":"Open player","Свернуть плеер":"Collapse player",
    "Настройки уведомлений":"Notification settings","Уведомления":"Notifications","Начало трансляции":"Stream goes live",
    "Смена категории":"Category change","Ничего не найдено":"No results found",
    "Попробуй изменить запрос или сбросить фильтр.":"Try changing your search or reset the filter.",
    "Попробуй изменить поиск или минимальное количество просмотров.":"Try changing your search or minimum view count.",
    "Выбери одного стримера и нажми «Загрузить клипы».":"Select one streamer and click “Load clips”.",
    "Не удалось загрузить клипы":"Couldn't load clips","По этим фильтрам ничего нет":"No clips match these filters",
    "Без названия":"Untitled","просмотров":"views","Открыть на Kick":"Open on Kick","Открыть":"Open",
    "Эта платформа не предоставляет совместимый встроенный плеер.":"This platform doesn't provide a compatible embedded player.",
    "Дата неизвестна":"Date unknown","Включить уведомления":"Enable notifications","Начал стрим!":"Went live!","StreamNotify — стримы Twitch и Kick с уведомлениями в Telegram":"StreamNotify — Twitch & Kick stream notifications",
    "Подключение Telegram":"Connect Telegram",
    "Нажми «Открыть Telegram», чтобы перейти прямо к боту. Если приложение установлено, система предложит открыть его; иначе можно продолжить в браузере. Команда ниже — запасной способ подключения:":"Click “Open Telegram” to go directly to the bot. If the app is installed, your device will offer to open it; otherwise, you can continue in your browser. The command below is an alternative way to connect:",
    "Команда для бота":"Bot command",
    "Скопировать команду":"Copy command",
    "Открыть Telegram":"Open Telegram",
    "После отправки команды вернись сюда — подключение подтвердится автоматически.":"After sending the command, return here — the connection will be confirmed automatically.",
    "пр":"almost",
    "Подключить Telegram":"Connect Telegram","Telegram подключён":"Telegram connected","Отключить Telegram":"Disconnect Telegram","Ожидаем Start…":"Waiting for Start…",
    "Уведомления включены":"Notifications enabled",
    "Уведомления выключены":"Notifications disabled","Сначала войди через Kick":"Log in with Kick first",
    "Сначала войди через Kick.":"Log in with Kick first.","Сессия Kick истекла. Войди снова.":"Your Kick session has expired. Please log in again.",
    "Ошибка запроса":"Request failed","Не удалось сохранить Push-подписку":"Couldn't save the push subscription",
    "Подключение…":"Connecting…","Ошибка авторизации":"Authentication failed",
    "Не удалось подтвердить авторизацию Kick. Попробуй войти ещё раз.":"Couldn't verify Kick authentication. Please try logging in again.",
    "Режим выбора включён":"Selection mode enabled","Выключить режим выбора":"Turn off selection mode",
    "Удалить выбранные":"Delete selected","Удалить канал":"Delete channel",
    "Не удалось определить платформу или логин по этой ссылке.":"Couldn't identify the platform or username from this URL.",
    "Этот канал уже добавлен.":"This channel has already been added.",
    
    "Ошибка настроек уведомлений":"Notification settings error","Ошибка Push":"Push error","Отключить Telegram от StreamNotify?":"Disconnect Telegram from StreamNotify?","Telegram успешно подключён! Теперь уведомления о новых эфирах будут приходить в бот.":"Telegram connected! You’ll now receive new stream notifications in the bot.","Не получили подтверждение от Telegram. Открой бота и нажми Start. Ссылка действует 10 минут — при необходимости создай новую.":"Telegram hasn’t confirmed the link yet. Open the bot and press Start. The link is valid for 10 minutes; create a new one if needed.",
    "Не удалось сохранить настройку уведомлений":"Couldn't save notification settings",
    "Войди через Kick, чтобы работать со своим списком.":"Log in with Kick to manage your list.",
    "Не удалось получить видео клипа.":"Couldn't retrieve the clip video.",
    "Kick вернул недопустимую ссылку на видео.":"Kick returned an invalid video URL.",
    "Не удалось загрузить видеоплеер.":"Couldn't load the video player.",
    "Браузер не поддерживает воспроизведение этого клипа.":"Your browser doesn't support playback of this clip.",
    "Нажми Play ещё раз, чтобы начать воспроизведение.":"Press Play again to start playback.",
    "Kick не смог передать видео. Попробуй открыть клип на платформе.":"Kick couldn't deliver the video. Try opening the clip on the platform.",
    "Нажми Play, чтобы начать воспроизведение.":"Press Play to start playback.",
    "Не удалось воспроизвести клип.":"Couldn't play the clip.",
    "Клипы канала":"Clips from channel","загружаются":"are loading",
    "Поиск клипов":"Clip search","Загрузка завершена":"Loading complete","достигнут лимит 1 000":"1,000 clip limit reached",
    "показано":"shown","ошибок каналов":"channel errors",
    "Выбери ровно одного стримера.":"Select exactly one streamer.",
    "Не удалось получить клипы":"Couldn't retrieve clips","ошибка поиска":"search error",
    "Twitch не вернул клипы ни в одном режиме сортировки.":"Twitch returned no clips in any sort order.",
    "Достигнут лимит выгрузки: 1 000 клипов. Фильтры разблокированы.":"Upload limit reached: 1,000 clips. Filters are now available.",
    "Пустой ответ":"Empty response","Удалить выбранные каналы":"Delete selected channels",
    "Не удалось удалить":"Couldn't delete","Не удалось сохранить канал":"Couldn't save channel",
    "Разреши уведомления в браузере":"Allow notifications in your browser","Войти через Kick":"Log in with Kick",
    "Ошибка входа через Kick":"Kick login error","Не удалось начать вход":"Couldn't start login",
    "Не удалось удалить канал":"Couldn't delete channel","Ошибка поиска":"Search error",
    "Стрим":"Stream","Клип Kick":"Kick clip","Клип Twitch":"Twitch clip","Воспроизвести клип":"Play clip"
  };
  let language = "ru";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    language = saved === "en" ? "en" : "ru";
  } catch {}
  const originalText = new WeakMap();
  const originalAttrs = new WeakMap();
  const translatedText = new WeakMap();
  const translatedAttrs = new WeakMap();
  const patterns = [
    [/^●\s*([\d,.]+)\s+зрителей$/, "● $1 viewers"],
    [/^Открыть канал (.+)$/, "Open channel $1"],
    [/^Настройки уведомлений для (.+)$/, "Notification settings for $1"],
    [/^Открыть клип Kick$/, "Open Kick clip"],
    [/^Клип Kick: (.*)$/, "Kick clip: $1"],
    [/^Клип Twitch: (.*)$/, "Twitch clip: $1"],
    [/^Стрим (.+)$/, "Stream $1"],
    [/^Эфир начался (.+)$/, "Stream started $1"],
    [/^Последний эфир закончился (.+)$/, "Last stream ended $1"],
    [/^Клипы канала (.+) загружаются$/, "Clips from $1 are loading"],
    [/^Загрузка завершена: (.+)$/, "Loading complete: $1"],
    [/^Ошибка поиска: (.+)$/, "Search error: $1"],
    [/^Ошибка Push: (.+)$/, "Push error: $1"],
    [/^Не удалось отключить Telegram: (.+)$/, "Couldn’t disconnect Telegram: $1"],
    [/^Не удалось подключить Telegram: (.+)$/, "Couldn’t connect Telegram: $1"],
    [/^Не удалось сохранить канал: (.+)$/, "Couldn't save channel: $1"],
    [/^Не удалось сохранить порядок: (.+)$/, "Couldn't save order: $1"],
    [/^Не удалось удалить канал: (.+)$/, "Couldn't delete channel: $1"],
    [/^Не удалось сохранить настройку уведомлений: (.+)$/, "Couldn't save notification settings: $1"],
    [/^Ошибка входа через Kick: (.+)$/, "Kick login error: $1"],
    [/^Не удалось начать вход: (.+)$/, "Couldn't start login: $1"],
    [/^Удалить канал «(.+)» из твоего списка\?$/, "Remove “$1” from your list?"],
    [/^Удалить выбранные каналы \(«(.+)»\)\?$/, "Delete selected channels (“$1”)?"],
    [/^Удалить выбранные \((\d+)\)$/, "Delete selected ($1)"],
    [/^Загрузка завершена: (.+) · показано: (.+)$/, "Loading complete: $1 · shown: $2"],
    [/^От (.+)$/, "Min $1"],
    [/^До (.+)$/, "Max $1"],
    [/^Не удалось загрузить видео Kick \(ошибка (.+)\)\.$/, "Could not load Kick video (error $1)."],
    [/^Поиск клипов$/, "Clip search"]
  ];
  function translate(value) {
    if (language === "ru") return value;
    const leading = value.match(/^\s*/)?.[0] || "";
    const trailing = value.match(/\s*$/)?.[0] || "";
    const core = value.slice(leading.length, value.length - trailing.length);
    if (Object.prototype.hasOwnProperty.call(translations, core)) return leading + translations[core] + trailing;
    for (const [pattern, replacement] of patterns) if (pattern.test(core)) return leading + core.replace(pattern, replacement) + trailing;
    return value;
  }
  function applyText(node) {
    const state = originalText.get(node);
    const current = node.data;
    const original = state && current === state.last ? state.original : current;
    if (!state || current !== state.last) originalText.set(node, { original, last: current });
    const next = translate(original);
    if (next !== current) node.data = next;
    originalText.set(node, { original, last: next });
  }
  function applyAttribute(el, name) {
    const current = el.getAttribute(name);
    if (current == null) return;
    let states = originalAttrs.get(el);
    if (!states) { states = new Map(); originalAttrs.set(el, states); }
    const state = states.get(name);
    const original = state && current === state.last ? state.original : current;
    const next = translate(original);
    if (!state || current !== state.last) states.set(name, { original, last: current });
    if (next !== current) el.setAttribute(name, next);
    states.set(name, { original, last: next });
  }
  function scan(root) {
    if (root.nodeType === Node.TEXT_NODE) { applyText(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE && root !== document) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) applyText(node);
    const elements = root === document ? [document.documentElement, ...document.querySelectorAll("*")] : [root, ...root.querySelectorAll("*")];
    for (const el of elements) {
      for (const attr of ["placeholder","title","aria-label","aria-description","alt","content"]) if (el.hasAttribute?.(attr)) applyAttribute(el, attr);
    }
    if (root === document) {
      document.title = language === "en" ? "StreamNotify — Twitch & Kick stream notifications" : "StreamNotify — стримы Twitch и Kick с уведомлениями в Telegram";
      document.documentElement.lang = language;
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.content = language === "en" ? "Follow streamers on Twitch and Kick. Get live notifications on the web and in Telegram with StreamNotify." : "Отслеживай стримеров на Twitch и Kick. Получай уведомления о начале эфиров на сайте и в Telegram с StreamNotify.";
    }
    const button = document.getElementById("languageSwitch");
    if (button) { const flag = language === "en" ? "🇬🇧" : "🇷🇺"; if (button.textContent !== flag) button.textContent = flag; button.setAttribute("aria-label", language === "en" ? "Current language: English" : "Текущий язык: русский"); }
  }
  function setLanguage(next) {
    language = next === "ru" ? "ru" : "en";
    try { localStorage.setItem(STORAGE_KEY, language); } catch {}
    scan(document);
    document.dispatchEvent(new CustomEvent("streamhub:languagechange", { detail: { language } }));
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "characterData") applyText(record.target);
      else if (record.type === "attributes") applyAttribute(record.target, record.attributeName);
      else for (const node of record.addedNodes) scan(node);
    }
  });
  scan(document);
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder","title","aria-label","aria-description","alt","content"] });
  document.getElementById("languageSwitch")?.addEventListener("click", () => setLanguage(language === "en" ? "ru" : "en"));
  window.StreamNotifyI18n = { get language() { return language; }, setLanguage, t: translate };
  const nativeAlert = window.alert.bind(window);
  const nativeConfirm = window.confirm.bind(window);
  window.alert = message => nativeAlert(translate(String(message)));
  window.confirm = message => nativeConfirm(translate(String(message)));
  const nativeSetCustomValidity = HTMLInputElement.prototype.setCustomValidity;
  HTMLInputElement.prototype.setCustomValidity = function(message) { return nativeSetCustomValidity.call(this, translate(String(message))); };
})();