const NOTIFICATION_PREFERENCES_CACHE_KEY = "streamhub.notification-preferences.v1";
function restoreNotificationPreferencesCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(NOTIFICATION_PREFERENCES_CACHE_KEY) || "null");
    if (!cached || typeof cached !== "object" || Array.isArray(cached)) return;
    for (const [id, value] of Object.entries(cached)) {
      if (value && typeof value.notify_live === "boolean" && typeof value.notify_category === "boolean") {
        notificationPreferences.set(String(id), value);
      }
    }
  } catch (error) {
    console.warn("Notification preferences cache could not be restored:", error);
  }
}
function persistNotificationPreferencesCache() {
  try {
    localStorage.setItem(NOTIFICATION_PREFERENCES_CACHE_KEY, JSON.stringify(Object.fromEntries(notificationPreferences)));
  } catch (error) {
    console.warn("Notification preferences cache could not be saved:", error);
  }
}
restoreNotificationPreferencesCache();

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
const PUSH_FUNCTION_URL = SUPABASE_URL + "/functions/v1/streamhub-push";
async function pushAccountAction(action, payload = {}, { signal = channelPollingController?.signal } = {}) {
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) throw new Error("Войди через Kick.");
  const response = await supabaseFunctionFetch(PUSH_FUNCTION_URL, { action, ...payload }, {
    token: session.access_token,
    signal
  });
  return readSupabaseFunctionJson(response, "Ошибка настроек уведомлений");
}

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
    localStorage.removeItem(NOTIFICATION_PREFERENCES_CACHE_KEY);
    return;
  }
  try {
    const result = await pushAccountAction("preferences_get", {}, { signal: signal || channelPollingController?.signal });
    if (generation !== channelPollingGeneration) return;
    notificationPreferences.clear();
    for (const item of result.preferences || []) {
      notificationPreferences.set(String(item.channel_id), {
        notify_live: item.notify_live !== false,
        notify_category: item.notify_category === true
      });
    }
    persistNotificationPreferencesCache();
  } catch (error) {
    if (generation === channelPollingGeneration && error.name !== "AbortError") {
      console.error("Notification preferences load failed:", error);
    }
  }
  if (generation === channelPollingGeneration) render();
}

async function saveNotificationPreference(channel, key, enabled) {
  const id = String(channel.id);
  const previous = notificationPreferences.get(id) || { notify_live: true, notify_category: false };
  const next = { ...previous, [key]: enabled };
  notificationPreferences.set(id, next);
  persistNotificationPreferencesCache();
  render();
  try {
    await pushAccountAction("preferences_update", { channel_id: id, preference: key, enabled });
  } catch (error) {
    notificationPreferences.set(id, previous);
    persistNotificationPreferencesCache();
    render();
    alert("Не удалось сохранить настройку уведомлений: " + error.message);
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
      subscription: subscription.toJSON()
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
