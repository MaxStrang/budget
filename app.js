import * as C from './calc.js';
import * as L from './lock.js';

const $ = s => document.querySelector(s);
const root = $('#app'), sheet = $('#sheet');
const blank = () => ({ income: 0, payday: 25, fixed: [], weekly: [], goals: [], deposits: {} });
const clean = d => ({ ...blank(), ...d });
const uid = () => Math.random().toString(36).slice(2, 10);

let state = blank(), tab = 'plan', fresh = null;
let unlocked = false;

/* ---------- Hjälpare ---------- */
// Bygger element. Text blir alltid textnoder, aldrig HTML.
function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name);
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false));
  return el;
}
const kr = n => Math.round(n).toLocaleString('sv-SE') + '\u00a0kr';
const krDown = n => kr(Math.floor(n + 1e-6));
const fmt = (d, o) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'));
const short = d => fmt(d, { day: 'numeric', month: 'short' }).replace('.', '');
const long = d => fmt(d, { day: 'numeric', month: 'long', year: 'numeric' });
const num = n => (n ? String(n).replace('.', ',') : '');
let toastTimer;
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}

/* ---------- Spara ---------- */
function save() {
  L.save(state).catch(() => toast('Det gick inte att spara på den här enheten.'));
  render();
}

/* ---------- Vyer ---------- */
function render() {
  const p = C.plan(state, C.localToday());
  const view = { plan: planView, budget: budgetView, goals: goalsView }[tab](p);
  const tabs = [['plan', 'Plan'], ['budget', 'Budget'], ['goals', 'Sparmål']];
  root.replaceChildren(
    h('header.top', null, h('strong', null, 'Måndagsplanen'), h('button.linkish', { onclick: accountSheet }, 'Konto')),
    h('main', null, view),
    h('nav', { 'aria-label': 'Sidor' }, h('div', null, tabs.map(([id, t]) =>
      h('button', { 'aria-current': tab === id && 'page', onclick: () => go(id) }, t)))));
  fresh = null;
}
function go(id) { tab = id; render(); scrollTo(0, 0); }

const row = (label, value, onclick) => onclick
  ? h('button.row', { onclick }, h('span', null, label), h('span.num', null, value))
  : h('div.row', null, h('span', null, label), h('span.num', null, value));

function planView(p) {
  if (!state.income) return startView();
  const doneNow = !!state.deposits[p.thisMonday];
  const goalName = id => state.goals.find(g => g.id === id)?.name;
  const items = Object.entries(p.upcoming);
  return [
    h('h1', null, p.perMonday ? `Lägg undan ${kr(p.perMonday)} varje måndag` : 'Välj vad du vill spara till'),
    h('p.soft', { style: 'margin-top:8px' }, `Löneperioden ${short(p.start)} till ${short(p.end)} har ${p.n} måndagar.`),
    h('div.stamps', null, p.mondays.map(m => stamp(m, p))),
    p.perMonday > 0 && !doneNow && h('button.btn.save', { onclick: () => deposit(p.thisMonday, p) }, `Jag har sparat för måndag ${short(p.thisMonday)}`),
    doneNow && h('p', null, `Veckans sparande är gjort. Nästa gång är måndag ${short(p.nextMonday)}.`),
    !p.perMonday && !doneNow && h('button.btn.save', { onclick: () => state.goals.length ? go('goals') : goalSheet() }, state.goals.length ? 'Visa sparmål' : 'Lägg till sparmål'),
    p.left < -0.5 && h('div.note.bad', null, h('strong', null, `Det fattas ${kr(Math.ceil(-p.freePerWeek))} i veckan. `),
      'Planen kostar mer än lönen. Sänk en veckobudget eller ett sparmål tills det går ihop.'),
    p.left >= -0.5 && p.n < 5 && p.left5 < -0.5 && h('div.note', null, `I löneperioder med fem måndagar fattas det ${kr(-p.left5)}. Spara en del av det som blir över nu till dess.`),

    items.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'Spara på måndag')),
      h('div.rows', null, items.map(([id, a]) => row(goalName(id), kr(a))))),

    h('section', null, h('div.head', null, h('h2', null, 'Veckan får kosta')),
      h('div.rows', null, state.weekly.map(x => row(x.name, kr(x.amount))),
        h('div.row.free', null, h('span', null, p.left < -0.5 ? 'Fattas' : state.weekly.length ? 'Fritt att använda till annat' : 'Fritt att använda'),
          h('span.num', null, p.left < -0.5 ? kr(Math.ceil(-p.freePerWeek)) : krDown(Math.max(0, p.freePerWeek)))))),

    h('section', null, h('div.head', null, h('h2', null, 'Så fördelas lönen'), h('span.num', null, kr(state.income))), splitView(p)),
  ];
}

function splitView(p) {
  const parts = [['Fasta utgifter', p.fixed, 'fixed'], ['Sparande', p.savings, 'save'], ['Veckobudget', p.weeklyTotal, 'week'], ['Kvar', Math.max(0, p.left), 'free']];
  return [
    h('div.split', { 'aria-hidden': 'true' }, parts.filter(x => x[1] > 0).map(([, v, c]) => h('i', { style: `flex:${v} 0 0;background:var(--${c})` }))),
    parts.map(([t, v, c]) => h('div.row', null, h('span', null, h('i.key', { style: `background:var(--${c})` }), t),
      h('span.num', null, c === 'free' ? krDown(v) : kr(v)))),
  ];
}

function stamp(m, p) {
  const done = state.deposits[m], open = m <= C.localToday();
  const cls = 'button.stamp' + (done ? '.done' : m === p.thisMonday ? '.now' : '') + (fresh === m ? '.fresh' : '');
  const [d, mon] = short(m).split(' ');
  return h(cls, {
    disabled: !done && (!open || !p.perMonday),
    'aria-label': `Måndag ${short(m)}, ${done ? `sparat ${kr(C.depositSum(done))}. Tryck för att ångra` : 'inte sparat'}`,
    onclick: () => done ? undoSheet(m) : deposit(m, p),
  }, h('b', null, d), h('span', null, mon), done && h('span.small', null, 'Sparat'));
}
function deposit(m, p) {
  if (state.deposits[m]) return;
  state = { ...state, deposits: { ...state.deposits, [m]: p.upcoming } };
  fresh = m; save(); toast(`${kr(p.perMonday)} sparat`);
}
function undoSheet(m) {
  openSheet(h('h2', null, `Måndag ${short(m)}`), h('p', { style: 'margin:8px 0 20px' }, `Du har sparat ${kr(C.depositSum(state.deposits[m]))}. Ångrar du dras beloppet av från målen igen.`),
    h('button.btn', { onclick: () => { const { [m]: _, ...rest } = state.deposits; state = { ...state, deposits: rest }; sheet.close(); save(); } }, 'Ångra sparandet'),
    h('button.btn.quiet', { onclick: () => sheet.close() }, 'Behåll'));
}

function startView() {
  const done = (a, t) => a.length ? `${a.length} st` : t;
  return [
    h('h1', null, 'Börja med vad du får ut efter skatt'),
    h('p.soft', { style: 'margin-top:8px' }, 'Sedan räknar appen ut vad du kan spara och använda varje vecka.'),
    h('div.steps', null,
      row('Lön efter skatt', 'Fyll i', incomeSheet),
      row('Fasta utgifter', done(state.fixed, 'Lägg till'), () => go('budget')),
      row('Veckobudget, till exempel mat', done(state.weekly, 'Lägg till'), () => go('budget')),
      row('Sparmål', done(state.goals, 'Lägg till'), () => go('goals'))),
    h('button.btn', { onclick: incomeSheet }, 'Fyll i lön'),
  ];
}

function budgetView(p) {
  const list = (key, title, unit, hint, total) => h('section', null,
    h('div.head', null, h('h2', null, title), h('span.soft.small', null, unit)),
    h('div.rows', null, state[key].map(x => row(x.name, kr(x.amount), () => itemSheet(key, x))),
      state[key].length ? h('div.row.total', null, h('span', null, 'Totalt'), h('span.num', null, kr(total))) : h('p.soft', { style: 'padding:12px 0' }, hint)),
    h('button.btn.quiet.add', { onclick: () => itemSheet(key) }, key === 'fixed' ? 'Lägg till utgift' : 'Lägg till veckobudget'));
  return [
    h('h1', null, 'Budget'),
    h('section', { style: 'margin-top:20px' }, h('div.rows', null,
      row('Lön efter skatt', state.income ? kr(state.income) : 'Fyll i', incomeSheet), row('Lönedag', `Den ${state.payday}${[1, 2, 21, 22, 31].includes(state.payday) ? ':a' : ':e'}`, incomeSheet))),
    list('fixed', 'Fasta utgifter', 'per månad', 'Hyra, el, mobil, försäkring och annat som dras varje månad.', p.fixed),
    list('weekly', 'Veckobudget', 'per vecka', 'Mat, hobbyer och annat du vill ha en gräns för varje vecka.', p.weekly),
  ];
}

function goalsView(p) {
  const today = C.localToday();
  return [
    h('h1', null, 'Sparmål'),
    h('p.soft', { style: 'margin-top:8px' }, state.goals.length ? `${kr(p.perMonday)} varje måndag, fördelat på målen nedan.` : 'Lägg till det du vill spara till: en tatuering, en resa eller en buffert.'),
    state.goals.map(g => {
      const saved = p.saved[g.id], has = g.target > 0, full = has && saved >= g.target, end = C.finishDate(state, g, today);
      return h('button.goal', { onclick: () => goalSheet(g) },
        h('span.line', null, h('strong', null, g.name), h('span.num', null, full ? 'Klart' : `${kr(g.weekly)} per måndag`)),
        has && h('div.track', null, h('i', { style: `width:${Math.min(100, saved / g.target * 100)}%` })),
        h('span.line.small', null, h('span.num', null, has ? `${kr(saved)} av ${kr(g.target)}` : `${kr(saved)} sparat`),
          h('span.soft', { style: 'text-align:right' }, full ? '' : end ? `Klart ${long(end)}` : has ? 'Välj belopp per måndag' : '')));
    }),
    h('button.btn.save', { style: 'margin-top:20px', onclick: () => goalSheet() }, 'Lägg till sparmål'),
  ];
}

/* ---------- Formulär ---------- */
function openSheet(...kids) { sheet.replaceChildren(...kids.filter(Boolean)); if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
sheet.addEventListener('click', e => { if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top) sheet.close(); });
function field(name, label, value, opts = {}) {
  const { hint, ...attrs } = opts;
  return h('label', null, label, hint && h('small', null, ' ' + hint), h('input', { name, value, autocomplete: 'off', ...attrs }));
}
const money = { inputmode: 'decimal', placeholder: '0' };
function amount(f, name, label) {
  const v = C.parseAmount(f[name].value);
  if (Number.isNaN(v)) { f[name].focus(); throw new Error(`${label}: skriv bara siffror, till exempel 1500.`); }
  return v;
}
// submit får formuläret och kastar ett Error med text om något är fel.
function formSheet(title, fields, submit, { remove, again } = {}) {
  const err = h('p.err', { role: 'alert' });
  const form = h('form', { novalidate: true, onsubmit: e => {
    e.preventDefault();
    try { submit(form.elements); } catch (x) { err.textContent = x.message; return; }
    const more = e.submitter?.value === 'again';
    sheet.close(); save(); if (more) again();
  } }, h('h2', null, title), fields, err, h('button.btn', null, 'Spara'),
  again && h('button.btn.quiet', { value: 'again' }, 'Spara och lägg till en till'),
  remove && h('button.btn.quiet', { type: 'button', onclick: e => {
    if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tryck igen för att ta bort'; return; }
    remove(); sheet.close(); save();
  } }, 'Ta bort'),
  h('button.btn.quiet', { type: 'button', onclick: () => sheet.close() }, 'Avbryt'));
  openSheet(form);
  return form;
}
function incomeSheet() {
  formSheet('Lön', [field('income', 'Lön efter skatt', num(state.income), { ...money, hint: 'kr i månaden' }),
    field('payday', 'Lönedag', state.payday, { inputmode: 'numeric', hint: 'dag i månaden' })], f => {
    const income = amount(f, 'income', 'Lön'), payday = Number(f.payday.value);
    if (!(Number.isInteger(payday) && payday >= 1 && payday <= 31)) throw new Error('Lönedag ska vara en siffra mellan 1 och 31.');
    state = { ...state, income, payday };
  });
}
function upsert(key, item) {
  const list = state[key];
  state = { ...state, [key]: list.some(x => x.id === item.id) ? list.map(x => x.id === item.id ? item : x) : [...list, item] };
}
const drop = (key, id) => { state = { ...state, [key]: state[key].filter(x => x.id !== id) }; };
function nameOf(f) {
  const n = f.name.value.trim();
  if (!n) { f.name.focus(); throw new Error('Skriv ett namn.'); }
  return n;
}
function itemSheet(key, x) {
  const fixed = key === 'fixed';
  formSheet(x ? 'Ändra' : fixed ? 'Ny fast utgift' : 'Ny veckobudget', [
    field('name', 'Namn', x?.name ?? '', { placeholder: fixed ? 'Hyra' : 'Mat', maxlength: 60 }),
    field('amount', 'Belopp', num(x?.amount), { ...money, hint: fixed ? 'kr i månaden' : 'kr i veckan' }),
  ], f => upsert(key, { id: x?.id ?? uid(), name: nameOf(f), amount: amount(f, 'amount', 'Belopp') }),
  { remove: x && (() => drop(key, x.id)), again: !x && (() => itemSheet(key)) });
}
function goalSheet(g) {
  const today = C.localToday(), from = C.firstMonday(state, today);
  const saved = g ? C.savedFor(state, g) : 0;
  const tip = h('button.btn.quiet', { type: 'button', hidden: true, onclick: () => { form.elements.weekly.value = tip.dataset.v; hint(); } });
  const info = h('p.small.soft', { style: 'margin-top:8px', role: 'status' });
  const form = formSheet(g ? 'Ändra sparmål' : 'Nytt sparmål', [
    field('name', 'Vad sparar du till?', g?.name ?? '', { placeholder: 'Tatuering', maxlength: 60 }),
    field('target', 'Vad kostar det?', num(g?.target), { ...money, hint: 'lämna tomt om det inte finns något slutbelopp' }),
    field('saved', 'Redan sparat', num(saved), { ...money, hint: 'kr' }),
    field('by', 'Klart senast', g?.by ?? '', { type: 'date', min: today, hint: 'valfritt' }),
    tip,
    field('weekly', 'Spara varje måndag', num(g?.weekly), { ...money, hint: 'kr' }),
    info,
  ], f => {
    const now = amount(f, 'saved', 'Redan sparat');
    upsert('goals', { id: g?.id ?? uid(), name: nameOf(f), target: amount(f, 'target', 'Kostnad'), weekly: amount(f, 'weekly', 'Spara varje måndag'),
      by: f.by.value, start: (g?.start || 0) + now - saved });
  }, { remove: g && (() => drop('goals', g.id)) });
  // Visar direkt vad beloppet betyder, medan man skriver.
  function hint() {
    const f = form.elements, v = n => C.parseAmount(f[n].value) || 0;
    const left = v('target') - v('saved'), need = C.weeklyNeeded(left, from, f.by.value);
    tip.hidden = !need; tip.dataset.v = need; tip.textContent = need ? `Använd ${kr(need)} per måndag för att hinna` : '';
    const w = v('weekly');
    info.textContent = left > 0 && w > 0 ? `Klart ${long(C.addDays(from, (Math.ceil(left / w) - 1) * 7))}.` : '';
  }
  form.addEventListener('input', hint); hint();
}

/* ---------- Konto ---------- */
function accountSheet() {
  openSheet(h('h2', null, 'Konto'),
    h('p', { style: 'margin:8px 0 20px' }, 'Budgeten finns krypterad på den här enheten och ingen annanstans. Spara en säkerhetskopia ibland, så kan du återställa den eller flytta till en ny telefon.'),
    h('button.btn', { onclick: backup }, 'Spara säkerhetskopia'),
    h('button.btn.quiet', { onclick: async () => { await L.forget().catch(() => {}); location.reload(); } }, 'Logga ut'),
    h('button.btn.quiet', { onclick: () => sheet.close() }, 'Stäng'));
}
async function backup() {
  const file = new File([await L.backup()], `budget-${C.localToday()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Logga in, eller välj lösenord första gången. restored = inläst säkerhetskopia.
function loginView(restored = null) {
  const first = !L.exists() && !restored;
  const err = h('p.err', { role: 'alert' });
  const label = restored ? 'Återställ' : first ? 'Skapa lösenord' : 'Logga in';
  const btn = h('button.btn.save', null, label);
  const keep = h('input', { type: 'checkbox', name: 'keep' });
  const form = h('form', { novalidate: true, onsubmit: async e => {
    e.preventDefault(); err.textContent = '';
    const f = form.elements, pw = f.password.value;
    if (!pw) { err.textContent = 'Fyll i ditt lösenord.'; return; }
    if (first && pw.length < 10) { err.textContent = 'Lösenordet behöver minst 10 tecken.'; return; }
    if (first && pw !== f.again.value) { err.textContent = 'Lösenorden är inte likadana.'; return; }
    btn.disabled = true; btn.textContent = 'Låser upp…';
    try {
      if (first) { state = clean(L.oldData()); await L.create(pw, state); }
      else { state = clean(await L.unlock(pw, restored || undefined)); if (restored) await L.save(state); }
    } catch (x) {
      err.textContent = x.name === 'OperationError' ? 'Fel lösenord.' : `Det gick inte (${x.message}).`;
      btn.disabled = false; btn.textContent = label; return;
    }
    await (keep.checked ? L.remember() : L.forget()).catch(() => {});
    enter();
  } },
    // Dolt användarnamn så att telefonens lösenordshanterare kan spara och fylla i.
    h('input', { type: 'text', name: 'username', value: 'budget', autocomplete: 'username', hidden: true }),
    field('password', 'Lösenord', '', { type: 'password', autocomplete: first ? 'new-password' : 'current-password', hint: first ? 'minst 10 tecken' : null }),
    first && field('again', 'Lösenordet igen', '', { type: 'password', autocomplete: 'new-password' }),
    h('label.check', null, keep, 'Håll mig inloggad på den här enheten'),
    err, btn);
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    let blob;
    try { blob = L.parseBackup(await file.files[0].text()); } catch { err.textContent = 'Filen är inte en säkerhetskopia från appen.'; file.value = ''; return; }
    loginView(blob);
  } });
  const text = restored ? `Skriv lösenordet som gällde när kopian sparades.${L.exists() ? ' Budgeten på den här enheten ersätts av kopian.' : ''}`
    : first ? 'Det krypterar din budget på den här enheten. Det går inte att återställa, så spara det i telefonens lösenordshanterare.'
    : 'Se vad du kan spara på måndag och vad veckan får kosta.';
  root.replaceChildren(h('main.login', null,
    h('h1', null, restored ? 'Återställ säkerhetskopia' : first ? 'Välj ett lösenord' : 'Måndagsplanen'),
    h('p.soft', { style: 'margin-top:8px' }, text), form, file,
    h('div', { style: 'margin-top:14px' }, restored
      ? h('button.linkish', { onclick: () => loginView() }, 'Avbryt')
      : h('button.linkish', { onclick: () => file.click() }, 'Läs in säkerhetskopia'))));
}
function enter() { unlocked = true; navigator.storage?.persist?.(); render(); scrollTo(0, 0); }

async function start() {
  if (L.exists()) {
    const data = await L.resume().catch(() => null);
    if (data) { state = clean(data); return enter(); }
  }
  loginView();
}
start();
// Ändrat i en annan flik: hämta den nya versionen.
addEventListener('storage', async e => {
  if (!unlocked || e.key !== 'mandagsplanen.enc') return;
  try { state = clean(await L.reread()); if (!sheet.open) render(); } catch { location.reload(); }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// Öppnas appen igen nästa dag ska rätt måndag visas.
let shown = C.localToday();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && shown !== C.localToday()) { shown = C.localToday(); if ($('nav') && !sheet.open) render(); }
});
