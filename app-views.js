const ACTIVE_VIEW_CACHE_KEY = "streamhub.active-view.v1";
function setActiveView(view, persist = true) {
  if (!["list", "multi", "clips"].includes(view)) return;
  const multi = view === "multi";
  const clips = view === "clips";
  document.body.classList.toggle("multi-view", multi);
  document.body.classList.toggle("clips-view", clips);
  document.getElementById("directory").classList.toggle("hidden", multi || clips);
  document.getElementById("multiStreamSection").classList.toggle("hidden", !multi);
  document.getElementById("clipsSection").classList.toggle("hidden", !clips);
  syncStreamDurationTimer();
  if (persist && document.documentElement.classList.contains("logged-in")) {
    try { localStorage.setItem(ACTIVE_VIEW_CACHE_KEY, view); } catch {}
  }
  document.querySelectorAll("[data-view]").forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (multi) renderMultiStream();
  if (clips) renderClipsPanel();
}
let restoredView = "list";
try { restoredView = localStorage.getItem(ACTIVE_VIEW_CACHE_KEY) || "list"; } catch {}
if (document.documentElement.classList.contains("logged-in") && ["multi", "clips"].includes(restoredView)) {
  setActiveView(restoredView, false);
}
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => setActiveView(button.dataset.view)));
