// crateviews.js — the Time Crates in 3D (src/crates.js is the pure state; DESIGN.md "Modes and UI" → Time Trial extras).
//
// Every crate of the race is one instance of ONE InstancedMesh (1 draw call for all ~15–19, no lights, no shadows):
// a chunky wooden crate with a blue clock face on every side (a procedural canvas texture — no image asset), floating
// a little over the road and bobbing/turning slowly. A smashed one swells and shrinks away in 0.3 s (main.js adds the
// splinter + sparkle bursts and the freeze callout). Geometry, material and texture are built once and reused by
// every race (leakcheck stays flat).
//
//   const CV = createCrateViews({ scene });
//   CV.attach(race)   // race.crates set → build; none → nothing shown
//   CV.update(dt)     // bob + turn, pop the smashed ones
//   CV.detach()
import * as THREE from 'three';
import { CRATE } from './crates.js';

let shared = null;
function crateTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  // planks
  g.fillStyle = '#d98a3a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#cf7f30' : '#e09444'; g.fillRect(0, i * S / 5, S, S / 5 - 3); }
  g.fillStyle = 'rgba(90,45,10,.35)'; for (let i = 1; i < 5; i++) g.fillRect(0, i * S / 5 - 3, S, 3);
  // diagonal brace
  g.save(); g.translate(S / 2, S / 2); g.rotate(Math.PI / 4); g.fillStyle = '#b86a24'; g.fillRect(-S * 0.75, -16, S * 1.5, 32); g.restore();
  // frame
  g.lineWidth = 22; g.strokeStyle = '#7a4214'; g.strokeRect(11, 11, S - 22, S - 22);
  g.lineWidth = 5; g.strokeStyle = '#f0b060'; g.strokeRect(25, 25, S - 50, S - 50);
  // clock face
  g.beginPath(); g.arc(S / 2, S / 2, 64, 0, Math.PI * 2); g.fillStyle = '#eaf8ff'; g.fill();
  g.lineWidth = 14; g.strokeStyle = '#2f8fe0'; g.stroke();
  g.fillStyle = '#163a6a';
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.arc(S / 2 + Math.sin(a) * 46, S / 2 - Math.cos(a) * 46, i % 3 ? 3.5 : 6, 0, Math.PI * 2); g.fill(); }
  g.lineCap = 'round'; g.strokeStyle = '#163a6a';
  g.lineWidth = 11; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2, S / 2 - 38); g.stroke();
  g.lineWidth = 9; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + 28, S / 2 + 14); g.stroke();
  g.beginPath(); g.arc(S / 2, S / 2, 8, 0, Math.PI * 2); g.fillStyle = '#ff4f8a'; g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function build() {
  if (shared) return shared;
  const geo = new THREE.BoxGeometry(CRATE.SIZE, CRATE.SIZE, CRATE.SIZE);
  const tex = crateTexture();
  const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0x3a2410, emissiveIntensity: 0.6 });
  shared = { geo, mat, tex };
  return shared;
}

export function createCrateViews({ scene }) {
  let mesh = null, C = null, t = 0, pops = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  function detach() {
    if (mesh) { scene.remove(mesh); mesh.dispose(); }      // InstancedMesh.dispose frees its instance buffers (shared geo/mat stay)
    mesh = null; C = null; pops = [];
  }
  return {
    attach(race) {
      detach();
      C = race?.crates || null;
      if (!C || !C.list.length) { C = null; return; }
      const S = build();
      mesh = new THREE.InstancedMesh(S.geo, S.mat, C.list.length);
      mesh.name = 'time-crates'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
      pops = C.list.map(() => -1);
      scene.add(mesh);
      this.update(0);
    },
    update(dt) {
      if (!C || !mesh) return;
      t += dt;
      for (const e of C.list) {
        const ph = e.i * 1.37;
        let sc = 1;
        if (C.got[e.i]) {
          if (pops[e.i] < 0) pops[e.i] = 0;
          pops[e.i] += dt;
          const u = pops[e.i] / 0.3;
          sc = u >= 1 ? 0 : u < 0.35 ? 1 + u * 1.2 : 1.42 * (1 - (u - 0.35) / 0.65);
        }
        p.set(e.x, e.y + CRATE.SIZE / 2 + CRATE.LIFT + Math.sin(t * 2 + ph) * 0.12, e.z);
        q.setFromAxisAngle(Y, (e.yaw || 0) + Math.sin(t * 0.9 + ph) * 0.35);
        s.setScalar(Math.max(0, sc));
        mesh.setMatrixAt(e.i, m4.compose(p, q, s));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    detach,
    get mesh() { return mesh; },
  };
}
