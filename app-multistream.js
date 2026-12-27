let multiStreamIds = [];
const MULTI_STREAM_CACHE_KEY = "streamhub.multi-stream.v1";
function restoreMultiStreamPreferencesCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(MULTI_STREAM_CACHE_KEY) || "null");
    if (Array.isArray(cached?.channelIds)) {
      multiStreamIds = [...new Set(cached.channelIds.map(String))];
    }
  } catch (error) {
    console.warn("Multi-stream preferences cache could not be restored:", error);
  }
}
function persistMultiStreamPreferencesCache() {
  try {
    localStorage.setItem(MULTI_STREAM_CACHE_KEY, JSON.stringify({ channelIds: multiStreamIds }));
  } catch (error) {
    console.warn("Multi-stream preferences cache could not be saved:", error);
  }
}
restoreMultiStreamPreferencesCache();
let multiStreamSaveQueue = Promise.resolve();
async function loadMultiStreamPreferences({ signal, generation = channelPollingGeneration } = {}) {
  try {
    const result = await kickApi("multi_stream_get", {}, { signal: signal || channelPollingController?.signal });
    if (generation !== channelPollingGeneration) return;
    multiStreamIds = result.has_preferences && Array.isArray(result.channel_ids)
      ? result.channel_ids.map(String)
      : [];
    persistMultiStreamPreferencesCache();
  } catch (error) {
    if (generation !== channelPollingGeneration || error.name === "AbortError") return;
    console.error("Multi-stream preferences load failed:", error);
    // Keep the locally restored selection; a temporary network failure must not blank the view.
  }
  if (generation !== channelPollingGeneration) return;
  render();
  renderMultiStream();
}

function saveMultiStream() {
  const snapshot = [...multiStreamIds];
  persistMultiStreamPreferencesCache();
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
