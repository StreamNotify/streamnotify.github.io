function setActiveView(view) {
  if (!["list", "multi", "clips"].includes(view)) return;
  const multi = view === "multi";
  const clips = view === "clips";
  document.body.classList.toggle("multi-view", multi);
  document.body.classList.toggle("clips-view", clips);
  document.getElementById("directory").classList.toggle("hidden", multi || clips);
  document.getElementById("multiStreamSection").classList.toggle("hidden", !multi);
  document.getElementById("clipsSection").classList.toggle("hidden", !clips);
  syncStreamDurationTimer();
  document.querySelectorAll("[data-view]").forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (multi) renderMultiStream();
  if (clips) renderClipsPanel();
}

// Удаляем ранее сохранённую вкладку. После каждой загрузки сайта открывается список.
try { localStorage.removeItem("streamhub.active-view.v1"); } catch {}

document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => setActiveView(button.dataset.view)));
