/* ==========================================================================
   Santidle v2 — UI Controller, Modern Dialog Fallbacks, Music Box & Main Loop
   ========================================================================== */

import { UPGRADES, SKILLS, RELICS, GEAR_SLOTS, getBiomeForStage, getTourNumber, formatNum } from './data.js';
import { FestiveAudio } from './audio.js';
import { SantidleEngine } from './engine.js';
import { SantidleRenderer } from './renderer.js';

const MODE_KEY = 'santidle_ui_mode';

/* --------------------------------------------------------------------------
   Modern Web Guidance: Progressive Fallbacks for <dialog closedby="any">
   and top-layer exit animation (overlay + discrete display transition)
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
        new Promise((r) => setTimeout(r, 400)),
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
   Bootstrap Application
   -------------------------------------------------------------------------- */

const audio = new FestiveAudio();
const engine = new SantidleEngine(audio);

const canvas = document.getElementById('game-canvas');
const snowCanvas = document.getElementById('ambient-snow');
const renderer = new SantidleRenderer(canvas, snowCanvas);

const ui = {
  heroFrame: document.getElementById('hero-strip-frame'),
  gifts: document.getElementById('ui-gifts'),
  candy: document.getElementById('ui-candy'),
  stars: document.getElementById('ui-stars'),
  chipStars: document.getElementById('chip-stars'),

  stageNum: document.getElementById('ui-stage-num'),
  biomeName: document.getElementById('ui-biome-name'),
  stageStatus: document.getElementById('ui-stage-status'),
  routeNodes: Array.from(document.querySelectorAll('#ui-route-nodes .route-node')),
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

  logLine: document.getElementById('ui-log-line'),
  toast: document.getElementById('strip-toast'),
  canvasHint: document.getElementById('canvas-hint'),

  modeToggleBtn: document.getElementById('btn-mode-toggle'),
  modeToggleLabel: document.getElementById('label-mode-toggle'),
  exitTaskbarBtn: document.getElementById('btn-exit-taskbar'),
  drawerToggleBtn: document.getElementById('btn-drawer-toggle'),
  commandDock: document.getElementById('command-dock'),

  musicBtn: document.getElementById('btn-music'),
  soundBtn: document.getElementById('btn-sound'),
  soundOnIcon: document.getElementById('icon-sound-on'),
  soundOffIcon: document.getElementById('icon-sound-off'),
  fullscreenBtn: document.getElementById('btn-fullscreen'),
  fsEnterIcon: document.getElementById('icon-fs-enter'),
  fsExitIcon: document.getElementById('icon-fs-exit'),
  autoCastBtn: document.getElementById('btn-autocast'),

  relicsBtn: document.getElementById('btn-relics'),
  relicsBadge: document.getElementById('badge-relics'),
  relicsDialog: document.getElementById('dialog-relics'),
  gearGrid: document.getElementById('ui-gear-grid'),
  relicsList: document.getElementById('ui-relics-list'),
  prestigeInfo: document.getElementById('ui-prestige-info'),
  prestigeBtn: document.getElementById('btn-prestige'),

  settingsBtn: document.getElementById('btn-settings'),
  settingsDialog: document.getElementById('dialog-settings'),
  statBestStage: document.getElementById('stat-best-stage'),
  statKills: document.getElementById('stat-kills'),
  statTotalGifts: document.getElementById('stat-total-gifts'),
  statBreaks: document.getElementById('stat-breaks'),
  statSleighs: document.getElementById('stat-sleighs'),
  statPrestiges: document.getElementById('stat-prestiges'),
  saveNowBtn: document.getElementById('btn-save-now'),
  resetSaveBtn: document.getElementById('btn-reset-save'),
  saveFeedback: document.getElementById('ui-save-feedback'),

  multBtns: Array.from(document.querySelectorAll('.mult-btn')),
};

setupModalDialog(ui.relicsDialog);
setupModalDialog(ui.settingsDialog);

/* --------------------------------------------------------------------------
   Mode Barre des Tâches Toggle
   -------------------------------------------------------------------------- */

function setUiMode(mode) {
  const isTaskbar = mode === 'taskbar';
  document.body.dataset.mode = isTaskbar ? 'taskbar' : 'standard';
  ui.modeToggleBtn.setAttribute('aria-pressed', String(isTaskbar));
  ui.modeToggleLabel.textContent = isTaskbar ? 'Vue complète' : 'Barre des tâches';
  if (!isTaskbar) {
    ui.commandDock.classList.remove('is-open');
    ui.drawerToggleBtn.setAttribute('aria-expanded', 'false');
  }
  try {
    localStorage.setItem(MODE_KEY, isTaskbar ? 'taskbar' : 'standard');
  } catch {}
  requestAnimationFrame(() => renderer.resize());
}

const savedMode = (() => {
  try {
    return localStorage.getItem(MODE_KEY);
  } catch {
    return null;
  }
})();
if (savedMode === 'taskbar') setUiMode('taskbar');

ui.modeToggleBtn.addEventListener('click', () => {
  setUiMode(document.body.dataset.mode === 'taskbar' ? 'standard' : 'taskbar');
});

ui.exitTaskbarBtn.addEventListener('click', () => setUiMode('standard'));

ui.drawerToggleBtn.addEventListener('click', () => {
  const open = ui.commandDock.classList.toggle('is-open');
  ui.drawerToggleBtn.setAttribute('aria-expanded', String(open));
});

/* --------------------------------------------------------------------------
   Sound, Music Box, Auto-Cast, Canvas Click & Keyboard Controls
   -------------------------------------------------------------------------- */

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

/* Fullscreen & Mobile Landscape Lock */
function syncFullscreenButton() {
  const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  ui.fullscreenBtn.setAttribute('aria-pressed', String(active));
  ui.fsEnterIcon.hidden = active;
  ui.fsExitIcon.hidden = !active;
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
        engine.showToast('📱 Tournez votre téléphone en mode paysage pour jouer en plein écran !');
        return;
      }
      // Lock to landscape on mobile / coarse-pointer devices
      if (window.matchMedia('(pointer: coarse)').matches && screen.orientation?.lock) {
        try {
          await screen.orientation.lock('landscape');
        } catch {}
      }
    } else {
      if (screen.orientation?.unlock) {
        try {
          screen.orientation.unlock();
        } catch {}
      }
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        await document.webkitExitFullscreen();
      }
    }
  } catch {
    engine.showToast('📱 Tournez votre téléphone en paysage pour la vue large !');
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
  }, 150);
});

syncFullscreenButton();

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
  if (ui.relicsDialog.open || ui.settingsDialog.open) return;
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
  } else if (e.key.toLowerCase() === 't') {
    setUiMode(document.body.dataset.mode === 'taskbar' ? 'standard' : 'taskbar');
  }
});

/* --------------------------------------------------------------------------
   Upgrades, Buy Multiplier, Skills & Boss Retry
   -------------------------------------------------------------------------- */

for (const btn of ui.multBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.mult;
    engine.buyMult = val === 'max' ? 'max' : Number(val);
    for (const b of ui.multBtns) {
      b.classList.toggle('is-selected', b === btn);
    }
    syncUi();
  });
}

document.getElementById('upgrades-grid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-buy]');
  if (!btn || btn.disabled) return;
  engine.buyUpgrade(btn.dataset.buy);
  syncUi();
});

document.querySelector('.skills-cluster').addEventListener('click', (e) => {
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
   Hotte Dialog (Gear, Prestige & Relics) & Settings Dialog
   -------------------------------------------------------------------------- */

function renderRelicsDialog() {
  // Equipped Boss Gear
  ui.gearGrid.innerHTML = '';
  for (const [slotKey, def] of Object.entries(GEAR_SLOTS)) {
    const item = engine.state.gear[slotKey];
    const card = document.createElement('div');
    card.className = 'gear-card';
    if (item) {
      card.style.borderColor = item.rarityColor;
      card.innerHTML = `
        <div class="gear-card-top">
          <span class="gear-slot-label">${def.emoji} ${def.label}</span>
          <span class="gear-rarity" style="color:${item.rarityColor}">${item.rarityLabel}</span>
        </div>
        <strong class="gear-item-name">${item.name}</strong>
        <span class="gear-item-bonus">+${Math.round(item.bonus * 100)}% ${def.statLabel}</span>
      `;
    } else {
      card.innerHTML = `
        <div class="gear-card-top">
          <span class="gear-slot-label">${def.emoji} ${def.label}</span>
          <span class="gear-rarity" style="color:var(--text-muted)">Vide</span>
        </div>
        <strong class="gear-item-name" style="color:var(--text-muted)">Vainquez un Boss</strong>
        <span class="gear-item-bonus" style="color:var(--text-muted)">Butin automatique</span>
      `;
    }
    ui.gearGrid.appendChild(card);
  }

  // Prestige
  const pending = engine.getPendingPrestigeStars();
  const currentStars = engine.state.stars;
  ui.prestigeInfo.innerHTML = `Étoiles actuelles : <strong>${currentStars} ★</strong> (Bonus actuel : +${currentStars * 25}%)`;
  ui.prestigeBtn.disabled = pending <= 0;
  ui.prestigeBtn.textContent = pending > 0 ? `Nouvelle Nuit (+${pending} ★)` : 'Atteignez le Niv. 5';

  // Relics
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

ui.relicsBtn.addEventListener('click', () => {
  engine.unseenRelics = false;
  renderRelicsDialog();
  ui.relicsDialog.showModal();
});

ui.prestigeBtn.addEventListener('click', () => {
  if (engine.doPrestige()) {
    renderRelicsDialog();
    syncUi();
  }
});

let resetArmed = false;
let resetTimer = null;

function renderSettingsDialog() {
  ui.statBestStage.textContent = String(engine.state.bestStage);
  ui.statKills.textContent = formatNum(engine.state.totalKills);
  ui.statTotalGifts.textContent = formatNum(engine.state.totalGiftsDelivered);
  ui.statBreaks.textContent = formatNum(engine.state.bossesBroken || 0);
  ui.statSleighs.textContent = formatNum(engine.state.sleighsCaught || 0);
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
    ui.saveFeedback.textContent = 'Cliquez à nouveau pour recommencer depuis le Niveau 1.';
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
  renderSettingsDialog();
  syncAutoCastButton();
  syncUi();
  closeDialogSmoothly(ui.settingsDialog);
});

/* --------------------------------------------------------------------------
   HUD Synchronization (~10 Hz)
   -------------------------------------------------------------------------- */

function syncUi() {
  const s = engine.state;
  const st = engine.stats;
  const biome = getBiomeForStage(s.stage);
  const tour = getTourNumber(s.stage);

  ui.heroFrame.classList.toggle('is-fever', engine.feverActive > 0);

  ui.gifts.textContent = formatNum(s.giftsDelivered);
  ui.candy.textContent = formatNum(s.candy);
  ui.chipStars.hidden = s.stars <= 0;
  ui.stars.textContent = `${s.stars} ★`;
  ui.relicsBadge.hidden = !(engine.unseenRelics || engine.getPendingPrestigeStars() > 0);

  ui.stageNum.textContent = tour > 1 ? `Niv. ${s.stage} · T${tour}` : `Niveau ${s.stage}`;
  ui.biomeName.textContent = biome.name;

  ui.stageStatus.classList.remove('is-boss', 'is-delivery');
  if (engine.phase === 'approach_house' || engine.phase === 'delivering') {
    ui.stageStatus.textContent = 'Livraison !';
    ui.stageStatus.classList.add('is-delivery');
  } else if (s.farmingStage) {
    ui.stageStatus.textContent = 'Entraînement';
  } else if (engine.enemy && engine.enemy.isBoss) {
    ui.stageStatus.textContent = engine.enemy.charging ? '⚡ Charge Boss !' : 'Combat de Boss';
    ui.stageStatus.classList.add('is-boss');
  } else {
    ui.stageStatus.textContent = 'En route';
  }

  ui.retryBossBtn.hidden = !s.farmingStage;

  const activeStep = engine.phase === 'approach_house' || engine.phase === 'delivering' ? 5 : s.encounterIndex;
  for (let i = 0; i < ui.routeNodes.length; i++) {
    const node = ui.routeNodes[i];
    node.classList.toggle('is-done', !s.farmingStage && i < activeStep);
    node.classList.toggle('is-active', i === activeStep);
  }

  // Hero HP
  const hpPct = Math.max(0, Math.min(100, (s.hp / st.maxHp) * 100));
  ui.hpText.textContent = `${formatNum(Math.ceil(s.hp))} / ${formatNum(st.maxHp)} PV`;
  ui.hpFill.style.width = `${hpPct.toFixed(1)}%`;
  ui.hpFill.classList.toggle('is-low', hpPct < 30);
  ui.hpBarWrap.setAttribute('aria-valuemax', String(st.maxHp));
  ui.hpBarWrap.setAttribute('aria-valuenow', String(Math.ceil(s.hp)));

  // Fever Gauge
  const feverPct = Math.max(0, Math.min(100, engine.fever));
  ui.feverFill.style.width = `${feverPct.toFixed(1)}%`;
  ui.feverFill.classList.toggle('is-active', engine.feverActive > 0);
  ui.feverBarWrap.setAttribute('aria-valuenow', String(Math.round(feverPct)));
  if (engine.feverActive > 0) {
    ui.feverLabel.textContent = '✨ Féerie !';
    ui.feverText.textContent = `${Math.ceil(engine.feverActive)}s`;
  } else {
    ui.feverLabel.textContent = 'Féerie';
    ui.feverText.textContent = `${Math.floor(feverPct)}%`;
  }

  ui.statAtk.textContent = formatNum(st.atk);
  ui.statSpd.textContent = `${st.attackSpeed.toFixed(1)}/s`;
  ui.statCrit.textContent = `${Math.round(st.critChance * 100)}%`;
  ui.statDps.textContent = formatNum(st.totalDps);
  ui.logLine.textContent = engine.logMessage;

  if (engine.toastTimer > 0 && engine.toastMessage) {
    ui.toast.hidden = false;
    ui.toast.textContent = engine.toastMessage;
  } else {
    ui.toast.hidden = true;
  }

  // Skills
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
    maskEl.style.transform = `scaleX(${ratio.toFixed(3)})`;

    if (sk.active > 0) {
      descEl.textContent = `Actif ${Math.ceil(sk.active)}s`;
    } else if (sk.cd > 0) {
      descEl.textContent = `${Math.ceil(sk.cd)}s`;
    } else {
      descEl.textContent = 'Prêt';
    }
  }

  // Upgrades
  for (const [id, def] of Object.entries(UPGRADES)) {
    const lvl = s.upgrades[id];
    const card = document.querySelector(`.upgrade-card[data-upgrade="${id}"]`);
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

    lvlEl.textContent = `Niv. ${lvl}`;
    descEl.textContent = def.desc(lvl);
    costEl.textContent = formatNum(cost);
    const actionLabel =
      (id === 'reindeer' || id === 'elf') && lvl === 0
        ? 'Recruter'
        : qty > 1
          ? `Améliorer +${qty}`
          : 'Améliorer';
    btn.querySelector('.buy-btn-action').textContent = actionLabel;
    btn.disabled = !canAfford;
    card.classList.toggle('is-affordable', canAfford);
  }
}

/* --------------------------------------------------------------------------
   Main Animation Loop
   -------------------------------------------------------------------------- */

let lastTs = performance.now();
let uiAccum = 0;

function tick(now) {
  const dt = Math.min(0.1, (now - lastTs) / 1000);
  lastTs = now;

  engine.update(dt);
  renderer.render(engine, dt);

  uiAccum += dt;
  if (uiAccum >= 0.1) {
    uiAccum = 0;
    syncUi();
  }

  requestAnimationFrame(tick);
}

renderer.loadAssets().then(() => {
  syncUi();
  requestAnimationFrame(tick);
});

window.addEventListener('beforeunload', () => engine.save());
