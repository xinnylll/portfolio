const SPACE = 760;
const FLOOR = 420;
const SPARKS = 72;

export function mountAtmosphere(host) {
  const canvas = document.createElement("canvas");
  canvas.className = "atmosphere";
  const dot = document.createElement("div");
  dot.className = "pointer-light";
  host.prepend(canvas);
  host.append(dot);

  const ctx = canvas.getContext("2d", { alpha: true });
  const space = makeDust(SPACE, false);
  const floor = makeDust(FLOOR, true);
  const sparks = Array.from({ length: SPARKS }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
  }));
  let sparkCursor = 0;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let spawn = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  function update({ x, y, expansion, hoverRect, dt, reduced, active }) {
    const shown = active ? clamp((expansion - 0.86) / 0.14, 0, 1) : 0;
    if (canvas._shown !== shown) {
      canvas._shown = shown;
      canvas.style.opacity = String(shown);
    }
    const onDot = shown > 0.4 && x >= 0;
    if (dot._on !== onDot) {
      dot._on = onDot;
      dot.classList.toggle("on", onDot);
    }
    if (onDot) dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (!ctx || shown <= 0) return;

    const step = reduced ? 0 : Math.min(dt, 50);
    const time = performance.now() / 1000;
    for (const mote of space) mote.y -= (0.018 + mote.z * 0.028) * (step / 1000);
    for (const mote of floor) mote.y -= (0.012 + mote.z * 0.016) * (step / 1000);
    for (const mote of space) if (mote.y < -0.06) mote.y += 1.12;
    for (const mote of floor) if (mote.y < 0.5) mote.y += 0.32;

    if (hoverRect && !reduced && shown > 0.8) {
      spawn += step;
      while (spawn > 16) {
        spawn -= 16;
        emit(hoverRect);
      }
    } else {
      spawn = 0;
    }
    for (const spark of sparks) {
      if (spark.life <= 0) continue;
      spark.life -= step / 760;
      spark.x += spark.vx * (step / 1000);
      spark.y += spark.vy * (step / 1000);
      spark.vy -= 18 * (step / 1000);
    }

    const nx = reduced || x < 0 ? 0 : x / width - 0.5;
    const ny = reduced || y < 0 ? 0 : y / height - 0.5;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    paint(space, nx, ny, x, y, time, shown, false);
    paint(floor, nx * 0.35, ny * 0.2, x, y, time, shown * 0.7, true);
    paintSparks(shown);
  }

  function emit(rect) {
    const spark = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % sparks.length;
    const edge = Math.floor(Math.random() * 4);
    const along = Math.random();
    let px = rect.left;
    let py = rect.top;
    let vx = 0;
    let vy = 0;
    if (edge === 0) {
      px = rect.left + along * rect.width;
      py = rect.top;
      vy = -1;
    } else if (edge === 1) {
      px = rect.right;
      py = rect.top + along * rect.height;
      vx = 1;
    } else if (edge === 2) {
      px = rect.left + along * rect.width;
      py = rect.bottom;
      vy = 1;
    } else {
      px = rect.left;
      py = rect.top + along * rect.height;
      vx = -1;
    }
    const speed = 28 + Math.random() * 40;
    spark.x = px + vx * 8;
    spark.y = py + vy * 8;
    spark.vx = vx * speed + (Math.random() - 0.5) * 10;
    spark.vy = vy * speed - 10;
    spark.life = 1;
  }

  function paint(list, nx, ny, px, py, time, shown, isFloor) {
    for (let i = 0; i < list.length; i += 1) {
      const mote = list[i];
      const depth = 0.25 + mote.z * 0.75;
      const sway = Math.sin(time * (0.35 + mote.z) + mote.phase) * (3 + mote.z * 7);
      const drawX = mote.x * width - nx * depth * 54 + sway;
      const drawY = mote.y * height - ny * depth * 26;
      let influence = 0;
      if (px >= 0) {
        const reach = 130 + mote.z * 90;
        influence = clamp(1 - Math.hypot(drawX - px, drawY - py) / reach, 0, 1);
      }
      const size = Math.min(2.2, 1 + mote.z * 0.45 + influence * 1.15);
      const alpha = (isFloor ? 0.28 : 0.22 + mote.z * 0.42) * (1 + influence * 1.7) * shown;
      if (alpha < 0.02) continue;
      ctx.fillStyle = `rgba(226, 236, 255, ${alpha})`;
      ctx.fillRect(drawX, drawY, size, size);
    }
  }

  function paintSparks(shown) {
    for (const spark of sparks) {
      if (spark.life <= 0) continue;
      const alpha = spark.life * 0.75 * shown;
      ctx.fillStyle = `rgba(236, 242, 255, ${alpha})`;
      ctx.fillRect(spark.x, spark.y, 1.7, 1.7);
    }
  }

  return {
    update,
    destroy() {
      observer.disconnect();
      canvas.remove();
      dot.remove();
    },
  };
}

function makeDust(count, floor) {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: floor ? 0.5 + Math.random() * 0.3 : Math.random(),
    z: floor ? 0.2 + Math.random() * 0.45 : Math.random() ** 1.35,
    phase: Math.random() * Math.PI * 2,
  }));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
