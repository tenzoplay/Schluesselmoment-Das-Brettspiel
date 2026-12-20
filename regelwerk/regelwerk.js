/*
 * Eigenständiges, offline nutzbares Regelwerk.
 * Seiteninhalt: seiten.js. Darstellung: regelwerk.css.
 * Keine externen Abhängigkeiten, kein Netzwerkdienst.
 */
(() => {
  "use strict";
  const pages = window.REGELWERK_SEITEN;
  const total = pages.length;
  const $ = id => document.getElementById(id);
  const viewer = $("viewer");
  const book = $("book");
  const chapter = $("chapter");
  // Die verfügbare Brettfläche entscheidet, auch wenn gerade nur das Cover sichtbar ist.
  let viewport = window;
  try { if (window.parent.document) viewport = window.parent; } catch { /* fremder Frame */ }
  const wide = viewport.matchMedia("(min-width: 900px) and (min-height: 480px)");
  const zoomSteps = [1, 1.25, 1.5, 2];
  let zoomIndex = 0;
  let page = 1;
  let preferredLayout = "auto";
  let isFramed = window.parent !== window;

  // Seite 1 und Rückseite stehen allein, innen werden jeweils
  // die linke gerade und die rechte ungerade Seite angezeigt.
  function spreadMode() {
    return wide.matches && preferredLayout !== "single";
  }
  function firstPage(n) {
    if (!spreadMode() || n === 1 || n === total) return n;
    return n % 2 === 0 ? n : n - 1;
  }
  function visiblePages() {
    if (spreadMode() && page > 1 && page < total) return [page, page + 1];
    return [page];
  }

  for (const p of pages) {
    const option = document.createElement("option");
    option.value = String(p.nummer);
    option.textContent = p.nummer + " · " + p.titel;
    chapter.append(option);
  }

  function fit() {
    const computed = getComputedStyle(viewer);
    const w = Math.max(100, viewer.clientWidth - parseFloat(computed.paddingLeft) - parseFloat(computed.paddingRight));
    const h = Math.max(100, viewer.clientHeight - parseFloat(computed.paddingTop) - parseFloat(computed.paddingBottom));
    const count = visiblePages().length;
    const ratio = 1263 / 1786;
    const fittedWidth = Math.min((w - (count - 1)) / count, h * ratio);
    const width = Math.floor(fittedWidth * zoomSteps[zoomIndex]);
    book.style.setProperty("--page-width", width + "px");
    book.style.setProperty("--page-height", Math.floor(width / ratio) + "px");
  }
  function turn(previous, direction) {
    if (!direction || !previous.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const forward = direction === "next";
    const spread = book.dataset.layout === "spread";
    const layer = document.createElement("div");
    layer.className = "turn-layer";
    layer.setAttribute("aria-hidden", "true");
    const timing = {duration: 580, easing: "cubic-bezier(.38,.09,.24,1)", fill: "both"};
    function face(img, side, from, to) {
      const leaf = document.createElement("div");
      leaf.className = "leaf " + side;
      leaf.append(img.cloneNode());
      layer.append(leaf);
      if (from === to) return;
      leaf.animate([from, (from+to)/2, to].map((angle,i)=>({
        transform: "rotateY("+angle+"deg)",
        filter: "brightness("+(i === 1 ? .74 : 1)+")",
        boxShadow: i===1?"0 8px 26px #27140355":"0 0 0 transparent"
      })),timing).onfinish=()=>layer.remove();
    }
    const front = forward?"right":"left", back = forward?"left":"right";
    const sign = forward?-1:1;
    if (spread) {
      // Das aufgeschlagene Blatt bleibt unter der umschlagenden Rückseite liegen.
      if (previous.length===2) face(previous[forward?0:1],back,0,0);
      face(previous[forward?previous.length-1:0],front,0,sign*180);
      face(book.querySelectorAll(".page img")[forward?0:1],back,-sign*180,0);
    } else {
      face(previous[forward?previous.length-1:0],front,0,sign*105);
    }
    book.append(layer);
  }

  function render(direction = "") {
    const previous = [...book.querySelectorAll(".page img")];
    page = firstPage(page);
    const numbers = visiblePages();
    book.dataset.layout = numbers.length === 2 ? "spread" : "single";
    if (isFramed) window.parent.postMessage({
      type:"schluesselmoment:regelwerk:layout",spread:numbers.length===2
    },location.origin==="null"?"*":location.origin);
    book.className = "book";
    book.replaceChildren();
    for (const n of numbers) {
      const p = pages[n - 1];
      const section = document.createElement("section");
      section.className = "page";
      section.setAttribute("aria-label", "Seite " + n + " – " + p.titel);
      const img = document.createElement("img");
      img.src = p.bild;
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      // Originaltext für assistive Technik; das sichtbare Layout bleibt exakt das PDF.
      const text = document.createElement("div");
      text.className = "sr-only";
      text.textContent = p.text;
      section.append(img, text);
      book.append(section);
    }
    fit();
    viewer.scrollTop = 0;
    viewer.scrollLeft = 0;

    chapter.value = String(page);
    $("pageStatus").textContent = numbers.length === 2
      ? "Seiten " + numbers[0] + "–" + numbers[1] + " von " + total
      : "Seite " + page + " von " + total;
    $("progressBar").style.width = (numbers[numbers.length - 1] / total * 100) + "%";
    $("previous").disabled = page === 1;
    $("next").disabled = numbers[numbers.length - 1] === total;
    $("layout").hidden = !wide.matches;
    $("layout").textContent = spreadMode() ? "Einzelseite" : "Doppelseite";
    $("layout").setAttribute("aria-pressed", String(!spreadMode()));
    $("resetZoom").textContent = Math.round(zoomSteps[zoomIndex] * 100) + " %";
    $("smaller").disabled = zoomIndex === 0;
    $("larger").disabled = zoomIndex === zoomSteps.length - 1;

    turn(previous, direction);
    // Benachbarte Seiten aus dem lokalen Paket vorladen.
    for (const n of [numbers[0] - 1, numbers[numbers.length - 1] + 1, numbers[numbers.length - 1] + 2]) {
      if (n >= 1 && n <= total) new Image().src = pages[n - 1].bild;
    }
  }

  function goTo(n) {
    const previous = page;
    page = firstPage(Math.max(1, Math.min(total, Number(n))));
    render(page > previous ? "next" : page < previous ? "prev" : "");
  }
  const goNext = () => goTo(visiblePages().at(-1) + 1);
  const goPrevious = () => goTo(page - 1);
  function zoomBy(increment) {
    zoomIndex = Math.max(0, Math.min(zoomSteps.length - 1, zoomIndex + increment));
    render();
  }

  $("next").addEventListener("click", goNext);
  $("previous").addEventListener("click", goPrevious);
  chapter.addEventListener("change", () => goTo(chapter.value));
  $("layout").addEventListener("click", () => {
    preferredLayout = spreadMode() ? "single" : "double";
    render();
  });
  $("smaller").addEventListener("click", () => zoomBy(-1));
  $("larger").addEventListener("click", () => zoomBy(1));
  $("resetZoom").addEventListener("click", () => { zoomIndex = 0; render(); });
  wide.addEventListener("change", () => render());
  new ResizeObserver(fit).observe(viewer);

  // Die Spieleoberfläche kann bei diesem Ereignis ihren Dialog schließen.
  function closeRulebook() {
    if (!isFramed) return;
    const targetOrigin = location.origin === "null" ? "*" : location.origin;
    window.parent.postMessage({ type: "schluesselmoment:regelwerk:close" }, targetOrigin);
  }
  $("close").hidden = !isFramed;
  $("close").addEventListener("click", closeRulebook);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && isFramed) { event.preventDefault(); closeRulebook(); return; }
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest("select, input, textarea")) return;
    if (event.key === "ArrowRight") { event.preventDefault(); goNext(); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); goPrevious(); }
    else if (event.key === "Home") { event.preventDefault(); goTo(1); }
    else if (event.key === "End") { event.preventDefault(); goTo(total); }
  });

  // Wischgeste nur bei Fenstergröße – beim Zoomen ist Scrollen wichtiger.
  let startTouch = null;
  viewer.addEventListener("touchstart", event => {
    if (event.touches.length === 1) startTouch = [event.touches[0].clientX, event.touches[0].clientY];
    else startTouch = null;
  }, { passive: true });
  viewer.addEventListener("touchend", event => {
    if (!startTouch || zoomIndex !== 0 || !event.changedTouches.length) { startTouch = null; return; }
    const dx = event.changedTouches[0].clientX - startTouch[0];
    const dy = event.changedTouches[0].clientY - startTouch[1];
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? goNext : goPrevious)();
    startTouch = null;
  }, { passive: true });

  // Optionaler Direkteinstieg: regelwerk/index.html?seite=18.
  const requested = Number(new URLSearchParams(location.search).get("seite"));
  if (Number.isInteger(requested) && requested >= 1 && requested <= total) page = requested;
  render();
})();
