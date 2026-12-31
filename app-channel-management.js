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

  const deletedIds = new Set();
  const failed = [];
  // Each server deletion also updates the saved channel order. Run sequentially
  // so concurrent requests cannot overwrite one another's order changes.
  for (const channel of targets) {
    const id = String(channel.id);
    try {
      await kickApi("channels_delete", { id });
      deletedIds.add(id);
    } catch (error) {
      console.error("Не удалось удалить канал:", channel.name, error);
      failed.push(channel.name);
    }
  }

  if (deletedIds.size) {
    channels = channels.filter(channel => !deletedIds.has(String(channel.id)));
    if (channelOrderIds) channelOrderIds = channelOrderIds.filter(id => !deletedIds.has(String(id)));
    deletedIds.forEach(id => expandedStreamIds.delete(id));
    deletedIds.forEach(id => {
      channelStatuses.delete(id);
      channelOfflineTimes.delete(id);
      selectedDeleteIds.delete(id);
    });
  }

  // Keep failed channels selected so the user can retry without selecting them again.
  deleteSelectionMode = failed.length > 0;
  render();
  if (failed.length) alert("Не удалось удалить: " + failed.join(", ") + ". Они оставлены выделенными — можно повторить удаление.");
  else selectedDeleteIds.clear();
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
document.getElementById("totalCountButton").addEventListener("click", () => {
  activePlatform = "all";
  render();
});
document.getElementById("twitchLiveButton").addEventListener("click", () => {
  activePlatform = "Twitch";
  render();
});
document.getElementById("kickLiveButton").addEventListener("click", () => {
  activePlatform = "Kick";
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
  document.querySelectorAll(".filter").forEach(item => {
    const active = item.dataset.platform === "all";
    item.classList.toggle("active", active);
    item.setAttribute("aria-pressed", String(active));
  });
  render();
  checkTwitchStatuses();
  checkKickStatuses();
});
document.getElementById("streamerUrl").addEventListener("input", event => event.target.setCustomValidity(""));
