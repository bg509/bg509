import * as S from './science.js';
import { drawAvatar, muscleLevels, pixelateImage, imageForAI, SKINS, HAIRS, CLOTHES, HAIR_STYLES, SHIRT_STYLES, SHOP } from './avatar.js';
import { analyzeMeal, friendlyError } from './ai.js';

// ---------------------------------------------------------------- state
const KEY = 'pixelpump.v1';
const DEFAULT = {
  profile: null,
  avatar: { skin: SKINS[2], hair: HAIRS[0], hairStyle: 'short', shirt: CLOTHES[0], shorts: CLOTHES[6], shoes: '#ecf0f1', shirtStyle: 'tank', equipped: [], bg: null },
  owned: [],
  xp: 0, coins: 50,
  meals: [], workouts: [], weights: [], journal: [], meditations: [], water: [], sleep: [],
  questsClaimed: {},
  reminders: [
    { id: 'breakfast', time: '08:00', label: 'Breakfast time! Feed your fighter 🍳', on: true },
    { id: 'lunch',     time: '12:30', label: 'Lunch. Snap a pic of it 📸', on: true },
    { id: 'snack',     time: '16:00', label: 'Snack + shake time. Protein up 🥤', on: true },
    { id: 'dinner',    time: '19:30', label: 'Dinner. Big plate, big gains 🍗', on: true },
    { id: 'train',     time: '17:30', label: 'Training time. Check which muscles are lagging 💪', on: true },
    { id: 'journal',   time: '21:30', label: 'Wind down: journal + 5 min breathing 🧘', on: true },
    { id: 'weigh',     time: '07:30', label: 'Morning weigh-in (after bathroom, before food) ⚖️', on: false },
  ],
  remindersFired: {},
  apiKey: '',
  workoutDraft: null,
  planIndex: 0,
};
let state = load();
if (state.profile && !state.profile.created) state.profile.created = Math.min(Date.now(), ...state.meals.map(m => m.ts), ...state.workouts.map(w => w.ts));
function load() {
  try { return { ...structuredClone(DEFAULT), ...JSON.parse(localStorage.getItem(KEY)) }; }
  catch { return structuredClone(DEFAULT); }
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

// ---------------------------------------------------------------- helpers
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dayKey = (ts = Date.now()) => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const startOfDay = (ts = Date.now()) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const today = arr => arr.filter(x => x.ts >= startOfDay());
const pct = (a, b) => Math.max(0, Math.min(100, b ? (a / b) * 100 : 0));
const imperial = () => state.profile?.units !== 'metric';
const kgToDisp = kg => imperial() ? `${(kg * 2.20462).toFixed(1)} lb` : `${kg.toFixed(1)} kg`;
const dispToKg = v => imperial() ? v / 2.20462 : v;
const fmtTime = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDate = ts => new Date(ts).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

function toast(msg, cls = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + cls; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 2700);
}

// ---------------------------------------------------------------- XP / levels
const levelFor = xp => Math.floor(Math.sqrt(xp / 40)) + 1;
const xpForLevel = l => (l - 1) ** 2 * 40;
function addXP(n, why) {
  const before = levelFor(state.xp);
  state.xp += n; state.coins += Math.ceil(n / 2);
  toast(`+${n} XP ${why ? '· ' + why : ''}`, 'xp');
  const after = levelFor(state.xp);
  if (after > before) { setTimeout(() => toast(`LEVEL UP! LV ${after} 🎉 +25 coins`, 'lvl'), 400); state.coins += 25; flexTimer = 6; }
  save();
}

// ---------------------------------------------------------------- derived stats
function targets() { return S.targets(state.profile); }
function todayTotals() {
  const m = today(state.meals);
  return {
    kcal: m.reduce((s, x) => s + x.kcal, 0), protein: m.reduce((s, x) => s + x.protein, 0),
    carbs: m.reduce((s, x) => s + x.carbs, 0), fat: m.reduce((s, x) => s + x.fat, 0), count: m.length,
  };
}
// Fraction of the day's food you "should" have eaten by now (7am-10pm window)
function expectedFrac() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  return Math.max(0, Math.min(1, (h - 7) / 15));
}
function lastSleep() { return state.sleep.filter(s => Date.now() - s.ts < 20 * 36e5).at(-1); }
function vitals() {
  const t = targets(), tt = todayTotals();
  const status = S.muscleStatus(state.workouts, state.profile.priorities, state.profile.created);
  const vals = Object.values(status);
  const pump = vals.reduce((s, m) => s + Math.min(1, m.sets / m.target), 0) / vals.length * 100;
  const lastMind = Math.max(state.profile.created || 0, ...state.journal.map(j => j.ts), ...state.meditations.map(m => m.ts));
  const mindHrs = (Date.now() - lastMind) / 36e5;
  const mind = Math.max(0, 100 - Math.max(0, mindHrs - 12) * 2.5); // fades over ~2 days
  const water = today(state.water).length;
  const sl = lastSleep();
  return {
    fuel: pct(tt.kcal, t.kcal), protein: pct(tt.protein, t.protein), pump, mind,
    water: pct(water, t.water), energy: sl ? pct(sl.hours, 8) : 50, sleepLogged: !!sl,
    tt, t, status, waterCount: water,
  };
}
function mood(v) {
  if (v.sleepLogged && v.energy < 75) return 'tired';
  const behind = v.fuel / 100 < expectedFrac() - 0.3;
  if (behind || v.mind < 25) return 'sad';
  const done = quests().filter(q => q.done).length;
  return done >= 3 ? 'happy' : 'ok';
}
function needs(v) {
  const out = [];
  const exp = expectedFrac();
  if (v.fuel / 100 < exp - 0.2) out.push(`I'm hungry! ${Math.max(0, Math.round(v.t.kcal * exp - v.tt.kcal))} kcal behind schedule.`);
  if (v.tt.protein < v.t.protein * exp - 30) out.push(`Need protein... ${v.t.protein - v.tt.protein}g to go today.`);
  const lag = Object.entries(v.status).filter(([, s]) => s.status === 'lagging').map(([k]) => S.MUSCLES[k].label);
  if (lag.length) out.push(`My ${lag.slice(0, 2).join(' & ').toLowerCase()} ${lag.length > 1 ? 'are' : 'is'} shrinking! Hit ${lag.length > 1 ? 'them' : 'it'}.`);
  if (v.waterCount < 8 * exp - 2) out.push('So thirsty... drink some water 💧');
  if (v.mind < 30) out.push("My head's noisy. Journal or breathe with me?");
  if (v.sleepLogged && v.energy < 75) out.push('So sleepy... muscles grow when we sleep. Bed early tonight?');
  return out;
}
function streak() {
  const t = targets();
  let n = 0;
  for (let i = 0; i < 365; i++) {
    const start = startOfDay(Date.now() - i * 864e5), end = start + 864e5;
    const kcal = state.meals.filter(m => m.ts >= start && m.ts < end).reduce((s, m) => s + m.kcal, 0);
    if (kcal >= t.kcal * 0.9) n++;
    else if (i === 0) continue; // today isn't over yet
    else break;
  }
  return n;
}

// ---------------------------------------------------------------- quests
function quests() {
  const v = vitalsCache || vitals();
  const lag = Object.entries(v.status).filter(([, s]) => s.status === 'lagging').sort((a, b) => a[1].sets - b[1].sets)[0];
  const lagKey = lag?.[0];
  const trainedToday = today(state.workouts);
  const medToday = today(state.meditations).reduce((s, m) => s + m.minutes, 0);
  return [
    { id: 'kcal', t: `Eat ${v.t.kcal} kcal`, xp: 50, done: v.tt.kcal >= v.t.kcal * 0.95 },
    { id: 'protein', t: `Hit ${v.t.protein}g protein`, xp: 50, done: v.tt.protein >= v.t.protein * 0.95 },
    { id: 'meals', t: 'Log 4+ meals/snacks', xp: 20, done: v.tt.count >= 4 },
    lagKey
      ? { id: 'lag', t: `Train lagging ${S.MUSCLES[lagKey].label.toLowerCase()}`, xp: 40, done: trainedToday.some(w => (S.EXERCISES[w.exercise]?.m[lagKey] ?? (w.muscle === lagKey ? 1 : 0)) >= 1) }
      : { id: 'lag', t: 'Train (or rest if recovering)', xp: 40, done: trainedToday.length > 0 },
    { id: 'water', t: 'Drink 8 glasses of water', xp: 20, done: v.waterCount >= 8 },
    { id: 'journal', t: 'Write in your journal', xp: 20, done: today(state.journal).length > 0 },
    { id: 'meditate', t: 'Meditate 5 minutes', xp: 20, done: medToday >= 5 },
    { id: 'sleep', t: 'Log last night’s sleep', xp: 10, done: today(state.sleep).length > 0 },
  ];
}
function claimQuests() {
  if (!state.profile) return;
  const k = dayKey();
  const claimed = state.questsClaimed[k] ||= [];
  for (const q of quests()) if (q.done && !claimed.includes(q.id)) {
    claimed.push(q.id);
    addXP(q.xp, `Quest: ${q.t}`);
  }
  // bonus for full clear
  if (quests().every(q => q.done) && !claimed.includes('all')) { claimed.push('all'); addXP(100, 'ALL QUESTS CLEAR'); }
  // keep only last 14 days
  for (const d of Object.keys(state.questsClaimed)) if (Object.keys(state.questsClaimed).length > 14 && d !== k) delete state.questsClaimed[d];
  save();
}

// ---------------------------------------------------------------- render: HUD
let vitalsCache = null;
function renderHUD() {
  if (!state.profile) { $('#hud').innerHTML = '<div class="name">PIXELPUMP</div>'; return; }
  const lv = levelFor(state.xp), a = xpForLevel(lv), b = xpForLevel(lv + 1);
  $('#hud').innerHTML = `
    <div class="lvl">LV${lv}</div>
    <div class="xpwrap"><div class="name">${esc(state.profile.name)}</div>
      <div class="bar xp"><i style="width:${pct(state.xp - a, b - a)}%"></i></div></div>
    <div class="chips"><span title="Coins">🪙${state.coins}</span><span title="Calorie streak">🔥${streak()}</span></div>`;
}

// ---------------------------------------------------------------- render: tabs
let tab = 'home';
let frame = 0, flexTimer = 0, avatarTimer = null;
function render() {
  if (!state.profile) return renderOnboarding();
  vitalsCache = vitals();
  renderHUD();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  ({ home: renderHome, eat: renderEat, train: renderTrain, mind: renderMind, me: renderMe })[tab]();
  vitalsCache = null;
}

function bar(label, val, valText) {
  const cls = val < 34 ? 'bad' : val < 67 ? 'warn' : '';
  return `<div>${label}</div><div class="bar ${cls}"><i style="width:${val}%"></i></div><div class="v">${valText}</div>`;
}

function renderHome() {
  const v = vitalsCache;
  const q = quests();
  const n = needs(v);
  const lag = Object.entries(v.status).filter(([, s]) => s.status === 'lagging');
  $('#view').innerHTML = `
    <div class="bubble" id="bubble">${esc(n[0] || 'Feeling strong. Let\u2019s get it! 💪')}</div>
    <div class="stage"><canvas id="avatar" width="256" height="384"></canvas></div>
    <div class="row mt" style="justify-content:center;gap:6px">
      <button data-go="snap" class="pink">📸 Snap meal</button>
      <button data-go="water" class="alt">💧 +Water</button>
      <button data-go="flex" class="alt">💪 Flex</button>
    </div>
    <div class="card">
      <div class="vitals">
        ${bar('Fuel', v.fuel, `${v.tt.kcal}/${v.t.kcal}`)}
        ${bar('Protein', v.protein, `${v.tt.protein}/${v.t.protein}g`)}
        ${bar('Pump', v.pump, `${Math.round(v.pump)}%`)}
        ${bar('Water', v.water, `${v.waterCount}/8`)}
        ${bar('Mind', v.mind, `${Math.round(v.mind)}%`)}
        ${bar('Energy', v.energy, v.sleepLogged ? `${lastSleep().hours}h` : '<a href="#" data-go="sleep">log</a>')}
      </div>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Daily quests</h2>
      ${q.map(x => `<div class="quest ${x.done ? 'done' : ''}"><div class="box"></div><div class="t">${esc(x.t)}</div><div class="xp">+${x.xp}</div></div>`).join('')}
      <p class="dim" style="margin:8px 0 0">Clear all for +100 bonus XP.</p>
    </div>
    ${lag.length ? `<div class="card"><h2 style="margin-top:0">⚠ Lagging muscles</h2>
      <div class="row wrap">${lag.map(([k, s]) => `<span class="chip lagging">${S.MUSCLES[k].label} ${s.sets}/${s.target}</span>`).join('')}</div>
      <p class="note">Each muscle needs ~10+ hard sets a week, hit at least twice. These are under half or haven't been trained in ${S.LAGGING_DAYS}+ days.</p>
      <button class="tiny" data-tabgo="train">Go train →</button></div>` : ''}
    ${n.length > 1 ? `<div class="card"><h3>Your fighter says:</h3>${n.slice(1).map(x => `<p>“${esc(x)}”</p>`).join('')}</div>` : ''}
  `;
  startAvatar(v);
  let i = 0;
  if (n.length > 1) clearInterval(bubbleTimer), bubbleTimer = setInterval(() => { const b = $('#bubble'); if (!b) return clearInterval(bubbleTimer); b.textContent = n[++i % n.length]; }, 5000);
}
let bubbleTimer = null;

function startAvatar(v, fixedMood) {
  clearInterval(avatarTimer);
  const levels = muscleLevels(state.workouts);
  const m = fixedMood || mood(v);
  const draw = () => {
    const c = $('#avatar'); if (!c) return clearInterval(avatarTimer);
    drawAvatar(c, state.avatar, { levels, mood: flexTimer > 0 ? 'happy' : m, frame: frame++, flex: flexTimer > 0 });
    if (flexTimer > 0) flexTimer--;
  };
  draw(); avatarTimer = setInterval(draw, 600);
}

// ---------------------------------------------------------------- EAT
let pendingMeal = null;
const QUICK_FOODS = [
  { e: '🥤', name: 'Protein shake (2 scoops + milk)', kcal: 520, protein: 58, carbs: 30, fat: 16 },
  { e: '🥚', name: '3 eggs', kcal: 215, protein: 19, carbs: 1, fat: 15 },
  { e: '🍗', name: 'Chicken breast 200g', kcal: 330, protein: 62, carbs: 0, fat: 7 },
  { e: '🍚', name: 'Rice, 1.5 cups cooked', kcal: 320, protein: 6, carbs: 70, fat: 1 },
  { e: '🥜', name: 'PB sandwich', kcal: 450, protein: 17, carbs: 45, fat: 22 },
  { e: '🥣', name: 'Oats + milk + banana', kcal: 520, protein: 20, carbs: 85, fat: 11 },
  { e: '🥩', name: 'Ground beef 85% 200g', kcal: 500, protein: 50, carbs: 0, fat: 32 },
  { e: '🍌', name: 'Banana', kcal: 105, protein: 1, carbs: 27, fat: 0 },
  { e: '🥛', name: 'Whole milk, 2 cups', kcal: 300, protein: 16, carbs: 24, fat: 16 },
  { e: '🫙', name: 'Greek yogurt 1 cup', kcal: 190, protein: 20, carbs: 9, fat: 9 },
];

function renderEat() {
  const v = vitalsCache, t = v.t, tt = v.tt;
  const meals = today(state.meals).sort((a, b) => b.ts - a.ts);
  $('#view').innerHTML = `
    <div class="card center">
      <button class="big pink" data-go="snap">📸 Snap what you ate</button>
      <p class="dim">The photo becomes pixel art for your pantry.${state.apiKey ? ' AI estimates the calories and macros.' : ' Add your AI key in Me → Settings for automatic calories.'}</p>
      <button class="tiny alt" data-go="manual">✏️ Add without photo</button>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Today</h2>
      <div class="macros">
        <div><b>${tt.kcal}</b>/${t.kcal}<br><small>kcal</small></div>
        <div><b>${tt.protein}</b>/${t.protein}<br><small>protein g</small></div>
        <div><b>${tt.carbs}</b>/${t.carbs}<br><small>carbs g</small></div>
        <div><b>${tt.fat}</b>/${t.fat}<br><small>fat g</small></div>
      </div>
      <div class="bar mt ${v.fuel < 50 ? 'warn' : ''}"><i style="width:${v.fuel}%"></i></div>
      <p class="dim">${tt.kcal >= t.kcal ? 'Tank is full! Growth mode on. 💪' : `${t.kcal - tt.kcal} kcal and ${Math.max(0, t.protein - tt.protein)}g protein to go.`}</p>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Pixel pantry</h2>
      ${meals.length ? `<div class="pantry">${meals.map(m => `
        <div class="food" data-meal="${m.ts}">${m.img ? `<img class="px" src="${m.img}" alt="">` : `<div class="fe">${m.emoji || '🍽️'}</div>`}
        ${esc(m.name)}<br><small>${m.kcal} kcal · ${m.protein}p<br>${fmtTime(m.ts)}</small></div>`).join('')}</div>` : '<p class="dim">Nothing yet. Your fighter is starving!</p>'}
    </div>
    <div class="card">
      <h2 style="margin-top:0">Quick add</h2>
      <div class="quick">${QUICK_FOODS.map((f, i) => `<button class="alt" data-quick="${i}">${f.e} ${esc(f.name)}<br><small>${f.kcal} kcal · ${f.protein}g P</small></button>`).join('')}</div>
    </div>
    <div class="card note">
      Why these numbers: ~${t.tdee} kcal maintenance + a ${(state.profile.surplusAdj ?? 400)} kcal surplus for a lean bulk (aim: gain 0.25–0.5% bodyweight a week). Protein at 2 g/kg (research shows gains top out around 1.6–2.2 g/kg). Fat ~25%, carbs fill the rest to fuel training.
    </div>`;
}

async function handlePhoto(file) {
  pendingMeal = { img: await pixelateImage(file), items: [], name: 'Meal', kcal: 0, protein: 0, carbs: 0, fat: 0, mult: 1, loading: !!state.apiKey };
  showMealModal();
  if (!state.apiKey) return;
  try {
    const b64 = await imageForAI(file);
    const r = await analyzeMeal(state.apiKey, b64);
    if (!r.is_food) { pendingMeal.error = "That doesn't look like food. Enter it manually if it is."; }
    Object.assign(pendingMeal, { name: r.meal_name, items: r.items, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, tip: r.tip, confidence: r.confidence });
  } catch (e) { pendingMeal.error = friendlyError(e); }
  pendingMeal.loading = false;
  showMealModal();
}

function showMealModal() {
  const m = pendingMeal; const k = m.mult;
  $('#modal').hidden = false;
  $('#modal').innerHTML = `<div class="card">
    ${m.img ? `<img class="px preview" src="${m.img}" alt="">` : `<div class="center" style="font-size:64px">${m.emoji || '🍽️'}</div>`}
    ${m.loading ? '<p class="center"><span class="spin">✦</span> Scanning your plate...</p>' : ''}
    ${m.error ? `<p style="color:var(--bad)">${esc(m.error)}</p>` : ''}
    ${!m.loading ? `
      <label>Name</label><input id="mName" value="${esc(m.name)}">
      ${m.items.length ? `<table class="items mt">${m.items.map(i => `<tr><td>${esc(i.name)}</td><td>${Math.round(i.grams * k)}g</td><td>${Math.round(i.kcal * k)}</td><td>${Math.round(i.protein_g * k)}p</td></tr>`).join('')}</table>
        <p class="dim">AI confidence: ${esc(m.confidence)}. Fix the numbers if they look off.</p>` : ''}
      <label>Portion</label>
      <div class="opts">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(x => `<button class="tiny ${x === k ? 'sel' : 'alt'}" data-mult="${x}">×${x}</button>`).join('')}</div>
      <div class="grid2 mt">
        <div><label>kcal</label><input id="mKcal" type="number" inputmode="numeric" value="${Math.round(m.kcal * k)}"></div>
        <div><label>Protein g</label><input id="mP" type="number" inputmode="numeric" value="${Math.round(m.protein * k)}"></div>
        <div><label>Carbs g</label><input id="mC" type="number" inputmode="numeric" value="${Math.round(m.carbs * k)}"></div>
        <div><label>Fat g</label><input id="mF" type="number" inputmode="numeric" value="${Math.round(m.fat * k)}"></div>
      </div>
      ${m.tip ? `<p class="note">💡 ${esc(m.tip)}</p>` : ''}
      <div class="row mt"><button class="good" data-go="saveMeal" style="flex:1">Feed fighter</button><button class="alt" data-go="closeModal">Cancel</button></div>` : ''}
  </div>`;
}

function saveMeal() {
  const m = pendingMeal;
  const meal = {
    ts: Date.now(), img: m.img, emoji: m.emoji, name: $('#mName').value.trim() || 'Meal',
    kcal: +$('#mKcal').value || 0, protein: +$('#mP').value || 0, carbs: +$('#mC').value || 0, fat: +$('#mF').value || 0,
  };
  state.meals.push(meal);
  closeModal();
  addXP(10, 'Meal logged');
  if (meal.protein >= 30) addXP(5, 'Protein-packed!');
  claimQuests(); render();
}
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; pendingMeal = null; }

// ---------------------------------------------------------------- TRAIN
function renderTrain() {
  const v = vitalsCache;
  const pl = S.plan(state.profile.trainingDays);
  const day = pl[state.planIndex % pl.length];
  const draft = state.workoutDraft && state.workoutDraft.key === day.key ? state.workoutDraft : null;
  const order = Object.entries(v.status).sort((a, b) => (a[1].sets / a[1].target) - (b[1].sets / b[1].target));
  $('#view').innerHTML = `
    <div class="card">
      <div class="row spread"><h2 style="margin:0">Today: ${esc(day.name)}</h2>
        <button class="tiny alt" data-go="nextDay">Skip ›</button></div>
      <p class="dim">Day ${state.planIndex % pl.length + 1} of your ${pl.length}-day plan. Take each set close to failure (1–3 reps left in the tank). Add weight or reps each week.</p>
      ${day.ex.map(e => {
        const done = draft?.sets[e.name] || 0;
        return `<div class="ex"><div class="n">${esc(e.name)}<br><small>${e.sets} × ${e.reps} · ${Object.keys(e.m).filter(k => e.m[k] >= 1).map(k => S.MUSCLES[k].label).join(', ')}</small>
          <div class="pips">${Array.from({ length: Math.max(e.sets, done) }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div></div>
          <button class="tiny alt" data-set="${esc(e.name)}" data-d="-1">−</button><div class="sets">${done}</div><button class="tiny" data-set="${esc(e.name)}" data-d="1">+SET</button></div>`;
      }).join('')}
      <button class="big good mt" data-go="finishWorkout" ${draft && Object.values(draft.sets).some(x => x) ? '' : 'disabled'}>Finish workout</button>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Muscle status (last 7 days)</h2>
      ${order.map(([k, s]) => `<div class="musc"><div>${S.MUSCLES[k].label}${state.profile.priorities.includes(k) ? ' ⭐' : ''}</div>
        <div class="bar ${s.sets < s.target * 0.5 ? 'bad' : s.sets < s.target ? 'warn' : ''}"><i style="width:${pct(s.sets, s.target)}%"></i></div>
        <div class="v dim">${s.sets}/${s.target}</div><span class="chip ${s.status}">${s.status}</span></div>`).join('')}
      <p class="note">Target: ${S.WEEKLY_SETS_BASE} hard sets/week per muscle (${S.WEEKLY_SETS_PRIORITY} for ⭐ priority muscles), split over 2+ sessions. "Recovering" = trained under ${S.RECOVERY_HOURS}h ago. Compound lifts give half-credit to helper muscles.</p>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Log something else</h2>
      <div class="grid2">
        <div><label>Exercise</label><select id="exSel">${Object.keys(S.EXERCISES).map(n => `<option>${esc(n)}</option>`).join('')}</select></div>
        <div><label>Sets</label><input id="exSets" type="number" inputmode="numeric" value="3" min="1" max="20"></div>
      </div>
      <button class="mt" data-go="logExtra">Log sets</button>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Your plan</h2>
      ${pl.map((d, i) => `<p><b class="px" style="font-size:10px">${i + 1}. ${esc(d.name)}</b><br><small>${d.ex.map(e => esc(e.name)).join(' · ')}</small></p>`).join('')}
      <p class="note">Train ${pl.length} days a week. Rest days between hard sessions when you can. Change days/week in Me → Profile.</p>
    </div>
    <div class="card"><h2 style="margin-top:0">Recent</h2>
      ${state.workouts.slice(-12).reverse().map(w => `<div class="row spread"><span>${esc(w.exercise || w.muscle)} × ${w.sets}</span><small>${fmtDate(w.ts)}</small></div>`).join('') || '<p class="dim">No workouts yet.</p>'}
    </div>`;
}

function finishWorkout() {
  const d = state.workoutDraft; if (!d) return;
  const ts = Date.now();
  let total = 0;
  for (const [exercise, sets] of Object.entries(d.sets)) if (sets > 0) { state.workouts.push({ ts, exercise, sets }); total += sets; }
  state.workoutDraft = null; state.planIndex++;
  flexTimer = 8; tab = 'home';
  addXP(30 + total * 3, `Workout: ${total} sets`);
  claimQuests(); render();
}

// ---------------------------------------------------------------- MIND
let medTimer = null, medLeft = 0, medTotal = 0, journalMood = 3;
const MOODS = ['😫', '😕', '😐', '🙂', '😁'];
const PROMPTS = [
  'What is one win from today, no matter how small?',
  'What are 3 things you are grateful for?',
  'What got in the way of your goals today, and what will you do differently tomorrow?',
  'How did your body feel in training today?',
  'What would the strongest version of you do tomorrow?',
  'What are you proud of this week?',
  'What is stressing you out? Write it down and leave it here.',
];
function renderMind() {
  const prompt = PROMPTS[new Date().getDate() % PROMPTS.length];
  const totalMin = state.meditations.reduce((s, m) => s + m.minutes, 0);
  $('#view').innerHTML = `
    <div class="card">
      <h2 style="margin-top:0">Breathe</h2>
      <div class="breath"><i id="breathBox"></i><span id="breathTxt">${medTimer ? '' : 'READY'}</span></div>
      <p class="center" id="medClock">${medTimer ? clock(medLeft) : 'Box breathing: in 4 · hold 4 · out 4 · hold 4'}</p>
      <div class="row" style="justify-content:center">
        ${medTimer ? '<button class="danger" data-go="stopMed">Stop</button>' : [3, 5, 10].map(m => `<button data-med="${m}">${m} min</button>`).join('')}
      </div>
      <p class="dim center">Total: ${totalMin} min meditated</p>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Journal</h2>
      <label>How do you feel?</label>
      <div class="moods">${MOODS.map((m, i) => `<button class="${i === journalMood ? 'sel' : ''}" data-mood="${i}">${m}</button>`).join('')}</div>
      <label>${esc(prompt)}</label>
      <textarea id="jText" placeholder="Write anything..."></textarea>
      <button class="mt" data-go="saveJournal">Save entry</button>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Sleep</h2>
      <p class="dim">Muscle is built while you sleep. Aim for 7–9 hours.</p>
      <div class="row"><input id="sleepH" type="number" step="0.5" inputmode="decimal" placeholder="Hours last night" value="${lastSleep()?.hours ?? ''}"><button data-go="saveSleep">Log</button></div>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Past entries</h2>
      ${state.journal.slice(-10).reverse().map(j => `<div class="entry"><small>${fmtDate(j.ts)} ${fmtTime(j.ts)} ${MOODS[j.mood]}</small>${j.prompt ? `<br><small class="dim">${esc(j.prompt)}</small>` : ''}<br>${esc(j.text)}</div>`).join('') || '<p class="dim">No entries yet.</p>'}
    </div>`;
}
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function startMed(min) {
  medTotal = medLeft = min * 60;
  let phase = 0;
  const PH = ['BREATHE IN', 'HOLD', 'BREATHE OUT', 'HOLD'];
  const tick = () => {
    if (tab !== 'mind') { /* keep counting in background */ }
    const box = $('#breathBox'), txt = $('#breathTxt'), clk = $('#medClock');
    const sec = medTotal - medLeft;
    phase = Math.floor(sec / 4) % 4;
    if (box) box.classList.toggle('in', phase === 0 || phase === 1);
    if (txt) txt.textContent = PH[phase];
    if (clk) clk.textContent = clock(medLeft);
    if (medLeft-- <= 0) {
      clearInterval(medTimer); medTimer = null;
      state.meditations.push({ ts: Date.now(), minutes: min });
      addXP(10 + min * 3, `${min} min meditation`);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      claimQuests(); render();
    }
  };
  medTimer = setInterval(tick, 1000);
  render(); tick();
}

// ---------------------------------------------------------------- ME
let meSection = 'avatar';
function renderMe() {
  const p = state.profile, t = targets();
  const wc = S.weightCheck(state.weights, p.weightKg);
  const sec = s => `<button class="tiny ${meSection === s ? '' : 'alt'}" data-sec="${s}">${s}</button>`;
  let body = '';
  if (meSection === 'avatar') {
    const sw = (key, list) => `<div class="swatches">${list.map(c => `<button style="background:${c}" class="${state.avatar[key] === c ? 'sel' : ''}" data-av="${key}" data-val="${c}"></button>`).join('')}</div>`;
    const opt = (key, list) => `<div class="opts">${list.map(o => `<button class="tiny ${state.avatar[key] === o ? 'sel' : 'alt'}" data-av="${key}" data-val="${o}">${o}</button>`).join('')}</div>`;
    body = `
      <div class="stage"><canvas id="avatar" width="256" height="384"></canvas></div>
      <div class="card"><h3>Skin</h3>${sw('skin', SKINS)}<h3>Hair</h3>${opt('hairStyle', HAIR_STYLES)}<div class="mt">${sw('hair', HAIRS)}</div>
      <h3>Top</h3>${opt('shirtStyle', SHIRT_STYLES)}<div class="mt">${sw('shirt', CLOTHES)}</div>
      <h3>Shorts</h3>${sw('shorts', CLOTHES)}<h3>Shoes</h3>${sw('shoes', CLOTHES)}</div>
      <div class="card"><h2 style="margin-top:0">Shop · 🪙${state.coins}</h2>
        ${SHOP.map(it => {
          const own = state.owned.includes(it.id), eq = it.id.startsWith('bg:') ? state.avatar.bg === it.id : state.avatar.equipped.includes(it.id);
          return `<div class="shopitem"><div class="n">${esc(it.name)}</div>${own
            ? `<button class="tiny ${eq ? 'good' : 'alt'}" data-equip="${it.id}">${eq ? 'Equipped' : 'Equip'}</button>`
            : `<button class="tiny" data-buy="${it.id}" ${state.coins < it.cost ? 'disabled' : ''}>🪙${it.cost}</button>`}</div>`;
        }).join('')}
        <p class="note">Earn coins from XP: meals, workouts, quests, journaling, meditating.</p></div>`;
  } else if (meSection === 'body') {
    body = `<div class="card">
      <h2 style="margin-top:0">Weigh-in</h2>
      <div class="row"><input id="wIn" type="number" step="0.1" inputmode="decimal" placeholder="${imperial() ? 'lb' : 'kg'}"><button data-go="saveWeight">Log</button></div>
      <canvas class="chart" id="wChart" width="500" height="120"></canvas>
      <p>${esc(wc.msg)}</p>
      ${wc.adj ? `<button class="tiny" data-go="applyAdj" data-adj="${wc.adj}">${wc.adj > 0 ? 'Add' : 'Remove'} ${Math.abs(wc.adj)} kcal/day</button>` : ''}
      <p class="note">Weigh daily in the morning. The trend matters, not single days. Lean-bulk goal: +${kgToDisp(S.gainRange(p.weightKg).low)} to +${kgToDisp(S.gainRange(p.weightKg).high)} per week.</p>
    </div>
    <div class="card"><h2 style="margin-top:0">Daily targets</h2>
      <div class="macros"><div><b>${t.kcal}</b><small>kcal</small></div><div><b>${t.protein}g</b><small>protein</small></div><div><b>${t.carbs}g</b><small>carbs</small></div><div><b>${t.fat}g</b><small>fat</small></div></div>
      <p class="dim">Maintenance ≈ ${t.tdee} kcal · surplus ${p.surplusAdj ?? 400} kcal</p></div>`;
  } else if (meSection === 'profile') {
    body = profileForm(p);
  } else if (meSection === 'settings') {
    const notif = 'Notification' in window ? Notification.permission : 'unsupported';
    body = `<div class="card"><h2 style="margin-top:0">Reminders</h2>
      <p class="dim">Notifications: <b>${notif}</b> ${notif !== 'granted' && notif !== 'unsupported' ? '<button class="tiny" data-go="askNotif">Turn on</button>' : ''}</p>
      ${state.reminders.map((r, i) => `<div class="row" style="margin:6px 0"><input type="checkbox" style="width:auto" data-rem-on="${i}" ${r.on ? 'checked' : ''}>
        <input type="time" style="width:120px" data-rem-time="${i}" value="${r.time}"><small style="flex:1">${esc(r.label)}</small></div>`).join('')}
      <p class="note">Reminders fire while the app is open or recently used. On iPhone, add the app to your Home Screen first (Share → Add to Home Screen) so notifications work.</p></div>
    <div class="card"><h2 style="margin-top:0">AI food scanner</h2>
      <p class="dim">Paste an Anthropic API key to turn photos into calories automatically. Get one at console.anthropic.com. Each photo costs about a cent or two. The key stays on this device.</p>
      <input id="apiKey" type="password" placeholder="sk-ant-..." value="${esc(state.apiKey)}" autocomplete="off">
      <button class="mt" data-go="saveKey">Save key</button></div>
    <div class="card"><h2 style="margin-top:0">Your data</h2>
      <p class="dim">Everything is saved on this device only. Back it up now and then.</p>
      <div class="row wrap"><button class="alt" data-go="export">Export backup</button><button class="alt" data-go="import">Import backup</button><button class="danger" data-go="reset">Reset all</button></div></div>`;
  }
  $('#view').innerHTML = `<div class="row wrap mt">${['avatar', 'body', 'profile', 'settings'].map(sec).join('')}</div>${body}`;
  if (meSection === 'avatar') startAvatar(vitalsCache);
  if (meSection === 'body') drawWeightChart();
}

function drawWeightChart() {
  const c = $('#wChart'); if (!c) return;
  const ctx = c.getContext('2d');
  const pts = state.weights.slice(-60);
  ctx.fillStyle = '#120c1a'; ctx.fillRect(0, 0, c.width, c.height);
  if (pts.length < 2) { ctx.fillStyle = '#a99cc4'; ctx.font = '20px VT323, monospace'; ctx.fillText('Log 2+ weigh-ins to see your trend', 20, 66); return; }
  const ys = pts.map(p => p.kg), min = Math.min(...ys) - 0.5, max = Math.max(...ys) + 0.5;
  const x = i => 10 + (i / (pts.length - 1)) * (c.width - 20), y = v => c.height - 10 - ((v - min) / (max - min)) * (c.height - 20);
  ctx.fillStyle = '#3ddc84';
  pts.forEach((p, i) => ctx.fillRect(Math.round(x(i)) - 3, Math.round(y(p.kg)) - 3, 6, 6));
  // 7-point moving average
  ctx.strokeStyle = '#ff6fb5'; ctx.lineWidth = 3; ctx.beginPath();
  pts.forEach((p, i) => { const w = ys.slice(Math.max(0, i - 6), i + 1); const a = w.reduce((s, v) => s + v, 0) / w.length; i ? ctx.lineTo(x(i), y(a)) : ctx.moveTo(x(i), y(a)); });
  ctx.stroke();
}

function profileForm(p = {}) {
  const imp = p.units !== 'metric';
  const h = p.heightCm || 178, w = p.weightKg || 70;
  const ft = Math.floor(h / 2.54 / 12), inch = Math.round(h / 2.54 - ft * 12);
  return `<div class="card">
    <label>Your name (or your fighter's)</label><input id="pName" value="${esc(p.name || '')}" placeholder="Name">
    <div class="grid2">
      <div><label>Units</label><select id="pUnits"><option value="imperial" ${imp ? 'selected' : ''}>lb / ft</option><option value="metric" ${!imp ? 'selected' : ''}>kg / cm</option></select></div>
      <div><label>Sex (for calorie math)</label><select id="pSex"><option value="male" ${p.sex !== 'female' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></div>
      <div><label>Age</label><input id="pAge" type="number" inputmode="numeric" value="${p.age || 25}"></div>
      <div><label>Weight (${imp ? 'lb' : 'kg'})</label><input id="pW" type="number" step="0.1" inputmode="decimal" value="${(imp ? w * 2.20462 : w).toFixed(1)}"></div>
    </div>
    <label>Height</label>
    <div class="row" id="hImp" ${imp ? '' : 'hidden'}><input id="pFt" type="number" inputmode="numeric" value="${ft}"> ft <input id="pIn" type="number" inputmode="numeric" value="${inch}"> in</div>
    <div class="row" id="hMet" ${imp ? 'hidden' : ''}><input id="pCm" type="number" inputmode="numeric" value="${Math.round(h)}"> cm</div>
    <label>Daily activity outside the gym</label>
    <select id="pAct">${Object.entries(S.ACTIVITY).map(([k, v]) => `<option value="${k}" ${String(p.activity || 1.375) === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <label>Training days per week</label>
    <select id="pDays">${[2, 3, 4, 5, 6].map(d => `<option ${Number(p.trainingDays || 4) === d ? 'selected' : ''}>${d}</option>`).join('')}</select>
    <label>Priority muscles (ones you want to bring up)</label>
    <div class="opts">${Object.entries(S.MUSCLES).map(([k, m]) => `<button class="tiny ${(p.priorities || []).includes(k) ? 'sel' : 'alt'}" data-prio="${k}">${m.label}</button>`).join('')}</div>
    <button class="big good mt" data-go="saveProfile">${state.profile ? 'Save' : "Let's go!"}</button>
  </div>`;
}
let prioDraft = null;
function readProfile() {
  const units = $('#pUnits').value, imp = units === 'imperial';
  const wv = parseFloat($('#pW').value);
  const heightCm = imp ? ((+$('#pFt').value || 0) * 12 + (+$('#pIn').value || 0)) * 2.54 : +$('#pCm').value;
  const p = {
    ...(state.profile || {}),
    name: $('#pName').value.trim() || 'Fighter', units, sex: $('#pSex').value, age: +$('#pAge').value || 25,
    weightKg: imp ? wv / 2.20462 : wv, heightCm, activity: $('#pAct').value, trainingDays: +$('#pDays').value,
    priorities: prioDraft ?? state.profile?.priorities ?? [],
  };
  if (!(p.weightKg > 30 && p.weightKg < 300) || !(p.heightCm > 120 && p.heightCm < 230)) { toast('Check your height and weight'); return null; }
  return p;
}

function renderOnboarding() {
  $('#hud').innerHTML = '<div class="name" style="padding:4px 0">PIXELPUMP</div>';
  $('#tabs').classList.add('hide');
  $('#view').innerHTML = `
    <div class="card center"><h2>Create your fighter</h2>
      <canvas id="avatar" width="256" height="384"></canvas>
      <p>Feed them. Train them. Keep their mind right. They grow when <b>you</b> grow.</p></div>
    ${profileForm({ priorities: prioDraft || [] })}`;
  startAvatar(null, 'happy');
}

// ---------------------------------------------------------------- events
document.addEventListener('click', async e => {
  const el = e.target.closest('button, a, .food'); if (!el) return;
  const d = el.dataset;
  if (el.tagName === 'A') e.preventDefault();
  if (d.tab) { tab = d.tab; render(); window.scrollTo(0, 0); return; }
  if (d.tabgo) { tab = d.tabgo; render(); window.scrollTo(0, 0); return; }
  if (d.sec) { meSection = d.sec; render(); return; }
  if (d.quick !== undefined) {
    const f = QUICK_FOODS[d.quick];
    pendingMeal = { ...f, emoji: f.e, items: [], mult: 1 }; showMealModal(); return;
  }
  if (d.mult) { pendingMeal.mult = +d.mult; showMealModal(); return; }
  if (d.meal) {
    const m = state.meals.find(x => x.ts === +d.meal);
    if (m && confirm(`Remove "${m.name}"?`)) { state.meals = state.meals.filter(x => x !== m); save(); render(); }
    return;
  }
  if (d.set) {
    const pl = S.plan(state.profile.trainingDays); const day = pl[state.planIndex % pl.length];
    if (!state.workoutDraft || state.workoutDraft.key !== day.key) state.workoutDraft = { key: day.key, sets: {} };
    const s = state.workoutDraft.sets;
    s[d.set] = Math.max(0, (s[d.set] || 0) + +d.d);
    if (+d.d > 0 && navigator.vibrate) navigator.vibrate(30);
    save(); render(); return;
  }
  if (d.med) { startMed(+d.med); return; }
  if (d.mood !== undefined) { journalMood = +d.mood; document.querySelectorAll('[data-mood]').forEach(b => b.classList.toggle('sel', b === el)); return; }
  if (d.av) { state.avatar[d.av] = d.val; save(); render(); return; }
  if (d.buy) {
    const it = SHOP.find(x => x.id === d.buy);
    if (state.coins >= it.cost) { state.coins -= it.cost; state.owned.push(it.id); equip(it.id); toast(`Unlocked ${it.name}!`, 'lvl'); save(); render(); }
    return;
  }
  if (d.equip) { equip(d.equip); save(); render(); return; }
  if (d.prio) {
    const p = prioDraft ??= [...(state.profile?.priorities || [])];
    const i = p.indexOf(d.prio); i >= 0 ? p.splice(i, 1) : p.push(d.prio);
    el.classList.toggle('sel'); el.classList.toggle('alt'); return;
  }
  switch (d.go) {
    case 'snap': $('#camera').click(); break;
    case 'manual': pendingMeal = { name: '', items: [], kcal: 0, protein: 0, carbs: 0, fat: 0, mult: 1 }; showMealModal(); break;
    case 'saveMeal': saveMeal(); break;
    case 'closeModal': closeModal(); break;
    case 'water': state.water.push({ ts: Date.now() }); addXP(2, 'Water 💧'); claimQuests(); render(); break;
    case 'flex': flexTimer = 5; toast('💪 Flex!'); break;
    case 'sleep': tab = 'mind'; render(); setTimeout(() => $('#sleepH')?.focus(), 50); break;
    case 'nextDay': state.planIndex++; state.workoutDraft = null; save(); render(); break;
    case 'finishWorkout': finishWorkout(); break;
    case 'logExtra': {
      const sets = Math.max(1, Math.min(20, +$('#exSets').value || 1));
      state.workouts.push({ ts: Date.now(), exercise: $('#exSel').value, sets });
      addXP(sets * 3, `${sets} sets`); claimQuests(); render(); break;
    }
    case 'stopMed': {
      clearInterval(medTimer); medTimer = null;
      const done = Math.floor((medTotal - medLeft) / 60);
      if (done >= 1) { state.meditations.push({ ts: Date.now(), minutes: done }); addXP(10 + done * 3, `${done} min meditation`); claimQuests(); }
      render(); break;
    }
    case 'saveJournal': {
      const text = $('#jText').value.trim(); if (!text) return toast('Write something first');
      state.journal.push({ ts: Date.now(), mood: journalMood, text, prompt: PROMPTS[new Date().getDate() % PROMPTS.length] });
      addXP(20, 'Journal'); claimQuests(); render(); break;
    }
    case 'saveSleep': {
      const h = parseFloat($('#sleepH').value); if (!(h > 0 && h < 16)) return toast('Enter hours slept');
      state.sleep = state.sleep.filter(s => s.ts < startOfDay()); state.sleep.push({ ts: Date.now(), hours: h });
      addXP(h >= 7 ? 15 : 5, h >= 7 ? 'Well rested' : 'Sleep logged'); claimQuests(); render(); break;
    }
    case 'saveWeight': {
      const v = parseFloat($('#wIn').value); if (!v) return;
      const kg = dispToKg(v);
      state.weights = state.weights.filter(w => w.ts < startOfDay()); state.weights.push({ ts: Date.now(), kg });
      state.profile.weightKg = kg; addXP(10, 'Weigh-in'); render(); break;
    }
    case 'applyAdj': state.profile.surplusAdj = (state.profile.surplusAdj ?? 400) + +d.adj; toast(`New target: ${targets().kcal} kcal`); save(); render(); break;
    case 'saveProfile': {
      const p = readProfile(); if (!p) return;
      const first = !state.profile;
      if (first) p.created = Date.now();
      state.profile = p; prioDraft = null;
      if (first) { state.weights.push({ ts: Date.now(), kg: p.weightKg }); $('#tabs').classList.remove('hide'); toast('Fighter created! 🎮', 'lvl'); askNotif(); }
      save(); render(); break;
    }
    case 'askNotif': askNotif(); break;
    case 'saveKey': state.apiKey = $('#apiKey').value.trim(); save(); toast(state.apiKey ? 'AI scanner on 🤖' : 'Key removed'); render(); break;
    case 'export': {
      const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `pixelpump-backup-${dayKey()}.json`; a.click(); break;
    }
    case 'import': $('#importFile').click(); break;
    case 'reset': if (confirm('Delete ALL data? This cannot be undone.')) { localStorage.removeItem(KEY); location.reload(); } break;
  }
});
function equip(id) {
  if (id.startsWith('bg:')) { state.avatar.bg = state.avatar.bg === id ? null : id; if (!state.avatar.equipped.includes(id)) state.avatar.equipped.push(id); return; }
  const slot = id.split(':')[0] + ':';
  const was = state.avatar.equipped.includes(id);
  state.avatar.equipped = state.avatar.equipped.filter(x => !x.startsWith(slot) || x.startsWith('bg:'));
  if (!was) state.avatar.equipped.push(id);
}

document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'camera' && t.files[0]) { handlePhoto(t.files[0]); t.value = ''; }
  if (t.id === 'importFile' && t.files[0]) {
    t.files[0].text().then(txt => { state = { ...structuredClone(DEFAULT), ...JSON.parse(txt) }; save(); toast('Backup restored'); render(); }).catch(() => toast('That file is not a valid backup'));
    t.value = '';
  }
  if (t.id === 'pUnits') {
    // convert values so switching units keeps the same body
    const imp = t.value === 'imperial', w = parseFloat($('#pW').value) || 0;
    $('#pW').value = (imp ? w * 2.20462 : w / 2.20462).toFixed(1);
    if (imp) { const inches = (+$('#pCm').value || 0) / 2.54; $('#pFt').value = Math.floor(inches / 12); $('#pIn').value = Math.round(inches % 12); }
    else $('#pCm').value = Math.round(((+$('#pFt').value || 0) * 12 + (+$('#pIn').value || 0)) * 2.54);
    $('#hImp').hidden = !imp; $('#hMet').hidden = imp;
  }
  if (t.dataset.remOn !== undefined) { state.reminders[t.dataset.remOn].on = t.checked; save(); }
  if (t.dataset.remTime !== undefined) { state.reminders[t.dataset.remTime].time = t.value; save(); }
});

// ---------------------------------------------------------------- reminders
async function askNotif() {
  if (!('Notification' in window)) return toast('This browser has no notifications');
  const r = await Notification.requestPermission();
  toast(r === 'granted' ? 'Reminders on 🔔' : 'Reminders blocked'); if (tab === 'me') render();
}
async function notify(body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') { toast(body); return; }
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) reg.showNotification('PixelPump', { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'pixelpump' });
  else new Notification('PixelPump', { body });
}
function checkReminders() {
  if (!state.profile) return;
  const now = new Date(), k = dayKey();
  const fired = state.remindersFired[k] ||= [];
  for (const r of state.reminders) {
    if (!r.on || fired.includes(r.id)) continue;
    const [h, m] = r.time.split(':').map(Number);
    const due = new Date(); due.setHours(h, m, 0, 0);
    // fire if due within the last 30 minutes
    if (now >= due && now - due < 30 * 60e3) {
      fired.push(r.id);
      let body = r.label;
      if (r.id === 'train') {
        const lag = Object.entries(S.muscleStatus(state.workouts, state.profile.priorities, state.profile.created)).filter(([, s]) => s.status === 'lagging').map(([k]) => S.MUSCLES[k].label);
        if (lag.length) body += ` Lagging: ${lag.join(', ')}.`;
      }
      if (['lunch', 'snack', 'dinner'].includes(r.id)) { const tt = todayTotals(), t = targets(); body += ` (${tt.kcal}/${t.kcal} kcal so far)`; }
      notify(body);
    }
  }
  for (const d of Object.keys(state.remindersFired)) if (d !== k) delete state.remindersFired[d];
  save();
}

// ---------------------------------------------------------------- boot
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (!state.profile) $('#tabs').classList.add('hide');
render();
claimQuests();
setInterval(checkReminders, 30e3); checkReminders();
// refresh when coming back to the app (new day, decayed stats, etc.)
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.profile && !pendingMeal) { checkReminders(); render(); } });
