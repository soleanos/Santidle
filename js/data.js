/* ==========================================================================
   Santidle v2 — Game Data: 5 Bespoke Biomes, 9 Enemies/Bosses, Gear, Relics
   ========================================================================== */

export const BIOMES = [
  {
    id: 'village',
    name: 'Village Enneigé',
    bgKey: 'bg_village',
    skyTint: 'rgba(10, 22, 46, 0.12)',
    ambientColor: '#ffd984',
    particleStyle: 'snow',
    groundLineRatio: 0.84,
    enemies: ['snowman', 'penguin'],
    boss: 'snowmanBoss',
  },
  {
    id: 'candy_forest',
    name: "Forêt de Sucre d'Orge",
    bgKey: 'bg_candy_forest',
    skyTint: 'rgba(38, 16, 40, 0.08)',
    ambientColor: '#ff9ec4',
    particleStyle: 'sugar',
    groundLineRatio: 0.84,
    enemies: ['gingerbread', 'goblin'],
    boss: 'gingerbreadBoss',
  },
  {
    id: 'workshop',
    name: 'Atelier des Lutins',
    bgKey: 'bg_workshop',
    skyTint: 'rgba(42, 22, 10, 0.10)',
    ambientColor: '#ffb85c',
    particleStyle: 'embers',
    groundLineRatio: 0.85,
    enemies: ['nutcracker', 'goblin'],
    boss: 'nutcrackerBoss',
  },
  {
    id: 'aurora',
    name: 'Banquise Boréale',
    bgKey: 'bg_aurora',
    skyTint: 'rgba(8, 30, 48, 0.10)',
    ambientColor: '#7be8d4',
    particleStyle: 'aurora',
    groundLineRatio: 0.84,
    enemies: ['penguin', 'iceGolem', 'yeti'],
    boss: 'iceQueenBoss',
  },
  {
    id: 'krampus_lair',
    name: 'Forteresse du Krampus',
    bgKey: 'bg_krampus_lair',
    skyTint: 'rgba(44, 8, 18, 0.14)',
    ambientColor: '#ff6e5a',
    particleStyle: 'ash',
    groundLineRatio: 0.85,
    enemies: ['nutcracker', 'iceGolem', 'yeti'],
    boss: 'krampusBoss',
  },
];

export const ENEMY_TYPES = {
  snowman: {
    name: 'Bonhomme Grognon',
    sprite: 'enemy_snowman',
    hpMult: 0.96,
    atkMult: 0.86,
    candyMult: 1.0,
    scale: 0.94,
    attackInterval: 1.55,
  },
  penguin: {
    name: 'Pingouin Bandit',
    sprite: 'enemy_penguin',
    hpMult: 0.86,
    atkMult: 0.95,
    candyMult: 1.12,
    scale: 0.86,
    attackInterval: 1.32,
  },
  goblin: {
    name: 'Lutin Farceur',
    sprite: 'enemy_goblin',
    hpMult: 0.92,
    atkMult: 1.02,
    candyMult: 1.18,
    scale: 0.92,
    attackInterval: 1.35,
  },
  gingerbread: {
    name: "Chevalier Pain d'Épices",
    sprite: 'enemy_gingerbread',
    hpMult: 1.14,
    atkMult: 0.98,
    candyMult: 1.24,
    scale: 0.98,
    attackInterval: 1.48,
  },
  nutcracker: {
    name: 'Soldat Casse-Noisette',
    sprite: 'enemy_nutcracker',
    hpMult: 1.2,
    atkMult: 1.08,
    candyMult: 1.3,
    scale: 1.0,
    attackInterval: 1.42,
  },
  iceGolem: {
    name: 'Golem de Glace',
    sprite: 'enemy_ice_golem',
    hpMult: 1.4,
    atkMult: 1.12,
    candyMult: 1.45,
    scale: 1.08,
    attackInterval: 1.8,
  },
  yeti: {
    name: 'Yéti des Cimes',
    sprite: 'enemy_yeti',
    hpMult: 1.36,
    atkMult: 1.16,
    candyMult: 1.48,
    scale: 1.08,
    attackInterval: 1.7,
  },

  // Stage Bosses (with telegraphed special charge!)
  snowmanBoss: {
    name: 'Roi des Neiges',
    sprite: 'enemy_snowman',
    hpMult: 2.75,
    atkMult: 1.28,
    candyMult: 3.4,
    scale: 1.24,
    attackInterval: 1.52,
    specialName: 'Avalanche Royale',
    isBoss: true,
  },
  gingerbreadBoss: {
    name: 'Seigneur Biscuit',
    sprite: 'enemy_gingerbread',
    hpMult: 2.95,
    atkMult: 1.36,
    candyMult: 3.8,
    scale: 1.26,
    attackInterval: 1.46,
    specialName: 'Frappe Sucrée',
    isBoss: true,
  },
  nutcrackerBoss: {
    name: 'Capitaine Casse-Noisette',
    sprite: 'enemy_nutcracker',
    hpMult: 3.15,
    atkMult: 1.42,
    candyMult: 4.1,
    scale: 1.28,
    attackInterval: 1.4,
    specialName: 'Charge de Sabre',
    isBoss: true,
  },
  iceQueenBoss: {
    name: 'Reine des Glaces',
    sprite: 'enemy_ice_queen',
    hpMult: 3.4,
    atkMult: 1.48,
    candyMult: 4.6,
    scale: 1.32,
    attackInterval: 1.44,
    specialName: 'Blizzard Éternel',
    isBoss: true,
  },
  krampusBoss: {
    name: 'Krampus le Grincheux',
    sprite: 'enemy_krampus',
    hpMult: 3.7,
    atkMult: 1.56,
    candyMult: 5.2,
    scale: 1.34,
    attackInterval: 1.42,
    specialName: 'Lanterne Maudite',
    isBoss: true,
  },
};

export const UPGRADES = {
  cane: {
    id: 'cane',
    name: "Sucre d'Orge",
    baseCost: 14,
    costGrowth: 1.37,
    desc: (lvl) => `+${Math.round(5 + lvl * 1.65)} Attaque & Clic`,
  },
  coat: {
    id: 'coat',
    name: 'Manteau Fourré',
    baseCost: 16,
    costGrowth: 1.35,
    desc: (lvl) => `+${Math.round(38 + lvl * 13)} PV Max & Régén`,
  },
  boots: {
    id: 'boots',
    name: 'Bottes de Lutin',
    baseCost: 24,
    costGrowth: 1.45,
    desc: () => '+Vitesse & +1,5% Critique',
  },
  reindeer: {
    id: 'reindeer',
    name: 'Rodolphe',
    baseCost: 28,
    costGrowth: 1.41,
    desc: (lvl) =>
      lvl === 0
        ? 'Invoque Rodolphe (+DPS & Or)'
        : '+DPS Rodolphe & +12% Sucres',
  },
  elf: {
    id: 'elf',
    name: "Lutin d'Atelier",
    baseCost: 55,
    costGrowth: 1.44,
    desc: (lvl) =>
      lvl === 0
        ? 'Invoque un Lutin (+Étoiles & Soin)'
        : '+Magie Lutin & +Soin/sec',
  },
};

export const SKILLS = {
  giftRain: {
    id: 'giftRain',
    name: 'Pluie de Cadeaux',
    cooldown: 16,
    duration: 0,
  },
  hotCocoa: {
    id: 'hotCocoa',
    name: 'Chocolat Chaud',
    cooldown: 22,
    duration: 8,
  },
  rudolphTurbo: {
    id: 'rudolphTurbo',
    name: 'Turbo Rodolphe',
    cooldown: 28,
    duration: 10,
  },
};

export const GEAR_SLOTS = {
  weapon: {
    label: 'Bâton de Noël',
    statLabel: 'ATK',
    emoji: '🦯',
    names: ['Canne Givré', 'Bâton Mentholé', 'Sceptre de Houx', 'Canne Boréale', 'Étoile du Pôle'],
  },
  cloak: {
    label: 'Manteau',
    statLabel: 'PV',
    emoji: '🧥',
    names: ['Laine de Sapin', 'Velours Écarlate', 'Fourrure Polaire', 'Cape Aurore', 'Manteau Royal'],
  },
  bells: {
    label: 'Grelots',
    statLabel: 'Sucres',
    emoji: '🔔',
    names: ['Grelot de Cuivre', 'Clochette Argent', 'Carillon Doré', 'Harmonie Polaire', 'Grelots Célestes'],
  },
};

export const RARITIES = [
  { id: 'common', label: 'Commun', color: '#cbd5e1', mult: 1.0 },
  { id: 'rare', label: 'Rare', color: '#7dd3fc', mult: 1.38 },
  { id: 'epic', label: 'Épique', color: '#f0abfc', mult: 1.85 },
  { id: 'legendary', label: 'Légendaire', color: '#ffd984', mult: 2.5 },
];

export const RELICS = [
  {
    id: 'silver_bell',
    emoji: '🔔',
    name: "Cloche d'Argent",
    bonusText: '+25% Attaque du Père Noël',
    reqStage: 2,
    reqText: 'Livrer le Niveau 1',
    effect: { atkMult: 0.25 },
  },
  {
    id: 'warm_cookie',
    emoji: '🍪',
    name: 'Biscuit de Mère Noël',
    bonusText: '+35% PV Max & Régénération',
    reqStage: 3,
    reqText: 'Livrer le Niveau 2',
    effect: { hpMult: 0.35 },
  },
  {
    id: 'sugar_spark',
    emoji: '🍭',
    name: 'Sucre Étincelant',
    bonusText: '+30% Charge de Féerie de Noël',
    reqStage: 4,
    reqText: 'Livrer le Niveau 3',
    effect: { feverMult: 0.3 },
  },
  {
    id: 'north_star',
    emoji: '🌟',
    name: 'Étoile du Nord',
    bonusText: '+10% Chances de Coup Critique',
    reqStage: 5,
    reqText: 'Livrer le Niveau 4',
    effect: { critFlat: 0.1 },
  },
  {
    id: 'golden_sleigh',
    emoji: '🛷',
    name: 'Grelots Dorés',
    bonusText: "+40% Sucres d'Orge gagnés",
    reqStage: 7,
    reqText: 'Livrer le Niveau 6',
    effect: { candyMult: 0.4 },
  },
  {
    id: 'eternal_flake',
    emoji: '❄️',
    name: 'Flocon Éternel',
    bonusText: '-20% Temps de recharge des pouvoirs',
    reqStage: 10,
    reqText: 'Livrer le Niveau 9',
    effect: { cdr: 0.2 },
  },
  {
    id: 'elf_compass',
    emoji: '🧭',
    name: 'Boussole des Lutins',
    bonusText: '+45% Dégâts de Rodolphe & du Lutin',
    reqStage: 12,
    reqText: 'Livrer le Niveau 11',
    effect: { companionMult: 0.45 },
  },
  {
    id: 'endless_sack',
    emoji: '🎒',
    name: 'Hotte Sans Fond',
    bonusText: '+100% Dégâts des cadeaux cliqués',
    reqStage: 15,
    reqText: 'Livrer le Niveau 14',
    effect: { clickMult: 1.0 },
  },
];

export const ASSET_MANIFEST = {
  bg_village: './assets/bg_village.webp',
  bg_candy_forest: './assets/bg_candy_forest.webp',
  bg_workshop: './assets/bg_workshop.webp',
  bg_aurora: './assets/bg_aurora.webp',
  bg_krampus_lair: './assets/bg_krampus_lair.webp',
  santa: './assets/santa.webp',
  reindeer: './assets/reindeer.webp',
  helper_elf: './assets/helper_elf.webp',
  golden_sleigh: './assets/golden_sleigh.webp',
  enemy_snowman: './assets/enemy_snowman.webp',
  enemy_penguin: './assets/enemy_penguin.webp',
  enemy_goblin: './assets/enemy_goblin.webp',
  enemy_gingerbread: './assets/enemy_gingerbread.webp',
  enemy_nutcracker: './assets/enemy_nutcracker.webp',
  enemy_ice_golem: './assets/enemy_ice_golem.webp',
  enemy_yeti: './assets/enemy_yeti.webp',
  enemy_ice_queen: './assets/enemy_ice_queen.webp',
  enemy_krampus: './assets/enemy_krampus.webp',
  chimney_house: './assets/chimney_house.webp',
  gift: './assets/gift.webp',
  candy: './assets/candy.webp',
};

export function formatNum(n) {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs < 1000) return Math.floor(n).toString();
  const units = ['k', 'M', 'G', 'T', 'P'];
  let idx = -1;
  let val = n;
  while (Math.abs(val) >= 1000 && idx < units.length - 1) {
    val /= 1000;
    idx++;
  }
  const formatted = val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2);
  return formatted.replace('.', ',') + units[idx];
}

export function getBiomeForStage(stage) {
  const index = (Math.max(1, stage) - 1) % BIOMES.length;
  return BIOMES[index];
}

export function getTourNumber(stage) {
  return Math.floor((Math.max(1, stage) - 1) / BIOMES.length) + 1;
}
