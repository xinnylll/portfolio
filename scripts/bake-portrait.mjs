import { readFileSync, writeFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildCloud } from "../src/cloud.js";
import { assertFloat16, decodePortrait, encodePortrait } from "../src/portrait.js";

const glbUrl = new URL("../src/assets/portrait.glb", import.meta.url);
const outUrl = new URL("../src/assets/portrait.bin", import.meta.url);
const glb = readFileSync(glbUrl);
const arrayBuffer = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);

const started = performance.now();
const gltf = await new GLTFLoader().parseAsync(arrayBuffer, "");
let mesh = null;
gltf.scene.traverse((object) => {
  if (!mesh && object.isMesh) mesh = object;
});
if (!mesh) throw new Error("mesh");
const parsed = performance.now();
const cloud = await buildCloud(mesh);
const sampled = performance.now();
if (cloud.count < 66000) throw new Error("count");

assertFloat16();
const encoded = encodePortrait(cloud);
const decoded = decodePortrait(encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength));

let positionError = 0;
for (let i = 0; i < cloud.position.length; i++) {
  const error = Math.abs(decoded.position[i] - cloud.position[i]);
  if (error > positionError) positionError = error;
}
let normalError = 0;
for (let i = 0; i < cloud.normal.length; i++) {
  const error = Math.abs(decoded.normal[i] - cloud.normal[i]);
  if (error > normalError) normalError = error;
}
let shadeError = 0;
for (let i = 0; i < cloud.aShade.length; i++) {
  const error = Math.abs(decoded.aShade[i] - cloud.aShade[i]);
  if (error > shadeError) shadeError = error;
}
for (let i = 0; i < cloud.count; i++) {
  if (decoded.aRand[i] !== cloud.aRand[i]) throw new Error(`rand ${i}`);
  if (decoded.aPart[i] !== cloud.aPart[i]) throw new Error(`part ${i}`);
}
const glint32 = new Float32Array([cloud.glintMin, cloud.glintMax]);
if (decoded.glintMin !== glint32[0] || decoded.glintMax !== glint32[1]) {
  throw new Error("glint");
}
if (positionError > 0.01) throw new Error(`position error ${positionError}`);

writeFileSync(outUrl, encoded);
console.log(
  JSON.stringify({
    count: cloud.count,
    bytes: encoded.byteLength,
    positionError,
    normalError,
    shadeError,
    parseMs: Math.round(parsed - started),
    sampleMs: Math.round(sampled - parsed),
  }),
);
