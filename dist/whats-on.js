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
    try {
      const res = await fetch('whats-on.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('unavailable');
      const data = await res.json();
      const today = startOfDay(new Date());
      const items = (Array.isArray(data.items) ? data.items : [])
        .filter(i => i && i.title)
        .map(i => ({ i, n: nextIn(i, today) }))
        .filter(x => x.n !== null)
        .sort((a, b) => a.n - b.n);
      if (!items.length) return;
      list.innerHTML = items.map(({ i, n }) => {
        const w = whenLabel(i, n, today);
        const href = i.cta && safeHref(i.cta.href);
        return `<li class="wo-card${n === 0 && w.badge === 'TODAY' ? ' is-today' : ''}">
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
      section.hidden = false;
    } catch (e) { /* leave section hidden */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
