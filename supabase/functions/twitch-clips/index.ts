import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://widbifs.github.io",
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
function getLogin(url: string) {
  try {
    const parsed = new URL(url);
    if (!["twitch.tv", "www.twitch.tv"].includes(parsed.hostname.toLowerCase())) return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    return parts.length === 1 && /^[a-zA-Z0-9_.-]{1,60}$/.test(parts[0]) ? parts[0].toLowerCase() : null;
  } catch { return null; }
}
async function fetchChannelClips(login: string, period: string, limit: number) {
  const query = `query {
    user(login: "${login}") {
      clips(first: ${limit}, criteria: { period: ${period}, sort: VIEWS_DESC }) {
        edges {
          node {
            id
            slug
            title
            createdAt
            viewCount
            durationSeconds
            url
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
  const edges = data?.data?.user?.clips?.edges;
  if (!Array.isArray(edges)) return null;
  return edges.map((edge: any) => {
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
    };
  }).filter((clip: any) => clip.slug);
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
    if (body.action !== "search_clips") return json({ error: "Unknown action" }, 400);
    if (!Array.isArray(body.channel_ids) || body.channel_ids.length < 1 || body.channel_ids.length > 20 ||
        body.channel_ids.some((id: unknown) => typeof id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) {
      return json({ error: "Выбери от 1 до 20 Twitch-стримеров." }, 400);
    }
    const ids = [...new Set(body.channel_ids as string[])];
    const period = PERIODS[String(body.period || "last_week")];
    if (!period) return json({ error: "Некорректный период поиска." }, 400);
    const limit = Math.min(100, Math.max(1, Number.isInteger(body.limit) ? body.limit : 50));
    const owned = await db("channels?select=id,name,url,platform&id=in.(" +
      ids.map(encodeURIComponent).join(",") + ")&owner_kick_id=eq." + encodeURIComponent(ownerId));
    if (!Array.isArray(owned) || owned.length !== ids.length ||
        owned.some((channel: any) => channel.platform !== "Twitch" || !getLogin(channel.url))) {
      return json({ error: "В списке есть чужой, удалённый или не Twitch-канал." }, 403);
    }
    const clips: any[] = [];
    const errors: any[] = [];
    for (let index = 0; index < owned.length; index++) {
      const channel = owned[index];
      const login = getLogin(channel.url);
      if (!login) {
        errors.push({ channel: channel.name, error: "Некорректная ссылка на Twitch-канал." });
        continue;
      }
      try {
        const channelClips = await fetchChannelClips(login, period, limit);
        if (channelClips === null) errors.push({ channel: channel.name, error: "Канал не найден на Twitch." });
        else clips.push(...channelClips.map((clip: any) => ({ ...clip, channelName: channel.name })));
      } catch (error) {
        errors.push({ channel: channel.name, error: error instanceof Error ? error.message : "Ошибка запроса Twitch." });
      }
      if (index < owned.length - 1) await new Promise(resolve => setTimeout(resolve, 180));
    }
    const unique = new Map<string, any>();
    for (const clip of clips) unique.set(clip.slug, clip);
    return json({ clips: [...unique.values()], errors, channelsChecked: owned.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    console.error("Twitch clips search failed:", message);
    return json({ error: message }, 500);
  }
});
