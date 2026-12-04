import { mountAtmosphere } from "./atmosphere.js";
import { mountCase } from "./case.js";

function deck(files) {
  return Object.keys(files)
    .sort()
    .map((key) => files[key]);
}

const WORKS = [
  {
    title: "ActiCraft",
    cover: new URL("./assets/works/covers/acticraft.webp", import.meta.url).href,
    pages: deck(import.meta.glob("./assets/works/acticraft/*.webp", { eager: true, import: "default" })),
  },
  {
    title: "Grounded Caption",
    cover: new URL("./assets/works/covers/grounded-caption.webp", import.meta.url).href,
    pages: deck(import.meta.glob("./assets/works/grounded-caption/*.webp", { eager: true, import: "default" })),
  },
  {
    title: "Synth Grid",
    cover: new URL("./assets/works/covers/synth-grid.webp", import.meta.url).href,
    pages: deck(import.meta.glob("./assets/works/synth-grid/*.webp", { eager: true, import: "default" })),
  },
  {
    title: "Paws Across Distance",
    cover: new URL("./assets/works/covers/paws-across-distance.webp", import.meta.url).href,
    pages: deck(import.meta.glob("./assets/works/paws-across-distance/*.webp", { eager: true, import: "default" })),
  },
  {
    title: "FitMatch",
    cover: new URL("./assets/works/covers/fitmatch.webp", import.meta.url).href,
    pages: deck(import.meta.glob("./assets/works/fitmatch/*.webp", { eager: true, import: "default" })),
  },
];

export function prefetchCovers() {
  for (const work of WORKS) {
    if (!work.cover) continue;
    const image = new Image();
    image.decoding = "async";
    image.src = work.cover;
  }
}

const COPIES = 3;
const N = WORKS.length * COPIES;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

export function mountSurround(host, { onSurrounded, onAppeared } = {}) {
  const wall = document.createElement("div");
  wall.className = "wall is-forming";
  const lens = document.createElement("div");
  lens.className = "lens";
  const ring = document.createElement("div");
  ring.className = "ring";
  lens.appendChild(ring);
  wall.appendChild(lens);
  host.appendChild(wall);
  const reader = mountCase(document.querySelector(".page"));

  let released = false;
  let appeared = false;
  let holdArmed = false;
  let expanding = false;
  let formation = 0;
  let expansion = 0;
  let expandAt = 0;
  let holdUntil = 0;
  let formLock = false;
  const started = performance.now();
  // Two card-steps, so No. 01–05 read left to right across the settled row.
  const rest = (2 * 360) / N;
  let rotTarget = rest;
  const rot = { x: rest, v: 0 };
  let dragging = false;
  let dragMoved = false;
  let dragX = 0;
  let dragY = 0;
  let dragRot = 0;
  let blockClickUntil = 0;
  let pointerX = -1;
  let pointerY = -1;
  let hovered = null;
  let look = 0;
  const atmosphere = mountAtmosphere(host);
  let dead = false;
  const ac = new AbortController();
  const { signal } = ac;

  const cards = Array.from({ length: N }, (_, slot) => makeCard(slot));

  if (reduce.matches) {
    formLock = true;
    formation = 1;
    expansion = 1;
    releasePerson();
    markAppeared();
  }

  window.addEventListener("pointermove", (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  }, { signal });

  window.addEventListener(
    "wheel",
    (event) => {
      if (reader.isOpen() || expansion < 1 || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      let delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (event.deltaMode === 1) delta *= 16;
      else if (event.deltaMode === 2) delta *= innerHeight;
      rotTarget += 0.35 * clamp(delta, -480, 480);
    },
    { passive: false, signal },
  );

  let press = null;

  wall.addEventListener("pointerdown", (event) => {
    if (reader.isOpen() || expansion < 1) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    press = {
      id: event.pointerId,
      card: event.target.closest(".card"),
    };
    dragging = true;
    dragMoved = false;
    dragX = event.clientX;
    dragY = event.clientY;
    dragRot = rotTarget;
  });
  wall.addEventListener("pointermove", (event) => {
    if (!dragging || !press || event.pointerId !== press.id) return;
    const dx = event.clientX - dragX;
    const dy = event.clientY - dragY;
    if (!dragMoved && Math.hypot(dx, dy) <= 8) return;
    if (!dragMoved) {
      dragMoved = true;
      wall.classList.add("grabbing");
      wall.setPointerCapture(event.pointerId);
    }
    const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    rotTarget = dragRot + 0.16 * delta;
  });
  const endDrag = (event) => {
    if (!dragging || !press || event.pointerId !== press.id) return;
    const card = press.card;
    const moved = dragMoved;
    dragging = false;
    press = null;
    wall.classList.remove("grabbing");
    if (wall.hasPointerCapture(event.pointerId)) wall.releasePointerCapture(event.pointerId);
    if (moved) {
      blockClickUntil = performance.now() + 80;
      return;
    }
    openCard(card);
  };
  wall.addEventListener("pointerup", endDrag);
  wall.addEventListener("pointercancel", endDrag);

  function openCard(card) {
    if (!card?._work || !released || reader.isOpen()) return;
    if (performance.now() < blockClickUntil) return;
    reader.open(card._work, card);
  }

  requestAnimationFrame(tick);

  function releasePerson() {
    if (released) return;
    released = true;
    if (onSurrounded) onSurrounded();
  }

  function markAppeared() {
    if (appeared) return;
    appeared = true;
    if (onAppeared) onAppeared();
  }

  function tick(now) {
    if (dead) return;
    const dt = Math.min(50, now - (tick.last || now));
    tick.last = now;
    const k = Math.min(dt / 16.67, 3);

    if (!reduce.matches && !formLock) formation = clamp((now - started) / 1800, 0, 1);
    if (formation >= 0.35) markAppeared();
    if (!holdArmed && formation >= 1 && !reduce.matches) {
      holdArmed = true;
      holdUntil = now + 700;
    }
    if (holdArmed && !expanding && now >= holdUntil) {
      expandAt = now;
      expanding = true;
      releasePerson();
    }
    if (expanding) expansion = easeLevel(clamp((now - expandAt) / 2200, 0, 1));

    if (hovered && hovered.el.style.visibility === "hidden") hovered = null;
    const lookTarget =
      pointerX < 0 || dragging || expansion < 0.98 || reduce.matches
        ? 0
        : (pointerX / innerWidth - 0.5) * -20;
    look += (lookTarget - look) * (1 - Math.exp(-dt / 220));

    if (!dragging && !reduce.matches && expansion >= 1 && pointerX < 0) {
      rotTarget += 0.12 * k;
    }
    if (reduce.matches) {
      rot.x = rotTarget;
      rot.v = 0;
    } else {
      spring(rot, rotTarget, 150, 27, 1, dt / 1000);
    }

    layout();
    let hoverRect = null;
    if (hovered && hovered.el.style.visibility !== "hidden") hoverRect = hovered.el.getBoundingClientRect();
    atmosphere.update({
      x: pointerX,
      y: pointerY,
      expansion,
      hoverRect,
      dt,
      reduced: reduce.matches,
      active: true,
    });
    requestAnimationFrame(tick);
  }

  function layout() {
    const e = expansion;
    const tilt = -22 * (1 - e);
    const roll = -20 * (1 - e);
    const tiltRad = (tilt * Math.PI) / 180;
    const startRadius = 460;
    const endRadius = N <= 6 ? 720 : 1100;
    const radius = startRadius + (endRadius - startRadius) * e;
    const anchorY =
      -radius * Math.sin(tiltRad) + startRadius * Math.sin((-22 * Math.PI) / 180) * (1 - e);
    const perspective = 1000 + (760 - 1000) * e;
    const cardScale = 0.52 + 1.15 * e * e;
    const phone = innerWidth <= 820;
    const surroundA = phone ? 0.72 : Math.min(1.05, (innerWidth - 32) / 1240, (0.66 * innerHeight) / 800);
    const finalA = phone ? 0.8 : innerHeight <= 760 ? 0.9 : 1.1;
    const A = surroundA + (finalA - surroundA) * e;
    const introOff = 0.44 * innerHeight - innerHeight / 2;
    const introOffset = introOff * (1 - e) + anchorY * A;
    const introX = 160 * Math.sin((roll * Math.PI) / 180) * A;
    const flat = e > 0.98;
    if (wall._flat !== flat) {
      wall._flat = flat;
      wall.classList.toggle("is-live", flat);
      wall.classList.toggle("is-forming", !flat);
    }

    writeStyle(lens, "perspective", `${Math.round(perspective * A)}px`);
    writeStyle(lens, "perspectiveOrigin", `50% calc(50% + ${Math.round(introOff * (1 - e))}px)`);
    if (ring._top !== "50%") {
      ring._top = "50%";
      ring.style.top = "50%";
    }
    writeStyle(
      ring,
      "transform",
      `translate3d(${px(introX)}px, ${px(introOffset)}px, 0) rotateZ(${px(roll)}deg) rotateX(${px(tilt)}deg) scale3d(${px(A)}, ${px(A)}, ${px(A)})`,
    );

    for (let slot = 0; slot < N; slot += 1) {
      const card = cards[slot];
      const angle = slotAngle(slot, rot.x + look);
      const placed = placeCard(angle, formation, radius);
      const edge = N <= 6 ? 130 : 96;
      const hidden =
        placed.z * Math.cos(tiltRad) >= perspective - 70 || (flat && Math.abs(angle) > edge);
      const shown = hidden ? 0 : placed.appear;
      const opacity = shown >= 0.999 ? "1" : shown <= 0.001 ? "0" : shown.toFixed(3);
      if (card.opacity !== opacity) {
        card.opacity = opacity;
        card.el.style.opacity = opacity;
      }
      // Keep every card mounted while they sweep in. Toggling visibility
      // as each one appears allocates a layer and is what makes the entrance hitch.
      const visibility = flat && hidden ? "hidden" : "visible";
      if (card.visibility !== visibility) {
        card.visibility = visibility;
        card.el.style.visibility = visibility;
      }
      const events = flat ? "auto" : "none";
      if (card.events !== events) {
        card.events = events;
        card.el.style.pointerEvents = events;
      }
      const transform = `translate3d(${px(placed.x)}px, 0, ${px(placed.z)}px) rotateY(${px(placed.yaw)}deg) scale(${px(cardScale)})`;
      if (card.transform !== transform) {
        card.transform = transform;
        card.el.style.transform = transform;
      }
      const flip = placed.z > (radius * radius) / perspective;
      if (card.flipped !== flip) {
        card.flipped = flip;
        card.face.classList.toggle("flip", flip);
      }
      if (hidden) {
        card.targetRx = 0;
        card.targetRy = 0;
        card.targetTz = 0;
      }
      const tiltIdle =
        card.targetRx === 0 &&
        card.targetRy === 0 &&
        card.targetTz === 0 &&
        card.rx.x === 0 &&
        card.ry.x === 0 &&
        card.tz.x === 0 &&
        card.rx.v === 0 &&
        card.ry.v === 0 &&
        card.tz.v === 0;
      if (!tiltIdle) {
        if (!reduce.matches) {
          const step = 0.0167;
          spring(card.rx, card.targetRx, 180, 24, 1, step);
          spring(card.ry, card.targetRy, 180, 24, 1, step);
          spring(card.tz, card.targetTz, 180, 24, 1, step);
        }
        const tiltTf = `rotateX(${px(card.rx.x)}deg) rotateY(${px(card.ry.x)}deg) translateZ(${px(card.tz.x)}px)`;
        if (card.tiltTf !== tiltTf) {
          card.tiltTf = tiltTf;
          card.tilt.style.transform = tiltTf;
        }
      }
      card.lit = flat && pointerX >= 0 && !hidden;
    }
    if (flat && pointerX >= 0) {
      for (let slot = 0; slot < N; slot += 1) {
        const card = cards[slot];
        if (card.lit) shineCard(card, pointerX, pointerY);
      }
    }
  }

  function shineCard(card, x, y) {
    const rect = card.el.getBoundingClientRect();
    if (rect.width < 2) return;
    const dist = Math.hypot(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2));
    const shine = clamp(1 - dist / 460, 0, 1) ** 1.35;
    if (Math.abs(shine - card.shine) < 0.03 && shine < 0.04) return;
    card.shine = shine;
    card.el.style.setProperty("--shine", shine.toFixed(3));
    card.el.style.setProperty("--lx", `${((x - rect.left) / rect.width) * 100}%`);
    card.el.style.setProperty("--ly", `${((y - rect.top) / rect.height) * 100}%`);
  }

  function makeCard(slot) {
    const item = WORKS[slot % WORKS.length];
    const width = 284;
    const el = document.createElement("div");
    el.className = "card";
    el._work = item;
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${item.title}. Open the case study.`);
    el.style.width = `${width}px`;
    el.style.left = `${-width / 2}px`;
    el.style.opacity = "0";

    const tilt = document.createElement("div");
    tilt.className = "tilt";
    const frame = document.createElement("div");
    frame.className = "frame";
    const face = document.createElement("div");
    face.className = "face";
    if (item.cover || item.pages[0]) {
      const image = document.createElement("img");
      image.alt = item.title || "";
      image.draggable = false;
      image.decoding = "async";
      image.fetchPriority = "high";
      image.src = item.cover || item.pages[0];
      face.appendChild(image);
    }
    if (item.title) {
      const label = document.createElement("span");
      label.className = "label";
      const title = document.createElement("span");
      title.className = "title";
      title.textContent = item.title;
      label.appendChild(title);
      face.appendChild(label);
    }
    const chip = document.createElement("span");
    chip.className = "chip";
    const mark = document.createElement("i");
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = `No. ${String((slot % WORKS.length) + 1).padStart(2, "0")}`;
    chip.append(mark, num);
    face.appendChild(chip);
    tilt.append(frame, face);
    el.appendChild(tilt);

    el.addEventListener("click", () => openCard(el));
    el.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openCard(el);
    });
    el.addEventListener("pointerenter", () => {
      hovered = card;
    });
    el.addEventListener("pointerleave", () => {
      if (hovered === card) hovered = null;
    });
    el.addEventListener("pointermove", (event) => {
      if (!released || reduce.matches || !matchMedia("(pointer: fine)").matches) return;
      const box = face.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.targetRy = 18 * x;
      card.targetRx = -14 * y;
      card.targetTz = 28;
    });
    el.addEventListener("pointerleave", () => {
      card.targetRx = 0;
      card.targetRy = 0;
      card.targetTz = 0;
    });
    const card = {
      el,
      tilt,
      face,
      flipped: false,
      lit: false,
      shine: 0,
      targetRx: 0,
      targetRy: 0,
      targetTz: 0,
      rx: { x: 0, v: 0 },
      ry: { x: 0, v: 0 },
      tz: { x: 0, v: 0 },
    };
    ring.appendChild(el);
    return card;
  }

  return {
    close() {
      if (dead) return;
      dead = true;
      ac.abort();
      reader.close(false);
      reader.destroy();
      atmosphere.destroy();
      wall.remove();
    },
  };
}

function writeStyle(el, prop, value) {
  if (el[`_${prop}`] === value) return;
  el[`_${prop}`] = value;
  el.style[prop] = value;
}

function px(value) {
  return Math.round(value * 100) / 100;
}

function slotAngle(slot, rotation) {
  return mod((-360 * slot) / N + rotation + 180, 360) - 180;
}

function placeCard(angle, formed, radius) {
  const around = mod(angle + 180, 360);
  const order = 1 - around / 360;
  const t = clamp((formed - 0.7 * order) / 0.3, 0, 1);
  const swept = 1 - (1 - t) ** 3;
  const yaw = -180 + around * swept;
  const reach = radius - (1 - swept) * order * 18;
  const yawRad = (yaw * Math.PI) / 180;
  return {
    x: -Math.sin(yawRad) * reach,
    z: -Math.cos(yawRad) * reach,
    yaw,
    appear: Math.min(1, 2.5 * t),
  };
}

function spring(state, target, stiffness, damping, mass, dt) {
  const accel = (-stiffness * (state.x - target) - damping * state.v) / mass;
  state.v += accel * dt;
  state.x += state.v * dt;
}

function mod(value, size) {
  return ((value % size) + size) % size;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const easeLevel = cubicBezier(0.5, 0, 0.15, 1);

function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i += 1) {
      const delta = sampleX(t) - x;
      const slope = slopeX(t);
      if (Math.abs(delta) < 1e-5 || Math.abs(slope) < 1e-6) break;
      t -= delta / slope;
    }
    return sampleY(clamp(t, 0, 1));
  };
}
