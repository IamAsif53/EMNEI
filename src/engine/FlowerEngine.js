import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  ambientStarVertexShader,
  ambientStarFragmentShader,
  touchParticleVertexShader,
  touchParticleFragmentShader,
} from './ParticleShaders.js';
import { moonShaderVertex, moonShaderFragment } from './BotanicalShader.js';

export const VIDEO_DURATION_SEC = 18.0;

export function getStageForTimeline(t) {
  if (t < 0.09) return { id: 'sky', label: 'Starry Night', lineKey: 'stars' };
  if (t < 0.24) return { id: 'stem', label: 'Growing Stem', lineKey: 'stem' };
  if (t < 0.54) return { id: 'petals', label: 'Unfurling Petals', lineKey: 'petals' };
  if (t < 0.72) return { id: 'stamens', label: 'Golden Stamens', lineKey: 'stamens' };
  if (t < 0.85) return { id: 'bloom', label: 'Full 3D Bloom', lineKey: 'bloom' };
  return { id: 'finale', label: 'Stardust Finale', lineKey: 'finish' };
}

export class FlowerEngine {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030308);
    this.scene.fog = new THREE.FogExp2(0x030308, 0.018);

    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 0.1, 100);
    this.camera.position.set(0, 1.25, 8.8);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    // Subtle HDR bloom that enhances glowing rims without blowing out petal detail
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.14,
      0.35,
      0.55
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.0;
    this.controls.maxDistance = 16.0;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.target.set(0, 0.35, 0);

    // Shared uniforms passed into every botanical mesh shader
    this.sharedUniforms = {
      uTime: { value: 0 },
      uGrowth: { value: 0 },
      uBurst: { value: 0 },
      uWind: { value: 1.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uPointer3D: { value: new THREE.Vector3() },
      uPointerActive: { value: 0 },
    };

    // Raycast interaction plane
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2(99, 99);
    this.pointerPlane = new THREE.Plane();
    this.pointerHit = new THREE.Vector3();
    this.pointerStrength = 0;
    this.lastPointerMove = 0;

    // Playback state — holds indefinitely in Full 3D Bloom unless user clicks Stardust or enables Auto Finale
    this.playing = true;
    this.timeline = 0;
    this.speed = 1.0;
    this.autoFinale = false;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this.flowerGroup = null;
    this.backdropGroup = null;
    this.moonMesh = null;
    this.currentFlower = null;
    this.rafId = null;

    // Interactive touch-spark ring buffer (spawns glowing running particles on every touch)
    this.maxTouchParticles = 900;
    this.touchCursor = 0;
    this.isPointerDown = false;
    this.lastTouchTrailTime = 0;
    this._initTouchParticles();

    this._bindEvents();
    this._animate();
  }

  _initTouchParticles() {
    const count = this.maxTouchParticles;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const births = new Float32Array(count).fill(-999);
    const lives = new Float32Array(count).fill(1.4);
    const sizes = new Float32Array(count).fill(0.24);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) seeds[i] = Math.random();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aBirth', new THREE.BufferAttribute(births, 1));
    geo.setAttribute('aLife', new THREE.BufferAttribute(lives, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: touchParticleVertexShader,
      fragmentShader: touchParticleFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uPixelRatio: this.sharedUniforms.uPixelRatio,
      },
    });

    this.touchGeo = geo;
    this.touchMat = mat;
    this.touchMesh = new THREE.Points(geo, mat);
    this.touchMesh.frustumCulled = false;
    this.scene.add(this.touchMesh);
  }

  _projectClientTo3D(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.lastPointerMove = performance.now();

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    this.pointerPlane.setFromNormalAndCoplanarPoint(camDir, this.controls.target);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.pointerPlane, hit)) {
      return hit;
    }
    return null;
  }

  spawnTouchParticles(clientX, clientY, count = 34) {
    const hit = this._projectClientTo3D(clientX, clientY);
    if (!hit || !this.touchGeo) return;

    const posAttr = this.touchGeo.attributes.position;
    const velAttr = this.touchGeo.attributes.aVelocity;
    const colAttr = this.touchGeo.attributes.aColor;
    const birthAttr = this.touchGeo.attributes.aBirth;
    const lifeAttr = this.touchGeo.attributes.aLife;
    const sizeAttr = this.touchGeo.attributes.aSize;

    const accent = new THREE.Color(this.currentFlower?.accent || '#ff4d67');
    const gold = new THREE.Color('#ffd86b');
    const ember = new THREE.Color(this.currentFlower?.emberColor || '#ffffff');

    for (let i = 0; i < count; i++) {
      const idx = this.touchCursor;
      this.touchCursor = (this.touchCursor + 1) % this.maxTouchParticles;

      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.25) * Math.PI;
      const speed = 0.75 + Math.random() * 1.95;

      const vx = Math.cos(angle) * Math.cos(elev) * speed;
      const vy = Math.sin(elev) * speed + 0.45;
      const vz = Math.sin(angle) * Math.cos(elev) * speed;

      const jitter = 0.08;
      posAttr.setXYZ(
        idx,
        hit.x + (Math.random() - 0.5) * jitter,
        hit.y + (Math.random() - 0.5) * jitter,
        hit.z + (Math.random() - 0.5) * jitter
      );
      velAttr.setXYZ(idx, vx, vy, vz);

      const pick = Math.random();
      const c = pick < 0.55 ? accent : pick < 0.82 ? ember : gold;
      colAttr.setXYZ(idx, c.r, c.g, c.b);

      birthAttr.setX(idx, this.elapsed);
      lifeAttr.setX(idx, 1.0 + Math.random() * 0.75);
      sizeAttr.setX(idx, 0.16 + Math.random() * 0.22);
    }

    posAttr.needsUpdate = true;
    velAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    birthAttr.needsUpdate = true;
    lifeAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
  }

  _bindEvents() {
    this._onResize = () => {
      if (!this.container) return;
      this.width = this.container.clientWidth || window.innerWidth;
      this.height = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.composer.setSize(this.width, this.height);
      this.bloomPass.resolution.set(this.width, this.height);
      this.sharedUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
    };
    window.addEventListener('resize', this._onResize);

    const updatePointer = (clientX, clientY) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.lastPointerMove = performance.now();
    };

    this._onPointerDown = (e) => {
      this.isPointerDown = true;
      this.spawnTouchParticles(e.clientX, e.clientY, 38);
      this.callbacks.onTouchBurst?.();
    };
    this._onPointerMove = (e) => {
      updatePointer(e.clientX, e.clientY);
      const now = performance.now();
      if ((this.isPointerDown || e.pointerType === 'touch') && now - this.lastTouchTrailTime > 36) {
        this.lastTouchTrailTime = now;
        this.spawnTouchParticles(e.clientX, e.clientY, 8);
      }
    };
    this._onPointerUp = () => {
      this.isPointerDown = false;
    };
    this._onPointerLeave = () => {
      this.isPointerDown = false;
      this.lastPointerMove = 0;
    };

    this.renderer.domElement.addEventListener('pointerdown', this._onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.renderer.domElement.addEventListener('pointerleave', this._onPointerLeave);
  }

  _disposeGroup(group) {
    if (!group) return;
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.scene.remove(group);
  }

  _buildBackdrop(flowerDef) {
    const group = new THREE.Group();

    // Smooth atmospheric glowing moon shader
    const m = flowerDef.moon;
    const moonGeo = new THREE.PlaneGeometry(m.radius * 2.2, m.radius * 2.2);
    const moonMat = new THREE.ShaderMaterial({
      vertexShader: moonShaderVertex,
      fragmentShader: moonShaderFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMoonColor: { value: new THREE.Color(m.color) },
        uHaloColor: { value: new THREE.Color(m.halo) },
        uCrescent: { value: m.crescent ? 1.0 : 0.0 },
        uGrowth: this.sharedUniforms.uGrowth,
      },
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonMesh.position.set(m.center[0], m.center[1], m.center[2]);
    group.add(this.moonMesh);

    // Crisp pinpoint background stars + subtle delicate firefly motes
    const starCount = 700;
    const fireflyCount = 120;
    const total = starCount + fireflyCount;

    const positions = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const alphas = new Float32Array(total);
    const seeds = new Float32Array(total);
    const isFirefly = new Float32Array(total);
    const colors = new Float32Array(total * 3);

    const emberCol = new THREE.Color(flowerDef.emberColor || '#ffffff');

    for (let i = 0; i < total; i++) {
      const fire = i >= starCount;
      isFirefly[i] = fire ? 1.0 : 0.0;
      seeds[i] = Math.random();

      if (!fire) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const dist = 14 + Math.random() * 14;
        positions[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = dist * Math.cos(phi) * 0.8 + 0.5;
        positions[i * 3 + 2] = dist * Math.sin(phi) * Math.sin(theta);
        sizes[i] = 0.09 + Math.random() * 0.14;
        alphas[i] = 0.35 + Math.random() * 0.55;
        colors[i * 3] = 0.85 + Math.random() * 0.15;
        colors[i * 3 + 1] = 0.88 + Math.random() * 0.12;
        colors[i * 3 + 2] = 1.0;
      } else {
        const a = Math.random() * Math.PI * 2;
        const r = 1.1 + Math.random() * 3.4;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 5.0;
        positions[i * 3 + 2] = Math.sin(a) * r;
        sizes[i] = 0.12 + Math.random() * 0.14;
        alphas[i] = 0.45 + Math.random() * 0.4;
        colors[i * 3] = emberCol.r;
        colors[i * 3 + 1] = emberCol.g;
        colors[i * 3 + 2] = emberCol.b;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    starGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    starGeo.setAttribute('aIsFirefly', new THREE.BufferAttribute(isFirefly, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.ShaderMaterial({
      vertexShader: ambientStarVertexShader,
      fragmentShader: ambientStarFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uGrowth: this.sharedUniforms.uGrowth,
        uWind: this.sharedUniforms.uWind,
        uPixelRatio: this.sharedUniforms.uPixelRatio,
      },
    });

    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    group.add(stars);

    return group;
  }

  loadFlower(flowerDef) {
    this.currentFlower = flowerDef;
    this._disposeGroup(this.flowerGroup);
    this._disposeGroup(this.backdropGroup);

    const bgColor = new THREE.Color(flowerDef.bgColor || '#030308');
    this.scene.background = bgColor;
    this.scene.fog.color.copy(bgColor);

    this.backdropGroup = this._buildBackdrop(flowerDef);
    this.scene.add(this.backdropGroup);

    this.flowerGroup = flowerDef.build(this.sharedUniforms);
    this.scene.add(this.flowerGroup);

    this.resetCamera();
    this.replay();
  }

  resetCamera() {
    const camPos = this.currentFlower?.cameraPos || [0, 1.25, 8.8];
    const target = this.currentFlower?.cameraTarget || [0, 0.35, 0];
    this.camera.position.set(camPos[0], camPos[1], camPos[2]);
    this.controls.target.set(target[0], target[1], target[2]);
    this.controls.update();
  }

  replay() {
    this.timeline = 0;
    this.playing = true;
    this._syncUniformsFromTimeline();
    this.callbacks.onPlayState?.(true);
  }

  setPlaying(isPlaying) {
    this.playing = isPlaying;
    this.callbacks.onPlayState?.(isPlaying);
  }

  setTimeline(t) {
    this.timeline = THREE.MathUtils.clamp(t, 0, 1);
    this._syncUniformsFromTimeline();
  }

  triggerBurst() {
    this.timeline = 0.85;
    this.playing = true;
    this._syncUniformsFromTimeline();
    this.callbacks.onPlayState?.(true);
  }

  setBloomStrength(val) {
    this.bloomPass.strength = val;
  }

  setWind(val) {
    this.sharedUniforms.uWind.value = val;
  }

  setSpeed(val) {
    this.speed = val;
  }

  setAutoOrbit(enabled) {
    this.controls.autoRotate = enabled;
  }

  setAutoFinale(enabled) {
    this.autoFinale = enabled;
    if (enabled && this.timeline >= 0.82) {
      this.playing = true;
      this.callbacks.onPlayState?.(true);
    }
  }

  _syncUniformsFromTimeline() {
    const t = this.timeline;
    const growth = THREE.MathUtils.clamp(t / 0.82, 0, 1);
    const burst = t > 0.85 ? THREE.MathUtils.clamp((t - 0.85) / 0.15, 0, 1) : 0;

    this.sharedUniforms.uGrowth.value = growth;
    this.sharedUniforms.uBurst.value = burst;

    const stage = getStageForTimeline(t);
    this.callbacks.onTimelineUpdate?.(t, stage);
  }

  _updatePointerField(dt) {
    const recentlyMoved = performance.now() - this.lastPointerMove < 1200;
    const targetStrength = recentlyMoved ? 1.0 : 0.0;
    this.pointerStrength += (targetStrength - this.pointerStrength) * Math.min(1, dt * 6);

    if (this.pointerStrength > 0.01) {
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      this.pointerPlane.setFromNormalAndCoplanarPoint(camDir, this.controls.target);
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      if (this.raycaster.ray.intersectPlane(this.pointerPlane, this.pointerHit)) {
        this.sharedUniforms.uPointer3D.value.copy(this.pointerHit);
      }
    }
    this.sharedUniforms.uPointerActive.value = this.pointerStrength;
  }

  _animate() {
    this.rafId = requestAnimationFrame(() => this._animate());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;
    this.sharedUniforms.uTime.value = this.elapsed;

    // Billboard moon softly toward camera
    if (this.moonMesh) {
      this.moonMesh.quaternion.copy(this.camera.quaternion);
    }

    this._updatePointerField(dt);

    if (this.playing) {
      const prevT = this.timeline;
      this.timeline += (dt * this.speed) / VIDEO_DURATION_SEC;

      if (!this.autoFinale && this.timeline >= 0.83) {
        this.timeline = 0.83;
      } else if (this.timeline >= 1.0) {
        this.timeline = 0.0;
      }

      if (this.timeline !== prevT) {
        this._syncUniformsFromTimeline();
      }
    }

    this.controls.update();
    this.composer.render();
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this._onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this._onPointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this._onPointerLeave);
    if (this.touchGeo) this.touchGeo.dispose();
    if (this.touchMat) this.touchMat.dispose();
    this._disposeGroup(this.flowerGroup);
    this._disposeGroup(this.backdropGroup);
    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
