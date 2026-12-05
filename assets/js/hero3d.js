// Hero 3D "Fullstack Layers" (docs/REDESIGN-v5.md §3). ES module; three dimuat lazy, SVG statis = fallback.
const box = document.querySelector('.stack-3d');
const card = box && box.closest('.stack-card');
const hero = document.getElementById('home');
const chips = card ? [...card.querySelectorAll('[data-layer]')] : [];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LAYERS = ['ops', 'db', 'api', 'ui']; // bawah → atas
let active = null, onActive = () => {};

/* sorot chip selapis; berfungsi juga tanpa 3D */
function setActive(l) {
  active = l;
  chips.forEach((c) => c.classList.toggle('is-layer', c.dataset.layer === l));
  onActive();
}
if (matchMedia('(hover:hover)').matches) {
  chips.forEach((c) => {
    c.addEventListener('pointerenter', () => setActive(c.dataset.layer));
    c.addEventListener('pointerleave', () => setActive(null));
  });
} else {
  chips.forEach((c) => c.addEventListener('click', () => setActive(active === c.dataset.layer ? null : c.dataset.layer)));
}

if (box && !(navigator.connection && navigator.connection.saveData)) {
  const idle = () => (window.requestIdleCallback || setTimeout).call(window, watch);
  document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true });
}

function watch() {
  const io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { io.disconnect(); init(); }
  }, { rootMargin: '200px' });
  io.observe(box);
}

async function init() {
  let THREE, RoundedBoxGeometry, renderer;
  try {
    [THREE, { RoundedBoxGeometry }] = await Promise.all([import('three'), import('three/addons/geometries/RoundedBoxGeometry.js')]);
    renderer = new THREE.WebGLRenderer({ canvas: box.querySelector('canvas'), alpha: true, antialias: devicePixelRatio < 2 });
  } catch (e) { console.info('hero3d: SVG fallback', e.message); return; }

  renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.5 : 2));
  const scene = new THREE.Scene();
  const H = 4.2, cam = new THREE.OrthographicCamera(-H, H, H / 2, -H / 2, 0.1, 50);
  const rx = THREE.MathUtils.degToRad(30), ry = THREE.MathUtils.degToRad(45);
  cam.position.set(Math.sin(ry) * Math.cos(rx), Math.sin(rx), Math.cos(ry) * Math.cos(rx)).multiplyScalar(10);
  cam.lookAt(0, 0, 0);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.9);
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(-3, 5, 2);
  const stack = new THREE.Group();
  scene.add(hemi, sun, stack);

  const geo = new RoundedBoxGeometry(2.4, 0.26, 1.6, 4, 0.12);
  const slabs = LAYERS.map((l, i) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0, transparent: true }));
    if (!i) m.scale.y = 0.6;
    m.userData = { l, lift: 0 };
    stack.add(m);
    return m;
  });

  // "jendela" konten mini di atas lempeng UI
  const winMat = new THREE.MeshBasicMaterial({ transparent: true });
  const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.42), winMat, 3);
  const o = new THREE.Object3D();
  [[-0.65, -0.3], [0.1, -0.3], [-0.28, 0.32]].forEach(([x, z], i) => {
    o.position.set(x, 0.131, z); o.rotation.x = -Math.PI / 2; o.scale.set(i === 2 ? 1.9 : 1, 1, 1); o.updateMatrix();
    wins.setMatrixAt(i, o.matrix);
  });
  slabs[3].add(wins);

  // aliran data: request naik, response turun, di sisi depan tumpukan
  const dotMat = new THREE.MeshBasicMaterial();
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 8), dotMat, 6);
  dots.frustumCulled = false;
  const lanes = [[1.32, -0.4], [1.32, 0.1], [1.32, 0.5], [-0.5, 0.92], [0, 0.92], [0.5, 0.92]];
  stack.add(dots);

  // bayangan kontak: satu gradasi radial, tanpa shadow map
  const cv = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g2 = cv.getContext('2d'), grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.28)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = grad; g2.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  stack.add(shadow);

  const colors = () => {
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
    ['--scene-ops', '--violet', '--teal', '--accent-fill'].forEach((n, i) => slabs[i].material.color.set(v(n)));
    hemi.groundColor.set(v('--bg')); winMat.color.set(v('--card')); dotMat.color.set(v('--ink'));
  };
  colors();

  const size = () => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.left = -H / 2 * w / h; cam.right = H / 2 * w / h; cam.updateProjectionMatrix();
  };
  size();

  let tx = 0, ty = 0, t0 = performance.now();
  const ease = (a, b, k) => a + (b - a) * k;
  function pose(instant) {
    const t = (performance.now() - t0) / 1000, k = instant ? 1 : 0.15;
    const r = hero.getBoundingClientRect(), p = reduced ? 0 : Math.min(Math.max(-r.top / r.height, 0), 1);
    const gap = 0.12 + p * 0.43 + (reduced ? 0 : 0.03 * Math.sin(t * Math.PI / 2));
    let y = -0.75 - p * 0.6;
    slabs.forEach((m, i) => {
      const on = m.userData.l === active, mat = m.material;
      m.userData.lift = ease(m.userData.lift, on ? 0.25 : 0, k);
      m.position.y = y + m.userData.lift;
      y += (i ? 0.26 : 0.156) / 2 + gap + 0.13;
      mat.opacity = ease(mat.opacity, active && !on ? 0.35 : 1, k);
      mat.emissive.copy(mat.color).multiplyScalar(on ? 0.25 : 0);
      if (i === 3) winMat.opacity = mat.opacity;
    });
    shadow.position.y = slabs[0].position.y - 0.1;
    const top = slabs[3].position.y, bot = slabs[0].position.y;
    lanes.forEach(([x, z], i) => {
      const f = (t * 0.25 + i / 6) % 1;
      o.position.set(x, ease(bot, top, i % 2 ? 1 - f : f), z); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix();
      dots.setMatrixAt(i, o.matrix);
    });
    dots.instanceMatrix.needsUpdate = true;
    stack.rotation.x = ease(stack.rotation.x, ty, instant ? 1 : 0.08);
    stack.rotation.y = ease(stack.rotation.y, tx + p * 0.35, instant ? 1 : 0.08);
    renderer.render(scene, cam);
  }

  if (reduced) {
    onActive = () => pose(true);
    new ResizeObserver(() => { size(); pose(true); }).observe(box);
  } else {
    if (matchMedia('(pointer:fine)').matches) {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 0.35; // ±10°
        ty = ((e.clientY - r.top) / r.height - 0.5) * 0.35;
      }, { passive: true });
      card.addEventListener('pointerleave', () => { tx = ty = 0; });
    }
    let seen = true;
    const run = () => renderer.setAnimationLoop(seen && !document.hidden ? () => pose(false) : null);
    new IntersectionObserver((es) => { seen = es[0].isIntersecting; run(); }).observe(box);
    document.addEventListener('visibilitychange', run);
    new ResizeObserver(size).observe(box);
  }
  new MutationObserver(() => { colors(); pose(true); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  pose(true);
  box.classList.add('is-3d');
}
