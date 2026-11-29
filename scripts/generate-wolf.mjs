/**
 * Generates the stylized low-poly "snow wolf" model procedurally and writes a Draco-compressed GLB.
 * Original geometry authored in this script — no third-party model, so no attribution is required.
 *
 *   node scripts/generate-wolf.mjs  → public/models/snow-wolf.glb
 *
 * Node layout (used by the runtime for idle animation and the breath-mist emitter):
 *   SnowWolf ─┬─ Body   (torso, neck, legs)
 *             ├─ Head ── Snout (empty marker at the nose tip, +X forward)
 *             └─ Tail
 * Materials are named Fur / FurDark / Eyes / Nose so the runtime can swap in its own shading.
 */
import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/models/snow-wolf.glb');

// ---------- tiny vector helpers ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;

/** Mesh accumulator: positions + indices. */
class Builder {
  positions = [];
  indices = [];
  vert(p) {
    this.positions.push(...p);
    return this.positions.length / 3 - 1;
  }
  /**
   * Lofts a low-poly tube through a path of cross-sections.
   * Each section: { p: [x,y,z], rx, ry } — rx/ry are the half-extents of the elliptical ring.
   */
  tube(sections, sides = 6, { jitter = 0.08, twist = 0 } = {}) {
    const rings = [];
    sections.forEach((s, i) => {
      const prev = sections[Math.max(0, i - 1)].p;
      const next = sections[Math.min(sections.length - 1, i + 1)].p;
      const t = norm(sub(next, prev));
      const ref = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const u = norm(cross(t, ref));
      const v = norm(cross(u, t));
      const ring = [];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2 + twist + Math.PI / sides;
        const j = 1 + rand() * jitter;
        ring.push(this.vert(add(s.p, add(mul(u, Math.cos(a) * s.rx * j), mul(v, Math.sin(a) * s.ry * j)))));
      }
      rings.push(ring);
    });
    for (let r = 0; r < rings.length - 1; r++) {
      for (let k = 0; k < sides; k++) {
        const a = rings[r][k];
        const b = rings[r][(k + 1) % sides];
        const c = rings[r + 1][k];
        const d = rings[r + 1][(k + 1) % sides];
        this.indices.push(a, c, b, b, c, d);
      }
    }
    // Caps (fan to centre).
    const first = this.vert(sections[0].p);
    const last = this.vert(sections[sections.length - 1].p);
    for (let k = 0; k < sides; k++) {
      this.indices.push(first, rings[0][k], rings[0][(k + 1) % sides]);
      const L = rings[rings.length - 1];
      this.indices.push(last, L[(k + 1) % sides], L[k]);
    }
    return this;
  }
}

const S = (x, y, z, rx, ry) => ({ p: [x, y, z], rx, ry: ry ?? rx });

// ---------- Body: torso, chest ruff, neck, legs ----------
const body = new Builder();
body.tube(
  [
    S(-0.68, 0.8, 0, 0.07, 0.09),
    S(-0.58, 0.82, 0, 0.18, 0.2),
    S(-0.3, 0.8, 0, 0.2, 0.21),
    S(0.05, 0.82, 0, 0.21, 0.25),
    S(0.34, 0.86, 0, 0.22, 0.3),
    S(0.5, 0.9, 0, 0.16, 0.24),
  ],
  7,
);
// Chest ruff — the shaggy mane that sells "wolf" in silhouette.
body.tube([S(0.3, 0.8, 0, 0.17, 0.22), S(0.48, 0.86, 0, 0.25, 0.34), S(0.6, 0.98, 0, 0.19, 0.25), S(0.66, 1.06, 0, 0.08, 0.1)], 8, {
  jitter: 0.22,
});
body.tube([S(0.44, 0.96, 0, 0.14, 0.17), S(0.55, 1.06, 0, 0.13, 0.15), S(0.64, 1.13, 0, 0.11, 0.12)], 6);
// Front legs (straight, slightly forward).
for (const z of [0.11, -0.11]) {
  body.tube(
    [
      S(0.36, 0.8, z, 0.085, 0.08),
      S(0.38, 0.5, z, 0.055),
      S(0.37, 0.16, z, 0.038),
      S(0.39, 0.06, z, 0.04),
      S(0.44, 0.025, z, 0.045, 0.028),
    ],
    5,
  );
}
// Hind legs with a hock joint.
for (const z of [0.12, -0.12]) {
  body.tube(
    [
      S(-0.48, 0.8, z, 0.11, 0.12),
      S(-0.4, 0.52, z, 0.075),
      S(-0.52, 0.26, z, 0.042),
      S(-0.49, 0.07, z, 0.04),
      S(-0.44, 0.025, z, 0.046, 0.028),
    ],
    5,
  );
}

// ---------- Head (local to pivot at the top of the neck) ----------
const HP = [0.62, 1.12, 0];
const L = (x, y, z) => [x - HP[0], y - HP[1], z - HP[2]];
const SL = (x, y, z, rx, ry) => ({ p: L(x, y, z), rx, ry: ry ?? rx });
const head = new Builder();
head.tube([SL(0.55, 1.13, 0, 0.11, 0.11), SL(0.66, 1.16, 0, 0.14, 0.13), SL(0.78, 1.16, 0, 0.12, 0.1), SL(0.84, 1.13, 0, 0.08, 0.075)], 7);
head.tube([SL(0.82, 1.13, 0, 0.075, 0.07), SL(0.94, 1.1, 0, 0.055, 0.05), SL(1.03, 1.075, 0, 0.035, 0.032)], 6);
// Cheek fluff.
for (const z of [0.09, -0.09])
  head.tube([SL(0.64, 1.1, z, 0.06, 0.07), SL(0.72, 1.06, z * 1.25, 0.05, 0.05), SL(0.78, 1.02, z * 1.1, 0.01)], 4, { jitter: 0.2 });
// Ears.
for (const z of [0.075, -0.075])
  head.tube([SL(0.67, 1.23, z, 0.05, 0.035), SL(0.645, 1.32, z * 1.15, 0.03, 0.02), SL(0.63, 1.41, z * 1.25, 0.004)], 4, { jitter: 0 });
const nose = new Builder().tube([SL(1.02, 1.08, 0, 0.026, 0.022), SL(1.045, 1.078, 0, 0.022, 0.018), SL(1.055, 1.075, 0, 0.006)], 5, {
  jitter: 0,
});
const eyes = new Builder();
for (const z of [0.068, -0.068])
  eyes.tube([SL(0.8, 1.175, z, 0.004), SL(0.815, 1.18, z * 1.03, 0.017, 0.011), SL(0.83, 1.183, z * 1.04, 0.004)], 5, { jitter: 0 });

// ---------- Tail (local to pivot at the rump) ----------
const TP = [-0.64, 0.82, 0];
const tail = new Builder().tube(
  [S(0, 0, 0, 0.05), S(-0.16, -0.06, 0, 0.08, 0.09), S(-0.32, -0.2, 0, 0.09, 0.1), S(-0.42, -0.38, 0, 0.07), S(-0.45, -0.5, 0, 0.012)],
  6,
  { jitter: 0.18 },
);

// ---------- Assemble glTF ----------
const doc = new Document();
doc.createBuffer();
const mats = {
  Fur: doc.createMaterial('Fur').setBaseColorFactor([0.86, 0.9, 0.95, 1]).setRoughnessFactor(0.7),
  FurDark: doc.createMaterial('FurDark').setBaseColorFactor([0.55, 0.61, 0.7, 1]).setRoughnessFactor(0.8),
  Eyes: doc.createMaterial('Eyes').setBaseColorFactor([0.6, 0.97, 1, 1]).setEmissiveFactor([0.35, 0.9, 1]),
  Nose: doc.createMaterial('Nose').setBaseColorFactor([0.08, 0.1, 0.15, 1]).setRoughnessFactor(0.5),
};

function primitive(b, material) {
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(b.positions));
  const idx = doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(b.indices));
  return doc.createPrimitive().setAttribute('POSITION', pos).setIndices(idx).setMaterial(material);
}

const bodyMesh = doc.createMesh('BodyMesh').addPrimitive(primitive(body, mats.Fur));
const headMesh = doc
  .createMesh('HeadMesh')
  .addPrimitive(primitive(head, mats.Fur))
  .addPrimitive(primitive(nose, mats.Nose))
  .addPrimitive(primitive(eyes, mats.Eyes));
const tailMesh = doc.createMesh('TailMesh').addPrimitive(primitive(tail, mats.FurDark));

const snout = doc.createNode('Snout').setTranslation(L(1.06, 1.06, 0));
const nodes = [
  doc.createNode('Body').setMesh(bodyMesh),
  doc.createNode('Head').setMesh(headMesh).setTranslation(HP).addChild(snout),
  doc.createNode('Tail').setMesh(tailMesh).setTranslation(TP),
];
const wolf = doc.createNode('SnowWolf');
nodes.forEach((n) => wolf.addChild(n));
doc.createScene('Scene').addChild(wolf);
doc.getRoot().getAsset().generator = 'snow-wolf procedural generator (original work, CC0)';

const io = new NodeIO()
  .registerExtensions([KHRDracoMeshCompression])
  .registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
await doc.transform(draco({ method: 'edgebreaker', encodeSpeed: 0, quantizePosition: 14 }));

mkdirSync(dirname(out), { recursive: true });
await io.write(out, doc);
const triangles = [body, head, nose, eyes, tail].reduce((n, b) => n + b.indices.length / 3, 0);
console.log(`Wrote ${out} — ${(statSync(out).size / 1024).toFixed(1)} KB, ${triangles} triangles`);
