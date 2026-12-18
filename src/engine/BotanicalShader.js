export const botanicalVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uGrowth;
  uniform float uBurst;
  uniform float uWind;
  uniform vec3 uPointer3D;
  uniform float uPointerActive;

  attribute vec3 aBudPos;
  attribute vec3 aBudNormal;
  attribute float aDelay;
  attribute float aDuration;
  attribute float aPartKind; // 0 = stem/branch/leaf, 1 = petal, 2 = stamen/anther, 3 = seed-disc
  attribute float aSeed;
  attribute vec3 aScatter;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vGrow;
  varying float vPartKind;
  varying float vBurst;

  float easeOutCubic(float x) {
    float inv = 1.0 - clamp(x, 0.0, 1.0);
    return 1.0 - inv * inv * inv;
  }

  float easeOutBack(float x) {
    float t = clamp(x, 0.0, 1.0);
    float c1 = 1.45;
    float c3 = c1 + 1.0;
    return 1.0 + c3 * pow(t - 1.0, 3.0) + c1 * pow(t - 1.0, 2.0);
  }

  void main() {
    vUv = uv;
    vPartKind = aPartKind;
    vBurst = uBurst;

    float raw = clamp((uGrowth - aDelay) / max(aDuration, 0.001), 0.0, 1.0);
    float grow = easeOutCubic(raw);
    vGrow = grow;

    vec3 pos = position;
    vec3 norm = normal;

    // Petals smoothly unfurl in 3D from closed bud -> full sculpted bloom
    if (aPartKind > 0.5 && aPartKind < 1.5) {
      float unfurl = mix(grow, easeOutBack(raw), 0.35);
      pos = mix(aBudPos, position, unfurl);
      norm = normalize(mix(aBudNormal, normal, clamp(unfurl, 0.0, 1.0)));

      // Delicate breeze wave along petal length
      float tipWeight = pow(uv.y, 1.5);
      float breeze = sin(uTime * 1.45 + aSeed * 6.2831 + uv.y * 2.2) * 0.065 * tipWeight * uWind * grow;
      pos.y += breeze;
      pos.x += cos(uTime * 1.05 + aSeed * 4.5) * 0.03 * tipWeight * uWind * grow;
    }
    // Stems & leaves grow upward along uv.y
    else if (aPartKind < 0.5) {
      float hFactor = clamp((pos.y + 3.2) / 5.0, 0.0, 1.0);
      pos.x += sin(uTime * 1.0 + pos.y * 0.45) * 0.05 * hFactor * uWind;
      pos.z += cos(uTime * 0.8 + pos.y * 0.4) * 0.035 * hFactor * uWind;
    }
    // Stamens & anthers sway gracefully
    else if (aPartKind > 1.5 && aPartKind < 2.5) {
      pos = mix(aBudPos, position, grow);
      float tipWeight = pow(uv.y, 1.4);
      pos.x += sin(uTime * 1.9 + aSeed * 9.0) * 0.055 * tipWeight * uWind * grow;
      pos.z += cos(uTime * 1.6 + aSeed * 9.0) * 0.055 * tipWeight * uWind * grow;
    }
    // Seed disc scales in smoothly
    else {
      pos = mix(aBudPos, position, grow);
    }

    // Gentle 3D cursor breeze interaction
    if (uPointerActive > 0.01) {
      vec3 toVert = pos - uPointer3D;
      float d = length(toVert);
      float radius = 2.4;
      if (d < radius) {
        float s = pow(1.0 - d / radius, 2.0) * uPointerActive * 0.45;
        vec3 dir = normalize(toVert + vec3(0.0001, 0.001, 0.0));
        pos += dir * s;
      }
    }

    // Optional Stardust Dissolve (only when triggered)
    if (uBurst > 0.001) {
      float b = easeOutCubic(uBurst);
      pos += aScatter * (5.5 * b);
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vNormalView = normalize(normalMatrix * norm);
    vViewDir = normalize(-mvPos.xyz);
  }
`;

export const botanicalFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorBase;
  uniform vec3 uColorMid;
  uniform vec3 uColorTip;
  uniform vec3 uColorRim;
  uniform float uVeinFreq;
  uniform float uIsAnther;
  uniform float uIsDisc;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vGrow;
  varying float vPartKind;
  varying float vBurst;

  void main() {
    if (vGrow <= 0.005) discard;
    if (vBurst >= 0.98) discard;

    // Progressive growth clipping along uv.y for stems, leaves, and stamens
    float reveal = 1.0;
    float edgeGlow = 0.0;
    if (vPartKind < 0.5 || (vPartKind > 1.5 && vPartKind < 2.5)) {
      float head = vGrow * 1.08;
      reveal = smoothstep(vUv.y - 0.05, vUv.y + 0.01, head);
      if (reveal <= 0.01) discard;
      edgeGlow = smoothstep(0.14, 0.0, abs(head - vUv.y)) * step(vGrow, 0.98);
    } else if (vPartKind > 0.5 && vPartKind < 1.5) {
      // Petals fade in silky from base to tip as they unfurl
      reveal = smoothstep(0.0, 0.18, vGrow) * smoothstep(vUv.y * 0.65, vUv.y * 0.65 + 0.25, vGrow + 0.15);
      if (reveal <= 0.01) discard;
    }

    vec3 n = normalize(vNormalView);
    if (!gl_FrontFacing) n = -n;
    float ndotv = clamp(abs(dot(n, normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.2);

    // Rich botanical color gradient
    float t = clamp(vUv.y, 0.0, 1.0);
    vec3 col = t < 0.5
      ? mix(uColorBase, uColorMid, t * 2.0)
      : mix(uColorMid, uColorTip, (t - 0.5) * 2.0);

    // Delicate petal veins & center midrib glow
    if (vPartKind > 0.5 && vPartKind < 1.5) {
      float uCentered = abs(vUv.x - 0.5) * 2.0; // 0 at center, 1 at edge
      float veins = pow(0.5 + 0.5 * cos(vUv.x * 3.14159265 * uVeinFreq), 4.0);
      float midrib = exp(-uCentered * uCentered * 18.0) * (1.0 - t * 0.6);
      float marginGlow = pow(uCentered, 2.5);

      col = mix(col, uColorRim, veins * 0.14 + marginGlow * 0.26 + midrib * 0.18);
      col += uColorRim * (fresnel * 0.42);

      // Soft translucent silky alpha
      float edgeFeather = 1.0 - smoothstep(0.88, 1.0, uCentered);
      float tipFeather = 1.0 - smoothstep(0.94, 1.0, t);
      float alpha = (0.72 + 0.24 * fresnel) * reveal * edgeFeather * tipFeather;
      alpha *= (1.0 - vBurst);
      gl_FragColor = vec4(col, alpha);
      return;
    }

    // Golden-angle Fibonacci spiral texture for Sunflower seed disc
    if (uIsDisc > 0.5) {
      vec2 p = vUv - vec2(0.5);
      float r = length(p) * 2.0;
      if (r > 1.0) discard;
      float angle = atan(p.y, p.x);
      float spiral1 = 0.5 + 0.5 * sin(r * 42.0 - angle * 13.0);
      float spiral2 = 0.5 + 0.5 * sin(r * 42.0 + angle * 21.0);
      float seedCell = pow(spiral1 * spiral2, 0.7);
      col = mix(uColorBase, uColorTip, r * 0.85) * (0.65 + 0.55 * seedCell);
      col += uColorRim * fresnel * 0.45;
      float alpha = reveal * smoothstep(1.0, 0.92, r) * (1.0 - vBurst);
      gl_FragColor = vec4(col, alpha);
      return;
    }

    // Stems, leaves, stamens, and glowing anthers
    col += uColorRim * (fresnel * 0.55 + edgeGlow * 0.85);
    if (uIsAnther > 0.5) {
      col *= 1.35;
    }
    float alpha = (0.88 + 0.12 * fresnel) * reveal * (1.0 - vBurst);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const moonShaderVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const moonShaderFragment = /* glsl */ `
  uniform vec3 uMoonColor;
  uniform vec3 uHaloColor;
  uniform float uCrescent;
  uniform float uGrowth;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    float fade = smoothstep(0.0, 0.14, uGrowth);

    // Soft atmospheric outer halo
    float halo = exp(-d * d * 2.8) * 0.42;

    // Crisp soft-edged moon disc
    float disc = smoothstep(0.46, 0.41, d);
    if (uCrescent > 0.5) {
      float shadow = smoothstep(0.36, 0.41, length(p - vec2(0.16, 0.08)));
      disc *= shadow;
    }

    vec3 col = uHaloColor * halo + uMoonColor * disc * 0.95;
    float alpha = clamp(halo + disc, 0.0, 1.0) * fade;
    if (alpha <= 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const waterRippleFragment = /* glsl */ `
  uniform float uTime;
  uniform float uGrowth;
  uniform vec3 uRippleColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float fade = smoothstep(0.02, 0.18, uGrowth) * (1.0 - smoothstep(0.55, 1.0, r));
    float wave = sin(r * 28.0 - uTime * 2.2);
    float rings = smoothstep(0.65, 0.98, wave) * (1.0 - r * 0.75);
    float centerGlow = exp(-r * r * 14.0) * 0.5;

    float alpha = (rings * 0.55 + centerGlow) * fade;
    if (alpha <= 0.003) discard;
    gl_FragColor = vec4(uRippleColor * (0.9 + rings * 0.4), alpha);
  }
`;
