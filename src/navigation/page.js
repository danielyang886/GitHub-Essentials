(() => {
  const history = window.navigation;
  if (!history) return;

  const displayModes = ["standalone", "minimal-ui", "window-controls-overlay"]
    .map(mode => matchMedia("(display-mode: " + mode + ")"));
  const group = document.createElement("div");
  const ui = globalThis.GHELabels;
  group.lang = ui.lang;
  group.id = "ghe-history-navigation";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", ui.history);
  const svgNS = "http://www.w3.org/2000/svg";

  // Primer Octicons arrow-left-16 and arrow-right-16. See LICENSE.
  function button(label, direction, pathData) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "ghe-button";
    control.title = label;
    control.setAttribute("aria-label", label);
    const icon = document.createElementNS(svgNS, "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("width", "16");
    icon.setAttribute("height", "16");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", pathData);
    icon.append(path);
    control.append(icon);
    control.addEventListener("click", async () => {
      if (control.disabled) return;
      try {
        await history[direction]().finished;
      } catch { /* A competing navigation can cancel a traversal. */ }
      syncButtons();
    });
    return control;
  }

  const back = button(ui.back, "back",
    "M7.78 12.53a.75.75 0 0 1-1.06 0L2.47 8.28a.75.75 0 0 1 0-1.06l4.25-4.25a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L4.81 7h7.44a.75.75 0 0 1 0 1.5H4.81l2.97 2.97a.75.75 0 0 1 0 1.06Z");
  const forward = button(ui.forward, "forward",
    "M8.22 2.97a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l2.97-2.97H3.75a.75.75 0 0 1 0-1.5h7.44L8.22 4.03a.75.75 0 0 1 0-1.06Z");
  group.append(back, forward);

  function syncButtons() {
    back.disabled = !history.canGoBack;
    forward.disabled = !history.canGoForward;
  }

  let nativeMenu;
  const sizes = new ResizeObserver(copyMenuSize);
  function copyMenuSize() {
    const style = nativeMenu && getComputedStyle(nativeMenu);
    const visible = nativeMenu?.offsetWidth > 0;
    group.style.setProperty("--ghe-history-width", visible ? style.width : "32px");
    group.style.setProperty("--ghe-history-height", visible ? style.height : "32px");
    group.style.setProperty("--ghe-history-radius", visible ? style.borderRadius : "6px");
  }

  function mount() {
    const marketing = document.querySelector("header.HeaderMktg");
    const start = document.querySelector(".AppHeader-globalBar-start, header.GlobalNav > div");
    const logo = start?.querySelector('a[href="/"], a[aria-label="Homepage"]') ||
      marketing?.querySelector('a[aria-label="Homepage"]');
    if (!logo) return group.remove();
    const marketingHeader = marketing?.contains(logo);
    const menu = marketingHeader ? marketing.querySelector('button[aria-label="Toggle navigation"]') :
      start.querySelector('button[data-telemetry-action="global.nav.open_menu"]') ||
      start.querySelector('button[aria-label*="navigation"], button[aria-haspopup]');
    if (menu !== nativeMenu) {
      sizes.disconnect();
      nativeMenu = menu;
      if (menu) sizes.observe(menu);
      copyMenuSize();
    }

    group.classList.toggle("ghe-history-marketing", Boolean(marketingHeader));
    let slot = logo;
    if (!marketingHeader) {
      while (slot.parentElement !== start && !slot.parentElement.contains(menu)) {
        slot = slot.parentElement;
      }
    }
    if (slot.previousElementSibling !== group) slot.before(group);
  }

  const observer = new MutationObserver(mount);
  function syncDisplay() {
    observer.disconnect();
    if (!displayModes.some(mode => mode.matches)) {
      group.remove();
      sizes.disconnect();
      nativeMenu = undefined;
      return;
    }
    syncButtons();
    mount();
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  for (const mode of displayModes) mode.addEventListener("change", syncDisplay);
  history.addEventListener("currententrychange", syncButtons);
  window.addEventListener("pageshow", syncDisplay);
  syncDisplay();
})();
