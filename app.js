const SUPABASE_URL = "https://srzyvxhmdrobxaeesgna.supabase.co";
const SUPABASE_KEY = "sb_publishable_f8kiErzZozUhnKy1Ml_emw_BGKeE5uf";
const platforms = ["Twitch", "Kick"];
const activeLocale = () => "ru-RU";
let channels = [];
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
      }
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
  localStorage.removeItem("streamnotify.kick.profile.v1");
  kickProfileData = null;
  expandedStreamIds.clear();
  channels = [];
  channelOfflineTimes.clear();
  channelStatuses.clear();
  lastConfirmedStatuses.clear();
  channelAvatars.clear();
  channelDetails.clear();
  notificationPreferences.clear();
  deleteSelectionMode = false;
  selectedDeleteIds.clear();
  remoteReady = false;
  stopChannelPolling();
  document.documentElement.classList.remove("workspace-hydrating");
  renderKickProfile();
  render();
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
    render();
  } catch (error) {
    if (generation !== channelPollingGeneration || error.name === "AbortError") return;
    console.error("Channel avatar lookup failed:", error);
  }
}

async function loadRemoteChannels() {
  const session = (() => { try { return JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch { return null; } })();
  if (!session?.access_token) {
    expandedStreamIds.clear();
    channels = [];
    channelOfflineTimes.clear();
    remoteReady = false;
    stopChannelPolling();
    render();
    document.documentElement.classList.remove("workspace-hydrating");
    return;
  }

  if (!channels.length) document.documentElement.classList.add("workspace-hydrating");
  stopChannelPolling();
  if (channels.length) {
    remoteReady = true;
    render();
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
    remoteReady = true;
  } catch (error) {
    if (!isCurrentSession() || error.name === "AbortError") return;
    console.error(error);
    if (!channels.length) channels = [];
    remoteReady = false;
  }

  if (!isCurrentSession()) return;
  render();

  if (!remoteReady) {
    await profilePromise;
    if (isCurrentSession()) document.documentElement.classList.remove("workspace-hydrating");
    return;
  }

  const backgroundTasks = [
    loadNotificationPreferences({ signal, generation }),
    loadChannelStates({ signal, generation }),
    loadChannelAvatars(),
    checkStreamDetails(),
    // Resolve every platform's initial status before releasing the startup screen.
    checkTwitchStatuses(),
    checkKickStatuses()
  ];
  if (!channelStatesTimer && channels.length) channelStatesTimer = setInterval(loadChannelStates, 60000);
  await Promise.allSettled(backgroundTasks);
  await profilePromise;
  if (!isCurrentSession()) return;
  // Keep the startup screen visible until every streamer avatar currently used by a
  // streamer card has loaded and decoded.
  const cardImages = Array.from(grid.querySelectorAll("img"));
  await Promise.allSettled(cardImages.map(image => {
    const decode = () => typeof image.decode === "function" ? image.decode() : Promise.resolve();
    if (image.complete) return decode();
    return new Promise(resolve => {
      const finish = () => { decode().catch(() => {}).finally(resolve); };
      image.addEventListener("load", finish, { once: true });
      image.addEventListener("error", resolve, { once: true });
    });
  }));
  if (isCurrentSession()) document.documentElement.classList.remove("workspace-hydrating");
}

async function deleteChannel(channel) {
  if (!confirm("Удалить канал «" + channel.name + "» из твоего списка?")) return;
  try {
    await kickApi("channels_delete", { id: String(channel.id) });
    channels = channels.filter(item => String(item.id) !== String(channel.id));
    expandedStreamIds.delete(String(channel.id));
    channelStatuses.delete(String(channel.id));
    channelOfflineTimes.delete(String(channel.id));
    render();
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
  } catch (error) {
    console.error("Public streamer stats failed:", error);
    const userCount = document.getElementById("userCount");
    if (userCount) userCount.textContent = "—";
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
  const getDisplayedStatus = channel => {
    const id = String(channel.id);
    const currentStatus = channelStatuses.get(id);
    return currentStatus === "checking" ? lastConfirmedStatuses.get(id) : currentStatus;
  };
  const getDefaultSortedChannels = () => channels.slice().sort((a, b) => {
    const aOnline = getDisplayedStatus(a) === "online";
    const bOnline = getDisplayedStatus(b) === "online";
    // Preserve the existing default: live channels first by viewers, then alphabetical.
    if (aOnline !== bOnline) return Number(bOnline) - Number(aOnline);
    if (aOnline) {
      const aViewers = Number(channelDetails.get(a.url)?.viewers) || 0;
      const bViewers = Number(channelDetails.get(b.url)?.viewers) || 0;
      if (aViewers !== bViewers) return bViewers - aViewers;
    }
    const aName = channelDetails.get(a.url)?.displayName || a.name;
    const bName = channelDetails.get(b.url)?.displayName || b.name;
    return aName.localeCompare(bName, activeLocale(), { sensitivity: "base", numeric: true });
  });
  const sortedChannels = getDefaultSortedChannels();
  const visible = sortedChannels.filter(channel =>
    (activePlatform === "all" || (channel.platform === activePlatform && getDisplayedStatus(channel) === "online")) &&
    ((channelDetails.get(channel.url)?.displayName || channel.name).toLocaleLowerCase("ru").includes(query) || channel.platform.toLocaleLowerCase("ru").includes(query))
  );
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
      activeLocale(), channel.name, channel.url, channel.platform, details || null,
      signatureStatus || null, channelOfflineTimes.get(id) || null,
      channelAvatars.get(channel.url) || null, expandedStreamIds.has(id),
      loggedIn, deleteSelectionMode, selectedDeleteIds.has(id),
      notificationPreferences.get(id) || null, loggedIn, deleteSelectionMode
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
    card.draggable = false;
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
          };
      avatar.append(avatarImage);
    }
    const avatarLink = existing?.querySelector(".avatar-link") || document.createElement("a");
    avatarLink.className = "avatar-link";
    avatarLink.href = channel.url;
    avatarLink.target = "_blank";
    avatarLink.rel = "noopener noreferrer";
    avatarLink.title = "Открыть стрим на " + channel.platform;
    avatarLink.setAttribute("aria-label", "Открыть трансляцию " + channel.name + " на " + channel.platform + " в новой вкладке");
    avatarLink.addEventListener("click", event => {
      if (deleteSelectionMode) event.preventDefault();
    });
    if (avatar.parentElement !== avatarLink) avatarLink.replaceChildren(avatar);

    const info = document.createElement("div");
    info.className = "streamer-info";
    const name = document.createElement("div");
    name.className = "streamer-name";
    const nameLabel = document.createElement("span");
    nameLabel.className = "streamer-name-text";
    // Always show the actual channel nickname saved from the platform URL.
    // Profile display names can be stale or unrelated to the streamer's login.
    nameLabel.textContent = details?.displayName || channel.name;
    name.append(nameLabel);
    info.append(name);
    const liveDetails = document.createElement("div");
    liveDetails.className = "streamer-live-details" + (details?.isLive ? "" : " hidden");
    const detailMeta = document.createElement("div");
    detailMeta.className = "streamer-live-meta";
    const viewers = document.createElement("span");
    viewers.className = "streamer-viewers";
    if (details?.isLive && Number.isFinite(details.viewers)) {
      const viewersLabel = document.createElement("span");
      viewersLabel.textContent = "Зрителей: ";
      const viewersValue = document.createElement("span");
      viewersValue.className = "streamer-viewers-value";
      viewersValue.textContent = Number(details.viewers).toLocaleString(activeLocale());
      viewers.append(viewersLabel, viewersValue);
    }
    const category = document.createElement("span");
    category.className = "streamer-category";
    if (details?.category) {
      const categoryLabel = document.createElement("span");
      categoryLabel.textContent = "Категория: ";
      const categoryValue = document.createElement("span");
      categoryValue.className = "streamer-category-value";
      categoryValue.textContent = details.category;
      category.append(categoryLabel, categoryValue);
    }
    detailMeta.append(viewers, category);
    const streamTitle = document.createElement("div");
    streamTitle.className = "streamer-live-title";
    streamTitle.textContent = details?.title || "";
    streamTitle.title = details?.title || "";
    liveDetails.append(detailMeta, streamTitle);
    const statusWrap = document.createElement("div");
    statusWrap.className = "streamer-status-wrap";
    const status = document.createElement("span");
    status.className = "streamer-status";
    const channelStatus = channelStatuses.get(String(channel.id));
    const displayedStatus = channelStatus === "checking"
      ? lastConfirmedStatuses.get(String(channel.id))
      : channelStatus;
    if (["Twitch", "Kick"].includes(channel.platform)) {
      status.textContent = displayedStatus === "online" ? "В эфире:"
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
      duration.textContent = formatStreamDuration((Date.now() - startedAtMs) / 1000);
      const startedDateValue = new Date(startedAtMs);
      const startedDateParts = new Intl.DateTimeFormat(activeLocale(), {
        day: "2-digit", month: "2-digit", year: "numeric"
      }).formatToParts(startedDateValue);
      const startedDatePart = type => startedDateParts.find(part => part.type === type)?.value || "";
      const startedDateLabel = [startedDatePart("day"), startedDatePart("month"), startedDatePart("year")].join(".");
      const startedTimeLabel = new Intl.DateTimeFormat(activeLocale(), {
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
      }).format(startedDateValue);
      const startedLabel = startedDateLabel + " в " + startedTimeLabel;
      const tooltip = "Эфир начался " + startedLabel;
      status.title = tooltip;
      duration.title = tooltip;
      statusWrap.append(duration);
    } else if (displayedStatus === "offline") {
      const offlineStartedAt = channelOfflineTimes.get(String(channel.id));
      if (Number.isFinite(offlineStartedAt)) {
        const endedDateValue = new Date(offlineStartedAt);
        const endedDateParts = new Intl.DateTimeFormat(activeLocale(), {
          day: "2-digit", month: "2-digit", year: "numeric"
        }).formatToParts(endedDateValue);
        const endedDatePart = type => endedDateParts.find(part => part.type === type)?.value || "";
        const endedDateLabel = [endedDatePart("day"), endedDatePart("month"), endedDatePart("year")].join(".");
        const endedTimeLabel = new Intl.DateTimeFormat(activeLocale(), {
          hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).format(endedDateValue);
        const endedLabel = endedDateLabel + " в " + endedTimeLabel;
        status.textContent = "Последний эфир закончился:";
        const endedDate = document.createElement("span");
        endedDate.className = "streamer-ended-date";
        endedDate.textContent = endedLabel;
        statusWrap.append(endedDate);
      }
    }
    info.append(statusWrap, liveDetails);
    const actions = document.createElement("div");
    actions.className = "streamer-actions";
    card.classList.toggle("delete-selection-mode", deleteSelectionMode);
    card.classList.toggle("delete-selected", selectedDeleteIds.has(String(channel.id)));
    card.setAttribute("aria-selected", selectedDeleteIds.has(String(channel.id)) ? "true" : "false");
    card.tabIndex = deleteSelectionMode ? 0 : -1;
    if (!existing) {
      card.addEventListener("click", event => {
        const currentChannel = channels.find(item => String(item.id) === card.dataset.channelId);
        if (!currentChannel || !deleteSelectionMode || event.target.closest(".streamer-actions, .streamer-player-toggle")) return;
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
    let playerToggle = null;
    if (["Twitch", "Kick"].includes(channel.platform)) {
      playerToggle = document.createElement("button");
      const playerExpanded = expandedStreamIds.has(id);
      playerToggle.className = "streamer-player-toggle";
      playerToggle.type = "button";
      playerToggle.innerHTML = playerExpanded
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
      playerToggle.title = playerExpanded ? "Свернуть плеер" : "Открыть плеер";
      playerToggle.setAttribute("aria-label", playerToggle.title + ": " + channel.name);
      playerToggle.setAttribute("aria-expanded", String(playerExpanded));
      playerToggle.addEventListener("click", () => {
        if (playerExpanded) expandedStreamIds.delete(id);
        else expandedStreamIds.add(id);
        render();
      });

      if (localStorage.getItem(KICK_SESSION_KEY)) {
        const settings = document.createElement("div");
        settings.className = "notification-settings";
        settings.setAttribute("role", "group");
        settings.setAttribute("aria-label", "Настройки уведомлений для " + channel.name);
        const prefs = notificationPreferences.get(String(channel.id)) || { notify_live: true, notify_category: false, notify_stream_title: false, notify_viewers: false, viewer_threshold: 10000, notify_categories: [] };
        const allEnabled = prefs.notify_live && prefs.notify_category && prefs.notify_stream_title && prefs.notify_viewers;
        const noneEnabled = !prefs.notify_live && !prefs.notify_category && !prefs.notify_stream_title && !prefs.notify_viewers;
        settings.classList.toggle("notifications-all-enabled", allEnabled);
        settings.classList.toggle("notifications-none-enabled", noneEnabled);
        [
          { key: "notify_live", label: "Начало трансляции" },
          { key: "notify_category", label: "Смена категории" },
          { key: "notify_stream_title", label: "Изменение описания" },
          { key: "notify_viewers", label: "Онлайн выше" }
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
          if (item.key === "notify_category") {
            const categoryRow = document.createElement("div");
            categoryRow.className = "notification-category-row";
            categoryRow.append(setting);

            const configureButton = document.createElement("button");
            configureButton.className = "notification-category-config";
            configureButton.type = "button";
            configureButton.textContent = "Настроить";
            configureButton.setAttribute("aria-label", "Выбрать категории для " + channel.name);

            const picker = document.createElement("div");
            picker.className = "notification-category-picker hidden";
            const categoryInput = document.createElement("input");
            categoryInput.className = "notification-category-search";
            categoryInput.type = "search";
            categoryInput.autocomplete = "off";
            categoryInput.placeholder = "Поиск игры или категории...";
            categoryInput.setAttribute("aria-label", "Поиск игры или категории");

            const hint = document.createElement("div");
            hint.className = "notification-category-message notification-category-hint";
            hint.textContent = "Если список пуст, уведомления будут приходить при любой смене категории. Если выбраны категории — только при переходе на одну из них.";
            hint.setAttribute("role", "note");

            const selected = document.createElement("div");
            selected.className = "notification-category-selected";
            const selectedCategories = Array.isArray(prefs.notify_categories) ? prefs.notify_categories : [];
            selectedCategories.forEach(category => {
              const chip = document.createElement("button");
              chip.className = "notification-category-chip";
              chip.type = "button";
              chip.textContent = category.name + " ×";
              chip.title = "Удалить категорию " + category.name;
              chip.addEventListener("click", () => {
                saveNotificationPreference(channel, "notify_categories",
                  selectedCategories.filter(item => String(item.id) !== String(category.id)));
              });
              selected.append(chip);
            });

            const results = document.createElement("div");
            results.className = "notification-category-results";
            let categorySearchDebounce = null;
            categoryInput.addEventListener("input", () => {
              if (categorySearchDebounce) clearTimeout(categorySearchDebounce);
              categorySearchDebounce = setTimeout(() => {
                searchNotificationCategories(channel, categoryInput.value, results);
              }, 250);
            });
            configureButton.addEventListener("click", () => {
              const opening = picker.classList.contains("hidden");
              picker.classList.toggle("hidden", !opening);
              card.classList.toggle("category-picker-open", opening);
              if (opening) categoryInput.focus();
            });

            categoryRow.append(configureButton);
            picker.append(hint, categoryInput, selected, results);
            settings.append(categoryRow, picker);
          } else if (item.key === "notify_viewers") {
            const thresholdRow = document.createElement("div");
            thresholdRow.className = "notification-threshold-row";
            const thresholdInput = document.createElement("input");
            thresholdInput.className = "notification-threshold-input";
            thresholdInput.type = "number";
            thresholdInput.min = "1";
            thresholdInput.max = "100000000";
            thresholdInput.step = "1";
            thresholdInput.inputMode = "numeric";
            thresholdInput.value = String(Number.isInteger(Number(prefs.viewer_threshold)) ? Number(prefs.viewer_threshold) : 10000);
            thresholdInput.setAttribute("aria-label", "Порог зрителей для " + channel.name);
            thresholdInput.addEventListener("change", () => {
              const value = Number(thresholdInput.value);
              if (!Number.isSafeInteger(value) || value < 1 || value > 100000000) {
                thresholdInput.value = String(prefs.viewer_threshold || 10000);
                return;
              }
              saveNotificationPreference(channel, "viewer_threshold", value);
            });
            thresholdRow.append(setting, thresholdInput);
            settings.append(thresholdRow);
          } else {
            settings.append(setting);
          }
        });
        actions.append(settings);
      }
    } else {
      // Platform navigation is available through the platform label beside the nickname.
    }
    const existingPlayer = existing?.querySelector(".streamer-inline-player") || null;
    if (expandedStreamIds.has(id)) {
      if (existingPlayer) {
        card.replaceChildren(existingPlayer, avatarLink, info, actions, playerToggle);
      } else {
        card.replaceChildren(createStreamerInlinePlayer(channel), avatarLink, info, actions, playerToggle);
      }
    } else {
      existingPlayer?._resizeObserver?.disconnect();
      card.replaceChildren(avatarLink, info, actions, ...(playerToggle ? [playerToggle] : []));
    }
    orderedCards.push(card);
  });
  for (const staleCard of existingCards.values()) {
    staleCard.querySelector(".streamer-inline-player")?._resizeObserver?.disconnect();
    staleCard.remove();
  }
  for (let index = 0; index < orderedCards.length; index += 1) {
    const card = orderedCards[index];
    const current = grid.children[index] || null;
    if (current !== card) grid.insertBefore(card, current);
  }
  const loggedInForStats = !!localStorage.getItem(KICK_SESSION_KEY);
  document.querySelector(".stats").classList.toggle("hidden", !loggedInForStats);
  if (loggedInForStats) {
    document.getElementById("totalCount").textContent = channels.length;
    const liveCount = platform => channels.filter(channel =>
      channel.platform === platform && getDisplayedStatus(channel) === "online"
    ).length;
    document.getElementById("twitchLiveCount").textContent = liveCount("Twitch");
    document.getElementById("kickLiveCount").textContent = liveCount("Kick");
    document.getElementById("totalCountButton").setAttribute("aria-pressed", String(activePlatform === "all"));
    document.getElementById("twitchLiveButton").setAttribute("aria-pressed", String(activePlatform === "Twitch"));
    document.getElementById("kickLiveButton").setAttribute("aria-pressed", String(activePlatform === "Kick"));
  }
  emptyState.classList.toggle("hidden", visible.length > 0);
  document.getElementById("emptyTitle").textContent = channels.length && !visible.length ? "Ничего не найдено" : "Здесь пока пусто";
  document.getElementById("emptyDescription").textContent = channels.length && !visible.length ? "Попробуй изменить запрос или сбросить фильтр." : "Добавь первого стримера — соберём все каналы в одной ленте.";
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

