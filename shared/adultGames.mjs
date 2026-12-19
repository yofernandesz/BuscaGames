// IGDB IDs matched to the exact Steam app and confirmed 18+ in Brazilian store
// metadata. Keeps verified warnings working during a separate API rollout.
const verifiedSteamAdults = new Set([
  'igdb-20', 'igdb-127', 'igdb-472', 'igdb-496', 'igdb-732', 'igdb-733',
  'igdb-891', 'igdb-1020', 'igdb-1942', 'igdb-1971', 'igdb-3218', 'igdb-3775',
  'igdb-6057', 'igdb-19560', 'igdb-20065', 'igdb-21892', 'igdb-25076',
  'igdb-113111', 'igdb-125642', 'igdb-242408', 'igdb-334254', 'igdb-334647',
  'igdb-375040',
]);

export function isAdultGame({ id, adultOnly, ageRating }) {
  if (typeof adultOnly === 'boolean') return adultOnly;
  return ageRating?.age === 18 || verifiedSteamAdults.has(id);
}
