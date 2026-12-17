/* Atlas world-map interaction module (native SVG/DOM, no libraries).
 * Contract: manager owns HTML/SVG content, game button (#solbaram) and tests.
 * This module only: selection, panel binding (dataset text only), pan/zoom,
 * layer switching, anchor repositioning, responsive initial view.
 * Fails gracefully so the static SVG stays readable when SVG APIs are missing.
 */
const WORLD = { x: 0, y: 0, w: 1100, h: 760 };
const ASPECT = WORLD.w / WORLD.h;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4.5;
const ZOOM_STEP = 1.4;
const DRAG_THRESHOLD = 6;
const MOBILE_BP = 650;

const root = document.getElementById("world-map");
const svg = document.getElementById("erden-map");
const section = document.getElementById("map");

if (root && svg) {
  try {
    init();
  } catch (err) {
    /* Static SVG remains readable; never throw to the page. */
  }
}

function init() {
  const viewport =
    section?.querySelector(".map-viewport") ?? svg.parentElement;
  const zoomLabel = document.getElementById("map-zoom");
  const kindEl = document.getElementById("map-region-kind");
  const titleEl = document.getElementById("map-region-title");
  const copyEl = document.getElementById("map-region-copy");
  const factsEl = document.getElementById("map-region-facts");
  const entryBtn = document.getElementById("solbaram");
  const regions = Array.from(svg.querySelectorAll(".map-region[data-region]"));
  const regionBtns = Array.from(
    section?.querySelectorAll("[data-map-region]") ?? [],
  );
  const layerBtns = Array.from(
    section?.querySelectorAll("[data-map-layer]") ?? [],
  );
  const actionBtns = Array.from(
    section?.querySelectorAll("[data-map-action]") ?? [],
  );

  if (titleEl && !titleEl.hasAttribute("aria-live")) {
    titleEl.setAttribute("aria-live", "polite");
  }

  const view = { ...WORLD };
  let selectedId = null;
  let suppressClick = false;

  /* ---------- view helpers ---------- */
  function zoomOf(v) {
    return WORLD.w / v.w;
  }

  function clampView(v) {
    let w = Math.min(WORLD.w, Math.max(WORLD.w / MAX_ZOOM, v.w));
    let h = w / ASPECT;
    const cx = v.x + v.w / 2;
    const cy = v.y + v.h / 2;
    w = Math.min(WORLD.w, Math.max(WORLD.w / MAX_ZOOM, w));
    h = w / ASPECT;
    let x = cx - w / 2;
    let y = cy - h / 2;
    if (w >= WORLD.w) x = WORLD.x;
    else x = Math.min(WORLD.x + WORLD.w - w, Math.max(WORLD.x, x));
    if (h >= WORLD.h) y = WORLD.y;
    else y = Math.min(WORLD.y + WORLD.h - h, Math.max(WORLD.y, y));
    return { x, y, w, h };
  }

  function applyView() {
    const v = clampView(view);
    view.x = v.x;
    view.y = v.y;
    view.w = v.w;
    view.h = v.h;
    try {
      svg.setAttribute(
        "viewBox",
        `${view.x} ${view.y} ${view.w} ${view.h}`,
      );
    } catch {
      /* keep last good viewBox */
    }
    if (zoomLabel) {
      zoomLabel.textContent = `${Math.round(zoomOf(view) * 100)}%`;
    }
    updateAnchor();
  }

  function zoomBy(factor) {
    const cx = view.x + view.w / 2;
    const cy = view.y + view.h / 2;
    let w = view.w / factor;
    w = Math.min(WORLD.w, Math.max(WORLD.w / MAX_ZOOM, w));
    view.w = w;
    view.h = w / ASPECT;
    view.x = cx - view.w / 2;
    view.y = cy - view.h / 2;
    applyView();
  }

  function overview() {
    view.x = WORLD.x;
    view.y = WORLD.y;
    view.w = WORLD.w;
    view.h = WORLD.h;
    applyView();
  }

  function focusBoundsString(bounds) {
    if (!bounds) return;
    const parts = bounds.trim().split(/[\s,]+/).map(Number);
    if (parts.length < 4 || parts.some((n) => !Number.isFinite(n))) return;
    let [bx, by, bw, bh] = parts;
    if (bw <= 0 || bh <= 0) return;
    // Safe ~20% padding on each side, then restore map aspect so nothing stretches.
    bw *= 1.4;
    bh *= 1.4;
    const cx = parts[0] + parts[2] / 2;
    const cy = parts[1] + parts[3] / 2;
    if (bw / bh > ASPECT) bh = bw / ASPECT;
    else bw = bh * ASPECT;
    bw = Math.min(WORLD.w, Math.max(WORLD.w / MAX_ZOOM, bw));
    bh = bw / ASPECT;
    view.w = bw;
    view.h = bh;
    view.x = cx - bw / 2;
    view.y = cy - bh / 2;
    applyView();
  }

  function focusSelected() {
    const g = regions.find((r) => r.dataset.region === selectedId);
    if (g && g.dataset.bounds) focusBoundsString(g.dataset.bounds);
  }

  /* ---------- selection + panel (dataset text only) ---------- */
  function renderFacts(facts) {
    if (!factsEl) return;
    while (factsEl.firstChild) factsEl.removeChild(factsEl.firstChild);
    if (!facts) return;
    for (const chunk of facts.split("|")) {
      const item = chunk.trim();
      if (!item) continue;
      const colon = item.indexOf(":");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      if (colon > 0) {
        dt.textContent = item.slice(0, colon).trim();
        dd.textContent = item.slice(colon + 1).trim();
      } else {
        dt.textContent = "정보";
        dd.textContent = item;
      }
      factsEl.append(dt, dd);
    }
  }

  function selectRegion(id, { focus = false } = {}) {
    const g = regions.find((r) => r.dataset.region === id);
    if (!g) return;
    selectedId = id;
    for (const r of regions) {
      const on = r === g;
      r.classList.toggle("is-selected", on);
      r.setAttribute("aria-pressed", on ? "true" : "false");
      r.removeAttribute("aria-selected");
    }
    root.dataset.selection = id;
    for (const b of regionBtns) {
      const on = b.dataset.mapRegion === id;
      b.classList.toggle("is-selected", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (kindEl) kindEl.textContent = g.dataset.kind ?? "";
    if (titleEl) titleEl.textContent = g.dataset.title ?? id;
    if (copyEl) copyEl.textContent = g.dataset.description ?? "";
    renderFacts(g.dataset.facts ?? "");
    updateAnchor();
    if (focus) focusSelected();
  }

  /* ---------- anchor (#solbaram game button stays native) ---------- */
  function entryPoint() {
    if (!entryBtn?.dataset.mapPoint) return null;
    const parts = entryBtn.dataset.mapPoint.trim().split(/[\s,]+/).map(Number);
    if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return null;
    return { x: parts[0], y: parts[1] };
  }

  function updateAnchor() {
    if (!entryBtn) return;
    const pt = entryPoint();
    if (!pt) return;
    try {
      const svgPt = svg.createSVGPoint();
      svgPt.x = pt.x;
      svgPt.y = pt.y;
      const ctm = svg.getScreenCTM?.();
      const box = root.getBoundingClientRect();
      const borderX = root.clientLeft || 0;
      const borderY = root.clientTop || 0;
      const padW = root.clientWidth;
      const padH = root.clientHeight;
      let left = -1;
      let top = -1;
      if (ctm) {
        const sp = svgPt.matrixTransform(ctm);
        left = sp.x - box.left - borderX;
        top = sp.y - box.top - borderY;
      } else {
        // Fallback when CTM is unavailable: map through the logical view.
        const r = svg.getBoundingClientRect();
        const sx = r.width / view.w;
        const sy = r.height / view.h;
        left = (pt.x - view.x) * sx + (r.left - box.left - borderX);
        top = (pt.y - view.y) * sy + (r.top - box.top - borderY);
      }
      const off = left < 0 || top < 0 || left > padW || top > padH;
      entryBtn.hidden = off;
      entryBtn.style.display = off ? "none" : "";
      if (!off) {
        entryBtn.style.left = `${left}px`;
        entryBtn.style.top = `${top}px`;
      }
    } catch {
      /* leave the button where the manager placed it */
    }
  }

  /* ---------- wiring ---------- */
  for (const g of regions) {
    if (!g.hasAttribute("role")) g.setAttribute("role", "button");
    if (!g.hasAttribute("tabindex")) g.setAttribute("tabindex", "0");
    g.removeAttribute("aria-selected");
    g.addEventListener("click", (e) => {
      if (suppressClick) return;
      e.stopPropagation();
      selectRegion(g.dataset.region);
    });
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectRegion(g.dataset.region);
      }
    });
  }

  for (const b of regionBtns) {
    if (!b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () =>
      selectRegion(b.dataset.mapRegion, { focus: true }),
    );
  }

  for (const b of layerBtns) {
    if (!b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      root.dataset.layer = b.dataset.mapLayer;
      for (const other of layerBtns) {
        other.setAttribute(
          "aria-pressed",
          other === b ? "true" : "false",
        );
      }
    });
  }
  const syncLayer = () => {
    const layer = root.dataset.layer || "political";
    for (const b of layerBtns) {
      b.setAttribute(
        "aria-pressed",
        b.dataset.mapLayer === layer ? "true" : "false",
      );
    }
  };
  syncLayer();

  for (const b of actionBtns) {
    b.addEventListener("click", () => {
      const action = b.dataset.mapAction;
      if (action === "zoom-in") zoomBy(ZOOM_STEP);
      else if (action === "zoom-out") zoomBy(1 / ZOOM_STEP);
      else if (action === "overview") overview();
      else if (action === "focus") focusSelected();
    });
  }

  // Single-pointer drag pan on the SVG only; a >6px move is a pan, not a click.
  let drag = null;
  svg.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    drag = { sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId };
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag || (drag.id !== undefined && e.pointerId !== drag.id)) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      try {
        svg.setPointerCapture(e.pointerId);
      } catch {
        /* mouse or unsupported: track moves anyway */
      }
    }
    suppressClick = true;
    const rect = svg.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      view.x -= (dx * view.w) / rect.width;
      view.y -= (dy * view.h) / rect.height;
      drag.sx = e.clientX;
      drag.sy = e.clientY;
      applyView();
    }
  });
  const endDrag = (e) => {
    if (e?.pointerId !== undefined && drag?.id !== undefined && e.pointerId !== drag.id) return;
    try {
      if (e?.pointerId !== undefined && svg.hasPointerCapture?.(e.pointerId)) {
        svg.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* capture already released */
    }
    if (drag?.moved) {
      // Let the synthetic click from this gesture fall through once.
      setTimeout(() => {
        suppressClick = false;
      }, 0);
    }
    drag = null;
  };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);

  // Optional background arrow-key pan; never steals page or game keys globally.
  if (!svg.hasAttribute("tabindex")) svg.setAttribute("tabindex", "0");
  svg.addEventListener("keydown", (e) => {
    if (e.target !== svg) return;
    const step = view.w * 0.06;
    let handled = true;
    if (e.key === "ArrowLeft") view.x -= step;
    else if (e.key === "ArrowRight") view.x += step;
    else if (e.key === "ArrowUp") view.y -= step;
    else if (e.key === "ArrowDown") view.y += step;
    else handled = false;
    if (handled) {
      e.preventDefault();
      applyView();
    }
  });

  try {
    const ro = new ResizeObserver(() => updateAnchor());
    if (viewport) ro.observe(viewport);
    ro.observe(svg);
  } catch {
    window.addEventListener("resize", updateAnchor);
  }

  /* ---------- initial state ---------- */
  overview();
  const isMobile = window.matchMedia
    ? window.matchMedia(`(max-width: ${MOBILE_BP - 1}px)`).matches
    : window.innerWidth < MOBILE_BP;
  const fallback =
    regions.some((r) => r.dataset.region === "voltern")
      ? "voltern"
      : regions[0]?.dataset.region;
  if (fallback) selectRegion(fallback);
  if (isMobile && fallback) focusSelected();
  else updateAnchor();
}
