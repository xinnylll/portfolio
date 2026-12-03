// Sampler used only to bake src/assets/portrait.bin.
// Regenerate with: node scripts/bake-portrait.mjs
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

export const DOT_COUNT = 66000;
const EDGE_EXTRA = 48000;
const CANDIDATES = DOT_COUNT * 5;
const VOXEL = 0.022;
const NEIGHBOR_R = 0.03;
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

async function shadeDots(model, normals, candidatePos, count) {
  const half = CANDIDATES >> 1;
  const grid = buildHash(candidatePos, half, NEIGHBOR_R);
  const raw = new Float32Array(count);
  const neighborCount = new Int32Array(count);
  const r2 = NEIGHBOR_R * NEIGHBOR_R;

  for (let i = 0; i < count; i++) {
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

  const shade = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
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

function pickSpread(indices, needed, cell, pos, rng) {
  if (needed <= 0 || indices.length === 0) return [];
  const buckets = new Map();
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const key = cellOf(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], cell);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(i);
  }
  const keys = Array.from(buckets.keys());
  shuffle(keys, rng);
  const picked = [];
  let pass = 0;
  while (picked.length < needed) {
    let added = false;
    for (let k = 0; k < keys.length && picked.length < needed; k++) {
      const bucket = buckets.get(keys[k]);
      if (pass < bucket.length) {
        picked.push(bucket[pass]);
        added = true;
      }
    }
    if (!added) break;
    pass++;
  }
  return picked;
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

export async function buildCloud(mesh) {
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry.clone();
  geometry.applyMatrix4(mesh.matrixWorld);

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

  const leafKeep = Math.min(DOT_COUNT, Math.floor(leafIdx.length * 0.6));
  const bustNeeded = DOT_COUNT - leafKeep;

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
  if (bustIdx.length + leafKeep !== DOT_COUNT) {
    throw new Error("dot count");
  }

  const chosenBust = new Set(bustIdx);
  const bin = 0.018;
  const outerX = new Map();
  const outerY = new Map();
  const spare = [];
  for (let k = 0; k < otherIdx.length; k++) {
    const i = otherIdx[k];
    if (chosenBust.has(i)) continue;
    const x = candidatePos[i * 3];
    const y = candidatePos[i * 3 + 1];
    const yb = Math.floor(y / bin);
    const xb = Math.floor(x / bin);
    const ax = Math.abs(x);
    const px = outerX.get(yb);
    if (px === undefined || ax > px) outerX.set(yb, ax);
    const py = outerY.get(xb);
    if (py === undefined || y > py) outerY.set(xb, y);
    spare.push(i);
  }
  const edgePool = [];
  for (let k = 0; k < spare.length; k++) {
    const i = spare[k];
    const x = candidatePos[i * 3];
    const y = candidatePos[i * 3 + 1];
    const ax = Math.abs(x);
    const side = outerX.get(Math.floor(y / bin)) || 0;
    const top = outerY.get(Math.floor(x / bin)) || 0;
    if ((side > 0.05 && ax > side * 0.84) || (top > 0.15 && y > top - 0.035)) edgePool.push(i);
  }
  const edgeIdx = pickSpread(edgePool, EDGE_EXTRA, 0.012, candidatePos, rng);
  const total = DOT_COUNT + edgeIdx.length;

  await yieldThread();

  const model = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const parts = new Float32Array(total);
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

  for (let k = 0; k < edgeIdx.length; k++) {
    const i = edgeIdx[k];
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

  if (cursor !== total) throw new Error("dot count");

  const shade = await shadeDots(model, normals, candidatePos, total);

  const position = new Float32Array(total * 3);
  const aRand = new Float32Array(total);
  let glintMin = Infinity;
  let glintMax = -Infinity;
  for (let i = 0; i < total; i++) {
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
    count: total,
    leafKeep,
  };
}
