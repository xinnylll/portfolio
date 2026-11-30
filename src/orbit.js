const CF = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/";
const R2 = "https://pub-86dc5b5484314368ac5436a674b0d919.r2.dev/";

const WORLDS = {
  build: { label: "BUILD", color: "#3AA8D0", on: "#04121A" },
  brand: { label: "BRAND", color: "#EEF4F6", on: "#0A0E11" },
  learn: { label: "LEARN", color: "#9ED8E4", on: "#0E2A3B" },
};

const SITES = [
  ["Look Circle", "look-circle", "aaaf/look-circle-hero.mp4", "hf_20261111_034848_928e6733-ce60-48f4-9a65-14dc76a1d74b", 1600, 900, "brand"],
  ["Video Studio", "video-studio", "aaaf/kolibrie-landing.mp4", "hf_20261110_232427_5e9a291a-5c3e-4f0e-9506-06fedc0020f4", 1440, 810, "build"],
  ["Balloon Drop", "balloon-drop", "aaaf/balloon-drop-hero-edge.mp4", "hf_20261109_030427_0961b20a-ba6b-4094-8ea2-de5916dfa0b3", 1600, 900, "brand"],
  ["Fox Couture", "fox-couture", "aaaf/fox-couture-hero.mp4", "hf_20261107_154307_13b28214-7ca8-4b2a-b8aa-a2f84e7cfcec", 1440, 900, "brand"],
  ["Laptop Portfolio", "laptop-portfolio", "aaaf/laptop-portfolio.mp4", "hf_20261111_030305_aa366bc0-85e3-4f61-82c1-cbf8ae8217a3", 1440, 810, "build"],
  ["Ink Portfolio", "ink-portfolio", "aaaf/ink-portfolio.mp4", "hf_20261111_001348_8bc89068-e31a-4ccf-a6cb-893ff11c134f", 1440, 810, "build"],
  ["Clothing Rail", "clothing-rail", "aaaf/clothing-rail-hero.mp4", "hf_20261108_064619_5aab2bf3-3e14-41b3-9421-250f3c9eac47", 1500, 1000, "brand"],
  ["Spin Product", "spin-product", "aaaf/spin-product-hero.mp4", "hf_20261107_113531_66f5b631-47f4-45da-8094-29dc04544d61", 1500, 1000, "brand"],
  ["Sphere Gallery", "sphere-gallery", "aaaf/sphere-gallery.mp4", "hf_20261111_011719_6594eb98-1eff-4903-9888-f4617764070d", 1440, 810, "learn"],
  ["Video Editor", "video-editor", "aaaf/glaze-motion.mp4", "hf_20261110_223913_74dc89fd-5948-4da9-8749-3bcd3f40fd8d", 1440, 810, "build"],
  ["Card Story", "card-story", "aaaf/kinestra-card-story-v2.mp4", "hf_20261108_020030_b8d50a01-c927-44a4-ad51-ab48c283c9d5", 1440, 900, "learn"],
  ["Year Recap", "year-recap", "aaaf/halftone-recap.mp4", "hf_20261107_001441_a517a376-cfaa-415e-95d8-ea8b61c1727c", 1440, 900, "learn"],
  ["Future Fashion", "future-fashion", "aaaf/orbe-future-mode.mp4", "hf_20261106_084953_1d74b316-6fa3-4558-a532-462e7ae8d559", 1440, 900, "brand"],
  ["VHS Archive", "vhs-archive", "aaaf/vhs-arc-hero.mp4", "hf_20261105_045553_51e4ba42-a8a4-4702-ad5f-18c0e2a5ba85", 1600, 900, "learn"],
  ["Moss Island", "moss-island", "aaaf/mossline-hero.mp4", "hf_20261106_032528_99eb9a00-a553-40b6-8b97-017e918971c6", 1600, 900, "build"],
  ["Outfit Carousel", "outfit-carousel", "aaaf/try-the-look-hero.mp4", "hf_20261105_051536_4f458170-47a1-440e-a08c-8ed434394ce8", 1600, 900, "brand"],
].map(([title, slug, video, poster, w, h, world]) => ({
  title,
  slug,
  video: R2 + video,
  poster: `${CF}${poster}.png`,
  w,
  h,
  world,
}));

const N = SITES.length;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

export function mountSurround(host, { onSurrounded } = {}) {
  const wall = document.createElement("div");
  wall.className = "wall";
  const lens = document.createElement("div");
  lens.className = "lens";
  const ring = document.createElement("div");
  ring.className = "ring";
  lens.appendChild(ring);
  wall.appendChild(lens);
  host.appendChild(wall);

  let released = false;
  let holdArmed = false;
  let expanding = false;
  let formation = 0;
  let expansion = 0;
  let expandAt = 0;
  let formLock = false;
  const started = performance.now();
  let rotTarget = 0;
  const rot = { x: 0, v: 0 };
  let dragging = false;
  let dragMoved = false;
  let dragX = 0;
  let dragY = 0;
  let dragRot = 0;
  let blockClickUntil = 0;
  let pointerX = -1;
  let pointerY = -1;
  let frameCount = 0;
  let overCard = false;

  const cards = Array.from({ length: N }, (_, slot) => makeCard(slot));

  if (reduce.matches) {
    formLock = true;
    formation = 1;
    expansion = 1;
    releasePerson();
  }

  window.addEventListener("pointermove", (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  });

  window.addEventListener(
    "wheel",
    (event) => {
      if (expansion < 1 || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      let delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (event.deltaMode === 1) delta *= 16;
      else if (event.deltaMode === 2) delta *= innerHeight;
      rotTarget += 0.35 * clamp(delta, -480, 480);
    },
    { passive: false },
  );

  wall.addEventListener("pointerdown", (event) => {
    if (expansion < 1) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.pointerType === "touch" && event.target.closest(".card")) return;
    dragging = true;
    dragMoved = false;
    dragX = event.clientX;
    dragY = event.clientY;
    dragRot = rotTarget;
    wall.classList.add("grabbing");
    wall.setPointerCapture(event.pointerId);
  });
  wall.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragX;
    const dy = event.clientY - dragY;
    if (Math.hypot(dx, dy) > 4) dragMoved = true;
    const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    rotTarget = dragRot + 0.16 * delta;
  });
  const endDrag = (event) => {
    if (!dragging) return;
    dragging = false;
    wall.classList.remove("grabbing");
    if (dragMoved) blockClickUntil = performance.now() + 50;
    if (wall.hasPointerCapture(event.pointerId)) wall.releasePointerCapture(event.pointerId);
  };
  wall.addEventListener("pointerup", endDrag);
  wall.addEventListener("pointercancel", endDrag);

  requestAnimationFrame(tick);

  function releasePerson() {
    if (released) return;
    released = true;
    if (onSurrounded) onSurrounded();
  }

  function tick(now) {
    const dt = Math.min(50, now - (tick.last || now));
    tick.last = now;
    const k = Math.min(dt / 16.67, 3);

    if (!reduce.matches && !formLock) formation = clamp((now - started) / 1800, 0, 1);
    if (!holdArmed && formation >= 1 && !reduce.matches) {
      holdArmed = true;
      window.setTimeout(() => {
        expandAt = performance.now();
        expanding = true;
        releasePerson();
      }, 700);
    }
    if (expanding) expansion = easeLevel(clamp((now - expandAt) / 1900, 0, 1));

    frameCount += 1;
    if (frameCount % 3 === 0 && pointerX >= 0) {
      const hit = document.elementFromPoint(pointerX, pointerY);
      overCard = !!(hit && hit.closest(".card"));
    }

    if (!dragging && !reduce.matches && expansion >= 1) {
      rotTarget += (overCard ? 0.08 : 0.22) * k;
    }
    if (reduce.matches) {
      rot.x = rotTarget;
      rot.v = 0;
    } else {
      spring(rot, rotTarget, 150, 27, 1, dt / 1000);
    }

    layout();
    requestAnimationFrame(tick);
  }

  function layout() {
    const e = expansion;
    const tilt = -22 * (1 - e);
    const roll = -20 * (1 - e);
    const tiltRad = (tilt * Math.PI) / 180;
    const startRadius = innerWidth < 700 ? 420 : 640;
    const radius = startRadius + (1800 - startRadius) * e;
    const anchorY =
      -radius * Math.sin(tiltRad) + startRadius * Math.sin((-22 * Math.PI) / 180) * (1 - e);
    const perspective = 1000 + (760 - 1000) * e;
    const cardScale = 0.52 + 1.78 * e * e;
    const phone = innerWidth <= 820;
    const surroundA = phone ? 0.72 : Math.min(1.05, (innerWidth - 32) / 1240, (0.66 * innerHeight) / 800);
    const finalA = phone ? 0.8 : innerHeight <= 760 ? 0.9 : 1.1;
    const A = surroundA + (finalA - surroundA) * e;
    const introOff = 0.46 * innerHeight - innerHeight / 2;
    const introOffset = introOff * (1 - e) + anchorY * A;
    const introX = 160 * Math.sin((roll * Math.PI) / 180) * A;
    const flat = e > 0.98;

    lens.style.perspective = `${perspective * A}px`;
    lens.style.perspectiveOrigin = `50% calc(50% + ${introOff * (1 - e)}px)`;
    ring.style.top = "50%";
    ring.style.transform = `translate3d(${introX}px, ${introOffset}px, 0) rotateZ(${roll}deg) rotateX(${tilt}deg) scale3d(${A}, ${A}, ${A})`;

    for (let slot = 0; slot < N; slot += 1) {
      const card = cards[slot];
      const angle = slotAngle(slot, rot.x);
      const placed = placeCard(angle, formation, radius);
      const hidden =
        placed.z * Math.cos(tiltRad) >= perspective - 70 || (flat && Math.abs(angle) > 96);
      card.el.style.opacity = String(placed.appear);
      card.el.style.visibility = hidden ? "hidden" : "visible";
      card.el.style.pointerEvents = flat ? "auto" : "none";
      card.el.style.transform = `translate3d(${placed.x}px, 0, ${placed.z}px) rotateY(${placed.yaw}deg) scale(${cardScale})`;
      card.face.classList.toggle("flip", placed.z > (radius * radius) / perspective);
      if (hidden) {
        card.targetRx = 0;
        card.targetRy = 0;
        card.targetTz = 0;
      }
      const step = 0.0167;
      if (!reduce.matches) {
        spring(card.rx, card.targetRx, 180, 24, 1, step);
        spring(card.ry, card.targetRy, 180, 24, 1, step);
        spring(card.tz, card.targetTz, 180, 24, 1, step);
      }
      card.tilt.style.transform = `rotateX(${card.rx.x}deg) rotateY(${card.ry.x}deg) translateZ(${card.tz.x}px)`;
      syncVideo(card, angle);
    }
  }

  function makeCard(slot) {
    const site = SITES[siteIndex(slot, 0)];
    const world = WORLDS[site.world];
    const width = Math.round(160 * (site.w / site.h));
    const anchor = document.createElement("a");
    anchor.className = "card";
    anchor.href = `https://motionsites.ai/?prompt=${site.slug}`;
    anchor.target = "_blank";
    anchor.rel = "noopener";
    anchor.ariaLabel = site.title;
    anchor.style.width = `${width}px`;
    anchor.style.left = `${-width / 2}px`;
    anchor.style.setProperty("--world", world.color);
    anchor.style.setProperty("--on", world.on);
    anchor.innerHTML = `
      <div class="tilt">
        <div class="frame"></div>
        <div class="face">
          <img alt="" draggable="false" />
          <video muted loop playsinline preload="none"></video>
          <span class="chip"><i></i><span class="num">No. ${String(SITES.indexOf(site) + 1).padStart(2, "0")}</span></span>
          <span class="label">
            <span class="world">${world.label}</span>
            <span class="title">${site.title}</span>
            <span class="arrow">↗</span>
          </span>
        </div>
      </div>`;
    const image = anchor.querySelector("img");
    const video = anchor.querySelector("video");
    image.addEventListener("error", () => {
      if (!image.dataset.fallback) {
        image.dataset.fallback = "1";
        image.src = site.poster;
      }
    });
    image.src = proxied(site.poster, 720);
    anchor.addEventListener("click", (event) => {
      if (performance.now() < blockClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    });
    anchor.addEventListener("pointermove", (event) => {
      if (!released || reduce.matches || !matchMedia("(pointer: fine)").matches) return;
      const box = anchor.querySelector(".face").getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.targetRy = 18 * x;
      card.targetRx = -14 * y;
      card.targetTz = 28;
    });
    anchor.addEventListener("pointerleave", () => {
      card.targetRx = 0;
      card.targetRy = 0;
      card.targetTz = 0;
    });
    video.addEventListener("playing", () => video.classList.add("on"));
    const card = {
      el: anchor,
      tilt: anchor.querySelector(".tilt"),
      face: anchor.querySelector(".face"),
      video,
      site,
      armed: false,
      targetRx: 0,
      targetRy: 0,
      targetTz: 0,
      rx: { x: 0, v: 0 },
      ry: { x: 0, v: 0 },
      tz: { x: 0, v: 0 },
    };
    ring.appendChild(anchor);
    return card;
  }
}

function syncVideo(card, angle) {
  const play = Math.abs(angle) <= 70 && document.visibilityState === "visible" && !reduce.matches;
  if (!play) {
    if (!card.video.paused) card.video.pause();
    return;
  }
  if (!card.armed) {
    card.armed = true;
    card.video.src = card.site.video;
    card.video.load();
  }
  card.video.play().catch(() => {});
}

function siteIndex(slot, rotation) {
  const turns = Math.floor(((360 * slot) / N + rotation + 180) / 360);
  return mod(slot - turns * N + 3, N);
}

function slotAngle(slot, rotation) {
  return mod((360 * slot) / N + rotation + 180, 360) - 180;
}

function placeCard(angle, formed, radius) {
  const around = mod(angle + 180, 360);
  const order = around / 360;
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

function proxied(url, width) {
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(url)}&w=${width}&q=85`;
}
