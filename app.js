const SUPABASE_URL = "https://srzyvxhmdrobxaeesgna.supabase.co";
const SUPABASE_KEY = "sb_publishable_f8kiErzZozUhnKy1Ml_emw_BGKeE5uf";
const platforms = ["Twitch", "Kick"];
const activeLocale = () => window.StreamHubI18n?.language === "ru" ? "ru-RU" : "en-US";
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
      const previousStatus = lastConfirmedStatuses.get(key);
      if (status === "online" || status === "offline") {
        lastConfirmedStatuses.set(key, status);
        if (status === "online") {
          channelOfflineTimes.delete(key);
        } else if (previousStatus === "online" && status === "offline") {
          // Record the first confirmed offline transition and retain it across reloads.
          channelOfflineTimes.set(key, Date.now());
        }
      }
      target.set(key, status);
      if ((status === "online" || status === "offline") && previousStatus !== status) {
        persistStreamDataCache();
      }
      return channelStatuses;
    };
    const value = Reflect.get(target, property, target);
    return typeof value === "function" ? value.bind(target) : value;
  }
});
const channelAvatars = new Map();
const channelDetails = new Map();

const STREAM_DATA_CACHE_KEY = "streamhub.stream-data.v1";
const CHANNEL_AVATAR_CACHE_KEY = "streamhub.channel-avatars.v1";
const STREAM_DETAILS_CACHE_TTL = 30 * 60 * 1000;
const channelDetailsUpdatedAt = new Map();
function channelAvatarCacheKey(channel) {
  try {
    const slug = new URL(channel.url).pathname.split("/").filter(Boolean)[0]?.toLowerCase();
    return slug ? channel.platform.toLowerCase() + ":" + slug : null;
  } catch { return null; }
}
function restoreChannelAvatarCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(CHANNEL_AVATAR_CACHE_KEY) || "{}");
    for (const channel of channels) {
      const key = channelAvatarCacheKey(channel);
      const picture = key ? cached[key] : null;
      if (picture && typeof picture === "string" && picture.startsWith("https://")) {
        channelAvatars.set(channel.url, picture);
      }
    }
  } catch (error) {
    console.warn("Channel avatar cache could not be restored:", error);
  }
}
function persistChannelAvatarCache() {
  try {
    const cached = {};
    for (const channel of channels) {
      const key = channelAvatarCacheKey(channel);
      const picture = channelAvatars.get(channel.url);
      if (key && picture) cached[key] = picture;
    }
    localStorage.setItem(CHANNEL_AVATAR_CACHE_KEY, JSON.stringify(cached));
  } catch (error) {
    console.warn("Channel avatar cache could not be saved:", error);
  }
}
function restoreStreamDataCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(STREAM_DATA_CACHE_KEY) || "null");
    if (!cached || !Array.isArray(cached.channels)) return;
    if (!channels.length && Array.isArray(cached.channels)) {
      channels = cached.channels.filter(channel => {
        if (!channel || typeof channel.id !== "string" || typeof channel.name !== "string" ||
            !platforms.includes(channel.platform) || !validatedChannelUrl(channel.url, channel.platform)) return false;
        const slug = new URL(channel.url).pathname.split("/").filter(Boolean)[0]?.toLowerCase();
        return slug && channel.name.toLowerCase() === slug;
      });
    }
    const validUrls = new Set(channels.map(channel => channel.url));
    const detailsTimestamps = cached.detailsUpdatedAt && typeof cached.detailsUpdatedAt === "object"
      ? cached.detailsUpdatedAt
      : {};
    const legacyTimestamp = Number.isFinite(cached.savedAt) ? cached.savedAt : 0;
    for (const [url, detail] of Object.entries(cached.details || {})) {
      const updatedAt = Number(detailsTimestamps[url] || legacyTimestamp);
      const isFresh = updatedAt > 0 && Date.now() - updatedAt <= STREAM_DETAILS_CACHE_TTL;
      if (validUrls.has(url) && isFresh && detail && typeof detail === "object") {
        channelDetails.set(url, detail);
        channelDetailsUpdatedAt.set(url, updatedAt);
      }
    }
    for (const [id, timestamp] of Object.entries(cached.offlineTimes || {})) {
      if (channels.some(channel => String(channel.id) === id) && Number.isFinite(timestamp)) {
        channelOfflineTimes.set(id, timestamp);
      }
    }
    for (const [id, state] of Object.entries(cached.statuses || {})) {
      if (channels.some(channel => String(channel.id) === id) && ["online", "offline"].includes(state)) {
        channelStatuses.set(id, state);
      }
    }
    for (const [url, picture] of Object.entries(cached.avatars || {})) {
      if (validUrls.has(url) && typeof picture === "string" && picture.startsWith("https://")) {
        channelAvatars.set(url, picture);
      }
    }
    // A separate slug-keyed cache survives canonical URL changes returned by the API.
    restoreChannelAvatarCache();
    // Migrate any avatar URLs from the original stream-data cache on this first load.
    persistChannelAvatarCache();
  } catch (error) {
    console.warn("Stream data cache could not be restored:", error);
  }
}
function persistStreamDataCache() {
  try {
    const details = {};
    const detailsUpdatedAt = {};
    const statuses = {};
    const offlineTimes = {};
    const avatars = {};
    for (const channel of channels) {
      const detail = channelDetails.get(channel.url);
      if (detail) details[channel.url] = detail;
      const detailsTimestamp = channelDetailsUpdatedAt.get(channel.url);
      if (Number.isFinite(detailsTimestamp)) detailsUpdatedAt[channel.url] = detailsTimestamp;
      const avatar = channelAvatars.get(channel.url);
      if (avatar) avatars[channel.url] = avatar;
      const id = String(channel.id);
      const state = channelStatuses.get(id);
      if (state === "online" || state === "offline") statuses[id] = state;
      const offlineAt = channelOfflineTimes.get(id);
      if (Number.isFinite(offlineAt)) offlineTimes[id] = offlineAt;
    }
    localStorage.setItem(STREAM_DATA_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      channels: channels.map(({ id, name, url, platform }) => ({ id: String(id), name, url, platform })),
      details,
      detailsUpdatedAt,
      statuses,
      offlineTimes,
      avatars
    }));
  } catch (error) {
    console.warn("Stream data cache could not be saved:", error);
  }
}

let detailsCheckTimer = null;
let detailsCheckRunning = false;
let twitchCheckRunning = false;
let kickCheckRunning = false;
let streamDurationTimer = null;
let channelStatesTimer = null;
let twitchCheckTimer = null;
let kickCheckTimer = null;
let channelPollingGeneration = 0;
let channelPollingController = null;
let kickRefreshPromise = null;

const grid = document.getElementById("streamerGrid");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const dialog = document.getElementById("addDialog");
const form = document.getElementById("addForm");

function stopChannelPolling() {
  channelPollingGeneration += 1;
  channelPollingController?.abort();
  channelPollingController = null;
  if (channelStatesTimer) clearInterval(channelStatesTimer);
  if (twitchCheckTimer) clearInterval(twitchCheckTimer);
  if (kickCheckTimer) clearInterval(kickCheckTimer);
  if (detailsCheckTimer) clearInterval(detailsCheckTimer);
  channelStatesTimer = null;
  twitchCheckTimer = null;
  kickCheckTimer = null;
  detailsCheckTimer = null;
}

function expireKickSession() {
  localStorage.removeItem(KICK_SESSION_KEY);
  localStorage.removeItem("streamhub.kick.profile.v1");
  localStorage.removeItem(STREAM_DATA_CACHE_KEY);
  localStorage.removeItem("streamhub.multi-stream.v1");
  localStorage.removeItem("streamhub.notification-preferences.v1");
  localStorage.removeItem("streamhub.clips-workspace.v1");
  localStorage.removeItem("streamhub.active-view.v1");
  kickProfileData = null;
  channels = [];
  multiStreamIds = [];
  clipsSelectedChannelIds.clear();
  clipsData = [];
  cancelClipSearch();
  clipsErrorMessage = "";
  clipsHasLoaded = false;
  channelOfflineTimes.clear();
  channelStatuses.clear();
  lastConfirmedStatuses.clear();
  channelAvatars.clear();
  channelDetails.clear();
  channelDetailsUpdatedAt.clear();
  notificationPreferences.clear();
  deleteSelectionMode = false;
  selectedDeleteIds.clear();
  remoteReady = false;
  stopChannelPolling();
  renderKickProfile();
  render();
  renderClipsPanel();
}


function supabaseFunctionFetch(endpoint, payload, { token = SUPABASE_KEY, signal } = {}) {
  const options = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + (token || SUPABASE_KEY)
    },
    body: JSON.stringify(payload)
  };
  if (signal) options.signal = signal;
  return fetch(endpoint, options);
}

async function readSupabaseFunctionJson(response, fallbackMessage = "Supabase request failed") {
  let result = null;
  try { result = await response.json(); } catch {}
  if (!response.ok) throw new Error(result?.error || fallbackMessage + " (HTTP " + response.status + ")");
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new Error(fallbackMessage + ": invalid JSON response");
  }
  return result;
}

async function refreshKickSession(session, signal) {
  if (!kickRefreshPromise) {
    kickRefreshPromise = (async () => {
      const response = await supabaseFunctionFetch(KICK_FUNCTION_URL, {
        action: "refresh_kick_token",
        refresh_token: session.refresh_token
      }, { signal });
      const refreshed = await readSupabaseFunctionJson(response, "Не удалось обновить сессию Kick");
      if (!refreshed.access_token) throw new Error("Kick не вернул новый токен авторизации.");
      const nextSession = {
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token || session.refresh_token,
        expires_at: Date.now() + (refreshed.expires_in || 3600) * 1000
      };
      localStorage.setItem(KICK_SESSION_KEY, JSON.stringify(nextSession));
      if (refreshed.user) cacheKickProfile(refreshed.user);
      renderKickProfile();
      return nextSession;
    })().finally(() => { kickRefreshPromise = null; });
  }
  return kickRefreshPromise;
}

async function kickApi(action, payload = {}, { signal = channelPollingController?.signal } = {}) {
  let session = null;
  try { session = JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch {}
  if (!session?.access_token) throw new Error("Войди через Kick, чтобы работать со своим списком.");

  const send = token => supabaseFunctionFetch(KICK_FUNCTION_URL, { action, ...payload }, { token, signal });
  let response = await send(session.access_token);

  if (response.status === 401 && session.refresh_token) {
    try {
      session = await refreshKickSession(session, signal);
      response = await send(session.access_token);
    } catch (error) {
      if (error.name === "AbortError") throw error;
      expireKickSession();
      throw new Error("Сессия Kick истекла. Войди снова.");
    }
  }

  if (response.status === 401 && !signal?.aborted) expireKickSession();
  return readSupabaseFunctionJson(response, "Ошибка запроса");
}

async function loadChannelAvatars() {
  const targets = channels.filter(channel => channel.platform === "Kick");
  if (!targets.length) return;
  const generation = channelPollingGeneration;
  try {
    // This endpoint requires the signed-in Kick user's token; an anonymous
    // request is rejected and leaves the UI falling back to unavatar on every refresh.
    const result = await kickApi("channel_avatars", {
      channels: targets.map(channel => ({ url: channel.url, platform: channel.platform }))
    }, { signal: channelPollingController?.signal });
    if (generation !== channelPollingGeneration) return;
    for (const [url, picture] of Object.entries(result.avatars || {})) {
      if (typeof picture === "string" && picture.startsWith("https://")) channelAvatars.set(url, picture);
    }
    persistChannelAvatarCache();
    persistStreamDataCache();
    render();
  } catch (error) {
    if (generation !== channelPollingGeneration || error.name === "AbortError") return;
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
    remoteReady = false;
    stopChannelPolling();
    render();
    document.documentElement.classList.remove("workspace-hydrating");
    return;
  }

  stopChannelPolling();
  restoreStreamDataCache();
  if (channels.length) {
    remoteReady = true;
    render();
    document.documentElement.classList.remove("workspace-hydrating");
    renderClipsPanel();
  }
  const generation = channelPollingGeneration;
  channelPollingController = new AbortController();
  const signal = channelPollingController.signal;
  const isCurrentSession = () => generation === channelPollingGeneration;

  const profilePromise = kickApi("profile_get", {}, { signal })
    .then(profileResult => {
      if (!isCurrentSession()) return;
      cacheKickProfile(profileResult.user);
      renderKickProfile();
    })
    .catch(error => {
      if (isCurrentSession() && error.name !== "AbortError") console.error("Kick profile load failed:", error);
    });

  try {
    const result = await kickApi("channels_list", {}, { signal });
    if (!isCurrentSession()) return;
    channels = Array.isArray(result.channels)
      ? result.channels.filter(channel =>
          platforms.includes(channel.platform) &&
          typeof channel.name === "string" &&
          validatedChannelUrl(channel.url, channel.platform) &&
          channel.name.toLowerCase() === new URL(channel.url).pathname.split("/").filter(Boolean)[0]?.toLowerCase()
        )
      : [];
    clipsSelectedChannelIds = new Set(
      [...clipsSelectedChannelIds].filter(id => channels.some(channel => String(channel.id) === id))
    );
    persistClipWorkspaceCache();
    remoteReady = true;
  } catch (error) {
    if (!isCurrentSession() || error.name === "AbortError") return;
    console.error(error);
    if (!channels.length) channels = [];
    remoteReady = false;
  }

  if (!isCurrentSession()) return;
  restoreStreamDataCache();
  restoreChannelAvatarCache();
  render();
  document.documentElement.classList.remove("workspace-hydrating");
  renderClipsPanel();

  if (!remoteReady) {
    await profilePromise;
    return;
  }

  const backgroundTasks = [
    loadNotificationPreferences({ signal, generation }),
    loadMultiStreamPreferences({ signal, generation }),
    loadChannelStates({ signal, generation }),
    loadChannelAvatars(),
    checkStreamDetails()
  ];
  if (!channelStatesTimer && channels.length) channelStatesTimer = setInterval(loadChannelStates, 60000);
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
    const response = await supabaseFunctionFetch(KICK_FUNCTION_URL, { action: "public_stats" });
    const result = await readSupabaseFunctionJson(response, "Stats request failed");
    const userCount = document.getElementById("userCount");
    if (userCount) {
      if (localStorage.getItem(KICK_SESSION_KEY)) {
        const ownViewers = channels.reduce((sum, channel) => {
          const details = channelDetails.get(channel.url);
          return sum + (details?.isLive && Number.isFinite(details.viewers) ? Math.max(0, Number(details.viewers)) : 0);
        }, 0);
        userCount.textContent = ownViewers.toLocaleString(activeLocale());
      } else {
        userCount.textContent = Number.isFinite(result.viewers) ? Number(result.viewers).toLocaleString(activeLocale()) : "—";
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

function syncStreamDurationTimer() {
  const directory = document.getElementById("directory");
  const hasDurationElements = Boolean(
    directory &&
    !directory.classList.contains("hidden") &&
    directory.querySelector(".streamer-duration[data-started-at]")
  );
  if (hasDurationElements && !streamDurationTimer) {
    streamDurationTimer = setInterval(updateStreamDurations, 1000);
  } else if (!hasDurationElements && streamDurationTimer) {
    clearInterval(streamDurationTimer);
    streamDurationTimer = null;
  }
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
  const existingCards = new Map(
    Array.from(grid.children, card => [card.dataset.channelId, card])
  );
  const orderedCards = [];
  visible.forEach(channel => {
    const id = String(channel.id);
    const details = channelDetails.get(channel.url);
    const currentStatus = channelStatuses.get(id);
    const signatureStatus = currentStatus === "checking" ? lastConfirmedStatuses.get(id) : currentStatus;
    const renderSignature = JSON.stringify([
      channel.name, channel.url, channel.platform, details || null,
      signatureStatus || null, channelOfflineTimes.get(id) || null,
      channelAvatars.get(channel.url) || null, multiStreamIds.includes(id),
      loggedIn, deleteSelectionMode, selectedDeleteIds.has(id),
      notificationPreferences.get(id) || null, activeLocale()
    ]);
    const existing = existingCards.get(id);
    if (existing && existing.dataset.renderSignature === renderSignature) {
      orderedCards.push(existing);
      existingCards.delete(id);
      return;
    }
    if (existing) existingCards.delete(id);
    const card = existing || document.createElement("article");
    card.dataset.channelId = id;
    card.dataset.renderSignature = renderSignature;
    card.className = "streamer-card";
    card.classList.add(channel.platform === "Kick" ? "platform-kick" : "platform-twitch");
    let avatar = document.createElement("div");
    avatar.className = "avatar";
    const avatarImage = document.createElement("img");
    avatarImage.className = "avatar-image";
    avatarImage.alt = "";
    // The streamer directory is small; eager loading avoids lazy-load placeholders on every F5.
    avatarImage.loading = "eager";
    avatarImage.fetchPriority = "high";
    avatarImage.decoding = "async";
    const avatarUrl = channelAvatars.get(channel.url);
    const desiredAvatarUrl = typeof avatarUrl === "string" && avatarUrl.startsWith("https://") ? avatarUrl : null;
    const previousAvatar = existing?.querySelector(".avatar");
    const previousAvatarImage = previousAvatar?.querySelector(".avatar-image");
    const previousAvatarUrl = previousAvatarImage?.getAttribute("src") || null;
    if (previousAvatar && previousAvatarUrl === desiredAvatarUrl) avatar = previousAvatar;
    // Never show unavatar's generic face or a platform glyph while the real profile
    // picture is still resolving. Render an image only when we have the real URL.
    if (avatar !== previousAvatar && desiredAvatarUrl) {
      avatarImage.src = desiredAvatarUrl;
      avatarImage.onerror = () => {
        avatarImage.remove();
        channelAvatars.delete(channel.url);
        persistChannelAvatarCache();
        persistStreamDataCache();
      };
      avatar.append(avatarImage);
    }
    const info = document.createElement("div");
    info.className = "streamer-info";
    const name = document.createElement("div");
    name.className = "streamer-name";
    const nameLabel = document.createElement("span");
    nameLabel.className = "streamer-name-text";
    // Always show the actual channel nickname saved from the platform URL.
    // Profile display names can be stale or unrelated to the streamer's login.
    nameLabel.textContent = channel.name;
    name.append(nameLabel);
    info.append(name);
    const liveDetails = document.createElement("div");
    liveDetails.className = "streamer-live-details" + (details?.isLive ? "" : " hidden");
    const detailMeta = document.createElement("div");
    detailMeta.className = "streamer-live-meta";
    const viewers = document.createElement("span");
    viewers.className = "streamer-viewers";
    viewers.textContent = details?.isLive && Number.isFinite(details.viewers) ? "● " + Number(details.viewers).toLocaleString(activeLocale()) + " зрителей" : "";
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
      const startedLabel = new Intl.DateTimeFormat(activeLocale(), {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
      }).format(new Date(startedAtMs)).replace(", ", activeLocale().startsWith("ru") ? " в " : " at ");
      const tooltip = "Эфир начался " + startedLabel;
      status.title = tooltip;
      duration.title = tooltip;
      statusWrap.append(duration);
    } else if (displayedStatus === "offline") {
      const offlineStartedAt = channelOfflineTimes.get(String(channel.id));
      if (Number.isFinite(offlineStartedAt)) {
        const endedLabel = new Intl.DateTimeFormat(activeLocale(), {
          day: "2-digit", month: "2-digit", year: "numeric",
          hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).format(new Date(offlineStartedAt)).replace(", ", activeLocale().startsWith("ru") ? " в " : " at ");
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
    if (!existing) {
      card.addEventListener("click", event => {
        const currentChannel = channels.find(item => String(item.id) === card.dataset.channelId);
        if (!currentChannel || !deleteSelectionMode || event.target.closest(".streamer-actions")) return;
        toggleDeleteSelection(currentChannel);
      });
      card.addEventListener("keydown", event => {
        const currentChannel = channels.find(item => String(item.id) === card.dataset.channelId);
        if (currentChannel && deleteSelectionMode && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          toggleDeleteSelection(currentChannel);
        }
      });
    }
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
    card.replaceChildren(avatar, info, statusWrap, actions);
    orderedCards.push(card);
  });
  for (const staleCard of existingCards.values()) staleCard.remove();
  for (let index = 0; index < orderedCards.length; index += 1) {
    const card = orderedCards[index];
    const current = grid.children[index] || null;
    if (current !== card) grid.insertBefore(card, current);
  }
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
  }
  emptyState.classList.toggle("hidden", visible.length > 0);
  renderMultiStream();
  document.getElementById("emptyTitle").textContent = channels.length && !visible.length ? "Ничего не найдено" : "Здесь пока пусто";
  document.getElementById("emptyDescription").textContent = channels.length && !visible.length ? "Попробуй изменить запрос или выбрать другую платформу." : "Добавь первого стримера — соберём все каналы в одной ленте.";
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
  syncStreamDurationTimer();
}
