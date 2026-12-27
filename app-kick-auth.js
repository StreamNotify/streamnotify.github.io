const KICK_CLIENT_ID = "01MAQ75M64GPGBTX4G2XVPT0FC";
const KICK_REDIRECT_URI = "https://widbifs.github.io/streamhub/";
const KICK_AUTH_URL = "https://id.kick.com/oauth/authorize";
const KICK_FUNCTION_URL = SUPABASE_URL + "/functions/v1/kick-auth";
const TWITCH_CLIPS_FUNCTION_URL = SUPABASE_URL + "/functions/v1/twitch-clips";
const KICK_SESSION_KEY = "streamhub.kick.session.v1";
let kickProfileData = null;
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
  kickLoginButton.classList.toggle("hidden", !!profile);
  kickLogoutButton.classList.toggle("hidden", !profile);
  kickProfile.classList.toggle("hidden", !profile);
  document.getElementById("notificationsButton").classList.toggle("hidden", !profile);
  kickProfile.replaceChildren();
  if (profile) {
    if (profile.profile_picture) {
      const img = document.createElement("img");
      img.className = "kick-avatar";
      img.src = profile.profile_picture;
      img.alt = "";
      kickProfile.append(img);
    }
    kickProfile.append(document.createTextNode(profile.name || "Kick"));
    kickProfile.title = profile.name || "Kick";
  }
}
async function startKickLogin() {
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
    const response = await fetch(KICK_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY
      },
      body: JSON.stringify({ code, code_verifier: verifier, redirect_uri: KICK_REDIRECT_URI })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Ошибка авторизации");
    kickProfileData = result.user;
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
kickLogoutButton.addEventListener("click", () => {
  kickProfileData = null;
  localStorage.removeItem(KICK_SESSION_KEY);
  kickProfileData = null;
  channels = [];
  multiStreamIds = [];
  clipsSelectedChannelIds.clear();
  clipsData = [];
  clipsRequestId++;
  channelOfflineTimes.clear();
  if (channelStatesTimer) {
    clearInterval(channelStatesTimer);
    channelStatesTimer = null;
  }
  remoteReady = false;
  channelStatuses.clear();
  renderKickProfile();
  render();
  renderClipsPanel();
});
renderKickProfile();

finishKickLogin();
render();
loadRemoteChannels();
