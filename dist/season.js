/* Spillway festive season: 1 December – 15 January (visitor's local date).
   Preview any time with ?xmas=1, switch off with ?xmas=0. */
(() => {
  const params = new URLSearchParams(location.search);
  const q = (params.get('xmas') || '').replace(/[^0-9a-z]/gi, '').slice(0, 1) || null; // tolerate '1.' or '1/'
  // ?xmasdate=2026-12-28 previews how a given day looks
  const fake = /^\d{4}-\d{2}-\d{2}$/.test((params.get('xmasdate') || '').slice(0, 10)) ? new Date(params.get('xmasdate').slice(0, 10) + 'T12:00:00') : null;
  const now = fake || new Date();
  let m = now.getMonth(), d = now.getDate();
  if (q === '1' && !fake && !((m === 11) || (m === 0 && d <= 15))) { m = 11; d = 1; } // plain preview = 1 December
  const inSeason = (m === 11) || (m === 0 && d <= 15);
  if (q === '0' || (!inSeason && q !== '1')) return;

  const root = document.documentElement;
  root.classList.add('is-christmas');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Greeting that follows the calendar
  const greeting = (m === 11 && d <= 25) ? 'MERRY CHRISTMAS' : (m === 11 ? 'HAPPY HOLIDAYS' : 'HAPPY NEW YEAR');

  function decorate() {
    // Hero eyebrow + ribbon wording
    const eyebrow = document.querySelector('.hero-eyebrow');
    if (eyebrow && !eyebrow.dataset.xmas) {
      eyebrow.dataset.xmas = '1';
      eyebrow.innerHTML = `<span class="spark">✳</span> ${greeting} FROM SPILLWAY.`;
    }
    document.querySelectorAll('.brand-ribbon span').forEach(s => {
      if (s.textContent.trim().toUpperCase() === 'CHILL') s.textContent = greeting;
    });

    // Baubles hanging over What's On
    const wo = document.querySelector('.whats-on');
    if (wo && !wo.querySelector('.xmas-baubles')) {
      const b = document.createElement('div');
      b.className = 'xmas-baubles'; b.setAttribute('aria-hidden', 'true');
      b.innerHTML = '<img src="assets/xmas/baubles.svg" alt="">';
      wo.prepend(b);
    }

    // Gold confetti over the hero
    const hero = document.querySelector('.hero');
    if (hero && !RM && !hero.querySelector('.xmas-confetti')) confetti(hero);
  }

  function confetti(host) {
    const c = document.createElement('canvas');
    c.className = 'xmas-confetti'; c.setAttribute('aria-hidden', 'true');
    host.appendChild(c);
    const ctx = c.getContext('2d');
    const golds = ['#f7dc8c', '#e9b949', '#c58a1c', '#fff1c1', '#d9a43a'];
    let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1), parts = [], raf = 0, visible = true;
    function size() {
      W = host.clientWidth; H = host.clientHeight;
      c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(46, W / 28));
      while (parts.length < n) parts.push(spawn(true));
      parts.length = n;
    }
    function spawn(anywhere) {
      return {
        x: Math.random() * W, y: anywhere ? Math.random() * H : -20,
        w: 4 + Math.random() * 7, h: 6 + Math.random() * 10,
        vy: 18 + Math.random() * 30, vx: -8 + Math.random() * 16,
        rot: Math.random() * Math.PI, vr: -1.5 + Math.random() * 3,
        flip: Math.random() * Math.PI * 2, vf: 2 + Math.random() * 3,
        col: golds[(Math.random() * golds.length) | 0], blur: Math.random() < .25
      };
    }
    let last = performance.now();
    function frame(t) {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.flip) * 10) * dt; p.rot += p.vr * dt; p.flip += p.vf * dt;
        if (p.y > H + 20) Object.assign(p, spawn(false));
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.flip));
        ctx.globalAlpha = p.blur ? .35 : .9;
        ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      raf = visible ? requestAnimationFrame(frame) : 0;
    }
    size(); addEventListener('resize', size);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }).observe(host);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorate); else decorate();
})();
