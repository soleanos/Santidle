/* ==========================================================================
   Santidle — Game Configuration, Biomes, Enemies, Relics & Formatting
   ========================================================================== */

export const BIOMES = [
  {
    id: 'village',
    name: 'Village Enneigé',
    bgKey: 'bg_village',
    skyTint: 'rgba(10, 22, 46, 0.14)',
    groundLineRatio: 0.84,
    enemies: ['snowman', 'goblin'],
    boss: 'snowmanBoss',
  },
  {
    id: 'workshop',
    name: 'Atelier des Lutins',
    bgKey: 'bg_workshop',
    skyTint: 'rgba(42, 22, 10, 0.10)',
    groundLineRatio: 0.85,
    enemies: ['goblin', 'gingerbread'],
    boss: 'gingerbreadBoss',
  },
  {
    id: 'aurora',
    name: 'Banquise Boréale',
    bgKey: 'bg_aurora',
    skyTint: 'rgba(8, 30, 48, 0.12)',
    groundLineRatio: 0.84,
    enemies: ['snowman', 'yeti'],
    boss: 'yetiBoss',
  },
  {
    id: 'chalets',
    name: 'Col des Cheminées',
    bgKey: 'bg_village',
    skyTint: 'rgba(18, 12, 36, 0.20)',
    groundLineRatio: 0.84,
    enemies: ['gingerbread', 'yeti'],
    boss: 'krampusBoss',
  },
  {
    id: 'summit',
    name: 'Sommet du Krampus',
    bgKey: 'bg_aurora',
    skyTint: 'rgba(45, 10, 20, 0.16)',
    groundLineRatio: 0.84,
    enemies: ['goblin', 'yeti', 'gingerbread'],
    boss: 'krampusBoss',
  },
];

export const ENEMY_TYPES = {
  snowman: {
    name: 'Bonhomme Grognon',
    sprite: 'enemy_snowman',
    hpMult: 1.0,
    atkMult: 0.9,
    candyMult: 1.0,
    scale: 0.95,
    attackInterval: 1.55,
  },
  goblin: {
    name: 'Lutin Farceur',
    sprite: 'enemy_goblin',
    hpMult: 0.88,
    atkMult: 1.05,
    candyMult: 1.15,
    scale: 0.92,
    attackInterval: 1.32,
  },
  gingerbread: {
    name: "Chevalier Pain d'Épices",
    sprite: 'enemy_gingerbread',
    hpMult: 1.18,
    atkMult: 1.0,
    candyMult: 1.25,
    scale: 0.98,
    attackInterval: 1.48,
  },
  yeti: {
    name: 'Yéti des Cimes',
    sprite: 'enemy_yeti',
    hpMult: 1.38,
    atkMult: 1.18,
    candyMult: 1.45,
    scale: 1.08,
    attackInterval: 1.75,
  },
  snowmanBoss: {
    name: 'Roi des Neiges',
    sprite: 'enemy_snowman',
    hpMult: 2.8,
    atkMult: 1.35,
    candyMult: 3.4,
    scale: 1.26,
    attackInterval: 1.5,
    isBoss: true,
  },
  gingerbreadBoss: {
    name: 'Seigneur Biscuit',
    sprite: 'enemy_gingerbread',
    hpMult: 3.0,
    atkMult: 1.42,
    candyMult: 3.8,
    scale: 1.28,
    attackInterval: 1.42,
    isBoss: true,
  },
  yetiBoss: {
    name: 'Alpha Yéti Boréal',
    sprite: 'enemy_yeti',
    hpMult: 3.3,
    atkMult: 1.52,
    candyMult: 4.2,
    scale: 1.32,
    attackInterval: 1.62,
    isBoss: true,
  },
  krampusBoss: {
    name: 'Krampus le Grincheux',
    sprite: 'enemy_krampus',
    hpMult: 3.6,
    atkMult: 1.6,
    candyMult: 5.0,
    scale: 1.36,
    attackInterval: 1.45,
    isBoss: true,
  },
};

export const UPGRADES = {
  cane: {
    id: 'cane',
    name: "Sucre d'Orge",
    baseCost: 14,
    costGrowth: 1.38,
    desc: (lvl) => `+${Math.round(5 + lvl * 1.6)} Attaque & Clic`,
  },
  coat: {
    id: 'coat',
    name: 'Manteau Fourré',
    baseCost: 16,
    costGrowth: 1.36,
    desc: (lvl) => `+${Math.round(36 + lvl * 12)} PV Max & Régén`,
  },
  boots: {
    id: 'boots',
    name: 'Bottes de Lutin',
    baseCost: 24,
    costGrowth: 1.46,
    desc: () => '+Vitesse & +1,5% Critique',
  },
  reindeer: {
    id: 'reindeer',
    name: 'Rodolphe & Lutins',
    baseCost: 30,
    costGrowth: 1.42,
    desc: (lvl) =>
      lvl === 0
        ? 'Invoque Rodolphe (+DPS & Or)'
        : '+DPS Rodolphe & +12% Sucres',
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
    id: 'endless_sack',
    emoji: '🎒',
    name: 'Hotte Sans Fond',
    bonusText: '+100% Dégâts des cadeaux cliqués',
    reqStage: 14,
    reqText: 'Livrer le Niveau 13',
    effect: { clickMult: 1.0 },
  },
];

export const ASSET_MANIFEST = {
  bg_village: './assets/bg_village.webp',
  bg_workshop: './assets/bg_workshop.webp',
  bg_aurora: './assets/bg_aurora.webp',
  santa: './assets/santa.webp',
  reindeer: './assets/reindeer.webp',
  enemy_snowman: './assets/enemy_snowman.webp',
  enemy_goblin: './assets/enemy_goblin.webp',
  enemy_gingerbread: './assets/enemy_gingerbread.webp',
  enemy_yeti: './assets/enemy_yeti.webp',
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
