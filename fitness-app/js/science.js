// Evidence-based numbers used by the game. Sources are noted next to each rule
// so you can check (or change) the reasoning behind every target.

export const MUSCLES = {
  chest:      { label: 'Chest',      group: 'push' },
  back:       { label: 'Back',       group: 'pull' },
  shoulders:  { label: 'Shoulders',  group: 'push' },
  biceps:     { label: 'Biceps',     group: 'pull' },
  triceps:    { label: 'Triceps',    group: 'push' },
  quads:      { label: 'Quads',      group: 'legs' },
  hamstrings: { label: 'Hamstrings', group: 'legs' },
  glutes:     { label: 'Glutes',     group: 'legs' },
  calves:     { label: 'Calves',     group: 'legs' },
  abs:        { label: 'Abs',        group: 'core' },
};

// Weekly hard sets per muscle. Schoenfeld et al. 2017 (dose-response meta-analysis):
// ~10+ weekly sets per muscle beats fewer; most people grow well on 10-20.
// "Priority" muscles (ones you mark as lagging on purpose) get a higher target.
export const WEEKLY_SETS_BASE = 10;
export const WEEKLY_SETS_PRIORITY = 15;
export const WEEKLY_SETS_MAX = 20;

// Training each muscle at least 2x/week is better than 1x when volume is equal
// (Schoenfeld, Ogborn & Krieger 2016). ~48h is a typical recovery window.
export const RECOVERY_HOURS = 48;
export const LAGGING_DAYS = 5; // not hit in this many days = lagging

export const ACTIVITY = {
  1.2:   'Desk job, little walking',
  1.375: 'Light: on feet some of the day',
  1.55:  'Moderate: active job or lots of walking',
  1.725: 'Very active: physical labor',
};

// Mifflin-St Jeor BMR (most accurate common equation for non-athletes).
export function bmr({ sex, weightKg, heightCm, age }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'female' ? base - 161 : base + 5;
}

// Targets for a lean bulk.
// - Surplus: ~+300-500 kcal/day aims for ~0.25-0.5% bodyweight gain per week
//   (Iraki et al. 2019 bodybuilding nutrition review). We start at +400 and the
//   weekly check-in adjusts it from your real scale weight.
// - Protein: 1.6 g/kg is where gains plateau on average, up to 2.2 g/kg for the
//   upper bound (Morton et al. 2018 meta-analysis). We aim at 2.0 g/kg.
// - Fat: ~25% of calories; carbs fill the rest (fuel for training).
export function targets(profile) {
  const tdee = bmr(profile) * Number(profile.activity) + trainingBurn(profile);
  const kcal = Math.round((tdee + (profile.surplusAdj ?? 400)) / 10) * 10;
  const protein = Math.round(profile.weightKg * 2.0);
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { tdee: Math.round(tdee), kcal, protein, fat, carbs, water: 8 };
}

function trainingBurn(p) {
  // ~ 250 kcal per lifting session, averaged across the week
  return ((p.trainingDays || 4) * 250) / 7;
}

// Ideal weekly gain range in kg (0.25%-0.5% of bodyweight).
export function gainRange(weightKg) {
  return { low: weightKg * 0.0025, high: weightKg * 0.005 };
}

// Look at the last ~14 days of weigh-ins and suggest a calorie nudge.
export function weightCheck(weights, weightKg) {
  const now = Date.now();
  const recent = weights.filter(w => now - w.ts < 21 * 864e5).sort((a, b) => a.ts - b.ts);
  if (recent.length < 4) return { status: 'need-data', msg: 'Weigh in at least 4 times over 2+ weeks so the game can tune your calories.' };
  const span = (recent.at(-1).ts - recent[0].ts) / (7 * 864e5);
  if (span < 1.5) return { status: 'need-data', msg: 'Keep weighing in. Need about 2 weeks of data for a trend.' };
  // linear regression slope (kg per week)
  const xs = recent.map(w => (w.ts - recent[0].ts) / (7 * 864e5));
  const ys = recent.map(w => w.kg);
  const mx = avg(xs), my = avg(ys);
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const { low, high } = gainRange(weightKg);
  if (slope < low) return { status: 'slow', slope, adj: +150, msg: `Gaining ${fmtKg(slope)}/wk. Goal is ${fmtKg(low)}-${fmtKg(high)}. Add ~150 kcal/day.` };
  if (slope > high * 1.5) return { status: 'fast', slope, adj: -100, msg: `Gaining ${fmtKg(slope)}/wk. That's faster than needed and likely extra fat. Drop ~100 kcal/day.` };
  return { status: 'good', slope, adj: 0, msg: `Gaining ${fmtKg(slope)}/wk. Right on target. Keep it up.` };
}

const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
const fmtKg = kg => `${kg.toFixed(2)} kg`;

// Training split by days per week. Each day lists muscles and exercises (sets x reps).
// Rep ranges 6-12 for compounds / 10-20 for isolation; take sets 0-3 reps short of failure.
export const EXERCISES = {
  'Bench Press':        { m: { chest: 1, triceps: 0.5, shoulders: 0.5 }, sets: 3, reps: '6-10' },
  'Incline DB Press':   { m: { chest: 1, shoulders: 0.5, triceps: 0.5 }, sets: 3, reps: '8-12' },
  'Push-ups':           { m: { chest: 1, triceps: 0.5 }, sets: 3, reps: 'AMRAP-2' },
  'Cable Fly':          { m: { chest: 1 }, sets: 3, reps: '12-15' },
  'Pull-ups':           { m: { back: 1, biceps: 0.5 }, sets: 3, reps: '6-10' },
  'Barbell Row':        { m: { back: 1, biceps: 0.5 }, sets: 3, reps: '8-10' },
  'Lat Pulldown':       { m: { back: 1, biceps: 0.5 }, sets: 3, reps: '10-12' },
  'Seated Cable Row':   { m: { back: 1, biceps: 0.5 }, sets: 3, reps: '10-12' },
  'Overhead Press':     { m: { shoulders: 1, triceps: 0.5 }, sets: 3, reps: '6-10' },
  'Lateral Raise':      { m: { shoulders: 1 }, sets: 3, reps: '12-20' },
  'Face Pull':          { m: { shoulders: 1, back: 0.5 }, sets: 2, reps: '15-20' },
  'Barbell Curl':       { m: { biceps: 1 }, sets: 3, reps: '8-12' },
  'Hammer Curl':        { m: { biceps: 1 }, sets: 2, reps: '10-15' },
  'Triceps Pushdown':   { m: { triceps: 1 }, sets: 3, reps: '10-15' },
  'Overhead Extension': { m: { triceps: 1 }, sets: 2, reps: '10-15' },
  'Squat':              { m: { quads: 1, glutes: 1 }, sets: 3, reps: '5-8' },
  'Leg Press':          { m: { quads: 1, glutes: 0.5 }, sets: 3, reps: '10-12' },
  'Leg Extension':      { m: { quads: 1 }, sets: 2, reps: '12-15' },
  'Romanian Deadlift':  { m: { hamstrings: 1, glutes: 1, back: 0.5 }, sets: 3, reps: '6-10' },
  'Leg Curl':           { m: { hamstrings: 1 }, sets: 3, reps: '10-15' },
  'Hip Thrust':         { m: { glutes: 1, hamstrings: 0.5 }, sets: 3, reps: '8-12' },
  'Bulgarian Split Squat': { m: { quads: 1, glutes: 1 }, sets: 2, reps: '8-12/leg' },
  'Calf Raise':         { m: { calves: 1 }, sets: 3, reps: '10-15' },
  'Hanging Leg Raise':  { m: { abs: 1 }, sets: 3, reps: '10-15' },
  'Cable Crunch':       { m: { abs: 1 }, sets: 3, reps: '12-15' },
};

const DAY = {
  fullA: { name: 'Full Body A', ex: ['Squat', 'Bench Press', 'Barbell Row', 'Lateral Raise', 'Barbell Curl', 'Calf Raise'] },
  fullB: { name: 'Full Body B', ex: ['Romanian Deadlift', 'Overhead Press', 'Pull-ups', 'Incline DB Press', 'Triceps Pushdown', 'Hanging Leg Raise'] },
  fullC: { name: 'Full Body C', ex: ['Leg Press', 'Incline DB Press', 'Lat Pulldown', 'Hip Thrust', 'Hammer Curl', 'Overhead Extension', 'Calf Raise'] },
  upperA: { name: 'Upper A', ex: ['Bench Press', 'Barbell Row', 'Overhead Press', 'Lat Pulldown', 'Barbell Curl', 'Triceps Pushdown'] },
  upperB: { name: 'Upper B', ex: ['Incline DB Press', 'Pull-ups', 'Lateral Raise', 'Seated Cable Row', 'Hammer Curl', 'Overhead Extension', 'Face Pull'] },
  lowerA: { name: 'Lower A', ex: ['Squat', 'Romanian Deadlift', 'Leg Extension', 'Calf Raise', 'Hanging Leg Raise'] },
  lowerB: { name: 'Lower B', ex: ['Leg Press', 'Hip Thrust', 'Leg Curl', 'Bulgarian Split Squat', 'Calf Raise', 'Cable Crunch'] },
  push: { name: 'Push', ex: ['Bench Press', 'Overhead Press', 'Incline DB Press', 'Lateral Raise', 'Triceps Pushdown', 'Overhead Extension'] },
  pull: { name: 'Pull', ex: ['Pull-ups', 'Barbell Row', 'Seated Cable Row', 'Face Pull', 'Barbell Curl', 'Hammer Curl'] },
  legs: { name: 'Legs', ex: ['Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Calf Raise', 'Hanging Leg Raise'] },
};

export function plan(days) {
  const d = Math.max(2, Math.min(6, Number(days) || 4));
  const map = {
    2: ['fullA', 'fullB'],
    3: ['fullA', 'fullB', 'fullC'],
    4: ['upperA', 'lowerA', 'upperB', 'lowerB'],
    5: ['upperA', 'lowerA', 'push', 'pull', 'legs'],
    6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'],
  }[d];
  return map.map(k => ({ key: k, ...DAY[k], ex: DAY[k].ex.map(name => ({ name, ...EXERCISES[name] })) }));
}

// Count weighted sets per muscle within a time window.
export function volumeSince(workouts, sinceTs) {
  const v = Object.fromEntries(Object.keys(MUSCLES).map(k => [k, 0]));
  for (const w of workouts) {
    if (w.ts < sinceTs) continue;
    const ex = EXERCISES[w.exercise];
    const m = ex ? ex.m : { [w.muscle]: 1 };
    for (const [mus, f] of Object.entries(m)) v[mus] += w.sets * f;
  }
  return v;
}

export function lastHit(workouts) {
  const last = {};
  for (const w of workouts) {
    const ex = EXERCISES[w.exercise];
    const muscles = ex ? Object.entries(ex.m).filter(([, f]) => f >= 1).map(([k]) => k) : [w.muscle];
    for (const m of muscles) last[m] = Math.max(last[m] || 0, w.ts);
  }
  return last;
}

// Status for each muscle: recovering / ready / lagging, plus weekly progress.
export function muscleStatus(workouts, priorities = [], startedTs = 0) {
  const now = Date.now();
  const week = volumeSince(workouts, now - 7 * 864e5);
  const last = lastHit(workouts);
  const out = {};
  for (const k of Object.keys(MUSCLES)) {
    const target = priorities.includes(k) ? WEEKLY_SETS_PRIORITY : WEEKLY_SETS_BASE;
    const hrs = last[k] ? (now - last[k]) / 36e5 : Infinity;
    // Grace period for new players: no "lagging" until you've had time to train it.
    const ageHrs = (now - (last[k] || startedTs || now)) / 36e5;
    const fullWeek = startedTs && now - startedTs > 7 * 864e5;
    let status = 'ready';
    if (hrs < RECOVERY_HOURS) status = 'recovering';
    else if (ageHrs > LAGGING_DAYS * 24 || (fullWeek && week[k] < target * 0.5)) status = 'lagging';
    out[k] = { sets: Math.round(week[k] * 10) / 10, target, hrs, status };
  }
  return out;
}
