/* ==========================================================================
   Santidle — Core Idle RPG Engine, State, Combat, Deliveries & Persistence
   ========================================================================== */

import { BIOMES, ENEMY_TYPES, UPGRADES, SKILLS, RELICS, getBiomeForStage, formatNum } from './data.js';

const SAVE_KEY = 'santidle_save_v1';

export class SantidleEngine {
  constructor(audio, callbacks = {}) {
    this.audio = audio;
    this.callbacks = callbacks;

    this.state = this._createInitialState();
    this.buyMult = 1; // 1 | 5 | 'max'

    // Transient runtime combat/animation state
    this.phase = 'travel'; // 'travel' | 'combat' | 'approach_house' | 'delivering' | 'recovering'
    this.scrollOffset = 0;
    this.phaseTimer = 0;
    this.santaAttackTimer = 0;
    this.enemyAttackTimer = 0;
    this.reindeerAttackTimer = 0;
    this.recoverTimer = 0;
    this.farmKillsSinceLoss = 0;

    // Normalized positions (0..1 across taskbar width)
    this.santaX = 0.24;
    this.enemyX = 1.12;
    this.houseX = 1.2;

    // Active entity
    this.enemy = null;

    // Visual FX queues read by renderer
    this.santaLunge = 0;
    this.santaHitFlash = 0;
    this.reindeerLunge = 0;
    this.enemyLunge = 0;
    this.enemyHitFlash = 0;
    this.screenShake = 0;
    this.deliverThrowsDone = 0;

    this.floatingTexts = [];
    this.particles = [];
    this.projectiles = [];
    this.slashArcs = [];

    this.logMessage = 'Le Père Noël commence sa tournée hivernale.';
    this.toastMessage = '';
    this.toastTimer = 0;
    this.unseenRelics = false;

    this._lastSaveTime = Date.now();
    this.load();
    this.recalcDerived(true);
    this._startNextEncounter(true);
  }

  _createInitialState() {
    return {
      stage: 1,
      bestStage: 1,
      encounterIndex: 0, // 0..3 regular, 4 boss, 5 house delivery
      farmingStage: false,
      candy: 0,
      giftsDelivered: 0,
      totalGiftsDelivered: 0,
      totalKills: 0,
      stars: 0,
      prestiges: 0,
      hp: 100,
      upgrades: {
        cane: 1,
        coat: 1,
        boots: 1,
        reindeer: 0,
      },
      skills: {
        giftRain: { cd: 0, active: 0 },
        hotCocoa: { cd: 0, active: 0 },
        rudolphTurbo: { cd: 0, active: 0 },
      },
      autoCast: false,
      unlockedRelics: [],
      lastSavedAt: Date.now(),
    };
  }

  /* ------------------------------------------------------------------------
     Derived Stats & Scaling
     ------------------------------------------------------------------------ */

  getRelicBonuses() {
    const b = { atkMult: 0, hpMult: 0, critFlat: 0, candyMult: 0, cdr: 0, clickMult: 0 };
    for (const r of RELICS) {
      if (this.state.unlockedRelics.includes(r.id)) {
        for (const [k, v] of Object.entries(r.effect)) {
          b[k] = (b[k] || 0) + v;
        }
      }
    }
    return b;
  }

  getPrestigeMult() {
    return 1 + this.state.stars * 0.25;
  }

  recalcDerived(fillHp = false) {
    const u = this.state.upgrades;
    const rb = this.getRelicBonuses();
    const pm = this.getPrestigeMult();

    const baseAtk = 10 + (u.cane - 1) * 5 + Math.floor(Math.pow(u.cane - 1, 1.32) * 1.9);
    const atk = Math.round(baseAtk * (1 + rb.atkMult) * pm);

    const baseHp = 95 + (u.coat - 1) * 36 + Math.floor(Math.pow(u.coat - 1, 1.3) * 10);
    const maxHp = Math.round(baseHp * (1 + rb.hpMult) * pm);

    const regen = (2.5 + (u.coat - 1) * 2.1) * (1 + rb.hpMult) * pm;

    const baseAs = Math.min(3.4, 0.95 + (u.boots - 1) * 0.085);
    const cocoaBoost = this.state.skills.hotCocoa.active > 0 ? 1.6 : 1.0;
    const turboBoost = this.state.skills.rudolphTurbo.active > 0 ? 1.55 : 1.0;
    const attackSpeed = baseAs * cocoaBoost * turboBoost;

    const critChance = Math.min(0.65, 0.08 + (u.boots - 1) * 0.015 + rb.critFlat);
    const critMult = 2.05;

    const reindeerDps =
      u.reindeer > 0
        ? Math.round((7 + u.reindeer * 6 + Math.pow(u.reindeer, 1.35) * 2.4) * pm * turboBoost)
        : 0;

    const candyBonusMult =
      (1 + u.reindeer * 0.12 + rb.candyMult) *
      pm *
      (this.state.skills.rudolphTurbo.active > 0 ? 2.0 : 1.0);

    const clickDamage = Math.max(4, Math.round(atk * (0.72 + rb.clickMult * 0.65)));

    const expectedHit = atk * (1 - critChance + critChance * critMult);
    const totalDps = Math.round(expectedHit * attackSpeed + reindeerDps);

    this.stats = {
      atk,
      maxHp,
      regen,
      attackSpeed,
      critChance,
      critMult,
      reindeerDps,
      candyBonusMult,
      clickDamage,
      totalDps,
      cdr: rb.cdr,
    };

    if (fillHp) {
      this.state.hp = maxHp;
    } else if (this.state.hp > maxHp) {
      this.state.hp = maxHp;
    }
  }

  getUpgradeCost(id, count = 1) {
    const def = UPGRADES[id];
    const startLvl = this.state.upgrades[id];
    let total = 0;
    for (let i = 0; i < count; i++) {
      total += Math.floor(def.baseCost * Math.pow(def.costGrowth, startLvl + i));
    }
    return total;
  }

  getMaxAffordable(id) {
    const def = UPGRADES[id];
    const startLvl = this.state.upgrades[id];
    let budget = this.state.candy;
    let count = 0;
    let totalCost = 0;
    while (count < 100) {
      const next = Math.floor(def.baseCost * Math.pow(def.costGrowth, startLvl + count));
      if (budget >= next) {
        budget -= next;
        totalCost += next;
        count++;
      } else {
        break;
      }
    }
    if (count === 0) {
      return { count: 1, cost: Math.floor(def.baseCost * Math.pow(def.costGrowth, startLvl)), canAfford: false };
    }
    return { count, cost: totalCost, canAfford: true };
  }

  buyUpgrade(id) {
    let count = 1;
    let cost = 0;
    if (this.buyMult === 'max') {
      const res = this.getMaxAffordable(id);
      if (!res.canAfford) return false;
      count = res.count;
      cost = res.cost;
    } else {
      count = this.buyMult;
      cost = this.getUpgradeCost(id, count);
      if (this.state.candy < cost) return false;
    }

    const oldMaxHp = this.stats.maxHp;
    const wasNoReindeer = this.state.upgrades.reindeer === 0;

    this.state.candy -= cost;
    this.state.upgrades[id] += count;
    this.recalcDerived(false);

    if (id === 'coat') {
      const diff = this.stats.maxHp - oldMaxHp;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + diff);
    }

    this.audio.playUpgrade();
    this._spawnSparkleBurst(this.santaX, 0.64, '#ffd984', 12);

    if (id === 'reindeer' && wasNoReindeer) {
      this.showToast('🦌 Rodolphe rejoint la tournée du Père Noël !');
      this.logMessage = 'Rodolphe trotte désormais aux côtés du Père Noël !';
    } else {
      this.logMessage = `${UPGRADES[id].name} amélioré au niveau ${this.state.upgrades[id]} !`;
    }

    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Skills & Click Interaction
     ------------------------------------------------------------------------ */

  triggerSkill(id) {
    const def = SKILLS[id];
    const sk = this.state.skills[id];
    if (!def || !sk || sk.cd > 0) return false;

    const cdMult = 1 - this.stats.cdr;
    sk.cd = def.cooldown * cdMult;
    sk.active = def.duration;

    this.audio.playSkill();

    if (id === 'giftRain') {
      this.logMessage = 'Pluie de Cadeaux ! Une avalanche festive s’abat sur le niveau !';
      for (let i = 0; i < 5; i++) {
        const targetX = this.enemy && this.phase === 'combat' ? this.enemyX : 0.68;
        this.projectiles.push({
          type: 'rainGift',
          x: targetX + (Math.random() - 0.5) * 0.16,
          y: -0.1 - i * 0.12,
          targetX: targetX + (Math.random() - 0.5) * 0.08,
          targetY: 0.66,
          delay: i * 0.09,
          speed: 2.3,
          damage: Math.round(this.stats.atk * 1.25),
          isCrit: true,
        });
      }
      this.screenShake = Math.max(this.screenShake, 0.25);
    } else if (id === 'hotCocoa') {
      const heal = Math.round(this.stats.maxHp * 0.5);
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + heal);
      this._spawnFloatingText(this.santaX, 0.44, `+${formatNum(heal)} PV`, '#6ee7a8', true);
      this._spawnSparkleBurst(this.santaX, 0.6, '#6ee7a8', 16);
      this.logMessage = 'Chocolat Chaud ! Santé restaurée et cadence de frappe accélérée !';
    } else if (id === 'rudolphTurbo') {
      this._spawnSparkleBurst(this.santaX, 0.62, '#ffd984', 18);
      this.logMessage = 'Turbo Rodolphe ! Vitesse doublée et Sucres d’Orge ×2 !';
    }

    this.recalcDerived(false);
    return true;
  }

  handleCanvasClick(normX, normY) {
    // Launch a festive gift projectile from Santa toward the enemy (or spark forward if walking)
    if (this.phase === 'combat' && this.enemy && this.enemy.hp > 0) {
      this.projectiles.push({
        type: 'clickGift',
        x: this.santaX + 0.04,
        y: 0.62,
        startX: this.santaX + 0.04,
        startY: 0.62,
        targetX: this.enemyX - 0.02,
        targetY: 0.60,
        t: 0,
        duration: 0.24,
        damage: this.stats.clickDamage,
        isCrit: Math.random() < this.stats.critChance,
      });
      this.santaLunge = Math.max(this.santaLunge, 0.45);
      this.audio.playBell(988, 0.035, 0.1);
    } else {
      // Cozy sparkle tap feedback during travel/delivery
      this._spawnSparkleBurst(normX, normY, '#ffd984', 8);
      this.audio.playBell(1174, 0.03, 0.12);
    }
  }

  challengeBossNow() {
    if (!this.state.farmingStage) return;
    this.state.farmingStage = false;
    this.state.encounterIndex = 4;
    this.state.hp = this.stats.maxHp;
    this.enemy = null;
    this.phase = 'travel';
    this.phaseTimer = 0.5;
    this.logMessage = 'Le Père Noël fonce défier le Boss du niveau !';
  }

  /* ------------------------------------------------------------------------
     Encounter & Stage Lifecycle
     ------------------------------------------------------------------------ */

  _spawnEnemyForCurrentStep() {
    const stage = this.state.stage;
    const biome = getBiomeForStage(stage);
    const isBoss = this.state.encounterIndex === 4 && !this.state.farmingStage;

    const enemyKey = isBoss
      ? biome.boss
      : biome.enemies[Math.floor(Math.random() * biome.enemies.length)];
    const def = ENEMY_TYPES[enemyKey];

    // Balanced idle RPG curve: snappy early levels, rewarding upgrade wall around stage 4-6
    const stageHpScale = 24 * Math.pow(1.44, stage - 1) + (stage - 1) * 14;
    const stageAtkScale = 4.2 * Math.pow(1.31, stage - 1) + (stage - 1) * 1.8;
    const stageCandyScale = (7 + (stage - 1) * 3.5) * Math.pow(1.29, stage - 1);

    const maxHp = Math.round(stageHpScale * def.hpMult);
    const atk = Math.max(2, Math.round(stageAtkScale * def.atkMult));
    const candyReward = Math.max(4, Math.round(stageCandyScale * def.candyMult));

    this.enemy = {
      key: enemyKey,
      name: def.name,
      sprite: def.sprite,
      maxHp,
      hp: maxHp,
      atk,
      candyReward,
      scale: def.scale,
      attackInterval: def.attackInterval,
      isBoss: Boolean(def.isBoss),
    };

    this.enemyX = 1.08;
    this.enemyAttackTimer = 0.7;
    this.santaAttackTimer = 0.25;
  }

  _startNextEncounter(instant = false) {
    if (this.state.encounterIndex >= 5) {
      // Approach the Christmas Cottage to deliver gifts!
      this.enemy = null;
      this.houseX = 1.15;
      this.phase = 'approach_house';
      this.phaseTimer = 0;
      this.deliverThrowsDone = 0;
      this.logMessage = 'La maison de livraison est en vue ! Préparez la hotte !';
      return;
    }

    this.enemy = null;
    this.phase = 'travel';
    this.phaseTimer = instant ? 0.55 : 1.05;
  }

  _onEnemyDefeated() {
    if (!this.enemy) return;
    const defeated = this.enemy;
    const earnedCandy = Math.round(defeated.candyReward * this.stats.candyBonusMult);

    this.state.candy += earnedCandy;
    this.state.totalKills += 1;

    this._spawnSparkleBurst(this.enemyX, 0.62, '#ffffff', defeated.isBoss ? 26 : 14);
    this._spawnSparkleBurst(this.enemyX, 0.58, '#ffd984', defeated.isBoss ? 18 : 8);
    this._spawnFloatingText(this.enemyX, 0.42, `+${formatNum(earnedCandy)} 🍬`, '#ffd984', defeated.isBoss);

    if (defeated.isBoss) {
      this.logMessage = `${defeated.name} est vaincu ! Direction la cheminée !`;
      this.audio.playSkill();
    } else {
      this.logMessage = `${defeated.name} repoussé (+${formatNum(earnedCandy)} Sucres d'Orge).`;
    }

    this.enemy = null;

    if (this.state.farmingStage) {
      this.farmKillsSinceLoss += 1;
      if (this.farmKillsSinceLoss >= 3) {
        // Automatically retry the boss after farming a quick wave
        this.farmKillsSinceLoss = 0;
        this.state.farmingStage = false;
        this.state.encounterIndex = 4;
        this.logMessage = 'Père Noël est prêt à retenter le Boss !';
      } else {
        this.state.encounterIndex = (this.state.encounterIndex + 1) % 4;
      }
    } else {
      this.state.encounterIndex += 1;
    }

    this._startNextEncounter(false);
  }

  _onSantaDefeated() {
    this.phase = 'recovering';
    this.recoverTimer = 1.35;
    this.enemy = null;
    this.state.farmingStage = true;
    this.farmKillsSinceLoss = 0;
    this.state.encounterIndex = 0;
    this._spawnFloatingText(this.santaX, 0.45, 'Pause Chocolat !', '#8bd4f4', true);
    this.logMessage = 'Le Boss est coriace ! Le Père Noël reprend des forces et récolte des Sucres d’Orge.';
  }

  _completeStageDelivery() {
    const stage = this.state.stage;
    const giftsThisStage = Math.max(1, Math.round(stage * 1.4));
    const bonusCandy = Math.round((18 + stage * 12) * Math.pow(1.26, stage - 1) * this.stats.candyBonusMult);

    this.state.giftsDelivered += giftsThisStage;
    this.state.totalGiftsDelivered += giftsThisStage;
    this.state.candy += bonusCandy;
    this.state.stage += 1;
    if (this.state.stage > this.state.bestStage) {
      this.state.bestStage = this.state.stage;
    }
    this.state.encounterIndex = 0;
    this.state.farmingStage = false;
    this.state.hp = this.stats.maxHp;

    this.audio.playDeliveryFanfare();
    this._checkRelics();

    this.showToast(`🎁 Niveau ${stage} livré ! +${giftsThisStage} paquets & +${formatNum(bonusCandy)} Sucres d'Orge`);
    this.logMessage = `Tournée réussie ! En route vers le Niveau ${this.state.stage} — ${getBiomeForStage(this.state.stage).name}.`;
    this.save();

    this._startNextEncounter(false);
  }

  _checkRelics() {
    let newlyUnlocked = null;
    for (const r of RELICS) {
      if (this.state.bestStage >= r.reqStage && !this.state.unlockedRelics.includes(r.id)) {
        this.state.unlockedRelics.push(r.id);
        newlyUnlocked = r;
      }
    }
    if (newlyUnlocked) {
      this.unseenRelics = true;
      this.recalcDerived(false);
      this.showToast(`✨ Relique débloquée : ${newlyUnlocked.emoji} ${newlyUnlocked.name} !`);
    }
  }

  /* ------------------------------------------------------------------------
     Prestige ("Nouvelle Nuit de Noël")
     ------------------------------------------------------------------------ */

  getPendingPrestigeStars() {
    if (this.state.stage < 5) return 0;
    return Math.max(1, Math.floor(Math.pow(this.state.stage - 3, 1.35)));
  }

  doPrestige() {
    const gain = this.getPendingPrestigeStars();
    if (gain <= 0) return false;

    const keepStars = this.state.stars + gain;
    const keepPrestiges = this.state.prestiges + 1;
    const keepBestStage = this.state.bestStage;
    const keepTotalGifts = this.state.totalGiftsDelivered;
    const keepKills = this.state.totalKills;
    const keepRelics = [...this.state.unlockedRelics];
    const keepAutoCast = this.state.autoCast;

    this.state = this._createInitialState();
    this.state.stars = keepStars;
    this.state.prestiges = keepPrestiges;
    this.state.bestStage = keepBestStage;
    this.state.totalGiftsDelivered = keepTotalGifts;
    this.state.totalKills = keepKills;
    this.state.unlockedRelics = keepRelics;
    this.state.autoCast = keepAutoCast;

    this.recalcDerived(true);
    this._startNextEncounter(true);
    this.audio.playDeliveryFanfare();
    this.showToast(`★ Nouvelle Nuit de Noël ! +${gain} Étoiles de Magie`);
    this.logMessage = `Votre Magie de Noël est désormais à +${Math.round(this.state.stars * 25)}% !`;
    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Main Simulation Tick
     ------------------------------------------------------------------------ */

  update(dt) {
    // Clamp delta to avoid spikes after tab switch (handled cleanly via offline check / cap)
    const step = Math.min(dt, 0.1);
    const speedFactor = this.state.skills.rudolphTurbo.active > 0 ? 1.85 : 1.0;

    // Cooldowns & active skill timers
    let skillChanged = false;
    for (const sk of Object.values(this.state.skills)) {
      if (sk.cd > 0) sk.cd = Math.max(0, sk.cd - step);
      if (sk.active > 0) {
        sk.active = Math.max(0, sk.active - step);
        if (sk.active === 0) skillChanged = true;
      }
    }
    if (skillChanged) this.recalcDerived(false);

    // Toast timer
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - step);
    }

    // Decay visual animation impulses
    this.santaLunge = Math.max(0, this.santaLunge - step * 4.5);
    this.reindeerLunge = Math.max(0, this.reindeerLunge - step * 4.5);
    this.santaHitFlash = Math.max(0, this.santaHitFlash - step * 5.0);
    this.enemyLunge = Math.max(0, this.enemyLunge - step * 4.5);
    this.enemyHitFlash = Math.max(0, this.enemyHitFlash - step * 5.5);
    this.screenShake = Math.max(0, this.screenShake - step * 2.2);

    // Passive HP regeneration (stronger while walking between fights)
    if (this.phase !== 'recovering' && this.state.hp < this.stats.maxHp) {
      const regenMult = this.phase === 'travel' || this.phase === 'approach_house' ? 3.2 : 0.7;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + this.stats.regen * regenMult * step);
    }

    // Auto-cast skills when enabled
    if (this.state.autoCast && this.phase === 'combat' && this.enemy) {
      if (this.state.skills.hotCocoa.cd <= 0 && (this.state.hp < this.stats.maxHp * 0.72 || this.enemy.isBoss)) {
        this.triggerSkill('hotCocoa');
      } else if (this.state.skills.giftRain.cd <= 0) {
        this.triggerSkill('giftRain');
      } else if (this.state.skills.rudolphTurbo.cd <= 0) {
        this.triggerSkill('rudolphTurbo');
      }
    }

    // Phase state machine
    if (this.phase === 'travel') {
      this.scrollOffset += 155 * speedFactor * step;
      this.phaseTimer -= step * speedFactor;

      // Occasional snow footstep puffs
      if (Math.random() < step * 9) {
        this._spawnSnowPuff(this.santaX - 0.02, 0.82);
      }

      if (this.phaseTimer <= 0) {
        this._spawnEnemyForCurrentStep();
        this.phase = 'combat';
      }
    } else if (this.phase === 'combat') {
      if (!this.enemy) {
        this._startNextEncounter(false);
      } else if (this.enemyX > 0.68) {
        // Enemy slides onto the arena while Santa closes in
        this.scrollOffset += 120 * speedFactor * step;
        this.enemyX = Math.max(0.68, this.enemyX - 0.85 * speedFactor * step);
      } else {
        // Active melee exchange
        this.santaAttackTimer -= step;
        if (this.santaAttackTimer <= 0) {
          this.santaAttackTimer = 1 / this.stats.attackSpeed;
          this._santaStrike();
        }

        // Reindeer companion automatic DPS strikes
        if (this.state.upgrades.reindeer > 0 && this.enemy && this.enemy.hp > 0) {
          this.reindeerAttackTimer -= step;
          if (this.reindeerAttackTimer <= 0) {
            this.reindeerAttackTimer = 1.15 / (this.state.skills.rudolphTurbo.active > 0 ? 1.5 : 1);
            this._reindeerStrike();
          }
        }

        // Enemy counterattack
        if (this.enemy && this.enemy.hp > 0) {
          this.enemyAttackTimer -= step;
          if (this.enemyAttackTimer <= 0) {
            this.enemyAttackTimer = this.enemy.attackInterval;
            this._enemyStrike();
          }
        }
      }
    } else if (this.phase === 'approach_house') {
      this.scrollOffset += 170 * speedFactor * step;
      this.houseX = Math.max(0.76, this.houseX - 0.42 * speedFactor * step);
      if (Math.random() < step * 10) {
        this._spawnSnowPuff(this.santaX - 0.02, 0.82);
      }
      if (this.houseX <= 0.76) {
        this.phase = 'delivering';
        this.phaseTimer = 0.12;
        this.deliverThrowsDone = 0;
      }
    } else if (this.phase === 'delivering') {
      this.phaseTimer -= step;
      if (this.phaseTimer <= 0 && this.deliverThrowsDone < 4) {
        this.deliverThrowsDone += 1;
        this.phaseTimer = 0.24;
        this.santaLunge = 0.65;
        this.audio.playBell(784 + this.deliverThrowsDone * 110, 0.05, 0.16);
        this.projectiles.push({
          type: 'deliveryGift',
          x: this.santaX + 0.04,
          y: 0.58,
          startX: this.santaX + 0.04,
          startY: 0.58,
          targetX: this.houseX + 0.03,
          targetY: 0.34, // chimney top!
          t: 0,
          duration: 0.52,
        });
      }
      if (this.deliverThrowsDone >= 4 && this.phaseTimer <= -0.68) {
        this._completeStageDelivery();
      }
    } else if (this.phase === 'recovering') {
      this.recoverTimer -= step;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + (this.stats.maxHp / 1.35) * step);
      if (this.recoverTimer <= 0) {
        this.state.hp = this.stats.maxHp;
        this._startNextEncounter(false);
      }
    }

    this._updateEffects(step);

    // Auto-save every 5 seconds
    const now = Date.now();
    if (now - this._lastSaveTime >= 5000) {
      this._lastSaveTime = now;
      this.save();
    }
  }

  _santaStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    const isCrit = Math.random() < this.stats.critChance;
    const dmg = Math.round(this.stats.atk * (isCrit ? this.stats.critMult : 1) * (0.94 + Math.random() * 0.12));

    this.santaLunge = 1.0;
    this.slashArcs.push({ x: this.enemyX - 0.04, y: 0.6, life: 0.2, maxLife: 0.2, crit: isCrit });
    this._damageEnemy(dmg, isCrit);
  }

  _reindeerStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.reindeerLunge = 0.9;
    this.projectiles.push({
      type: 'snowball',
      x: this.santaX - 0.08,
      y: 0.64,
      startX: this.santaX - 0.08,
      startY: 0.64,
      targetX: this.enemyX - 0.02,
      targetY: 0.60,
      t: 0,
      duration: 0.28,
      damage: Math.max(2, Math.round(this.stats.reindeerDps * 1.15)),
      isCrit: false,
    });
  }

  _enemyStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.enemyLunge = 1.0;
    this.santaHitFlash = 0.9;
    const dmg = Math.max(1, Math.round(this.enemy.atk * (0.92 + Math.random() * 0.16)));
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this._spawnFloatingText(this.santaX, 0.45, `-${formatNum(dmg)}`, '#ff9494', false);

    if (this.state.hp <= 0) {
      this._onSantaDefeated();
    }
  }

  _damageEnemy(dmg, isCrit, labelPrefix = '') {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    this.enemyHitFlash = 1.0;

    if (isCrit) {
      this.screenShake = Math.max(this.screenShake, 0.22);
    }

    this.audio.playHit(isCrit);
    this._spawnSparkleBurst(this.enemyX - 0.02, 0.60, isCrit ? '#ffd984' : '#ffffff', isCrit ? 11 : 5);
    this._spawnFloatingText(
      this.enemyX + (Math.random() - 0.5) * 0.06,
      0.42 + (Math.random() - 0.5) * 0.05,
      `${labelPrefix}${formatNum(dmg)}${isCrit ? ' !' : ''}`,
      isCrit ? '#ffd984' : '#ffffff',
      isCrit
    );

    if (this.enemy.hp <= 0) {
      this._onEnemyDefeated();
    }
  }

  _updateEffects(step) {
    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.type === 'rainGift') {
        if (p.delay > 0) {
          p.delay -= step;
          continue;
        }
        p.y += p.speed * step;
        if (p.y >= p.targetY) {
          this._spawnSparkleBurst(p.targetX, p.targetY, '#ffd984', 12);
          if (this.enemy && this.phase === 'combat') {
            this._damageEnemy(p.damage, true);
          }
          this.projectiles.splice(i, 1);
        }
      } else {
        p.t += step / p.duration;
        const clamped = Math.min(1, p.t);
        p.x = p.startX + (p.targetX - p.startX) * clamped;
        const arcHeight = p.type === 'deliveryGift' ? 0.36 : 0.14;
        p.y = p.startY + (p.targetY - p.startY) * clamped - Math.sin(clamped * Math.PI) * arcHeight;
        if (p.t >= 1) {
          if (p.type === 'deliveryGift') {
            this._spawnSparkleBurst(p.targetX, p.targetY, '#ffd984', 14);
            this._spawnFloatingText(p.targetX, p.targetY - 0.06, '🎁 Livré !', '#8ff0ba', true);
          } else if (p.damage && this.enemy && this.phase === 'combat') {
            this._damageEnemy(p.damage, p.isCrit);
          } else {
            this._spawnSparkleBurst(p.x, p.y, '#8bd4f4', 6);
          }
          this.projectiles.splice(i, 1);
        }
      }
    }

    // Floating combat numbers
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= step;
      ft.y -= step * 0.24;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= step;
      pt.x += pt.vx * step;
      pt.y += pt.vy * step;
      pt.vy += 0.45 * step;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    // Slash arcs
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= step;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }
  }

  _spawnFloatingText(x, y, text, color, big = false) {
    this.floatingTexts.push({ x, y, text, color, big, life: big ? 0.95 : 0.72, maxLife: big ? 0.95 : 0.72 });
  }

  _spawnSparkleBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 0.08 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.14,
        size: 2.5 + Math.random() * 3.5,
        color,
        life: 0.35 + Math.random() * 0.32,
        maxLife: 0.67,
      });
    }
  }

  _spawnSnowPuff(x, y) {
    this.particles.push({
      x,
      y,
      vx: -0.06 - Math.random() * 0.08,
      vy: -0.05 - Math.random() * 0.08,
      size: 2 + Math.random() * 2.5,
      color: 'rgba(240, 248, 255, 0.85)',
      life: 0.35,
      maxLife: 0.35,
    });
  }

  showToast(message) {
    this.toastMessage = message;
    this.toastTimer = 3.8;
  }

  /* ------------------------------------------------------------------------
     Persistence & Offline Progress
     ------------------------------------------------------------------------ */

  save() {
    try {
      this.state.lastSavedAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
      return true;
    } catch {
      return false;
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const fresh = this._createInitialState();
      this.state = {
        ...fresh,
        ...parsed,
        upgrades: { ...fresh.upgrades, ...(parsed.upgrades || {}) },
        skills: {
          giftRain: { ...fresh.skills.giftRain, ...(parsed.skills?.giftRain || {}) },
          hotCocoa: { ...fresh.skills.hotCocoa, ...(parsed.skills?.hotCocoa || {}) },
          rudolphTurbo: { ...fresh.skills.rudolphTurbo, ...(parsed.skills?.rudolphTurbo || {}) },
        },
        unlockedRelics: Array.isArray(parsed.unlockedRelics) ? parsed.unlockedRelics : [],
      };

      // Calculate fair offline gains if away >= 30 seconds (capped at 8 hours)
      const awaySec = Math.min(8 * 3600, Math.max(0, Math.floor((Date.now() - (this.state.lastSavedAt || Date.now())) / 1000)));
      if (awaySec >= 30) {
        this.recalcDerived(false);
        const stage = this.state.stage;
        const candyPerSec = (1.6 + stage * 1.1) * Math.pow(1.22, stage - 1) * this.stats.candyBonusMult * 0.45;
        const gainedCandy = Math.max(5, Math.round(candyPerSec * awaySec));
        const gainedGifts = Math.floor(awaySec / 75);
        this.state.candy += gainedCandy;
        this.state.giftsDelivered += gainedGifts;
        this.state.totalGiftsDelivered += gainedGifts;
        const mins = Math.max(1, Math.floor(awaySec / 60));
        this.showToast(`❄️ Bon retour (${mins} min) : +${formatNum(gainedCandy)} Sucres d'Orge !`);
      }
    } catch {
      this.state = this._createInitialState();
    }
  }

  resetSave() {
    localStorage.removeItem(SAVE_KEY);
    this.state = this._createInitialState();
    this.recalcDerived(true);
    this._startNextEncounter(true);
    this.showToast('✨ Nouvelle tournée commencée !');
    this.save();
  }
}
