/**
 * Hand-picked independent places, one town at a time.
 *
 * To be listed, a place needs a clear address, a published source saying it is
 * local or independent, and no sign that it has closed or been sold.
 * `checkedOn` is set only after a person has called or visited. Until then the
 * place stays hidden from the app. See docs/local-picks.md.
 */
export interface LocalPick {
  name: string;
  kind: string;
  /** Why it is here, in one plain sentence. Facts from `source` only. */
  why: string;
  address: string;
  phone?: string;
  /** Single lower-case words a person might type or say. */
  words: string[];
  source: string;
  /** YYYY-MM-DD, set by the person who checked it. */
  checkedOn?: string;
}

export const TULSA: LocalPick[] = [
  { name: "Ludger's Bavarian Cakery", kind: 'Bakery', why: 'Family-owned bakery and cafe.', address: '6527 E 91st St, Tulsa, OK 74133', phone: '918-622-2537', words: ['bakery', 'cake', 'dessert', 'pastry', 'birthday', 'coffee', 'cafe'], source: 'https://travelok.com/listings/view.profile/id.29722' },
  { name: "Merritt's Bakery, Midtown", kind: 'Bakery', why: 'Local bakery for cakes, pastries and desserts.', address: '3202 E 15th St, Tulsa, OK 74112', words: ['bakery', 'cake', 'dessert', 'pastry', 'birthday', 'donut'], source: 'https://www.travelok.com/listings/view.profile/id.13850' },
  { name: 'Savoy Restaurant', kind: 'Breakfast and lunch', why: 'Run by the same family for four generations.', address: '6033 S Sheridan Rd, Tulsa, OK 74145', phone: '918-494-5621', words: ['restaurant', 'breakfast', 'lunch', 'diner', 'food', 'eat'], source: 'https://www.travelok.com/listings/view.profile/id.6654' },
  { name: "Tally's Good Food Cafe", kind: 'Diner', why: 'Family-owned diner on Route 66.', address: '1102 S Yale Ave, Tulsa, OK 74112', phone: '918-835-8039', words: ['restaurant', 'breakfast', 'lunch', 'dinner', 'diner', 'cafe', 'food', 'eat'], source: 'https://web1.travelok.com/listings/view.profile/id.7648' },
  { name: "Siegi's Sausage Factory", kind: 'Butcher and restaurant', why: 'Family-owned since 1980.', address: '8104 S Sheridan Rd, Tulsa, OK 74133', phone: '918-492-8988', words: ['butcher', 'meat', 'sausage', 'grocery', 'restaurant', 'german', 'dinner', 'food'], source: 'https://travelok.com/listings/view.profile/id.20422' },
  { name: "Tulsa Farmers' Market", kind: 'Farmers market', why: 'Saturday mornings, straight from local growers. Hours change with the season.', address: '1 S Lewis Ave, Tulsa, OK 74104', phone: '918-636-8419', words: ['market', 'farmer', 'produce', 'vegetable', 'fruit', 'grocery', 'food'], source: 'https://www.publicradiotulsa.org/local-regional/2025-06-10/northeast-oklahoma-farmers-markets' },
  { name: 'Freeland Brown Pharmacy', kind: 'Pharmacy', why: 'Independently owned, serving Tulsa since 1963.', address: '4112 S Peoria Ave, Tulsa, OK 74105', phone: '918-743-4491', words: ['pharmacy', 'pharmacist', 'prescription', 'medicine', 'drugstore', 'vitamin'], source: 'https://stores.healthmart.com/freelandbrownpharmacy/our_pharmacy.aspx' },
  { name: 'Couch Pharmacy on Sheridan', kind: 'Pharmacy', why: 'Locally owned. Listed as delivering inside Tulsa, so ask when you call.', address: '444 S Sheridan Rd, Tulsa, OK 74112', phone: '918-835-9577', words: ['pharmacy', 'pharmacist', 'prescription', 'medicine', 'drugstore', 'delivery'], source: 'https://threebestrated.com/pharmacies-in-tulsa-ok' },
  { name: "Reese's Medical Equipment", kind: 'Mobility and medical equipment', why: 'You deal with the owner. Lift chairs and scooters to try before you buy.', address: '2616 S Harvard Ave, Tulsa, OK', phone: '918-835-6382', words: ['mobility', 'scooter', 'chair', 'lift', 'medical', 'equipment', 'wheelchair', 'walker'], source: 'https://valuenews.com/live-comfortably-move-freely-news-article_6218' },
  { name: 'Magic City Books', kind: 'Bookstore', why: 'Independent and owned by a local nonprofit.', address: '221 E Archer St, Tulsa, OK 74103', phone: '918-602-4452', words: ['book', 'bookstore', 'gift', 'reading'], source: 'https://travelok.com/listings/view.profile/id.26056' },
  { name: "Gardner's Used Books & Music", kind: 'Used books and music', why: 'The largest used bookstore in Tulsa.', address: '4421 S Mingo Rd, Tulsa, OK 74146', phone: '918-627-7323', words: ['book', 'bookstore', 'music', 'record', 'used', 'reading'], source: 'https://tulsaflyer.org/2026/04/13/culture/post/okie-indie-bookstore-crawl-guide/' },
  { name: 'Ida Red General Store, Brookside', kind: 'Gifts', why: 'Owner-run shop with Tulsa and Oklahoma-made goods.', address: '3336 S Peoria Ave, Tulsa, OK 74105', phone: '918-949-6950', words: ['gift', 'present', 'souvenir', 'candy'], source: 'https://www.travelok.com/listings/view.profile/id.16212' },
  { name: 'Made: The Indie Emporium', kind: 'Handmade gifts', why: 'Handmade goods, many from local makers.', address: '219 E Archer St, Tulsa, OK 74103', phone: '918-665-1478', words: ['gift', 'present', 'handmade', 'craft', 'jewelry', 'candle', 'card'], source: 'https://travelok.com/listings/view.profile/id.26129' },
  { name: "Toni's Flowers & Gifts", kind: 'Florist', why: 'Family-owned florist.', address: '3549 S Harvard Ave, Tulsa, OK 74105', phone: '918-742-9027', words: ['florist', 'flower', 'bouquet', 'gift', 'funeral'], source: 'https://www.mylocalservices.com/Tonis+Flowers+andamp+Gifts-Tulsa-Oklahoma-22910149.html' },
  { name: 'Southwood Landscape & Garden Center', kind: 'Garden center', why: 'Family-run and independent.', address: '9025 S Lewis Ave, Tulsa, OK 74137', phone: '918-299-9409', words: ['garden', 'gardening', 'plant', 'nursery', 'tree', 'flower', 'seed'], source: 'https://southwoodgardencenter.com/contact-us' },
];

const TOWNS: Record<string, LocalPick[]> = { tulsa: TULSA };

const singular = (word: string) => word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');

/** Picks a person has checked, for a town. */
export function localPicks(query: string, town: string): LocalPick[] {
  const picks = TOWNS[town.trim().toLowerCase().replace(/(,\s*|\s+)(ok|oklahoma)\.?$/, '')] ?? [];
  return matchPicks(picks.filter((p) => p.checkedOn), query);
}

/** With no query, all of them; otherwise best matches first. */
export function matchPicks(picks: LocalPick[], query: string): LocalPick[] {
  if (!query.trim()) return picks;
  const asked = query.toLowerCase().replace(/['’]/g, '').split(/[^a-z]+/).filter((w) => w.length > 2).map(singular);
  return picks
    .map((pick) => {
      const name = pick.name.toLowerCase().replace(/['’]/g, '').split(/[^a-z]+/).filter((w) => w.length > 3 && w !== 'tulsa').map(singular);
      return { pick, score: asked.filter((w) => pick.words.includes(w) || name.includes(w)).length };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.pick);
}
