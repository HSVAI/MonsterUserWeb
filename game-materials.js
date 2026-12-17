import * as THREE from './vendor/three.module.js';

const PALETTE = {
  cream: 0xe8e5dc,
  pink: 0xb8727a,
  ink: 0x111c2b,
  brown: 0x6f4b32,
  fox: 0xb04b20,
  wolf: 0x495a6b,
  grass: 0x477039,
  dark: 0x234d2e,
  gold: 0xd9a341,
  stone: 0x68717a,
  white: 0xedf1ee,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

// Periodic tileable scalar height field -> true tangent-space normal map.
// Central differences on a wrapped lattice, normalize, encode to RGB.
function heightToNormalCanvas(heightAt, size, strength) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) h[y * size + x] = heightAt(x / size, y / size);
  }
  const texel = 1 / size;
  for (let y = 0; y < size; y++) {
    const yu = ((y - 1 + size) % size) * size;
    const yd = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const xl = (x - 1 + size) % size;
      const xr = (x + 1) % size;
      const dx = (h[y * size + xr] - h[y * size + xl]) / (2 * texel);
      const dy = (h[yd + x] - h[yu + x]) / (2 * texel);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function canvasTexture(canvas, srgb) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 1;
  return tex;
}

// Fine neutral fur fiber color: near-white so tint multiply stays clean,
// especially for the white rabbit. Deterministic, tileable, low contrast.
function furColorCanvas(size) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Fine strands along one axis + faint cross variation. All periodic.
      const fiber =
        Math.sin((u * 64 + v * 6) * Math.PI * 2) * 0.5 +
        Math.sin((u * 128 - v * 12) * Math.PI * 2) * 0.3 +
        Math.sin((u * 8 + v * 40) * Math.PI * 2) * 0.5;
      // ~ +/-7 gray levels around 244: subtle, never dirty/speckled.
      const g = Math.max(0, Math.min(255, Math.round(244 + fiber * 5.5)));
      const i = (y * size + x) * 4;
      d[i] = g;
      d[i + 1] = g;
      d[i + 2] = Math.max(0, Math.min(255, g - 1));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function furHeight(u, v) {
  return (
    Math.sin((u * 24 + v * 6) * Math.PI * 2) * 0.6 +
    Math.sin((u * 48 - v * 12) * Math.PI * 2) * 0.4
  );
}

function foliageColorCanvas(size, rand) {
  const blobs = [];
  for (let i = 0; i < 10; i++) {
    blobs.push({
      fu: 2 + Math.floor(rand() * 4),
      fv: 2 + Math.floor(rand() * 4),
      ph: rand() * Math.PI * 2,
      amp: 0.4 + rand() * 0.6,
    });
  }
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let s = 0;
      for (const b of blobs) {
        s += Math.sin((u * b.fu + v * b.fv) * Math.PI * 2 + b.ph) * b.amp;
      }
      s /= blobs.length;
      const g = Math.round(238 + s * 14);
      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, g));
      d[i + 1] = Math.max(0, Math.min(255, g + 2));
      d[i + 2] = Math.max(0, Math.min(255, g - 2));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function foliageHeightFn(rand) {
  const waves = [];
  for (let i = 0; i < 6; i++) {
    waves.push({
      fu: 3 + Math.floor(rand() * 5),
      fv: 3 + Math.floor(rand() * 5),
      ph: rand() * Math.PI * 2,
    });
  }
  return (u, v) => {
    let s = 0;
    for (const w of waves) {
      s += Math.sin((u * w.fu + v * w.fv) * Math.PI * 2 + w.ph);
    }
    return s / waves.length;
  };
}

// Bark: longitudinal grooves running along V.
function barkHeight(u, v) {
  return (
    Math.sin(u * Math.PI * 2 * 10) * 0.7 +
    Math.sin(u * Math.PI * 2 * 23 + v * Math.PI * 2 * 3) * 0.35 +
    Math.sin((u * 4 + v * 9) * Math.PI * 2) * 0.45
  );
}

function barkColorCanvas(size) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const g = barkHeight(u, v) / 1.5; // -1..1
      const base = 236 + g * 16;
      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, Math.round(base + 4)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(base)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(base - 6)));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// Stone: broader smooth mineral relief, low frequency only.
function stoneHeight(u, v) {
  return (
    Math.sin((u * 3 + v * 2) * Math.PI * 2) * 0.6 +
    Math.sin((u * 5 - v * 4) * Math.PI * 2 + 1.3) * 0.4 +
    Math.sin((u * 8 + v * 7) * Math.PI * 2 + 2.1) * 0.25
  );
}

function stoneColorCanvas(size) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const s = stoneHeight(u, v) / 1.25;
      const g = Math.round(238 + s * 12);
      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, g));
      d[i + 1] = Math.max(0, Math.min(255, g + 1));
      d[i + 2] = Math.max(0, Math.min(255, g + 3));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function clothColorCanvas(size) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const weave =
        Math.sin(u * Math.PI * 2 * 32) * Math.sin(v * Math.PI * 2 * 32);
      const g = Math.round(240 + weave * 9);
      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, g - 2));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, g));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function clothHeight(u, v) {
  return Math.sin(u * Math.PI * 2 * 32) * Math.sin(v * Math.PI * 2 * 32);
}

function radialShadowCanvas(size) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.05,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function maxAniso(renderer) {
  try {
    const n = renderer?.capabilities?.getMaxAnisotropy?.();
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) {
      return Math.min(n, 4);
    }
  } catch {
    // fall through to safe default
  }
  return 4;
}

function trackPhotoMaterial(material, loader, entries, repeat, normalScale) {
  material.userData.textureErrors = [];
  material.userData.loaded = 0;
  material.userData.settled = 0;
  material.userData.expected = entries.length;
  material.userData.ready = false;
  let resolveReady = null;
  material.userData.readyPromise = new Promise((resolve) => {
    resolveReady = resolve;
  });
  const checkDone = () => {
    if (material.userData.settled >= material.userData.expected) {
      if (
        material.userData.loaded >= material.userData.expected &&
        material.userData.textureErrors.length === 0
      ) {
        material.userData.ready = true;
      }
      if (resolveReady) resolveReady(material.userData.ready);
    }
  };
  if (material.userData.expected === 0 && resolveReady) resolveReady(true);
  const aniso = material.userData.anisotropy;
  for (const entry of entries) {
    const tex = loader.load(
      entry.url,
      () => {
        material.userData.loaded += 1;
        material.userData.settled += 1;
        checkDone();
        material.needsUpdate = true;
      },
      undefined,
      () => {
        material.userData.textureErrors.push(entry.url);
        // Graceful fallback: keep the solid base color, drop the failed
        // channel so nothing renders black or throws.
        material[entry.slot] = null;
        if (
          entry.slot === 'map' &&
          material.userData.fallbackColor !== undefined
        ) {
          material.color.set(material.userData.fallbackColor);
        }
        material.userData.settled += 1;
        checkDone();
        material.needsUpdate = true;
      },
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = aniso;
    tex.colorSpace = entry.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    material[entry.slot] = tex;
  }
  material.normalScale = new THREE.Vector2(normalScale, normalScale);
  material.needsUpdate = true;
}

export function createGameMaterials(renderer) {
  const aniso = maxAniso(renderer);
  const rand = mulberry32(0xC10C);

  // Shared generated detail maps (created once, reused everywhere).
  const furColor = canvasTexture(furColorCanvas(128), true);
  const furNormal = canvasTexture(heightToNormalCanvas(furHeight, 128, 0.0015), false);
  const foliageColor = canvasTexture(foliageColorCanvas(128, rand), true);
  const foliageNormal = canvasTexture(
    heightToNormalCanvas(foliageHeightFn(rand), 128, 0.02),
    false,
  );
  const barkColor = canvasTexture(barkColorCanvas(128), true);
  const barkNormal = canvasTexture(
    heightToNormalCanvas(barkHeight, 128, 0.012),
    false,
  );
  const stoneColor = canvasTexture(stoneColorCanvas(128), true);
  const stoneNormal = canvasTexture(
    heightToNormalCanvas(stoneHeight, 128, 0.02),
    false,
  );
  const clothColor = canvasTexture(clothColorCanvas(128), true);
  const clothNormal = canvasTexture(
    heightToNormalCanvas(clothHeight, 128, 0.005),
    false,
  );

  function furMaterial(color, roughness, normalScale) {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0,
      map: furColor,
      normalMap: furNormal,
    });
    m.normalScale = new THREE.Vector2(normalScale, normalScale);
    return m;
  }

  const cream = furMaterial(PALETTE.cream, 0.92, 0.14);
  const white = furMaterial(PALETTE.white, 0.95, 0.1);
  const fox = furMaterial(PALETTE.fox, 0.9, 0.16);
  const wolf = furMaterial(PALETTE.wolf, 0.92, 0.14);
  const brown = furMaterial(PALETTE.brown, 0.9, 0.18);

  const grass = new THREE.MeshStandardMaterial({
    color: PALETTE.grass,
    roughness: 0.95,
    metalness: 0,
    map: foliageColor,
    normalMap: foliageNormal,
  });
  grass.normalScale = new THREE.Vector2(0.08, 0.08);

  const dark = new THREE.MeshStandardMaterial({
    color: PALETTE.dark,
    roughness: 0.95,
    metalness: 0,
    map: foliageColor,
    normalMap: foliageNormal,
  });
  dark.normalScale = new THREE.Vector2(0.08, 0.08);

  const pink = new THREE.MeshStandardMaterial({
    color: PALETTE.pink,
    roughness: 0.7,
    metalness: 0,
  });

  const ink = new THREE.MeshStandardMaterial({
    color: PALETTE.ink,
    roughness: 0.3,
    metalness: 0.1,
  });

  const gold = new THREE.MeshStandardMaterial({
    color: PALETTE.gold,
    roughness: 0.4,
    metalness: 0.45,
  });

  const stone = new THREE.MeshStandardMaterial({
    color: PALETTE.stone,
    roughness: 0.9,
    metalness: 0,
    map: stoneColor,
    normalMap: stoneNormal,
  });
  stone.normalScale = new THREE.Vector2(0.25, 0.25);

  const bark = new THREE.MeshStandardMaterial({
    color: 0x7a5a40,
    roughness: 0.95,
    metalness: 0,
    map: barkColor,
    normalMap: barkNormal,
  });
  bark.normalScale = new THREE.Vector2(0.25, 0.25);

  const cloth = new THREE.MeshStandardMaterial({
    color: 0x274b52,
    roughness: 0.9,
    metalness: 0,
    map: clothColor,
    normalMap: clothNormal,
  });
  cloth.normalScale = new THREE.Vector2(0.1, 0.1);

  // Photo-textured ground + trail. Light-neutral tints only: the color
  // textures supply the greens/earth tones.
  const ground = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0,
  });
  ground.userData.anisotropy = aniso;
  ground.userData.scrollMeters = 4;
  ground.userData.fallbackColor = 0x477039;

  const trail = new THREE.MeshStandardMaterial({
    color: 0xd9c4a3,
    roughness: 0.97,
    metalness: 0,
  });
  trail.userData.anisotropy = aniso;
  trail.userData.scrollMeters = 4;
  trail.userData.fallbackColor = 0x96795a;

  const loader = new THREE.TextureLoader();
  trackPhotoMaterial(
    ground,
    loader,
    [
      {
        slot: 'map',
        url: new URL('./assets/textures/grass-ground-color.jpg', import.meta.url).href,
        srgb: true,
      },
      {
        slot: 'normalMap',
        url: new URL(
          './assets/textures/grass-ground-normal.jpg',
          import.meta.url,
        ).href,
        srgb: false,
      },
      {
        slot: 'roughnessMap',
        url: new URL(
          './assets/textures/grass-ground-rough.jpg',
          import.meta.url,
        ).href,
        srgb: false,
      },
    ],
    [55, 55],
    0.55,
  );
  trackPhotoMaterial(
    trail,
    loader,
    [
      {
        slot: 'map',
        url: new URL('./assets/textures/trail-color.jpg', import.meta.url).href,
        srgb: true,
      },
      {
        slot: 'normalMap',
        url: new URL('./assets/textures/trail-normal.jpg', import.meta.url).href,
        srgb: false,
      },
      {
        slot: 'roughnessMap',
        url: new URL('./assets/textures/trail-rough.jpg', import.meta.url).href,
        srgb: false,
      },
    ],
    [2.1, 31.25],
    0.65,
  );

  const lane = new THREE.MeshStandardMaterial({
    color: 0xe8e2d0,
    roughness: 0.9,
    metalness: 0,
  });

  const shadowTex = new THREE.CanvasTexture(radialShadowCanvas(128));
  shadowTex.colorSpace = THREE.NoColorSpace;
  const contact = new THREE.MeshBasicMaterial({
    color: 0x1a2133,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
    alphaMap: shadowTex,
  });
  contact.userData.shadowMap = shadowTex;

  const cloud = new THREE.MeshStandardMaterial({ color: 0xe3ebed, roughness: 1, emissive: 0x3b5369, emissiveIntensity: 0.3 });

  return {
    cream,
    pink,
    ink,
    brown,
    fox,
    wolf,
    grass,
    dark,
    gold,
    stone,
    white,
    ground,
    trail,
    lane,
    bark,
    cloth,
    cloud,
    contact,
  };
}
