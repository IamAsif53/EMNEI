import * as THREE from 'three';
import {
  botanicalVertexShader,
  botanicalFragmentShader,
  waterRippleFragment,
  moonShaderVertex,
} from '../engine/BotanicalShader.js';
import {
  attachBotanicalAttributes,
  buildTaperedTube,
  buildParametricSurface,
  buildLeafMesh,
} from './BotanicalBuilder.js';

function createBotanicalMaterial(palette, opts = {}, sharedUniforms) {
  const {
    veinFreq = 8.0,
    isAnther = 0.0,
    isDisc = 0.0,
    transparent = true,
    side = THREE.DoubleSide,
  } = opts;

  return new THREE.ShaderMaterial({
    vertexShader: botanicalVertexShader,
    fragmentShader: botanicalFragmentShader,
    transparent,
    depthWrite: !transparent || isAnther > 0.5 || isDisc > 0.5,
    side,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uGrowth: sharedUniforms.uGrowth,
      uBurst: sharedUniforms.uBurst,
      uWind: sharedUniforms.uWind,
      uPointer3D: sharedUniforms.uPointer3D,
      uPointerActive: sharedUniforms.uPointerActive,
      uColorBase: { value: new THREE.Color(palette.base) },
      uColorMid: { value: new THREE.Color(palette.mid) },
      uColorTip: { value: new THREE.Color(palette.tip) },
      uColorRim: { value: new THREE.Color(palette.rim) },
      uVeinFreq: { value: veinFreq },
      uIsAnther: { value: isAnther },
      uIsDisc: { value: isDisc },
    },
  });
}

function addMeshPart(group, geoData, material, attrOpts) {
  const geo = geoData.geometry || geoData;
  attachBotanicalAttributes(geo, {
    budPositions: geoData.budPositions || null,
    budNormals: geoData.budNormals || null,
    ...attrOpts,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  group.add(mesh);
  return mesh;
}

function addStemAndLeaves(group, sharedUniforms, opts) {
  const {
    points,
    rStart = 0.065,
    rEnd = 0.042,
    palette,
    leaves = [],
    delay = 0.08,
    duration = 0.16,
  } = opts;

  const stemMat = createBotanicalMaterial(palette, { veinFreq: 4.0, transparent: false }, sharedUniforms);
  const stemGeo = buildTaperedTube(points, rStart, rEnd, 44, 12);
  addMeshPart(group, stemGeo, stemMat, { delay, duration, partKind: 0, seed: 0.15 });

  leaves.forEach((lf, idx) => {
    const leafData = buildLeafMesh(lf.pos, lf.yaw, lf.pitch, lf.len, lf.width);
    const leafMat = createBotanicalMaterial(palette, { veinFreq: 10.0, transparent: true }, sharedUniforms);
    addMeshPart(group, leafData, leafMat, {
      delay: delay + 0.06 + idx * 0.04,
      duration: 0.14,
      partKind: 0,
      seed: 0.3 + idx * 0.2,
    });
  });
}

/* ============================================================
   1. RED SPIDER LILY (Lycoris radiata)
   ============================================================ */
function buildSpiderLily(sharedUniforms) {
  const group = new THREE.Group();
  const topY = 0.95;

  addStemAndLeaves(group, sharedUniforms, {
    points: [
      new THREE.Vector3(0.06, -3.2, 0.0),
      new THREE.Vector3(-0.04, -1.8, 0.05),
      new THREE.Vector3(0.04, -0.4, -0.02),
      new THREE.Vector3(0.0, topY, 0.0),
    ],
    rStart: 0.075,
    rEnd: 0.05,
    palette: { base: '#0a3d24', mid: '#148f48', tip: '#3fe07d', rim: '#7effb0' },
  });

  // Glowing calyx / umbel node
  const nodeGeo = new THREE.SphereGeometry(0.11, 16, 12);
  nodeGeo.translate(0, topY, 0);
  const nodeMat = createBotanicalMaterial(
    { base: '#148f48', mid: '#2dd475', tip: '#99ffc2', rim: '#b8ffd6' },
    { transparent: false },
    sharedUniforms
  );
  addMeshPart(group, nodeGeo, nodeMat, { delay: 0.2, duration: 0.08, partKind: 0, seed: 0.25 });

  // 6 long curled ruffled crimson-to-blush petals
  const petalMat = createBotanicalMaterial(
    { base: '#6e0210', mid: '#e60b24', tip: '#ff4d67', rim: '#ff8a9c' },
    { veinFreq: 10.0 },
    sharedUniforms
  );

  const numPetals = 6;
  for (let p = 0; p < numPetals; p++) {
    const angle = (p / numPetals) * Math.PI * 2 + 0.22;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);

    // Precompute spine for smooth curl
    const steps = 48;
    const sr = new Float32Array(steps + 1);
    const sh = new Float32Array(steps + 1);
    let rAcc = 0;
    let hAcc = 0;
    const ds = 3.2 / steps;
    for (let s = 0; s <= steps; s++) {
      const v = s / steps;
      const beta = ((74 - 165 * Math.pow(v, 1.05)) * Math.PI) / 180;
      sr[s] = rAcc;
      sh[s] = hAcc;
      rAcc += Math.cos(beta) * ds;
      hAcc += Math.sin(beta) * ds;
    }

    const petalData = buildParametricSurface(
      14,
      steps,
      (u, v) => {
        const idx = Math.min(steps - 1, Math.floor(v * steps));
        const frac = v * steps - idx;
        const rr = sr[idx] + (sr[idx + 1] - sr[idx]) * frac;
        const hh = sh[idx] + (sh[idx + 1] - sh[idx]) * frac;

        const s = u * 2 - 1;
        const width = (0.06 + 0.24 * Math.sin(v * Math.PI * 0.88)) * (1.0 - 0.12 * v);
        const side = s * width;
        const ruffle = 0.055 * Math.sin(v * Math.PI * 7.0) * (0.3 + 0.7 * v) * s;
        const cup = Math.pow(Math.abs(s), 1.6) * 0.075;

        return [
          ca * (rr + 0.06) - sa * side,
          topY + hh + cup + ruffle,
          sa * (rr + 0.06) + ca * side,
        ];
      },
      (u, v) => {
        // Tight upright bud inside stem tip so petals emerge & spread outward from the core
        const s = u * 2 - 1;
        const budR = 0.015 + v * 0.045;
        const budY = topY + v * 0.45;
        const side = s * 0.015 * Math.sin(v * Math.PI);
        return [ca * budR - sa * side, budY, sa * budR + ca * side];
      }
    );

    addMeshPart(group, petalData, petalMat, {
      delay: 0.22 + p * 0.032,
      duration: 0.24,
      partKind: 1,
      seed: p / numPetals,
    });
  }

  // 7 sweeping curved stamens + golden anthers
  const stamenMat = createBotanicalMaterial(
    { base: '#b80c24', mid: '#ff2b44', tip: '#ff7a59', rim: '#ffb380' },
    { transparent: false },
    sharedUniforms
  );
  const antherMat = createBotanicalMaterial(
    { base: '#f59e0b', mid: '#fcd34d', tip: '#fef08a', rim: '#ffffff' },
    { isAnther: 1.0, transparent: false },
    sharedUniforms
  );

  const numStamens = 7;
  for (let st = 0; st < numStamens; st++) {
    const angle = (st / numStamens) * Math.PI * 2 + 0.65 + (st % 2 === 0 ? 0.08 : -0.06);
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const len = 3.25 + (st % 3) * 0.16;

    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const v = k / 12;
      const r = v * len * 0.78;
      const h = -0.35 * Math.sin(v * Math.PI * 0.7) + Math.pow(v, 1.8) * 1.55;
      pts.push(new THREE.Vector3(ca * r, topY + h, sa * r));
    }

    const delay = 0.48 + st * 0.02;
    const tubeData = buildTaperedTube(pts, 0.022, 0.011, 32, 8, new THREE.Vector3(0, topY, 0));
    addMeshPart(group, tubeData, stamenMat, { delay, duration: 0.18, partKind: 2, seed: st / numStamens });

    // Golden 3D oval anther blooms right at the stamen tip once filament reaches it
    const tip = pts[pts.length - 1];
    const antherGeo = new THREE.SphereGeometry(0.062, 12, 10);
    antherGeo.scale(1.6, 0.75, 0.8);
    antherGeo.rotateY(-angle);
    antherGeo.translate(tip.x, tip.y, tip.z);

    const posArr = antherGeo.attributes.position.array;
    const budArr = new Float32Array(posArr.length);
    for (let i = 0; i < budArr.length; i += 3) {
      budArr[i] = tip.x;
      budArr[i + 1] = tip.y;
      budArr[i + 2] = tip.z;
    }
    addMeshPart(
      group,
      { geometry: antherGeo, budPositions: budArr },
      antherMat,
      { delay: delay + 0.14, duration: 0.1, partKind: 3, seed: st / numStamens }
    );
  }

  return group;
}

/* ============================================================
   2. SAKURA BLOSSOM (Prunus serrulata)
   ============================================================ */
function buildSakura(sharedUniforms) {
  const group = new THREE.Group();

  const branchMat = createBotanicalMaterial(
    { base: '#3d1e26', mid: '#633442', tip: '#8c5263', rim: '#c78b9c' },
    { transparent: false },
    sharedUniforms
  );
  const mainBranch = buildTaperedTube(
    [
      new THREE.Vector3(-3.3, -2.2, -0.2),
      new THREE.Vector3(-1.4, -0.65, 0.1),
      new THREE.Vector3(0.4, 0.55, 0.2),
      new THREE.Vector3(2.2, 1.45, -0.05),
    ],
    0.15,
    0.038,
    44,
    12
  );
  addMeshPart(group, mainBranch, branchMat, { delay: 0.06, duration: 0.18, partKind: 0, seed: 0.1 });

  const subTwig = buildTaperedTube(
    [
      new THREE.Vector3(-0.6, -0.1, 0.12),
      new THREE.Vector3(-1.1, 0.55, 0.28),
      new THREE.Vector3(-1.6, 1.12, 0.36),
    ],
    0.065,
    0.025,
    24,
    10
  );
  addMeshPart(group, subTwig, branchMat, { delay: 0.12, duration: 0.14, partKind: 0, seed: 0.2 });

  const leafMat = createBotanicalMaterial(
    { base: '#1a4d32', mid: '#2f8a58', tip: '#76d99a', rim: '#b0ffcf' },
    { veinFreq: 8.0 },
    sharedUniforms
  );
  addMeshPart(group, buildLeafMesh([-0.2, 0.15, 0.18], -0.6, 0.2, 0.9, 0.24), leafMat, {
    delay: 0.18,
    duration: 0.12,
    partKind: 0,
    seed: 0.3,
  });

  const petalMat = createBotanicalMaterial(
    { base: '#f03e74', mid: '#ff8fb8', tip: '#ffe8f2', rim: '#ffffff' },
    { veinFreq: 12.0 },
    sharedUniforms
  );
  const stamenMat = createBotanicalMaterial(
    { base: '#e11d48', mid: '#fb7185', tip: '#fda4af', rim: '#fecdd3' },
    { transparent: false },
    sharedUniforms
  );
  const antherMat = createBotanicalMaterial(
    { base: '#f59e0b', mid: '#fde047', tip: '#fef9c3', rim: '#ffffff' },
    { isAnther: 1.0, transparent: false },
    sharedUniforms
  );

  const blossoms = [
    { pos: new THREE.Vector3(0.35, 0.72, 0.32), scale: 1.25, rx: 0.42, rz: -0.22, delay: 0.24 },
    { pos: new THREE.Vector3(-1.58, 1.12, 0.38), scale: 0.95, rx: 0.52, rz: 0.32, delay: 0.34 },
    { pos: new THREE.Vector3(1.85, 1.38, 0.02), scale: 0.82, rx: 0.35, rz: -0.42, delay: 0.42 },
  ];

  blossoms.forEach((bl, bIdx) => {
    const euler = new THREE.Euler(bl.rx, 0, bl.rz, 'XYZ');
    const q = new THREE.Quaternion().setFromEuler(euler);
    const toWorld = (lx, ly, lz) => {
      const vec = new THREE.Vector3(lx, ly, lz).applyQuaternion(q).add(bl.pos);
      return [vec.x, vec.y, vec.z];
    };

    for (let p = 0; p < 5; p++) {
      const baseAngle = (p / 5) * Math.PI * 2;
      const petalData = buildParametricSurface(
        18,
        28,
        (u, v) => {
          const s = u * 2 - 1;
          // Iconic heart-notched sakura petal tip
          const notch = v > 0.74 ? 1.0 - 0.19 * Math.exp(-Math.pow(s / 0.18, 2)) : 1.0;
          const rDist = v * 1.42 * bl.scale * notch;
          const spread = s * (0.48 * Math.sin(v * Math.PI * 0.84) + 0.05);
          const theta = baseAngle + spread;
          const cup = Math.pow(v, 1.35) * 0.42 * bl.scale + Math.abs(s) * 0.08 * v;
          return toWorld(Math.cos(theta) * rDist, cup, Math.sin(theta) * rDist);
        },
        (u, v) => {
          const s = u * 2 - 1;
          const theta = baseAngle + s * 0.06;
          return toWorld(Math.cos(theta) * 0.04 * v, 0.22 * v * bl.scale, Math.sin(theta) * 0.04 * v);
        }
      );

      addMeshPart(group, petalData, petalMat, {
        delay: bl.delay + p * 0.025,
        duration: 0.22,
        partKind: 1,
        seed: (bIdx * 5 + p) / 15,
      });
    }

    // Stamen crown
    for (let st = 0; st < 16; st++) {
      const a = (st / 16) * Math.PI * 2;
      const len = (0.38 + (st % 3) * 0.07) * bl.scale;
      const p0 = new THREE.Vector3(...toWorld(0, 0.02, 0));
      const p1 = new THREE.Vector3(...toWorld(Math.cos(a) * len * 0.28, len * 0.52, Math.sin(a) * len * 0.28));
      const p2 = new THREE.Vector3(...toWorld(Math.cos(a) * len * 0.48, len * 0.85, Math.sin(a) * len * 0.48));
      const tube = buildTaperedTube([p0, p1, p2], 0.012, 0.006, 12, 6, bl.pos);
      addMeshPart(group, tube, stamenMat, {
        delay: bl.delay + 0.14,
        duration: 0.12,
        partKind: 2,
        seed: st / 16,
      });

      const dotGeo = new THREE.SphereGeometry(0.026 * bl.scale, 8, 8);
      dotGeo.translate(p2.x, p2.y, p2.z);
      const budArr = new Float32Array(dotGeo.attributes.position.array.length);
      for (let i = 0; i < budArr.length; i += 3) {
        budArr[i] = p2.x;
        budArr[i + 1] = p2.y;
        budArr[i + 2] = p2.z;
      }
      addMeshPart(group, { geometry: dotGeo, budPositions: budArr }, antherMat, {
        delay: bl.delay + 0.2,
        duration: 0.08,
        partKind: 3,
        seed: st / 16,
      });
    }
  });

  return group;
}

/* ============================================================
   3. BIOLUMINESCENT LOTUS (Nelumbo nucifera)
   ============================================================ */
function buildLotus(sharedUniforms) {
  const group = new THREE.Group();
  const waterY = -1.65;
  const topY = -0.32;

  // Smooth glowing concentric water-ripple plane
  const waterGeo = new THREE.PlaneGeometry(10, 10);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate(0, waterY, 0);
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: moonShaderVertex,
    fragmentShader: waterRippleFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uGrowth: sharedUniforms.uGrowth,
      uRippleColor: { value: new THREE.Color('#20e8e8') },
    },
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  group.add(waterMesh);

  addStemAndLeaves(group, sharedUniforms, {
    points: [
      new THREE.Vector3(0, waterY, 0),
      new THREE.Vector3(0.03, (waterY + topY) * 0.5, 0.02),
      new THREE.Vector3(0, topY, 0),
    ],
    rStart: 0.085,
    rEnd: 0.065,
    palette: { base: '#0a4d5c', mid: '#14a399', tip: '#4df5d6', rim: '#a6fff2' },
    delay: 0.1,
    duration: 0.12,
  });

  const petalMat = createBotanicalMaterial(
    { base: '#0835b8', mid: '#0ec7db', tip: '#a838ff', rim: '#e08aff' },
    { veinFreq: 11.0 },
    sharedUniforms
  );

  const tiers = [
    { count: 6, radius: 1.35, height: 1.48, open: 0.45, offset: 0.0, delay: 0.22 },
    { count: 8, radius: 2.05, height: 1.15, open: 0.78, offset: Math.PI / 8, delay: 0.31 },
    { count: 10, radius: 2.65, height: 0.65, open: 1.05, offset: 0.14, delay: 0.4 },
  ];

  tiers.forEach((tier, tIdx) => {
    for (let p = 0; p < tier.count; p++) {
      const angle = (p / tier.count) * Math.PI * 2 + tier.offset;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);

      const petalData = buildParametricSurface(
        16,
        32,
        (u, v) => {
          const s = u * 2 - 1;
          const width = Math.pow(Math.sin(v * Math.PI), 0.75) * 0.54;
          const side = s * width;
          const rDist = 0.18 + Math.sin(v * Math.PI * 0.52) * tier.radius * tier.open;
          const yArch = Math.sin(v * Math.PI * 0.68) * tier.height + Math.pow(v, 2.1) * 0.24;
          const cup = (1.0 - s * s) * -0.14 * Math.sin(v * Math.PI);
          return [
            ca * rDist - sa * side,
            topY + yArch + cup,
            sa * rDist + ca * side,
          ];
        },
        (u, v) => {
          const s = u * 2 - 1;
          const rDist = 0.02 + v * 0.06;
          return [
            ca * rDist - sa * s * 0.02,
            topY + v * 0.55,
            sa * rDist + ca * s * 0.02,
          ];
        }
      );

      addMeshPart(group, petalData, petalMat, {
        delay: tier.delay + (p / tier.count) * 0.05,
        duration: 0.24,
        partKind: 1,
        seed: (tIdx * 10 + p) / 24,
      });
    }
  });

  // Golden lotus seed pod rising smoothly from stem core
  const podGeo = new THREE.CylinderGeometry(0.38, 0.16, 0.45, 24);
  podGeo.translate(0, topY + 0.34, 0);
  const podBud = new Float32Array(podGeo.attributes.position.array.length);
  for (let i = 0; i < podBud.length; i += 3) {
    podBud[i] = 0;
    podBud[i + 1] = topY;
    podBud[i + 2] = 0;
  }
  const podMat = createBotanicalMaterial(
    { base: '#a16207', mid: '#eab308', tip: '#fef08a', rim: '#ffffff' },
    { isAnther: 1.0, transparent: false },
    sharedUniforms
  );
  addMeshPart(group, { geometry: podGeo, budPositions: podBud }, podMat, { delay: 0.22, duration: 0.16, partKind: 3, seed: 0.4 });

  // Glowing cyan-gold stamen halo around the pod
  const stamenMat = createBotanicalMaterial(
    { base: '#14b8a6', mid: '#5eead4', tip: '#fde047', rim: '#ffffff' },
    { transparent: false },
    sharedUniforms
  );
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tube = buildTaperedTube(
      [
        new THREE.Vector3(ca * 0.25, topY + 0.18, sa * 0.25),
        new THREE.Vector3(ca * 0.48, topY + 0.45, sa * 0.48),
        new THREE.Vector3(ca * 0.58, topY + 0.68, sa * 0.58),
      ],
      0.015,
      0.008,
      14,
      6,
      new THREE.Vector3(0, topY + 0.2, 0)
    );
    addMeshPart(group, tube, stamenMat, { delay: 0.54, duration: 0.12, partKind: 2, seed: i / 24 });
  }

  return group;
}

/* ============================================================
   4. MIDNIGHT BLUE ROSE (Rosa caerulea)
   ============================================================ */
function buildBlueRose(sharedUniforms) {
  const group = new THREE.Group();
  const topY = 0.25;

  addStemAndLeaves(group, sharedUniforms, {
    points: [
      new THREE.Vector3(0.05, -3.25, 0),
      new THREE.Vector3(-0.05, -1.7, 0.04),
      new THREE.Vector3(0.03, -0.5, -0.02),
      new THREE.Vector3(0, topY, 0),
    ],
    rStart: 0.075,
    rEnd: 0.055,
    palette: { base: '#063238', mid: '#0e7478', tip: '#2dd4bf', rim: '#99f6e4' },
    leaves: [
      { pos: [0.04, -1.35, 0.02], yaw: 0.3, pitch: 0.22, len: 1.3, width: 0.38 },
      { pos: [-0.03, -0.78, -0.02], yaw: 2.8, pitch: 0.26, len: 1.1, width: 0.34 },
    ],
  });

  const roseMat = createBotanicalMaterial(
    { base: '#050d47', mid: '#1246d6', tip: '#2fa4ff', rim: '#8ce3ff' },
    { veinFreq: 10.0 },
    sharedUniforms
  );

  // 32 Fibonacci-spiraled overlapping curved 3D rose petals
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const numPetals = 32;

  for (let p = 0; p < numPetals; p++) {
    const frac = p / (numPetals - 1);
    const theta = p * goldenAngle;
    const open = 0.22 + 0.96 * Math.pow(frac, 0.85);
    const pHeight = 0.85 + frac * 0.62;
    const pWidth = 0.42 + frac * 0.68;
    const baseR = 0.1 + frac * 0.86;

    const petalData = buildParametricSurface(
      14,
      26,
      (u, v) => {
        const s = u * 2 - 1;
        // Outward curl along upper edge of petal
        const curlOut = Math.pow(Math.max(0, v - 0.62), 2) * 1.45 * frac;
        const r = baseR + Math.sin(v * Math.PI * 0.62) * open * 1.12 + curlOut;
        const y = topY + v * pHeight - Math.pow(Math.max(0, v - 0.68), 2) * 1.15 * frac;
        const arc = s * (pWidth / Math.max(r, 0.24)) * Math.sin(v * Math.PI * 0.85 + 0.15);
        const a = theta + arc;
        return [Math.cos(a) * r, y, Math.sin(a) * r];
      },
      (u, v) => {
        const s = u * 2 - 1;
        const a = theta + s * 0.08;
        const r = 0.012 + v * 0.032;
        return [Math.cos(a) * r, topY + v * 0.3, Math.sin(a) * r];
      }
    );

    addMeshPart(group, petalData, roseMat, {
      delay: 0.20 + frac * 0.36,
      duration: 0.24,
      partKind: 1,
      seed: frac,
    });
  }

  return group;
}

/* ============================================================
   5. CELESTIAL SUNFLOWER (Helianthus annuus)
   ============================================================ */
function buildSunflower(sharedUniforms) {
  const group = new THREE.Group();
  const headPos = new THREE.Vector3(0, 0.8, 0.12);

  addStemAndLeaves(group, sharedUniforms, {
    points: [
      new THREE.Vector3(0.05, -3.3, -0.15),
      new THREE.Vector3(-0.06, -1.7, -0.04),
      new THREE.Vector3(0.02, -0.35, 0.05),
      new THREE.Vector3(headPos.x, headPos.y - 0.12, headPos.z - 0.12),
    ],
    rStart: 0.095,
    rEnd: 0.072,
    palette: { base: '#1a4714', mid: '#3b8c24', tip: '#82d945', rim: '#c7ff8c' },
    leaves: [
      { pos: [0.08, -1.45, -0.04], yaw: 0.2, pitch: 0.24, len: 1.5, width: 0.52 },
      { pos: [-0.06, -0.75, 0.01], yaw: 2.95, pitch: 0.26, len: 1.35, width: 0.46 },
    ],
  });

  // Tilt flower head toward viewer
  const tiltEuler = new THREE.Euler(-0.36, 0, 0);
  const tiltQ = new THREE.Quaternion().setFromEuler(tiltEuler);
  const toHeadWorld = (lx, ly, lz) => {
    const v = new THREE.Vector3(lx, ly, lz).applyQuaternion(tiltQ).add(headPos);
    return [v.x, v.y, v.z];
  };

  // Fibonacci spiral seed disc dome
  const discGeo = new THREE.CircleGeometry(1.02, 48);
  // Gently dome the center vertices forward
  const discPos = discGeo.attributes.position;
  for (let i = 0; i < discPos.count; i++) {
    const x = discPos.getX(i);
    const y = discPos.getY(i);
    const r = Math.hypot(x, y);
    const z = Math.max(0, 1 - (r / 1.02) ** 2) * 0.22;
    const [wx, wy, wz] = toHeadWorld(x, y, z);
    discPos.setXYZ(i, wx, wy, wz);
  }
  discGeo.computeVertexNormals();

  const budDisc = new Float32Array(discPos.count * 3);
  for (let i = 0; i < budDisc.length; i += 3) {
    budDisc[i] = headPos.x;
    budDisc[i + 1] = headPos.y;
    budDisc[i + 2] = headPos.z;
  }

  const discMat = createBotanicalMaterial(
    { base: '#451a03', mid: '#b45309', tip: '#f59e0b', rim: '#fde047' },
    { isDisc: 1.0, transparent: false },
    sharedUniforms
  );
  addMeshPart(group, { geometry: discGeo, budPositions: budDisc }, discMat, {
    delay: 0.22,
    duration: 0.16,
    partKind: 3,
    seed: 0.5,
  });

  // 2 alternating rings of sunlit golden ray petals
  const petalMat = createBotanicalMaterial(
    { base: '#ea580c', mid: '#facc15', tip: '#fef08a', rim: '#ffffff' },
    { veinFreq: 9.0 },
    sharedUniforms
  );

  const rings = [
    { count: 16, rStart: 0.92, len: 1.72, zOff: 0.04, aOff: 0, delay: 0.28 },
    { count: 16, rStart: 0.95, len: 1.88, zOff: -0.04, aOff: Math.PI / 16, delay: 0.36 },
  ];

  rings.forEach((ring, rIdx) => {
    for (let p = 0; p < ring.count; p++) {
      const a = (p / ring.count) * Math.PI * 2 + ring.aOff;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const arch = ((p % 3) - 1) * 0.08;

      const petalData = buildParametricSurface(
        10,
        24,
        (u, v) => {
          const s = u * 2 - 1;
          const width = Math.sin(v * Math.PI) * 0.23 * (1 - 0.15 * v);
          const rDist = ring.rStart + v * ring.len;
          const side = s * width;
          const zCurve = ring.zOff - Math.pow(v, 1.8) * (0.28 + arch) + Math.abs(s) * 0.04;
          return toHeadWorld(ca * rDist - sa * side, sa * rDist + ca * side, zCurve);
        },
        (u, v) => {
          const s = u * 2 - 1;
          return toHeadWorld(
            ca * 0.04 * v - sa * s * 0.015,
            sa * 0.04 * v + ca * s * 0.015,
            0.06 * v
          );
        }
      );

      addMeshPart(group, petalData, petalMat, {
        delay: ring.delay + (p / ring.count) * 0.08,
        duration: 0.22,
        partKind: 1,
        seed: (rIdx * 16 + p) / 32,
      });
    }
  });

  return group;
}

/* ============================================================
   6. VELVET RED ROSE (Rosa gallica)
   ============================================================ */
function buildRedRose(sharedUniforms) {
  const group = new THREE.Group();
  const topY = 0.3;

  addStemAndLeaves(group, sharedUniforms, {
    points: [
      new THREE.Vector3(0.06, -3.25, 0.02),
      new THREE.Vector3(-0.06, -1.75, 0.05),
      new THREE.Vector3(0.04, -0.55, -0.02),
      new THREE.Vector3(0.0, topY, 0.0),
    ],
    rStart: 0.08,
    rEnd: 0.058,
    palette: { base: '#0a3319', mid: '#176b37', tip: '#36b562', rim: '#82f0a8' },
    leaves: [
      { pos: [0.05, -1.48, 0.02], yaw: 0.35, pitch: 0.24, len: 1.38, width: 0.42 },
      { pos: [-0.04, -0.92, -0.01], yaw: 2.75, pitch: 0.27, len: 1.2, width: 0.36 },
      { pos: [0.03, -0.36, 0.01], yaw: -1.35, pitch: 0.22, len: 0.95, width: 0.29 },
    ],
  });

  // 5 sculpted green sepals cradling the base of the rose blossom
  const sepalMat = createBotanicalMaterial(
    { base: '#0d4020', mid: '#1e8042', tip: '#49c774', rim: '#99ffc0' },
    { veinFreq: 6.0 },
    sharedUniforms
  );
  for (let sp = 0; sp < 5; sp++) {
    const a = (sp / 5) * Math.PI * 2 + 0.3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const sepalData = buildParametricSurface(
      8,
      16,
      (u, v) => {
        const s = u * 2 - 1;
        const w = Math.sin(v * Math.PI * 0.92) * 0.19 * (1 - 0.55 * v);
        const r = 0.02 + v * 0.76;
        const y = topY - 0.03 + Math.sin(v * Math.PI * 0.75) * 0.24 - Math.pow(v, 2.2) * 0.32;
        return [ca * r - sa * s * w, y, sa * r + ca * s * w];
      },
      (u, v) => {
        const s = u * 2 - 1;
        return [ca * (0.06 + v * 0.12) - sa * s * 0.04, topY + v * 0.25, sa * (0.06 + v * 0.12) + ca * s * 0.04];
      }
    );
    addMeshPart(group, sepalData, sepalMat, {
      delay: 0.18 + sp * 0.015,
      duration: 0.14,
      partKind: 0,
      seed: sp / 5,
    });
  }

  // Deep velvety wine-crimson to luminous scarlet-rose palette
  const roseMat = createBotanicalMaterial(
    { base: '#38020b', mid: '#b50722', tip: '#f51b3f', rim: '#ff7d96' },
    { veinFreq: 12.0 },
    sharedUniforms
  );

  // 42 lush Fibonacci-spiraled rose petals with rolled romantic lips
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const numPetals = 42;

  for (let p = 0; p < numPetals; p++) {
    const frac = p / (numPetals - 1);
    const theta = p * goldenAngle;

    // Tight inner velvet swirl -> wide gracefully recurved outer petals
    const open = 0.16 + 1.05 * Math.pow(frac, 0.88);
    const pHeight = 0.78 + frac * 0.72;
    const pWidth = 0.36 + Math.pow(frac, 0.8) * 0.86;
    const baseR = 0.07 + frac * 0.88;

    const petalData = buildParametricSurface(
      16,
      28,
      (u, v) => {
        const s = u * 2 - 1;
        // Heart-like subtle dip + romantic rolled outer lip
        const rimWave = Math.cos(s * Math.PI * 0.5) * 0.08 * Math.pow(v, 2.0);
        const curlOut = Math.pow(Math.max(0, v - 0.58), 2.0) * (1.55 * frac + 0.2);
        const r = baseR + Math.sin(v * Math.PI * 0.62) * open * 1.15 + curlOut;
        const y =
          topY +
          v * pHeight +
          rimWave -
          Math.pow(Math.max(0, v - 0.66), 2.0) * (1.18 * frac + 0.12);

        const shapeProfile = Math.sin(v * Math.PI * 0.82 + 0.18) * (1.0 - 0.08 * s * s);
        const arc = s * (pWidth / Math.max(r, 0.22)) * shapeProfile;
        const a = theta + arc;
        return [Math.cos(a) * r, y, Math.sin(a) * r];
      },
      (u, v) => {
        const s = u * 2 - 1;
        const a = theta + s * 0.08;
        const r = 0.01 + v * 0.028;
        return [Math.cos(a) * r, topY + v * 0.28, Math.sin(a) * r];
      }
    );

    addMeshPart(group, petalData, roseMat, {
      delay: 0.20 + frac * 0.36,
      duration: 0.24,
      partKind: 1,
      seed: frac,
    });
  }

  return group;
}

export const FLOWERS = [
  {
    id: 'spider-lily',
    name: 'Red Spider Lily',
    latin: 'Lycoris radiata',
    accent: '#ff3b4e',
    bgColor: '#030308',
    cameraPos: [0, 1.25, 8.8],
    cameraTarget: [0, 0.35, 0],
    moon: { center: [3.6, 3.0, -6.5], radius: 2.8, color: '#ff2838', halo: '#990b1c', crescent: false },
    emberColor: '#ff5263',
    scaleFreqs: [220, 233.08, 293.66, 329.63, 415.3, 440, 587.33],
    filename: 'spider_lily.py',
    build: buildSpiderLily,
  },
  {
    id: 'sakura',
    name: 'Sakura Blossom',
    latin: 'Prunus serrulata',
    accent: '#ff82b2',
    bgColor: '#05040b',
    cameraPos: [0.1, 1.15, 8.4],
    cameraTarget: [0.1, 0.35, 0],
    moon: { center: [-3.4, 3.0, -6.5], radius: 2.7, color: '#f5eeff', halo: '#7060b8', crescent: true },
    emberColor: '#ffb3d1',
    scaleFreqs: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25],
    filename: 'sakura_bloom.py',
    build: buildSakura,
  },
  {
    id: 'lotus',
    name: 'Bioluminescent Lotus',
    latin: 'Nelumbo nucifera',
    accent: '#28f0e6',
    bgColor: '#02070c',
    cameraPos: [0, 1.9, 8.6],
    cameraTarget: [0, 0.15, 0],
    moon: { center: [3.2, 3.1, -6.5], radius: 2.5, color: '#6beeff', halo: '#1e58b8', crescent: false },
    emberColor: '#4ffcf0',
    scaleFreqs: [196.0, 246.94, 293.66, 349.23, 440.0, 493.88, 587.33],
    filename: 'bio_lotus.py',
    build: buildLotus,
  },
  {
    id: 'red-rose',
    name: 'Velvet Red Rose',
    latin: 'Rosa gallica',
    accent: '#f01e41',
    bgColor: '#050207',
    cameraPos: [0, 1.55, 8.2],
    cameraTarget: [0, 0.3, 0],
    moon: { center: [3.3, 3.05, -6.5], radius: 2.7, color: '#ff4260', halo: '#8f0a22', crescent: false },
    emberColor: '#ff5c77',
    scaleFreqs: [293.66, 329.63, 369.99, 440.0, 493.88, 554.37, 659.25], // Romantic Dmaj7 / F#m
    filename: 'velvet_red_rose.py',
    build: buildRedRose,
  },
  {
    id: 'blue-rose',
    name: 'Midnight Blue Rose',
    latin: 'Rosa caerulea',
    accent: '#4da6ff',
    bgColor: '#02040d',
    cameraPos: [0, 1.5, 8.2],
    cameraTarget: [0, 0.25, 0],
    moon: { center: [-3.3, 3.1, -6.5], radius: 2.6, color: '#cce8ff', halo: '#2353c4', crescent: false },
    emberColor: '#75c4ff',
    scaleFreqs: [220.0, 261.63, 329.63, 392.0, 493.88, 523.25, 659.25],
    filename: 'midnight_rose.py',
    build: buildBlueRose,
  },
  {
    id: 'sunflower',
    name: 'Celestial Sunflower',
    latin: 'Helianthus annuus',
    accent: '#ffc436',
    bgColor: '#060409',
    cameraPos: [0, 1.1, 8.6],
    cameraTarget: [0, 0.35, 0],
    moon: { center: [3.4, 3.1, -6.5], radius: 2.8, color: '#ffd866', halo: '#bf590a', crescent: false },
    emberColor: '#ffd452',
    scaleFreqs: [246.94, 293.66, 369.99, 440.0, 554.37, 587.33, 739.99],
    filename: 'celestial_sunflower.py',
    build: buildSunflower,
  },
];
