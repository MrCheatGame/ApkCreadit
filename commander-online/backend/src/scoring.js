// امتیازدهی بازی آنلاین. هر تغییر مالکیت شهر یک بار و فقط در سرور امتیاز می‌گیرد.
export const SCORE = {
  CITY: 10,          // تصرف / از دست دادن شهر
  CAPITAL: 15,       // تصرف / از دست دادن پایتخت
  RIVAL_BONUS: 5,    // تصرف شهر از تیم حریف (علاوه بر امتیاز شهر)
  FIRST_BLOOD: 10,   // اولین شهری که از تیم حریف گرفته شود
  ELIMINATE: 25,     // گرفتن آخرین شهر یک کشور
  CONQUEST: 50,      // ضربهٔ فنی: تصرف همهٔ شهرهای حریف
};

/** changes: [{ cid, from, to }] ؛ sideOf: کشور → طرف ؛ owners: مالکیت شهرها بعد از تغییرات */
export function scoreChanges(S, changes, sideOf, owners, cities) {
  const events = [];
  const add = (side, points, kind, cid) => { S.points[side] += points; events.push({ side, points, kind, city: cid }); };
  const left = new Set(Object.values(owners));
  for (const { cid, from, to } of changes) {
    const gain = sideOf[to], lose = sideOf[from];
    if (gain === lose) continue; // جابه‌جایی داخل یک تیم یا بین دو کشور هوش مصنوعی
    const cap = !!cities[cid].cap, val = cap ? SCORE.CAPITAL : SCORE.CITY;
    if (gain !== undefined) add(gain, val, cap ? 'capital' : 'city', cid);
    if (lose !== undefined) add(lose, -val, cap ? 'lost_capital' : 'lost_city', cid);
    if (gain === undefined) continue;
    if (lose !== undefined) {
      add(gain, SCORE.RIVAL_BONUS, 'rival', cid);
      if (!S.firstBlood) { S.firstBlood = true; add(gain, SCORE.FIRST_BLOOD, 'first_blood', cid); }
    }
    if (!left.has(from) && !S.eliminated[from]) { S.eliminated[from] = true; add(gain, SCORE.ELIMINATE, 'eliminate', cid); }
  }
  return events;
}

/** برندهٔ پایان وقت: امتیاز، بعد تعداد شهر، بعد سطح شهرها */
export function winnerByPoints(points, scores) {
  const [a, b] = scores;
  for (const [x, y] of [[points[0], points[1]], [a.cities, b.cities], [a.levels, b.levels]]) if (x !== y) return x > y ? 0 : 1;
  return null;
}
