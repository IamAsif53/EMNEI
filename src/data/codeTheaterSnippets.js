export function getCodeLinesForFlower(flower) {
  const configs = {
    'spider-lily': {
      title: 'Red Spider Lily',
      petalsDesc: '6 curled ruffled ribbons',
      stamensDesc: '7 sweeping golden anthers',
      palette: 'crimson_to_blush',
      extra: 'wave = 0.055 * np.sin(u * np.pi * 8)',
    },
    sakura: {
      title: 'Sakura Blossom',
      petalsDesc: '3 layered 5-petal clusters',
      stamensDesc: 'rose-gold blossom crowns',
      palette: 'sakura_pink_ivory',
      extra: 'notch = 1 - 0.22 * np.exp(-(v/.2)**2)',
    },
    lotus: {
      title: 'Bioluminescent Lotus',
      petalsDesc: '24 sacred cupped petals',
      stamensDesc: 'golden pod & cyan halo',
      palette: 'cyan_to_orchid',
      extra: 'rings = water_ripples(y=-1.65)',
    },
    'blue-rose': {
      title: 'Midnight Blue Rose',
      petalsDesc: '36 Fibonacci petals',
      stamensDesc: 'frost-cyan dew core',
      palette: 'sapphire_to_ice',
      extra: 'theta = p * np.pi * (3 - 5**0.5)',
    },
    sunflower: {
      title: 'Celestial Sunflower',
      petalsDesc: '32 golden ray petals',
      stamensDesc: '3200 seed florets',
      palette: 'amber_to_sunlight',
      extra: 'theta = i * 2.39996; r = sqrt(u)',
    },
  };

  const c = configs[flower.id] || configs['spider-lily'];

  return [
    { text: `import numpy as np`, key: 'init' },
    { text: `from flora3d import gpu_splat, bloom`, key: 'init' },
    { text: ``, key: 'init' },
    { text: `# ${c.title}`, key: 'init' },
    { text: `PALETTE = load_ramp("${c.palette}")`, key: 'init' },
    { text: `def stars(scene, t):  # starry dome`, key: 'stars' },
    { text: `    dome = spherical_stars(1500, t)`, key: 'stars' },
    { text: `    moon = soft_disc(r=1.15, glow=True)`, key: 'stars' },
    { text: `def stem(scene, t):   # curved stem`, key: 'stem' },
    { text: `    curve = ease_cubic(t) * sway(t)`, key: 'stem' },
    { text: `def petals(scene, t): # ${c.petalsDesc}`, key: 'petals' },
    { text: `    ${c.extra}`, key: 'petals' },
    { text: `    unfurl(u, v, PALETTE, wind=t)`, key: 'petals' },
    { text: `def stamens(scene, t):# ${c.stamensDesc}`, key: 'stamens' },
    { text: `    project_filaments(t, tips='gold')`, key: 'stamens' },
    { text: `def embers(scene, t): # floating sparks`, key: 'embers' },
    { text: `    drift_loop(950, turbulence=t)`, key: 'embers' },
    { text: `def bloom(buf):       # HDR glow pass`, key: 'bloom' },
    { text: `    return unreal_bloom(buf, 0.68)`, key: 'bloom' },
    { text: `def finish(scene, t): # stardust burst`, key: 'finish' },
    { text: `    return scatter_and_fade(scene, t)`, key: 'finish' },
    { text: ``, key: 'loop' },
    { text: `def frame(t):`, key: 'loop' },
    { text: `    stars(scene, t)`, key: 'stars' },
    { text: `    stem(scene, t)`, key: 'stem' },
    { text: `    petals(scene, t)`, key: 'petals' },
    { text: `    stamens(scene, t)`, key: 'stamens' },
    { text: `    embers(scene, t)`, key: 'embers' },
    { text: `    buf = bloom(scene)`, key: 'bloom' },
    { text: `    return finish(buf, t)`, key: 'finish' },
  ];
}
