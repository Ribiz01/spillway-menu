/* Spillway fluid layer — Apple-style motion for the menu.
   Springs (interruptible, velocity-aware), drag-to-dismiss sheets with
   momentum projection and rubber-banding, and light haptics.
   Loaded after app.js; it wraps the two dialogs and leaves app logic alone. */
(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const MOBILE = matchMedia('(max-width: 740px)');

  // Apple's momentum projection (Designing Fluid Interfaces).
  const project = (v, d = 0.998) => (v / 1000) * d / (1 - d);
  // Progressive resistance past a boundary.
  const rubberband = (over, dim, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));

  // A spring that always animates from the live (presentation) value and
  // keeps its velocity when re-targeted, so it can be interrupted any time.
  function makeSpring(state, apply, scale) {
    let raf = 0, target = 0, k = 0, c = 0, done = null;
    const eps = () => Math.max(0.002, scale() * 0.002);
    function tick(last) {
      return now => {
        const dt = Math.min(0.064, (now - last) / 1000);
        const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
        for (let i = 0; i < n; i++) {
          const a = -k * (state.x - target) - c * state.v;
          state.v += a * h; state.x += state.v * h;
        }
        apply(state.x);
        if (Math.abs(state.x - target) < eps() && Math.abs(state.v) < eps() * 20) {
          state.x = target; state.v = 0; apply(target); raf = 0;
          const f = done; done = null; if (f) f();
          return;
        }
        raf = requestAnimationFrame(tick(now));
      };
    }
    return {
      to(t, { damping = 1, response = 0.35, velocity } = {}, cb) {
        if (velocity !== undefined) state.v = velocity;
        target = t; done = cb || null;
        k = (2 * Math.PI / response) ** 2;
        c = (4 * Math.PI * damping) / response;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick(performance.now()));
      },
      stop() { cancelAnimationFrame(raf); raf = 0; done = null; },
      get running() { return !!raf; }
    };
  }

  function haptic(ms = 8) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

  function sheet(dialog, kind) {
    if (!dialog || dialog.dataset.fluid) return;
    dialog.dataset.fluid = '1';
    const native = { show: dialog.showModal.bind(dialog), close: dialog.close.bind(dialog) };
    const st = { x: 0, v: 0 };
    let mode = 'pop', D = 1, closing = false, rv;

    const grabber = document.createElement('div');
    grabber.className = 'sheet-grabber';
    grabber.setAttribute('aria-hidden', 'true');
    dialog.prepend(grabber);

    function apply(x) {
      const p = Math.max(0, Math.min(1, 1 - x / D));
      dialog.style.setProperty('--sheet-p', p.toFixed(3));
      if (mode === 'bottom') dialog.style.transform = `translate3d(0,${x.toFixed(2)}px,0)`;
      else if (mode === 'right') dialog.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
      else if (mode === 'pop') { dialog.style.transform = `scale(${(1 - 0.04 * x).toFixed(4)})`; dialog.style.opacity = String(p); }
      else { dialog.style.transform = ''; dialog.style.opacity = String(p); }
    }
    const spr = makeSpring(st, apply, () => D);

    function measure() {
      mode = RM.matches ? 'fade' : MOBILE.matches ? 'bottom' : kind === 'table' ? 'right' : 'pop';
      dialog.dataset.sheet = mode;
      D = mode === 'bottom' ? dialog.offsetHeight + 24 : mode === 'right' ? dialog.offsetWidth + 24 : 1;
    }

    function finishClose() {
      closing = false;
      dialog.classList.remove('is-closing');
      native.close(rv);
      dialog.style.transform = ''; dialog.style.opacity = '';
      dialog.style.removeProperty('--sheet-p');
      st.x = 0; st.v = 0;
    }

    function animateClose(velocity) {
      closing = true;
      dialog.classList.add('is-closing');
      const resp = mode === 'fade' ? 0.2 : 0.32;
      spr.to(D, { damping: 1, response: resp, velocity }, finishClose);
    }

    dialog.showModal = function () {
      const wasClosing = closing;
      closing = false;
      dialog.classList.remove('is-closing');
      if (!dialog.open) {
        dialog.style.transform = ''; dialog.style.opacity = '';
        native.show();
        measure();
        const lp = mode === 'pop' && window.__fluidLastPress && window.__fluidLastPress();
        if (lp) {
          const r = dialog.getBoundingClientRect();
          const ox = Math.max(0, Math.min(r.width, lp.x - r.left)), oy = Math.max(0, Math.min(r.height, lp.y - r.top));
          dialog.style.transformOrigin = `${ox}px ${oy}px`;
        } else dialog.style.transformOrigin = '';
        st.x = D; st.v = 0; apply(D);
      } else if (!wasClosing) { return; }
      // Tap-opened: critically damped, no overshoot.
      spr.to(0, { damping: 1, response: mode === 'fade' ? 0.2 : 0.38 });
    };

    dialog.close = function (value) {
      if (!dialog.open || closing) return;
      rv = value;
      animateClose();
    };

    dialog.addEventListener('cancel', e => { e.preventDefault(); dialog.close(); });

    // ---- Drag to dismiss (bottom sheet) ----
    let drag = null, justDragged = false;
    const hist = [];
    const now = () => performance.now();

    function begin(pos) {
      spr.stop();
      if (closing) { closing = false; dialog.classList.remove('is-closing'); }
      drag = { start: pos, base: st.x };
      hist.length = 0; hist.push([pos, now()]);
      dialog.classList.add('is-dragging');
    }
    function move(pos) {
      const raw = drag.base + (pos - drag.start);
      const x = raw < 0 ? -rubberband(-raw, D) : raw; // resist pulling up past open
      st.x = x; apply(x);
      const t = now(); hist.push([pos, t]);
      while (hist.length > 2 && t - hist[0][1] > 90) hist.shift();
    }
    function end() {
      if (!drag) return;
      const [p0, t0] = hist[0], [p1, t1] = hist[hist.length - 1];
      let v = t1 > t0 ? (p1 - p0) / ((t1 - t0) / 1000) : 0;
      if (now() - t1 > 80) v = 0; // finger stopped before lifting
      drag = null;
      dialog.classList.remove('is-dragging');
      justDragged = true; setTimeout(() => { justDragged = false; }, 50);
      const landing = st.x + project(v);
      if (landing > D * 0.5) { rv = undefined; haptic(6); animateClose(v); }
      else spr.to(0, { damping: Math.abs(v) > 300 ? 0.8 : 1, response: 0.3, velocity: v });
    }

    // Touch: whole sheet, engages when content is scrolled to the top.
    let touch = null;
    dialog.addEventListener('touchstart', e => {
      if (mode !== 'bottom' || e.touches.length !== 1) return;
      const t = e.touches[0];
      const onGrabber = !!e.target.closest('.sheet-grabber');
      touch = { x: t.clientX, y: t.clientY, grab: onGrabber, decided: onGrabber };
      if (onGrabber) begin(t.clientY);
      else if (spr.running) { begin(t.clientY); touch.decided = true; touch.grab = true; } // catch it mid-flight
    }, { passive: true });
    dialog.addEventListener('touchmove', e => {
      if (!touch) return;
      const t = e.touches[0];
      if (!touch.decided) {
        const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
        if (Math.hypot(dx, dy) < 10) return; // hysteresis
        touch.decided = true;
        if (dy > 0 && Math.abs(dy) > Math.abs(dx) && dialog.scrollTop <= 0) { touch.grab = true; begin(touch.y); }
        else { touch = null; return; }
      }
      if (touch.grab && drag) { e.preventDefault(); move(t.clientY); }
    }, { passive: false });
    const touchEnd = () => { if (touch && touch.grab) end(); touch = null; };
    dialog.addEventListener('touchend', touchEnd);
    dialog.addEventListener('touchcancel', touchEnd);

    // Mouse/pen: the grabber handle.
    grabber.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || mode !== 'bottom') return;
      grabber.setPointerCapture(e.pointerId); begin(e.clientY);
    });
    grabber.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && drag) move(e.clientY); });
    grabber.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') end(); });
    grabber.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') end(); });

    // A drag must never also count as a tap on the backdrop or content.
    dialog.addEventListener('click', e => { if (justDragged) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

    addEventListener('resize', () => {
      if (!dialog.open || drag || closing) return;
      const wasOpenAtRest = !spr.running && st.x === 0;
      measure();
      if (wasOpenAtRest) apply(0);
    });
  }

  // iOS Safari only applies :active (press feedback) when a touch listener exists.
  document.addEventListener('touchstart', () => {}, { passive: true });
  // Remember where the user pressed, so a popup can grow out of it (spatial consistency).
  let lastPress = null;
  addEventListener('pointerdown', e => { lastPress = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
  window.__fluidLastPress = () => (lastPress && performance.now() - lastPress.t < 1500 ? lastPress : null);

  function init() {
    sheet(document.getElementById('item-dialog'), 'item');
    sheet(document.getElementById('table-dialog'), 'table');

    // Haptic tick when something lands on the table (the causal moment).
    const count = document.querySelector('.table-count');
    if (count) {
      let last = parseInt(count.textContent, 10) || 0;
      new MutationObserver(() => {
        const n = parseInt(count.textContent, 10) || 0;
        if (n > last) {
          haptic(10);
          document.querySelectorAll('.table-count').forEach(el => {
            el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
          });
        }
        last = n;
      }).observe(count, { childList: true, characterData: true, subtree: true });
    }

    // Inline validation for the sign-up name field (validate as you go, not only on submit).
    const name = document.getElementById('wo-name');
    if (name) name.addEventListener('blur', () => name.classList.toggle('is-invalid', !name.value.trim()));
    if (name) name.addEventListener('input', () => name.classList.remove('is-invalid'));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
