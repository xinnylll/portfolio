export function mountCase(page) {
  const root = document.createElement("div");
  root.className = "case";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.innerHTML = `
    <header class="case-bar">
      <p class="case-title"></p>
      <p class="case-count"></p>
      <button class="case-close" type="button">Close</button>
    </header>
    <figure class="case-stage">
      <button class="case-nav prev" type="button" aria-label="Previous page">‹</button>
      <img alt="" draggable="false" decoding="async" />
      <button class="case-nav next" type="button" aria-label="Next page">›</button>
    </figure>
  `;
  page.appendChild(root);

  const title = root.querySelector(".case-title");
  const count = root.querySelector(".case-count");
  const image = root.querySelector("img");
  const prev = root.querySelector(".prev");
  const next = root.querySelector(".next");
  const closeButton = root.querySelector(".case-close");
  let work = null;
  let index = 0;
  let opener = null;
  let wheelLock = 0;
  let touchX = 0;
  let shown = 0;

  function isOpen() {
    return !root.hidden;
  }

  function show(nextIndex) {
    index = nextIndex;
    const src = work.pages[index];
    const token = ++shown;
    const preview = index === 0 && work.cover && work.cover !== src ? work.cover : "";
    image.src = preview || src;
    image.alt = `${work.title}, page ${index + 1} of ${work.pages.length}`;
    title.textContent = work.title;
    count.textContent = `${String(index + 1).padStart(2, "0")} / ${String(work.pages.length).padStart(2, "0")}`;
    prev.disabled = index === 0;
    next.disabled = index === work.pages.length - 1;
    if (preview) {
      const full = new Image();
      full.decoding = "async";
      full.onload = () => {
        if (token !== shown || !work || index !== nextIndex) return;
        image.src = src;
      };
      full.src = src;
    }
    warm(index);
  }

  function warm(at) {
    for (const i of [at - 1, at + 1]) {
      if (!work || i < 0 || i >= work.pages.length) continue;
      const preload = new Image();
      preload.src = work.pages[i];
    }
  }

  function step(delta) {
    if (!work) return;
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= work.pages.length) return;
    show(nextIndex);
  }

  function open(item, from) {
    work = item;
    opener = from || null;
    root.hidden = false;
    page.classList.add("case-open");
    show(0);
    closeButton.focus();
  }

  function close(restoreFocus = true) {
    root.hidden = true;
    page.classList.remove("case-open");
    image.removeAttribute("src");
    work = null;
    if (restoreFocus && opener) opener.focus();
  }

  function onKey(event) {
    if (!isOpen()) return;
    if (event.key === "Escape") close();
    else if (event.key === "ArrowRight" || event.key === "ArrowDown") step(1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") step(-1);
  }

  function destroy() {
    window.removeEventListener("keydown", onKey);
    root.remove();
  }

  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  closeButton.addEventListener("click", close);
  root.querySelector(".case-stage").addEventListener("click", (event) => {
    if (event.target === event.currentTarget) close();
  });
  root.addEventListener("wheel", (event) => {
    if (!isOpen()) return;
    event.preventDefault();
    const now = performance.now();
    if (now < wheelLock) return;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 12) return;
    wheelLock = now + 460;
    step(delta > 0 ? 1 : -1);
  }, { passive: false });
  root.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    touchX = event.clientX;
  });
  root.addEventListener("pointerup", (event) => {
    if (event.pointerType === "mouse") return;
    const dx = event.clientX - touchX;
    if (Math.abs(dx) < 48) return;
    step(dx < 0 ? 1 : -1);
  });
  window.addEventListener("keydown", onKey);

  return { open, close, isOpen, destroy };
}
