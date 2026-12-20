// All uträkning ligger här. Ingen koppling till gränssnittet.
// Datum hanteras som "YYYY-MM-DD" och räknas i UTC så att sommartid inte stör.
const DAY = 864e5;
const ms = iso => Date.parse(iso + 'T00:00:00Z');
const iso = t => new Date(t).toISOString().slice(0, 10);
export const addDays = (d, n) => iso(ms(d) + n * DAY);
export const localToday = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const payDate = (y, m, day) => {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m, Math.min(day, last)));
};

// Löneperiod: från lönedag till dagen före nästa lönedag.
export function period(today, payday) {
  const [y, m] = today.split('-').map(Number);
  let start = payDate(y, m - 1, payday), next = payDate(y, m, payday);
  if (today < start) { next = start; start = payDate(y, m - 2, payday); }
  return { start, end: addDays(next, -1) };
}

export const mondayOf = d => addDays(d, -((new Date(ms(d)).getUTCDay() + 6) % 7));
export function mondaysBetween(start, end) {
  let d = mondayOf(start);
  if (d < start) d = addDays(d, 7);
  const out = [];
  for (; d <= end; d = addDays(d, 7)) out.push(d);
  return out;
}

const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
export const depositSum = dep => sum(Object.values(dep || {}), Number);
export const savedFor = (s, g) => (g.start || 0) + sum(Object.values(s.deposits), d => d[g.id] || 0);

// Hur mycket varje mål ska få, givet hur mycket som redan är sparat.
// Ett mål får aldrig mer än vad som fattas, och noll när det är klart.
export function nextDeposit(goals, saved) {
  const out = {};
  for (const g of goals) {
    const left = g.target > 0 ? Math.max(0, g.target - saved[g.id]) : Infinity;
    const a = Math.min(g.weekly, left);
    if (a > 0) out[g.id] = a;
  }
  return out;
}

export function plan(s, today) {
  const p = period(today, s.payday);
  const mondays = mondaysBetween(p.start, p.end);
  const n = mondays.length;
  const saved = Object.fromEntries(s.goals.map(g => [g.id, savedFor(s, g)]));
  const upcoming = nextDeposit(s.goals, saved);

  // Gjorda överföringar räknas med sitt riktiga belopp, resten enligt plan.
  const sim = { ...saved };
  let savings = 0;
  for (const m of mondays) {
    let dep = s.deposits[m];
    if (!dep) { dep = nextDeposit(s.goals, sim); for (const id in dep) sim[id] += dep[id]; }
    savings += depositSum(dep);
  }
  const fixed = sum(s.fixed, x => x.amount);
  const weekly = sum(s.weekly, x => x.amount);
  const left = s.income - fixed - savings - weekly * n;
  const perMonday = depositSum(upcoming);
  // Håller samma plan i en period med fem måndagar?
  const left5 = s.income - fixed - (perMonday + weekly) * 5;
  const thisMonday = mondayOf(today);
  const nextMonday = s.deposits[thisMonday] ? addDays(thisMonday, 7) : thisMonday;
  return { ...p, mondays, n, fixed, weekly, weeklyTotal: weekly * n, savings, perMonday, upcoming, saved,
    left, freePerWeek: left / n, left5, thisMonday, nextMonday };
}

// Första måndagen som går att spara på när man räknar framåt.
export function firstMonday(s, today) {
  const m = mondayOf(today);
  return m === today && !s.deposits[m] ? m : addDays(m, 7);
}
export function finishDate(s, g, today) {
  const left = g.target - savedFor(s, g);
  if (!(g.target > 0) || left <= 0 || !(g.weekly > 0)) return null;
  return addDays(firstMonday(s, today), (Math.ceil(left / g.weekly) - 1) * 7);
}
export function weeklyNeeded(left, from, by) {
  const n = by ? mondaysBetween(from, by).length : 0;
  return n && left > 0 ? Math.ceil(left / n) : null;
}
export function parseAmount(v) {
  const t = String(v).replace(/[\s\u00a0\u202f]|kr/gi, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return t === '' ? 0 : NaN;
  return Math.round(parseFloat(t) * 100) / 100;
}
