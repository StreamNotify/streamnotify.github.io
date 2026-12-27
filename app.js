const SUPABASE_URL = "https://srzyvxhmdrobxaeesgna.supabase.co";
const SUPABASE_KEY = "sb_publishable_f8kiErzZozUhnKy1Ml_emw_BGKeE5uf";
const platforms = ["Twitch", "Kick"];
let channels = [];
let clipsSelectedChannelIds = new Set();
let clipsData = [];
let clipsLoading = false;
let clipsErrorMessage = "";
let clipsErrorCount = 0;
let clipsProgressMessage = "";
let clipsDisplayLimit = 20;
let clipsMinViewsValue = null;
let clipsMaxViewsValue = null;
let clipsHasLoaded = false;
let clipsRequestId = 0;
let clipsRequestPlatform = null;
const notificationPreferences = new Map();
let activePlatform = "all";
let deleteSelectionMode = false;
const selectedDeleteIds = new Set();
let remoteReady = false;
const lastConfirmedStatuses = new Map();
const channelOfflineTimes = new Map();
const channelStatuses = new Proxy(new Map(), {
  get(target, property) {
    if (property === "set") return (id, status) => {
      const key = String(id);
      if (status === "online" || status === "offline") {
        lastConfirmedStatuses.set(key, status);
      }
      target.set(key, status);
      return channelStatuses;
    };
    const value = Reflect.get(target, property, target);
    return typeof value === "function" ? value.bind(target) : value;
  }
});
const channelAvatars = new Map();
const channelDetails = new Map();
let detailsCheckTimer = null;
let detailsCheckRunning = false;
let streamDurationTimer = null;
let channelStatesTimer = null;
let twitchCheckTimer = null;
let kickCheckTimer = null;

const grid = document.getElementById("streamerGrid");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const dialog = document.getElementById("addDialog");
const form = document.getElementById("addForm");

async function kickApi(action, payload = {}) {
  let session = null;
  try { session = JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch {}
  if (!session?.access_token) throw new Error("Войди через Kick, чтобы работать со своим списком.");
  const send = token => fetch(KICK_FUNCTION_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + token },
    body: JSON.stringify({ action, ...payload })
  });
  let response = await send(session.access_token);
  if (response.status === 401 && session.refresh_token) {
    const refreshResponse = await fetch(KICK_FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
      body: JSON.stringify({ action: "refresh_kick_token", refresh_token: session.refresh_token })
    });
    const refreshed = await refreshResponse.json();
    if (!refreshResponse.ok) {
      localStorage.removeItem(KICK_SESSION_KEY);
      kickProfileData = null;
      channels = [];
      remoteReady = false;
      renderKickProfile();
      render();
      throw new Error("Сессия Kick истекла. Войди снова.");
    }
    session = { access_token: refreshed.access_token, refresh_token: refreshed.refresh_token, expires_at: Date.now() + (refreshed.expires_in || 3600) * 1000 };
    localStorage.setItem(KICK_SESSION_KEY, JSON.stringify(session));
    kickProfileData = refreshed.user;
    renderKickProfile();
    response = await send(session.access_token);
  }
  if (response.status === 401) {
    localStorage.removeItem(KICK_SESSION_KEY);
    kickProfileData = null;
    channels = [];
    remoteReady = false;
    renderKickProfile();
    render();
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Ошибка запроса");
  return result;
}
async function loadChannelAvatars() {
  const targets = channels.filter(channel => channel.platform === "Kick");
  if (!targets.length) return;
  try {
    const response = await fetch(KICK_FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
      body: JSON.stringify({ action: "channel_avatars", channels: targets.map(channel => ({ url: channel.url, platform: channel.platform })) })
    });
    if (!response.ok) throw new Error("Avatar lookup failed: " + response.status);
    const result = await response.json();
    for (const [url, picture] of Object.entries(result.avatars || {})) {
      if (typeof picture === "string" && picture.startsWith("https://")) channelAvatars.set(url, picture);
    }
    render();
  } catch (error) {
    console.error("Channel avatar lookup failed:", error);
  }
}

async function loadRemoteChannels() {
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) {
    channels = [];
    multiStreamIds = [];
    clipsSelectedChannelIds.clear();
    clipsData = [];
    channelOfflineTimes.clear();
    if (channelStatesTimer) {
      clearInterval(channelStatesTimer);
      channelStatesTimer = null;
    }
    remoteReady = false;
    render();
    return;
  }
  // Профиль и список каналов не зависят друг от друга — загружаем одновременно.
  const profilePromise = kickApi("profile_get")
    .then(profileResult => {
      kickProfileData = profileResult.user;
      renderKickProfile();
    })
    .catch(error => console.error("Kick profile load failed:", error));

  try {
    const result = await kickApi("channels_list");
    channels = Array.isArray(result.channels)
      ? result.channels.filter(channel =>
          platforms.includes(channel.platform) &&
          typeof channel.name === "string" &&
          validatedChannelUrl(channel.url, channel.platform) &&
          channel.name.toLowerCase() === new URL(channel.url).pathname.split("/").filter(Boolean)[0]?.toLowerCase()
        )
      : [];
    clipsSelectedChannelIds = new Set();
    remoteReady = true;
  } catch (error) {
    console.error(error);
    channels = [];
    remoteReady = false;
  }

  render();
  renderClipsPanel();

  if (!remoteReady) {
    await profilePromise;
    return;
  }

  // Все последующие запросы используют уже загруженный список каналов,
  // но между собой независимы — запускаем их параллельно.
  const backgroundTasks = [
    loadNotificationPreferences(),
    loadMultiStreamPreferences(),
    loadChannelStates(),
    loadChannelAvatars(),
    checkTwitchStatuses(),
    checkKickStatuses(),
    checkStreamDetails()
  ];
  if (!channelStatesTimer) channelStatesTimer = setInterval(loadChannelStates, 60000);
  void Promise.allSettled(backgroundTasks);
  await profilePromise;
}
async function deleteChannel(channel) {
  if (!confirm("Удалить канал «" + channel.name + "» из твоего списка?")) return;
  try {
    await kickApi("channels_delete", { id: String(channel.id) });
    channels = channels.filter(item => String(item.id) !== String(channel.id));
    clipsSelectedChannelIds.delete(String(channel.id));
    multiStreamIds = multiStreamIds.filter(id => id !== String(channel.id));
    await saveMultiStream();
    channelStatuses.delete(String(channel.id));
    channelOfflineTimes.delete(String(channel.id));
    render();
    renderClipsPanel();
  } catch (error) {
    console.error("Channel delete failed:", error);
    alert("Не удалось удалить канал: " + error.message);
  }
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port ? url.href : null;
  } catch { return null; }
}
function validatedChannelUrl(value, platform) {
  const safe = safeUrl(value);
  if (!safe) return null;
  try {
    const url = new URL(safe);
    const host = url.hostname.toLowerCase();
    const allowed = platform === "Twitch"
      ? host === "twitch.tv" || host === "www.twitch.tv"
      : platform === "Kick"
        ? host === "kick.com" || host === "www.kick.com"
        : false;
    const parts = url.pathname.split("/").filter(Boolean);
    return allowed && parts.length === 1 && /^[a-zA-Z0-9_.-]{1,60}$/.test(parts[0]) ? url.href : null;
  } catch { return null; }
}
async function loadPublicStats() {
  try {
    const response = await fetch(KICK_FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
      body: JSON.stringify({ action: "public_stats" })
    });
    if (!response.ok) throw new Error("Stats request failed: " + response.status);
    const result = await response.json();
    const userCount = document.getElementById("userCount");
    if (userCount) {
      if (localStorage.getItem(KICK_SESSION_KEY)) {
        const ownViewers = channels.reduce((sum, channel) => {
          const details = channelDetails.get(channel.url);
          return sum + (details?.isLive && Number.isFinite(details.viewers) ? Math.max(0, Number(details.viewers)) : 0);
        }, 0);
        userCount.textContent = ownViewers.toLocaleString("ru-RU");
      } else {
        userCount.textContent = Number.isFinite(result.viewers) ? Number(result.viewers).toLocaleString("ru-RU") : "—";
      }
    }
    if (!localStorage.getItem(KICK_SESSION_KEY)) {
      document.getElementById("totalCount").textContent = Number.isFinite(result.streamers) ? result.streamers : "—";
      document.getElementById("onlineCount").textContent = Number.isFinite(result.online) ? result.online : "—";
    }
  } catch (error) {
    console.error("Public streamer stats failed:", error);
    const userCount = document.getElementById("userCount");
    if (userCount) userCount.textContent = "—";
    if (!localStorage.getItem(KICK_SESSION_KEY)) {
      document.getElementById("totalCount").textContent = "—";
      document.getElementById("onlineCount").textContent = "—";
    }
  }
}

function parseStreamUptime(value) {
  const units = { day: 86400, days: 86400, hour: 3600, hours: 3600, minute: 60, minutes: 60, second: 1, seconds: 1 };
  const matches = [...String(value || "").matchAll(/(\d+)\s*(days?|hours?|minutes?|seconds?)\b/gi)];
  if (!matches.length) return null;
  return matches.reduce((total, match) => total + Number(match[1]) * units[match[2].toLowerCase()], 0);
}
function formatStreamDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map(value => String(value).padStart(2, "0")).join(":");
}
function updateStreamDurations() {
  const now = Date.now();
  document.querySelectorAll(".streamer-duration[data-started-at]").forEach(element => {
    const startedAt = Number(element.dataset.startedAt);
    if (!Number.isFinite(startedAt)) return;
    element.textContent = formatStreamDuration((now - startedAt) / 1000);
  });
}

function syncAuthLayout() {
  let loggedIn = false;
  try {
    loggedIn = !!localStorage.getItem(KICK_SESSION_KEY);
  } catch (error) {
    console.error("Could not read the Kick session:", error);
  }
  for (const element of [document.documentElement, document.body]) {
    if (!element) continue;
    element.classList.toggle("logged-in", loggedIn);
    element.classList.toggle("logged-out", !loggedIn);
  }
  return loggedIn;
}

function render() {
  const loggedIn = syncAuthLayout();
  const query = searchInput.value.trim().toLocaleLowerCase("ru");
  const visible = channels.filter(channel =>
    (activePlatform === "all" || channel.platform === activePlatform) &&
    (channel.name.toLocaleLowerCase("ru").includes(query) || channel.platform.toLocaleLowerCase("ru").includes(query))
  ).sort((a, b) => {
    const isOnline = channel => {
      const id = String(channel.id);
      const currentStatus = channelStatuses.get(id);
      const displayedStatus = currentStatus === "checking" ? lastConfirmedStatuses.get(id) : currentStatus;
      return displayedStatus === "online";
    };
    return Number(isOnline(b)) - Number(isOnline(a));
  });
  grid.replaceChildren();
  visible.forEach(channel => {
    const card = document.createElement("article");
    card.className = "streamer-card";
    card.classList.add(channel.platform === "Kick" ? "platform-kick" : "platform-twitch");
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    const avatarImage = document.createElement("img");
    avatarImage.className = "avatar-image";
    avatarImage.alt = "";
    avatarImage.loading = "lazy";
    const avatarSlug = channel.name.trim();
    const provider = channel.platform.toLowerCase();
    avatarImage.src = channelAvatars.get(channel.url) || ("https://unavatar.io/" + provider + "/" + encodeURIComponent(avatarSlug));
    avatarImage.onerror = () => {
      avatarImage.remove();
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      const path = document.createElementNS(svgNS, "path");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      path.setAttribute("fill", channel.platform === "Kick" ? "#53fc18" : "currentColor");
      path.setAttribute("d", channel.platform === "Twitch"
        ? "M3 2 1 6v15h5v3h3l3-3h4l7-7V2H3zm18 11-4 4h-5l-3 3v-3H5V4h16v9zM10 7h2v5h-2zm5 0h2v5h-2z"
        : "M4 3h6v6h2V6h3V3h5v6h-3v3h-3v3h3v3h3v3h-6v-3h-2v3H6V3z");
      svg.append(path);
      avatar.append(svg);
      avatar.classList.add("platform-avatar");
    };
    avatar.append(avatarImage);
    const info = document.createElement("div");
    info.className = "streamer-info";
    const details = channelDetails.get(channel.url);
    const name = document.createElement("div");
    name.className = "streamer-name";
    const nameLabel = document.createElement("span");
    nameLabel.className = "streamer-name-text";
    nameLabel.textContent = details?.displayName || channel.name;
    name.append(nameLabel);
    info.append(name);
    const liveDetails = document.createElement("div");
    liveDetails.className = "streamer-live-details" + (details?.isLive ? "" : " hidden");
    const detailMeta = document.createElement("div");
    detailMeta.className = "streamer-live-meta";
    const viewers = document.createElement("span");
    viewers.className = "streamer-viewers";
    viewers.textContent = details?.isLive && Number.isFinite(details.viewers) ? "● " + Number(details.viewers).toLocaleString("ru-RU") + " зрителей" : "";
    const category = document.createElement("span");
    category.className = "streamer-category";
    category.textContent = details?.category || "";
    detailMeta.append(viewers, category);
    const streamTitle = document.createElement("div");
    streamTitle.className = "streamer-live-title";
    streamTitle.textContent = details?.title || "";
    streamTitle.title = details?.title || "";
    liveDetails.append(detailMeta, streamTitle);
    info.append(liveDetails);
    const statusWrap = document.createElement("div");
    statusWrap.className = "streamer-status-wrap";
    const status = document.createElement("span");
    status.className = "streamer-status";
    const channelStatus = channelStatuses.get(String(channel.id));
    const displayedStatus = channelStatus === "checking"
      ? lastConfirmedStatuses.get(String(channel.id))
      : channelStatus;
    if (["Twitch", "Kick"].includes(channel.platform)) {
      status.textContent = displayedStatus === "online" ? "В эфире"
        : displayedStatus === "offline" ? "Не в эфире"
        : displayedStatus === "error" ? "Ошибка проверки"
        : "Загружается...";
      status.dataset.status = displayedStatus || "unsupported";
    } else {
      status.textContent = "Не проверяется";
      status.dataset.status = "unsupported";
    }
    statusWrap.append(status);
    const startedAtMs = details?.isLive && typeof details.startedAt === "string" ? Date.parse(details.startedAt) : NaN;
    if (Number.isFinite(startedAtMs)) {
      const duration = document.createElement("span");
      duration.className = "streamer-duration";
      duration.dataset.startedAt = String(startedAtMs);
      const startedLabel = new Intl.DateTimeFormat("ru-RU", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
      }).format(new Date(startedAtMs)).replace(", ", " в ");
      const tooltip = "Эфир начался " + startedLabel;
      status.title = tooltip;
      duration.title = tooltip;
      statusWrap.append(duration);
    } else if (displayedStatus === "offline") {
      const offlineStartedAt = channelOfflineTimes.get(String(channel.id));
      if (Number.isFinite(offlineStartedAt)) {
        const endedLabel = new Intl.DateTimeFormat("ru-RU", {
          day: "2-digit", month: "2-digit", year: "numeric",
          hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).format(new Date(offlineStartedAt)).replace(", ", " в ");
        status.textContent = "Последний эфир закончился " + endedLabel;
      }
    }
    const actions = document.createElement("div");
    actions.className = "streamer-actions";
    const link = document.createElement("a");
    link.className = "platform-link " + (channel.platform === "Kick" ? "platform-link-kick" : "platform-link-twitch");
    link.href = channel.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.innerHTML = channel.platform === "Kick"
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h6v6h2V6h3V3h5v6h-3v3h-3v3h3v3h3v3h-6v-3h-2v3H6V3z"></path></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 2 1 6v15h5v3h3l3-3h4l7-7V2H3zm18 11-4 4h-5l-3 3v-3H5V4h16v9zM10 7h2v5h-2zm5 0h2v5h-2z"></path></svg>';
    link.title = "Открыть канал " + channel.name;
    link.setAttribute("aria-label", "Открыть канал " + channel.name);
    card.classList.toggle("delete-selection-mode", deleteSelectionMode);
    card.classList.toggle("delete-selected", selectedDeleteIds.has(String(channel.id)));
    card.setAttribute("aria-selected", selectedDeleteIds.has(String(channel.id)) ? "true" : "false");
    card.tabIndex = deleteSelectionMode ? 0 : -1;
    card.addEventListener("click", event => {
      if (!deleteSelectionMode || event.target.closest(".streamer-actions")) return;
      toggleDeleteSelection(channel);
    });
    card.addEventListener("keydown", event => {
      if (deleteSelectionMode && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        toggleDeleteSelection(channel);
      }
    });
    if (["Twitch", "Kick"].includes(channel.platform)) {
      const multiAdd = document.createElement("button");
      multiAdd.className = "icon-button multi-add";
      multiAdd.type = "button";
      multiAdd.textContent = multiStreamIds.includes(String(channel.id)) ? "✓" : "+";
      multiAdd.title = multiStreamIds.includes(String(channel.id)) ? "Убрать из мультистрима" : "Добавить в мультистрим";
      multiAdd.setAttribute("aria-label", multiAdd.title + ": " + channel.name);
      multiAdd.addEventListener("click", () => toggleMultiStream(channel));

      if (localStorage.getItem(KICK_SESSION_KEY)) {
        const notificationMenu = document.createElement("details");
        notificationMenu.className = "notification-menu";
        const trigger = document.createElement("summary");
        trigger.className = "icon-button notification-trigger";
        trigger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>';
        trigger.title = "Настройки уведомлений";
        trigger.setAttribute("aria-label", "Настройки уведомлений для " + channel.name);
        const settings = document.createElement("div");
        settings.className = "notification-settings";
        const menuTitle = document.createElement("div");
        menuTitle.className = "notification-menu-title";
        menuTitle.textContent = "Уведомления";
        settings.append(menuTitle);
        const prefs = notificationPreferences.get(String(channel.id)) || { notify_live: true, notify_category: false };
        notificationMenu.classList.toggle("notifications-all-enabled", prefs.notify_live && prefs.notify_category);
        notificationMenu.classList.toggle("notifications-none-enabled", !prefs.notify_live && !prefs.notify_category);
        [
          { key: "notify_live", label: "Начало трансляции" },
          { key: "notify_category", label: "Смена категории" }
        ].forEach(item => {
          const setting = document.createElement("label");
          setting.className = "notification-option";
          const checkbox = document.createElement("input");
          checkbox.type = "checkbox";
          checkbox.checked = Boolean(prefs[item.key]);
          checkbox.addEventListener("change", () => saveNotificationPreference(channel, item.key, checkbox.checked));
          const caption = document.createElement("span");
          caption.textContent = item.label;
          setting.append(checkbox, caption);
          settings.append(setting);
        });
        notificationMenu.append(trigger, settings);
        actions.append(link, multiAdd, notificationMenu);
      } else {
        actions.append(link, multiAdd);
      }
    } else {
      actions.append(link);
    }
    card.append(avatar, info, statusWrap, actions);
    grid.append(card);
  });
  const loggedInForStats = !!localStorage.getItem(KICK_SESSION_KEY);
  document.querySelector(".stats").classList.toggle("hidden", !loggedInForStats);
  if (loggedInForStats) {
    document.getElementById("totalCount").textContent = channels.length;
    document.getElementById("onlineCount").textContent = channels.filter(channel => {
      if (!["Twitch", "Kick"].includes(channel.platform)) return false;
      const id = String(channel.id);
      const currentStatus = channelStatuses.get(id);
      const displayedStatus = currentStatus === "checking" ? lastConfirmedStatuses.get(id) : currentStatus;
      return displayedStatus === "online";
    }).length;
    const totalViewers = channels.reduce((sum, channel) => {
      const details = channelDetails.get(channel.url);
      return sum + (details?.isLive && Number.isFinite(details.viewers) ? Math.max(0, Number(details.viewers)) : 0);
    }, 0);
    document.getElementById("userCount").textContent = totalViewers.toLocaleString("ru-RU");
  }
  emptyState.classList.toggle("hidden", visible.length > 0);
  renderMultiStream();
  document.getElementById("emptyTitle").textContent = channels.length && !visible.length ? "Ничего не найдено" : "Здесь пока пусто";
  document.getElementById("emptyDescription").textContent = channels.length && !visible.length ? "Попробуй изменить запрос или выбрать другую платформу." : "Добавь первого стримера — соберём все каналы в одной ленте.";
  const loggedIn = !!localStorage.getItem(KICK_SESSION_KEY);
  document.getElementById("addButton").classList.toggle("hidden", !loggedIn);
  document.getElementById("bulkDeleteGroup").classList.toggle("hidden", !loggedIn);
  document.getElementById("bulkDeleteToggle").classList.toggle("active", deleteSelectionMode);
  document.getElementById("bulkDeleteToggle").title = deleteSelectionMode ? "Режим выбора включён" : "Выбрать стримеров для удаления";
  document.getElementById("bulkDeleteToggle").setAttribute("aria-label", deleteSelectionMode ? "Выключить режим выбора" : "Выбрать стримеров для удаления");
  document.getElementById("bulkDeleteHint").classList.toggle("hidden", !deleteSelectionMode || selectedDeleteIds.size > 0);
  document.getElementById("bulkDeleteConfirm").classList.toggle("hidden", !deleteSelectionMode || selectedDeleteIds.size === 0);
  document.getElementById("bulkDeleteConfirm").textContent = "Удалить выбранные (" + selectedDeleteIds.size + ")";
  document.getElementById("bulkDeleteConfirm").disabled = selectedDeleteIds.size === 0;
  document.getElementById("emptyAddButton").classList.toggle("hidden", !loggedIn || (channels.length > 0 && !visible.length));
  if (!loggedIn) document.getElementById("emptyDescription").textContent = "Войди через Kick — твой личный список стримеров будет доступен только в твоём аккаунте.";
  updateStreamDurations();
  if (!streamDurationTimer) streamDurationTimer = setInterval(updateStreamDurations, 1000);
}
let multiStreamIds = [];
let multiStreamSaveQueue = Promise.resolve();
async function loadMultiStreamPreferences() {
  try {
    const result = await kickApi("multi_stream_get");
    multiStreamIds = result.has_preferences && Array.isArray(result.channel_ids)
      ? result.channel_ids.map(String)
      : [];
  } catch (error) {
    console.error("Multi-stream preferences load failed:", error);
    multiStreamIds = [];
  }
  render();
  renderMultiStream();
}
function saveMultiStream() {
  const snapshot = [...multiStreamIds];
  multiStreamSaveQueue = multiStreamSaveQueue.then(async () => {
    await kickApi("multi_stream_save", { channel_ids: snapshot });
  }).catch(async error => {
    console.error("Multi-stream preferences save failed:", error);
    alert("Не удалось сохранить мультистрим в Supabase: " + error.message);
    await loadMultiStreamPreferences();
  });
  return multiStreamSaveQueue;
}
function toggleMultiStream(channel) {
  const id = String(channel.id);
  multiStreamIds = multiStreamIds.includes(id)
    ? multiStreamIds.filter(item => item !== id)
    : [...multiStreamIds, id];
  saveMultiStream();
  render();
  renderMultiStream();
}
function getMultiEmbed(channel) {
  try {
    const safe = validatedChannelUrl(channel.url, channel.platform);
    if (!safe) return null;
    const url = new URL(safe);
    const slug = url.pathname.split("/").filter(Boolean)[0];
    if (channel.platform === "Twitch") {
      return "https://player.twitch.tv/?channel=" + encodeURIComponent(slug) + "&parent=" + encodeURIComponent(location.hostname) + "&autoplay=true&muted=true";
    }
    if (channel.platform === "Kick") {
      return "https://player.kick.com/" + encodeURIComponent(slug) + "?muted=true";
    }
  } catch {}
  return null;
}
function renderMultiStream() {
  const root = document.getElementById("multiStreamGrid");
  if (!root) return;
  const selected = multiStreamIds.map(id => channels.find(channel => String(channel.id) === id)).filter(Boolean);
  const renderedIds = Array.from(root.children, card => card.dataset.channelId);
  const selectedIds = selected.map(channel => String(channel.id));
  if (renderedIds.length === selectedIds.length && renderedIds.every((id, index) => id === selectedIds[index])) {
    document.getElementById("multiStreamEmpty").classList.toggle("hidden", selected.length > 0);
    root.classList.toggle("hidden", selected.length === 0);
    return;
  }
  root.replaceChildren();
  selected.forEach(channel => {
    const card = document.createElement("article");
    card.className = "multi-stream-card";
    card.dataset.channelId = String(channel.id);
    card.draggable = true;
    card.addEventListener("dragstart", event => {
      event.dataTransfer.setData("text/plain", String(channel.id));
      event.dataTransfer.effectAllowed = "move";
      card.classList.add("dragging");
    });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));
    card.addEventListener("dragover", event => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; });
    card.addEventListener("drop", event => {
      event.preventDefault();
      const draggedId = event.dataTransfer.getData("text/plain");
      const from = multiStreamIds.indexOf(draggedId);
      const to = multiStreamIds.indexOf(String(channel.id));
      if (from < 0 || to < 0 || from === to) return;
      const reordered = [...multiStreamIds];
      reordered.splice(from, 1);
      reordered.splice(to, 0, draggedId);
      multiStreamIds = reordered;
      saveMultiStream();
      renderMultiStream();
    });
    const head = document.createElement("div");
    head.className = "multi-stream-head";
    const title = document.createElement("span");
    title.textContent = channel.name + " · " + channel.platform;
    const actions = document.createElement("div");
    actions.className = "multi-stream-actions";
    const open = document.createElement("a");
    open.className = "open-link";
    open.href = channel.url;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.textContent = "Открыть";
    const remove = document.createElement("button");
    remove.className = "icon-button";
    remove.type = "button";
    remove.textContent = "×";
    remove.title = "Убрать из мультистрима";
    remove.addEventListener("click", () => toggleMultiStream(channel));
    actions.append(open, remove);
    head.append(title, actions);
    card.append(head);
    const embed = getMultiEmbed(channel);
    if (embed) {
      const player = document.createElement("div");
      player.className = "multi-stream-player" + (channel.platform === "Kick" ? " kick-player" : "");
      const frame = document.createElement("iframe");
      frame.src = embed;
      frame.title = "Стрим " + channel.name;
      frame.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      frame.allowFullscreen = true;
      frame.loading = "lazy";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      if (channel.platform === "Kick") {
        frame.className = "kick-player-frame";
        const resizeKickPlayer = () => {
          const scale = player.clientWidth / 769;
          frame.style.transform = "scale(" + scale + ")";
        };
        const observer = new ResizeObserver(resizeKickPlayer);
        observer.observe(player);
        resizeKickPlayer();
      }
      player.append(frame);
      card.append(player);
    } else {
      const unavailable = document.createElement("div");
      unavailable.className = "multi-stream-unavailable";
      unavailable.textContent = "Эта платформа не предоставляет совместимый встроенный плеер.";
      card.append(unavailable);
    }
    root.append(card);
  });
  document.getElementById("multiStreamEmpty").classList.toggle("hidden", selected.length > 0);
  root.classList.toggle("hidden", selected.length === 0);
}

function formatClipDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Дата неизвестна";
  return date.toLocaleString("ru-RU", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function formatClipDuration(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function renderClipRequestFilters(channel) {
  const period = document.getElementById("clipsPeriod");
  if (!period) return;
  const periods = [
    ["last_day", "За 24 часа"],
    ["last_week", "За неделю"],
    ["last_month", "За месяц"],
    ["all_time", "За всё время"]
  ];
  if (channel?.platform !== clipsRequestPlatform) {
    clipsRequestPlatform = channel?.platform || null;
    period.value = "all_time";
  }
  const current = period.value || "all_time";
  period.replaceChildren(...periods.map(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }));
  period.value = periods.some(([value]) => value === current) ? current : "all_time";
  period.disabled = !channel || clipsLoading;
}

function renderClipsPanel() {
  const results = document.getElementById("clipsResultsPanel");
  results?.classList.remove("hidden");
  const list = document.getElementById("clipsChannelList");
  if (!list) return;
  list.replaceChildren();

  const orderedChannels = [...channels].sort((a, b) =>
    Number(channelStatuses.get(String(b.id)) === "online") - Number(channelStatuses.get(String(a.id)) === "online")
  );
  for (const channel of orderedChannels) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "clips-channel-option" + (clipsSelectedChannelIds.has(String(channel.id)) ? " clips-channel-selected" : "");
    option.disabled = clipsLoading;
    option.setAttribute("aria-pressed", clipsSelectedChannelIds.has(String(channel.id)) ? "true" : "false");
    const name = document.createElement("span");
    name.className = "clips-channel-name";
    const channelDisplay = channelDetails.get(channel.url);
    if (channelStatuses.get(String(channel.id)) === "online") {
      const liveDot = document.createElement("span");
      liveDot.className = "clips-channel-live-dot";
      liveDot.setAttribute("aria-label", "В эфире");
      liveDot.title = "В эфире";
      name.append(liveDot);
    }
    const nameText = document.createElement("span");
    nameText.className = "clips-channel-name-text";
    nameText.textContent = channelDisplay?.displayName || channel.name;
    name.append(nameText);
    const platform = document.createElement("span");
    platform.className = "clips-channel-platform " + (channel.platform === "Kick" ? "kick" : "twitch");
    platform.textContent = channel.platform;
    option.append(name, platform);
    option.addEventListener("click", () => {
      if (clipsLoading) return;
      clipsSelectedChannelIds = new Set([String(channel.id)]);
      clipsData = [];
      clipsHasLoaded = false;
      clipsErrorMessage = "";
      clipsMinViewsValue = null;
      clipsMaxViewsValue = null;
      clipsDisplayLimit = 20;
      const query = document.getElementById("clipsQuery");
      if (query) query.value = "";
      renderClipsPanel();
    });
    list.append(option);
  }
  const selectedChannel = channels.find(channel => clipsSelectedChannelIds.has(String(channel.id))) || null;
  renderClipRequestFilters(selectedChannel);
  const searchButton = document.getElementById("clipsSearchButton");
  if (searchButton) {
    searchButton.disabled = !selectedChannel || clipsLoading;
    searchButton.classList.remove("hidden");
    searchButton.textContent = "Загрузить клипы";
  }
  const progressPanel = document.getElementById("clipsProgressPanel");
  progressPanel?.classList.add("hidden");
  const queryInput = document.getElementById("clipsQuery");
  if (queryInput) queryInput.disabled = clipsLoading || clipsData.length === 0;
  const title = document.getElementById("clipsResultsTitle");
  if (title) title.textContent = "Поиск клипов";
  renderClipsResults();
}
function renderClipsResults() {
  const grid = document.getElementById("clipsGrid");
  const empty = document.getElementById("clipsEmpty");
  if (!grid || !empty) return;
  const query = document.getElementById("clipsQuery").value.trim().toLocaleLowerCase("ru");
  const minViewsInput = document.getElementById("clipsMinViews");
  const maxViewsInput = document.getElementById("clipsMaxViews");
  const minViewsLabel = document.getElementById("clipsMinViewsLabel");
  const maxViewsLabel = document.getElementById("clipsMaxViewsLabel");
  const minViewsNumber = document.getElementById("clipsMinViewsNumber");
  const maxViewsNumber = document.getElementById("clipsMaxViewsNumber");
  const rangeTrack = document.getElementById("clipsViewsRangeTrack");
  const clipViewCounts = clipsData.map(clip => Math.max(0, Number(clip.viewCount) || 0));
  const minAvailableViews = clipViewCounts.length ? Math.min(...clipViewCounts) : 0;
  const maxAvailableViews = clipViewCounts.length ? Math.max(...clipViewCounts) : 0;
  if (clipsLoading || clipsMinViewsValue === null) {
    clipsMinViewsValue = minAvailableViews;
    clipsMaxViewsValue = maxAvailableViews;
  }
  clipsMinViewsValue = Math.min(maxAvailableViews, Math.max(minAvailableViews, clipsMinViewsValue));
  clipsMaxViewsValue = Math.min(maxAvailableViews, Math.max(clipsMinViewsValue, clipsMaxViewsValue ?? maxAvailableViews));
  for (const input of [minViewsInput, maxViewsInput]) {
    input.min = String(minAvailableViews);
    input.max = String(maxAvailableViews);
    input.step = "1";
  }
  minViewsInput.value = String(clipsMinViewsValue);
  maxViewsInput.value = String(clipsMaxViewsValue);
  if (minViewsLabel) minViewsLabel.textContent = "От " + clipsMinViewsValue.toLocaleString("ru-RU");
  if (maxViewsLabel) maxViewsLabel.textContent = "До " + clipsMaxViewsValue.toLocaleString("ru-RU");
  if (minViewsNumber) {
    minViewsNumber.min = String(minAvailableViews);
    minViewsNumber.max = String(maxAvailableViews);
    minViewsNumber.value = String(clipsMinViewsValue);
    minViewsNumber.disabled = clipsLoading || clipsData.length === 0;
  }
  if (maxViewsNumber) {
    maxViewsNumber.min = String(minAvailableViews);
    maxViewsNumber.max = String(maxAvailableViews);
    maxViewsNumber.value = String(clipsMaxViewsValue);
    maxViewsNumber.disabled = clipsLoading || clipsData.length === 0;
  }
  const span = maxAvailableViews - minAvailableViews || 1;
  const leftPercent = ((clipsMinViewsValue - minAvailableViews) / span) * 100;
  const rightPercent = ((clipsMaxViewsValue - minAvailableViews) / span) * 100;
  if (rangeTrack) rangeTrack.style.background = "linear-gradient(to right, #e5ece7 0%, #e5ece7 " + leftPercent + "%, #35c96b " + leftPercent + "%, #35c96b " + rightPercent + "%, #e5ece7 " + rightPercent + "%, #e5ece7 100%)";
  const queryInput = document.getElementById("clipsQuery");
  if (queryInput) queryInput.disabled = clipsLoading || clipsData.length === 0;
  minViewsInput.disabled = maxViewsInput.disabled = clipsLoading || clipsData.length === 0;
  const minViews = clipsMinViewsValue;
  const maxViews = clipsMaxViewsValue;
  const visible = clipsLoading ? [] : clipsData.filter(clip =>
    (Number(clip.viewCount) || 0) >= minViews &&
    (Number(clip.viewCount) || 0) <= maxViews &&
    (!query || [clip.title, clip.description, clip.game].filter(Boolean).join(" ").toLocaleLowerCase("ru").includes(query))
  );
  const displayed = visible.slice(0, clipsDisplayLimit);
  grid.replaceChildren();
  for (const clip of displayed) {
    const card = document.createElement("article");
    card.className = "clip-card";
    const link = document.createElement("a");
    link.className = "clip-thumbnail";
    let clipUrl = clip.platform === "Kick"
      ? "https://kick.com/" + encodeURIComponent(clip.broadcaster?.login || "") + "/clips/" + encodeURIComponent(clip.slug || clip.id || "")
      : "https://clips.twitch.tv/" + encodeURIComponent(clip.slug || "");
    try {
      const parsed = new URL(clip.url || clipUrl);
      const allowedHosts = clip.platform === "Kick"
        ? ["kick.com", "www.kick.com"]
        : ["clips.twitch.tv", "www.twitch.tv", "twitch.tv"];
      if (parsed.protocol === "https:" && allowedHosts.includes(parsed.hostname.toLowerCase())) clipUrl = parsed.href;
    } catch {}
    if (clip.platform !== "Kick") {
      link.href = clipUrl;
    }
    link.setAttribute("aria-label", clip.platform === "Kick" ? "Открыть клип Kick" : "Воспроизвести клип");
    const playClip = event => {
      event.preventDefault();
      if (card.querySelector(".clip-player")) return;
      const player = document.createElement("div");
      player.className = "clip-player";
      if (clip.platform === "Kick") {
        const video = document.createElement("video");
        video.controls = true;
        video.autoplay = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.title = "Клип Kick: " + (clip.title || "");
        video.setAttribute("controlsList", "nodownload");
        player.append(video);
        link.replaceWith(player);
        card.classList.add("clip-card-playing");
        (async () => {
          const showPlayerError = messageText => {
            player.querySelector(".clip-player-error")?.remove();
            const message = document.createElement("div");
            message.className = "clip-player-error";
            message.textContent = messageText + " ";
            const fallback = document.createElement("a");
            fallback.href = clipUrl;
            fallback.target = "_blank";
            fallback.rel = "noopener noreferrer";
            fallback.textContent = "Открыть на Kick";
            message.append(fallback);
            player.append(message);
          };
          try {
            let playbackUrl = "";
            const clipMediaUrl = clip.playbackUrl || clip.videoUrl;
            if (typeof clipMediaUrl === "string") {
              try {
                const candidate = new URL(clipMediaUrl);
                if (candidate.protocol === "https:" &&
                    ["clips.kick.com", "kick.com", "www.kick.com"].includes(candidate.hostname.toLowerCase()) &&
                    /\.(?:mp4|m3u8)(?:$|\?)/i.test(candidate.pathname + candidate.search)) playbackUrl = candidate.href;
              } catch {}
            }
            if (!playbackUrl) {
              let session = null;
              try { session = JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "{}"); } catch {}
              const response = await fetch(TWITCH_CLIPS_FUNCTION_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + (session?.access_token || "") },
                body: JSON.stringify({ action: "resolve_kick_clip", clip_id: String(clip.id || "") })
              });
              const result = await response.json();
              if (!response.ok) throw new Error(result.error || "Не удалось получить видео клипа.");
              playbackUrl = result.playbackUrl || "";
            }
            const parsedPlayback = new URL(playbackUrl);
            if (parsedPlayback.protocol !== "https:" ||
                !["clips.kick.com", "kick.com", "www.kick.com"].includes(parsedPlayback.hostname.toLowerCase())) {
              throw new Error("Kick вернул недопустимую ссылку на видео.");
            }
            video.crossOrigin = "anonymous";
            video.addEventListener("error", () => {
              if (video.error) showPlayerError("Не удалось загрузить видео Kick (ошибка " + video.error.code + ").");
            }, { once: true });
            if (/\.m3u8(?:$|\?)/i.test(parsedPlayback.pathname + parsedPlayback.search)) {
              if (video.canPlayType("application/vnd.apple.mpegurl")) {
                video.src = playbackUrl;
                video.addEventListener("loadedmetadata", () => video.play().catch(() => {}), { once: true });
              } else {
                if (!window.Hls) {
                  await new Promise((resolve, reject) => {
                    const script = document.createElement("script");
                    script.src = "https://cdn.jsdelivr.net/npm/hls.js@1.6.13/dist/hls.min.js";
                    script.onload = resolve;
                    script.onerror = () => reject(new Error("Не удалось загрузить видеоплеер."));
                    document.head.append(script);
                  });
                }
                if (!window.Hls?.isSupported()) throw new Error("Браузер не поддерживает воспроизведение этого клипа.");
                const hls = new window.Hls({ enableWorker: true, lowLatencyMode: false });
                hls.loadSource(playbackUrl);
                hls.attachMedia(video);
                hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
                  video.play().catch(() => showPlayerError("Нажми Play ещё раз, чтобы начать воспроизведение."));
                });
                hls.on(window.Hls.Events.ERROR, (_event, data) => {
                  if (!data.fatal) return;
                  if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
                  else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
                  else showPlayerError("Kick не смог передать видео. Попробуй открыть клип на платформе.");
                });
              }
            } else {
              video.src = playbackUrl;
              video.load();
              await video.play().catch(() => showPlayerError("Нажми Play, чтобы начать воспроизведение."));
            }
          } catch (error) {
            showPlayerError(error.message || "Не удалось воспроизвести клип.");
          }
        })();
        return;
      }
      let slug = String(clip.slug || "").trim();
      if (!slug) {
        try {
          const parsed = new URL(clipUrl);
          slug = parsed.pathname.split("/").filter(Boolean).pop() || "";
        } catch {}
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(slug)) return;
      const frame = document.createElement("iframe");
      const embedUrl = new URL("https://clips.twitch.tv/embed");
      embedUrl.searchParams.set("clip", slug);
      embedUrl.searchParams.set("parent", location.hostname);
      embedUrl.searchParams.set("autoplay", "true");
      embedUrl.searchParams.set("muted", "false");
      frame.src = embedUrl.href;
      frame.title = "Клип Twitch: " + (clip.title || slug);
      frame.allow = "autoplay; fullscreen; picture-in-picture";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.loading = "eager";
      player.append(frame);
      link.replaceWith(player);
      card.classList.add("clip-card-playing");
    };
    link.addEventListener("click", playClip);
    const image = document.createElement("img");
    image.loading = "lazy";
    image.alt = "";
    if (typeof clip.thumbnailUrl === "string" && clip.thumbnailUrl.startsWith("https://")) image.src = clip.thumbnailUrl;
    const duration = document.createElement("span");
    duration.className = "clip-duration";
    duration.textContent = formatClipDuration(clip.durationSeconds);
    link.append(image, duration);
    const info = document.createElement("div");
    info.className = "clip-card-info";
    const title = document.createElement("a");
    title.className = "clip-title";
    title.href = clipUrl;
    title.href = clipUrl;
    title.textContent = clip.title || "Без названия";
    title.addEventListener("click", playClip);
    const channel = document.createElement("div");
    channel.className = "clip-channel";
    channel.textContent = clip.channelName || clip.broadcaster?.displayName || clip.broadcaster?.login || "";
    const meta = document.createElement("div");
    meta.className = "clip-meta";
    const views = document.createElement("span");
    views.textContent = (Number(clip.viewCount) || 0).toLocaleString("ru-RU") + " просмотров";
    const date = document.createElement("span");
    date.textContent = formatClipDate(clip.createdAt);
    meta.append(views, date);
    info.append(title, channel, meta);
    card.append(link, info);
    grid.append(card);
  }
  empty.classList.toggle("hidden", visible.length > 0 || (!clipsLoading && clipsData.length > 0));
  if (clipsLoading) {
    const selectedChannel = channels.find(channel => clipsSelectedChannelIds.has(String(channel.id)));
    const channelName = selectedChannel?.name || "стримера";
    empty.classList.add("is-loading");
    document.getElementById("clipsEmptyTitle").textContent = "Клипы пока не загружены";
    document.getElementById("clipsEmptyDescription").textContent = "Клипы канала " + channelName + " загружаются";
    empty.classList.remove("hidden");
  } else {
    empty.classList.remove("is-loading");
  }
  if (clipsErrorMessage && !clipsLoading && !clipsData.length) {
    document.getElementById("clipsEmptyTitle").textContent = "Не удалось загрузить клипы";
    document.getElementById("clipsEmptyDescription").textContent = clipsErrorMessage;
    empty.classList.remove("hidden");
  } else if (!clipsLoading && !visible.length && clipsData.length) {
    document.getElementById("clipsEmptyTitle").textContent = "По этим фильтрам ничего нет";
    document.getElementById("clipsEmptyDescription").textContent = "Попробуй изменить поиск или минимальное количество просмотров.";
    empty.classList.remove("hidden");
  } else if (!clipsLoading && !clipsData.length) {
    document.getElementById("clipsEmptyTitle").textContent = "Клипы пока не загружены";
    document.getElementById("clipsEmptyDescription").textContent = "Выбери одного стримера и нажми «Загрузить клипы».";
    empty.classList.remove("hidden");
  }
  const clipsMeta = document.getElementById("clipsMeta");
  if (clipsMeta) {
    clipsMeta.classList.toggle("hidden", clipsLoading || (!clipsData.length && !clipsErrorMessage));
    clipsMeta.textContent = clipsErrorMessage && !clipsData.length
      ? "Ошибка поиска: " + clipsErrorMessage
      : clipsData.length
        ? "Загрузка завершена: " + clipsData.length.toLocaleString("ru-RU") + (clipsData.length >= 1000 ? " (достигнут лимит 1 000)" : "") + " · показано: " + displayed.length + (clipsErrorCount ? " · ошибок каналов: " + clipsErrorCount + (clipsErrorMessage ? " · " + clipsErrorMessage : "") : "")
        : "";
  }
  const progressPanel = document.getElementById("clipsProgressPanel");
  progressPanel?.classList.add("hidden");
  const moreButton = document.getElementById("clipsLoadMore");
  if (moreButton) moreButton.classList.toggle("hidden", clipsLoading || visible.length <= displayed.length);
  const picker = document.getElementById("clipsPickerPanel");
  const results = document.getElementById("clipsResultsPanel");
  results?.classList.remove("hidden");
}
async function searchStreamerClips() {
  if (clipsLoading) return;
  if (!localStorage.getItem(KICK_SESSION_KEY)) {
    alert("Сначала войди через Kick.");
    return;
  }
  const selected = channels.filter(channel => clipsSelectedChannelIds.has(String(channel.id)));
  if (selected.length !== 1) {
    alert("Выбери ровно одного стримера.");
    return;
  }
  const channel = selected[0];
  const clipsQueryInput = document.getElementById("clipsQuery");
  if (clipsQueryInput) clipsQueryInput.value = "";
  clipsLoading = true;
  clipsHasLoaded = false;
  clipsErrorMessage = "";
  clipsErrorCount = 0;
  clipsProgressMessage = "";
  clipsDisplayLimit = 20;
  clipsMinViewsValue = null;
  clipsMaxViewsValue = null;
  clipsData = [];
  const requestId = ++clipsRequestId;
  const button = document.getElementById("clipsSearchButton");
  button.disabled = true;
  button.classList.remove("hidden");
  const progressPanel = document.getElementById("clipsProgressPanel");
  progressPanel?.classList.add("hidden");
  renderClipsPanel();
  try {
    let session = null;
    try { session = JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch {}
    // Период передаётся платформе; сортировка всегда по просмотрам. Текст и диапазон просмотров фильтруются локально.
    const selectedPeriod = document.getElementById("clipsPeriod").value;
    const selectedSort = channel.platform === "Kick" ? "views" : "VIEWS_DESC";
    const sortModes = [selectedSort];
    const seenClipKeys = new Set();
    let pageNumber = 0;
    let successfulSorts = 0;
    const maxClips = 1000;
    for (const sort of sortModes) {
      let cursor = "";
      const seenCursors = new Set();
      while (true) {
        if (requestId !== clipsRequestId || clipsData.length >= maxClips) break;
        clipsProgressMessage = "";
        renderClipsResults();
        const send = token => fetch(TWITCH_CLIPS_FUNCTION_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + token },
          body: JSON.stringify({
            action: "search_clips",
            channel_ids: [String(channel.id)],
            period: selectedPeriod,
            cursor,
            sort
          })
        });
        let response = await send(session?.access_token);
        if (response.status === 401) {
          await kickApi("profile_get");
          try { session = JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch {}
          response = await send(session?.access_token);
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Не удалось получить клипы");
        if (requestId !== clipsRequestId) return;
        if (result.errors?.length) {
          clipsErrorCount += result.errors.length;
          const messages = result.errors.map(item =>
            (item.channel || item.platform || "Канал") + " (" + sort + "): " + (item.error || "ошибка поиска")
          );
          clipsErrorMessage = [clipsErrorMessage, ...messages].filter(Boolean).join(" · ").slice(0, 500);
          break;
        }
        successfulSorts++;
        const pageClips = Array.isArray(result.clips) ? result.clips : [];
        for (const clip of pageClips) {
          const key = clip.platform + ":" + clip.id;
          if (!seenClipKeys.has(key) && clipsData.length < maxClips) {
            seenClipKeys.add(key);
            clipsData.push(clip);
          }
        }
        pageNumber++;
        renderClipsResults();
        const nextCursor = typeof result.nextCursor === "string" ? result.nextCursor : "";
        if (clipsData.length >= maxClips || result.hasMore !== true || !nextCursor || seenCursors.has(nextCursor) || pageClips.length === 0) break;
        seenCursors.add(nextCursor);
        cursor = nextCursor;
        await new Promise(resolve => setTimeout(resolve, 450));
      }
      if (requestId !== clipsRequestId) return;
    }
    if (!successfulSorts && clipsErrorCount) {
      throw new Error(clipsErrorMessage || "Twitch не вернул клипы ни в одном режиме сортировки.");
    }
    clipsProgressMessage = "";
    if (clipsData.length >= maxClips) {
      clipsProgressMessage = "Достигнут лимит выгрузки: 1 000 клипов. Фильтры разблокированы.";
    }
    renderClipsResults();
  } catch (error) {
    if (requestId === clipsRequestId) {
      clipsErrorMessage = [clipsErrorMessage, error.message].filter(Boolean).join(" · ").slice(0, 500);
      clipsProgressMessage = "";
    }
  } finally {
    if (requestId === clipsRequestId) {
      clipsLoading = false;
      clipsProgressMessage = "";
      clipsHasLoaded = clipsData.length > 0 || !clipsErrorMessage;
      button.disabled = false;
      button.classList.remove("hidden");
      progressPanel?.classList.add("hidden");
      renderClipsPanel();
    }
  }
}
document.getElementById("clipsSearchButton").addEventListener("click", searchStreamerClips);
document.getElementById("clipsQuery").addEventListener("input", renderClipsResults);
document.getElementById("clipsMinViews").addEventListener("input", event => {
  clipsMinViewsValue = Math.min(Number(event.target.value) || 0, clipsMaxViewsValue ?? 0);
  renderClipsResults();
});
document.getElementById("clipsMaxViews").addEventListener("input", event => {
  clipsMaxViewsValue = Math.max(Number(event.target.value) || 0, clipsMinViewsValue ?? 0);
  renderClipsResults();
});
document.getElementById("clipsMinViewsNumber").addEventListener("change", event => {
  const min = Number(event.target.value);
  clipsMinViewsValue = Math.max(Number(event.target.min) || 0, Math.min(Number.isFinite(min) ? min : 0, clipsMaxViewsValue ?? 0));
  renderClipsResults();
});
document.getElementById("clipsMaxViewsNumber").addEventListener("change", event => {
  const max = Number(event.target.value);
  clipsMaxViewsValue = Math.min(Number(event.target.max) || 0, Math.max(Number.isFinite(max) ? max : 0, clipsMinViewsValue ?? 0));
  renderClipsResults();
});
document.getElementById("clipsLoadMore")?.addEventListener("click", () => {
  clipsDisplayLimit += 20;
  renderClipsResults();
});

function setActiveView(view) {
  const multi = view === "multi";
  const clips = view === "clips";
  document.body.classList.toggle("multi-view", multi);
  document.body.classList.toggle("clips-view", clips);
  document.getElementById("directory").classList.toggle("hidden", multi || clips);
  document.getElementById("multiStreamSection").classList.toggle("hidden", !multi);
  document.getElementById("clipsSection").classList.toggle("hidden", !clips);
  document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  if (multi) renderMultiStream();
  if (clips) renderClipsPanel();
}
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => setActiveView(button.dataset.view)));

function getTwitchLogin(channel) {
  try {
    const url = new URL(channel.url);
    if (!/(^|\.)twitch\.tv$/i.test(url.hostname)) return null;
    return url.pathname.split("/").filter(Boolean)[0]?.toLowerCase() || null;
  } catch {
    return null;
  }
}

async function checkTwitchChannel(channel) {
  const login = getTwitchLogin(channel);
  const id = String(channel.id);
  if (!login) {
    channelStatuses.set(id, "error");
    return;
  }

  try {
    const endpoint = "https://decapi.me/twitch/uptime/" + encodeURIComponent(login)
      + "?offline_msg=STREAMHUB_OFFLINE";
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const result = (await response.text()).trim();
    if (!result || /error|bad request|not found/i.test(result)) throw new Error(result || "Пустой ответ");
    channelStatuses.set(id, /STREAMHUB_OFFLINE| is offline|offline/i.test(result) ? "offline" : "online");
  } catch (error) {
    console.error("Twitch status check failed:", login, error);
    channelStatuses.set(id, "error");
  }
}

async function checkTwitchStatuses() {
  const twitchChannels = channels.filter(channel => channel.platform === "Twitch");
  await Promise.all(twitchChannels.map(checkTwitchChannel));
  render();
  renderClipsPanel();
  if (!twitchCheckTimer) twitchCheckTimer = setInterval(checkTwitchStatuses, 60000);
}

function getKickSlug(channel) {
  try {
    const url = new URL(channel.url);
    if (!["kick.com", "www.kick.com"].includes(url.hostname.toLowerCase())) return null;
    return url.pathname.split("/").filter(Boolean)[0]?.toLowerCase() || null;
  } catch {
    return null;
  }
}

async function checkKickStatuses() {
  const kickChannels = channels.filter(channel => channel.platform === "Kick");
  const groups = [];
  for (let i = 0; i < kickChannels.length; i += 50) groups.push(kickChannels.slice(i, i + 50));

  for (const group of groups) {
    const entries = group.map(channel => ({ channel, slug: getKickSlug(channel) }));
    entries.forEach(({ channel, slug }) => {
      if (!slug) channelStatuses.set(String(channel.id), "error");
      else channelStatuses.set(String(channel.id), "checking");
    });
    const valid = entries.filter(item => item.slug);
    if (!valid.length) continue;

    try {
      const response = await fetch(KICK_FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_KEY,
          Authorization: "Bearer " + SUPABASE_KEY
        },
        body: JSON.stringify({ action: "check_statuses", slugs: valid.map(item => item.slug) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Kick status request failed");
      for (const item of valid) {
        const status = result.statuses?.[item.slug];
        channelStatuses.set(String(item.channel.id), status === "online" ? "online" : status === "offline" ? "offline" : "error");
      }
    } catch (error) {
      console.error("Kick status check failed:", error);
      valid.forEach(item => channelStatuses.set(String(item.channel.id), "error"));
    }
  }
  render();
  renderClipsPanel();
  if (!kickCheckTimer) kickCheckTimer = setInterval(checkKickStatuses, 60000);
}


async function checkStreamDetails() {
  if (detailsCheckRunning) return;
  const targets = channels.filter(channel => ["Kick", "Twitch"].includes(channel.platform));
  if (!targets.length) return;
  detailsCheckRunning = true;
  try {
    const response = await fetch(KICK_FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
      body: JSON.stringify({ action: "stream_details", channels: targets.map(channel => ({ platform: channel.platform, url: channel.url })) })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Stream details request failed");
    for (const channel of targets) {
      const slug = new URL(channel.url).pathname.split("/").filter(Boolean)[0].toLowerCase();
      const detail = result.details?.[channel.platform + ":" + slug];
      if (detail && typeof detail === "object") channelDetails.set(channel.url, detail);
      else channelDetails.delete(channel.url);
    }
    render();
  } catch (error) {
    console.error("Stream details refresh failed:", error);
  } finally {
    detailsCheckRunning = false;
    if (!detailsCheckTimer) detailsCheckTimer = setInterval(checkStreamDetails, 60000);
  }
}

function toggleDeleteSelection(channel) {
  const id = String(channel.id);
  if (selectedDeleteIds.has(id)) selectedDeleteIds.delete(id);
  else selectedDeleteIds.add(id);
  render();
}
function exitDeleteSelectionMode() {
  deleteSelectionMode = false;
  selectedDeleteIds.clear();
  render();
}
async function deleteSelectedChannels() {
  const targets = channels.filter(channel => selectedDeleteIds.has(String(channel.id)));
  if (!targets.length) return;
  const names = targets.map(channel => channel.name).join("», «");
  if (!confirm("Удалить выбранные каналы («" + names + "»)?")) return;
  const results = await Promise.allSettled(targets.map(channel => kickApi("channels_delete", { id: String(channel.id) })));
  const deletedIds = new Set();
  const failed = [];
  results.forEach((result, index) => {
    const channel = targets[index];
    if (result.status === "fulfilled") deletedIds.add(String(channel.id));
    else failed.push(channel.name);
  });
  if (deletedIds.size) {
    channels = channels.filter(channel => !deletedIds.has(String(channel.id)));
    multiStreamIds = multiStreamIds.filter(id => !deletedIds.has(id));
    deletedIds.forEach(id => {
      channelStatuses.delete(id);
      channelOfflineTimes.delete(id);
      selectedDeleteIds.delete(id);
    });
    await saveMultiStream();
  }
  deleteSelectionMode = false;
  selectedDeleteIds.clear();
  render();
  if (failed.length) alert("Не удалось удалить: " + failed.join(", "));
}
function openDialog() {
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}
function closeDialog() { dialog.close(); }
document.getElementById("addButton").addEventListener("click", openDialog);
document.getElementById("bulkDeleteToggle").addEventListener("click", () => {
  if (deleteSelectionMode) exitDeleteSelectionMode();
  else {
    deleteSelectionMode = true;
    selectedDeleteIds.clear();
    render();
  }
});
document.getElementById("bulkDeleteConfirm").addEventListener("click", deleteSelectedChannels);
document.getElementById("emptyAddButton").addEventListener("click", openDialog);
document.getElementById("closeDialog").addEventListener("click", closeDialog);
document.getElementById("cancelDialog").addEventListener("click", closeDialog);
searchInput.addEventListener("input", render);
document.getElementById("filters").addEventListener("click", event => {
  const button = event.target.closest("[data-platform]");
  if (!button) return;
  activePlatform = button.dataset.platform;
  document.querySelectorAll(".filter").forEach(item => item.classList.toggle("active", item === button));
  render();
});
function detectChannel(value) {
  const safe = safeUrl(value);
  if (!safe) return null;
  const parsed = new URL(safe);
  const host = parsed.hostname.toLowerCase();
  const parts = parsed.pathname.split("/").filter(Boolean);
  let platform = null;
  if (host === "twitch.tv" || host === "www.twitch.tv") platform = "Twitch";
  else if (host === "kick.com" || host === "www.kick.com") platform = "Kick";
  if (!platform || parts.length !== 1 || !validatedChannelUrl(safe, platform)) return null;
  return { url: safe, platform, name: parts[0] };
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const urlInput = document.getElementById("streamerUrl");
  const urlValue = String(new FormData(form).get("url") || "").trim();
  const detected = detectChannel(urlValue);
  if (!detected) {
    urlInput.setCustomValidity("Не удалось определить платформу или логин по этой ссылке.");
    urlInput.reportValidity();
    return;
  }
  const { name, url, platform } = detected;
  if (channels.some(item => item.url.toLowerCase() === url.toLowerCase())) {
    urlInput.setCustomValidity("Этот канал уже добавлен.");
    urlInput.reportValidity();
    return;
  }
  urlInput.setCustomValidity("");
  if (!localStorage.getItem(KICK_SESSION_KEY)) {
    alert("Сначала войди через Kick.");
    return;
  }
  try {
    await kickApi("channels_add", { name, url, platform });
    await loadRemoteChannels();
  } catch (error) {
    console.error(error);
    alert("Не удалось сохранить канал: " + error.message);
    return;
  }
  form.reset();
  closeDialog();
  activePlatform = "all";
  document.querySelectorAll(".filter").forEach(item => item.classList.toggle("active", item.dataset.platform === "all"));
  render();
  checkTwitchStatuses();
  checkKickStatuses();
});
document.getElementById("streamerUrl").addEventListener("input", event => event.target.setCustomValidity(""));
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
async function pushAccountAction(action, payload = {}) {
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) throw new Error("Войди через Kick.");
  const response = await fetch(PUSH_FUNCTION_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + session.access_token },
    body: JSON.stringify({ action, ...payload })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Ошибка настроек уведомлений");
  return result;
}
async function loadChannelStates() {
  if (!localStorage.getItem(KICK_SESSION_KEY)) {
    channelOfflineTimes.clear();
    render();
    return;
  }
  try {
    const result = await pushAccountAction("channel_states");
    channelOfflineTimes.clear();
    for (const state of result.states || []) {
      const endedAt = Date.parse(state.last_stream_ended_at || "");
      if (state.channel_id && Number.isFinite(endedAt)) {
        channelOfflineTimes.set(String(state.channel_id), endedAt);
      }
    }
    render();
  } catch (error) {
    console.error("Channel stream history load failed:", error);
  }
}
async function loadNotificationPreferences() {
  if (!localStorage.getItem(KICK_SESSION_KEY)) {
    notificationPreferences.clear();
    return;
  }
  try {
    const result = await pushAccountAction("preferences_get");
    notificationPreferences.clear();
    for (const item of result.preferences || []) {
      notificationPreferences.set(String(item.channel_id), {
        notify_live: item.notify_live !== false,
        notify_category: item.notify_category === true
      });
    }
  } catch (error) {
    console.error("Notification preferences load failed:", error);
  }
  render();
}
async function saveNotificationPreference(channel, key, enabled) {
  const id = String(channel.id);
  const previous = notificationPreferences.get(id) || { notify_live: true, notify_category: false };
  const next = { ...previous, [key]: enabled };
  notificationPreferences.set(id, next);
  render();
  try {
    await pushAccountAction("preferences_update", { channel_id: id, preference: key, enabled });
  } catch (error) {
    notificationPreferences.set(id, previous);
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
    const response = await fetch(PUSH_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + session.access_token
      },
      body: JSON.stringify({ action: "subscribe", subscription: subscription.toJSON() })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Не удалось сохранить Push-подписку");
    label.textContent = "Уведомления включены";
  } catch (error) {
    console.error("Push subscription failed:", error);
    label.textContent = "Ошибка Push: " + error.message;
  }
}
document.getElementById("notificationsButton").addEventListener("click", enablePushNotifications);
updateNotificationsLabel();

const KICK_CLIENT_ID = "01MAQ75M64GPGBTX4G2XVPT0FC";
const KICK_REDIRECT_URI = "https://widbifs.github.io/streamhub/";
const KICK_AUTH_URL = "https://id.kick.com/oauth/authorize";
const KICK_FUNCTION_URL = SUPABASE_URL + "/functions/v1/kick-auth";
const TWITCH_CLIPS_FUNCTION_URL = SUPABASE_URL + "/functions/v1/twitch-clips";
const KICK_SESSION_KEY = "streamhub.kick.session.v1";
let kickProfileData = null;
const kickLoginButton = document.getElementById("kickLoginButton");
const kickLogoutButton = document.getElementById("kickLogoutButton");
const kickProfile = document.getElementById("kickProfile");

function base64Url(bytes) {
  let binary = "";
  bytes.forEach(byte => binary += String.fromCharCode(byte));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function randomString(length = 64) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return base64Url(bytes);
}
async function sha256Base64Url(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return base64Url(new Uint8Array(digest));
}
function renderKickProfile() {
  const loggedIn = syncAuthLayout();
  const profile = loggedIn ? kickProfileData : null;
  kickLoginButton.classList.toggle("hidden", !!profile);
  kickLogoutButton.classList.toggle("hidden", !profile);
  kickProfile.classList.toggle("hidden", !profile);
  document.getElementById("notificationsButton").classList.toggle("hidden", !profile);
  kickProfile.replaceChildren();
  if (profile) {
    if (profile.profile_picture) {
      const img = document.createElement("img");
      img.className = "kick-avatar";
      img.src = profile.profile_picture;
      img.alt = "";
      kickProfile.append(img);
    }
    kickProfile.append(document.createTextNode(profile.name || "Kick"));
    kickProfile.title = profile.name || "Kick";
  }
}
async function startKickLogin() {
  const verifier = randomString(64);
  const state = randomString(32);
  const challenge = await sha256Base64Url(verifier);
  sessionStorage.setItem("streamhub.kick.verifier", verifier);
  sessionStorage.setItem("streamhub.kick.state", state);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: KICK_CLIENT_ID,
    redirect_uri: KICK_REDIRECT_URI,
    scope: "user:read",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state
  });
  location.href = KICK_AUTH_URL + "?" + params.toString();
}
async function finishKickLogin() {
  const params = new URLSearchParams(location.search);
  const code = params.get("code");
  if (!code) return;
  const state = params.get("state");
  const expectedState = sessionStorage.getItem("streamhub.kick.state");
  const verifier = sessionStorage.getItem("streamhub.kick.verifier");
  history.replaceState({}, document.title, location.pathname);
  sessionStorage.removeItem("streamhub.kick.state");
  sessionStorage.removeItem("streamhub.kick.verifier");
  if (!state || state !== expectedState || !verifier) {
    alert("Не удалось подтвердить авторизацию Kick. Попробуй войти ещё раз.");
    return;
  }
  kickLoginButton.disabled = true;
  kickLoginButton.textContent = "Подключение…";
  try {
    const response = await fetch(KICK_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY
      },
      body: JSON.stringify({ code, code_verifier: verifier, redirect_uri: KICK_REDIRECT_URI })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Ошибка авторизации");
    kickProfileData = result.user;
    localStorage.setItem(KICK_SESSION_KEY, JSON.stringify({
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: Date.now() + (result.expires_in || 3600) * 1000
    }));
    renderKickProfile();
    await loadRemoteChannels();
  } catch (error) {
    console.error(error);
    alert("Ошибка входа через Kick: " + error.message);
  } finally {
    kickLoginButton.disabled = false;
    kickLoginButton.textContent = "Войти через Kick";
  }
}
kickLoginButton.addEventListener("click", () => startKickLogin().catch(error => alert("Не удалось начать вход: " + error.message)));
kickLogoutButton.addEventListener("click", () => {
  kickProfileData = null;
  localStorage.removeItem(KICK_SESSION_KEY);
  kickProfileData = null;
  channels = [];
  multiStreamIds = [];
  clipsSelectedChannelIds.clear();
  clipsData = [];
  clipsRequestId++;
  channelOfflineTimes.clear();
  if (channelStatesTimer) {
    clearInterval(channelStatesTimer);
    channelStatesTimer = null;
  }
  remoteReady = false;
  channelStatuses.clear();
  renderKickProfile();
  render();
  renderClipsPanel();
});
renderKickProfile();

finishKickLogin();
render();
loadRemoteChannels();
