import * as THREE from 'three';

function createScatterAttr(count, seedBase = 1) {
  const arr = new Float32Array(count * 3);
  let s = seedBase >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const mag = 0.6 + rand() * 1.1;
    arr[i * 3] = Math.sin(phi) * Math.cos(theta) * mag;
    arr[i * 3 + 1] = Math.cos(phi) * mag + 0.35;
    arr[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * mag;
  }
  return arr;
}

export function attachBotanicalAttributes(geometry, opts) {
  const count = geometry.attributes.position.count;
  const {
    budPositions = null,
    budNormals = null,
    delay = 0,
    duration = 0.15,
    partKind = 1,
    seed = 0.5,
  } = opts;

  const posArr = geometry.attributes.position.array;
  const normArr = geometry.attributes.normal.array;

  const aBudPos = budPositions || new Float32Array(posArr);
  const aBudNormal = budNormals || new Float32Array(normArr);
  const aDelay = new Float32Array(count).fill(delay);
  const aDuration = new Float32Array(count).fill(duration);
  const aPartKind = new Float32Array(count).fill(partKind);
  const aSeed = new Float32Array(count).fill(seed);
  const aScatter = createScatterAttr(count, Math.floor(seed * 99999) + 17);

  geometry.setAttribute('aBudPos', new THREE.BufferAttribute(aBudPos, 3));
  geometry.setAttribute('aBudNormal', new THREE.BufferAttribute(aBudNormal, 3));
  geometry.setAttribute('aDelay', new THREE.BufferAttribute(aDelay, 1));
  geometry.setAttribute('aDuration', new THREE.BufferAttribute(aDuration, 1));
  geometry.setAttribute('aPartKind', new THREE.BufferAttribute(aPartKind, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(aScatter, 3));

  return geometry;
}

/**
 * Builds a smooth tapered 3D tube along a list of Vector3 control points.
 */
export function buildTaperedTube(points, rStart, rEnd, tubularSegments = 40, radialSegments = 10, originPoint = null) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const positions = [];
  const budPositions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = rStart + (rEnd - rStart) * t;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      const px = pt.x + radius * (cos * N.x + sin * B.x);
      const py = pt.y + radius * (cos * N.y + sin * B.y);
      const pz = pt.z + radius * (cos * N.z + sin * B.z);

      positions.push(px, py, pz);
      if (originPoint) {
        budPositions.push(originPoint.x, originPoint.y, originPoint.z);
      } else {
        budPositions.push(px, py, pz);
      }
      uvs.push(j / radialSegments, t);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return {
    geometry: geo,
    budPositions: new Float32Array(budPositions),
  };
}

/**
 * Builds a high-resolution parametric 3D petal surface from a sampler(u, v)
 * where u in [0, 1] is across width (0.5 = center spine) and v in [0, 1] is base -> tip.
 * Also samples budSampler(u, v) for smooth 3D unfurling.
 */
export function buildParametricSurface(uSegs, vSegs, bloomSampler, budSampler = null) {
  const count = (uSegs + 1) * (vSegs + 1);
  const positions = new Float32Array(count * 3);
  const budPositions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = [];

  let ptr3 = 0;
  let ptr2 = 0;
  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const p = bloomSampler(u, v);
      positions[ptr3] = p[0];
      positions[ptr3 + 1] = p[1];
      positions[ptr3 + 2] = p[2];

      if (budSampler) {
        const bp = budSampler(u, v);
        budPositions[ptr3] = bp[0];
        budPositions[ptr3 + 1] = bp[1];
        budPositions[ptr3 + 2] = bp[2];
      } else {
        budPositions[ptr3] = p[0];
        budPositions[ptr3 + 1] = p[1];
        budPositions[ptr3 + 2] = p[2];
      }

      uvs[ptr2] = u;
      uvs[ptr2 + 1] = v;
      ptr3 += 3;
      ptr2 += 2;
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = (iv + 1) * (uSegs + 1) + iu;
      const c = (iv + 1) * (uSegs + 1) + (iu + 1);
      const d = iv * (uSegs + 1) + (iu + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Compute bud normals first on temporary geometry
  let budNormals;
  if (budSampler) {
    const budGeo = new THREE.BufferGeometry();
    budGeo.setAttribute('position', new THREE.BufferAttribute(budPositions, 3));
    budGeo.setIndex(indices);
    budGeo.computeVertexNormals();
    budNormals = new Float32Array(budGeo.attributes.normal.array);
    budGeo.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return {
    geometry: geo,
    budPositions,
    budNormals: budNormals || new Float32Array(geo.attributes.normal.array),
  };
}

/**
 * Builds a graceful sculpted 3D leaf anchored at basePos.
 */
export function buildLeafMesh(basePos, yawAngle, pitchLift, length, maxWidth) {
  const ca = Math.cos(yawAngle);
  const sa = Math.sin(yawAngle);
  return buildParametricSurface(12, 24, (u, v) => {
    const s = u * 2 - 1; // -1..1
    const w = Math.sin(v * Math.PI) * Math.pow(1 - v * 0.45, 0.7) * maxWidth;
    const lx = v * length;
    const lz = s * w;
    const archY = Math.sin(v * Math.PI * 0.85) * length * pitchLift - v * v * 0.25 + Math.abs(s) * 0.055 * Math.sin(v * Math.PI);
    return [
      basePos[0] + lx * ca - lz * sa,
      basePos[1] + archY,
      basePos[2] + lx * sa + lz * ca,
    ];
  });
}
