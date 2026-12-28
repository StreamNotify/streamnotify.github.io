let KICK_CLIENT_ID = "";
const KICK_REDIRECT_URI = "https://streamnotify.github.io/";
const KICK_AUTH_URL = "https://id.kick.com/oauth/authorize";
const KICK_FUNCTION_URL = SUPABASE_URL + "/functions/v1/kick-auth";
const TWITCH_CLIPS_FUNCTION_URL = SUPABASE_URL + "/functions/v1/twitch-clips";
const KICK_SESSION_KEY = "streamhub.kick.session.v1";
const KICK_PROFILE_CACHE_KEY = "streamhub.kick.profile.v1";
let kickProfileData = (() => {
  try { return JSON.parse(localStorage.getItem(KICK_PROFILE_CACHE_KEY) || "null"); }
  catch { return null; }
})();
function cacheKickProfile(profile) {
  kickProfileData = profile || null;
  try {
    if (kickProfileData) localStorage.setItem(KICK_PROFILE_CACHE_KEY, JSON.stringify(kickProfileData));
    else localStorage.removeItem(KICK_PROFILE_CACHE_KEY);
  } catch (error) {
    console.warn("Could not cache the Kick profile:", error);
  }
}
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
  kickLoginButton.classList.toggle("hidden", loggedIn);
  kickLogoutButton.classList.toggle("hidden", !loggedIn);
  kickProfile.classList.toggle("hidden", !loggedIn);
  document.getElementById("notificationsButton").classList.toggle("hidden", !loggedIn);
  document.getElementById("telegramButton").classList.toggle("hidden", !loggedIn);
  if (loggedIn && typeof refreshTelegramStatus === "function") refreshTelegramStatus();
  if (loggedIn) {
    const existingAvatar = kickProfile.querySelector(".kick-avatar");
    let avatar = null;
    if (profile?.profile_picture) {
      if (existingAvatar?.getAttribute("src") === profile.profile_picture) {
        avatar = existingAvatar;
      } else {
        avatar = document.createElement("img");
        avatar.className = "kick-avatar";
        avatar.src = profile.profile_picture;
        avatar.alt = "";
      }
    }
    const displayName = profile?.name || "Kick";
    kickProfile.replaceChildren(...[avatar, document.createTextNode(displayName)].filter(Boolean));
    kickProfile.title = displayName;
  } else {
    kickProfile.replaceChildren();
  }
}
async function startKickLogin() {
  const configResponse = await supabaseFunctionFetch(KICK_FUNCTION_URL, { action: "get_oauth_config" });
  const config = await readSupabaseFunctionJson(configResponse, "Не удалось получить настройки Kick OAuth");
  KICK_CLIENT_ID = typeof config.client_id === "string" ? config.client_id : "";
  if (!KICK_CLIENT_ID) {
    alert("В Supabase не настроен Kick Client ID.");
    return;
  }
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
    const response = await supabaseFunctionFetch(KICK_FUNCTION_URL, {
      code, code_verifier: verifier, redirect_uri: KICK_REDIRECT_URI
    });
    const result = await readSupabaseFunctionJson(response, "Ошибка авторизации");
    cacheKickProfile(result.user);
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
kickLogoutButton.addEventListener("click", expireKickSession);
renderKickProfile();

finishKickLogin();
// Hydrate the saved streamer cards synchronously before the first paint.
try {
  const savedSession = JSON.parse(localStorage.getItem(KICK_SESSION_KEY) || "null");
  if (savedSession?.access_token) restoreStreamDataCache();
} catch {}
render();
loadRemoteChannels();
