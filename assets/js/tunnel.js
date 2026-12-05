// Work tunnel: semua karya (proyek, HAKI, sertifikat) di lengkungan 3D (CSS 3D, tanpa library).
// Berjalan otomatis, bisa di-drag/swipe, tombol ‹ ›, fokus keyboard memutar ke panel.
// Saat pertama terlihat, kursor swarm (window.SWARM dari swarm.js) "merakit" panel lalu menekan play.
import { t, tx } from './i18n.js?v=18';
import { projects } from './data/projects.js?v=13';
import { certs, copyrights } from './data/certs.js?v=13';

const tunnel = document.getElementById('tunnel');
const ring = document.getElementById('tunnelRing');
if (tunnel && ring) init();

function init() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HUES = ['var(--accent-fill)', 'var(--teal)', 'var(--violet)', 'var(--gold)', 'var(--ok)'];
  const MIN_N = 24; // panel cukup agar lengkungan penuh; item diulang (salinan aria-hidden)

  const items = () => [
    ...projects.map((p, i) => ({
      kind: 'project', hue: HUES[i % 5], title: tx(p.title), meta: tx(p.meta), extra: p.stack.slice(0, 3).join(' · '),
      tag: 'a', attrs: `href="#quest/${p.slug}"`
    })),
    ...copyrights.map((c) => ({
      kind: 'haki', title: c.title, meta: tx(c.kind) + ' · ' + tx(c.date), extra: 'No. ' + c.number, img: c.img,
      tag: 'button', attrs: `type="button" data-haki="${c.slug}"`
    })),
    ...certs.map((c, i) => ({
      kind: 'cert', hue: HUES[(i + 1) % 5], title: tx(c.title), meta: c.issuer, extra: tx(c.date),
      tag: 'a', attrs: c.url ? `href="${c.url}" target="_blank" rel="noopener"` : 'href="#journey"'
    }))
  ];

  let els = [], N = 0, step = 0, R = 0, angle = 0, vel = 0, target = null, auto = reduced ? 0 : 5, built = false;

  function render() {
    const list = items(), reps = Math.ceil(MIN_N / list.length);
    let html = '';
    for (let r = 0; r < reps; r++) list.forEach((it, i) => {
      const dup = r > 0 ? ' aria-hidden="true" tabindex="-1"' : '';
      // absolute URL: url() inside --img resolves against tunnel.css (assets/css/), not the page
      const bg = it.img ? ` style="--img:url('${new URL(it.img, document.baseURI).href}')"` : ` style="--tc:${it.hue}"`;
      html += `<li class="tun-item tun--${it.kind}${built ? '' : ' tun-wait'}" data-i="${r * list.length + i}">
        <${it.tag} class="tun-panel" ${it.attrs}${dup}${bg} draggable="false">
          <span class="tun-kind">${esc(t('work.' + it.kind))}</span>
          <span class="tun-no">${String(i + 1).padStart(2, '0')}</span>
          <strong class="tun-title">${esc(it.title)}</strong>
          <span class="tun-meta">${esc(it.meta)}</span>
          <span class="tun-extra">${esc(it.extra)}</span>
        </${it.tag}></li>`;
    });
    ring.innerHTML = html;
    els = [...ring.children]; N = els.length; step = 360 / N;
    layout();
  }

  // ukuran mengikuti lebar layar; kamera di belakang pusat silinder → panel tengah jauh, tepi besar
  function layout() {
    const w = tunnel.clientWidth, pw = Math.max(110, Math.min(200, w * 0.13)), ph = pw * 1.35;
    R = (pw * 1.12 * N) / (2 * Math.PI);
    tunnel.style.setProperty('--pw', pw + 'px');
    tunnel.style.setProperty('--ph', ph + 'px');
    tunnel.style.setProperty('--th', ph * 1.6 + 'px');
    tunnel.style.perspective = R * 0.9 + 'px';
    ring.style.transform = `translateZ(${R * 0.55}px)`;
    draw();
  }

  const wrap = (a) => ((a % 360) + 540) % 360 - 180;
  function draw() {
    for (let i = 0; i < N; i++) {
      const rel = wrap(angle - i * step), s = els[i].style;
      if (Math.abs(rel) > 80) { s.visibility = 'hidden'; continue; }
      s.visibility = '';
      s.transform = `translate(-50%,-50%) rotateY(${rel}deg) translateZ(${-R}px)`;
    }
  }

  // loop animasi hanya saat tunnel terlihat & tab aktif
  let raf = 0, last = 0, onScreen = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (target !== null) {
      const d = target - angle;
      angle += d * Math.min(1, dt * 8);
      if (Math.abs(d) < 0.05) { angle = target; target = null; }
    } else if (!dragging) {
      vel += (auto - vel) * Math.min(1, dt * (reduced ? 10 : 1.5)); // inersia kembali ke kecepatan auto
      angle += vel * dt;
    }
    draw();
    raf = requestAnimationFrame(frame);
  }
  const run = () => { if (!raf && onScreen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const halt = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? halt() : run()));

  // drag / swipe (touch-action: pan-y → scroll vertikal halaman tetap jalan)
  let dragging = false, x0 = 0, xl = 0, tl = 0, moved = 0;
  const degPerPx = () => (180 / (Math.PI * R)) * 1.4;
  tunnel.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    dragging = true; moved = 0; x0 = xl = e.clientX; tl = performance.now(); target = null; vel = 0;
    tunnel.classList.add('dragging');
  });
  addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - xl, now = performance.now();
    angle -= dx * degPerPx();
    vel = (-dx * degPerPx()) / Math.max(0.008, (now - tl) / 1000);
    moved = Math.max(moved, Math.abs(e.clientX - x0)); xl = e.clientX; tl = now;
  });
  const release = () => {
    if (!dragging) return;
    dragging = false; tunnel.classList.remove('dragging');
    if (reduced) vel = 0;
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  // klik setelah drag bukan klik
  tunnel.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
  // hover di desktop: berhenti agar panel mudah diklik
  tunnel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') auto = 0; });
  tunnel.addEventListener('pointerleave', () => { if (built && !reduced) auto = 5; });

  const goTo = (i) => { target = angle + wrap(i * step - angle); run(); };
  const nearest = () => { let best = 0; for (let i = 0; i < N; i++) if (Math.abs(wrap(angle - i * step)) < Math.abs(wrap(angle - best * step))) best = i; return best; };
  document.getElementById('tunPrev')?.addEventListener('click', () => goTo((nearest() - 1 + N) % N));
  document.getElementById('tunNext')?.addEventListener('click', () => goTo((nearest() + 1) % N));
  ring.addEventListener('focusin', (e) => { const li = e.target.closest('.tun-item'); if (li) goTo(+li.dataset.i); });

  // perakitan oleh kursor AI saat pertama terlihat
  async function assemble() {
    const S = window.SWARM;
    if (reduced || !S) { finishBuild(); return; }
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const docRect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };
    auto = vel = 0;
    const T = docRect(tunnel), cs = [S.spawn(), S.spawn(), S.spawn(), S.spawn()];
    const total = String(items().length).padStart(2, '0');
    cs.forEach((c) => S.say(c, 'layout'));
    S.move(cs[0], T.x + 20, T.y + 20, 480); await sleep(500);
    S.click(T.x + 20, T.y + 20);
    const f = S.add('sw-frame sw-frame--ui', `<b>tunnel ${Math.round(T.w)}×${Math.round(T.h)} · ${N} panels</b>`);
    S.place(f, T.x, T.y, T.w, T.h);
    setTimeout(() => f.remove(), 1400);
    // panel yang terlihat dipasang dari kiri ke kanan, bergiliran oleh 4 kursor
    const vis = els.filter((el) => el.style.visibility !== 'hidden')
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter((o) => o.r.right > 0 && o.r.left < innerWidth)
      .sort((a, b) => a.r.left - b.r.left);
    await Promise.all(cs.map(async (c, k) => {
      for (let j = k; j < vis.length; j += 4) {
        const { el } = vis[j], R2 = docRect(el), no = el.querySelector('.tun-no').textContent;
        S.say(c, `place ${no}/${total}`);
        S.move(c, R2.x + R2.w / 2, R2.y + R2.h / 2, 300); await sleep(320);
        S.click(R2.x + R2.w / 2, R2.y + R2.h / 2);
        el.classList.remove('tun-wait');
        await sleep(120);
      }
    }));
    els.forEach((el) => el.classList.remove('tun-wait'));
    // tekan play di tengah
    const cx = T.x + T.w / 2, cy = T.y + T.h / 2;
    S.say(cs[3], 'play ▶'); S.move(cs[3], cx, cy, 380); await sleep(400);
    S.click(cx, cy);
    finishBuild();
    cs.forEach((c, i) => { S.say(c, '✓ done'); S.move(c, scrollX + (i % 2 ? innerWidth + 60 : -80), c.y, 600); setTimeout(() => c.el.remove(), 650); });
  }
  function finishBuild() { built = true; els.forEach((el) => el.classList.remove('tun-wait')); auto = reduced ? 0 : 5; }

  new IntersectionObserver((es) => es.forEach((e) => {
    onScreen = e.isIntersecting;
    if (onScreen) { run(); if (!built && !tunnel.dataset.assembling) { tunnel.dataset.assembling = '1'; assemble(); } } else halt();
  }), { threshold: 0.35 }).observe(tunnel);

  addEventListener('resize', layout);
  document.addEventListener('langchange', render);
  render();
}
