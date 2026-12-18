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
