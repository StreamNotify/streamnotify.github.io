function formatClipDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Дата неизвестна";
  return date.toLocaleString(activeLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function formatClipDuration(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
let clipsAbortController = null;
const CLIPS_WORKSPACE_CACHE_KEY = "streamhub.clips-workspace.v1";
const CLIPS_WORKSPACE_CACHE_TTL = 24 * 60 * 60 * 1000;
function persistClipWorkspaceCache() {
  try {
    const cachedClips = clipsData.slice(0, 200).map(clip => ({
      id: String(clip.id ?? ""),
      platform: clip.platform,
      slug: typeof clip.slug === "string" ? clip.slug : "",
      url: typeof clip.url === "string" && clip.url.startsWith("https://") ? clip.url : "",
      title: typeof clip.title === "string" ? clip.title.slice(0, 500) : "",
      thumbnailUrl: typeof clip.thumbnailUrl === "string" && clip.thumbnailUrl.startsWith("https://") ? clip.thumbnailUrl : "",
      durationSeconds: Math.max(0, Number(clip.durationSeconds) || 0),
      viewCount: Math.max(0, Number(clip.viewCount) || 0),
      createdAt: typeof clip.createdAt === "string" ? clip.createdAt : "",
      channelName: typeof clip.channelName === "string" ? clip.channelName : "",
      description: typeof clip.description === "string" ? clip.description.slice(0, 300) : "",
      game: typeof clip.game === "string" ? clip.game.slice(0, 120) : "",
      broadcaster: {
        login: typeof clip.broadcaster?.login === "string" ? clip.broadcaster.login : "",
        displayName: typeof clip.broadcaster?.displayName === "string" ? clip.broadcaster.displayName : ""
      }
    })).filter(clip => clip.id && ["Kick", "Twitch"].includes(clip.platform));
    localStorage.setItem(CLIPS_WORKSPACE_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      selectedChannelIds: [...clipsSelectedChannelIds],
      displayLimit: clipsDisplayLimit,
      clips: cachedClips
    }));
  } catch (error) {
    console.warn("Clip workspace cache could not be saved:", error);
  }
}
function restoreClipWorkspaceCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(CLIPS_WORKSPACE_CACHE_KEY) || "null");
    if (!cached || !Number.isFinite(cached.savedAt) || Date.now() - cached.savedAt > CLIPS_WORKSPACE_CACHE_TTL || !Array.isArray(cached.clips)) return;
    clipsData = cached.clips.filter(clip =>
      clip && typeof clip.id === "string" && ["Kick", "Twitch"].includes(clip.platform)
    );
    clipsSelectedChannelIds = new Set(
      Array.isArray(cached.selectedChannelIds) ? cached.selectedChannelIds.map(String) : []
    );
    clipsDisplayLimit = Number.isFinite(cached.displayLimit)
      ? Math.max(20, Math.min(1000, cached.displayLimit))
      : 20;
    clipsHasLoaded = clipsData.length > 0;
  } catch (error) {
    console.warn("Clip workspace cache could not be restored:", error);
  }
}
restoreClipWorkspaceCache();

function cancelClipSearch() {
  clipsRequestId += 1;
  clipsAbortController?.abort();
  clipsAbortController = null;
  clipsLoading = false;
  clipsProgressMessage = "";
}

function abortableDelay(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new DOMException("Request aborted", "AbortError"));
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      reject(signal.reason || new DOMException("Request aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, milliseconds);
    signal?.addEventListener("abort", abort, { once: true });
  });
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
  const optionsAreCurrent = period.options.length === periods.length &&
    periods.every(([value, label], index) =>
      period.options[index].value === value && period.options[index].textContent === label
    );
  if (!optionsAreCurrent) {
    period.replaceChildren(...periods.map(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      return option;
    }));
  }
  period.value = periods.some(([value]) => value === current) ? current : "all_time";
  period.disabled = !channel || clipsLoading;
}

function renderClipsPanel() {
  const results = document.getElementById("clipsResultsPanel");
  results?.classList.remove("hidden");
  const list = document.getElementById("clipsChannelList");
  if (!list) return;
  const existingOptions = new Map(
    Array.from(list.children, option => [option.dataset.channelId, option])
  );
  const orderedOptions = [];
  const orderedChannels = [...channels].sort((a, b) =>
    Number(channelStatuses.get(String(b.id)) === "online") - Number(channelStatuses.get(String(a.id)) === "online")
  );
  for (const channel of orderedChannels) {
    const id = String(channel.id);
    const isSelected = clipsSelectedChannelIds.has(id);
    const isOnline = channelStatuses.get(id) === "online";
    const channelDisplay = channelDetails.get(channel.url);
    const displayName = channelDisplay?.displayName || channel.name;
    const signature = JSON.stringify([channel.name, channel.platform, displayName, isSelected, isOnline, clipsLoading]);
    const existing = existingOptions.get(id);
    if (existing && existing.dataset.renderSignature === signature) {
      orderedOptions.push(existing);
      existingOptions.delete(id);
      continue;
    }
    if (existing) {
      existing.remove();
      existingOptions.delete(id);
    }
    const option = document.createElement("button");
    option.dataset.channelId = id;
    option.dataset.renderSignature = signature;
    option.type = "button";
    option.className = "clips-channel-option" + (isSelected ? " clips-channel-selected" : "");
    option.disabled = clipsLoading;
    option.setAttribute("aria-pressed", isSelected ? "true" : "false");
    const name = document.createElement("span");
    name.className = "clips-channel-name";
    if (isOnline) {
      const liveDot = document.createElement("span");
      liveDot.className = "clips-channel-live-dot";
      liveDot.setAttribute("aria-label", "В эфире");
      liveDot.title = "В эфире";
      name.append(liveDot);
    }
    const nameText = document.createElement("span");
    nameText.className = "clips-channel-name-text";
    nameText.textContent = displayName;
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
      persistClipWorkspaceCache();
      const query = document.getElementById("clipsQuery");
      if (query) query.value = "";
      renderClipsPanel();
    });
    orderedOptions.push(option);
  }
  for (const staleOption of existingOptions.values()) staleOption.remove();
  for (let index = 0; index < orderedOptions.length; index += 1) {
    const option = orderedOptions[index];
    const current = list.children[index] || null;
    if (current !== option) list.insertBefore(option, current);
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
  if (minViewsLabel) minViewsLabel.textContent = "От " + clipsMinViewsValue.toLocaleString(activeLocale());
  if (maxViewsLabel) maxViewsLabel.textContent = "До " + clipsMaxViewsValue.toLocaleString(activeLocale());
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
  if (rangeTrack) rangeTrack.style.background = "linear-gradient(to right, var(--sh-color-e5ece7) 0%, var(--sh-color-e5ece7) " + leftPercent + "%, var(--sh-accent) " + leftPercent + "%, var(--sh-accent) " + rightPercent + "%, var(--sh-color-e5ece7) " + rightPercent + "%, var(--sh-color-e5ece7) 100%)";
  const queryInput = document.getElementById("clipsQuery");
  if (queryInput) queryInput.disabled = clipsLoading || clipsData.length === 0;
  minViewsInput.disabled = maxViewsInput.disabled = clipsLoading || clipsData.length === 0;
  const minViews = clipsMinViewsValue;
  const maxViews = clipsMaxViewsValue;
  const visible = clipsData.filter(clip =>
    (Number(clip.viewCount) || 0) >= minViews &&
    (Number(clip.viewCount) || 0) <= maxViews &&
    (!query || [clip.title, clip.description, clip.game].filter(Boolean).join(" ").toLocaleLowerCase("ru").includes(query))
  );
  const displayed = visible.slice(0, clipsDisplayLimit);
  const renderSignature = JSON.stringify([
    displayed, clipsErrorMessage, clipsErrorCount,
    clipsProgressMessage, clipsHasLoaded, clipsDisplayLimit,
    clipsMinViewsValue, clipsMaxViewsValue, query
  ]);
  if (grid.dataset.renderSignature === renderSignature) return;
  grid.dataset.renderSignature = renderSignature;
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
              const response = await supabaseFunctionFetch(TWITCH_CLIPS_FUNCTION_URL, {
                action: "resolve_kick_clip",
                clip_id: String(clip.id || "")
              }, { token: session?.access_token, signal: channelPollingController?.signal });
              const result = await readSupabaseFunctionJson(response, "Не удалось получить видео клипа.");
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
    views.textContent = (Number(clip.viewCount) || 0).toLocaleString(activeLocale()) + " просмотров";
    const date = document.createElement("span");
    date.textContent = formatClipDate(clip.createdAt);
    meta.append(views, date);
    info.append(title, channel, meta);
    card.append(link, info);
    grid.append(card);
  }
  empty.classList.toggle("hidden", visible.length > 0 || (!clipsLoading && clipsData.length > 0));
  if (clipsLoading && !clipsData.length) {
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
        ? "Загрузка завершена: " + clipsData.length.toLocaleString(activeLocale()) + (clipsData.length >= 1000 ? " (достигнут лимит 1 000)" : "") + " · показано: " + displayed.length + (clipsErrorCount ? " · ошибок каналов: " + clipsErrorCount + (clipsErrorMessage ? " · " + clipsErrorMessage : "") : "")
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
  clipsLoading = true;
  clipsHasLoaded = clipsData.length > 0;
  clipsProgressMessage = "";
  const requestId = ++clipsRequestId;
  const requestController = new AbortController();
  clipsAbortController = requestController;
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
    let replacedCachedResults = false;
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
        const send = token => supabaseFunctionFetch(TWITCH_CLIPS_FUNCTION_URL, {
          action: "search_clips",
          channel_ids: [String(channel.id)],
          period: selectedPeriod,
          cursor,
          sort
        }, { token, signal: requestController.signal });
        let response = await send(session?.access_token);
        if (requestId !== clipsRequestId) return;
        if (response.status === 401) {
          await kickApi("profile_get");
          if (requestId !== clipsRequestId) return;
          try { session = JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null"); } catch {}
          response = await send(session?.access_token);
        }
        const result = await readSupabaseFunctionJson(response, "Не удалось получить клипы");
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
        if (!replacedCachedResults) {
          clipsData = [];
          seenClipKeys.clear();
          const clipsQueryInput = document.getElementById("clipsQuery");
          if (clipsQueryInput) clipsQueryInput.value = "";
          clipsErrorMessage = "";
          clipsErrorCount = 0;
          clipsDisplayLimit = 20;
          clipsMinViewsValue = null;
          clipsMaxViewsValue = null;
          replacedCachedResults = true;
        }
        const pageClips = Array.isArray(result.clips) ? result.clips : [];
        for (const clip of pageClips) {
          const key = clip.platform + ":" + clip.id;
          if (!seenClipKeys.has(key) && clipsData.length < maxClips) {
            seenClipKeys.add(key);
            clipsData.push(clip);
          }
        }
        pageNumber++;
        persistClipWorkspaceCache();
        renderClipsResults();
        const nextCursor = typeof result.nextCursor === "string" ? result.nextCursor : "";
        if (clipsData.length >= maxClips || result.hasMore !== true || !nextCursor || seenCursors.has(nextCursor) || pageClips.length === 0) break;
        seenCursors.add(nextCursor);
        cursor = nextCursor;
        await abortableDelay(450, requestController.signal);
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
    if (requestId === clipsRequestId && error.name !== "AbortError") {
      clipsErrorMessage = [clipsErrorMessage, error.message].filter(Boolean).join(" · ").slice(0, 500);
      clipsProgressMessage = "";
    }
  } finally {
    if (requestId === clipsRequestId) {
      clipsLoading = false;
      clipsProgressMessage = "";
      if (clipsAbortController === requestController) clipsAbortController = null;
      clipsHasLoaded = clipsData.length > 0 || !clipsErrorMessage;
      persistClipWorkspaceCache();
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
  persistClipWorkspaceCache();
  renderClipsResults();
});
