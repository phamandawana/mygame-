'use strict';

// ---------- Data ----------
const KEY = 'class-hours-v1';
const DAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Starting places, taken from Judith's spreadsheet.
const SEED_PLACES = [
  ['구미동', 1, 90],
  ['한솔', 2, 60],
  ['뽀뽀뽀', 3, 60],
  ['시립보정어린이집', 4, 60],
  ['시립보정어린이집', 5, 60],
  ['행복한어린이집', 5, 60],
  ['성남숲어린이집', 1, 120],
];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function freshData() {
  return {
    teacher: 'Judith',
    places: SEED_PLACES.map(([name, day, minutes]) => ({ id: uid(), name, day, minutes })),
    sessions: [], // { id, date: 'YYYY-MM-DD', placeId, minutes, note }
  };
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.places) && Array.isArray(d.sessions)) return d;
  } catch (_) { /* fall through */ }
  return freshData();
}
let data = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) { flash('Could not save on this device.'); }
}

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthOf = (dateStr) => dateStr.slice(0, 7);
const weekday = (dateStr) => { const [y, m, d] = dateStr.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
const placeById = (id) => data.places.find((p) => p.id === id);
const placeLabel = (p) => p ? `${p.name} (${DAYS_KO[p.day]})` : '(deleted place)';
const hours = (min) => (Math.round(min / 6) / 10).toLocaleString();
const monthLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(undefined, { year: 'numeric', month: 'long' }); };
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer;
function flash(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2500);
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
// BOM so Excel opens Korean text correctly.
const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');

// Group a month's sessions into spreadsheet rows: place + class length.
function monthRows(ym) {
  const groups = new Map();
  for (const s of data.sessions) {
    if (monthOf(s.date) !== ym) continue;
    const k = `${s.placeId}|${s.minutes}`;
    if (!groups.has(k)) groups.set(k, { place: placeById(s.placeId), minutes: s.minutes, count: 0 });
    groups.get(k).count++;
  }
  const order = (p) => p ? data.places.indexOf(p) : 1e9;
  return [...groups.values()].sort((a, b) => order(a.place) - order(b.place) || a.minutes - b.minutes);
}

// ---------- Tabs ----------
let currentTab = 'log';
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(name) {
  currentTab = name;
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  for (const t of ['log', 'month', 'history', 'places']) $('tab-' + t).hidden = t !== name;
  render();
}
function render() {
  $('teacherLine').textContent = data.teacher || '';
  ({ log: renderLog, month: renderMonth, history: renderHistory, places: renderPlaces })[currentTab]();
}

// ---------- Log tab ----------
$('logDate').value = todayStr();
$('logDate').addEventListener('change', () => { if (!$('logDate').value) $('logDate').value = todayStr(); renderLog(); });
$('logPlace').addEventListener('change', () => { const p = placeById($('logPlace').value); if (p) $('logMin').value = p.minutes; });

function addSessions(placeId, minutes, count, note) {
  const date = $('logDate').value;
  for (let i = 0; i < count; i++) data.sessions.push({ id: uid(), date, placeId, minutes, note: note || '' });
  save();
}

$('addBtn').addEventListener('click', () => {
  const placeId = $('logPlace').value;
  const minutes = parseInt($('logMin').value, 10);
  const count = parseInt($('logCount').value, 10);
  if (!placeId) return flash('Add a place first (Places tab).');
  if (!(minutes > 0)) return flash('Enter the class length in minutes.');
  if (!(count >= 1 && count <= 31)) return flash('Number of classes must be 1–31.');
  addSessions(placeId, minutes, count, $('logNote').value.trim());
  $('logCount').value = 1; $('logNote').value = '';
  flash(`Added ${count} × ${placeLabel(placeById(placeId))}`);
  renderLog();
});

function renderLog() {
  const date = $('logDate').value;
  const wd = weekday(date);
  $('todayName').textContent = `${DAYS_EN[wd]} (${DAYS_KO[wd]})`;

  // One-tap buttons for the places scheduled on this weekday.
  const scheduled = data.places.filter((p) => p.day === wd);
  const btns = $('todayBtns');
  btns.innerHTML = '';
  for (const p of scheduled) {
    const logged = data.sessions.filter((s) => s.date === date && s.placeId === p.id).length;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (logged ? ' done' : '');
    b.innerHTML = `<b>${esc(p.name)}</b><span>${p.minutes} min${logged ? ` · logged ${logged}×` : ''}</span>`;
    b.addEventListener('click', () => {
      if (logged && !confirm(`${p.name} is already logged on this date. Add another class?`)) return;
      addSessions(p.id, p.minutes, 1, '');
      flash(`Logged ${p.name}, ${p.minutes} min`);
      renderLog();
    });
    btns.appendChild(b);
  }
  $('todayNone').hidden = scheduled.length > 0;

  // Place dropdown: this day's places first.
  const sel = $('logPlace');
  const prev = sel.value;
  const sorted = [...scheduled, ...data.places.filter((p) => p.day !== wd)];
  sel.innerHTML = sorted.map((p) => `<option value="${p.id}">${esc(placeLabel(p))}</option>`).join('');
  if (sorted.some((p) => p.id === prev)) sel.value = prev;
  const cur = placeById(sel.value);
  if (cur && (!$('logMin').value || prev !== sel.value)) $('logMin').value = cur.minutes;

  // Sessions in the selected month.
  const ym = monthOf(date);
  $('logMonthName').textContent = monthLabel(ym);
  const list = data.sessions.filter((s) => monthOf(s.date) === ym)
    .sort((a, b) => b.date.localeCompare(a.date));
  const ul = $('sessionList');
  ul.innerHTML = '';
  for (const s of list) {
    const li = document.createElement('li');
    const d = Number(s.date.slice(8));
    li.innerHTML = `<span class="date">${d}일<br><small>${DAYS_KO[weekday(s.date)]}</small></span>
      <span class="grow"><b>${esc(placeById(s.placeId)?.name ?? '(deleted place)')}</b>
      <small>${s.minutes} min${s.note ? ' · ' + esc(s.note) : ''}</small></span>`;
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'iconbtn del'; del.textContent = '✕'; del.title = 'Delete';
    del.addEventListener('click', () => {
      if (!confirm('Delete this class?')) return;
      data.sessions = data.sessions.filter((x) => x.id !== s.id);
      save(); renderLog();
    });
    li.appendChild(del);
    ul.appendChild(li);
  }
  $('sessionEmpty').hidden = list.length > 0;
}

// ---------- Month tab ----------
$('monthPick').value = monthOf(todayStr());
$('monthPick').addEventListener('change', renderMonth);
$('prevM').addEventListener('click', () => { $('monthPick').value = shiftMonth($('monthPick').value || monthOf(todayStr()), -1); renderMonth(); });
$('nextM').addEventListener('click', () => { $('monthPick').value = shiftMonth($('monthPick').value || monthOf(todayStr()), 1); renderMonth(); });

function renderMonth() {
  const ym = $('monthPick').value || monthOf(todayStr());
  const rows = monthRows(ym);
  let tc = 0, tm = 0;
  $('monthBody').innerHTML = rows.length ? rows.map((r) => {
    tc += r.count; tm += r.count * r.minutes;
    return `<tr><td>${esc(placeLabel(r.place))}</td><td>${r.minutes}</td><td>${r.count}</td><td>${(r.count * r.minutes).toLocaleString()}</td></tr>`;
  }).join('') : '<tr><td colspan="4" class="hint">No classes logged in this month.</td></tr>';
  $('monthCount').textContent = tc;
  $('monthMin').textContent = tm.toLocaleString();
  $('statHours').textContent = hours(tm);
  $('statClasses').textContent = tc;
  $('statPlaces').textContent = new Set(rows.map((r) => r.place?.name)).size;
}

$('exportMonth').addEventListener('click', () => {
  const ym = $('monthPick').value || monthOf(todayStr());
  const rows = monthRows(ym);
  if (!rows.length) return alert('No classes in this month to export.');
  // Same layout as the original spreadsheet.
  const out = [[data.teacher, ym, '수업시간', '횟수', '시간(분)']];
  let tm = 0;
  for (const r of rows) { tm += r.count * r.minutes; out.push(['', placeLabel(r.place), r.minutes, r.count, r.count * r.minutes]); }
  out.push(['', 'Total', '', rows.reduce((a, r) => a + r.count, 0), tm]);
  out.push(['', 'Hours', '', '', hours(tm)]);
  out.push([]);
  out.push(['Date', 'Day', 'Place', 'Minutes', 'Note']);
  for (const s of data.sessions.filter((x) => monthOf(x.date) === ym).sort((a, b) => a.date.localeCompare(b.date))) {
    out.push([s.date, DAYS_KO[weekday(s.date)], placeLabel(placeById(s.placeId)), s.minutes, s.note]);
  }
  download(`${data.teacher || 'hours'}-${ym}.csv`, toCSV(out), 'text/csv;charset=utf-8');
});

// ---------- History tab ----------
function monthTotals() {
  const m = new Map();
  for (const s of data.sessions) m.set(monthOf(s.date), (m.get(monthOf(s.date)) || 0) + s.minutes);
  return m;
}

function renderHistory() {
  const totals = monthTotals();
  const chart = $('chart');
  chart.innerHTML = '';
  $('histEmpty').hidden = totals.size > 0;

  if (totals.size) {
    // Every month from the first logged one up to now (or the last logged), newest first, max 24.
    const keys = [...totals.keys()].sort();
    let end = keys[keys.length - 1] > monthOf(todayStr()) ? keys[keys.length - 1] : monthOf(todayStr());
    const months = [];
    for (let ym = end; ym >= keys[0] && months.length < 24; ym = shiftMonth(ym, -1)) months.push(ym);
    const max = Math.max(...months.map((k) => totals.get(k) || 0), 1);
    for (const ym of months) {
      const min = totals.get(ym) || 0;
      const row = document.createElement('div');
      row.className = 'bar';
      row.title = 'Open this month';
      row.innerHTML = `<span class="m">${ym.slice(2).replace('-', '.')}</span>
        <span class="track"><span class="fill" style="width:${(min / max) * 100}%;display:block"></span></span>
        <span class="v">${hours(min)}h</span>`;
      row.addEventListener('click', () => { $('monthPick').value = ym; showTab('month'); });
      chart.appendChild(row);
    }
  }

  // Year table: places × months.
  const years = [...new Set(data.sessions.map((s) => s.date.slice(0, 4)))].sort().reverse();
  if (!years.includes(todayStr().slice(0, 4))) years.unshift(todayStr().slice(0, 4));
  const ysel = $('yearPick');
  const prevY = ysel.value;
  ysel.innerHTML = years.map((y) => `<option>${y}</option>`).join('');
  ysel.value = years.includes(prevY) ? prevY : years[0];
  renderYearTable(ysel.value);
}
$('yearPick').addEventListener('change', () => renderYearTable($('yearPick').value));

function renderYearTable(year) {
  const byPlace = new Map(); // name -> [12 months of minutes]
  for (const s of data.sessions) {
    if (!s.date.startsWith(year)) continue;
    const name = placeById(s.placeId)?.name ?? '(deleted place)';
    if (!byPlace.has(name)) byPlace.set(name, Array(12).fill(0));
    byPlace.get(name)[Number(s.date.slice(5, 7)) - 1] += s.minutes;
  }
  const used = Array.from({ length: 12 }, (_, i) => i).filter((i) => [...byPlace.values()].some((a) => a[i]));
  const t = $('yearTable');
  if (!used.length) { t.innerHTML = `<tbody><tr><td class="hint">No classes in ${year}.</td></tr></tbody>`; return; }
  const colTot = used.map((i) => [...byPlace.values()].reduce((a, arr) => a + arr[i], 0));
  t.innerHTML = `<thead><tr><th>Hours</th>${used.map((i) => `<th>${i + 1}월</th>`).join('')}<th>Total</th></tr></thead>
    <tbody>${[...byPlace.entries()].map(([name, arr]) =>
      `<tr><td>${esc(name)}</td>${used.map((i) => `<td>${arr[i] ? hours(arr[i]) : '–'}</td>`).join('')}
       <td><b>${hours(arr.reduce((a, b) => a + b, 0))}</b></td></tr>`).join('')}</tbody>
    <tfoot><tr><th>Total</th>${colTot.map((m) => `<th>${hours(m)}</th>`).join('')}
      <th>${hours(colTot.reduce((a, b) => a + b, 0))}</th></tr></tfoot>`;
}

$('exportAll').addEventListener('click', () => {
  if (!data.sessions.length) return alert('No classes logged yet.');
  const out = [['Date', 'Day', 'Month', 'Place', 'Minutes', 'Note']];
  for (const s of [...data.sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    out.push([s.date, DAYS_KO[weekday(s.date)], monthOf(s.date), placeLabel(placeById(s.placeId)), s.minutes, s.note]);
  }
  download(`${data.teacher || 'hours'}-all-classes.csv`, toCSV(out), 'text/csv;charset=utf-8');
});

// ---------- Places tab ----------
$('pDay').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => `<option value="${d}">${DAYS_EN[d]} · ${DAYS_KO[d]}</option>`).join('');
$('teacher').addEventListener('change', () => { data.teacher = $('teacher').value.trim(); save(); render(); });

function resetPlaceForm() {
  $('pId').value = ''; $('pName').value = ''; $('pDay').value = '1'; $('pMin').value = 60;
  $('placeFormTitle').textContent = '+ Add a place';
  $('pCancel').hidden = true;
  $('placeForm').open = false;
}
$('pCancel').addEventListener('click', resetPlaceForm);
$('pSave').addEventListener('click', () => {
  const name = $('pName').value.trim();
  const day = Number($('pDay').value);
  const minutes = parseInt($('pMin').value, 10);
  if (!name) return alert('Enter a name.');
  if (!(minutes > 0)) return alert('Enter the class length in minutes.');
  const id = $('pId').value;
  if (id) Object.assign(placeById(id), { name, day, minutes });
  else data.places.push({ id: uid(), name, day, minutes });
  save(); resetPlaceForm(); renderPlaces();
});

function renderPlaces() {
  $('teacher').value = data.teacher || '';
  const ul = $('placeList');
  ul.innerHTML = '';
  const sorted = [...data.places].sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7));
  for (const p of sorted) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="date">${DAYS_KO[p.day]}</span><span class="grow"><b>${esc(p.name)}</b><small>${p.minutes} min per class</small></span>`;
    const edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'iconbtn'; edit.textContent = '✎'; edit.title = 'Edit';
    edit.addEventListener('click', () => {
      $('pId').value = p.id; $('pName').value = p.name; $('pDay').value = String(p.day); $('pMin').value = p.minutes;
      $('placeFormTitle').textContent = `Edit ${p.name}`;
      $('pCancel').hidden = false;
      $('placeForm').open = true;
      $('pName').focus();
    });
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'iconbtn del'; del.textContent = '✕'; del.title = 'Delete';
    del.addEventListener('click', () => {
      const n = data.sessions.filter((s) => s.placeId === p.id).length;
      if (n) return alert(`${p.name} has ${n} logged classes, so it can't be deleted. Edit it instead.`);
      if (!confirm(`Delete ${placeLabel(p)}?`)) return;
      data.places = data.places.filter((x) => x.id !== p.id);
      save(); renderPlaces();
    });
    li.append(edit, del);
    ul.appendChild(li);
  }
}

$('backupBtn').addEventListener('click', () => {
  download(`class-hours-backup-${todayStr()}.json`, JSON.stringify(data, null, 2), 'application/json');
});
$('restoreFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!Array.isArray(d.places) || !Array.isArray(d.sessions)) throw new Error('bad file');
    if (!confirm(`Replace everything on this device with the backup (${d.sessions.length} classes)?`)) return;
    data = { teacher: d.teacher || '', places: d.places, sessions: d.sessions };
    save(); render();
    alert('Backup restored.');
  } catch (_) {
    alert('That file is not a Class Hours backup.');
  }
});

// ---------- Start ----------
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
