// Verified editions for older catalogs. Keys are IGDB game IDs, never title matches.
// Steam appdetails (cc=br), ratings.dejus or ratings.pegi, checked 2026-12-19.
const verified = new Map([
  ['igdb-1020', { system: 'PEGI', age: 18 }], // Steam 271590
  ['igdb-1942', { system: 'PEGI', age: 18 }], // Steam 292030
  ['igdb-472', { system: 'PEGI', age: 18 }], // Steam 72850
  ['igdb-732', { system: 'PEGI', age: 18 }], // Steam 12120
  ['igdb-25076', { system: 'Steam', age: 18 }], // Steam 1174180
  ['igdb-19560', { system: 'Steam', age: 18 }], // Steam 1593500
  ['igdb-20', { system: 'PEGI', age: 18 }], // Steam 7670
  ['igdb-127', { system: 'PEGI', age: 18 }], // Steam 33230
  // https://www.xbox.com/pt-br/games/store/grand-theft-auto-v-xbox-one-xbox-series-xs/9P8RQH67TTT1
  ['igdb-134709', { system: 'Xbox Brasil', age: 18 }],
]);

export function resolveAgeRating(id, rating) {
  if (rating?.age === 18) return rating;
  return verified.get(id) ?? rating ?? null;
}
