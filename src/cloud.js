import * as THREE from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

export const DOT_COUNT = 66000;
const CANDIDATES = DOT_COUNT * 5;
const VOXEL = 0.022;
const NEIGHBOR_R = 0.03;
const VISOR_W = 0.215;
const CLEARANCE = 0.028;
const FRAME_TOP = 950;
const FRAME_LOWER = 380;
const FRAME_ENDS = 70;
const LENS_COUNT = 1500;
const ARM_COUNT = 70;
const VISOR_COUNT = FRAME_TOP + FRAME_LOWER + FRAME_ENDS * 2 + LENS_COUNT + ARM_COUNT * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pack(ix, iy, iz) {
  return (ix + 1024) + (iy + 1024) * 4096 + (iz + 1024) * 16777216;
}

function cellOf(x, y, z, size) {
  return pack(Math.floor(x / size), Math.floor(y / size), Math.floor(z / size));
}

function isLeaf(x, y, z) {
  if (x <= 0.13 || y <= 0.6) return false;
  const dx = x - 0.02;
  const dz = z + 0.06;
  return dx * dx + dz * dz > 0.035;
}

function topEdge(x) {
  const u = x / VISOR_W;
  return 0.378 - 0.022 * u * u;
}

function lowerEdge(x) {
  const u = x / VISOR_W;
  const nose = Math.exp(-((x / 0.034) ** 2));
  return 0.282 + 0.032 * nose + 0.026 * u * u * u * u;
}

function yieldThread() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = list[i];
    list[i] = list[j];
    list[j] = swap;
  }
}

function buildFaceMap(pos, nor, count) {
  const cells = new Map();
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const nz = nor[i * 3 + 2];
    if (nz < 0.2 || x < -0.32 || x > 0.32 || y < 0.2 || y > 0.45) continue;
    const key = pack(Math.floor(x / 0.01), Math.floor(y / 0.01), 0);
    const prev = cells.get(key);
    if (prev === undefined || z > prev) cells.set(key, z);
  }

  function heightAt(x, y) {
    const ix = Math.floor(x / 0.01);
    const iy = Math.floor(y / 0.01);
    let best = -Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const value = cells.get(pack(ix + dx, iy + dy, 0));
        if (value !== undefined && value > best) best = value;
      }
    }
    return best;
  }

  function maxHeight(x0, x1, y0, y1, step) {
    let best = -Infinity;
    const xSteps = Math.max(1, Math.round((x1 - x0) / step));
    const ySteps = Math.max(1, Math.round((y1 - y0) / step));
    for (let iy = 0; iy <= ySteps; iy++) {
      const y = y0 + ((y1 - y0) * iy) / ySteps;
      for (let ix = 0; ix <= xSteps; ix++) {
        const x = x0 + ((x1 - x0) * ix) / xSteps;
        const h = heightAt(x, y);
        if (h > best) best = h;
      }
    }
    return best;
  }

  return { heightAt, maxHeight };
}

function fitVisor(face) {
  const nose = face.maxHeight(-0.06, 0.06, 0.3, 0.36, 0.005);
  const front = Number.isFinite(nose) ? nose + CLEARANCE : 0.42;
  let wrap = Infinity;
  const steps = Math.round((VISOR_W * 2) / 0.01);
  for (let i = 0; i <= steps; i++) {
    const x = -VISOR_W + (VISOR_W * 2 * i) / steps;
    if (Math.abs(x) < 0.05) continue;
    const y0 = lowerEdge(x);
    const y1 = topEdge(x);
    const need = face.maxHeight(x, x, Math.min(y0, y1), Math.max(y0, y1), 0.005);
    if (!Number.isFinite(need)) continue;
    const value = (front - need - 0.7 * CLEARANCE) / (x * x);
    if (value < wrap) wrap = value;
  }
  if (!Number.isFinite(wrap) || wrap <= 0) wrap = 2.4;
  return { front, wrap };
}

function visorNormal(wrap, x) {
  const nx = 2 * wrap * x;
  const len = Math.hypot(nx, 1);
  return [nx / len, 0, 1 / len];
}

function buildHash(pos, count, cell) {
  const keys = new Float64Array(count);
  const counts = new Map();
  for (let i = 0; i < count; i++) {
    const key = cellOf(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], cell);
    keys[i] = key;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const start = new Map();
  let offset = 0;
  for (const [key, n] of counts) {
    start.set(key, offset);
    offset += n;
  }
  const cursor = new Map(start);
  const indices = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const key = keys[i];
    const at = cursor.get(key);
    indices[at] = i;
    cursor.set(key, at + 1);
  }
  return { start, counts, indices };
}

function sumCapped(counts, cap) {
  let sum = 0;
  for (let i = 0; i < counts.length; i++) sum += counts[i] < cap ? counts[i] : cap;
  return sum;
}

async function shadeDots(model, normals, parts, candidatePos) {
  const half = CANDIDATES >> 1;
  const grid = buildHash(candidatePos, half, NEIGHBOR_R);
  const raw = new Float32Array(DOT_COUNT);
  const neighborCount = new Int32Array(DOT_COUNT);
  const r2 = NEIGHBOR_R * NEIGHBOR_R;

  for (let i = 0; i < DOT_COUNT; i++) {
    if (i > 0 && i % 8000 === 0) await yieldThread();
    const x = model[i * 3];
    const y = model[i * 3 + 1];
    const z = model[i * 3 + 2];
    const nx = normals[i * 3];
    const ny = normals[i * 3 + 1];
    const nz = normals[i * 3 + 2];
    const ix = Math.floor(x / NEIGHBOR_R);
    const iy = Math.floor(y / NEIGHBOR_R);
    const iz = Math.floor(z / NEIGHBOR_R);
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let count = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const key = pack(ix + dx, iy + dy, iz + dz);
          const from = grid.start.get(key);
          if (from === undefined) continue;
          const to = from + grid.counts.get(key);
          for (let k = from; k < to; k++) {
            const j = grid.indices[k];
            const ox = candidatePos[j * 3] - x;
            const oy = candidatePos[j * 3 + 1] - y;
            const oz = candidatePos[j * 3 + 2] - z;
            if (ox * ox + oy * oy + oz * oz <= r2) {
              sx += ox;
              sy += oy;
              sz += oz;
              count++;
            }
          }
        }
      }
    }
    neighborCount[i] = count;
    if (count > 0) {
      const inv = 1 / count;
      raw[i] = -((sx * inv) * nx + (sy * inv) * ny + (sz * inv) * nz) / NEIGHBOR_R;
    }
  }

  const abs = Array.from(raw, (value) => Math.abs(value));
  abs.sort((a, b) => a - b);
  const p90 = abs[Math.min(abs.length - 1, Math.floor(abs.length * 0.9))] || 1;

  const sortedCounts = Array.from(neighborCount);
  sortedCounts.sort((a, b) => a - b);
  const mid = sortedCounts.length >> 1;
  const median =
    sortedCounts.length % 2 === 1
      ? sortedCounts[mid]
      : (sortedCounts[mid - 1] + sortedCounts[mid]) * 0.5;
  const thinDenom = 0.55 * median;

  const shade = new Float32Array(DOT_COUNT * 2);
  for (let i = 0; i < DOT_COUNT; i++) {
    let ridge = raw[i] / p90;
    if (ridge > 1) ridge = 1;
    else if (ridge < -1) ridge = -1;
    let thin = thinDenom > 0 ? 1 - neighborCount[i] / thinDenom : 1;
    if (thin < 0) thin = 0;
    else if (thin > 1) thin = 1;
    shade[i * 2] = ridge;
    shade[i * 2 + 1] = thin;
  }
  return shade;
}

function writeDot(model, normals, parts, index, x, y, z, nx, ny, nz, part) {
  const o = index * 3;
  const len = Math.hypot(nx, ny, nz) || 1;
  model[o] = x;
  model[o + 1] = y;
  model[o + 2] = z;
  normals[o] = nx / len;
  normals[o + 1] = ny / len;
  normals[o + 2] = nz / len;
  parts[index] = part;
}

function pushVisor(model, normals, parts, cursor, rng, front, wrap) {
  const lensZ = (x) => front - wrap * x * x;
  const jitter = (amount) => (rng() - 0.5) * 2 * amount;
  let index = cursor;

  for (let i = 0; i < FRAME_TOP; i++) {
    const x = -VISOR_W + rng() * VISOR_W * 2;
    const y = topEdge(x) - rng() ** 2 * 0.016;
    const z = lensZ(x) + 0.004;
    const n = visorNormal(wrap, x);
    writeDot(model, normals, parts, index++, x + jitter(0.001), y, z + jitter(0.001), n[0], n[1], n[2], 3);
  }

  for (let i = 0; i < FRAME_LOWER; i++) {
    const x = -VISOR_W + rng() * VISOR_W * 2;
    const y = lowerEdge(x) + jitter(0.0025);
    const z = lensZ(x) + 0.002;
    const n = visorNormal(wrap, x);
    writeDot(model, normals, parts, index++, x, y, z + jitter(0.001), n[0], n[1], n[2], 3);
  }

  for (const side of [-1, 1]) {
    const xEdge = side * VISOR_W;
    const y0 = lowerEdge(xEdge);
    const y1 = topEdge(xEdge);
    const zEdge = lensZ(xEdge);
    const n = visorNormal(wrap, xEdge);
    for (let i = 0; i < FRAME_ENDS; i++) {
      const y = y0 + rng() * (y1 - y0);
      writeDot(
        model,
        normals,
        parts,
        index++,
        xEdge + jitter(0.003),
        y,
        zEdge + jitter(0.002),
        n[0],
        n[1],
        n[2],
        3,
      );
    }
  }

  for (let i = 0; i < LENS_COUNT; i++) {
    const x = -VISOR_W + rng() * VISOR_W * 2;
    const y = lowerEdge(x) + rng() * (topEdge(x) - lowerEdge(x));
    const z = lensZ(x) + jitter(0.0015);
    const n = visorNormal(wrap, x);
    writeDot(model, normals, parts, index++, x, y, z, n[0], n[1], n[2], 4);
  }

  for (const side of [-1, 1]) {
    const x0 = side * VISOR_W;
    const y0 = topEdge(x0) - 0.008;
    const z0 = lensZ(x0);
    for (let i = 0; i < ARM_COUNT; i++) {
      const t = rng();
      const x = x0 + side * 0.03 * t + jitter(0.002);
      const y = y0 + jitter(0.004);
      const z = z0 - 0.15 * t + jitter(0.002);
      const n = visorNormal(wrap, x);
      writeDot(model, normals, parts, index++, x, y, z, n[0], n[1], n[2], 3);
    }
  }

  return index;
}

function clamp01(value) {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

// Keep Noa's hair, and widen the cheeks, soften the jaw, and shorten the chin
// so the smooth face reads as a rounder oval.
function reshapeFace(geometry) {
  const position = geometry.getAttribute("position");
  const arr = position.array;
  for (let i = 0; i < position.count; i++) {
    const x = arr[i * 3];
    const y = arr[i * 3 + 1];
    const z = arr[i * 3 + 2];
    const dx = x / 0.22;
    const dy = (y - 0.32) / 0.3;
    const dz = (z - 0.3) / 0.2;
    let influence = Math.exp(-(dx * dx + dy * dy + dz * dz) * 0.55);
    influence *= clamp01((0.6 - y) / 0.08);
    influence *= clamp01((0.28 - Math.abs(x)) / 0.06);
    const t = clamp01((y - 0.08) / (0.52 - 0.08));
    const cheek = Math.exp(-(((t - 0.4) / 0.2) ** 2));
    const low = Math.exp(-(((t - 0.08) / 0.14) ** 2));
    const widen = 0.34 * cheek + 0.3 * low;
    const lift = Math.max(0, 0.55 - t) ** 1.3;
    arr[i * 3] = x * (1 + widen * influence);
    arr[i * 3 + 1] = y + influence * (0.07 * lift);
    arr[i * 3 + 2] = z + influence * (0.02 * cheek - 0.012 * low);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

export async function buildCloud(mesh) {
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry.clone();
  geometry.applyMatrix4(mesh.matrixWorld);
  reshapeFace(geometry);

  const rng = mulberry32(0x4e6f6121);
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(geometry));
  sampler.setRandomGenerator(rng);
  sampler.build();

  const candidatePos = new Float32Array(CANDIDATES * 3);
  const candidateNor = new Float32Array(CANDIDATES * 3);
  const leaf = new Uint8Array(CANDIDATES);
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i < CANDIDATES; i++) {
    sampler.sample(point, normal);
    const x = point.x;
    const y = point.y;
    const z = point.z;
    let nx = normal.x;
    let ny = normal.y;
    let nz = normal.z;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-8) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = 0;
      ny = 0;
      nz = 1;
    }
    const o = i * 3;
    candidatePos[o] = x;
    candidatePos[o + 1] = y;
    candidatePos[o + 2] = z;
    candidateNor[o] = nx;
    candidateNor[o + 1] = ny;
    candidateNor[o + 2] = nz;
    leaf[i] = isLeaf(x, y, z) ? 1 : 0;
  }

  await yieldThread();

  let leafCount = 0;
  let otherCount = 0;
  for (let i = 0; i < CANDIDATES; i++) {
    if (leaf[i]) leafCount++;
    else otherCount++;
  }
  const leafIdx = new Int32Array(leafCount);
  const otherIdx = new Int32Array(otherCount);
  let leafCursor = 0;
  let otherCursor = 0;
  for (let i = 0; i < CANDIDATES; i++) {
    if (leaf[i]) leafIdx[leafCursor++] = i;
    else otherIdx[otherCursor++] = i;
  }

  let leafKeep = Math.floor(leafIdx.length * 0.6);
  if (leafKeep + VISOR_COUNT > DOT_COUNT) leafKeep = DOT_COUNT - VISOR_COUNT;
  const bustNeeded = DOT_COUNT - VISOR_COUNT - leafKeep;

  const voxelCounts = new Map();
  for (let k = 0; k < otherIdx.length; k++) {
    const i = otherIdx[k];
    const key = cellOf(candidatePos[i * 3], candidatePos[i * 3 + 1], candidatePos[i * 3 + 2], VOXEL);
    voxelCounts.set(key, (voxelCounts.get(key) || 0) + 1);
  }
  const countValues = Float64Array.from(voxelCounts.values());
  let maxCount = 1;
  for (let i = 0; i < countValues.length; i++) {
    if (countValues[i] > maxCount) maxCount = countValues[i];
  }
  const target = 1.8 * bustNeeded;
  let cap = maxCount;
  if (bustNeeded > 0 && countValues.length && sumCapped(countValues, maxCount) >= target) {
    let lo = 1;
    let hi = maxCount;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sumCapped(countValues, mid) >= target) hi = mid;
      else lo = mid + 1;
    }
    cap = lo;
  }

  const kept = [];
  const seen = new Map();
  for (let k = 0; k < otherIdx.length; k++) {
    const i = otherIdx[k];
    const key = cellOf(candidatePos[i * 3], candidatePos[i * 3 + 1], candidatePos[i * 3 + 2], VOXEL);
    const used = seen.get(key) || 0;
    if (used < cap) {
      kept.push(i);
      seen.set(key, used + 1);
    }
  }
  shuffle(kept, rng);
  const bustIdx = kept.slice(0, bustNeeded);
  if (bustIdx.length < bustNeeded) {
    const chosen = new Set(bustIdx);
    for (let k = 0; k < otherIdx.length && bustIdx.length < bustNeeded; k++) {
      const i = otherIdx[k];
      if (!chosen.has(i)) bustIdx.push(i);
    }
  }
  if (bustIdx.length + leafKeep + VISOR_COUNT !== DOT_COUNT) {
    throw new Error("dot count");
  }

  await yieldThread();

  const model = new Float32Array(DOT_COUNT * 3);
  const normals = new Float32Array(DOT_COUNT * 3);
  const parts = new Float32Array(DOT_COUNT);
  let cursor = 0;

  for (let k = 0; k < bustIdx.length; k++) {
    const i = bustIdx[k];
    writeDot(
      model,
      normals,
      parts,
      cursor++,
      candidatePos[i * 3],
      candidatePos[i * 3 + 1],
      candidatePos[i * 3 + 2],
      candidateNor[i * 3],
      candidateNor[i * 3 + 1],
      candidateNor[i * 3 + 2],
      0,
    );
  }
  for (let k = 0; k < leafKeep; k++) {
    const i = leafIdx[k];
    writeDot(
      model,
      normals,
      parts,
      cursor++,
      candidatePos[i * 3],
      candidatePos[i * 3 + 1],
      candidatePos[i * 3 + 2],
      candidateNor[i * 3],
      candidateNor[i * 3 + 1],
      candidateNor[i * 3 + 2],
      2,
    );
  }

  const face = buildFaceMap(candidatePos, candidateNor, CANDIDATES);
  const { front, wrap } = fitVisor(face);
  cursor = pushVisor(model, normals, parts, cursor, rng, front, wrap);
  if (cursor !== DOT_COUNT) throw new Error("dot count");

  const shade = await shadeDots(model, normals, parts, candidatePos);

  const position = new Float32Array(DOT_COUNT * 3);
  const aRand = new Float32Array(DOT_COUNT);
  let glintMin = Infinity;
  let glintMax = -Infinity;
  for (let i = 0; i < DOT_COUNT; i++) {
    const x = model[i * 3] * 2.8;
    const y = model[i * 3 + 1] * 2.8 - 0.68;
    const z = model[i * 3 + 2] * 2.8;
    position[i * 3] = x;
    position[i * 3 + 1] = y;
    position[i * 3 + 2] = z;
    aRand[i] = rng();
    if (parts[i] > 1) {
      if (x < glintMin) glintMin = x;
      if (x > glintMax) glintMax = x;
    }
  }
  if (!Number.isFinite(glintMin) || !Number.isFinite(glintMax)) {
    glintMin = -0.8;
    glintMax = 0.9;
  }

  return {
    position,
    normal: normals,
    aRand,
    aShade: shade,
    aPart: parts,
    glintMin,
    glintMax,
    count: DOT_COUNT,
    front,
    wrap,
    leafKeep,
  };
}
