function setActiveView(view) {
  if (!["list", "clips"].includes(view)) return;
  const clips = view === "clips";
  if (clips && expandedStreamId !== null) {
    expandedStreamId = null;
    render();
  }
  document.body.classList.toggle("clips-view", clips);
  document.getElementById("directory").classList.toggle("hidden", clips);
  document.getElementById("clipsSection").classList.toggle("hidden", !clips);
  syncStreamDurationTimer();
  document.querySelectorAll("[data-view]").forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (clips) renderClipsPanel();
}

document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => setActiveView(button.dataset.view)));
