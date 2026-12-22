// استخراج کشورها/شهرها از index.html بازی → backend/src/gamedata.js
import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2], 'utf8').split('\n');
const grab = (start, endRe) => { let i = src.findIndex(l => l.startsWith(start)); let j = i; while (!endRe.test(src[j])) j++; return src.slice(i, j + 1).join('\n'); };
const C = new Function(grab('const COUNTRIES_DATA = {', /^};/) + '; return COUNTRIES_DATA;')();
const T = new Function(grab('const CITIES_DATA = [', /^\];/) + '; return CITIES_DATA;')();
const countries = {}; const cities = {};
for (const [id, c] of Object.entries(C)) countries[id] = { id, name: c.name, flag: c.flag, power: c.power, cities: 0, alliance: c.alliance };
for (const t of T) { cities[t.id] = t.capital ? { o: t.owner, l: t.level || 1, cap: 1 } : { o: t.owner, l: t.level || 1 }; if (countries[t.owner]) countries[t.owner].cities++; }
fs.writeFileSync('backend/src/gamedata.js', '// تولید خودکار توسط tools/extract-catalog.mjs — دستی ویرایش نکنید\nexport const COUNTRIES = ' + JSON.stringify(countries) + ';\nexport const CITIES = ' + JSON.stringify(cities) + ';\n');
const free = Object.values(countries).filter(c => c.cities === 1 && c.power >= 30 && c.power <= 50);
console.log('countries', Object.keys(countries).length, 'cities', T.length, 'free', free.map(c => c.id + ':' + c.power).join(' '));
