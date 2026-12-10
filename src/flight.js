import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const MODEL_URL = `${import.meta.env.BASE_URL}assets/g650.glb`;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (from, to, amount) => from + (to - from) * amount;
const smoothstep = (t) => t * t * (3 - 2 * t);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCloudTexture(seed) {
  const S = 1.5;
  const W = Math.round(512 * S);
  const H = Math.round(320 * S);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const random = mulberry32(seed);
  const cx = W / 2;
  const base = H - Math.round(34 * S);
  const blobs = [];

  const addBlob = (x, y, radius, weight) => blobs.push({ x, y, radius, weight });

  // Flat, dense base band.
  for (let i = 0; i < 26; i += 1) {
    const x = cx + (random() - 0.5) * W * 0.78;
    const edge = Math.min(1, Math.abs(x - cx) / (W * 0.39));
    addBlob(x, base - (22 + random() * 26 + edge * 8) * S, (24 + random() * 38) * S, 0.92);
  }

  // Crown: taller near the middle, lower at the shoulders.
  for (let i = 0; i < 24; i += 1) {
    const x = cx + (random() - 0.5) * W * 0.66;
    const edge = Math.min(1, Math.abs(x - cx) / (W * 0.33));
    addBlob(x, base - (54 + random() * (58 + (1 - edge) * 76)) * S, (19 + random() * 32) * S, 0.9);
  }

  // Cauliflower bubbles on the shoulder.
  for (let i = 0; i < 14; i += 1) {
    addBlob(cx + (random() - 0.5) * W * 0.56, base - (132 + random() * 46) * S, (11 + random() * 20) * S, 0.82);
  }

  // Wispy base edges.
  for (let i = 0; i < 8; i += 1) {
    addBlob(cx + (random() - 0.5) * W * 0.9, base - (4 + random() * 10) * S, (16 + random() * 22) * S, 0.6);
  }

  // Build the density field.
  const field = new Float32Array(W * H);
  for (const blob of blobs) {
    const minX = Math.max(0, Math.floor(blob.x - blob.radius));
    const maxX = Math.min(W - 1, Math.ceil(blob.x + blob.radius));
    const minY = Math.max(0, Math.floor(blob.y - blob.radius));
    const maxY = Math.min(H - 1, Math.ceil(blob.y + blob.radius));
    const r2 = blob.radius * blob.radius;
    for (let y = minY; y <= maxY; y += 1) {
      const dy = y - blob.y;
      for (let x = minX; x <= maxX; x += 1) {
        const dx = x - blob.x;
        const d2 = (dx * dx + dy * dy) / r2;
        if (d2 >= 1) continue;
        field[y * W + x] += blob.weight * Math.pow(1 - d2, 1.55);
      }
    }
  }

  const image = ctx.createImageData(W, H);
  const data = image.data;
  const lightX = -0.46;
  const lightY = -0.62;
  const lightZ = 0.64;

  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const index = y * W + x;
      let h = Math.min(1.45, field[index]);

      // Flatten the base with a soft cutoff.
      if (y > base - 4 * S) {
        h *= Math.max(0, 1 - (y - (base - 4 * S)) / (22 * S));
      }

      const out = index * 4;
      if (h < 0.015) {
        data[out + 3] = 0;
        continue;
      }

      const hx = field[index + (x < W - 1 ? 1 : 0)] - field[index - (x > 0 ? 1 : 0)];
      const hy = field[index + (y < H - 1 ? W : 0)] - field[index - (y > 0 ? W : 0)];
      let nx = -hx * 2.6 * S;
      let ny = -hy * 2.6 * S;
      let nz = 1;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= length;
      ny /= length;
      nz /= length;

      const diffuse = Math.max(0, nx * lightX + ny * lightY + nz * lightZ);
      const vertical = 1 - (y / H) * 0.12;
      const shade = (0.52 + 0.62 * diffuse) * vertical;
      const noise = (Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453) % 1;
      const grain = 1 + (noise - 0.5) * 0.035;

      const value = Math.max(0, Math.min(1.2, shade * grain));
      data[out] = Math.min(255, 178 + 77 * value);
      data[out + 1] = Math.min(255, 176 + 79 * value);
      data[out + 2] = Math.min(255, 198 + 57 * value);
      data[out + 3] = Math.min(255, 255 * Math.min(1, h * 1.4) * (0.4 + 0.6 * Math.min(1, h)));
    }
  }

  ctx.putImageData(image, 0, 0);

  // Extra cool shading at the base.
  ctx.globalCompositeOperation = "source-atop";
  const shade = ctx.createLinearGradient(0, H * 0.55, 0, H);
  shade.addColorStop(0, "rgba(120,120,166,0)");
  shade.addColorStop(1, "rgba(105,107,155,0.28)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "source-over";

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function makeGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,0.9)");
  gradient.addColorStop(0.35, "rgba(255,246,225,0.5)");
  gradient.addColorStop(1, "rgba(255,246,225,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const KEYFRAMES = [
  { p: 0.0, x: 1.2, y: -4.3, z: 0, rx: 0.14, ry: 1.38, rz: 0.15, scale: 0.98 },
  { p: 0.12, x: 9.5, y: -2.4, z: -12, rx: 0.1, ry: 1.02, rz: 0.23, scale: 0.8 },
  { p: 0.28, x: 12.8, y: 7.2, z: -22, rx: -0.1, ry: 1.12, rz: 0.06, scale: 0.78 },
  { p: 0.46, x: 38, y: 8, z: -29, rx: 0.05, ry: 1.28, rz: 0.06, scale: 0.8 },
  { p: 0.61, x: 46, y: 8.6, z: -31, rx: 0.04, ry: 1.32, rz: 0.04, scale: 0.76 },
  { p: 0.72, x: 15, y: 6.2, z: -16, rx: 0.06, ry: 1.28, rz: 0.04, scale: 0.84 },
  { p: 0.82, x: 16, y: 7.6, z: -14, rx: 0.05, ry: 1.38, rz: 0.03, scale: 0.86 },
  { p: 1.0, x: 13.5, y: 8.3, z: -12, rx: 0.02, ry: 1.45, rz: 0, scale: 0.8 },
];

function samplePath(progress) {
  const p = clamp(progress, 0, 1);
  let index = 0;
  while (index < KEYFRAMES.length - 2 && p > KEYFRAMES[index + 1].p) {
    index += 1;
  }
  const from = KEYFRAMES[index];
  const to = KEYFRAMES[index + 1];
  const span = Math.max(0.0001, to.p - from.p);
  const t = smoothstep(clamp((p - from.p) / span, 0, 1));
  const out = {};
  for (const key of ["x", "y", "z", "rx", "ry", "rz", "scale"]) {
    out[key] = lerp(from[key], to[key], t);
  }
  return out;
}

export function initFlight(canvas) {
  if (!canvas) return { ready: Promise.resolve(false) };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch (error) {
    console.warn("WebGL is unavailable; using the static cloud fallback.", error);
    return { ready: Promise.resolve(false) };
  }

  const narrowQuery = window.matchMedia("(max-width: 700px)");
  const mobile = () => narrowQuery.matches;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, narrowQuery.matches ? 1.5 : 1.8);

  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  document.documentElement.classList.add("has-webgl");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 180);
  camera.position.set(0, 0, narrowQuery.matches ? 30 : 25);
  camera.lookAt(0, 0, 0);

  const fillLight = new THREE.HemisphereLight(0xfff5e7, 0x8793b5, 2.5);
  scene.add(fillLight);

  const sunLight = new THREE.DirectionalLight(0xffdfbb, 2.9);
  sunLight.position.set(9, 13, 10);
  scene.add(sunLight);

  const coolLight = new THREE.DirectionalLight(0xc5d8ff, 1.15);
  coolLight.position.set(-12, -5, 8);
  scene.add(coolLight);

  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);

  const cloudTextures = [makeCloudTexture(11), makeCloudTexture(31), makeCloudTexture(59), makeCloudTexture(83), makeCloudTexture(127), makeCloudTexture(151)];
  const cloudRandom = mulberry32(419);
  const cloudData = [];
  const cloudCount = narrowQuery.matches ? 18 : 32;
  const cameraZ = narrowQuery.matches ? 30 : 25;
  const halfFov = Math.tan((38 / 2) * (Math.PI / 180));
  const aspect = window.innerWidth / window.innerHeight;

  // Place sprites in screen space, then convert to world space at their depth.
  const halfHeightAt = (z) => halfFov * (cameraZ - z);
  const halfWidthAt = (z) => halfHeightAt(z) * aspect;
  const spriteWidthPx = (z, fraction) => window.innerWidth * fraction;

  for (let i = 0; i < cloudCount; i += 1) {
    const texture = cloudTextures[i % cloudTextures.length];
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      color: new THREE.Color(),
      opacity: 0.7,
    });

    const sprite = new THREE.Sprite(material);
    const foreground = i < 4;
    const upper = i >= 4 && i < 11;
    const distant = i >= 11 && i < 16;
    let u;
    let v;
    let z;
    let fraction;
    let opacity;
    let tint;

    if (foreground) {
      u = (i % 2 === 0 ? -1 : 1) * (0.62 + cloudRandom() * 0.3);
      v = -0.78 - cloudRandom() * 0.24;
      z = 9 + cloudRandom() * 12;
      fraction = (narrowQuery.matches ? 0.72 : 0.44) + cloudRandom() * 0.13;
      opacity = 0.44 + cloudRandom() * 0.16;
      tint = i % 2 === 0 ? "#fff0e7" : "#f4f0fa";
    } else if (upper) {
      u = (cloudRandom() - 0.5) * 1.9;
      v = 0.74 + cloudRandom() * 0.34;
      z = -60 + cloudRandom() * 28;
      fraction = 0.24 + cloudRandom() * 0.13;
      opacity = 0.7 + cloudRandom() * 0.18;
      tint = "#f6f2fb";
    } else if (distant) {
      u = (cloudRandom() - 0.5) * 1.9;
      v = 0.12 + cloudRandom() * 0.7;
      z = -80 + cloudRandom() * 22;
      fraction = 0.1 + cloudRandom() * 0.075;
      opacity = 0.5 + cloudRandom() * 0.2;
      const roll = cloudRandom();
      tint = roll > 0.5 ? "#f3edf8" : "#eef1f9";
    } else {
      u = (cloudRandom() - 0.5) * 1.95;
      v = -0.72 + cloudRandom() * 1.5;
      z = -66 + cloudRandom() * 46;
      fraction = 0.19 + cloudRandom() * 0.16;
      opacity = 0.58 + cloudRandom() * 0.22;
      const roll = cloudRandom();
      tint = roll > 0.7 ? "#fff1ed" : roll > 0.38 ? "#f4f5fd" : "#f8f1f6";
    }

    const width = spriteWidthPx(z, fraction) / (window.innerHeight / (2 * halfFov * (cameraZ - z)));
    sprite.scale.set(width, width * 0.667, 1);
    sprite.position.set(u * halfWidthAt(z), v * halfHeightAt(z), z);
    material.opacity = opacity;
    material.color.set(tint);
    material.rotation = (cloudRandom() - 0.5) * 0.14;

    cloudGroup.add(sprite);
    cloudData.push({
      sprite,
      baseX: sprite.position.x,
      baseY: sprite.position.y,
      baseZ: z,
      drift: 0.12 + cloudRandom() * 0.34,
      phase: cloudRandom() * Math.PI * 2,
      sway: 0.3 + cloudRandom() * 1.1,
      parallax: 0.55 + (z + 60) / 60,
      baseOpacity: opacity,
    });
  }

  const glowTexture = makeGlowTexture();
  const particleRandom = mulberry32(97);
  const particleGeometry = new THREE.BufferGeometry();
  const particleCount = narrowQuery.matches ? 35 : 70;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i += 1) {
    particlePositions[i * 3] = (particleRandom() - 0.5) * 70;
    particlePositions[i * 3 + 1] = (particleRandom() - 0.5) * 44;
    particlePositions[i * 3 + 2] = -30 + particleRandom() * 38;
  }
  particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
  const particleMaterial = new THREE.PointsMaterial({
    map: glowTexture,
    color: 0xfff2da,
    size: 0.28,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  scene.add(particles);

  const planeRig = new THREE.Group();
  planeRig.visible = false;
  scene.add(planeRig);

  let planeReady = false;
  let readyResolve;
  let readyResolved = false;
  const ready = new Promise((resolve) => {
    readyResolve = resolve;
  });

  const resolveReady = (value) => {
    if (readyResolved) return;
    readyResolved = true;
    readyResolve(value);
  };

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  loader.load(
    MODEL_URL,
    (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());

      model.position.x -= center.x;
      model.position.y -= center.y;
      model.position.z -= center.z;

      model.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = false;
        object.receiveShadow = false;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (!material) continue;
          if ("envMapIntensity" in material) material.envMapIntensity = 0.8;
          if ("metalness" in material) material.metalness = Math.min(material.metalness, 0.6);
          if ("roughness" in material) material.roughness = Math.max(material.roughness, 0.28);
          material.needsUpdate = true;
        }
      });

      planeRig.add(model);
      planeRig.visible = true;
      planeReady = true;
      resolveReady(true);
    },
    undefined,
    (error) => {
      console.warn("The aircraft model could not be loaded.", error);
      resolveReady(false);
    }
  );

  let progressTarget = 0;
  let progress = 0;
  let lastFrame = performance.now();
  let elapsed = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerCurrentX = 0;
  let pointerCurrentY = 0;
  let rafId = 0;
  let paused = false;

  function readScroll() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progressTarget = clamp(window.scrollY / maxScroll, 0, 1);
  }

  readScroll();
  progress = progressTarget;

  function onScroll() {
    readScroll();
  }

  function onPointerMove(event) {
    pointerX = (event.clientX / window.innerWidth - 0.5) * 2;
    pointerY = (event.clientY / window.innerHeight - 0.5) * 2;
  }

  function onResize() {
    const isMobile = narrowQuery.matches;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.position.z = isMobile ? 30 : 25;
    camera.updateProjectionMatrix();
    readScroll();
  }

  function renderFrame(now) {
    if (paused) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    elapsed += dt;

    progress = reducedMotion.matches ? progressTarget : lerp(progress, progressTarget, 1 - Math.pow(0.002, dt));
    pointerCurrentX = reducedMotion.matches ? 0 : lerp(pointerCurrentX, pointerX, 1 - Math.pow(0.03, dt));
    pointerCurrentY = reducedMotion.matches ? 0 : lerp(pointerCurrentY, pointerY, 1 - Math.pow(0.03, dt));

    const path = samplePath(progress);
    const isMobile = narrowQuery.matches;
    const mobileScale = isMobile ? 0.56 : 1;
    const mobileDrop = isMobile ? -0.6 : 0;
    const bob = reducedMotion.matches ? 0 : Math.sin(elapsed * 0.72) * 0.11;
    const bank = reducedMotion.matches ? 0 : Math.sin(elapsed * 0.5) * 0.018;

    const planeX = isMobile ? path.x - 1.2 : path.x;
    planeRig.position.set(planeX, path.y + mobileDrop + bob, path.z);
    planeRig.rotation.set(path.rx, path.ry, path.rz + bank, "YXZ");
    planeRig.scale.setScalar(path.scale * mobileScale);

    camera.position.x = pointerCurrentX * 0.55;
    camera.position.y = pointerCurrentY * -0.32 - progress * 0.45;
    camera.lookAt(0, 0, 0);

    for (const cloud of cloudData) {
      const driftTime = reducedMotion.matches ? 0 : elapsed;
      cloud.sprite.position.x =
        cloud.baseX + Math.sin(driftTime * 0.035 + cloud.phase) * cloud.sway + pointerCurrentX * cloud.parallax * 0.55;
      cloud.sprite.position.y =
        cloud.baseY +
        Math.sin(driftTime * 0.05 + cloud.phase * 1.7) * 0.55 -
        progress * cloud.parallax * 7.5 -
        pointerCurrentY * cloud.parallax * 0.4;
      cloud.sprite.material.opacity = cloud.baseOpacity * (1 - progress * 0.14);
    }

    cloudGroup.rotation.z = Math.sin(elapsed * 0.04) * 0.012;
    particles.position.y = -progress * 2.2;
    particles.rotation.z = elapsed * 0.003;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(renderFrame);
  }

  function start() {
    if (paused) return;
    cancelAnimationFrame(rafId);
    lastFrame = performance.now();
    rafId = requestAnimationFrame(renderFrame);
  }

  function stop() {
    paused = true;
    cancelAnimationFrame(rafId);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      paused = true;
      cancelAnimationFrame(rafId);
    } else {
      paused = false;
      lastFrame = performance.now();
      start();
    }
  }

  function onContextLost(event) {
    event.preventDefault();
    document.documentElement.classList.remove("has-webgl");
    stop();
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  canvas.addEventListener("webglcontextlost", onContextLost, { passive: false });

  canvas.dataset.scene = "cloud-flight";

  start();

  // Let the page in after the first render even on a slow model download.
  setTimeout(() => {
    if (!planeReady && !readyResolved) resolveReady(false);
  }, 2800);

  return { ready, renderer };
}
