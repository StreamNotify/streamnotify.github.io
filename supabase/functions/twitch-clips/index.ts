import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://streamnotify.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TWITCH_CLIENT_ID = "kd1unb4b3q4t58fwlpcbzcbnm76a8fp";
const PERIODS: Record<string, string> = {
  last_day: "LAST_DAY",
  last_week: "LAST_WEEK",
  last_month: "LAST_MONTH",
  all_time: "ALL_TIME",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
async function db(path: string) {
  const response = await fetch(supabaseUrl + "/rest/v1/" + path, {
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
    },
  });
  const body = await response.text();
  let data: any = null;
  try { data = body ? JSON.parse(body) : null; } catch { data = body; }
  if (!response.ok) throw new Error(data?.message || "Database request failed (" + response.status + ")");
  return data;
}
async function kickUser(accessToken: string) {
  const response = await fetch("https://api.kick.com/public/v1/users", {
    headers: { Authorization: "Bearer " + accessToken },
  });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data.data) || !data.data[0]?.user_id) {
    throw new Error("Сессия Kick истекла. Войди снова.");
  }
  return String(data.data[0].user_id);
}
function getTwitchLogin(url: string) {
  try {
    const parsed = new URL(url);
    if (!["twitch.tv", "www.twitch.tv"].includes(parsed.hostname.toLowerCase())) return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    return parts.length === 1 && /^[a-zA-Z0-9_.-]{1,60}$/.test(parts[0]) ? parts[0].toLowerCase() : null;
  } catch { return null; }
}
function getKickSlug(url: string) {
  try {
    const parsed = new URL(url);
    if (!["kick.com", "www.kick.com"].includes(parsed.hostname.toLowerCase())) return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    return parts.length === 1 && /^[a-zA-Z0-9_.-]{1,60}$/.test(parts[0]) ? parts[0].toLowerCase() : null;
  } catch { return null; }
}
async function fetchTwitchClips(login: string, period: string, limit: number, cursor: string, sort: string) {
  const after = cursor ? `, after: "${cursor.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : "";
  const allowedSorts = ["VIEWS_DESC", "VIEWS_ASC", "TRENDING", "CREATED_AT_DESC", "CREATED_AT_ASC"];
  const twitchSort = allowedSorts.includes(sort) ? sort : "VIEWS_DESC";
  const query = `query {
    user(login: "${login}") {
      clips(first: ${limit}${after}, criteria: { period: ${period}, sort: ${twitchSort} }) {
        pageInfo { hasNextPage }
        edges {
          cursor
          node {
            id slug title createdAt viewCount durationSeconds url
            thumbnailURL(width: 480, height: 272)
            game { name }
            broadcaster { displayName login }
          }
        }
      }
    }
  }`;
  const response = await fetch("https://gql.twitch.tv/gql", {
    method: "POST",
    headers: {
      "Client-ID": TWITCH_CLIENT_ID,
      "Content-Type": "application/json",
      "Accept": "application/json",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    },
    body: JSON.stringify({ query }),
  });
  const data = await response.json();
  if (!response.ok || Array.isArray(data.errors)) {
    throw new Error(data.errors?.map((item: any) => item.message).join("; ") || "Twitch GraphQL request failed (" + response.status + ")");
  }
  const connection = data?.data?.user?.clips;
  if (!connection || !Array.isArray(connection.edges)) return null;
  const clips = connection.edges.map((edge: any) => {
    const clip = edge?.node || {};
    return {
      id: String(clip.id || clip.slug || ""),
      slug: String(clip.slug || ""),
      title: String(clip.title || ""),
      createdAt: clip.createdAt || null,
      viewCount: Number(clip.viewCount) || 0,
      durationSeconds: Number(clip.durationSeconds) || 0,
      url: typeof clip.url === "string" ? clip.url : null,
      thumbnailUrl: typeof clip.thumbnailURL === "string" ? clip.thumbnailURL : null,
      game: clip.game?.name || null,
      broadcaster: clip.broadcaster || null,
      platform: "Twitch",
    };
  }).filter((clip: any) => clip.slug);
  return {
    clips,
    nextCursor: connection.pageInfo?.hasNextPage && connection.edges.length
      ? String(connection.edges[connection.edges.length - 1].cursor || "")
      : "",
  };
}
async function fetchKickClips(slug: string, period: string, limit: number, cursor: string, sort: string) {
  const kickTime: Record<string, string> = {
    last_day: "day",
    last_week: "week",
    last_month: "month",
    all_time: "all",
  };
  const time = kickTime[period] || "all";

  // Resolve the numeric creator ID first. Kick's current clips listing API
  // is v1 on web.kick.com and requires creator_id, not the channel slug.
  const channelResponse = await fetch("https://kick.com/api/v2/channels/" + encodeURIComponent(slug), {
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9",
      "Origin": "https://kick.com",
      "Referer": "https://kick.com/" + encodeURIComponent(slug) + "/clips",
      "User-Agent": "Mozilla/5.0",
    },
  });
  const channelBody = await channelResponse.text();
  if (!channelResponse.ok) {
    throw new Error("Kick не смог определить канал (HTTP " + channelResponse.status + ").");
  }
  let channelData: any;
  try { channelData = channelBody ? JSON.parse(channelBody) : null; }
  catch { throw new Error("Kick вернул некорректные данные канала."); }
  const creatorId = channelData?.id ?? channelData?.data?.id;
  if (creatorId === undefined || creatorId === null || String(creatorId) === "") {
    throw new Error("Kick не вернул ID канала.");
  }

  const url = new URL("https://web.kick.com/api/v1/channels/" + encodeURIComponent(String(creatorId)) + "/clips");
  url.searchParams.set("sort", sort === "date" ? "date" : "views");
  url.searchParams.set("time", time);
  if (cursor) url.searchParams.set("cursor", cursor);

  const response = await fetch(url.href, {
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9",
      "Origin": "https://kick.com",
      "Referer": "https://kick.com/" + encodeURIComponent(slug) + "/clips",
      "User-Agent": "Mozilla/5.0",
    },
  });
  const body = await response.text();
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw new Error("Kick временно ограничил запрос клипов (HTTP " + response.status + ").");
    }
    throw new Error("Kick clips request failed (HTTP " + response.status + ").");
  }
  let payload: any;
  try { payload = body ? JSON.parse(body) : null; }
  catch { throw new Error("Kick вернул не JSON (возможно, защитную страницу)."); }

  const rows = Array.isArray(payload?.data?.clips) ? payload.data.clips
    : Array.isArray(payload?.clips) ? payload.clips
    : Array.isArray(payload?.data?.data) ? payload.data.data
    : Array.isArray(payload?.data?.items) ? payload.data.items
    : Array.isArray(payload?.items) ? payload.items
    : Array.isArray(payload?.data) ? payload.data
    : Array.isArray(payload) ? payload
    : [];

  const clips = rows.map((clip: any) => {
    const id = String(clip.id || clip.clip_id || clip.slug || "");
    const createdAt = clip.created_at || clip.createdAt || clip.created || null;
    const channelSlug = String(clip.channel?.slug || clip.channel?.username || slug);
    const clipPath = clip.slug || id;
    const rawUrl = clip.url || clip.clip_url || clip.share_url;
    let clipUrl = "https://kick.com/" + encodeURIComponent(channelSlug) + "/clips/" + encodeURIComponent(clipPath);
    try {
      const parsed = new URL(rawUrl || clipUrl);
      if (parsed.protocol === "https:" && ["kick.com", "www.kick.com"].includes(parsed.hostname.toLowerCase())) clipUrl = parsed.href;
    } catch {}
    return {
      id,
      slug: clipPath,
      title: String(clip.title || clip.name || ""),
      createdAt,
      viewCount: Number(clip.views_count ?? clip.view_count ?? clip.views ?? clip.viewCount) || 0,
      durationSeconds: Number(clip.duration ?? clip.duration_seconds ?? clip.durationSeconds) || 0,
      url: clipUrl,
      thumbnailUrl: clip.thumbnail_url || clip.thumbnail || clip.thumbnailUrl || null,
      videoUrl: clip.playback_url || clip.playbackUrl || clip.video_url || clip.videoUrl || clip.clip_url || null,
      game: clip.category?.name || clip.category_name || null,
      broadcaster: { displayName: String(clip.channel?.username || clip.channel?.user?.username || slug), login: slug },
      platform: "Kick",
    };
  }).filter((clip: any) => clip.id);

  const nextCursor = String(
    payload?.data?.cursor ||
    payload?.data?.page?.nextCursor ||
    payload?.data?.page?.next_cursor ||
    payload?.nextCursor ||
    payload?.next_cursor ||
    payload?.pagination?.next_cursor ||
    payload?.pagination?.cursor ||
    ""
  );
  return { clips: clips.slice(0, limit), nextCursor };
}
async function resolveKickClipPlayback(clipId: string) {
  if (!/^clip_[a-zA-Z0-9_-]+$/.test(clipId)) throw new Error("Некорректный ID клипа Kick.");
  const response = await fetch("https://kick.com/api/v2/clips/" + encodeURIComponent(clipId), {
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9",
      "Origin": "https://kick.com",
      "Referer": "https://kick.com/",
      "User-Agent": "Mozilla/5.0",
    },
  });
  const body = await response.text();
  if (!response.ok) throw new Error("Kick не отдал видео клипа (HTTP " + response.status + ").");
  let payload: any;
  try { payload = body ? JSON.parse(body) : null; } catch { throw new Error("Kick вернул некорректные данные клипа."); }
  const clip = payload?.clip || payload?.data?.clip || payload?.data || payload;
  const playbackUrl = clip?.playback_url || clip?.playbackUrl || clip?.clip_url || clip?.video_url || clip?.videoUrl;
  if (typeof playbackUrl !== "string" || !/^https:\/\//i.test(playbackUrl)) {
    throw new Error("Kick не предоставил ссылку на воспроизведение.");
  }
  const parsed = new URL(playbackUrl);
  if (!["clips.kick.com", "kick.com", "www.kick.com"].includes(parsed.hostname.toLowerCase())) {
    throw new Error("Kick вернул неизвестный видеохост.");
  }
  return playbackUrl;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token || token.length > 4096) return json({ error: "Kick authorization required" }, 401);
    const ownerId = await kickUser(token);
    const body = await req.json().catch(() => ({}));
    if (body.action === "resolve_kick_clip") {
      const clipId = String(body.clip_id || "");
      return json({ playbackUrl: await resolveKickClipPlayback(clipId) });
    }
    if (body.action !== "search_clips") return json({ error: "Unknown action" }, 400);
    if (!Array.isArray(body.channel_ids) || body.channel_ids.length < 1 || body.channel_ids.length > 1 ||
        body.channel_ids.some((id: unknown) => typeof id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) {
      return json({ error: "Выбери ровно одного стримера." }, 400);
    }
    const ids = [...new Set(body.channel_ids as string[])];
    const periodKey = String(body.period || "all_time");
    const twitchPeriod = PERIODS[periodKey];
    if (!twitchPeriod) return json({ error: "Некорректный период поиска." }, 400);
    const requestedSort = String(body.sort || "views");
    const allowedTwitchSorts = ["VIEWS_DESC", "VIEWS_ASC", "TRENDING", "CREATED_AT_DESC", "CREATED_AT_ASC"];
    if (!["views", "date", ...allowedTwitchSorts].includes(requestedSort)) return json({ error: "Некорректная сортировка клипов." }, 400);
    const limit = 100;
    const cursor = typeof body.cursor === "string" ? body.cursor.slice(0, 2048) : "";
    const owned = await db("channels?select=id,name,url,platform&id=in.(" +
      ids.map(encodeURIComponent).join(",") + ")&owner_kick_id=eq." + encodeURIComponent(ownerId));
    if (!Array.isArray(owned) || owned.length !== ids.length ||
        owned.some((channel: any) =>
          !["Twitch", "Kick"].includes(channel.platform) ||
          (channel.platform === "Twitch" ? (!getTwitchLogin(channel.url) || !allowedTwitchSorts.includes(requestedSort)) : (!getKickSlug(channel.url) || !["views", "date"].includes(requestedSort))))) {
      return json({ error: "В списке есть чужой, удалённый или некорректный канал." }, 403);
    }
    const clips: any[] = [];
    const errors: any[] = [];
    for (let index = 0; index < owned.length; index++) {
      const channel = owned[index];
      try {
        const page = channel.platform === "Twitch"
          ? await fetchTwitchClips(getTwitchLogin(channel.url)!, twitchPeriod, limit, cursor, requestedSort)
          : await fetchKickClips(getKickSlug(channel.url)!, periodKey, limit, cursor, requestedSort);
        if (page === null) errors.push({ channel: channel.name, platform: channel.platform, error: "Канал не найден на платформе." });
        else {
          clips.push(...page.clips.map((clip: any) => ({ ...clip, channelName: channel.name })));
          return json({ clips, errors, channelsChecked: owned.length, nextCursor: page.nextCursor, hasMore: Boolean(page.nextCursor) });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Ошибка запроса клипов.";
        console.error("Clip search failed:", channel.platform, channel.name, message);
        errors.push({ channel: channel.name, platform: channel.platform, error: message });
      }
      if (index < owned.length - 1) await new Promise(resolve => setTimeout(resolve, 180));
    }
    const unique = new Map<string, any>();
    for (const clip of clips) unique.set(clip.platform + ":" + clip.id, clip);
    return json({ clips: [...unique.values()], errors, channelsChecked: owned.length, nextCursor: "", hasMore: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    console.error("Streamer clips search failed:", message);
    return json({ error: message }, 500);
  }
});
