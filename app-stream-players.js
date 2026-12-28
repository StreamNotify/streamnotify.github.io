const expandedStreamIds = new Set();

let streamerPlayerGridResizeObserver = null;

function syncStreamerPlayerGridSpace() {
  const grid = document.querySelector(".streamer-grid");
  if (!grid) return;

  if (!streamerPlayerGridResizeObserver) {
    streamerPlayerGridResizeObserver = new ResizeObserver(syncStreamerPlayerGridSpace);
    streamerPlayerGridResizeObserver.observe(grid);
  }

  const players = Array.from(grid.querySelectorAll(".streamer-inline-player"));
  if (!players.length) {
    grid.style.removeProperty("--streamer-player-space");
    return;
  }

  const playerHeight = Math.max(...players.map(player => player.getBoundingClientRect().height));
  const reservedSpace = Math.ceil(playerHeight + 11);
  const nextValue = reservedSpace + "px";
  if (grid.style.getPropertyValue("--streamer-player-space") !== nextValue) {
    grid.style.setProperty("--streamer-player-space", nextValue);
  }
}

function getStreamerEmbed(channel) {
  try {
    const safe = validatedChannelUrl(channel.url, channel.platform);
    if (!safe) return null;
    const url = new URL(safe);
    const slug = url.pathname.split("/").filter(Boolean)[0];
    if (channel.platform === "Twitch") {
      return "https://player.twitch.tv/?channel=" + encodeURIComponent(slug) +
        "&parent=" + encodeURIComponent(location.hostname) + "&autoplay=true&muted=true";
    }
    if (channel.platform === "Kick") {
      return "https://player.kick.com/" + encodeURIComponent(slug) + "?muted=true";
    }
  } catch {}
  return null;
}

function createStreamerInlinePlayer(channel) {
  const embed = getStreamerEmbed(channel);
  if (!embed) return null;
  const player = document.createElement("div");
  player.className = "streamer-inline-player" + (channel.platform === "Kick" ? " kick-player" : "");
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
    player._resizeObserver = observer;
    observer.observe(player);
    resizeKickPlayer();
  }
  player.append(frame);
  return player;
}
