/* ==========================================================================
   Santidle v4 — Mobile RPG UI Controller: Grand Sapin Magique, 6 Gear Slots,
   3 Santa Class Evolutions, Pinata Raid, 14 Worlds/32 Bestiary, Share Card & PWA
   ========================================================================== */

import {
  BIOMES,
  WORLD_CHAPTERS,
  ENEMY_TYPES,
  UPGRADES,
  SKILLS,
  RELICS,
  GEAR_SLOTS,
  RARITIES,
  CHEST_GIFT_COST,
  TREE_MAX_LEVEL,
  CLASS_UNLOCK_LEVEL,
  SANTA_CLASSES,
  getTreeRarityWeights,
  getHeroXpRequired,
  getClassRank,
  getBiomeForStage,
  getTourNumber,
  formatNum,
} from './data.js';
import { FestiveAudio } from './audio.js';
import { SantidleEngine } from './engine.js';
import { SantidleRenderer } from './renderer.js';
import { renderShareCard, buildShareSummaryText } from './share.js';

const MODE_KEY = 'santidle_ui_mode';
const TAB_KEY = 'santidle_active_tab';

/* --------------------------------------------------------------------------
   Modern Web Guidance: Progressive Fallbacks for <dialog closedby="any">
   and top-layer exit animation
   -------------------------------------------------------------------------- */

let supportsDisplayTransitionCache;
function canTransitionDisplay() {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransitionCache = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransitionCache;
}

function supportsTopLayerExit() {
  return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
}

async function closeDialogSmoothly(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 360)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function setupModalDialog(dialog) {
  dialog.addEventListener('cancel', (event) => {
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      closeDialogSmoothly(dialog);
    }
  });

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e)) {
        closeDialogSmoothly(dialog);
      }
      pressedOutside = false;
    });
  }
}

/* --------------------------------------------------------------------------
   Bootstrap Game & DOM Cache
   -------------------------------------------------------------------------- */

const audio = new FestiveAudio();
const engine = new SantidleEngine(audio);

const canvas = document.getElementById('game-canvas');
const snowCanvas = document.getElementById('ambient-snow');
const renderer = new SantidleRenderer(canvas, snowCanvas);

const ui = {
  heroFrame: document.getElementById('hero-strip-frame'),
  heroTitle: document.getElementById('ui-hero-title'),
  cp: document.getElementById('ui-cp'),
  gifts: document.getElementById('ui-gifts'),
  bells: document.getElementById('ui-bells'),
  candy: document.getElementById('ui-candy'),
  stars: document.getElementById('ui-stars'),
  chipStars: document.getElementById('chip-stars'),

  stageNum: document.getElementById('ui-stage-num'),
  biomeName: document.getElementById('ui-biome-name'),
  routeNodes: Array.from(document.querySelectorAll('#ui-route-nodes .wave-dot')),
  retryBossBtn: document.getElementById('btn-boss-retry'),

  hpText: document.getElementById('ui-hp-text'),
  hpFill: document.getElementById('ui-hp-fill'),
  hpBarWrap: document.getElementById('ui-hp-bar-wrap'),

  feverLabel: document.getElementById('ui-fever-label'),
  feverText: document.getElementById('ui-fever-text'),
  feverFill: document.getElementById('ui-fever-fill'),
  feverBarWrap: document.getElementById('ui-fever-bar-wrap'),

  statAtk: document.getElementById('ui-stat-atk'),
  statSpd: document.getElementById('ui-stat-spd'),
  statCrit: document.getElementById('ui-stat-crit'),
  statDps: document.getElementById('ui-stat-dps'),
  teamDps: document.getElementById('ui-team-dps'),
  teamArmor: document.getElementById('ui-team-armor'),

  toast: document.getElementById('strip-toast'),
  canvasHint: document.getElementById('canvas-hint'),
  eventPill: document.getElementById('ui-event-pill'),
  eventEmoji: document.getElementById('ui-event-emoji'),
  eventName: document.getElementById('ui-event-name'),
  eventDesc: document.getElementById('ui-event-desc'),
  eventTimer: document.getElementById('ui-event-timer'),

  // Quest Strip
  questBtn: document.getElementById('btn-quest-claim'),
  questNum: document.getElementById('ui-quest-num'),
  questText: document.getElementById('ui-quest-text'),
  questProg: document.getElementById('ui-quest-prog'),
  questReward: document.getElementById('ui-quest-reward'),

  // Grand Sapin Magique tab
  treeHeroLvl: document.getElementById('ui-tree-hero-lvl'),
  treeHeroXp: document.getElementById('ui-tree-hero-xp'),
  treeXpFill: document.getElementById('ui-tree-xp-fill'),
  treeShrine: document.getElementById('ui-tree-shrine'),
  treeLvl: document.getElementById('ui-tree-lvl'),
  treeBells: document.getElementById('ui-tree-bells'),
  treeRates: document.getElementById('ui-tree-rates'),
  pullTreeBtn: document.getElementById('btn-pull-tree'),
  pullAllTreeBtn: document.getElementById('btn-pull-all-tree'),
  treeAllCost: document.getElementById('ui-tree-all-cost'),
  autoTreeBtn: document.getElementById('btn-auto-tree'),
  autoRecycleBtn: document.getElementById('btn-auto-recycle'),
  upgradeTreeBtn: document.getElementById('btn-upgrade-tree'),
  treeUpgLabel: document.getElementById('ui-tree-upg-label'),
  treeUpgCost: document.getElementById('ui-tree-upg-cost'),
  treePullsCount: document.getElementById('ui-tree-pulls-count'),
  lootCompare: document.getElementById('ui-loot-compare'),
  compareDelta: document.getElementById('ui-compare-delta'),
  compareOld: document.getElementById('ui-compare-old'),
  compareNew: document.getElementById('ui-compare-new'),
  equipGearBtn: document.getElementById('btn-equip-gear'),
  recycleGearBtn: document.getElementById('btn-recycle-gear'),
  gearGrid: document.getElementById('ui-gear-grid'),

  // Class Evolutions & Upgrade lists
  classStatus: document.getElementById('ui-class-status'),
  classGrid: document.getElementById('ui-class-grid'),
  heroUpgradesList: document.getElementById('hero-upgrades-list'),
  teamUpgradesList: document.getElementById('team-upgrades-list'),

  // Bag / Hotte tab (Raid + Chests + Prestige + Relics)
  raidBanner: document.getElementById('ui-raid-banner'),
  startRaidBtn: document.getElementById('btn-start-raid'),
  raidBtnTxt: document.getElementById('ui-raid-btn-txt'),
  raidBtnSub: document.getElementById('ui-raid-btn-sub'),
  chestBanner: document.getElementById('ui-chest-banner'),
  chestCost: document.getElementById('ui-chest-cost'),
  chestResult: document.getElementById('ui-chest-result'),
  openChestBtn: document.getElementById('btn-open-chest'),
  relicsList: document.getElementById('ui-relics-list'),
  prestigeInfo: document.getElementById('ui-prestige-info'),
  prestigeBtn: document.getElementById('btn-prestige'),

  // World & Bestiary tab
  mapSubtitle: document.getElementById('ui-map-subtitle'),
  mapProgressFill: document.getElementById('ui-map-progress-fill'),
  worldDetail: document.getElementById('ui-world-detail'),
  worldsProgress: document.getElementById('ui-worlds-progress'),
  worldsGrid: document.getElementById('ui-worlds-grid'),
  bestiaryProgress: document.getElementById('ui-bestiary-progress'),
  bestiaryGrid: document.getElementById('ui-bestiary-grid'),

  // Tabs & Notification dots
  navTabs: Array.from(document.querySelectorAll('.nav-tab')),
  tabPanels: {
    tree: document.getElementById('panel-tree'),
    hero: document.getElementById('panel-hero'),
    team: document.getElementById('panel-team'),
    bag: document.getElementById('panel-bag'),
    world: document.getElementById('panel-world'),
  },
  dotTree: document.getElementById('dot-tree'),
  dotHero: document.getElementById('dot-hero'),
  dotTeam: document.getElementById('dot-team'),
  dotBag: document.getElementById('dot-bag'),

  // Top & Mode buttons
  modeToggleBtn: document.getElementById('btn-mode-toggle'),
  exitTaskbarBtn: document.getElementById('btn-exit-taskbar'),
  drawerToggleBtn: document.getElementById('btn-drawer-toggle'),
  rpgDeck: document.getElementById('rpg-deck'),

  musicBtn: document.getElementById('btn-music'),
  soundBtn: document.getElementById('btn-sound'),
  soundOnIcon: document.getElementById('icon-sound-on'),
  soundOffIcon: document.getElementById('icon-sound-off'),
  autoCastBtn: document.getElementById('btn-autocast'),
  fullscreenBtn: document.getElementById('btn-fullscreen'),

  // Viral Share Card Modal
  shareBtn: document.getElementById('btn-share'),
  shareDialog: document.getElementById('dialog-share'),
  shareCanvas: document.getElementById('share-card-canvas'),
  downloadCardBtn: document.getElementById('btn-download-card'),
  nativeShareBtn: document.getElementById('btn-native-share'),
  copyScoreBtn: document.getElementById('btn-copy-score'),
  shareFeedback: document.getElementById('ui-share-feedback'),

  // PWA Install UI
  installAppBtn: document.getElementById('btn-install-app'),
  settingsInstallBtn: document.getElementById('btn-settings-install'),
  installDialog: document.getElementById('dialog-install'),
  installStatus: document.getElementById('ui-install-status'),
  installNativeWrap: document.getElementById('install-native-wrap'),
  installDoneWrap: document.getElementById('install-done-wrap'),
  installIosWrap: document.getElementById('install-ios-wrap'),
  installAndroidWrap: document.getElementById('install-android-wrap'),
  triggerPwaInstallBtn: document.getElementById('btn-trigger-pwa-install'),

  // Settings modal
  settingsBtn: document.getElementById('btn-settings'),
  settingsDialog: document.getElementById('dialog-settings'),
  statBestStage: document.getElementById('stat-best-stage'),
  statKills: document.getElementById('stat-kills'),
  statTotalGifts: document.getElementById('stat-total-gifts'),
  statChests: document.getElementById('stat-chests'),
  statBreaks: document.getElementById('stat-breaks'),
  statSleighs: document.getElementById('stat-sleighs'),
  statBestiary: document.getElementById('stat-bestiary'),
  statPrestiges: document.getElementById('stat-prestiges'),
  saveNowBtn: document.getElementById('btn-save-now'),
  resetSaveBtn: document.getElementById('btn-reset-save'),
  saveFeedback: document.getElementById('ui-save-feedback'),

  multBtns: Array.from(document.querySelectorAll('.mult-btn')),
};

setupModalDialog(ui.shareDialog);
setupModalDialog(ui.installDialog);
setupModalDialog(ui.settingsDialog);

/* --------------------------------------------------------------------------
   Build Upgrade, Companion & Santa Class Cards Dynamically
   -------------------------------------------------------------------------- */

function buildUpgradeCards() {
  ui.heroUpgradesList.innerHTML = '';
  ui.teamUpgradesList.innerHTML = '';

  for (const [id, def] of Object.entries(UPGRADES)) {
    const card = document.createElement('article');
    card.className = 'rpg-row-card';
    card.dataset.upgrade = id;

    const iconMarkup =
      def.iconType === 'img'
        ? `<img src="${def.icon}" alt="" width="40" height="40" loading="lazy">`
        : `<span aria-hidden="true">${def.icon}</span>`;

    const roleMarkup = def.role ? `<span class="rpg-role-pill">${def.role}</span>` : '';

    card.innerHTML = `
      <div class="rpg-row-icon">
        ${iconMarkup}
        <span class="rpg-row-lvl" id="upg-lvl-${id}">Niv. 0</span>
      </div>
      <div class="rpg-row-info">
        <div class="rpg-row-head">
          <h3 class="rpg-row-name">${def.name}</h3>
          ${roleMarkup}
        </div>
        <p class="rpg-row-desc" id="upg-desc-${id}"></p>
      </div>
      <button type="button" class="rpg-3d-btn rpg-3d-btn--emerald rpg-buy-btn" id="btn-buy-${id}" data-buy="${id}">
        <span class="btn-main-txt">Améliorer</span>
        <span class="btn-cost-row">
          <img src="./assets/candy.webp" alt="" width="12" height="16">
          <span id="upg-cost-${id}">0</span>
        </span>
      </button>
    `;

    if (def.category === 'team') {
      ui.teamUpgradesList.appendChild(card);
    } else {
      ui.heroUpgradesList.appendChild(card);
    }
  }
}

buildUpgradeCards();

function renderClassCards() {
  const s = engine.state;
  const unlocked = (s.heroLevel || 1) >= CLASS_UNLOCK_LEVEL;
  const rank = getClassRank(s.heroLevel || 1);
  ui.classStatus.textContent = unlocked
    ? `Rang ${['', 'I', 'II', 'III'][rank]} actif`
    : `Héros Niv. ${s.heroLevel || 1} / ${CLASS_UNLOCK_LEVEL}`;

  ui.classGrid.innerHTML = '';
  for (const clsId of ['paladin', 'archmage', 'tamer']) {
    const def = SANTA_CLASSES[clsId];
    const isSel = s.heroClass === clsId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `class-card ${isSel ? 'is-selected' : ''}`;
    btn.disabled = !unlocked;
    btn.dataset.classId = clsId;
    btn.innerHTML = `
      <img src="./assets/${def.sprite}.webp" alt="${def.name}" width="46" height="46" loading="lazy">
      <strong class="class-card-name">${def.badge} ${def.name}</strong>
      <span class="class-card-desc">${def.desc}</span>
    `;
    ui.classGrid.appendChild(btn);
  }
}

ui.classGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-class-id]');
  if (!btn || btn.disabled) return;
  if (engine.selectHeroClass(btn.dataset.classId)) {
    renderClassCards();
    syncUi();
  }
});

/* --------------------------------------------------------------------------
   Mobile Bottom Tab Navigation (5 Tabs)
   -------------------------------------------------------------------------- */

let activeTab = 'tree';

function setActiveTab(tabId, playSound = false) {
  if (!ui.tabPanels[tabId]) return;
  activeTab = tabId;

  for (const btn of ui.navTabs) {
    const isSel = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', isSel);
    btn.setAttribute('aria-selected', String(isSel));
  }

  for (const [id, panel] of Object.entries(ui.tabPanels)) {
    const show = id === tabId;
    panel.hidden = !show;
    panel.classList.toggle('is-active', show);
  }

  if (tabId === 'tree') {
    renderTreeTab();
  } else if (tabId === 'hero') {
    renderClassCards();
  } else if (tabId === 'bag') {
    engine.unseenRelics = false;
    renderBagTab();
  } else if (tabId === 'world') {
    renderWorldTab();
  }

  if (playSound) audio.playTabSwitch();
  try {
    localStorage.setItem(TAB_KEY, tabId);
  } catch {}
}

for (const btn of ui.navTabs) {
  btn.addEventListener('click', () => setActiveTab(btn.dataset.tab, true));
}

try {
  const savedTab = localStorage.getItem(TAB_KEY);
  if (savedTab && ui.tabPanels[savedTab]) setActiveTab(savedTab, false);
} catch {}

/* --------------------------------------------------------------------------
   Grand Sapin Magique Tab (Gacha Shrine, Loot Comparison & 6 Gear Slots)
   -------------------------------------------------------------------------- */

function renderTreeTab() {
  const s = engine.state;
  const heroLvl = s.heroLevel || 1;
  const xpReq = getHeroXpRequired(heroLvl);
  const xpPct = Math.min(100, ((s.heroXp || 0) / xpReq) * 100);
  const clsDef = SANTA_CLASSES[s.heroClass] || SANTA_CLASSES.novice;

  ui.treeHeroLvl.textContent = `${clsDef.badge} ${engine.getHeroTitle()} · Niv. ${heroLvl}`;
  ui.treeHeroXp.textContent = `${formatNum(s.heroXp || 0)} / ${formatNum(xpReq)} XP`;
  ui.treeXpFill.style.width = `${xpPct.toFixed(1)}%`;

  const treeLvl = s.treeLevel || 1;
  ui.treeLvl.textContent = `Sapin Niv. ${treeLvl}`;
  ui.treeBells.textContent = formatNum(s.bellsCurrency || 0);
  ui.treePullsCount.textContent = `${formatNum(s.totalTreePulls || 0)} tirages`;

  // Drop-rate chips
  const weights = getTreeRarityWeights(treeLvl);
  const totalW = weights.reduce((a, b) => a + b, 0);
  ui.treeRates.innerHTML = RARITIES.map((r, i) => {
    if (weights[i] <= 0) return '';
    const pct = ((weights[i] / totalW) * 100).toFixed(weights[i] < 2 ? 1 : 0);
    return `<span class="rate-chip" style="color:${r.color}">${r.label} ${pct}%</span>`;
  }).join('');

  ui.pullTreeBtn.disabled = !engine.canPullMagicTree();
  const bellsAvail = Math.floor(s.bellsCurrency || 0);
  ui.pullAllTreeBtn.disabled = bellsAvail < 1 && !s.pendingGear;
  ui.treeAllCost.textContent = `${Math.min(200, bellsAvail)} 🔔`;
  ui.autoTreeBtn.setAttribute('aria-pressed', String(Boolean(s.autoTree)));
  ui.autoRecycleBtn.setAttribute('aria-pressed', String(Boolean(s.autoRecycle)));

  if (treeLvl >= TREE_MAX_LEVEL) {
    ui.upgradeTreeBtn.disabled = true;
    ui.treeUpgLabel.textContent = 'Sapin MAX';
    ui.treeUpgCost.textContent = 'Niv. 15';
  } else {
    const upgCost = engine.getMagicTreeUpgradeCost();
    ui.upgradeTreeBtn.disabled = s.candy < upgCost;
    ui.treeUpgLabel.textContent = `Sapin Niv.${treeLvl + 1}`;
    ui.treeUpgCost.textContent = formatNum(upgCost);
  }

  // Pending Loot Comparison Card
  const pending = s.pendingGear;
  if (pending) {
    const slotDef = GEAR_SLOTS[pending.slotKey];
    const current = s.gear[pending.slotKey];
    ui.lootCompare.hidden = false;

    const delta = pending.cpDelta || 0;
    ui.compareDelta.textContent = delta >= 0 ? `▲ +${formatNum(delta)} ⚡` : `▼ ${formatNum(delta)} ⚡`;
    ui.compareDelta.classList.toggle('is-down', delta < 0);

    if (current) {
      ui.compareOld.style.borderColor = current.rarityColor;
      ui.compareOld.innerHTML = `
        <img src="./assets/${slotDef.sprite}.webp" alt="" width="34" height="34">
        <div class="loot-col-meta">
          <span class="loot-col-tag">Équipé · ${current.rarityLabel}</span>
          <strong class="loot-col-name">${current.name}</strong>
          <span class="loot-col-stat">+${Math.round(current.bonus * 100)}% ${slotDef.statLabel}</span>
        </div>
      `;
    } else {
      ui.compareOld.style.borderColor = 'rgba(255,255,255,0.12)';
      ui.compareOld.innerHTML = `
        <img src="./assets/${slotDef.sprite}.webp" alt="" width="34" height="34" style="opacity:0.3">
        <div class="loot-col-meta">
          <span class="loot-col-tag">${slotDef.label}</span>
          <strong class="loot-col-name" style="color:var(--text-muted)">Emplacement vide</strong>
          <span class="loot-col-stat">+0% ${slotDef.statLabel}</span>
        </div>
      `;
    }

    ui.compareNew.style.borderColor = pending.rarityColor;
    ui.compareNew.innerHTML = `
      <img src="./assets/${slotDef.sprite}.webp" alt="" width="34" height="34">
      <div class="loot-col-meta">
        <span class="loot-col-tag" style="color:${pending.rarityColor}">Nouveau · ${pending.rarityLabel}</span>
        <strong class="loot-col-name">${pending.name}</strong>
        <span class="loot-col-stat">+${Math.round(pending.bonus * 100)}% ${slotDef.statLabel}</span>
      </div>
    `;
  } else {
    ui.lootCompare.hidden = true;
  }

  // 6 Pixel-Art Gear Slots
  ui.gearGrid.innerHTML = '';
  for (const [slotKey, def] of Object.entries(GEAR_SLOTS)) {
    const item = s.gear[slotKey];
    const card = document.createElement('div');
    card.className = 'gear-card gear-card--v4';
    if (item) {
      card.style.borderColor = item.rarityColor;
      card.innerHTML = `
        <img src="./assets/${def.sprite}.webp" alt="${def.label}" width="34" height="34" class="gear-card-icon" loading="lazy">
        <div class="gear-card-meta">
          <div class="gear-card-top">
            <span class="gear-slot-label">${def.label}</span>
            <span class="gear-rarity" style="color:${item.rarityColor}">${item.rarityLabel}</span>
          </div>
          <strong class="gear-item-name">${item.name}</strong>
          <span class="gear-item-bonus">+${Math.round(item.bonus * 100)}% ${def.statLabel}</span>
        </div>
      `;
    } else {
      card.innerHTML = `
        <img src="./assets/${def.sprite}.webp" alt="${def.label}" width="34" height="34" class="gear-card-icon is-empty" loading="lazy">
        <div class="gear-card-meta">
          <div class="gear-card-top">
            <span class="gear-slot-label">${def.label}</span>
            <span class="gear-rarity" style="color:var(--text-muted)">Vide</span>
          </div>
          <strong class="gear-item-name" style="color:var(--text-muted)">Secouez le Sapin</strong>
          <span class="gear-item-bonus" style="color:var(--text-muted)">+0% ${def.statLabel}</span>
        </div>
      `;
    }
    ui.gearGrid.appendChild(card);
  }
}

ui.pullTreeBtn.addEventListener('click', () => {
  if (engine.pullMagicTree(false)) {
    ui.treeShrine.classList.remove('is-shaking');
    void ui.treeShrine.offsetWidth;
    ui.treeShrine.classList.add('is-shaking');
    renderTreeTab();
    syncUi();
  }
});

ui.pullAllTreeBtn.addEventListener('click', () => {
  if (engine.pullAndAutoRecycleAll()) {
    ui.treeShrine.classList.remove('is-shaking');
    void ui.treeShrine.offsetWidth;
    ui.treeShrine.classList.add('is-shaking');
    renderTreeTab();
    syncUi();
  }
});

ui.autoTreeBtn.addEventListener('click', () => {
  engine.state.autoTree = !engine.state.autoTree;
  engine.save();
  renderTreeTab();
});

ui.autoRecycleBtn.addEventListener('click', () => {
  engine.state.autoRecycle = !engine.state.autoRecycle;
  if (engine.state.autoRecycle && engine.state.pendingGear) {
    const cur = engine.state.gear[engine.state.pendingGear.slotKey];
    if (cur && (engine.state.pendingGear.cpDelta || 0) <= 0) {
      engine.recyclePendingGear();
    }
  }
  engine.save();
  renderTreeTab();
  syncUi();
});

ui.upgradeTreeBtn.addEventListener('click', () => {
  if (engine.upgradeMagicTree()) {
    renderTreeTab();
    syncUi();
  }
});

ui.equipGearBtn.addEventListener('click', () => {
  if (engine.equipPendingGear()) {
    renderTreeTab();
    syncUi();
  }
});

ui.recycleGearBtn.addEventListener('click', () => {
  if (engine.recyclePendingGear()) {
    renderTreeTab();
    syncUi();
  }
});

/* --------------------------------------------------------------------------
   Bag Tab (Pinata Raid Express, Chests, Prestige, 12 Relics)
   -------------------------------------------------------------------------- */

function renderBagTab() {
  // Pinata Raid Express status
  const canRaid = engine.canStartPinataRaid();
  ui.raidBanner.classList.toggle('is-ready', canRaid);
  ui.startRaidBtn.disabled = !canRaid;
  if (engine.raidActive) {
    ui.raidBtnTxt.textContent = 'En cours !';
    ui.raidBtnSub.textContent = `⏱️ ${Math.ceil(engine.raidTimer)}s`;
  } else if ((engine.state.raidCooldown || 0) > 0) {
    ui.raidBtnTxt.textContent = 'Recharge';
    ui.raidBtnSub.textContent = `${Math.ceil(engine.state.raidCooldown)}s`;
  } else {
    ui.raidBtnTxt.textContent = 'Lancer';
    ui.raidBtnSub.textContent = '18s Rush';
  }

  const canChest = engine.canOpenGiftChest();
  ui.chestBanner.classList.toggle('is-ready', canChest);
  ui.openChestBtn.disabled = !canChest;
  ui.chestCost.textContent = `${engine.state.giftsDelivered}/${CHEST_GIFT_COST}`;

  if (engine.lastChestResult) {
    const res = engine.lastChestResult;
    ui.chestResult.hidden = false;
    if (res.upgraded) {
      ui.chestResult.style.color = res.item.rarityColor;
      ui.chestResult.textContent = `✨ Dernier coffre : ${res.slotDef.emoji} ${res.item.name} (${res.item.rarityLabel}) +3 🔔`;
    } else {
      ui.chestResult.style.color = '#ffd984';
      ui.chestResult.textContent = `♻️ Doublon recyclé → +${formatNum(res.salvageCandy)} 🍬 & +3 🔔`;
    }
  } else {
    ui.chestResult.hidden = true;
  }

  // Prestige
  const pending = engine.getPendingPrestigeStars();
  const currentStars = engine.state.stars;
  ui.prestigeInfo.innerHTML = `Étoiles : <strong>${currentStars} ★</strong> (Bonus +${currentStars * 25}%)`;
  ui.prestigeBtn.disabled = pending <= 0 || engine.raidActive;
  ui.prestigeBtn.textContent = pending > 0 ? `Prestige (+${pending} ★)` : 'Niv. 5 requis';

  // 12 Relics
  ui.relicsList.innerHTML = '';
  for (const r of RELICS) {
    const unlocked = engine.state.unlockedRelics.includes(r.id);
    const li = document.createElement('li');
    li.className = `relic-item ${unlocked ? 'is-unlocked' : 'is-locked'}`;
    li.innerHTML = `
      <span class="relic-emoji" aria-hidden="true">${unlocked ? r.emoji : '🔒'}</span>
      <div class="relic-text">
        <span class="relic-name">${r.name}</span>
        <span class="relic-bonus">${r.bonusText}</span>
        <span class="relic-req">${unlocked ? 'Débloquée' : r.reqText}</span>
      </div>
    `;
    ui.relicsList.appendChild(li);
  }
}

ui.startRaidBtn.addEventListener('click', () => {
  if (engine.startPinataRaid()) {
    renderBagTab();
    syncUi();
  }
});

ui.openChestBtn.addEventListener('click', () => {
  const res = engine.openGiftChest();
  if (res) {
    renderBagTab();
    syncUi();
  }
});

ui.prestigeBtn.addEventListener('click', () => {
  if (engine.doPrestige()) {
    renderBagTab();
    syncUi();
  }
});

/* --------------------------------------------------------------------------
   Interactive Adventure Map (18 Worlds / 4 Chapters) & Bestiary (40 Creatures)
   -------------------------------------------------------------------------- */

let lastWorldRenderSig = '';
let selectedMapIdx = null;

function renderWorldDetailCard(idx) {
  const b = BIOMES[idx] || BIOMES[0];
  const tour = getTourNumber(engine.state.stage);
  const currentBiomeIdx = (Math.max(1, engine.state.stage) - 1) % BIOMES.length;
  const stageNum = (tour - 1) * BIOMES.length + idx + 1;
  const targetStage = Math.min(engine.state.bestStage, idx + 1);
  const isUnlocked = engine.state.bestStage >= idx + 1;
  const isCleared = engine.state.bestStage > idx + 1;
  const isCurrent = idx === currentBiomeIdx;
  const bossDef = ENEMY_TYPES[b.boss];
  const mobsText = b.enemies.map((k) => ENEMY_TYPES[k]?.name || k).join(' · ');

  let actionHtml = '';
  if (isCurrent) {
    actionHtml = `<span class="map-detail-status is-here">📍 Position actuelle</span>`;
  } else if (isUnlocked) {
    actionHtml = `<button type="button" class="rpg-3d-btn rpg-3d-btn--gold map-travel-btn" data-travel-stage="${targetStage}">🧭 Voyager (Niv. ${targetStage})</button>`;
  } else {
    actionHtml = `<span class="map-detail-status is-locked">🔒 Débloqué au Niv. ${idx + 1}</span>`;
  }

  ui.worldDetail.innerHTML = `
    <img src="./assets/${b.bgKey}.webp" alt="" class="map-detail-bg" loading="lazy">
    <div class="map-detail-scrim"></div>
    <div class="map-detail-body">
      <div class="map-detail-top">
        <span class="map-detail-badge">${b.badge} Monde ${idx + 1} / ${BIOMES.length}${isCleared ? ' · ★ Vaincu' : ''}</span>
        ${actionHtml}
      </div>
      <div class="map-detail-main">
        <div class="map-detail-copy">
          <h4 class="map-detail-name">${b.name}</h4>
          <p class="map-detail-boss">👑 Boss : <strong>${isUnlocked ? bossDef.name : '???'}</strong></p>
          <p class="map-detail-mobs">${isUnlocked ? mobsText : 'Vainquez le monde précédent pour explorer cette zone.'}</p>
        </div>
        <div class="map-detail-boss-thumb ${isUnlocked ? '' : 'is-locked'}">
          <img src="./assets/${bossDef.sprite}.webp" alt="${isUnlocked ? bossDef.name : 'Boss mystère'}" width="54" height="54" loading="lazy">
        </div>
      </div>
    </div>
  `;
}

function renderWorldTab() {
  const best = engine.state.bestStage;
  const tour = getTourNumber(engine.state.stage);
  const currentBiomeIdx = (Math.max(1, engine.state.stage) - 1) % BIOMES.length;
  if (selectedMapIdx === null) selectedMapIdx = currentBiomeIdx;
  const discovered = engine.state.discoveredEnemies || [];
  const sig = `${engine.state.stage}|${best}|${discovered.length}|${selectedMapIdx}`;
  if (sig === lastWorldRenderSig && ui.worldsGrid.children.length > 0) return;
  lastWorldRenderSig = sig;

  const unlockedBiomes = Math.min(BIOMES.length, best);
  const pct = Math.min(100, (unlockedBiomes / BIOMES.length) * 100);
  ui.worldsProgress.textContent = `${unlockedBiomes} / ${BIOMES.length}`;
  ui.mapProgressFill.style.width = `${pct.toFixed(1)}%`;
  const curChap = WORLD_CHAPTERS.find((c) => currentBiomeIdx >= c.range[0] && currentBiomeIdx < c.range[1]) || WORLD_CHAPTERS[0];
  ui.mapSubtitle.textContent = `${curChap.title} · Monde ${currentBiomeIdx + 1}/${BIOMES.length}${tour > 1 ? ` · Tour ${tour}` : ''}`;

  renderWorldDetailCard(selectedMapIdx);

  // Winding S-curve offsets: left, center, right, center...
  const zigOffsets = [16, 50, 84, 50];
  ui.worldsGrid.innerHTML = '';

  for (const chap of WORLD_CHAPTERS) {
    const section = document.createElement('section');
    section.className = 'map-chapter';
    section.style.setProperty('--chap-color', chap.color);

    const head = document.createElement('div');
    head.className = 'map-chapter-head';
    head.innerHTML = `<span>${chap.title}</span><span>Mondes ${chap.range[0] + 1}–${chap.range[1]}</span>`;
    section.appendChild(head);

    const trail = document.createElement('div');
    trail.className = 'map-trail';

    for (let idx = chap.range[0]; idx < chap.range[1]; idx++) {
      const b = BIOMES[idx];
      if (!b) continue;
      const stageNum = idx + 1;
      const isUnlocked = best >= stageNum;
      const isCleared = best > stageNum;
      const isCurrent = idx === currentBiomeIdx;
      const isSelected = idx === selectedMapIdx;
      const xPos = zigOffsets[idx % zigOffsets.length];

      const row = document.createElement('div');
      row.className = 'map-node-row';
      row.style.setProperty('--node-x', `${xPos}%`);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-node ${isCurrent ? 'is-current' : ''} ${isCleared ? 'is-cleared' : ''} ${!isUnlocked ? 'is-locked' : ''} ${isSelected ? 'is-selected' : ''}`;
      btn.dataset.mapIdx = String(idx);
      btn.innerHTML = `
        <div class="map-node-disc">
          <img src="./assets/${b.bgKey}.webp" alt="" class="map-node-art" loading="lazy">
          <span class="map-node-num">${isUnlocked ? b.badge : '🔒'}</span>
          ${isCurrent ? '<img src="./assets/hero_portrait.webp" alt="Père Noël ici" class="map-santa-pin">' : ''}
          ${isCleared && !isCurrent ? '<span class="map-star-pin" aria-hidden="true">★</span>' : ''}
        </div>
        <div class="map-node-label">
          <span class="map-node-stage">Niv. ${stageNum}</span>
          <strong class="map-node-name">${b.shortName}</strong>
        </div>
      `;
      row.appendChild(btn);
      trail.appendChild(row);
    }

    section.appendChild(trail);
    ui.worldsGrid.appendChild(section);
  }

  const enemyEntries = Object.entries(ENEMY_TYPES);
  ui.bestiaryProgress.textContent = `${discovered.length} / ${enemyEntries.length}`;
  ui.bestiaryGrid.innerHTML = '';

  for (const [key, def] of enemyEntries) {
    const seen = discovered.includes(key);
    const card = document.createElement('article');
    card.className = `bestiary-card ${def.isBoss || def.isRaid ? 'is-boss' : ''} ${!seen ? 'is-locked' : ''}`;
    const tag = def.isRaid ? '🎊 Raid' : def.isBoss ? '👑 Boss' : 'Ennemi';
    card.innerHTML = `
      <div class="bestiary-sprite-wrap">
        <img src="./assets/${def.sprite}.webp" alt="${seen ? def.name : 'Ennemi inconnu'}" loading="lazy">
      </div>
      <strong class="bestiary-name">${seen ? def.name : '???'}</strong>
      <span class="bestiary-tag">${tag}</span>
    `;
    ui.bestiaryGrid.appendChild(card);
  }
}

ui.worldsGrid.addEventListener('click', (e) => {
  const node = e.target.closest('[data-map-idx]');
  if (!node) return;
  selectedMapIdx = Number(node.dataset.mapIdx);
  lastWorldRenderSig = '';
  renderWorldTab();
});

ui.worldDetail.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-travel-stage]');
  if (!btn) return;
  const stageNum = Number(btn.dataset.travelStage);
  if (engine.travelToWorld(stageNum)) {
    lastWorldRenderSig = '';
    renderWorldTab();
    syncUi();
  }
});

/* --------------------------------------------------------------------------
   Viral Collector Trading Card Modal (PNG Download / Web Share / Copy)
   -------------------------------------------------------------------------- */

ui.shareBtn.addEventListener('click', () => {
  renderShareCard(ui.shareCanvas, engine, renderer.images);
  ui.shareFeedback.textContent = '';
  ui.shareDialog.showModal();
});

ui.downloadCardBtn.addEventListener('click', () => {
  renderShareCard(ui.shareCanvas, engine, renderer.images);
  const link = document.createElement('a');
  link.download = `santidle-carte-niv${engine.state.bestStage}.png`;
  link.href = ui.shareCanvas.toDataURL('image/png');
  link.click();
  ui.shareFeedback.textContent = '✅ Carte PNG téléchargée !';
});

ui.nativeShareBtn.addEventListener('click', async () => {
  renderShareCard(ui.shareCanvas, engine, renderer.images);
  const text = buildShareSummaryText(engine);
  try {
    const blob = await new Promise((r) => ui.shareCanvas.toBlob(r, 'image/png'));
    const file = blob ? new File([blob], 'santidle-carte.png', { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: 'Ma Carte Santidle', text, files: [file] });
      ui.shareFeedback.textContent = '✨ Carte partagée !';
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: 'Santidle — RPG de Noël', text, url: 'https://soleanos.github.io/Santidle/' });
      ui.shareFeedback.textContent = '✨ Lien partagé !';
      return;
    }
  } catch {}
  try {
    await navigator.clipboard.writeText(text);
    ui.shareFeedback.textContent = '📋 Résumé copié dans le presse-papiers !';
  } catch {
    ui.shareFeedback.textContent = 'Téléchargez le PNG ci-dessus pour le partager !';
  }
});

ui.copyScoreBtn.addEventListener('click', async () => {
  const text = buildShareSummaryText(engine);
  try {
    await navigator.clipboard.writeText(text);
    ui.shareFeedback.textContent = '📋 Score & lien copiés !';
  } catch {
    ui.shareFeedback.textContent = text;
  }
});

/* --------------------------------------------------------------------------
   Installable PWA Controller (Android Native Prompt + iOS Guide + SW)
   -------------------------------------------------------------------------- */

let deferredInstallPrompt = null;

function isStandalonePwa() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function updateInstallUi() {
  const installed = isStandalonePwa();
  const ios = isIosDevice();

  // Hide floating top install button once user is inside the installed app
  ui.installAppBtn.hidden = installed;

  ui.installDoneWrap.hidden = !installed;
  ui.installNativeWrap.hidden = installed || !deferredInstallPrompt;

  if (installed) {
    ui.installStatus.textContent = '✅ Installée sur votre téléphone (mode hors-ligne actif)';
    ui.installIosWrap.hidden = true;
    ui.installAndroidWrap.hidden = true;
  } else if (deferredInstallPrompt) {
    ui.installStatus.textContent = '⚡ Installation directe disponible en 1 clic !';
    ui.installIosWrap.hidden = !ios;
    ui.installAndroidWrap.hidden = true;
  } else if (ios) {
    ui.installStatus.textContent = '🍎 Ajoutez Santidle à votre écran d’accueil via Safari';
    ui.installIosWrap.hidden = false;
    ui.installAndroidWrap.hidden = true;
  } else {
    ui.installStatus.textContent = '📱 Installez Santidle comme une vraie appli mobile';
    ui.installIosWrap.hidden = false;
    ui.installAndroidWrap.hidden = false;
  }
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  updateInstallUi();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  updateInstallUi();
  engine.showToast('📲 Santidle a été installé sur votre téléphone !');
});

async function triggerNativeInstallOrModal() {
  if (deferredInstallPrompt) {
    try {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        deferredInstallPrompt = null;
        closeDialogSmoothly(ui.installDialog);
      }
      updateInstallUi();
      return;
    } catch {}
  }
  updateInstallUi();
  ui.installDialog.showModal();
}

ui.installAppBtn.addEventListener('click', () => {
  updateInstallUi();
  ui.installDialog.showModal();
});

ui.settingsInstallBtn.addEventListener('click', async () => {
  await closeDialogSmoothly(ui.settingsDialog);
  updateInstallUi();
  ui.installDialog.showModal();
});

ui.triggerPwaInstallBtn.addEventListener('click', triggerNativeInstallOrModal);

// Register Service Worker for offline mobile app support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

updateInstallUi();

/* --------------------------------------------------------------------------
   Desktop Taskbar Mode, Audio, AutoCast, Fullscreen & Controls
   -------------------------------------------------------------------------- */

function setUiMode(mode) {
  const isTaskbar = mode === 'taskbar';
  document.body.dataset.mode = isTaskbar ? 'taskbar' : 'standard';
  if (ui.modeToggleBtn) {
    ui.modeToggleBtn.setAttribute('aria-pressed', String(isTaskbar));
  }
  if (!isTaskbar) {
    ui.rpgDeck.classList.remove('is-open');
    ui.drawerToggleBtn.setAttribute('aria-expanded', 'false');
  }
  try {
    localStorage.setItem(MODE_KEY, isTaskbar ? 'taskbar' : 'standard');
  } catch {}
  requestAnimationFrame(() => renderer.resize());
}

try {
  if (localStorage.getItem(MODE_KEY) === 'taskbar') setUiMode('taskbar');
} catch {}

ui.modeToggleBtn?.addEventListener('click', () => {
  setUiMode(document.body.dataset.mode === 'taskbar' ? 'standard' : 'taskbar');
});

ui.exitTaskbarBtn?.addEventListener('click', () => setUiMode('standard'));

ui.drawerToggleBtn?.addEventListener('click', () => {
  const open = ui.rpgDeck.classList.toggle('is-open');
  ui.drawerToggleBtn.setAttribute('aria-expanded', String(open));
});

function syncAudioButtons() {
  ui.soundBtn.setAttribute('aria-pressed', String(audio.enabled));
  ui.soundOnIcon.hidden = !audio.enabled;
  ui.soundOffIcon.hidden = audio.enabled;
  ui.musicBtn.setAttribute('aria-pressed', String(audio.enabled && audio.musicEnabled));
}

ui.soundBtn.addEventListener('click', () => {
  audio.setEnabled(!audio.enabled);
  syncAudioButtons();
});

ui.musicBtn.addEventListener('click', () => {
  if (!audio.enabled) {
    audio.setEnabled(true);
    audio.setMusicEnabled(true);
  } else {
    audio.setMusicEnabled(!audio.musicEnabled);
  }
  syncAudioButtons();
});

function syncAutoCastButton() {
  ui.autoCastBtn.setAttribute('aria-pressed', String(Boolean(engine.state.autoCast)));
}
syncAutoCastButton();
syncAudioButtons();

ui.autoCastBtn.addEventListener('click', () => {
  engine.state.autoCast = !engine.state.autoCast;
  syncAutoCastButton();
  engine.save();
});

/* Fullscreen toggle inside Options */
function syncFullscreenButton() {
  const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  ui.fullscreenBtn.setAttribute('aria-pressed', String(active));
  ui.fullscreenBtn.textContent = active ? '✕ Quitter plein écran' : '⛶ Plein écran';
}

ui.fullscreenBtn.addEventListener('click', async () => {
  const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  try {
    if (!isFs) {
      const root = document.documentElement;
      if (root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      } else {
        engine.showToast('📱 Installez Santidle sur votre écran d’accueil pour le vrai plein écran !');
        return;
      }
    } else if (document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      await document.webkitExitFullscreen();
    }
  } catch {
    engine.showToast('📱 Installez Santidle pour jouer en plein écran !');
  } finally {
    syncFullscreenButton();
    requestAnimationFrame(() => renderer.resize());
  }
});

document.addEventListener('fullscreenchange', () => {
  syncFullscreenButton();
  requestAnimationFrame(() => renderer.resize());
});

window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    renderer.resize();
    renderer.resizeSnow();
  }, 160);
});

syncFullscreenButton();

/* Canvas Tap / Keyboard Controls */
let hasClickedCanvas = false;
function fireClickThrow(normX = 0.68, normY = 0.6) {
  if (!hasClickedCanvas) {
    hasClickedCanvas = true;
    ui.canvasHint.classList.add('is-hidden');
  }
  engine.handleCanvasClick(normX, normY);
}

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
  const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
  fireClickThrow(nx, ny);
});

window.addEventListener('keydown', (e) => {
  if (ui.shareDialog.open || ui.installDialog.open || ui.settingsDialog.open) return;
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (e.code === 'Space') {
    e.preventDefault();
    fireClickThrow();
  } else if (e.key === '1') {
    engine.triggerSkill('giftRain');
  } else if (e.key === '2') {
    engine.triggerSkill('hotCocoa');
  } else if (e.key === '3') {
    engine.triggerSkill('rudolphTurbo');
  } else if (e.key === '4') {
    engine.triggerSkill('frostShield');
  } else if (e.key.toLowerCase() === 't') {
    setUiMode(document.body.dataset.mode === 'taskbar' ? 'standard' : 'taskbar');
  }
});

/* Quest Claim */
ui.questBtn.addEventListener('click', () => {
  if (engine.claimCurrentQuest()) {
    if (activeTab === 'tree') renderTreeTab();
    if (activeTab === 'bag') renderBagTab();
    syncUi();
  }
});

/* Buy Multiplier Sync across Hero & Team toolbars */
for (const btn of ui.multBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.mult;
    engine.buyMult = val === 'max' ? 'max' : Number(val);
    for (const b of ui.multBtns) {
      b.classList.toggle('is-selected', b.dataset.mult === val);
    }
    syncUi();
  });
}

function handleUpgradeClick(e) {
  const btn = e.target.closest('[data-buy]');
  if (!btn || btn.disabled) return;
  engine.buyUpgrade(btn.dataset.buy);
  syncUi();
}

ui.heroUpgradesList.addEventListener('click', handleUpgradeClick);
ui.teamUpgradesList.addEventListener('click', handleUpgradeClick);

document.querySelector('.skills-row').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-skill]');
  if (!btn || btn.disabled) return;
  engine.triggerSkill(btn.dataset.skill);
  syncUi();
});

ui.retryBossBtn.addEventListener('click', () => {
  engine.challengeBossNow();
  syncUi();
});

/* --------------------------------------------------------------------------
   Settings Modal
   -------------------------------------------------------------------------- */

let resetArmed = false;
let resetTimer = null;

function renderSettingsDialog() {
  ui.statBestStage.textContent = String(engine.state.bestStage);
  ui.statKills.textContent = formatNum(engine.state.totalKills);
  ui.statTotalGifts.textContent = formatNum(engine.state.totalGiftsDelivered);
  ui.statChests.textContent = formatNum(engine.state.totalTreePulls || 0);
  ui.statBreaks.textContent = formatNum(engine.state.bossesBroken || 0);
  ui.statSleighs.textContent = formatNum(engine.state.sleighsCaught || 0);
  ui.statBestiary.textContent = `${(engine.state.discoveredEnemies || []).length} / ${Object.keys(ENEMY_TYPES).length}`;
  ui.statPrestiges.textContent = String(engine.state.prestiges);
  ui.saveFeedback.textContent = '';
  resetArmed = false;
  ui.resetSaveBtn.textContent = 'Réinitialiser la partie';
}

ui.settingsBtn.addEventListener('click', () => {
  renderSettingsDialog();
  ui.settingsDialog.showModal();
});

ui.saveNowBtn.addEventListener('click', () => {
  engine.save();
  ui.saveFeedback.textContent = 'Sauvegarde enregistrée !';
});

ui.resetSaveBtn.addEventListener('click', () => {
  if (!resetArmed) {
    resetArmed = true;
    ui.resetSaveBtn.textContent = 'Confirmer la réinitialisation ?';
    ui.saveFeedback.textContent = 'Touchez à nouveau pour repartir du Niveau 1.';
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      resetArmed = false;
      ui.resetSaveBtn.textContent = 'Réinitialiser la partie';
    }, 4500);
    return;
  }
  clearTimeout(resetTimer);
  resetArmed = false;
  engine.resetSave();
  lastWorldRenderSig = '';
  lastTreeSig = '';
  lastBagSig = '';
  renderSettingsDialog();
  renderTreeTab();
  renderClassCards();
  renderBagTab();
  renderWorldTab();
  syncAutoCastButton();
  syncUi();
  closeDialogSmoothly(ui.settingsDialog);
});

/* --------------------------------------------------------------------------
   HUD Synchronization (~10 Hz)
   -------------------------------------------------------------------------- */

let lastTreeSig = '';
let lastClassSig = '';
let lastBagSig = '';

function syncUi() {
  const s = engine.state;
  const st = engine.stats;
  const biome = getBiomeForStage(s.stage);
  const tour = getTourNumber(s.stage);

  ui.heroFrame.classList.toggle('is-fever', engine.feverActive > 0);

  if (ui.heroTitle) {
    ui.heroTitle.textContent = `${engine.getHeroTitle()} · Niv.${s.heroLevel || 1}`;
  }
  ui.cp.textContent = formatNum(st.combatPower);
  ui.gifts.textContent = formatNum(s.giftsDelivered);
  ui.bells.textContent = formatNum(s.bellsCurrency || 0);
  ui.candy.textContent = formatNum(s.candy);
  ui.chipStars.hidden = s.stars <= 0;
  ui.stars.textContent = `${s.stars}`;

  ui.stageNum.textContent = engine.raidActive
    ? '🎊 RAID'
    : tour > 1
      ? `Niv. ${s.stage} · T${tour}`
      : `Niv. ${s.stage}`;
  ui.biomeName.textContent = engine.raidActive ? 'Roi Coffre-Pinata' : biome.name;
  ui.retryBossBtn.hidden = !s.farmingStage || engine.raidActive;

  const activeStep = engine.phase === 'approach_house' || engine.phase === 'delivering' ? 5 : s.encounterIndex;
  for (let i = 0; i < ui.routeNodes.length; i++) {
    const node = ui.routeNodes[i];
    node.classList.toggle('is-done', !s.farmingStage && i < activeStep);
    node.classList.toggle('is-active', i === activeStep);
  }

  // Hero HP
  const hpPct = Math.max(0, Math.min(100, (s.hp / st.maxHp) * 100));
  ui.hpText.textContent = `${formatNum(Math.ceil(s.hp))} / ${formatNum(st.maxHp)}`;
  ui.hpFill.style.width = `${hpPct.toFixed(1)}%`;
  ui.hpFill.classList.toggle('is-low', hpPct < 30);
  ui.hpBarWrap.setAttribute('aria-valuemax', String(st.maxHp));
  ui.hpBarWrap.setAttribute('aria-valuenow', String(Math.ceil(s.hp)));

  // Fever
  const feverPct = Math.max(0, Math.min(100, engine.fever));
  ui.feverFill.style.width = `${feverPct.toFixed(1)}%`;
  ui.feverFill.classList.toggle('is-active', engine.feverActive > 0);
  ui.feverBarWrap.setAttribute('aria-valuenow', String(Math.round(feverPct)));
  if (engine.feverActive > 0) {
    ui.feverLabel.textContent = '🔥 Féerie !';
    ui.feverText.textContent = `${Math.ceil(engine.feverActive)}s`;
  } else {
    ui.feverLabel.textContent = '✨ Féerie';
    ui.feverText.textContent = `${Math.floor(feverPct)}%`;
  }

  // Stats pills
  ui.statAtk.textContent = formatNum(st.atk);
  ui.statSpd.textContent = `${st.attackSpeed.toFixed(1)}/s`;
  ui.statCrit.textContent = `${Math.round(st.critChance * 100)}%`;
  ui.statDps.textContent = formatNum(st.totalDps);
  ui.teamDps.textContent = `${formatNum(st.reindeerDps + st.elfDps + st.bearDps)} DPS`;
  ui.teamArmor.textContent = `${Math.round(st.bearArmor * 100)}%`;

  // Quest Strip
  const q = engine.getCurrentQuest();
  ui.questNum.textContent = `Quête #${q.number}`;
  ui.questText.textContent = q.text;
  ui.questProg.textContent = `${formatNum(q.current)}/${formatNum(q.target)}`;
  ui.questBtn.classList.toggle('is-ready', q.completed);
  ui.questReward.textContent = q.completed
    ? '🎁 RÉCLAMER !'
    : `+${formatNum(q.rewardCandy)} 🍬 +${q.rewardBells || 2} 🔔`;

  // Live Random North Pole Event Banner
  const ev = engine.activeEvent;
  if (ev && ui.eventPill) {
    ui.eventPill.hidden = false;
    ui.eventPill.style.borderColor = ev.color;
    ui.eventEmoji.textContent = ev.emoji;
    ui.eventName.textContent = ev.name;
    ui.eventDesc.textContent = ev.desc;
    ui.eventTimer.textContent = `${Math.ceil(ev.remaining)}s`;
  } else if (ui.eventPill) {
    ui.eventPill.hidden = true;
  }

  // Toast
  if (engine.toastTimer > 0 && engine.toastMessage) {
    ui.toast.hidden = false;
    ui.toast.textContent = engine.toastMessage;
  } else {
    ui.toast.hidden = true;
  }

  // 4 Skills
  for (const [id, def] of Object.entries(SKILLS)) {
    const sk = s.skills[id];
    const btn = document.querySelector(`[data-skill="${id}"]`);
    const descEl = document.getElementById(`skill-cd-${id}`);
    const maskEl = document.getElementById(`skill-mask-${id}`);
    if (!btn || !descEl || !maskEl) continue;

    const cdMax = def.cooldown * (1 - st.cdr);
    const ratio = sk.cd > 0 ? Math.min(1, sk.cd / cdMax) : 0;
    btn.disabled = sk.cd > 0;
    btn.classList.toggle('is-active-buff', sk.active > 0);
    maskEl.style.transform = `scaleY(${ratio.toFixed(3)})`;

    if (sk.active > 0) {
      descEl.textContent = `${Math.ceil(sk.active)}s`;
    } else if (sk.cd > 0) {
      descEl.textContent = `${Math.ceil(sk.cd)}s`;
    } else {
      descEl.textContent = 'Prêt';
    }
  }

  // Upgrades (Hero + Team)
  for (const [id, def] of Object.entries(UPGRADES)) {
    const lvl = s.upgrades[id] || 0;
    const card = document.querySelector(`.rpg-row-card[data-upgrade="${id}"]`);
    const lvlEl = document.getElementById(`upg-lvl-${id}`);
    const descEl = document.getElementById(`upg-desc-${id}`);
    const costEl = document.getElementById(`upg-cost-${id}`);
    const btn = document.getElementById(`btn-buy-${id}`);
    if (!card || !btn) continue;

    let qty = 1;
    let cost = 0;
    let canAfford = false;

    if (engine.buyMult === 'max') {
      const res = engine.getMaxAffordable(id);
      qty = res.count;
      cost = res.cost;
      canAfford = res.canAfford;
    } else {
      qty = engine.buyMult;
      cost = engine.getUpgradeCost(id, qty);
      canAfford = s.candy >= cost;
    }

    lvlEl.textContent = lvl > 0 ? `Niv.${lvl}` : 'Nouveau';
    descEl.textContent = def.desc(lvl);
    costEl.textContent = formatNum(cost);

    const isCompanion = def.category === 'team';
    const actionLabel =
      isCompanion && lvl === 0
        ? 'Recruter'
        : qty > 1
          ? `+${qty} Niv.`
          : 'Améliorer';
    btn.querySelector('.btn-main-txt').textContent = actionLabel;
    btn.disabled = !canAfford;
    card.classList.toggle('is-affordable', canAfford);
  }

  // Bottom Nav Notification Dots
  const treeAlert = engine.canPullMagicTree() || Boolean(s.pendingGear) || engine.canUpgradeMagicTree();
  ui.dotTree.hidden = !treeAlert;
  const classReady = (s.heroLevel || 1) >= CLASS_UNLOCK_LEVEL && s.heroClass === 'novice';
  ui.dotHero.hidden = !(engine.hasAffordableInCategory('hero') || classReady);
  ui.dotTeam.hidden = !engine.hasAffordableInCategory('team');
  const bagAlert =
    engine.canStartPinataRaid() ||
    engine.canOpenGiftChest() ||
    engine.unseenRelics ||
    engine.getPendingPrestigeStars() > 0;
  ui.dotBag.hidden = !bagAlert;

  // Keep active tab reactive
  if (activeTab === 'tree') {
    const treeSig = `${s.bellsCurrency}|${s.treeLevel}|${s.totalTreePulls}|${s.heroLevel}|${s.heroXp}|${s.autoTree}|${s.autoRecycle}|${Boolean(s.pendingGear)}|${engine.canUpgradeMagicTree()}`;
    if (treeSig !== lastTreeSig) {
      lastTreeSig = treeSig;
      renderTreeTab();
    }
  } else if (activeTab === 'hero') {
    const clsSig = `${s.heroLevel}|${s.heroClass}`;
    if (clsSig !== lastClassSig) {
      lastClassSig = clsSig;
      renderClassCards();
    }
  } else if (activeTab === 'bag') {
    const bagSig = `${s.giftsDelivered}|${s.stars}|${s.stage}|${s.unlockedRelics.length}|${engine.raidActive}|${Math.ceil(engine.raidTimer)}|${Math.ceil(s.raidCooldown || 0)}|${engine.lastChestResult?.ts || 0}`;
    if (bagSig !== lastBagSig) {
      lastBagSig = bagSig;
      renderBagTab();
    }
  } else if (activeTab === 'world') {
    renderWorldTab();
  }
}

/* --------------------------------------------------------------------------
   Main Animation Loop (battery-conscious pause on hidden tab)
   -------------------------------------------------------------------------- */

let lastTs = performance.now();
let uiAccum = 0;

function tick(now) {
  const dt = Math.min(0.1, (now - lastTs) / 1000);
  lastTs = now;

  engine.update(dt);
  if (!document.hidden) {
    renderer.render(engine, dt);
    uiAccum += dt;
    if (uiAccum >= 0.1) {
      uiAccum = 0;
      syncUi();
    }
  }

  requestAnimationFrame(tick);
}

renderer.loadAssets().then(() => {
  renderTreeTab();
  renderClassCards();
  renderBagTab();
  renderWorldTab();
  syncUi();
  requestAnimationFrame(tick);
});

window.addEventListener('beforeunload', () => engine.save());
