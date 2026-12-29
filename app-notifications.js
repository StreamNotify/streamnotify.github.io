try { localStorage.removeItem("streamhub.notification-preferences.v1"); } catch {}

async function updateNotificationsLabel() {
  const label = document.getElementById("notificationsLabel");
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    label.textContent = "Включить уведомления";
    return;
  }
  if (Notification.permission === "denied") {
    label.textContent = "Разреши уведомления в браузере";
    return;
  }
  if (Notification.permission !== "granted") {
    label.textContent = "Включить уведомления";
    return;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration("./");
    const subscription = registration ? await registration.pushManager.getSubscription() : null;
    label.textContent = subscription ? "Уведомления включены" : "Включить уведомления";
  } catch {
    label.textContent = "Включить уведомления";
  }
}
const PUSH_FUNCTION_URL = SUPABASE_URL + "/functions/v1/streamnotify-push";
async function pushAccountAction(action, payload = {}, { signal = channelPollingController?.signal } = {}) {
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) throw new Error("Войди через Kick.");
  const response = await supabaseFunctionFetch(PUSH_FUNCTION_URL, { action, ...payload }, {
    token: session.access_token,
    signal
  });
  return readSupabaseFunctionJson(response, "Ошибка настроек уведомлений");
}

async function syncNotificationLanguage(language = window.StreamNotifyI18n?.language || "ru") {
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) return;
  try {
    await pushAccountAction("language_update", { language: language === "ru" ? "ru" : "en" });
  } catch (error) {
    if (error.name !== "AbortError") console.warn("Notification language sync failed:", error);
  }
}
document.addEventListener("streamhub:languagechange", event => {
  syncNotificationLanguage(event.detail?.language);
});
syncNotificationLanguage();

async function loadChannelStates({ signal, generation = channelPollingGeneration } = {}) {
  if (!localStorage.getItem(KICK_SESSION_KEY)) {
    channelOfflineTimes.clear();
    render();
    return;
  }
  try {
    const result = await pushAccountAction("channel_states", {}, { signal: signal || channelPollingController?.signal });
    if (generation !== channelPollingGeneration) return;
    channelOfflineTimes.clear();
    for (const state of result.states || []) {
      const endedAt = Date.parse(state.last_stream_ended_at || "");
      if (state.channel_id && Number.isFinite(endedAt)) {
        channelOfflineTimes.set(String(state.channel_id), endedAt);
      }
    }
    persistStreamDataCache();
    render();
  } catch (error) {
    if (generation === channelPollingGeneration && error.name !== "AbortError") {
      console.error("Channel stream history load failed:", error);
    }
  }
}

async function loadNotificationPreferences({ signal, generation = channelPollingGeneration } = {}) {
  if (!localStorage.getItem(KICK_SESSION_KEY)) {
    notificationPreferences.clear();

    return;
  }
  try {
    const result = await pushAccountAction("preferences_get", {}, { signal: signal || channelPollingController?.signal });
    if (generation !== channelPollingGeneration) return;
    notificationPreferences.clear();
    for (const item of result.preferences || []) {
      notificationPreferences.set(String(item.channel_id), {
        notify_live: item.notify_live !== false,
        notify_category: item.notify_category === true,
        notify_selected_categories: item.notify_selected_categories === true,
        notify_viewers: item.notify_viewers === true,
        viewer_threshold: Number.isInteger(Number(item.viewer_threshold)) ? Number(item.viewer_threshold) : 10000,
        notify_categories: Array.isArray(item.notify_categories)
          ? item.notify_categories.filter(category => category && Number.isSafeInteger(Number(category.id)) && typeof category.name === "string")
              .map(category => ({ id: Number(category.id), name: category.name.trim() })).slice(0, 20)
          : []
      });
    }

  } catch (error) {
    if (generation === channelPollingGeneration && error.name !== "AbortError") {
      console.error("Notification preferences load failed:", error);
    }
  }
  if (generation === channelPollingGeneration) render();
}

async function saveNotificationPreference(channel, key, enabled) {
  const id = String(channel.id);
  const previous = notificationPreferences.get(id) || { notify_live: true, notify_category: false, notify_selected_categories: false, notify_viewers: false, viewer_threshold: 10000, notify_categories: [] };
  const next = { ...previous, [key]: enabled };
  notificationPreferences.set(id, next);

  render();
  try {
    await pushAccountAction("preferences_update", {
      channel_id: id,
      preference: key,
      ...(["viewer_threshold", "notify_categories"].includes(key) ? { value: enabled } : { enabled })
    });
  } catch (error) {
    notificationPreferences.set(id, previous);

    render();
    alert("Не удалось сохранить настройку уведомлений: " + error.message);
  }
}

let categorySearchSequence = 0;
async function searchNotificationCategories(channel, rawQuery, resultsElement) {
  const sequence = ++categorySearchSequence;
  const query = String(rawQuery || "").trim();
  resultsElement.replaceChildren();
  if (query.length < 3) {
    if (query.length) {
      const hint = document.createElement("div");
      hint.className = "notification-category-message";
      hint.textContent = "Введите минимум 3 символа";
      resultsElement.append(hint);
    }
    return;
  }
  const loading = document.createElement("div");
  loading.className = "notification-category-message";
  loading.textContent = "Поиск категорий...";
  resultsElement.append(loading);
  try {
    const result = await pushAccountAction("categories_search", { query }, { signal: null });
    if (sequence !== categorySearchSequence || !resultsElement.isConnected) return;
    resultsElement.replaceChildren();
    const categories = Array.isArray(result.categories) ? result.categories : [];
    const selected = notificationPreferences.get(String(channel.id))?.notify_categories || [];
    const selectedIds = new Set(selected.map(category => String(category.id)));
    const available = categories.filter(category =>
      Number.isSafeInteger(Number(category.id)) && typeof category.name === "string" &&
      category.name.trim() && !selectedIds.has(String(category.id))
    );
    if (!available.length) {
      const empty = document.createElement("div");
      empty.className = "notification-category-message";
      empty.textContent = "Категории не найдены";
      resultsElement.append(empty);
      return;
    }
    available.forEach(category => {
      const option = document.createElement("button");
      option.className = "notification-category-result";
      option.type = "button";
      option.textContent = category.name;
      option.addEventListener("click", () => {
        const current = notificationPreferences.get(String(channel.id))?.notify_categories || [];
        if (current.some(item => String(item.id) === String(category.id))) return;
        if (current.length >= 20) {
          alert("Можно выбрать не более 20 категорий для одного стримера.");
          return;
        }
        saveNotificationPreference(channel, "notify_categories", [
          ...current, { id: Number(category.id), name: category.name.trim() }
        ]);
      });
      resultsElement.append(option);
    });
  } catch (error) {
    if (sequence !== categorySearchSequence || !resultsElement.isConnected) return;
    resultsElement.replaceChildren();
    const message = document.createElement("div");
    message.className = "notification-category-message";
    message.textContent = "Ошибка поиска категорий: " + error.message;
    resultsElement.append(message);
  }
}

const VAPID_PUBLIC_KEY = "BPtfbscRlYapKXWStNIl7L6XerypeKOmqBXbE5juPz5XjYDc4lKTindOFnsdZUyZu28B2u_22x1diGPN6NF8_LU";
function urlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}
async function enablePushNotifications() {
  const label = document.getElementById("notificationsLabel");
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    label.textContent = "Push не поддерживается";
    return;
  }
  if (Notification.permission === "denied") {
    label.textContent = "Разреши уведомления в браузере";
    return;
  }
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) {
    label.textContent = "Сначала войди через Kick";
    return;
  }
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") {
    label.textContent = "Уведомления выключены";
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });
    }
    const response = await supabaseFunctionFetch(PUSH_FUNCTION_URL, {
      action: "subscribe",
      subscription: subscription.toJSON(),
      language: window.StreamNotifyI18n?.language === "ru" ? "ru" : "en"
    }, { token: session.access_token, signal: channelPollingController?.signal });
    await readSupabaseFunctionJson(response, "Не удалось сохранить Push-подписку");
    label.textContent = "Уведомления включены";
  } catch (error) {
    console.error("Push subscription failed:", error);
    label.textContent = "Ошибка Push: " + error.message;
  }
}
document.getElementById("notificationsButton").addEventListener("click", enablePushNotifications);
updateNotificationsLabel();


const TELEGRAM_FUNCTION_URL = SUPABASE_URL + "/functions/v1/telegram-bot";
let telegramConnected = false;
let telegramBusy = false;
let telegramStatusCheckedAt = 0;
let telegramStatusPromise = null;
let telegramStartUrl = null;

async function telegramAccountAction(action) {
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) throw new Error("Войди через Kick.");
  const response = await supabaseFunctionFetch(TELEGRAM_FUNCTION_URL, { action }, {
    token: session.access_token,
    signal: channelPollingController?.signal
  });
  return readSupabaseFunctionJson(response, "Ошибка подключения Telegram");
}

async function refreshTelegramStatus(force = false) {
  if (!localStorage.getItem(KICK_SESSION_KEY)) {
    telegramConnected = false;
    const label = document.getElementById("telegramLabel");
    if (label) label.textContent = "Подключить Telegram";
    return;
  }
  if (!force && Date.now() - telegramStatusCheckedAt < 15000) return;
  if (telegramStatusPromise) return telegramStatusPromise;
  telegramStatusPromise = (async () => {
    try {
      const result = await telegramAccountAction("link_status");
      telegramConnected = result.connected === true;
      telegramStatusCheckedAt = Date.now();
      const label = document.getElementById("telegramLabel");
      if (label) label.textContent = telegramConnected ? "Telegram подключён" : "Подключить Telegram";
      const button = document.getElementById("telegramButton");
      if (button) button.setAttribute("aria-label", telegramConnected ? "Отключить Telegram" : "Подключить Telegram");
    } catch (error) {
      if (error.name !== "AbortError") console.warn("Telegram status check failed:", error);
    } finally {
      telegramStatusPromise = null;
    }
  })();
  return telegramStatusPromise;
}

function waitForTelegramLink() {
  return new Promise(resolve => {
    let attempts = 0;
    const poll = async () => {
      attempts += 1;
      try {
        const result = await telegramAccountAction("link_status");
        if (result.connected) {
          telegramConnected = true;
          telegramStatusCheckedAt = Date.now();
          document.getElementById("telegramLabel").textContent = "Telegram подключён";
          document.getElementById("telegramButton").setAttribute("aria-label", "Отключить Telegram");
          resolve(true);
          return;
        }
      } catch (error) {
        if (error.name !== "AbortError") console.warn("Telegram link check failed:", error);
      }
      if (attempts >= 150) {
        document.getElementById("telegramLabel").textContent = "Подключить Telegram";
        resolve(false);
        return;
      }
      setTimeout(poll, 4000);
    };
    setTimeout(poll, 2500);
  });
}

async function handleTelegramButton() {
  const button = document.getElementById("telegramButton");
  const label = document.getElementById("telegramLabel");
  if (telegramBusy) return;
  if (telegramConnected) {
    if (!confirm("Отключить Telegram от StreamNotify?")) return;
    telegramBusy = true;
    button.disabled = true;
    try {
      await telegramAccountAction("unlink");
      telegramConnected = false;
      telegramStatusCheckedAt = Date.now();
      label.textContent = "Подключить Telegram";
      button.setAttribute("aria-label", "Подключить Telegram");
    } catch (error) {
      alert("Не удалось отключить Telegram: " + error.message);
    } finally {
      telegramBusy = false;
      button.disabled = false;
    }
    return;
  }

  telegramBusy = true;
  button.disabled = true;
  label.textContent = "Подключение…";
  try {
    const result = await telegramAccountAction("link_start");
    const startUrl = new URL(result.telegram_url);
    const startPayload = startUrl.searchParams.get("start");
    const botUsername = result.bot_username || startUrl.pathname.split("/").filter(Boolean).pop();
    if (!startPayload || !botUsername) throw new Error("Не удалось получить команду подключения Telegram.");
    const startCommand = "/start " + startPayload;

    const commandInput = document.getElementById("telegramStartCommand");
    const botHint = document.getElementById("telegramBotHint");
    const dialog = document.getElementById("telegramDialog");
    commandInput.value = startCommand;
    telegramStartUrl = startUrl.toString();
    botHint.textContent = "Бот: @" + botUsername + " · Нажми «Открыть Telegram» — ссылка предложит открыть приложение. Если оно не установлено, откроется веб-версия.";
    dialog.showModal();
    label.textContent = "Ожидаем подтверждение…";
    const linked = await waitForTelegramLink();
    if (linked) {
      await syncNotificationLanguage();
      const dialog = document.getElementById("telegramDialog");
      if (dialog.open) dialog.close();
      alert("Telegram успешно подключён! Теперь уведомления о новых эфирах будут приходить в бот.");
    } else {
      label.textContent = "Подключить Telegram";
      alert("Не получили подтверждение от Telegram. Открой бота и нажми Start. Ссылка действует 10 минут — при необходимости создай новую.");
    }
  } catch (error) {
    label.textContent = "Подключить Telegram";
    alert("Не удалось подключить Telegram: " + error.message);
  } finally {
    telegramBusy = false;
    button.disabled = false;
  }
}

document.getElementById("telegramButton").addEventListener("click", handleTelegramButton);


document.getElementById("closeTelegramDialog").addEventListener("click", () => {
  document.getElementById("telegramDialog").close();
});
document.getElementById("copyTelegramCommand").addEventListener("click", async () => {
  const input = document.getElementById("telegramStartCommand");
  input.focus();
  input.select();
  try {
    await navigator.clipboard.writeText(input.value);
    document.getElementById("copyTelegramCommand").textContent = "Скопировано";
  } catch {
    document.execCommand("copy");
    document.getElementById("copyTelegramCommand").textContent = "Скопируй Ctrl+C";
  }
});
document.getElementById("openTelegramApp").addEventListener("click", () => {
  if (!telegramStartUrl) return;
  window.open(telegramStartUrl, "_blank", "noopener");
});
