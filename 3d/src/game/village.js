// Midgard Outpost — 3D village plaza with 4 interactable hubs
import * as THREE from 'three';
import {
  toonMat, glowMat, glowSprite, textSprite, groundRing, cobbleTexture, grassTexture, woodTexture,
  gradientMap, canvasTexture, glowTexture,
} from './toon.js';
import { createCharacter } from './character.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
const sph = (r, s = 10) => new THREE.SphereGeometry(r, s, Math.max(6, Math.floor(s * 0.75)));

function m(parent, geo, color, x = 0, y = 0, z = 0, opts = {}) {
  const { emissive = 0, glow = 0, rot = null, scale = null, map = null, transparent = false, opacity = 1, mat = null } = opts;
  let mat2 = mat;
  if (!mat2) {
    if (glow) mat2 = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity });
    else mat2 = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), emissive: emissive || 0x000000, emissiveIntensity: emissive ? 1 : 0, map: map || null, transparent, opacity });
  }
  const mesh = new THREE.Mesh(geo, mat2);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) { if (Array.isArray(scale)) mesh.scale.set(scale[0], scale[1], scale[2]); else mesh.scale.setScalar(scale); }
  parent.add(mesh);
  return mesh;
}

export function createVillageScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1024);
  scene.fog = new THREE.FogExp2(0x121736, 0.0075);

  const updaters = [];

  // ---- lights ----
  const hemi = new THREE.HemisphereLight(0x9db4ff, 0x35304a, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6c8, 2.0);
  sun.position.set(-14, 26, 12);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8a7bff, 1.0);
  rim.position.set(12, 10, -20);
  scene.add(rim);

  // ---- sky dome ----
  const skyGeo = new THREE.SphereGeometry(150, 24, 14);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x0a0e28) },
      mid: { value: new THREE.Color(0x2b2360) },
      bot: { value: new THREE.Color(0xff8a6a) },
      offset: { value: 12 }, exponent: { value: 0.72 },
    },
    vertexShader: `varying vec3 vWorldPosition; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWorldPosition = wp.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform float offset; uniform float exponent; varying vec3 vWorldPosition;
      void main(){ float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y; float t = clamp(pow(max(h,0.0), exponent), 0.0, 1.0); vec3 c = mix(mix(bot, mid, smoothstep(0.0,0.35,t)), top, smoothstep(0.25,0.85,t)); gl_FragColor = vec4(c,1.0); }`,
    side: THREE.BackSide, depthWrite: false,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // stars
  {
    const N = 420; const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const th = Math.random() * Math.PI * 2; const ph = Math.acos(Math.random() * 0.9 + 0.05);
      const r = 135;
      pos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      pos[i * 3 + 1] = Math.abs(Math.cos(ph)) * r * 0.85 + 8;
      pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.85, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false }));
    scene.add(stars);
  }
  // eclipse moon
  {
    const moon = new THREE.Group();
    moon.position.set(-38, 48, -110);
    const disc = new THREE.Mesh(sph(9, 20), new THREE.MeshBasicMaterial({ color: 0x0a0a14, toneMapped: false }));
    moon.add(disc);
    const halo = glowSprite(moon, 0xff6a5a, 46, 0, 0, -2, 0.55);
    const halo2 = glowSprite(moon, 0xffd0a0, 28, 0, 0, -1, 0.5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.45, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffb07a, toneMapped: false }));
    moon.add(ring);
    scene.add(moon);
  }
  // aurora ribbons
  {
    const auroraMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.PlaneGeometry(110, 18, 24, 1);
      const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setZ(k, Math.sin(x * 0.08 + i) * 6); }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, auroraMat([0x3ff0c0, 0x6a8cff, 0xb06bff][i]));
      mesh.position.set(0, 62 + i * 7, -105 - i * 8);
      mesh.rotation.x = -0.18;
      scene.add(mesh);
    }
  }

  // ---- ground ----
  {
    const grassTex = grassTexture(); grassTex.repeat.set(40, 40);
    const groundMat = new THREE.MeshToonMaterial({ color: 0x3a5a48, map: grassTex, gradientMap: gradientMap() });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(140, 40), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.26;
    scene.add(ground);

    const cobble = cobbleTexture(); cobble.repeat.set(4, 4);
    const plazaTopMat = new THREE.MeshToonMaterial({ color: 0x9aa6c4, map: cobble, gradientMap: gradientMap() });
    const plazaSideMat = new THREE.MeshToonMaterial({ color: 0x4a5268, gradientMap: gradientMap() });
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.8, 0.5, 48), [plazaSideMat, plazaTopMat, plazaSideMat]);
    plaza.position.y = -0.05;
    scene.add(plaza);

    // outer step ring
    const stepMat = new THREE.MeshToonMaterial({ color: 0x5c6480, gradientMap: gradientMap() });
    const step = new THREE.Mesh(new THREE.CylinderGeometry(14.3, 14.8, 0.22, 48), stepMat);
    step.position.y = -0.12; scene.add(step);

    // brass trim ring
    const trim = new THREE.Mesh(new THREE.TorusGeometry(13.25, 0.12, 6, 64), new THREE.MeshToonMaterial({ color: 0xd9b25a, gradientMap: gradientMap(), emissive: 0x4a3410 }));
    trim.rotation.x = Math.PI / 2; trim.position.y = 0.21; scene.add(trim);

    // center rune circle (rotating)
    const runeTex = canvasTexture(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(120,230,255,0.95)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, 235, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, 180, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(w / 2, h / 2, 90, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.save(); ctx.translate(w / 2 + Math.cos(a) * 207, h / 2 + Math.sin(a) * 207); ctx.rotate(a + Math.PI / 2);
        ctx.font = 'bold 30px serif'; ctx.fillStyle = 'rgba(150,240,255,0.95)'; ctx.textAlign = 'center'; ctx.fillText('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'[i], 0, 10);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(150,240,255,0.8)'; ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * 180, h / 2 + Math.sin(a) * 180);
        ctx.lineTo(w / 2 + Math.cos(a + 2.09) * 180, h / 2 + Math.sin(a + 2.09) * 180);
        ctx.stroke();
      }
    });
    runeTex.wrapS = runeTex.wrapT = THREE.ClampToEdgeWrapping;
    const runeMesh = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    runeMesh.rotation.x = -Math.PI / 2; runeMesh.position.y = 0.035;
    scene.add(runeMesh);
    updaters.push((dt, t) => { runeMesh.rotation.z = t * 0.25; });
  }

  // ---- plaza rim stones / lanterns ----
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * 13.6, z = Math.sin(a) * 13.6;
    m(scene, box(1.5, 0.55, 0.7), 0x5f6884, x, 0.05, z, { rot: [0, -a + Math.PI / 2, 0] });
  }
  const lanternPositions = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    const x = Math.cos(a) * 11.6, z = Math.sin(a) * 11.6;
    if (Math.abs(Math.atan2(z, x)) < 0.45) continue; // keep dock path clear? (angle 0 is +x)
    const pole = new THREE.Group(); pole.position.set(x, 0, z); scene.add(pole);
    m(pole, cyl(0.09, 0.13, 3.6, 6), 0x3a3f55, 0, 1.8, 0);
    m(pole, box(0.9, 0.1, 0.1), 0x3a3f55, 0.32, 3.4, 0);
    m(pole, sph(0.24, 8), 0xffc46a, 0.68, 3.25, 0, { glow: 1 });
    const gs = glowSprite(pole, 0xffb04a, 2.6, 0.68, 3.25, 0, 0.6);
    lanternPositions.push(gs);
    m(pole, cone(0.3, 0.28, 6), 0x2a2e42, 0.68, 3.55, 0);
  }
  updaters.push((dt, t) => {
    for (let i = 0; i < lanternPositions.length; i++) lanternPositions[i].material.opacity = 0.5 + Math.sin(t * 5 + i * 1.7) * 0.12;
  });

  // ---- trees / rocks / mountains ----
  function tree(x, z, s = 1, snowy = false) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    m(g, cyl(0.28 * s, 0.4 * s, 2.2 * s, 6), 0x4a3526, 0, 1.1 * s, 0);
    const greens = snowy ? [0x2f5a52, 0x3a6e68, 0xb8d8e8] : [0x234a3a, 0x2c5f48, 0x39725a];
    m(g, cone(1.9 * s, 2.6 * s, 7), greens[0], 0, 3.0 * s, 0);
    m(g, cone(1.5 * s, 2.2 * s, 7), greens[1], 0, 4.4 * s, 0);
    m(g, cone(1.05 * s, 1.9 * s, 7), snowy ? greens[2] : greens[2], 0, 5.7 * s, 0);
    return g;
  }
  // trees ring outside plaza (avoid structure angles & dock corridor)
  const structureAngles = [
    Math.atan2(-5.4, -9.0), Math.atan2(-5.4, 9.0), Math.atan2(6.0, -9.0), Math.PI / 2 * 3, // west, east, SW... computed below simply skip via coords
  ];
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2; const r = 17 + rnd() * 22;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 6 && z < -10 && z > -48) continue; // dock & pier corridor
    if (Math.hypot(x + 9, z + 5.5) < 6 || Math.hypot(x - 9, z + 5.5) < 6 || Math.hypot(x + 9, z - 6) < 6) continue;
    if (Math.hypot(x - 22, z + 36) < 9) continue;
    tree(x, z, 0.8 + rnd() * 0.7, rnd() > 0.72);
  }
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2; const r = 15 + rnd() * 18;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 5 && z < -9) continue;
    m(scene, new THREE.DodecahedronGeometry(0.4 + rnd() * 0.8, 0), 0x565e78, x, 0.15, z, { rot: [rnd() * 3, rnd() * 3, rnd() * 3] });
  }
  // mountains
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.15;
    const r = 62 + (i % 3) * 9;
    const h = 26 + (i % 4) * 7;
    m(scene, cone(15 + (i % 3) * 4, h, 5), 0x1c2238, Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r, { rot: [0, i * 0.7, 0] });
    m(scene, cone(5.5, h * 0.28, 5), 0x4a557a, Math.cos(a) * r, h - 3, Math.sin(a) * r, { rot: [0, i * 0.7, 0] });
  }
  // Yggdrasil-like world tree silhouette (north-west horizon)
  {
    const wt = new THREE.Group(); wt.position.set(-34, 0, -44); scene.add(wt);
    m(wt, cyl(2.2, 3.6, 26, 10), 0x3d3128, 0, 13, 0);
    m(wt, cyl(1.2, 2.0, 8, 8), 0x3d3128, 3.5, 24, 0, { rot: [0, 0, -0.7] });
    m(wt, cyl(1.2, 2.0, 8, 8), 0x3d3128, -3.5, 24, 0, { rot: [0, 0, 0.7] });
    m(wt, sph(9, 12), 0x1f4a48, 0, 33, 0, { scale: [1.4, 0.75, 1.4] });
    m(wt, sph(6, 12), 0x2a6358, -5, 30, 2, { scale: [1.2, 0.7, 1.2] });
    m(wt, sph(6, 12), 0x2a6358, 6, 31, -2, { scale: [1.2, 0.7, 1.2] });
    glowSprite(wt, 0x7ff0d0, 30, 0, 32, 0, 0.35);
    updaters.push((dt, t) => { wt.children.forEach((c) => { if (c.isSprite) c.material.opacity = 0.28 + Math.sin(t * 0.8) * 0.08; }); });
  }

  // =========================================================================
  // Forge (대장간) — west-north
  // =========================================================================
  const forgePos = new THREE.Vector3(-9.0, 0, -5.5);
  {
    const g = new THREE.Group();
    g.position.copy(forgePos);
    g.rotation.y = Math.atan2(-forgePos.x, -forgePos.z); // face center
    scene.add(g);
    m(g, box(5.4, 0.5, 4.4), 0x59617c, 0, 0.25, 0);
    m(g, box(4.2, 2.9, 3.4), 0x3f4459, 0, 1.95, -0.3);
    // timber frame
    for (const x of [-2.1, 2.1]) {
      m(g, box(0.28, 3.1, 0.28), 0x4f3524, x, 1.9, 1.45);
    }
    m(g, box(4.6, 0.3, 0.3), 0x4f3524, 0, 3.38, 1.45);
    // roof
    m(g, box(3.2, 0.24, 4.6), 0x4a2f3a, -1.35, 4.05, -0.3, { rot: [0, 0, 0.62] });
    m(g, box(3.2, 0.24, 4.6), 0x4a2f3a, 1.35, 4.05, -0.3, { rot: [0, 0, -0.62] });
    // chimney
    m(g, box(0.9, 2.6, 0.9), 0x4a5068, -1.5, 4.6, -1.2);
    // furnace mouth (glowing)
    m(g, box(1.7, 1.55, 0.2), 0x1a1a26, 0.9, 1.45, 1.44);
    const fire = m(g, box(1.25, 1.15, 0.12), 0xff7a2a, 0.9, 1.42, 1.53, { glow: 1 });
    const fire2 = m(g, box(0.7, 0.62, 0.1), 0xffd24a, 0.9, 1.3, 1.58, { glow: 1 });
    const fireGlow = glowSprite(g, 0xff7a2a, 5.5, 0.9, 1.6, 1.7, 0.75);
    updaters.push((dt, t) => {
      const k = 0.8 + Math.sin(t * 9) * 0.14 + Math.sin(t * 23) * 0.06;
      fire.scale.y = k; fire2.scale.y = 0.9 + Math.sin(t * 13 + 1) * 0.15;
      fireGlow.material.opacity = 0.6 + Math.sin(t * 7) * 0.15;
    });
    // anvil in front
    m(g, box(0.95, 0.36, 0.5), 0x2c2f40, -1.5, 0.86, 2.15);
    m(g, box(0.5, 0.55, 0.42), 0x3a3e52, -1.5, 0.52, 2.15);
    m(g, cone(0.16, 0.5, 6), 0x2c2f40, -1.95, 0.9, 2.15, { rot: [0, 0, Math.PI / 2] });
    // weapon rack
    for (let i = 0; i < 3; i++) {
      m(g, box(0.1, 1.5, 0.08), 0xc8d4ee, -2.55 + i * 0.24, 1.35, 1.6, { rot: [0.15, 0, -0.08 + i * 0.08] });
      m(g, box(0.34, 0.08, 0.1), 0xd9a94a, -2.55 + i * 0.24, 0.68, 1.6);
    }
    m(g, box(1.0, 0.12, 0.14), 0x4f3524, -2.3, 0.7, 1.6);
    // sign
    m(g, box(0.12, 2.3, 0.12), 0x3a2a1e, 2.9, 1.6, 2.3);
    const signTex = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#2a1f1a'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d9a94a'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.font = '900 62px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffcf7a';
      ctx.fillText('🔨 대장간', w / 2, h / 2 + 2);
    });
    m(g, new THREE.PlaneGeometry(1.7, 0.85), 0xffffff, 2.9, 2.95, 2.38, { map: signTex, transparent: false });
    // embers
    const emberGeo = new THREE.BufferGeometry();
    const EN = 26; const ep = new Float32Array(EN * 3);
    for (let i = 0; i < EN; i++) { ep[i * 3] = 0.9 + (Math.random() - 0.5) * 1.2; ep[i * 3 + 1] = 2.2 + Math.random() * 3; ep[i * 3 + 2] = 1.8 + Math.random() * 0.6; }
    emberGeo.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xffa04a, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(embers);
    updaters.push((dt, t) => {
      const p = emberGeo.attributes.position;
      for (let i = 0; i < EN; i++) {
        p.array[i * 3 + 1] += dt * (0.5 + (i % 4) * 0.15);
        if (p.array[i * 3 + 1] > 5.6) p.array[i * 3 + 1] = 2.1;
      }
      p.needsUpdate = true;
    });
  }

  // =========================================================================
  // General store (잡화상점) — east-north
  // =========================================================================
  const shopPos = new THREE.Vector3(9.0, 0, -5.5);
  {
    const g = new THREE.Group();
    g.position.copy(shopPos);
    g.rotation.y = Math.atan2(-shopPos.x, -shopPos.z);
    scene.add(g);
    m(g, box(5.0, 0.4, 4.2), 0x59617c, 0, 0.2, 0);
    // floor & back shelves
    m(g, new THREE.PlaneGeometry(4.6, 3.6), 0x8a6a48, 0, 0.42, 0.2, { rot: [-Math.PI / 2, 0, 0] });
    m(g, box(3.8, 2.6, 0.3), 0x5a4030, 0, 1.7, -1.4);
    // shelves
    for (let r = 0; r < 3; r++) {
      m(g, box(3.6, 0.12, 0.45), 0x7a5a3c, 0, 0.9 + r * 0.72, -1.15);
      for (let i = 0; i < 5; i++) {
        const colors = [0xff5a6a, 0x6aff9a, 0x6ab8ff, 0xffd24a, 0xb06bff];
        m(g, cyl(0.11, 0.13, 0.32, 6), colors[(i + r) % 5], -1.4 + i * 0.7, 1.14 + r * 0.72, -1.1, { glow: 0.85 });
      }
    }
    // counter
    m(g, box(3.8, 0.95, 1.0), 0x6b4a2f, 0, 0.9, 1.35);
    m(g, box(4.0, 0.14, 1.15), 0x8a6a48, 0, 1.42, 1.35);
    // awning posts + striped canopy
    for (const x of [-1.9, 1.9]) for (const z of [0.85, 1.9]) m(g, cyl(0.07, 0.07, 2.9, 6), 0x5a4030, x, 1.8, z);
    for (let i = 0; i < 6; i++) {
      m(g, box(0.72, 0.1, 2.6), i % 2 ? 0xf2e6d0 : 0xd8454a, -1.85 + i * 0.74, 3.32 - (i % 2) * 0.02, 1.4, { rot: [0.14, 0, 0] });
    }
    // potion bottles on counter
    for (let i = 0; i < 4; i++) {
      const cols = [0xff4a5a, 0xffd24a, 0x6aff9a, 0x9a7bff];
      m(g, sph(0.15, 8), cols[i], -1.3 + i * 0.85, 1.68, 1.42, { glow: 0.9 });
      m(g, cyl(0.05, 0.06, 0.16, 6), 0xd8e0f0, -1.3 + i * 0.85, 1.86, 1.42);
    }
    // crates & barrels
    m(g, box(0.9, 0.8, 0.9), 0x7a5a3c, 2.6, 0.8, 1.5);
    m(g, cyl(0.42, 0.46, 0.95, 10), 0x5f4030, -2.6, 0.86, 1.6);
    m(g, cyl(0.44, 0.44, 0.08, 10), 0x3a3f52, -2.6, 1.2, 1.6);
    m(g, new THREE.DodecahedronGeometry(0.35, 0), 0xff5a6a, 2.6, 1.45, 1.5);
    // hanging sign
    m(g, box(0.12, 2.6, 0.12), 0x3a2a1e, -2.9, 1.9, 2.2);
    const signTex = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#1c2a22'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7fe0a0'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.font = '900 58px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#b8ffd0';
      ctx.fillText('🧪 잡화상점', w / 2, h / 2 + 2);
    });
    m(g, new THREE.PlaneGeometry(1.9, 0.95), 0xffffff, -2.9, 3.25, 2.28, { map: signTex });
  }

  // =========================================================================
  // Wardrobe / mirror (옷장) — west-south
  // =========================================================================
  const wardrobePos = new THREE.Vector3(-9.0, 0, 6.0);
  let mirrorShine = null;
  {
    const g = new THREE.Group();
    g.position.copy(wardrobePos);
    g.rotation.y = Math.atan2(-wardrobePos.x, -wardrobePos.z);
    scene.add(g);
    m(g, box(4.8, 0.4, 4.0), 0x59617c, 0, 0.2, 0);
    // mirror frame (arch)
    const goldMat = new THREE.MeshToonMaterial({ color: 0xe0b955, gradientMap: gradientMap(), emissive: 0x3a2a08 });
    m(g, box(0.42, 3.6, 0.4), 0xe0b955, -1.25, 2.2, 0.2, { mat: goldMat });
    m(g, box(0.42, 3.6, 0.4), 0xe0b955, 1.25, 2.2, 0.2, { mat: goldMat });
    m(g, box(2.92, 0.42, 0.4), 0xe0b955, 0, 4.0, 0.2, { mat: goldMat });
    m(g, new THREE.TorusGeometry(1.35, 0.24, 8, 24, Math.PI), 0xe0b955, 0, 4.0, 0.2, { mat: goldMat });
    // mirror surface
    const mirrorTex = canvasTexture(256, 512, (ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#bfe8ff'); gr.addColorStop(0.35, '#6a8cff'); gr.addColorStop(0.55, '#e6d4ff'); gr.addColorStop(0.75, '#6ad8ff'); gr.addColorStop(1, '#2a2f6a');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(w * 0.2, 0); ctx.rotate(0.35); ctx.fillRect(i * 90 - 40, -60, 22, h * 1.5); ctx.restore(); }
    });
    mirrorTex.wrapS = mirrorTex.wrapT = THREE.ClampToEdgeWrapping;
    const mirror = m(g, new THREE.PlaneGeometry(2.1, 3.45), 0xffffff, 0, 2.18, 0.42, { map: mirrorTex, glow: 0 });
    mirror.material = new THREE.MeshBasicMaterial({ map: mirrorTex, toneMapped: false });
    mirrorShine = glowSprite(g, 0x9fd8ff, 4.2, 0, 2.2, 0.7, 0.35);
    // pedestal & mannequins
    m(g, cyl(0.55, 0.65, 0.35, 12), 0x8a8fa8, 2.35, 0.58, 1.75);
    m(g, box(0.42, 0.7, 0.26), 0xd8454a, 2.35, 1.2, 1.75);
    m(g, cyl(0.42, 0.5, 0.3, 12), 0x8a8fa8, -2.45, 0.55, 1.65);
    m(g, box(0.4, 0.62, 0.24), 0x3d7bff, -2.45, 1.08, 1.65);
    // sparkle glows
    const sparkles = [];
    for (let i = 0; i < 6; i++) {
      const s = glowSprite(g, i % 2 ? 0xffe0a0 : 0xa0d8ff, 0.6 + (i % 3) * 0.25, -1.6 + (i * 0.64) % 3.2, 1.2 + (i % 3) * 0.9, 0.85, 0.75);
      sparkles.push(s);
    }
    updaters.push((dt, t) => {
      sparkles.forEach((s, i) => { s.material.opacity = 0.35 + Math.abs(Math.sin(t * 2.2 + i * 1.3)) * 0.55; s.position.y += Math.sin(t * 1.5 + i) * 0.0015; });
      if (mirrorShine) mirrorShine.material.opacity = 0.28 + Math.sin(t * 2) * 0.1;
    });
    // sign
    m(g, box(0.12, 2.6, 0.12), 0x3a2a1e, -2.9, 1.9, 2.1);
    const signTex = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#221a30'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d8a8ff'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.font = '900 58px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f0d8ff';
      ctx.fillText('👗 옷장', w / 2, h / 2 + 2);
    });
    m(g, new THREE.PlaneGeometry(1.8, 0.9), 0xffffff, -2.9, 3.25, 2.18, { map: signTex });
  }

  // =========================================================================
  // Dock / Bifrost portal (선착장) — north (-z)
  // =========================================================================
  const dockPos = new THREE.Vector3(0, 0, -9.4);
  let portalRing = null, portalInner = null, portalGlow = null;
  {
    const g = new THREE.Group();
    g.position.set(0, 0, 0);
    scene.add(g);
    // gate pillars
    for (const s of [-1, 1]) {
      m(g, box(0.9, 4.6, 0.9), 0x4a526e, s * 3.0, 2.3, -9.6);
      m(g, box(1.15, 0.4, 1.15), 0x6a7294, s * 3.0, 4.75, -9.6);
      m(g, box(0.55, 0.55, 0.1), 0x7fe9ff, s * 3.0, 3.3, -9.12, { glow: 1 });
      const fl = glowSprite(g, 0x7fe9ff, 2.0, s * 3.0, 3.3, -8.9, 0.55);
      m(g, cone(0.3, 0.6, 4), 0xffb04a, s * 3.0, 5.25, -9.6, { glow: 1 });
    }
    // portal ring
    portalRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.16, 8, 40), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, toneMapped: false }));
    portalRing.position.set(0, 2.55, -9.6);
    g.add(portalRing);
    const swirlTex = canvasTexture(256, 256, (ctx, w, h) => {
      const gr = ctx.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(230,240,255,0.95)'); gr.addColorStop(0.3, 'rgba(120,220,255,0.8)');
      gr.addColorStop(0.65, 'rgba(140,110,255,0.55)'); gr.addColorStop(1, 'rgba(40,30,120,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 4;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); for (let a = 0; a < Math.PI * 2.4; a += 0.1) { const r = 12 + a * 11 + i * 8; const x = w / 2 + Math.cos(a + i) * r, y = h / 2 + Math.sin(a + i) * r; if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
    });
    swirlTex.wrapS = swirlTex.wrapT = THREE.ClampToEdgeWrapping;
    portalInner = new THREE.Mesh(new THREE.CircleGeometry(2.02, 40), new THREE.MeshBasicMaterial({ map: swirlTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }));
    portalInner.position.set(0, 2.55, -9.58);
    g.add(portalInner);
    portalGlow = glowSprite(g, 0x8fb8ff, 11, 0, 2.8, -9.0, 0.55);
    // steps to portal
    m(g, box(4.4, 0.2, 1.4), 0x6a7294, 0, 0.22, -8.4);
    m(g, box(3.8, 0.2, 1.0), 0x7a82a4, 0, 0.42, -9.1);
    // pier
    for (let i = 0; i < 10; i++) {
      m(g, box(3.2, 0.16, 0.95), 0x7a5a3c, 0, 0.05, -11.2 - i * 1.05);
      if (i % 2 === 0) for (const s of [-1, 1]) m(g, cyl(0.12, 0.14, 1.4, 6), 0x4a3526, s * 1.6, -0.35, -11.2 - i * 1.05);
    }
    // Bifrost rainbow arc fragments
    const rbCols = [0xff4a4a, 0xff9a4a, 0xffe24a, 0x4aff8a, 0x4ac8ff, 0x6a6aff, 0xb86aff];
    for (let i = 0; i < 7; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(9.5 - i * 0.28, 0.16, 6, 40, 1.45), new THREE.MeshBasicMaterial({ color: rbCols[i], transparent: true, opacity: 0.5, toneMapped: false }));
      arc.position.set(-6.5, -3.2 - i * 0.05, -27);
      arc.rotation.set(0, 0.25, -0.25);
      g.add(arc);
      const arc2 = arc.clone(); arc2.geometry = new THREE.TorusGeometry(9.5 - i * 0.28, 0.14, 6, 20, 0.55); arc2.position.set(7.5, -4.4, -31); arc2.rotation.set(0, -0.3, 3.3); g.add(arc2);
    }
    glowSprite(g, 0x9ac8ff, 26, 0, 3, -30, 0.35);
    // floating airship / longship at pier end
    const ship = new THREE.Group(); ship.position.set(0, 2.6, -23.5); g.add(ship);
    m(ship, new THREE.CapsuleGeometry(1.0, 4.4, 4, 10), 0x6b4a2f, 0, 0, 0, { rot: [Math.PI / 2, 0, 0], scale: [1.05, 1, 0.72] });
    m(ship, box(1.9, 0.5, 5.0), 0x5a3c26, 0, 0.5, 0);
    m(ship, cyl(0.12, 0.14, 4.4, 6), 0x4a3526, 0, 2.6, 0.2);
    m(ship, new THREE.PlaneGeometry(3.2, 2.5), 0xf2e6d0, 0, 3.2, 0.35);
    m(ship, cone(0.42, 1.5, 6), 0x7a5a3c, 0, 0.7, 2.9, { rot: [Math.PI / 2, 0, 0] });
    m(ship, cone(0.42, 1.2, 6), 0x7a5a3c, 0, 0.9, 2.9, { rot: [-0.5, 0, 0] });
    for (const s of [-1, 1]) m(ship, sph(0.2, 8), 0x9fe8ff, s * 0.6, -0.5, -1.8, { glow: 1 });
    const shipGlow = glowSprite(ship, 0x7fd8ff, 5.5, 0, 0.2, -1.8, 0.5);
    updaters.push((dt, t) => {
      ship.position.y = 2.6 + Math.sin(t * 0.9) * 0.28;
      ship.rotation.z = Math.sin(t * 0.7) * 0.04;
    });
    updaters.push((dt, t) => {
      if (portalRing) portalRing.rotation.z = t * 0.6;
      if (portalInner) portalInner.rotation.z = -t * 0.4;
      if (portalGlow) portalGlow.material.opacity = 0.45 + Math.sin(t * 2.4) * 0.12;
    });
    const signTex = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#14203a'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7fd8ff'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.font = '900 56px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c8f0ff';
      ctx.fillText('⛵ 선착장', w / 2, h / 2 + 2);
    });
  }

  // =========================================================================
  // Hotspots, markers, NPCs
  // =========================================================================
  const hotspotDefs = [
    { id: 'forge', name: '대장간', icon: '🔨', color: 0xff9a4a, pos: new THREE.Vector3(-5.3, 0, -3.2), npcAt: new THREE.Vector3(-6.9, 0, -4.15), npc: { classId: 'tank', gender: 'm', name: '브룬힐드', title: '대장장이', suit: 0x3a2c28, cape: 0x7a3a2a, skin: { main: 0x8a8f9f, glow: 0xff8a3a } } },
    { id: 'shop', name: '잡화상점', icon: '🧪', color: 0x6aff9a, pos: new THREE.Vector3(5.3, 0, -3.2), npcAt: new THREE.Vector3(6.9, 0, -4.15), npc: { classId: 'mage', gender: 'f', name: '토르비욘', title: '잡화 상인', suit: 0x2e4a3a, cape: 0x2e8b57, skin: { main: 0x8fe0c0, glow: 0x6aff9a } } },
    { id: 'wardrobe', name: '옷장', icon: '👗', color: 0xd8a8ff, pos: new THREE.Vector3(-5.3, 0, 3.6), npcAt: new THREE.Vector3(-6.9, 0, 4.55), npc: { classId: 'cleric', gender: 'f', name: '프레이아', title: '재봉사', suit: 0x4a2e5a, cape: 0x8b5cff, skin: { main: 0xf2d98a, glow: 0xd8a8ff } } },
    { id: 'dock', name: '선착장', icon: '⛵', color: 0x7fd8ff, pos: new THREE.Vector3(0, 0, -6.4), npcAt: new THREE.Vector3(2.2, 0, -7.0), npc: { classId: 'greatsword', gender: 'f', name: '시그룬', title: '선장', suit: 0x22304a, cape: 0x2e5a9a, skin: { main: 0x9fd0ff, glow: 0x7fd8ff } } },
  ];

  const hotspots = [];
  const npcs = [];
  for (const def of hotspotDefs) {
    // ground marker
    const marker = new THREE.Group();
    marker.position.copy(def.pos);
    scene.add(marker);
    const ring = groundRing(1.55, def.color, 0.9, 0.075);
    ring.position.y = 0.04; marker.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.45, 32), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.16, toneMapped: false, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.035; marker.add(disc);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 2.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    beam.position.y = 1.2; marker.add(beam);
    const label = textSprite(marker, [def.name], { x: 0, y: 2.75, z: 0, height: 0.72, icon: def.icon, border: 'rgba(255,255,255,0.55)', fontSize: 54 });
    // NPC
    const n = def.npc;
    const npcChar = createCharacter({ classId: n.classId, gender: n.gender, name: n.name, isNpc: true, npcColors: { suit: n.suit, cape: n.cape }, skinOverride: n.skin, skin: { id: 'npc', main: n.skin.main, glow: n.skin.glow }, theme: { id: 'npc', color: 0x8a8f9f } });
    npcChar.root.position.copy(def.npcAt);
    npcChar.root.rotation.y = Math.atan2(def.pos.x - def.npcAt.x, def.pos.z - def.npcAt.z);
    scene.add(npcChar.root);
    const npcLabel = textSprite(npcChar.root, [n.name, n.title], { x: 0, y: 2.75, z: 0, height: 0.62, fontSize: 44, subSize: 28, border: 'rgba(255,215,107,0.5)' });
    npcs.push({ char: npcChar, hotspot: def.id });
    hotspots.push({ id: def.id, name: def.name, icon: def.icon, color: def.color, pos: def.pos, marker, ring, label, npcChar, labelY: 2.75 });
  }

  // ambient villagers walking loops
  const walkers = [];
  {
    const w1 = createCharacter({ classId: 'archer', gender: 'f', isNpc: true, npcColors: { suit: 0x2e4a3a, cape: 0x3a7a5a } });
    const w2 = createCharacter({ classId: 'twinblade', gender: 'm', isNpc: true, npcColors: { suit: 0x2a2f4a, cape: 0x4a5aa0 } });
    scene.add(w1.root, w2.root);
    walkers.push({ char: w1, r: 8.6, a: 0.6, dir: 1, speed: 0.16 });
    walkers.push({ char: w2, r: 10.1, a: 3.4, dir: -1, speed: 0.12 });
  }

  // fireflies
  const fireflies = (() => {
    const N = 60; const pos = new Float32Array(N * 3); const base = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 11;
      base.push({ x: Math.cos(a) * r, y: 0.6 + Math.random() * 3.5, z: Math.sin(a) * r, ph: Math.random() * 6.28 });
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9ff0ff, size: 0.55, map: glowTexture(), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    scene.add(pts);
    return { pts, geo, base, N };
  })();

  // collision circles for structures
  const obstacles = [
    { x: forgePos.x, z: forgePos.z, r: 3.3 },
    { x: shopPos.x, z: shopPos.z, r: 3.3 },
    { x: wardrobePos.x, z: wardrobePos.z, r: 3.2 },
    { x: 0, z: -9.6, r: 2.4 },
  ];
  const BOUND_R = 12.4;

  function collide(x, z) {
    // clamp to plaza disc
    const d = Math.hypot(x, z);
    if (d > BOUND_R) { x = (x / d) * BOUND_R; z = (z / d) * BOUND_R; }
    for (const o of obstacles) {
      const dx = x - o.x, dz = z - o.z; const dist = Math.hypot(dx, dz); const min = o.r + 0.4;
      if (dist < min && dist > 0.0001) { x = o.x + (dx / dist) * min; z = o.z + (dz / dist) * min; }
    }
    return { x, z };
  }

  function getNearest(playerPos, radius = 2.5) {
    let best = null, bestD = radius;
    for (const h of hotspots) {
      const d = Math.hypot(playerPos.x - h.pos.x, playerPos.z - h.pos.z);
      if (d < bestD) { bestD = d; best = h; }
    }
    return best;
  }

  function update(dt, t, playerPos) {
    for (const u of updaters) u(dt, t);
    for (const n of npcs) {
      n.char.moving = false;
      n.char.update(dt);
      // face the player gently when nearby
      if (playerPos) {
        const dx = playerPos.x - n.char.root.position.x, dz = playerPos.z - n.char.root.position.z;
        if (Math.hypot(dx, dz) < 4.5) {
          const target = Math.atan2(dx, dz);
          n.char.root.rotation.y += angleDelta(n.char.root.rotation.y, target) * Math.min(1, dt * 4);
        }
      }
    }
    for (const w of walkers) {
      w.a += w.dir * w.speed * dt;
      const x = Math.cos(w.a) * w.r, z = Math.sin(w.a) * w.r;
      w.char.root.position.set(x, 0, z);
      const tx = -Math.sin(w.a) * w.dir, tz = Math.cos(w.a) * w.dir;
      w.char.root.rotation.y = Math.atan2(tx, tz);
      w.char.moving = true; w.char.moveSpeed = 1.6;
      w.char.update(dt);
    }
    // hotspots pulse & nearest highlight
    const nearest = playerPos ? getNearest(playerPos) : null;
    for (const h of hotspots) {
      const active = nearest && nearest.id === h.id;
      const k = 1 + Math.sin(t * 3 + h.pos.x) * 0.04 + (active ? 0.14 : 0);
      h.ring.scale.setScalar(k);
      h.label.scale.y = 0.72 * (active ? 1.18 : 1) * (h.label.userData.baseScaleY || 1);
      h.ring.material.opacity = active ? 1 : 0.65 + Math.sin(t * 2.4 + h.pos.z) * 0.2;
    }
    // fireflies
    const p = fireflies.geo.attributes.position;
    for (let i = 0; i < fireflies.N; i++) {
      const b = fireflies.base[i];
      p.array[i * 3] = b.x + Math.sin(t * 0.5 + b.ph) * 0.8;
      p.array[i * 3 + 1] = b.y + Math.sin(t * 1.1 + b.ph * 2) * 0.45;
      p.array[i * 3 + 2] = b.z + Math.cos(t * 0.45 + b.ph) * 0.8;
    }
    p.needsUpdate = true;
    return nearest;
  }

  return { scene, update, hotspots, npcs, collide, getNearest, obstacles, spawn: new THREE.Vector3(0, 0, 1.6), spawnRot: Math.PI };
}

function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
