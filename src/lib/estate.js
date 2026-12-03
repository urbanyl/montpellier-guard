// Real estate: catalog, customization options, storage and income maths.
// Properties live in kv scope `estate:<guild>` keyed by a numeric id.
const { kv, members } = require('./db');

const CATS = {
  apartment: { label: 'Appartements', yield: 0.0040 },
  house: { label: 'Maisons & villas', yield: 0.0035 },
  bar: { label: 'Bars & nuit', yield: 0.0060 },
  business: { label: 'Commerces', yield: 0.0050 },
  luxury: { label: "Biens d'exception", yield: 0.0030 },
};

// family = how it is drawn. home = work income bonus (%) for whoever lives there.
const TYPES = {
  studio: { cat: 'apartment', name: "Studio dans l'Écusson", price: 50_000, family: 'tower', floors: 3, width: 120, home: 5, facade: 'ochre' },
  t2: { cat: 'apartment', name: 'T2 à Antigone', price: 180_000, family: 'tower', floors: 4, width: 150, home: 6, facade: 'cream' },
  t3: { cat: 'apartment', name: 'T3 familial à Port Marianne', price: 450_000, family: 'tower', floors: 5, width: 170, home: 8, facade: 'white' },
  loft: { cat: 'apartment', name: 'Loft sur la Comédie', price: 1_200_000, family: 'tower', floors: 5, width: 210, home: 10, facade: 'sand' },
  penthouse: { cat: 'apartment', name: 'Penthouse à Odysseum', price: 8_000_000, family: 'tower', floors: 8, width: 170, home: 12, facade: 'slate' },

  maison: { cat: 'house', name: 'Maison à Castelnau', price: 900_000, family: 'house', storeys: 1, width: 190, home: 10, facade: 'cream' },
  villa: { cat: 'house', name: 'Villa à Carnon', price: 6_000_000, family: 'house', storeys: 2, width: 200, home: 12, facade: 'white' },
  poolvilla: { cat: 'house', name: 'Villa avec piscine à Palavas', price: 25_000_000, family: 'house', storeys: 2, width: 230, home: 15, facade: 'peach', pool: 'classic' },
  mas: { cat: 'house', name: 'Mas provençal', price: 60_000_000, family: 'house', storeys: 2, width: 250, home: 16, facade: 'stone', roof: 'tiles' },
  seafront: { cat: 'house', name: 'Villa sur la plage à La Grande-Motte', price: 250_000_000, family: 'house', storeys: 2, width: 250, home: 20, facade: 'white', roof: 'flat', pool: 'infinity' },
  chateau: { cat: 'house', name: "Château dans les vignes de l'Hérault", price: 15_000_000_000, family: 'house', storeys: 3, width: 260, towers: true, home: 25, facade: 'stone', roof: 'mansard' },

  tapas: { cat: 'bar', name: 'Bar à tapas', price: 300_000, family: 'shop', storeys: 1, width: 180, facade: 'terracotta' },
  pub: { cat: 'bar', name: 'Pub irlandais', price: 1_500_000, family: 'shop', storeys: 2, width: 190, facade: 'navy' },
  rooftop: { cat: 'bar', name: 'Bar rooftop', price: 12_000_000, family: 'tower', floors: 6, width: 170, rooftop: true, facade: 'charcoal' },
  club: { cat: 'bar', name: 'Boîte de nuit sur la Comédie', price: 80_000_000, family: 'shop', storeys: 2, width: 240, facade: 'charcoal', lights: 'neon' },
  casino: { cat: 'bar', name: 'Casino de Montpellier', price: 2_000_000_000, family: 'shop', storeys: 3, width: 300, facade: 'cream', lights: 'spot' },

  crepes: { cat: 'business', name: 'Kiosque à crêpes', price: 40_000, family: 'shop', storeys: 1, width: 120, facade: 'mint' },
  boutique: { cat: 'business', name: 'Boutique de mode', price: 700_000, family: 'shop', storeys: 2, width: 170, facade: 'white' },
  supermarket: { cat: 'business', name: 'Supermarché', price: 20_000_000, family: 'shop', storeys: 1, width: 300, facade: 'sky' },
  mall: { cat: 'business', name: 'Centre commercial', price: 5_000_000_000, family: 'shop', storeys: 3, width: 340, facade: 'white' },
  stadium: { cat: 'business', name: 'Stade de foot', price: 40_000_000_000, family: 'stadium', width: 340, facade: 'white' },

  yacht: { cat: 'luxury', name: 'Superyacht', price: 3_000_000_000, family: 'yacht', width: 320, home: 30, facade: 'white' },
  island: { cat: 'luxury', name: 'Île privée', price: 150_000_000_000, family: 'island', storeys: 2, width: 170, home: 40, facade: 'white', pool: 'lagoon' },
  skyscraper: { cat: 'luxury', name: 'Tour Montpellier', price: 400_000_000_000, family: 'tower', floors: 22, width: 120, home: 35, facade: 'sky', spire: true },
};

// ---------- customization ----------
// cost = fraction of the property price (min 100), bonus = % income.
const o = (key, name, extra = {}) => ({ key, name, cost: 0.002, bonus: 0, ...extra });
const PALETTE = [
  ['white', 'Blanc', '#f4f1ea'], ['cream', 'Crème', '#f3e3c3'], ['sand', 'Sable', '#e8cf9e'], ['ochre', 'Ocre', '#e0a85a'],
  ['terracotta', 'Terracotta', '#d0764e'], ['rose', 'Rose', '#eab0a8'], ['peach', 'Pêche', '#f6c7a1'], ['sage', 'Sauge', '#b7c9a8'],
  ['mint', 'Menthe', '#bfe3d0'], ['sky', 'Bleu ciel', '#bcd8ee'], ['lavender', 'Lavande', '#cdbfe6'], ['slate', 'Ardoise', '#7b8794'],
  ['charcoal', 'Anthracite', '#3d4148'], ['navy', 'Bleu marine', '#2f3e5c'], ['brick', 'Brique', '#a4513a'], ['stone', 'Pierre', '#c9bfae'],
  ['gold', "Feuille d'or", '#e8c35a', { cost: 0.03, bonus: 4 }], ['black', 'Noir mat', '#1f1f22', { cost: 0.01, bonus: 1 }],
];
const ACCENTS = [
  ['white', 'Blanc', '#ffffff'], ['black', 'Noir', '#1d1d1f'], ['gold', 'Or', '#d4a72c'], ['grey', 'Gris', '#8e8e93'], ['wood', 'Bois', '#8a5a34'],
  ['navy', 'Bleu marine', '#2f3e5c'], ['cream', 'Crème', '#efe3c8'], ['copper', 'Cuivre', '#b8733e'], ['red', 'Rouge', '#c0392b'], ['green', 'Vert', '#2f7a52'],
  ['lavender', 'Lavande', '#8f7cc9'], ['sky', 'Bleu ciel', '#5aa9e6'], ['yellow', 'Jaune', '#f2c230'], ['olive', 'Olive', '#7d8a3c'],
];
const colorOpts = (list) => list.map(([k, n, c, x]) => o(k, n, { color: c, ...(x || {}) }));

const ALL = ['tower', 'house', 'shop', 'stadium', 'yacht', 'island'];
const SLOTS = {
  facade: { label: 'Couleur de façade', families: ALL, options: colorOpts(PALETTE) },
  trim: { label: 'Encadrements', families: ALL, options: colorOpts(ACCENTS) },
  roof: { label: 'Style de toit', families: ['house', 'island', 'shop'], options: [o('gable', 'Deux pans'), o('hip', 'Quatre pans'), o('flat', 'Toit plat'), o('tiles', 'Tuiles en terre cuite', { cost: 0.005, bonus: 1 }), o('mansard', 'Mansardé', { cost: 0.008, bonus: 2 }), o('slant', 'Pente moderne', { cost: 0.005, bonus: 1 }), o('green', 'Toit végétalisé', { cost: 0.01, bonus: 3 })] },
  roofColor: { label: 'Couleur du toit', families: ['house', 'island', 'shop'], options: colorOpts([['terracotta', 'Terracotta', '#c8643c'], ['slate', 'Ardoise', '#59606b'], ['black', 'Noir', '#2a2a2e'], ['brown', 'Marron', '#6e4a32'], ['red', 'Rouge', '#b03a2e'], ['copper', 'Vert-de-gris', '#5f9e8f'], ['blue', 'Bleu', '#3f6ea8'], ['white', 'Blanc', '#f2f2f2'], ['gold', 'Or', '#d9b24a', { cost: 0.02, bonus: 3 }], ['sand', 'Sable', '#d9c19a']]) },
  windows: { label: 'Fenêtres', families: ['tower', 'house', 'shop', 'island', 'yacht'], options: [o('classic', 'Classiques'), o('arched', 'Cintrées', { cost: 0.004, bonus: 1 }), o('wide', 'Panoramiques', { cost: 0.006, bonus: 2 }), o('round', 'Rondes'), o('tall', 'Portes-fenêtres', { cost: 0.004, bonus: 1 }), o('tinted', 'Vitres teintées', { cost: 0.006, bonus: 2 })] },
  glass: { label: 'Teinte des vitres', families: ['tower', 'house', 'shop', 'island', 'yacht', 'stadium'], options: colorOpts([['clear', 'Transparent', '#cfe6f5'], ['blue', 'Bleu', '#7fb6e6'], ['green', 'Vert', '#8fd1b5'], ['bronze', 'Bronze', '#c9a27a'], ['dark', 'Fumé', '#4b5563'], ['warm', 'Lumière chaude', '#ffe3a3', { cost: 0.004, bonus: 1 }], ['pink', 'Rose', '#f5b5c8']]) },
  shutters: { label: 'Volets', families: ['house', 'tower', 'island'], options: [o('none', 'Aucun', { cost: 0 }), ...colorOpts([['lavender', 'Lavande', '#9d8fd6'], ['sky', 'Bleu ciel', '#6fa8dc'], ['sage', 'Sauge', '#8fa982'], ['olive', 'Olive', '#7d8a3c'], ['red', 'Rouge', '#b84a3a'], ['navy', 'Bleu marine', '#2f3e5c'], ['white', 'Blanc', '#f7f7f7'], ['yellow', 'Jaune', '#e9c046'], ['turquoise', 'Turquoise', '#3fb6b2']])] },
  door: { label: 'Porte', families: ['house', 'tower', 'shop', 'island'], options: colorOpts([['wood', 'Chêne', '#8a5a34'], ['red', 'Rouge', '#b8352c'], ['blue', 'Bleu', '#2f5fa8'], ['black', 'Noir', '#1d1d1f'], ['green', 'Vert', '#2f7a52'], ['white', 'Blanc', '#f2f2f2'], ['yellow', 'Jaune', '#e9b928'], ['glass', 'Vitrée', '#bfe0f2', { cost: 0.004, bonus: 1 }], ['gold', 'Or', '#d4a72c', { cost: 0.02, bonus: 2 }]]) },
  sign: { label: 'Enseigne / néon', families: ['shop', 'stadium', 'tower', 'yacht'], options: [o('none', 'Pas d\'enseigne', { cost: 0 }), ...colorOpts([['pink', 'Néon rose', '#ff4fa3'], ['blue', 'Néon bleu', '#3fa9ff'], ['green', 'Néon vert', '#39d98a'], ['yellow', 'Néon jaune', '#ffd43b'], ['purple', 'Néon violet', '#a970ff'], ['red', 'Néon rouge', '#ff4d4d'], ['white', 'Lettres blanches', '#ffffff'], ['orange', 'Néon orange', '#ff922b'], ['gold', 'Lettres dorées', '#e8c35a', { cost: 0.01, bonus: 3 }]].map(x => [x[0], x[1], x[2], { cost: 0.005, bonus: 2, ...(x[3] || {}) }]))] },
  awning: { label: 'Store banne', families: ['shop', 'house'], options: [o('none', 'Aucun', { cost: 0 }), ...colorOpts([['red', 'Rayures rouges', '#d64541'], ['blue', 'Rayures bleues', '#3d7cc9'], ['green', 'Rayures vertes', '#2f9e6a'], ['black', 'Noir', '#26262b'], ['yellow', 'Rayures jaunes', '#f0b429'], ['pink', 'Rayures roses', '#f06595'], ['white', 'Blanc', '#f4f4f4'], ['orange', 'Rayures orange', '#f08c2b']]).map(x => ({ ...x, cost: 0.004, bonus: 1 }))] },
  terrace: { label: 'Terrasse', families: ['shop', 'house', 'tower'], options: [o('none', 'Aucune', { cost: 0 }), o('tables', 'Tables de café', { cost: 0.006, bonus: 3 }), o('loungers', 'Transats', { cost: 0.006, bonus: 2 }), o('parasols', 'Parasols', { cost: 0.005, bonus: 2 }), o('bbq', 'Barbecue', { cost: 0.004, bonus: 1 })] },
  garden: { label: 'Jardin', families: ['house', 'island', 'shop', 'tower', 'stadium'], options: [o('none', 'Aucun', { cost: 0 }), o('lawn', 'Pelouse', { cost: 0.004, bonus: 1 }), o('palms', 'Palmiers', { cost: 0.012, bonus: 3 }), o('olives', 'Oliviers', { cost: 0.012, bonus: 3 }), o('lavender', 'Champ de lavande', { cost: 0.008, bonus: 2 }), o('flowers', 'Massifs de fleurs', { cost: 0.005, bonus: 1 }), o('cypress', 'Rangée de cyprès', { cost: 0.008, bonus: 2 }), o('hedge', 'Haies', { cost: 0.005, bonus: 1 })] },
  pool: { label: 'Piscine', families: ['house', 'island', 'yacht'], options: [o('none', 'Aucune', { cost: 0 }), o('classic', 'Piscine classique', { cost: 0.03, bonus: 6 }), o('infinity', 'Piscine à débordement', { cost: 0.06, bonus: 10 }), o('jacuzzi', 'Jacuzzi', { cost: 0.02, bonus: 4 }), o('lagoon', 'Piscine lagon', { cost: 0.08, bonus: 12 })] },
  lights: { label: 'Éclairage', families: ALL, options: [o('none', 'Aucun', { cost: 0 }), o('string', 'Guirlandes', { cost: 0.004, bonus: 2 }), o('lanterns', 'Lanternes', { cost: 0.004, bonus: 2 }), o('neon', 'Néons au sol', { cost: 0.008, bonus: 4 }), o('spot', 'Projecteurs', { cost: 0.008, bonus: 3 })] },
  vehicle: { label: 'Véhicule garé', families: ['house', 'tower', 'shop', 'island', 'stadium'], options: [o('none', 'Aucun', { cost: 0 }), o('scooter', 'Scooter', { cost: 0.002 }), o('city', 'Citadine', { cost: 0.004 }), o('sports', 'Voiture de sport', { cost: 0.015, bonus: 2 }), o('super', 'Supercar', { cost: 0.04, bonus: 4 }), o('limo', 'Limousine', { cost: 0.05, bonus: 5 }), o('heli', 'Hélicoptère', { cost: 0.08, bonus: 7 })] },
  vehicleColor: { label: 'Couleur du véhicule', families: ['house', 'tower', 'shop', 'island', 'stadium'], options: colorOpts([['red', 'Rouge', '#e03131'], ['black', 'Noir', '#1d1d1f'], ['white', 'Blanc', '#f5f5f5'], ['yellow', 'Jaune', '#fcc419'], ['blue', 'Bleu', '#1c7ed6'], ['green', 'Vert', '#2b8a3e'], ['pink', 'Rose', '#f06595'], ['silver', 'Argent', '#adb5bd'], ['orange', 'Orange', '#fd7e14']]) },
  flag: { label: 'Drapeau', families: ALL, options: [o('none', 'Aucun', { cost: 0 }), ...colorOpts([['montpellier', 'Montpellier', '#d92b2b'], ['occitanie', 'Occitanie', '#e0b12b'], ['france', 'France', '#2f4fa8'], ['pirate', 'Pirate', '#1d1d1f'], ['rainbow', 'Arc-en-ciel', '#ff6b9a'], ['white', 'Blanc', '#f5f5f5']]).map(x => ({ ...x, cost: 0.001 }))] },
  time: { label: 'Moment de la journée', families: ALL, options: [o('day', 'Jour', { cost: 0 }), o('sunset', 'Coucher de soleil', { cost: 0 }), o('night', 'Nuit', { cost: 0 }), o('dawn', 'Aube', { cost: 0 })] },
  weather: { label: 'Ciel', families: ALL, options: [o('clear', 'Dégagé', { cost: 0 }), o('clouds', 'Nuageux', { cost: 0 }), o('stars', 'Étoilé', { cost: 0 }), o('fireworks', "Feu d'artifice", { cost: 0.002, bonus: 1 })] },
};

const slotsFor = type => Object.keys(SLOTS).filter(s => SLOTS[s].families.includes(TYPES[type].family));
const optionsFor = (type, slot) => SLOTS[slot].options;
const variantCount = type => slotsFor(type).reduce((a, s) => a + SLOTS[s].options.length, 0);
const opt = (slot, key) => SLOTS[slot].options.find(x => x.key === key) || SLOTS[slot].options[0];

function defaults(type) {
  const t = TYPES[type];
  const c = {};
  for (const s of slotsFor(type)) c[s] = SLOTS[s].options[0].key;
  Object.assign(c, { facade: t.facade || 'white', trim: 'white', roof: t.roof || (t.family === 'shop' ? 'flat' : 'gable'), roofColor: 'terracotta', glass: 'clear', door: 'wood' });
  if (t.pool) c.pool = t.pool;
  if (t.lights) c.lights = t.lights;
  if (t.family === 'shop' || t.family === 'stadium') c.sign = 'white';
  if (t.family === 'house' || t.family === 'island') c.garden = 'lawn';
  c.vehicleColor = 'red';
  for (const k of Object.keys(c)) if (!slotsFor(type).includes(k)) delete c[k];
  return c;
}

// ---------- storage ----------
const scope = g => `estate:${g}`;
const all = g => kv.all(scope(g)).map(r => r.value);
const get = (g, id) => kv.get(scope(g), String(id));
const save = (g, p) => kv.set(scope(g), String(p.id), p);
const remove = (g, id) => kv.del(scope(g), String(id));
const ownedBy = (g, u) => all(g).filter(p => p.owner === u).sort((a, b) => TYPES[b.type].price - TYPES[a.type].price);

function create(g, owner, type, name) {
  const id = kv.get('estate-seq', g, 0) + 1;
  kv.set('estate-seq', g, id);
  const p = { id, type, owner, name: name || null, custom: defaults(type), spent: 0, bought: Date.now(), last: Date.now(), visits: 0, likes: [], tenant: null, lease: null };
  save(g, p);
  return p;
}

// ---------- maths ----------
const MAX_HOURS = 48;
function bonus(p) {
  let b = 0;
  for (const [slot, key] of Object.entries(p.custom)) if (SLOTS[slot]) b += opt(slot, key).bonus || 0;
  b += Math.min(25, (p.likes?.length || 0) * 0.5);
  return b;
}
const perHour = p => Math.floor(TYPES[p.type].price * CATS[TYPES[p.type].cat].yield * (1 + bonus(p) / 100));
const pending = p => Math.floor(perHour(p) * Math.min(MAX_HOURS, (Date.now() - p.last) / 3600000));
const value = p => TYPES[p.type].price + Math.floor((p.spent || 0) * 0.5);
const optionCost = (p, slot, key) => { const x = opt(slot, key); return x.cost ? Math.max(100, Math.floor(TYPES[p.type].price * x.cost)) : 0; };
const tenantOf = p => (p.tenant && p.tenant.until > Date.now() ? p.tenant : null);
const label = p => p.name || TYPES[p.type].name;

/** Where a member lives (own property they moved into, or an active lease). */
function homeOf(g, u) {
  const id = members.get(g, u).data.home;
  if (!id) return null;
  const p = get(g, id);
  if (!p || !TYPES[p.type].home) return null;
  if (p.owner === u && !tenantOf(p)) return p;
  if (tenantOf(p)?.id === u) return p;
  return null;
}
const homeBonus = (g, u) => { const p = homeOf(g, u); return p ? TYPES[p.type].home : 0; };

module.exports = { CATS, TYPES, SLOTS, slotsFor, optionsFor, variantCount, opt, defaults, all, get, save, remove, ownedBy, create, bonus, perHour, pending, value, optionCost, tenantOf, label, homeOf, homeBonus, MAX_HOURS };
