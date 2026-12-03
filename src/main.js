import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  PerspectiveCamera,
  Plane,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { decodePortrait } from "./portrait.js";
import portraitUrl from "./assets/portrait.bin?url";

const FALLBACK_BYTES = 2 * 1024 * 1024;

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const page = document.querySelector(".page");
const stage = document.querySelector(".stage");
const portfolio = document.querySelector(".tagline");
const nameButton = document.querySelector(".name");
const orbit = document.getElementById("orbit");
let orbitOpen = false;
let orbitHandle = null;
let orbitModule = null;
let beginDissolve = () => {};
let reformPortrait = () => {};

function loadOrbit() {
  orbitModule ??= import("./orbit.js");
  return orbitModule;
}

portfolio.addEventListener("click", () => {
  if (orbitOpen || page.dataset.phase !== "ready") return;
  orbitOpen = true;
  portfolio.setAttribute("aria-pressed", "true");
  orbit.hidden = false;
  const pending = {};
  orbitHandle = pending;
  loadOrbit()
    .then(({ mountSurround }) => {
      if (orbitHandle !== pending) return;
      orbitHandle = mountSurround(orbit, {
        onSurrounded() {
          page.dataset.view = "cards";
        },
        onAppeared() {
          beginDissolve();
        },
      });
    })
    .catch(() => {
      if (orbitHandle !== pending) return;
      orbitHandle = null;
      orbitOpen = false;
      portfolio.removeAttribute("aria-pressed");
      orbit.hidden = true;
    });
});
nameButton.addEventListener("click", () => {
  if (!orbitOpen) return;
  const leaving = orbitHandle;
  orbitHandle = null;
  orbitOpen = false;
  portfolio.removeAttribute("aria-pressed");
  delete page.dataset.view;
  leaving?.close();
  orbit.hidden = true;
  reformPortrait();
});
const loaderEl = document.querySelector(".loader");
const counter = loaderEl.querySelector(".counter");
const label = loaderEl.querySelector(".label");
const circles = [...loaderEl.querySelectorAll("circle")];

const INK = new Vector3(0.7, 0.84, 1);
const SAGE = new Vector3(0.86, 0.94, 1);
const CREAM = new Vector3(0.94, 0.97, 1);

const bustVertex = /* glsl */ `
attribute float aRand;
attribute vec2 aShade;
attribute float aPart;

uniform float uTime;
uniform float uAssemble;
uniform float uSize;
uniform float uGlint;
uniform float uShine;
uniform vec2 uHead;
uniform vec3 uLight;
uniform vec3 uRingCenter;
uniform float uRingRadius;
uniform float uDissolve;

varying float vBright;
varying float vAlpha;
varying float vShine;
varying float vGlint;

vec3 rotX(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

vec3 rotY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

void main() {
  float head = smoothstep(-1.3, -0.6, position.y);
  float angY = uHead.x * (0.25 + 0.75 * head);
  float angX = uHead.y * head;

  vec3 p = position - vec3(0.0, -1.0, 0.0);
  vec3 nrm = normal;
  p = rotY(rotX(p, angX), angY);
  nrm = normalize(rotY(rotX(nrm, angX), angY));
  p += vec3(0.0, -1.0, 0.0);
  vec3 turned = p;

  float r2 = fract(sin(aRand * 91.7) * 43758.5453);
  p += nrm * sin(uTime * 1.4 + aRand * 60.0) * 0.006;
  vec3 home = p;

  float t = clamp((uAssemble - aRand * 0.45) / 0.55, 0.0, 1.0);
  float e = t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  float ang = aRand * 6.283185307179586 - 1.5707963267948966;
  float rad = uRingRadius * (1.0 + (r2 - 0.5) * 0.06);
  vec3 start = uRingCenter + vec3(cos(ang) * rad, -sin(ang) * rad, 0.0);
  vec3 arc = vec3(
    sin(aRand * 40.0 + uTime * 0.3),
    cos(aRand * 31.0),
    0.9 + r2 * 1.4
  ) * sin(e * 3.141592653589793) * 0.45;
  p = mix(start, home, e) + arc;

  vec3 toLight = uLight - p;
  float dist2 = max(dot(toLight, toLight), 1e-6);
  vec3 toLightN = toLight * inversesqrt(dist2);
  float lit = max(dot(nrm, toLightN), 0.0) / (1.0 + dist2 * 0.32);
  float key = max(dot(nrm, normalize(vec3(-0.5, 0.6, 0.7))), 0.0);
  vec3 viewN = normalize(normalMatrix * nrm);
  float facing = viewN.z;
  float rim = pow(1.0 - abs(facing), 3.0);

  float b = 0.3 + key * 0.22 + lit * 1.5 + rim * 0.14;
  b *= mix(0.55, 1.0, smoothstep(-0.3, 0.25, facing));

  float ridge = aShade.x;
  float thin = aShade.y;
  b *= ridge > 0.0 ? (1.0 + ridge * 0.7) : (1.0 + ridge * 0.5);
  b += thin * (0.26 + key * 0.3);

  float leaf = step(1.5, aPart) * (1.0 - step(2.5, aPart));
  b *= mix(1.0, 0.9, leaf);
  b *= 0.7 + r2 * 0.5;

  float glint = 0.0;
  if (aPart > 1.5) {
    glint = smoothstep(0.09, 0.0, abs(position.x - uGlint));
    b += glint * 1.2;
  }

  float band = turned.y - turned.x * 0.5 - uShine;
  float shine = exp(-band * band * 4.0);
  b += shine * 1.3;

  float scatter = smoothstep(0.0, 0.62, uDissolve);
  float n1 = fract(sin(aRand * 12.9898) * 43758.5453);
  float n2 = fract(sin(aRand * 78.233) * 24634.6345);
  float lift = scatter * scatter;
  p += vec3((n1 - 0.5) * 1.6, 0.55 + n2, (r2 - 0.5) * 1.1) * lift * (0.45 + n1);
  p.x += sin(uTime * 1.6 + aRand * 28.0) * lift * 0.08;
  p.y += lift * 0.35;
  float die = smoothstep(0.1 + r2 * 0.18, 0.68 + r2 * 0.16, uDissolve);

  vBright = b;
  vAlpha = mix(0.75, 1.0, e) * (1.0 - die);
  vShine = shine;
  vGlint = glint;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.45 + r2 * r2 * 1.3) * (1.0 + shine * 0.6) / max(-mv.z, 4.0);
  gl_Position = die > 0.98 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * mv;
}
`;

const bustFragment = /* glsl */ `
uniform vec3 uInk;
uniform vec3 uBlue;
uniform vec3 uCream;

varying float vBright;
varying float vAlpha;
varying float vShine;
varying float vGlint;

void main() {
  vec2 q = gl_PointCoord - vec2(0.5);
  float r = length(q);
  if (r > 0.5) discard;
  float alpha = exp(-16.0 * r * r) * vAlpha;
  vec3 ink = mix(uInk, uCream, vShine * 0.6);
  ink = mix(ink, uBlue, vGlint * 0.7);
  gl_FragColor = vec4(ink * vBright, alpha);
}
`;

const lightVertex = /* glsl */ `
uniform float uSize;
uniform float uOn;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * uOn / max(-mv.z, 0.001);
  gl_Position = projectionMatrix * mv;
}
`;

const lightFragment = /* glsl */ `
void main() {
  float r = length(gl_PointCoord - vec2(0.5)) * 2.0;
  float core = smoothstep(0.14, 0.08, r);
  float glow = exp(-4.0 * r) * 0.45 + exp(-12.0 * r) * 0.7;
  float intensity = core + glow;
  gl_FragColor = vec4(vec3(intensity), 1.0);
}
`;

const dustVertex = /* glsl */ `
attribute float aRand;
uniform float uTime;
uniform float uSize;
varying float vRand;

void main() {
  vec3 pos = position;
  float speed = 0.03 + aRand * 0.05;
  pos.y = mod(pos.y + speed * uTime + 6.0, 12.0) - 6.0;
  pos.x += sin(uTime * 0.2 + aRand * 40.0) * 0.15;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = uSize * (0.5 + aRand) / max(-mv.z, 0.001);
  gl_Position = projectionMatrix * mv;
  vRand = aRand;
}
`;

const dustFragment = /* glsl */ `
uniform float uOn;
uniform vec3 uInk;
varying float vRand;

void main() {
  vec2 q = gl_PointCoord - vec2(0.5);
  float r = length(q);
  if (r > 0.5) discard;
  float alpha = exp(-16.0 * r * r);
  float bright = (0.1 + vRand * 0.18) * uOn;
  gl_FragColor = vec4(uInk * bright, alpha);
}
`;

function setProgress(progress) {
  const clamped = Math.max(0, Math.min(1, progress));
  const pct = Math.round(clamped * 100);
  loaderEl.setAttribute("aria-valuenow", String(pct));
  for (let i = 0; i < circles.length; i++) {
    if (i / circles.length < clamped) circles[i].setAttribute("data-on", "");
    else circles[i].removeAttribute("data-on");
  }
}

function showError() {
  loaderEl.classList.add("is-error");
  counter.textContent = "Could not load";
  label.textContent = "Refresh to try again";
}

async function loadBuffer(onProgress) {
  const response = await fetch(portraitUrl, { priority: "high" });
  if (!response.ok) throw new Error("load");
  if (!response.body) {
    const buffer = await response.arrayBuffer();
    onProgress(1);
    return buffer;
  }
  const total = Number(response.headers.get("content-length")) || 0;
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    const progress = total > 0 ? received / total : Math.min(0.95, received / FALLBACK_BYTES);
    onProgress(progress);
  }
  const buffer = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return buffer.buffer;
}

function pointsMaterial(uniforms, vertexShader, fragmentShader) {
  return new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

function startScene(cloud) {
  loadOrbit().then((mod) => mod.prefetchCovers?.());
  const renderer = new WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 1);
  stage.appendChild(renderer.domElement);

  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  const target = new Vector3(0, -0.15, 0);
  const scene = new Scene();

  const bustUniforms = {
    uTime: { value: 0 },
    uAssemble: { value: reduced ? 1 : 0 },
    uSize: { value: 11 },
    uGlint: { value: -9 },
    uShine: { value: 99 },
    uHead: { value: new Vector2(0, 0) },
    uLight: { value: new Vector3(-1.4, 1.2, 1.6) },
    uRingCenter: { value: new Vector3(0, -0.15, 0) },
    uRingRadius: { value: 1 },
    uInk: { value: INK },
    uBlue: { value: SAGE },
    uCream: { value: CREAM },
    uDissolve: { value: 0 },
  };
  const bustGeometry = new BufferGeometry();
  bustGeometry.setAttribute("position", new BufferAttribute(cloud.position, 3));
  bustGeometry.setAttribute("normal", new BufferAttribute(cloud.normal, 3));
  bustGeometry.setAttribute("aRand", new BufferAttribute(cloud.aRand, 1));
  bustGeometry.setAttribute("aShade", new BufferAttribute(cloud.aShade, 2));
  bustGeometry.setAttribute("aPart", new BufferAttribute(cloud.aPart, 1));
  const bustLife = orderBust(bustGeometry);
  const bustCount = bustLife.length;
  bustGeometry.computeBoundingSphere();
  const bust = new Points(bustGeometry, pointsMaterial(bustUniforms, bustVertex, bustFragment));
  bust.frustumCulled = false;
  scene.add(bust);

  const lightUniforms = {
    uSize: { value: 240 },
    uOn: { value: reduced ? 1 : 0 },
  };
  const lightGeometry = new BufferGeometry();
  lightGeometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0], 3));
  const light = new Points(lightGeometry, pointsMaterial(lightUniforms, lightVertex, lightFragment));
  light.frustumCulled = false;
  light.position.set(-1.4, 1.2, 1.6);
  scene.add(light);

  const dustCount = 900;
  const dustPosition = new Float32Array(dustCount * 3);
  const dustRand = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPosition[i * 3] = -9 + Math.random() * 18;
    dustPosition[i * 3 + 1] = -6 + Math.random() * 12;
    dustPosition[i * 3 + 2] = -6 + Math.random() * 8;
    dustRand[i] = Math.random();
  }
  const dustGeometry = new BufferGeometry();
  dustGeometry.setAttribute("position", new BufferAttribute(dustPosition, 3));
  dustGeometry.setAttribute("aRand", new BufferAttribute(dustRand, 1));
  const dustUniforms = {
    uTime: { value: 0 },
    uSize: { value: 22 },
    uOn: { value: reduced ? 1 : 0 },
    uInk: { value: INK },
  };
  const dust = new Points(dustGeometry, pointsMaterial(dustUniforms, dustVertex, dustFragment));
  dust.frustumCulled = false;
  scene.add(dust);

  const tan15 = Math.tan(Math.PI / 12);
  function resize() {
    const rect = stage.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const distance = Math.max(2.35 / tan15, 1.7 / (tan15 * aspect));
    camera.aspect = aspect;
    camera.position.set(0, -0.15, distance);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    bustUniforms.uSize.value = 11 * dpr;
    lightUniforms.uSize.value = 240 * dpr;
    dustUniforms.uSize.value = 22 * dpr;
    bustUniforms.uRingRadius.value = 92 * ((2 * distance * tan15) / height);
    bustUniforms.uRingCenter.value.set(0, -0.15, 0);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(stage);

  const raycaster = new Raycaster();
  const plane = new Plane(new Vector3(0, 0, 1), -2.6);
  const ndc = new Vector2();
  const hit = new Vector3();
  const lightPos = new Vector3(-1.4, 1.2, 1.6);
  const lightTarget = new Vector3();
  const head = new Vector2(0, 0);
  const headTarget = new Vector2(0, 0);
  let pointerOn = false;
  let pointerNdcX = 0;
  let pointerNdcY = 0;
  let touchTimer = 0;

  function onPointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointerNdcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    ndc.set(pointerNdcX, pointerNdcY);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(plane, hit)) return;
    pointerOn = true;
    if (event.pointerType === "touch") {
      window.clearTimeout(touchTimer);
      if (event.type === "pointerup" || event.type === "pointercancel") {
        touchTimer = window.setTimeout(() => {
          pointerOn = false;
        }, 1500);
      }
    }
  }

  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("pointerdown", onPointer, { passive: true });
  window.addEventListener("pointerup", onPointer, { passive: true });
  window.addEventListener("pointercancel", onPointer, { passive: true });
  document.documentElement.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") pointerOn = false;
  });

  if (reduced) {
    page.dataset.phase = "ready";
    loaderEl.setAttribute("aria-hidden", "true");
  }

  let lightOn = reduced ? 1 : 0;
  let dustOn = reduced ? 1 : 0;
  let ready = reduced;
  const start = performance.now();
  let last = start;
  let dissolve = 0;
  let dissolveTarget = 0;
  let portraitPaused = false;
  beginDissolve = () => {
    dissolveTarget = 1;
  };
  reformPortrait = () => {
    if (dissolve > 0.7) dissolve = 0.7;
    dissolveTarget = 0;
    if (!portraitPaused) return;
    portraitPaused = false;
    bust.visible = true;
    light.visible = true;
    dust.visible = false;
    last = performance.now();
    requestAnimationFrame(frame);
  };

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = reduced ? 0 : (now - start) / 1000;
    const assemble = reduced ? 1 : Math.min(1, t / 2.6);
    bustUniforms.uTime.value = t;
    dustUniforms.uTime.value = t;
    bustUniforms.uAssemble.value = assemble;
    const span = dissolveTarget > dissolve ? 4.2 : 2.4;
    if (reduced) dissolve = dissolveTarget;
    else if (dissolve < dissolveTarget) dissolve = Math.min(1, dissolve + dt / span);
    else if (dissolve > dissolveTarget) dissolve = Math.max(0, dissolve - dt / span);
    bustUniforms.uDissolve.value = dissolve;
    const keep = dissolve > 0 ? keptPoints(dissolve, bustLife, bustCount) : bustCount;
    if (keep !== bustGeometry.drawRange.count) bustGeometry.setDrawRange(0, keep);
    const dustOnScreen = dissolve < 0.05;
    if (dust.visible !== dustOnScreen) dust.visible = dustOnScreen;
    if (dissolve >= 1 && dissolveTarget >= 1) {
      bust.visible = false;
      dust.visible = false;
      light.visible = false;
      if (!portraitPaused) {
        portraitPaused = true;
        renderer.render(scene, camera);
      }
      return;
    }
    if (!bust.visible) {
      bust.visible = true;
      light.visible = true;
    }

    const lightOnTarget = Math.min(1, 1.6 * assemble);
    if (reduced) {
      lightOn = 1;
      dustOn = 1;
    } else {
      lightOn += (lightOnTarget - lightOn) * (1 - Math.exp(-dt * 4));
      dustOn += (1 - dustOn) * (1 - Math.exp(-dt * 0.8));
    }
    lightUniforms.uOn.value = lightOn * (1 - Math.min(1, dissolve * 1.35));
    dustUniforms.uOn.value = dustOn * (1 - dissolve);

    if (!reduced && dissolve === 0 && t >= 2.34 && t <= 4.54) {
      const s = (t - 2.34) / 2.2;
      const ease = 1 - (1 - s) * (1 - s);
      bustUniforms.uShine.value = 2.8 - ease * 7.4;
    } else {
      bustUniforms.uShine.value = 99;
    }

    if (!reduced && dissolve === 0 && t >= 4.6) {
      const phase = (t - 4.6) % 4.2;
      if (phase <= 0.9) {
        const u = phase / 0.9;
        const from = cloud.glintMin - 0.15;
        const to = cloud.glintMax + 0.15;
        bustUniforms.uGlint.value = from + (to - from) * u;
      } else {
        bustUniforms.uGlint.value = -9;
      }
    } else {
      bustUniforms.uGlint.value = -9;
    }

    if (pointerOn) {
      lightTarget.copy(hit);
      if (!reduced) headTarget.set(0.5 * pointerNdcX, 0.18 * pointerNdcY);
    } else if (!reduced) {
      lightTarget.set(1.9 * Math.sin(0.45 * t), 0.5 + 0.8 * Math.cos(0.33 * t), 2.6);
      headTarget.set(0.35 * Math.sin(0.45 * t), 0.12 * Math.cos(0.33 * t));
    } else {
      lightTarget.set(0, 1.3, 2.6);
      headTarget.set(0, 0);
    }

    if (reduced) {
      lightPos.copy(lightTarget);
    } else {
      const lightEase = 1 - Math.exp(-dt * 5);
      const headEase = 1 - Math.exp(-dt * (pointerOn ? 3 : 1.5));
      lightPos.lerp(lightTarget, lightEase);
      head.x += (headTarget.x - head.x) * headEase;
      head.y += (headTarget.y - head.y) * headEase;
    }
    light.position.copy(lightPos);
    bustUniforms.uLight.value.copy(lightPos);
    bustUniforms.uHead.value.set(head.x, -head.y);

    if (!ready && assemble > 0.55) {
      ready = true;
      page.dataset.phase = "ready";
      loaderEl.setAttribute("aria-hidden", "true");
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

function orderBust(geometry) {
  const count = geometry.getAttribute("position").count;
  const rand = geometry.getAttribute("aRand");
  const order = new Uint32Array(count);
  const life = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    order[i] = i;
    const spun = Math.sin(rand.getX(i) * 91.7) * 43758.5453;
    life[i] = spun - Math.floor(spun);
  }
  order.sort((a, b) => life[b] - life[a]);
  for (const name of ["position", "normal", "aRand", "aShade", "aPart"]) {
    const attr = geometry.getAttribute(name);
    const item = attr.itemSize;
    const src = attr.array;
    const dst = new src.constructor(src.length);
    for (let i = 0; i < count; i++) {
      const from = order[i] * item;
      const to = i * item;
      for (let k = 0; k < item; k++) dst[to + k] = src[from + k];
    }
    geometry.setAttribute(name, new BufferAttribute(dst, item));
  }
  const ordered = new Float32Array(count);
  for (let i = 0; i < count; i++) ordered[i] = life[order[i]];
  return ordered;
}

function keptPoints(dissolve, life, count) {
  if (dissolve <= 0.58) return count;
  const cut = (dissolve - 0.58) / 0.16;
  if (cut >= 1) return 0;
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (life[mid] >= cut) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

async function main() {
  try {
    const buffer = await loadBuffer(setProgress);
    const cloud = decodePortrait(buffer);
    setProgress(1);
    startScene(cloud);
  } catch {
    showError();
  }
}

main();
