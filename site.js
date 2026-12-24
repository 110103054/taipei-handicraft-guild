// 網站互動：開船動畫、會員與活動篩選、表單、公會收件頁。
{
const root = document.documentElement, PREVIEW = root.hasAttribute('data-preview');
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const en = () => $('.r').lang === 'en';
const T = {
  zh: { sail: ['開船', '航行中', '再開一次'], count: (n) => n ? n + ' 家' : '沒有符合的會員，換個材質或地區試試。',
    busy: '送出中', fail: '沒有送出，請稍後再試一次。你填的內容還在。', off: '線上收件還沒有開通，這份內容沒有送出。',
    mail: '已經開啟你的郵件軟體，按下寄出後公會才會收到。沒有跳出郵件的話，請直接寫信到 ', 
    ok: { request: '公會收到了。確認後會公開在這一頁，你的電子郵件不會顯示。', contact: '公會收到了，會用你留的電子郵件回覆。', member: '公會收到了，會替你轉給這家會員。' }, about: (t) => '我對「' + t + '」有興趣。' },
  en: { sail: ['Set sail', 'Sailing', 'Sail again'], count: (n) => n ? n + (n === 1 ? ' member' : ' members') : 'No members match. Try another material or city.',
    busy: 'Sending', fail: 'This was not sent. Please try again later. What you typed is still here.', off: 'Online messages are not open yet, so this was not sent.',
    mail: 'Your mail app should have opened. The guild gets this once you press send there. If nothing opened, write to ',
    ok: { request: 'The guild has your request. It will appear on this page once checked, without your email.', contact: 'The guild has your message and will reply to your email.', member: 'The guild has your question and will pass it to this member.' }, about: (t) => 'I am interested in "' + t + '".' },
};
const t = () => T[en() ? 'en' : 'zh'];
const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let frame = 0, wait = 0, page = root.dataset.page, stop = [];

// 開船：捲到地圖時自動開一次，產品圖由下往上逐塊打開。逐格設定 SVG 裁切，不靠 CSS 轉場，iPhone Safari 也適用。
function boat() {
  const b = $('#boat'); if (!b) return () => {};
  const { WAY, TH } = JSON.parse($('#way').textContent), btn = $('.pb'), lifts = $$('.lift'), bob = $('g', b), NS = 'http://www.w3.org/2000/svg';
  const LONG = 1300, at = lifts.map(() => null), svg = $('.map');
  const doors = lifts.map((l, n) => {
    const box = l.parentNode.previousElementSibling.getBBox(), c = document.createElementNS(NS, 'clipPath'), r = document.createElementNS(NS, 'rect');
    c.id = 'lift' + n; r.setAttribute('x', box.x - 4); r.setAttribute('width', box.width + 8); c.append(r); $('defs', svg).append(c); l.setAttribute('clip-path', `url(#lift${n})`);
    return { box, r };
  });
  let p = 0, fade = false;
  const door = (n, k) => {
    const { box, r } = doors[n], h = (box.height + 8) * (fade ? 1 : k);
    r.setAttribute('y', (box.y + 4 + box.height - h).toFixed(1)); r.setAttribute('height', h.toFixed(1)); lifts[n].setAttribute('opacity', Math.min(1, fade ? k : k * 1.5).toFixed(2));
  };
  // 回傳是否還有產品圖沒開完
  const open = (now) => at.map((t0, n) => { const k = t0 === null ? 0 : Math.max(0, Math.min(1, (now - t0) / LONG)); door(n, 1 - (1 - k) ** 3); return k < 1; }).some(Boolean);
  const draw = () => {
    const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, i = e * (WAY.length - 1), a = Math.floor(i), c = Math.min(a + 1, WAY.length - 1), k = i - a;
    const x = WAY[a][0] + (WAY[c][0] - WAY[a][0]) * k, y = WAY[a][1] + (WAY[c][1] - WAY[a][1]) * k;
    b.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    btn.className = 'pb' + (p === 0 ? '' : p < 1 ? ' go' : ' re'); btn.title = t().sail[p === 0 ? 0 : p < 1 ? 1 : 2]; btn.setAttribute('aria-label', btn.title);
    bob.classList.toggle('bob', p < 1);
    return x;
  };
  const shut = () => { p = 0; at.fill(null); draw(); open(0); };
  const end = () => { cancelAnimationFrame(frame); clearTimeout(wait); p = 1; at.fill(-LONG); draw(); open(0); };
  const sail = () => {
    let t0 = null; fade = calm.matches;
    const step = (now) => {
      t0 ??= now;
      if (fade) { if (p !== 1) { p = 1; draw(); at.forEach((_, n) => { at[n] = now + n * 220; }); } }
      else if (p < 1) { p = Math.max(.0001, Math.min(1, (now - t0) / 4600)); const x = draw(); at.forEach((v, n) => { if (v === null && (x < TH[n] || p === 1)) at[n] = now; }); }
      if (open(now) || p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  $$('[data-act]').forEach((el) => el.addEventListener('click', () => { if (p === 0) { clearTimeout(wait); sail(); } else if (p === 1) { cancelAnimationFrame(frame); shut(); wait = setTimeout(sail, 700); } }));
  shut();
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (p === 0) wait = setTimeout(() => { if (p === 0) sail(); }, 700); } }, { threshold: .4 });
    io.observe(svg); stop.push(() => io.disconnect());
  }
  return end;
}

// 會員名錄
function members(open) {
  const q = $('#q'); if (!q) return;
  const city = $('#city'), tabs = $$('.tb button'), items = $$('[data-m]'); let cat = '';
  const run = () => {
    const s = q.value.trim().toLowerCase(); let n = 0;
    items.forEach((el) => { const d = el.dataset, ok = (!cat || d.c.includes(cat)) && (!city.value || d.city === city.value) && (!s || d.s.includes(s)); el.hidden = !ok; n += ok; });
    $$('.wt dl>div').forEach((g) => { g.hidden = !$('a:not([hidden])', g); });
    for (const g of ['.wt', '.tl', '.gd']) { const el = $('#members ' + g); if (el) el.hidden = !$('[data-m]:not([hidden])', el); }
    tabs.forEach((b) => { const on = b.dataset.k === cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('#count').textContent = t().count(n); store.set('filter', { cat, city: city.value, q: q.value });
  };
  tabs.forEach((b) => b.addEventListener('click', () => { cat = b.dataset.k; run(); }));
  q.addEventListener('input', run); city.addEventListener('change', run);
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.go; q.value = ''; city.value = ''; open(); run(); $('#members').scrollIntoView(); }));
  const f = store.get('filter'); if (f) { cat = f.cat || ''; q.value = f.q || ''; city.value = f.city || ''; if (city.selectedIndex < 0) city.value = ''; run(); }
}

// 活動紀錄
function events() {
  const list = $$('article[data-k]'); if (!list.length) return;
  const tabs = $$('.tb button');
  tabs.forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.k; list.forEach((a) => { a.hidden = !!k && a.dataset.k !== k; });
    $$('.ey').forEach((y) => { y.hidden = !$('article:not([hidden])', y); const o = $('.eo', y); if (o) o.hidden = !$('article:not([hidden])', o); });
    tabs.forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
  }));
}

// 消息：過了截止日就標示，並排到最後
function news() {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  $$('[data-news]').forEach((box) => $$('article[data-end]', box).filter((a) => a.dataset.end < today).forEach((a) => {
    const s = document.createElement('span'); s.className = 'tag'; s.textContent = en() ? 'Closed' : '已截止'; $('h3', a).prepend(s); a.classList.add('off'); box.append(a);
  }));
}

// 收件：試用網址存在頁面資料庫，正式網站送到 data-endpoint
let ns; const use = (n) => (ns ??= {})[n] ??= (window.claude ? Promise.race([claude.use(n), new Promise((r) => setTimeout(r, 12000, null))]) : Promise.resolve(null)).catch(() => null);
let queue = Promise.resolve();
async function send(item) {
  if (PREVIEW) {
    const [db, user] = await Promise.all([use('db'), use('user')]), id = user && await user.id();
    if (!db || !id) throw 'off';
    const ref = db.doc('inbox/' + id);
    return queue = queue.catch(() => {}).then(async () => { const s = await ref.get(); await ref.set({ items: [...(s.exists ? s.data().items || [] : []), item] }); });
  }
  const url = root.dataset.endpoint, to = root.dataset.mail;
  if (!url && to) {
    location.href = 'mailto:' + to + '?subject=' + encodeURIComponent($('h1').textContent + (item.member ? ' ' + item.member : '')) + '&body=' + encodeURIComponent(item.rows.map((r) => r.name + '\n' + r.value).join('\n\n'));
    throw 'mail';
  }
  if (!url) throw 'off';
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(item) });
  if (!r.ok) throw 'fail';
}
function forms() {
  const f = $('form[data-form]'); if (!f) return;
  const key = 'draft-' + page, fields = $$('input,textarea', f), er = $('.er', f), btn = $('.bt', f);
  const d = store.get(key); if (d) fields.forEach((x, i) => { if (x.type === 'radio') x.checked = d[i] === true; else x.value = d[i] || ''; });
  const re = store.get('about'); if (re && f.dataset.form === 'contact') { store.set('about', null); $('textarea', f).value = t().about(re); $$('[type=radio]', f)[1].checked = true; }
  f.addEventListener('input', () => store.set(key, fields.map((x) => x.type === 'radio' ? x.checked : x.value)));
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); if (btn.disabled) return;
    const label = btn.textContent; btn.disabled = true; btn.textContent = t().busy; er.textContent = '';
    const rows = fields.filter((x) => x.type !== 'radio' || x.checked).map((x) => ({ name: x.type === 'radio' ? $('legend', f).textContent : x.closest('label').firstChild.textContent.trim(), value: x.type === 'radio' ? x.closest('label').textContent.trim() : x.value.trim(), email: x.type === 'email' }));
    try {
      await send({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), kind: f.dataset.form, member: f.dataset.member || '', lang: en() ? 'en' : 'zh', at: new Date().toISOString(), rows });
      store.set(key, null); const p = document.createElement('p'); p.className = 'dn'; p.setAttribute('role', 'status'); p.tabIndex = -1; p.textContent = t().ok[f.dataset.form]; f.replaceWith(p); p.focus();
    } catch (x) { er.textContent = x === 'off' ? t().off : x === 'mail' ? t().mail + root.dataset.mail : t().fail; btn.disabled = false; btn.textContent = label; }
  });
}

// 商機：公會公開的需求
async function requests() {
  $$('.ls a').forEach((a) => a.addEventListener('click', () => { const b = a.closest('li').querySelector('b'); if (b) store.set('about', b.textContent); }));
  const ul = $('[data-requests]'); if (!ul || !PREVIEW) return;
  const db = await use('db'); if (!db || !ul.isConnected) return;
  stop.push(db.collection('requests').orderBy('at', 'desc').onSnapshot((s) => {
    ul.replaceChildren(...s.docs.map((x) => {
      const v = x.data(), li = document.createElement('li'), b = document.createElement('b'), m = document.createElement('span'), a = document.createElement('a'), title = String(v.title || '');
      b.textContent = title; m.className = 'mt'; m.textContent = [v.detail, v.company].filter(Boolean).join(en() ? ', ' : '，');
      a.href = (en() ? 'en-' : '') + 'contact.html#work'; a.textContent = en() ? 'I am interested' : '我有興趣'; a.addEventListener('click', () => store.set('about', title));
      li.append(b, m, document.createElement('br'), a); return li;
    }));
  }, () => {}));
}

// 公會收件頁（只有網站管理者讀得到）
async function admin() {
  const box = $('#inbox'); if (!box) return;
  const say = (m) => { const p = document.createElement('p'); p.textContent = m; box.replaceChildren(p); };
  const [db, user] = await Promise.all([use('db'), use('user')]);
  if (!db || !user || !await user.canEdit()) return say('這一頁只有網站管理者能看。');
  let A = [], S = {}, R = {};
  const el = (n, c, x) => { const e = document.createElement(n); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const KIND = { request: '張貼需求', contact: '寫信給公會', member: '詢問會員' };
  const draw = () => {
    const L = A.flatMap((d) => d.items || []).filter((i) => !S[i.id]?.done).sort((a, b) => a.at < b.at ? 1 : -1);
    if (!L.length) return say('目前沒有待處理的來信。');
    box.replaceChildren(...L.map((i) => {
      const a = el('article'), dl = el('dl', 'cd'); a.append(el('h3', '', KIND[i.kind] + (i.member ? '：' + i.member : '')), el('p', 'mt', new Date(i.at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short' })), dl);
      i.rows.forEach((r) => dl.append(el('dt', '', r.name), el('dd', '', r.value)));
      const act = (x, f) => { const b = el('button', '', x); b.type = 'button'; b.onclick = async () => { b.disabled = true; try { await f(); } catch { b.disabled = false; b.textContent = '沒有存到，再按一次'; } }; a.append(b); };
      if (i.kind === 'request') { const v = i.rows.map((r) => r.value); R[i.id] ? act('從商機頁撤下', () => db.doc('requests/' + i.id).delete()) : act('公開到商機頁', () => db.doc('requests/' + i.id).set({ title: v[0], detail: v[1], company: v[2], at: i.at })); }
      act('處理完了', () => db.doc('inboxState/' + i.id).set({ done: true })); return a;
    }));
  };
  const bad = () => say('現在讀不到來信，請稍後再開一次。');
  stop.push(db.collection('inboxState').onSnapshot((s) => { S = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); draw(); }, bad), db.collection('requests').onSnapshot((s) => { R = Object.fromEntries(s.docs.map((d) => [d.id, 1])); draw(); }, bad), db.collection('inbox').onSnapshot((s) => { A = s.docs.map((d) => d.data()); draw(); }, bad));
}
async function adminLink() {
  if (!PREVIEW || !root.hasAttribute('data-forms')) return; const user = await use('user'); if (!user || !await user.canEdit()) return;
  const w = $('.fx .w'); if (!w || $('.al', w)) return; const a = document.createElement('a'); a.className = 'al'; a.href = 'admin.html'; a.textContent = en() ? 'Guild inbox' : '公會收件頁'; w.insertBefore(a, w.lastElementChild);
}

// 手機版：類別列右側還有內容時，顯示漸層和箭頭，點一下往右滑。
const bar = () => $$('.tb').forEach((t) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'mr'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const see = () => b.classList.toggle('in', t.scrollWidth - t.clientWidth - t.scrollLeft > 30);
  b.addEventListener('click', () => t.scrollBy({ left: t.clientWidth * 0.6, behavior: calm.matches ? 'instant' : 'smooth' }));
  t.addEventListener('scroll', see, { passive: true }); new ResizeObserver(see).observe(t); t.append(b); see();
});
// 手機版：標題區、卡片和照片滑到時，從中間向兩側漸層打開。逐格設定遮罩，不靠 CSS 轉場，iPhone Safari 也適用。
let eye;
const unveil = () => {
  if (eye) eye.disconnect();
  if (!matchMedia('(max-width: 640px)').matches || !('IntersectionObserver' in window)) return;
  const LONG = 1700, soft = 34;
  const mask = (el, v) => { el.style.webkitMaskImage = v; el.style.maskImage = v; };
  const run = (el) => {
    let t0 = 0;
    const step = (now) => {
      if (!t0) t0 = now;
      const t = Math.min(1, (now - t0) / LONG), k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      if (calm.matches) el.style.opacity = k;
      else {
        const half = k * (50 + soft), x = (n) => n.toFixed(1) + '%', ink = `rgba(0,0,0,${Math.min(1, half / soft).toFixed(2)})`;
        mask(el, `linear-gradient(90deg,transparent ${x(50 - half)},${ink} ${x(Math.min(50, 50 - half + soft))},${ink} ${x(Math.max(50, 50 + half - soft))},transparent ${x(50 + half)})`);
        el.style.opacity = 1;
      }
      if (t < 1) requestAnimationFrame(step); else { mask(el, ''); el.style.opacity = ''; el.classList.remove('vl'); }
    };
    requestAnimationFrame(step);
  };
  eye = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const el = e.target, img = el.tagName === 'IMG' ? el : $('img', el); eye.unobserve(el);
    let on = 0; const go = () => { if (!on) { on = 1; run(el); } };
    if (img && !img.complete) { img.addEventListener('load', go); img.addEventListener('error', go); setTimeout(go, 1500); } else go();
  }), { rootMargin: '0px 0px -12% 0px', threshold: 0.05 });
  const box = 'main .pt, main .say, main .ev article, main .gd article, main .mk, main .ft, main .gt';
  [...$$(box), ...$$('main img').filter((i) => !i.closest(box))].forEach((el) => { el.classList.add('vl'); eye.observe(el); });
};
function start() { unveil(); cancelAnimationFrame(frame); clearTimeout(wait); stop.forEach((f) => f()); stop = []; members(boat()); news(); events(); forms(); requests(); admin(); adminLink(); bar(); }
start();

// 試用網址只有一個頁面，換頁由這裡處理；正式網站用一般連結
if (PREVIEW) {
  const HOME = page; let turn = 0;
  const route = async () => {
    const [name, at] = decodeURIComponent(location.hash.slice(1)).split('--'), to = /^[a-z0-9-]+$/.test(name) ? name : HOME, my = ++turn;
    if (to !== page) {
      let doc; try { const r = await fetch(to + '.html'); if (!r.ok) throw 0; doc = new DOMParser().parseFromString(await r.text(), 'text/html'); } catch { return; }
      const r = $('.r', doc); if (!r || my !== turn) return;
      $('.r').replaceWith(document.adoptNode(r)); page = to; root.lang = r.lang; document.title = doc.title; start(); scrollTo({ top: 0, behavior: 'instant' });
      const h = $('h1'); if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
    }
    const el = at && document.getElementById(at); if (el) { el.scrollIntoView({ behavior: 'instant' }); $$('img').forEach((i) => i.complete || i.addEventListener('load', () => { if (my === turn && Math.abs(el.getBoundingClientRect().top) < 1200 && !el.dataset.moved) el.scrollIntoView({ behavior: 'instant' }); }, { once: true })); }
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const m = a.getAttribute('href').match(/^([a-z0-9-]+)\.html(?:#([\w-]+))?$/); if (!m) return;
    e.preventDefault(); const h = m[1] + (m[2] ? '--' + m[2] : ''); if (location.hash === '#' + h) { route(); if (!m[2]) scrollTo({ top: 0 }); } else location.hash = h;
  });
  for (const x of ['wheel', 'touchmove', 'keydown']) addEventListener(x, () => $$('main [id]').forEach((s) => { s.dataset.moved = 1; }), { passive: true });
  addEventListener('hashchange', route); if (location.hash) route();
}
}
