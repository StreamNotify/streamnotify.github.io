function getTwitchLogin(channel) {
  try {
    const url = new URL(channel.url);
    if (!/(^|\.)twitch\.tv$/i.test(url.hostname)) return null;
    return url.pathname.split("/").filter(Boolean)[0]?.toLowerCase() || null;
  } catch {
    return null;
  }
}

async function checkTwitchChannel(channel, generation) {
  const login = getTwitchLogin(channel);
  const id = String(channel.id);
  if (generation !== channelPollingGeneration) return;
  if (!login) {
    channelStatuses.set(id, "error");
    return;
  }

  try {
    const endpoint = "https://decapi.me/twitch/uptime/" + encodeURIComponent(login)
      + "?offline_msg=STREAMHUB_OFFLINE";
    const response = await fetch(endpoint, { cache: "no-store", signal: channelPollingController?.signal });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const result = (await response.text()).trim();
    if (generation !== channelPollingGeneration) return;
    if (!result || /error|bad request|not found/i.test(result)) throw new Error(result || "Пустой ответ");
    if (/STREAMHUB_OFFLINE|\bis offline\b|offline/i.test(result)) {
      channelStatuses.set(id, "offline");
    } else if (/\d+\s*(days?|hours?|minutes?|seconds?)\b/i.test(result)) {
      channelStatuses.set(id, "online");
    } else {
      // Unknown or malformed upstream responses are not proof that a channel is live.
      channelStatuses.set(id, "error");
    }
  } catch (error) {
    if (generation !== channelPollingGeneration || error.name === "AbortError") return;
    console.error("Twitch status check failed:", login, error);
    channelStatuses.set(id, "error");
  }
}

async function checkTwitchStatuses() {
  if (twitchCheckRunning) return;
  twitchCheckRunning = true;
  const generation = channelPollingGeneration;
  try {
    const twitchChannels = channels.filter(channel => channel.platform === "Twitch");
    await Promise.all(twitchChannels.map(channel => checkTwitchChannel(channel, generation)));
    if (generation !== channelPollingGeneration) return;
    render();
    renderClipsPanel();
  } finally {
    twitchCheckRunning = false;
    if (generation !== channelPollingGeneration) {
      if (remoteReady && channels.some(channel => channel.platform === "Twitch")) queueMicrotask(checkTwitchStatuses);
    } else if (remoteReady && channels.some(channel => channel.platform === "Twitch") && !twitchCheckTimer) {
      twitchCheckTimer = setInterval(checkTwitchStatuses, 60000);
    }
  }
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
  if (kickCheckRunning) return;
  kickCheckRunning = true;
  const generation = channelPollingGeneration;
  try {
    const kickChannels = channels.filter(channel => channel.platform === "Kick");
    const groups = [];
    for (let i = 0; i < kickChannels.length; i += 50) groups.push(kickChannels.slice(i, i + 50));

    for (const group of groups) {
      if (generation !== channelPollingGeneration) return;
      const entries = group.map(channel => ({ channel, slug: getKickSlug(channel) }));
      entries.forEach(({ channel, slug }) => {
        if (!slug) channelStatuses.set(String(channel.id), "error");
        else channelStatuses.set(String(channel.id), "checking");
      });
      const valid = entries.filter(item => item.slug);
      if (!valid.length) continue;

      try {
        const response = await supabaseFunctionFetch(KICK_FUNCTION_URL, {
          action: "check_statuses",
          slugs: valid.map(item => item.slug)
        }, { signal: channelPollingController?.signal });
        const result = await readSupabaseFunctionJson(response, "Kick status request failed");
        if (generation !== channelPollingGeneration) return;
        for (const item of valid) {
          const status = result.statuses?.[item.slug];
          channelStatuses.set(String(item.channel.id), status === "online" ? "online" : status === "offline" ? "offline" : "error");
        }
      } catch (error) {
        if (generation !== channelPollingGeneration || error.name === "AbortError") return;
        console.error("Kick status check failed:", error);
        valid.forEach(item => channelStatuses.set(String(item.channel.id), "error"));
      }
    }
    if (generation !== channelPollingGeneration) return;
    render();
    renderClipsPanel();
  } finally {
    kickCheckRunning = false;
    if (generation !== channelPollingGeneration) {
      if (remoteReady && channels.some(channel => channel.platform === "Kick")) queueMicrotask(checkKickStatuses);
    } else if (remoteReady && channels.some(channel => channel.platform === "Kick") && !kickCheckTimer) {
      kickCheckTimer = setInterval(checkKickStatuses, 60000);
    }
  }
}


function preloadTwitchAvatarForSwap(url) {
  return new Promise(resolve => {
    const image = new Image();
    let settled = false;
    const finish = ready => {
      if (settled) return;
      settled = true;
      resolve(Boolean(ready && image.naturalWidth > 0));
    };
    const decode = () => {
      if (typeof image.decode === "function") {
        image.decode().then(() => finish(true), () => finish(image.naturalWidth > 0));
      } else {
        finish(true);
      }
    };
    image.decoding = "sync";
    image.onload = decode;
    image.onerror = () => finish(false);
    image.src = url;
    if (image.complete && image.naturalWidth > 0) decode();
  });
}

async function checkStreamDetails() {
  if (detailsCheckRunning) return;
  const generation = channelPollingGeneration;
  const targets = channels.filter(channel => ["Kick", "Twitch"].includes(channel.platform));
  if (!targets.length) return;
  detailsCheckRunning = true;
  const pendingTwitchAvatarUpdates = [];
  try {
    const response = await supabaseFunctionFetch(KICK_FUNCTION_URL, {
      action: "stream_details",
      channels: targets.map(channel => ({ platform: channel.platform, url: channel.url }))
    }, { signal: channelPollingController?.signal });
    const result = await readSupabaseFunctionJson(response, "Stream details request failed");
    if (generation !== channelPollingGeneration) return;
    for (const channel of targets) {
      const slug = new URL(channel.url).pathname.split("/").filter(Boolean)[0].toLowerCase();
      const detail = result.details?.[channel.platform + ":" + slug];
      if (detail && typeof detail === "object") {
        const previousDetail = channelDetails.get(channel.url);
        let nextDetail = detail;
        if (channel.platform === "Twitch") {
          if (typeof detail.isLive !== "boolean") {
            nextDetail = { ...previousDetail, ...detail, isLive: previousDetail?.isLive ?? null };
            for (const field of ["viewers", "category", "title", "startedAt"]) {
              if (detail[field] == null && previousDetail?.[field] != null) {
                nextDetail[field] = previousDetail[field];
              }
            }
          } else if (detail.isLive) {
            nextDetail = { ...previousDetail, ...detail };
            for (const field of ["viewers", "category", "title", "startedAt"]) {
              if (detail[field] == null && previousDetail?.[field] != null) {
                nextDetail[field] = previousDetail[field];
              }
            }
          }
        }
        channelDetails.set(channel.url, nextDetail);
        const hasConfirmedStreamData = typeof detail.isLive === "boolean" ||
          ["viewers", "category", "title"].some(field => detail[field] != null);
        if (hasConfirmedStreamData) channelDetailsUpdatedAt.set(channel.url, Date.now());
        if (channel.platform === "Twitch" && typeof detail.profilePicture === "string" &&
            detail.profilePicture.startsWith("https://")) {
          const previousPicture = channelAvatars.get(channel.url) || null;
          if (detail.profilePicture !== previousPicture) {
            pendingTwitchAvatarUpdates.push({
              channelUrl: channel.url,
              previousPicture,
              picture: detail.profilePicture
            });
          }
        }
        if (typeof detail.isLive === "boolean") {
          channelStatuses.set(String(channel.id), detail.isLive ? "online" : "offline");
        }
      } else {
        // A partial upstream failure must not erase the last successfully loaded metadata.
      }
    }
    persistChannelAvatarCache();
    persistStreamDataCache();
    render();
    renderClipsPanel();

    // Keep the currently visible image until its replacement has loaded and decoded.
    for (const update of pendingTwitchAvatarUpdates) {
      void preloadTwitchAvatarForSwap(update.picture).then(ready => {
        if (!ready || generation !== channelPollingGeneration) return;
        if (!channels.some(channel => channel.url === update.channelUrl)) return;
        if ((channelAvatars.get(update.channelUrl) || null) !== update.previousPicture) return;
        channelAvatars.set(update.channelUrl, update.picture);
        persistChannelAvatarCache();
        persistStreamDataCache();
        render();
      });
    }
  } catch (error) {
    if (generation !== channelPollingGeneration || error.name === "AbortError") return;
    console.error("Stream details refresh failed:", error);
  } finally {
    detailsCheckRunning = false;
    if (generation !== channelPollingGeneration) {
      if (remoteReady && channels.some(channel => ["Kick", "Twitch"].includes(channel.platform))) queueMicrotask(checkStreamDetails);
    } else if (remoteReady && channels.some(channel => ["Kick", "Twitch"].includes(channel.platform)) && !detailsCheckTimer) {
      detailsCheckTimer = setInterval(checkStreamDetails, 60000);
    }
  }
}
