// Swarm "AI membangun halaman" (docs/AGENT-LOG.md, Spec Swarm). Script biasa, tanpa library.
// Konten sudah ada di HTML; ini hanya lapisan visual. Jalan setiap load; tiap kartu yang masuk layar
// mendapat kursor baru (kursor lama tetap bekerja): layout → bingkai → cat → tiap elemen diinspeksi,
// teks diberi kerangka baris lalu diketik dengan caret, media diklik lalu digambar.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const NAMES = ['UI', 'API', 'DB', 'Ops'];
  const MAX_CURSORS = 12, MAX_PARTS = 18;
  const PART = 'h1,h2,h3,h4,p,li,dt,dd,img,svg,canvas,a,button,input,textarea,select,label,span,small,time,.chip,.tag,.card-h,[class*="stat"]';
  const queue = [];
  let io, skip, active = 0, spawned = 0, stopped = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // semua posisi dalam koordinat dokumen, diukur sekali, agar tetap benar walau halaman di-scroll
  const doc = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, r: r.right + scrollX, b: r.bottom + scrollY };
  };
  const add = (cls, html) => {
    const el = document.createElement('div');
    el.className = cls; el.innerHTML = html || ''; el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    return el;
  };
  const place = (el, x, y, w, h) => Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const move = (c, x, y, ms = 420) => {
    c.el.style.transitionDuration = ms + 'ms';
    c.el.style.transform = `translate(${x}px,${y}px)`;
    c.x = x; c.y = y;
  };
  const say = (c, what) => { c.label.textContent = c.name + (what ? ' · ' + what : ''); };
  const click = (x, y) => { const k = add('sw-click'); place(k, x, y, 26, 26); setTimeout(() => k.remove(), 500); };
  const desc = (el) => {
    const k = [...el.classList].find((n) => !n.startsWith('sw-'));
    return el.tagName.toLowerCase() + (k ? '.' + k : '');
  };
  // kotak inspeksi ala DevTools: tag.kelas + ukuran
  const inspect = (el, R) => {
    const b = add('sw-box', '<i></i>');
    place(b, R.x, R.y, R.w, R.h);
    b.firstChild.textContent = `${desc(el)} ${Math.round(R.w)}×${Math.round(R.h)}`;
    return b;
  };

  // dipakai ulang oleh tunnel.js untuk animasi "AI merakit tunnel"
  window.SWARM = { spawn, move, say, click, add, place };

  function start() {
    // dipanggil setelah DOMContentLoaded agar kartu proyek dari main.js sudah ada
    const cards = [...document.querySelectorAll('.card.reveal, .card.quest')];
    if (!cards.length) return;
    skip = document.createElement('button');
    const id = document.documentElement.lang === 'id';
    skip.type = 'button'; skip.className = 'sw-skip'; skip.hidden = true;
    skip.textContent = id ? 'Lewati ›' : 'Skip ›';
    skip.setAttribute('aria-label', id ? 'Lewati animasi intro' : 'Skip intro animation');
    skip.addEventListener('click', stop);
    document.body.appendChild(skip);

    cards.forEach((c) => c.classList.add('sw-card', 'sw-pending'));
    io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target); queue.push(e.target); pump();
    }), { threshold: 0.15 });
    cards.forEach((c) => io.observe(c));
  }

  function pump() {
    while (!stopped && queue.length && active < MAX_CURSORS) build(queue.shift());
    skip.hidden = stopped || active === 0;
  }

  function spawn() {
    const name = NAMES[spawned++ % 4], i = spawned;
    const el = add('sw-cur sw-cur--' + name.toLowerCase(),
      '<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M1 1l13 10-6 1 3 6-2 1-3-6-5 4z"/></svg><span></span>');
    const c = { el, name, label: el.querySelector('span') };
    say(c, '');
    move(c, scrollX + (i % 2 ? innerWidth + 40 : -60), scrollY + (i % 3 ? -40 : innerHeight + 40), 0);
    return c;
  }

  // elemen isi kartu terluar yang terlihat, berurutan sesuai dokumen
  function partsOf(card) {
    const all = [...card.querySelectorAll(PART)].filter((el) => el.getClientRects().length);
    const top = all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
    // shortcut: kartu sangat padat → sisa setelah MAX_PARTS muncul bersama langkah terakhir
    if (top.length > MAX_PARTS) top.splice(MAX_PARTS - 1, top.length, top.slice(MAX_PARTS - 1));
    return top;
  }
  const isText = (el) => !Array.isArray(el) && el.textContent.trim() && !el.querySelector('img,svg,canvas');

  // kotak tiap baris teks relatif terhadap elemen (Range memberi satu kotak per baris)
  function lines(el) {
    const e = el.getBoundingClientRect(), rg = document.createRange();
    rg.selectNodeContents(el);
    const out = [];
    [...rg.getClientRects()].forEach((b) => {
      if (!b.width) return;
      const last = out[out.length - 1];
      if (last && Math.abs(b.top - e.top - last.t) < 4) { last.r = Math.max(last.r, b.right - e.left); last.b = Math.max(last.b, b.bottom - e.top); }
      else out.push({ t: b.top - e.top, b: b.bottom - e.top, l: b.left - e.left, r: b.right - e.left });
    });
    return out.length ? out : [{ t: 0, b: e.height, l: 0, r: e.width }];
  }
  // baris di atas tampil penuh; baris aktif terbuka sampai x
  const poly = (t, b, x) => `polygon(0 0,100% 0,100% ${t}px,${x}px ${t}px,${x}px ${b}px,0 ${b}px)`;

  async function typeText(c, el) {
    const E = doc(el), ls = lines(el), last = ls[ls.length - 1];
    say(c, desc(el));
    const box = inspect(el, E);
    // 1) kerangka baris abu-abu, kursor menyeret dari baris pertama ke terakhir
    const sk = ls.map((ln) => { const s = add('sw-skel'); place(s, E.x + ln.l, E.y + ln.t + (ln.b - ln.t) * 0.2, ln.r - ln.l, (ln.b - ln.t) * 0.6); return s; });
    move(c, E.x + ls[0].l, E.y + ls[0].t, 180); await sleep(180);
    move(c, E.x + last.r, E.y + last.b, 240); await sleep(260);
    // 2) ketik per baris dengan caret berkedip
    const caret = add('sw-caret');
    for (let k = 0; k < ls.length; k++) {
      if (stopped) return;
      const ln = ls[k], y = E.y + (ln.t + ln.b) / 2, w = ln.r - ln.l;
      const ms = Math.min(560, Math.max(200, w * 0.9)), steps = Math.max(4, Math.round(w / 9));
      sk[k].remove();
      el.style.transition = caret.style.transition = 'none';
      el.style.clipPath = poly(ln.t, ln.b, ln.l);
      place(caret, E.x + ln.l, E.y + ln.t, 2, ln.b - ln.t);
      void el.offsetWidth;
      el.style.transition = `clip-path ${ms}ms steps(${steps})`;
      caret.style.transition = `left ${ms}ms steps(${steps})`;
      el.style.clipPath = poly(ln.t, ln.b, ln.r + 2);
      caret.style.left = E.x + ln.r + 2 + 'px';
      move(c, E.x + ln.l, y, 120); await sleep(120);
      move(c, E.x + ln.r, y, ms - 120); await sleep(ms - 60);
    }
    caret.remove(); box.remove();
    el.style.clipPath = el.style.transition = '';
  }

  async function popIn(c, part) {
    const els = [].concat(part), R = doc(els[0]);
    say(c, els.length > 1 ? '+' + els.length + ' items' : desc(els[0]));
    const box = inspect(els[0], R);
    move(c, R.x + R.w / 2, R.y + R.h / 2, 260); await sleep(280);
    click(R.x + R.w / 2, R.y + R.h / 2);
    els.forEach((el) => el.classList.add('sw-on'));
    move(c, R.r - 6, R.b - 6, 260); await sleep(280);
    box.remove();
  }

  async function build(card) {
    active++;
    const c = spawn();
    const parts = partsOf(card);
    parts.flat().forEach((el) => el.classList.add('sw-part'));
    const R = doc(card);

    // 1) layout: garis bantu + bingkai bertuliskan ukuran
    say(c, 'layout');
    move(c, R.x, R.y, 480); await sleep(500);
    if (stopped) return;
    click(R.x, R.y);
    const gh = add('sw-guide sw-guide--h'), gv = add('sw-guide sw-guide--v');
    place(gh, R.x - 40, R.y, R.w + 80, 0); place(gv, R.x, R.y - 40, 0, R.h + 80);
    const f = add('sw-frame sw-frame--' + c.name.toLowerCase(), `<b>${Math.round(R.w)}×${Math.round(R.h)}</b>`);
    place(f, R.x, R.y, R.w, R.h);
    move(c, R.r - 12, R.b - 12, 560); await sleep(600);
    // 2) cat latar kartu
    say(c, 'paint');
    card.classList.remove('sw-pending');
    card.classList.add('in');
    move(c, R.x + R.w / 2, R.y + R.h / 2, 300); await sleep(340);
    setTimeout(() => { f.remove(); gh.remove(); gv.remove(); }, 600);

    // 3) isi kartu
    for (const p of parts) {
      if (stopped) return;
      if (isText(p)) { p.classList.add('sw-on'); await typeText(c, p); } else await popIn(c, p);
    }
    if (stopped) return;
    // lepas kelas sementara agar transisi hover/reveal asli kartu kembali
    card.querySelectorAll('.sw-part').forEach((el) => el.classList.remove('sw-part', 'sw-on'));
    card.classList.remove('sw-card');
    say(c, '✓ done');
    await sleep(300);
    move(c, c.x - scrollX < innerWidth / 2 ? scrollX - 80 : scrollX + innerWidth + 60, c.y, 500);
    setTimeout(() => c.el.remove(), 520);
    active--; pump();
  }

  function stop() {
    stopped = true;
    io.disconnect();
    document.querySelectorAll('.sw-pending').forEach((c) => { c.classList.remove('sw-pending'); c.classList.add('in'); });
    document.querySelectorAll('.sw-card').forEach((c) => c.classList.remove('sw-card'));
    document.querySelectorAll('.sw-part').forEach((el) => { el.classList.remove('sw-part', 'sw-on'); el.style.clipPath = el.style.transition = ''; });
    document.querySelectorAll('.sw-cur,.sw-frame,.sw-click,.sw-skip,.sw-box,.sw-skel,.sw-caret,.sw-guide').forEach((e) => e.remove());
  }

  // script ini defer (jalan sebelum module main.js yang merender kartu proyek), jadi tunggu DOMContentLoaded
  document.readyState === 'complete' ? start() : document.addEventListener('DOMContentLoaded', start, { once: true });
})();
