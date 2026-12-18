export const ambientStarVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uGrowth;
  uniform float uWind;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aAlpha;
  attribute float aSeed;
  attribute float aIsFirefly;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float alpha = aAlpha * smoothstep(0.0, 0.15, uGrowth);

    if (aIsFirefly > 0.5) {
      float cycle = fract(uTime * (0.045 + aSeed * 0.05) * max(0.35, uWind) + aSeed);
      float life = sin(cycle * 3.14159265);
      pos.y = mix(-2.6, 3.4, cycle);
      pos.x += sin(uTime * 0.9 + aSeed * 18.0) * 0.45 * uWind;
      pos.z += cos(uTime * 0.8 + aSeed * 15.0) * 0.45 * uWind;
      alpha *= life * smoothstep(0.25, 0.55, uGrowth);
    } else {
      float twinkle = 0.6 + 0.4 * sin(uTime * (1.2 + aSeed * 2.0) + aSeed * 30.0);
      alpha *= twinkle;
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float sz = aSize * uPixelRatio * (120.0 / max(-mvPos.z, 1.0));
    gl_PointSize = clamp(sz, 1.2, 6.5);

    vColor = aColor;
    vAlpha = alpha;
  }
`;

export const ambientStarFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;
    float glow = exp(-d * d * 8.0) * smoothstep(1.0, 0.2, d);
    gl_FragColor = vec4(vColor, vAlpha * glow);
  }
`;

export const touchParticleVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute vec3 aVelocity;
  attribute vec3 aColor;
  attribute float aBirth;
  attribute float aLife;
  attribute float aSize;
  attribute float aSeed;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float age = uTime - aBirth;
    if (age < 0.0 || age >= aLife) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = aColor;
      return;
    }

    float p = age / aLife;
    // Smooth decelerating run + organic swirling drift
    float travel = 1.0 - pow(1.0 - p, 2.2);
    vec3 swirl = vec3(
      sin(age * 4.5 + aSeed * 18.0),
      cos(age * 3.8 + aSeed * 14.0) * 0.5 + 0.35,
      cos(age * 4.2 + aSeed * 21.0)
    ) * (0.28 * p);

    vec3 pos = position + aVelocity * (travel * aLife) + swirl;

    float fadeIn = smoothstep(0.0, 0.08, p);
    float fadeOut = 1.0 - smoothstep(0.28, 1.0, p);
    float twinkle = 0.8 + 0.2 * sin(age * 16.0 + aSeed * 30.0);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float sizeScale = mix(1.05, 0.28, p);
    float sz = aSize * sizeScale * uPixelRatio * (180.0 / max(-mvPos.z, 1.0));
    gl_PointSize = clamp(sz, 1.5, 24.0);

    vColor = aColor * (1.25 - 0.35 * p);
    vAlpha = fadeIn * fadeOut * twinkle;
  }
`;

export const touchParticleFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float edge = smoothstep(1.0, 0.2, d);
    float core = exp(-d * d * 7.5);
    float halo = pow(max(0.0, 1.0 - d), 2.2) * 0.45;
    float intensity = (core + halo) * edge;

    vec3 col = mix(vColor, vec3(1.0), core * 0.35);
    gl_FragColor = vec4(col, vAlpha * intensity);
  }
`;
