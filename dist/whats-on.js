(() => {
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const NAMES = { sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' };
  const SHORT = { sun: 'SUN', mon: 'MON', tue: 'TUE', wed: 'WED', thu: 'THU', fri: 'FRI', sat: 'SAT' };
  const LOOKAHEAD = 14;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeHref = h => /^(tel:|https:\/\/wa\.me\/|https?:\/\/|#|mailto:)/i.test(h || '') ? h : '';

  function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

  // Days from today until the item next happens, or null if it shouldn't show.
  function nextIn(item, today) {
    if (item.date) {
      const [y, m, d] = String(item.date).split('-').map(Number);
      if (!y || !m || !d) return null;
      const diff = Math.round((new Date(y, m - 1, d) - today) / 864e5);
      return diff >= 0 && diff <= LOOKAHEAD ? diff : null;
    }
    const days = (item.days || []).map(s => String(s).toLowerCase().slice(0, 3)).filter(s => DAYS.includes(s));
    if (!days.length) return null;
    const t = today.getDay();
    return Math.min(...days.map(s => (DAYS.indexOf(s) - t + 7) % 7));
  }

  function whenLabel(item, inDays, today) {
    const days = (item.days || []).map(s => String(s).toLowerCase().slice(0, 3)).filter(s => DAYS.includes(s));
    if (!item.date && days.length === 7) return { badge: 'DAILY', text: 'Every day' };
    if (inDays === 0) return { badge: 'TODAY', text: 'Today' };
    if (inDays === 1) return { badge: 'TMRW', text: 'Tomorrow' };
    const day = new Date(today); day.setDate(day.getDate() + inDays);
    const key = DAYS[day.getDay()];
    if (item.date) return { badge: SHORT[key], text: day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }) };
    return { badge: SHORT[key], text: days.length > 1 ? days.map(s => NAMES[s].slice(0, 3)).join(' · ') : 'Every ' + NAMES[key] };
  }

  async function init() {
    const section = document.getElementById('whats-on');
    const list = document.getElementById('whats-on-list');
    if (!section || !list) return;
    initSignup();
    try {
      const res = await fetch('whats-on.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('unavailable');
      const data = await res.json();
      const today = startOfDay(new Date());
      const items = (Array.isArray(data.items) ? data.items : [])
        .filter(i => i && i.title)
        .map(i => ({ i, n: nextIn(i, today) }))
        .filter(x => x.n !== null)
        .sort((a, b) => ((b.i.image || b.i.style) ? 1 : 0) - ((a.i.image || a.i.style) ? 1 : 0) || a.n - b.n);
      renderSpecials(data, today);
      if (!items.length) return;
      list.innerHTML = items.map(({ i, n }) => {
        const w = whenLabel(i, n, today);
        const href = i.cta && safeHref(i.cta.href);
        const img = i.image && /^assets\/[\w\/.-]+$/.test(i.image) ? i.image : '';
        const retro = i.style === 'retro';
        return `<li class="wo-card${img || retro ? ' wo-feature' : ''}${retro ? ' wo-retro' : ''}${n === 0 && w.badge === 'TODAY' ? ' is-today' : ''}">
          ${img ? `<img class="wo-img" src="${esc(img)}" alt="" loading="lazy">` : ''}${retro ? '<div class="wo-vinyl" aria-hidden="true"><span></span></div><p class="wo-retro-word" aria-hidden="true">THROW<br>BACK</p>' : ''}
          <div class="wo-badge"><b>${esc(w.badge)}</b></div>
          <div class="wo-body">
            ${i.tag ? `<p class="wo-tag">${esc(i.tag)}</p>` : ''}
            <h3>${esc(i.title)}</h3>
            <p class="wo-when">${esc(w.text)}${i.time ? ` · ${esc(i.time)}` : ''}</p>
            ${i.detail ? `<p class="wo-detail">${esc(i.detail)}</p>` : ''}
            ${href ? `<a class="wo-cta" href="${esc(href)}">${esc(i.cta.label || 'Find out more')} <svg><use href="#arrow"/></svg></a>` : ''}
          </div>
        </li>`;
      }).join('');
      list.hidden = false;
    } catch (e) { /* leave event list hidden */ }
  }

  function renderSpecials(data, today) {
    const wrap = document.getElementById('wo-specials'), week = document.getElementById('wo-week');
    if (!wrap || !week || !Array.isArray(data.specials)) return;
    const order = ['mon','tue','wed','thu','fri','sat','sun'];
    const todayKey = DAYS[today.getDay()];
    const list = data.specials.filter(s => s && s.title && order.includes(String(s.day).toLowerCase().slice(0,3)))
      .sort((a, b) => order.indexOf(a.day.slice(0,3)) - order.indexOf(b.day.slice(0,3)));
    if (!list.length) return;
    if (matchMedia('(max-width: 740px)').matches) {
      const ti = list.findIndex(s => s.day.slice(0,3) === todayKey);
      if (ti > 0) list.push(...list.splice(0, ti)); // phones: start from today
    }
    week.innerHTML = list.map(s => {
      const k = s.day.toLowerCase().slice(0,3), isToday = k === todayKey;
      const photo = s.photo && /^assets\/[\w\/.-]+$/.test(s.photo) ? s.photo : '';
      return `<li class="wo-day${isToday ? ' is-today' : ''}"${isToday ? ' aria-current="date"' : ''}>
        ${photo ? `<div class="wo-day-photo"><img src="${esc(photo)}" alt="" loading="lazy"></div>` : ''}
        <div class="wo-day-body"><p class="wo-day-name">${isToday ? 'TODAY · ' : ''}${esc(NAMES[k].toUpperCase())}</p><h4>${esc(s.title)}</h4>${s.detail ? `<p>${esc(s.detail)}</p>` : ''}</div>
      </li>`;
    }).join('');
    wrap.hidden = false;
  }

  const WHATSAPP = '260571006354';
  function initSignup() {
    const form = document.getElementById('wo-signup');
    if (!form) return;
    const err = document.getElementById('wo-error');
    form.addEventListener('input', () => { err.hidden = true; });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const name = form.querySelector('#wo-name').value.trim().replace(/\s+/g, ' ');
      const picks = [...form.querySelectorAll('input[name="interest"]:checked')].map(i => i.value);
      const consent = form.querySelector('#wo-consent').checked;
      let msg = '';
      if (!name) msg = 'Please add your first name.';
      else if (!picks.length) msg = 'Pick at least one thing to hear about.';
      else if (!consent) msg = 'Please tick the box to agree to WhatsApp updates.';
      err.textContent = msg; err.hidden = !msg;
      if (msg) return;
      const text = `Hi Spillway! Please add me to your updates list.\nName: ${name}\nTell me about: ${picks.join(', ')}\nI agree to receive WhatsApp updates from Spillway. I can reply STOP any time.`;
      window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
