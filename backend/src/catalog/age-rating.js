import { isAdultGame } from '../../../shared/adultGames.mjs';

const ratingSystems = [
  {
    system: 'ClassInd', names: ['classind', 'classificacaoindicativa'],
    ages: { l: 0, livre: 0, 0: 0, six: 6, 6: 6, ten: 10, 10: 10, twelve: 12, 12: 12, fourteen: 14, 14: 14,
      sixteen: 16, 16: 16, eighteen: 18, 18: 18 },
  },
  {
    system: 'PEGI', names: ['pegi', 'paneuropeangameinformation'],
    ages: { three: 3, 3: 3, seven: 7, 7: 7, twelve: 12, 12: 12, sixteen: 16, 16: 16, eighteen: 18, 18: 18 },
  },
  {
    system: 'ESRB', names: ['esrb', 'entertainmentsoftwareratingboard'],
    ages: { e: 0, everyone: 0, e10: 10, everyone10: 10, t: 13, teen: 13,
      m: 17, m17: 17, mature: 17, mature17: 17, ao: 18, ao18: 18, adultsonly: 18, adultsonly18: 18 },
  },
  { system: 'CERO', names: ['cero', 'computerentertainmentratingorganization'], ages: { z: 18 } },
  { system: 'USK', names: ['usk', 'unterhaltungssoftwareselbstkontrolle'], ages: { 18: 18 } },
  { system: 'GRAC', names: ['grac', 'gameratingandadministrationcommittee'], ages: { 18: 18, eighteen: 18 } },
  { system: 'ACB', names: ['acb', 'australianclassificationboard'], ages: { r18: 18 } },
];

const normalized = (name) => typeof name === 'string'
  ? name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '')
  : '';

export function selectAgeRating(ratings) {
  if (!Array.isArray(ratings)) return null;
  let brazilian = null;
  let international = null;
  for (const entry of ratings) {
    const organization = normalized(entry?.organization?.name);
    const rule = ratingSystems.find(({ names }) => names.includes(organization));
    if (!rule) continue;
    const code = normalized(entry.rating_category?.rating)
      .replace(/^(classind|pegi|esrb|cero|usk|grac|acb)/, '').replace(/anos$/, '');
    if (!Object.hasOwn(rule.ages, code)) continue;
    const rating = { system: rule.system, age: rule.ages[code] };
    if (rule.system === 'ClassInd') {
      if (!brazilian || rating.age > brazilian.age) brazilian = rating;
    } else if (!international || rating.age > international.age
      || (rating.age === international.age && rating.system === 'PEGI')) {
      international = rating;
    }
  }
  if (international?.age === 18 && brazilian?.age !== 18) return international;
  return brazilian ?? international;
}

export function steamAgeRating(data) {
  const code = String(data.ratings?.dejus?.rating ?? '').trim().toUpperCase();
  const international = selectAgeRating(['PEGI', 'ESRB'].map(name => ({
    organization: { name }, rating_category: data.ratings?.[name.toLowerCase()],
  })));
  if (code === '18' || Number(data.required_age) >= 18) return { system: 'Steam', age: 18 };
  if (international?.age === 18) return international;
  if (code === 'L' || code === 'LIVRE') return { system: 'Steam', age: 0 };
  if (/^(6|10|12|14|16)$/.test(code)) return { system: 'Steam', age: Number(code) };
  return international;
}

export function adultOnly(game, saved) {
  const steam = saved?.age_rating && JSON.parse(saved.age_rating);
  return steam?.age === 18 || isAdultGame(game);
}
