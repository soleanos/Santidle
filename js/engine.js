/* ==========================================================================
   Santidle v2 — Idle RPG Engine: Boss Breaks, Fever, Golden Sleigh, Gear & Elf
   ========================================================================== */

import {
  ENEMY_TYPES,
  UPGRADES,
  SKILLS,
  RELICS,
  GEAR_SLOTS,
  RARITIES,
  getBiomeForStage,
  formatNum,
} from './data.js';

const SAVE_KEY = 'santidle_save_v1';

export class SantidleEngine {
  constructor(audio) {
    this.audio = audio;

    this.state = this._createInitialState();
    this.buyMult = 1; // 1 | 5 | 'max'

    // Runtime combat / scene state
    this.phase = 'travel'; // 'travel' | 'combat' | 'approach_house' | 'delivering' | 'recovering'
    this.scrollOffset = 0;
    this.phaseTimer = 0;
    this.santaAttackTimer = 0;
    this.enemyAttackTimer = 0;
    this.reindeerAttackTimer = 0;
    this.elfAttackTimer = 0;
    this.recoverTimer = 0;
    this.farmKillsSinceLoss = 0;

    // Normalized arena coordinates (0..1)
    this.santaX = 0.28;
    this.enemyX = 1.12;
    this.houseX = 1.2;

    this.enemy = null;

    // Click combo & Fever ("Féerie de Noël")
    this.combo = 0;
    this.comboTimer = 0;
    this.fever = 0; // 0..100
    this.feverActive = 0; // remaining seconds when Fever active

    // Golden Sleigh sky event
    this.goldenSleigh = null; // { x, y, baseY, speed, caught }
    this.sleighCooldown = 26 + Math.random() * 16;

    // Visual FX impulses & particles
    this.santaLunge = 0;
    this.santaHitFlash = 0;
    this.reindeerLunge = 0;
    this.elfLunge = 0;
    this.enemyLunge = 0;
    this.enemyHitFlash = 0;
    this.screenShake = 0;
    this.deliverThrowsDone = 0;

    this.floatingTexts = [];
    this.particles = [];
    this.projectiles = [];
    this.slashArcs = [];
    this.impactRings = [];
    this.chimneySmoke = [];
    this._smokeTimer = 0;

    this.logMessage = 'Le Père Noël entame sa grande tournée de Noël.';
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
      encounterIndex: 0, // 0..3 regular, 4 boss, 5 delivery
      farmingStage: false,
      candy: 0,
      giftsDelivered: 0,
      totalGiftsDelivered: 0,
      totalKills: 0,
      sleighsCaught: 0,
      bossesBroken: 0,
      stars: 0,
      prestiges: 0,
      hp: 100,
      upgrades: {
        cane: 1,
        coat: 1,
        boots: 1,
        reindeer: 0,
        elf: 0,
      },
      gear: {
        weapon: null, // { name, rarityId, bonus } -> +% ATK
        cloak: null,  // { name, rarityId, bonus } -> +% HP
        bells: null,  // { name, rarityId, bonus } -> +% Candy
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
    const b = {
      atkMult: 0,
      hpMult: 0,
      critFlat: 0,
      candyMult: 0,
      cdr: 0,
      clickMult: 0,
      feverMult: 0,
      companionMult: 0,
    };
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
    const g = this.state.gear;
    const rb = this.getRelicBonuses();
    const pm = this.getPrestigeMult();

    const gearAtk = g.weapon ? g.weapon.bonus : 0;
    const gearHp = g.cloak ? g.cloak.bonus : 0;
    const gearCandy = g.bells ? g.bells.bonus : 0;

    const baseAtk = 11 + (u.cane - 1) * 5 + Math.floor(Math.pow(u.cane - 1, 1.32) * 1.95);
    const atk = Math.round(baseAtk * (1 + rb.atkMult + gearAtk) * pm);

    const baseHp = 100 + (u.coat - 1) * 38 + Math.floor(Math.pow(u.coat - 1, 1.3) * 11);
    const maxHp = Math.round(baseHp * (1 + rb.hpMult + gearHp) * pm);

    const regen = (2.8 + (u.coat - 1) * 2.2) * (1 + rb.hpMult + gearHp) * pm;

    const baseAs = Math.min(3.4, 0.98 + (u.boots - 1) * 0.085);
    const cocoaBoost = this.state.skills.hotCocoa.active > 0 ? 1.6 : 1.0;
    const turboBoost = this.state.skills.rudolphTurbo.active > 0 ? 1.55 : 1.0;
    const feverAsBoost = this.feverActive > 0 ? 1.65 : 1.0;
    const attackSpeed = baseAs * cocoaBoost * turboBoost * feverAsBoost;

    const critChance = Math.min(
      0.85,
      0.08 + (u.boots - 1) * 0.015 + rb.critFlat + (this.feverActive > 0 ? 0.25 : 0)
    );
    const critMult = 2.1;

    const compBonus = (1 + rb.companionMult) * pm * turboBoost * (this.feverActive > 0 ? 1.35 : 1.0);
    const reindeerDps =
      u.reindeer > 0
        ? Math.round((8 + u.reindeer * 6.5 + Math.pow(u.reindeer, 1.35) * 2.5) * compBonus)
        : 0;

    const elfDps =
      u.elf > 0
        ? Math.round((10 + u.elf * 8 + Math.pow(u.elf, 1.36) * 3.1) * compBonus)
        : 0;

    const elfHeal =
      u.elf > 0
        ? Math.round((3 + u.elf * 2.4) * (1 + rb.hpMult) * pm)
        : 0;

    const candyBonusMult =
      (1 + u.reindeer * 0.12 + rb.candyMult + gearCandy) *
      pm *
      (this.state.skills.rudolphTurbo.active > 0 ? 2.0 : 1.0) *
      (this.feverActive > 0 ? 2.0 : 1.0);

    const comboBonus = 1 + Math.min(this.combo, 16) * 0.05;
    const clickDamage = Math.max(5, Math.round(atk * (0.75 + rb.clickMult * 0.65) * comboBonus));

    const expectedHit = atk * (1 - critChance + critChance * critMult);
    const totalDps = Math.round(expectedHit * attackSpeed + reindeerDps + elfDps);

    this.stats = {
      atk,
      maxHp,
      regen,
      attackSpeed,
      critChance,
      critMult,
      reindeerDps,
      elfDps,
      elfHeal,
      candyBonusMult,
      clickDamage,
      totalDps,
      cdr: rb.cdr,
      feverGainMult: 1 + rb.feverMult,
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
    const prevLvl = this.state.upgrades[id];

    this.state.candy -= cost;
    this.state.upgrades[id] += count;
    this.recalcDerived(false);

    if (id === 'coat') {
      const diff = this.stats.maxHp - oldMaxHp;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + diff);
    }

    this.audio.playUpgrade();
    this._spawnSparkleBurst(this.santaX, 0.64, '#ffd984', 12);
    this._spawnImpactRing(this.santaX, 0.68, '#ffd984', 34);

    if (id === 'reindeer' && prevLvl === 0) {
      this.showToast('🦌 Rodolphe rejoint la tournée du Père Noël !');
      this.logMessage = 'Rodolphe trotte désormais aux côtés du Père Noël !';
    } else if (id === 'elf' && prevLvl === 0) {
      this.showToast("🧝 Un Lutin d'Atelier vous accompagne avec sa baguette !");
      this.logMessage = "Le Lutin d'Atelier lance des étoiles magiques et soigne le Père Noël !";
    } else {
      this.logMessage = `${UPGRADES[id].name} amélioré au niveau ${this.state.upgrades[id]} !`;
    }

    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Skills, Clicks, Golden Sleigh & Fever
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
      for (let i = 0; i < 6; i++) {
        const targetX = this.enemy && this.phase === 'combat' ? this.enemyX : 0.68;
        this.projectiles.push({
          type: 'rainGift',
          x: targetX + (Math.random() - 0.5) * 0.18,
          y: -0.1 - i * 0.11,
          targetX: targetX + (Math.random() - 0.5) * 0.08,
          targetY: 0.66,
          delay: i * 0.08,
          speed: 2.45,
          damage: Math.round(this.stats.atk * 1.25),
          isCrit: true,
        });
      }
      this.screenShake = Math.max(this.screenShake, 0.28);
    } else if (id === 'hotCocoa') {
      const heal = Math.round(this.stats.maxHp * 0.52);
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + heal);
      this._spawnFloatingText(this.santaX, 0.44, `+${formatNum(heal)} PV`, '#6ee7a8', true);
      this._spawnSparkleBurst(this.santaX, 0.6, '#6ee7a8', 18);
      this._spawnImpactRing(this.santaX, 0.64, '#6ee7a8', 48);
      this.logMessage = 'Chocolat Chaud ! Santé restaurée et cadence de frappe accélérée !';
    } else if (id === 'rudolphTurbo') {
      this._spawnSparkleBurst(this.santaX, 0.62, '#ffd984', 20);
      this._spawnImpactRing(this.santaX, 0.64, '#ffd984', 52);
      this.logMessage = 'Turbo Rodolphe ! Vitesse doublée et Sucres d’Orge ×2 !';
    }

    this.recalcDerived(false);
    return true;
  }

  _addFever(amount) {
    if (this.feverActive > 0) return;
    this.fever = Math.min(100, this.fever + amount * this.stats.feverGainMult);
    if (this.fever >= 100) {
      this.fever = 100;
      this.feverActive = 10;
      this.recalcDerived(false);
      this.audio.playFeverStart();
      this.screenShake = Math.max(this.screenShake, 0.35);
      this._spawnImpactRing(this.santaX, 0.62, '#ffd984', 78);
      this._spawnSparkleBurst(this.santaX, 0.58, '#ffd984', 28);
      this.showToast('✨ FÉERIE DE NOËL ! Vitesse, Critiques & Sucres d’Orge ×2 (10s)');
      this.logMessage = 'La Féerie de Noël illumine la tournée !';
    }
  }

  _catchGoldenSleigh() {
    if (!this.goldenSleigh || this.goldenSleigh.caught) return;
    const sl = this.goldenSleigh;
    sl.caught = true;

    const stage = this.state.stage;
    const candyJackpot = Math.round((42 + stage * 24) * Math.pow(1.27, stage - 1) * this.stats.candyBonusMult);
    const bonusGifts = Math.max(1, Math.min(5, Math.ceil(stage / 2)));

    this.state.candy += candyJackpot;
    this.state.giftsDelivered += bonusGifts;
    this.state.totalGiftsDelivered += bonusGifts;
    this.state.sleighsCaught += 1;

    // Refresh all skill cooldowns immediately!
    for (const sk of Object.values(this.state.skills)) {
      sk.cd = 0;
    }

    this._addFever(32);
    this.audio.playGoldenSleigh();
    this.screenShake = Math.max(this.screenShake, 0.32);
    this._spawnImpactRing(sl.x, sl.y, '#ffd984', 68);
    this._spawnSparkleBurst(sl.x, sl.y, '#ffd984', 32);
    this._spawnFloatingText(sl.x, sl.y, `+${formatNum(candyJackpot)} 🍬`, '#ffd984', true);
    this.showToast(`🛷 Traîneau Doré attrapé ! +${formatNum(candyJackpot)} Sucres, +${bonusGifts} Paquets & Sorts prêts !`);
    this.logMessage = 'Jackpot du Traîneau Doré ! Tous vos pouvoirs sont immédiatement rechargés !';
    this.goldenSleigh = null;
    this.sleighCooldown = 36 + Math.random() * 20;
    this.save();
  }

  handleCanvasClick(normX, normY) {
    // 1. Check Golden Sleigh click first (generous hitbox)
    if (this.goldenSleigh && !this.goldenSleigh.caught) {
      const dx = Math.abs(normX - this.goldenSleigh.x);
      const dy = Math.abs(normY - this.goldenSleigh.y);
      if (dx < 0.11 && dy < 0.22) {
        this._catchGoldenSleigh();
        return;
      }
    }

    // 2. Build combo & launch gift at enemy
    this.combo = Math.min(25, this.combo + 1);
    this.comboTimer = 2.6;
    this.recalcDerived(false);

    if (this.phase === 'combat' && this.enemy && this.enemy.hp > 0) {
      const isDouble = this.feverActive > 0;
      const throws = isDouble ? 2 : 1;
      for (let t = 0; t < throws; t++) {
        this.projectiles.push({
          type: 'clickGift',
          x: this.santaX + 0.04,
          y: 0.62 - t * 0.06,
          startX: this.santaX + 0.04,
          startY: 0.62 - t * 0.06,
          targetX: this.enemyX - 0.02,
          targetY: 0.58 + (t - 0.5) * 0.05,
          t: 0,
          duration: 0.22 + t * 0.06,
          damage: this.stats.clickDamage,
          isCrit: Math.random() < this.stats.critChance,
          isPlayerClick: true,
        });
      }
      this._addFever(2.2);
      this.santaLunge = Math.max(this.santaLunge, 0.48);
      this.audio.playBell(960 + Math.min(this.combo, 12) * 32, 0.032, 0.09);
    } else {
      this._spawnSparkleBurst(normX, normY, '#ffd984', 8);
      this.audio.playBell(1174, 0.028, 0.11);
    }
  }

  challengeBossNow() {
    if (!this.state.farmingStage) return;
    this.state.farmingStage = false;
    this.state.encounterIndex = 4;
    this.state.hp = this.stats.maxHp;
    this.enemy = null;
    this.phase = 'travel';
    this.phaseTimer = 0.45;
    this.logMessage = 'Le Père Noël fonce défier le Boss du niveau !';
  }

  /* ------------------------------------------------------------------------
     Encounter, Boss Mechanics, Gear Drops & Stage Lifecycle
     ------------------------------------------------------------------------ */

  _spawnEnemyForCurrentStep() {
    const stage = this.state.stage;
    const biome = getBiomeForStage(stage);
    const isBoss = this.state.encounterIndex === 4 && !this.state.farmingStage;

    const enemyKey = isBoss
      ? biome.boss
      : biome.enemies[Math.floor(Math.random() * biome.enemies.length)];
    const def = ENEMY_TYPES[enemyKey];

    const stageHpScale = 24 * Math.pow(1.43, stage - 1) + (stage - 1) * 14;
    const stageAtkScale = 4.0 * Math.pow(1.30, stage - 1) + (stage - 1) * 1.7;
    const stageCandyScale = (7.5 + (stage - 1) * 3.6) * Math.pow(1.29, stage - 1);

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
      specialName: def.specialName || 'Coup Puissant',
      isBoss: Boolean(def.isBoss),
      // Boss telegraph/break state
      specialCooldown: 5.5,
      charging: false,
      chargeProgress: 0, // 0..1
      chargeDuration: 2.8,
      breakMax: Math.max(18, Math.round(maxHp * 0.2)),
      breakHp: Math.max(18, Math.round(maxHp * 0.2)),
      stunTimer: 0,
    };

    this.enemyX = 1.08;
    this.enemyAttackTimer = 0.72;
    this.santaAttackTimer = 0.24;
  }

  _startNextEncounter(instant = false) {
    if (this.state.encounterIndex >= 5) {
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
    this.phaseTimer = instant ? 0.5 : 0.98;
  }

  _rollBossGearDrop(stage) {
    const slotKeys = Object.keys(GEAR_SLOTS);
    const slotKey = slotKeys[(stage - 1) % slotKeys.length];
    const slotDef = GEAR_SLOTS[slotKey];

    // Higher stages unlock higher rarity odds
    const roll = Math.random() + Math.min(0.45, (stage - 1) * 0.045);
    let rarity = RARITIES[0];
    if (roll > 1.12) rarity = RARITIES[3];
    else if (roll > 0.85) rarity = RARITIES[2];
    else if (roll > 0.48) rarity = RARITIES[1];

    const nameIdx = Math.min(slotDef.names.length - 1, Math.floor((stage - 1) / 2));
    const itemName = slotDef.names[nameIdx];
    const bonus = Number(((0.1 + stage * 0.045) * rarity.mult).toFixed(2));

    const current = this.state.gear[slotKey];
    if (!current || bonus > current.bonus) {
      this.state.gear[slotKey] = {
        name: itemName,
        rarityId: rarity.id,
        rarityLabel: rarity.label,
        rarityColor: rarity.color,
        bonus,
        stage,
      };
      this.unseenRelics = true;
      this.recalcDerived(false);
      const pct = Math.round(bonus * 100);
      this.showToast(`🎁 Butin ${rarity.label} équipé : ${slotDef.emoji} ${itemName} (+${pct}% ${slotDef.statLabel})`);
    }
  }

  _onEnemyDefeated() {
    if (!this.enemy) return;
    const defeated = this.enemy;
    const earnedCandy = Math.round(defeated.candyReward * this.stats.candyBonusMult);

    this.state.candy += earnedCandy;
    this.state.totalKills += 1;

    this._addFever(defeated.isBoss ? 28 : 11);
    this._spawnImpactRing(this.enemyX, 0.64, defeated.isBoss ? '#ffd984' : '#ffffff', defeated.isBoss ? 64 : 38);
    this._spawnSparkleBurst(this.enemyX, 0.62, '#ffffff', defeated.isBoss ? 28 : 14);
    this._spawnSparkleBurst(this.enemyX, 0.58, '#ffd984', defeated.isBoss ? 22 : 10);
    this._spawnFloatingText(this.enemyX, 0.42, `+${formatNum(earnedCandy)} 🍬`, '#ffd984', defeated.isBoss);

    if (defeated.isBoss) {
      this.logMessage = `${defeated.name} est vaincu ! Direction la cheminée !`;
      this.audio.playSkill();
      this._rollBossGearDrop(this.state.stage);
    } else {
      this.logMessage = `${defeated.name} repoussé (+${formatNum(earnedCandy)} Sucres d'Orge).`;
    }

    this.enemy = null;

    if (this.state.farmingStage) {
      this.farmKillsSinceLoss += 1;
      if (this.farmKillsSinceLoss >= 3) {
        this.farmKillsSinceLoss = 0;
        this.state.farmingStage = false;
        this.state.encounterIndex = 4;
        this.logMessage = 'Le Père Noël est prêt à retenter le Boss !';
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
    this.recoverTimer = 1.3;
    this.enemy = null;
    this.state.farmingStage = true;
    this.farmKillsSinceLoss = 0;
    this.state.encounterIndex = 0;
    this._spawnFloatingText(this.santaX, 0.45, 'Pause Chocolat !', '#8bd4f4', true);
    this.logMessage = 'Le Boss est coriace ! Le Père Noël reprend des forces et récolte des Sucres d’Orge.';
  }

  _completeStageDelivery() {
    const stage = this.state.stage;
    const giftsThisStage = Math.max(1, Math.round(stage * 1.5));
    const bonusCandy = Math.round((20 + stage * 13) * Math.pow(1.26, stage - 1) * this.stats.candyBonusMult);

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

    const keep = {
      stars: this.state.stars + gain,
      prestiges: this.state.prestiges + 1,
      bestStage: this.state.bestStage,
      totalGiftsDelivered: this.state.totalGiftsDelivered,
      totalKills: this.state.totalKills,
      sleighsCaught: this.state.sleighsCaught,
      bossesBroken: this.state.bossesBroken,
      unlockedRelics: [...this.state.unlockedRelics],
      gear: { ...this.state.gear },
      autoCast: this.state.autoCast,
    };

    this.state = { ...this._createInitialState(), ...keep };
    this.fever = 0;
    this.feverActive = 0;
    this.combo = 0;

    this.recalcDerived(true);
    this._startNextEncounter(true);
    this.audio.playDeliveryFanfare();
    this.showToast(`★ Nouvelle Nuit de Noël ! +${gain} Étoiles de Magie (Équipement conservé !)`);
    this.logMessage = `Votre Magie de Noël est désormais à +${Math.round(this.state.stars * 25)}% !`;
    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Main Simulation Tick
     ------------------------------------------------------------------------ */

  update(dt) {
    const step = Math.min(dt, 0.1);
    const speedFactor =
      (this.state.skills.rudolphTurbo.active > 0 ? 1.8 : 1.0) *
      (this.feverActive > 0 ? 1.35 : 1.0);

    // Combo decay
    if (this.combo > 0) {
      this.comboTimer -= step;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.recalcDerived(false);
      }
    }

    // Fever active countdown
    if (this.feverActive > 0) {
      this.feverActive = Math.max(0, this.feverActive - step);
      this.fever = (this.feverActive / 10) * 100;
      if (this.feverActive === 0) {
        this.fever = 0;
        this.recalcDerived(false);
      }
    }

    // Cooldowns & active skills
    let skillChanged = false;
    for (const sk of Object.values(this.state.skills)) {
      if (sk.cd > 0) sk.cd = Math.max(0, sk.cd - step);
      if (sk.active > 0) {
        sk.active = Math.max(0, sk.active - step);
        if (sk.active === 0) skillChanged = true;
      }
    }
    if (skillChanged) this.recalcDerived(false);

    // Golden Sleigh sky event timer & motion
    if (!this.goldenSleigh) {
      this.sleighCooldown -= step;
      if (this.sleighCooldown <= 0) {
        this.goldenSleigh = {
          x: -0.1,
          baseY: 0.2,
          y: 0.2,
          speed: 0.115,
          caught: false,
          phase: Math.random() * Math.PI * 2,
        };
        this.audio.playBell(1318.5, 0.035, 0.25);
        this.logMessage = '🛷 Un Traîneau Doré traverse le ciel ! Cliquez dessus pour un bonus !';
      }
    } else {
      const sl = this.goldenSleigh;
      sl.x += sl.speed * step;
      sl.y = sl.baseY + Math.sin(sl.x * 12 + sl.phase) * 0.035;
      if (Math.random() < step * 18) {
        this.particles.push({
          x: sl.x - 0.04,
          y: sl.y + (Math.random() - 0.5) * 0.03,
          vx: -0.05 - Math.random() * 0.05,
          vy: 0.02 + Math.random() * 0.04,
          size: 2 + Math.random() * 2.5,
          color: '#ffd984',
          life: 0.45,
          maxLife: 0.45,
        });
      }
      if (sl.x > 1.14) {
        this.goldenSleigh = null;
        this.sleighCooldown = 34 + Math.random() * 18;
      }
    }

    // Toast timer
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - step);
    }

    // Decay visual animation impulses
    this.santaLunge = Math.max(0, this.santaLunge - step * 4.5);
    this.reindeerLunge = Math.max(0, this.reindeerLunge - step * 4.5);
    this.elfLunge = Math.max(0, this.elfLunge - step * 4.5);
    this.santaHitFlash = Math.max(0, this.santaHitFlash - step * 5.0);
    this.enemyLunge = Math.max(0, this.enemyLunge - step * 4.5);
    this.enemyHitFlash = Math.max(0, this.enemyHitFlash - step * 5.5);
    this.screenShake = Math.max(0, this.screenShake - step * 2.2);

    // Passive HP regeneration
    if (this.phase !== 'recovering' && this.state.hp < this.stats.maxHp) {
      const regenMult = this.phase === 'travel' || this.phase === 'approach_house' ? 3.2 : 0.75;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + this.stats.regen * regenMult * step);
    }

    // Auto-cast skills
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
      this.scrollOffset += 160 * speedFactor * step;
      this.phaseTimer -= step * speedFactor;
      if (Math.random() < step * 9) {
        this._spawnSnowPuff(this.santaX - 0.02, 0.83);
      }
      if (this.phaseTimer <= 0) {
        this._spawnEnemyForCurrentStep();
        this.phase = 'combat';
      }
    } else if (this.phase === 'combat') {
      if (!this.enemy) {
        this._startNextEncounter(false);
      } else if (this.enemyX > 0.68) {
        this.scrollOffset += 125 * speedFactor * step;
        this.enemyX = Math.max(0.68, this.enemyX - 0.88 * speedFactor * step);
      } else {
        // Santa strike
        this.santaAttackTimer -= step;
        if (this.santaAttackTimer <= 0) {
          this.santaAttackTimer = 1 / this.stats.attackSpeed;
          this._santaStrike();
        }

        // Rudolph companion strike
        if (this.state.upgrades.reindeer > 0 && this.enemy && this.enemy.hp > 0) {
          this.reindeerAttackTimer -= step;
          if (this.reindeerAttackTimer <= 0) {
            this.reindeerAttackTimer = 1.12 / (this.state.skills.rudolphTurbo.active > 0 ? 1.45 : 1);
            this._reindeerStrike();
          }
        }

        // Workshop Elf companion magic star + micro heal
        if (this.state.upgrades.elf > 0 && this.enemy && this.enemy.hp > 0) {
          this.elfAttackTimer -= step;
          if (this.elfAttackTimer <= 0) {
            this.elfAttackTimer = 1.25 / (this.feverActive > 0 ? 1.3 : 1);
            this._elfStrike();
          }
        }

        // Enemy / Boss AI
        if (this.enemy && this.enemy.hp > 0) {
          if (this.enemy.stunTimer > 0) {
            this.enemy.stunTimer = Math.max(0, this.enemy.stunTimer - step);
          } else if (this.enemy.isBoss && this.enemy.charging) {
            this.enemy.chargeProgress += step / this.enemy.chargeDuration;
            if (this.enemy.chargeProgress >= 1) {
              this._bossUnleashSpecial();
            }
          } else {
            this.enemyAttackTimer -= step;
            if (this.enemyAttackTimer <= 0) {
              this.enemyAttackTimer = this.enemy.attackInterval;
              this._enemyStrike();
            }
            if (this.enemy && this.enemy.isBoss) {
              this.enemy.specialCooldown -= step;
              if (this.enemy.specialCooldown <= 0) {
                this.enemy.charging = true;
                this.enemy.chargeProgress = 0;
                this.enemy.breakHp = this.enemy.breakMax;
                this.logMessage = `⚡ ${this.enemy.name} prépare ${this.enemy.specialName} ! Cliquez pour briser !`;
              }
            }
          }
        }
      }
    } else if (this.phase === 'approach_house') {
      this.scrollOffset += 175 * speedFactor * step;
      this.houseX = Math.max(0.76, this.houseX - 0.44 * speedFactor * step);
      this._emitChimneySmoke(step);
      if (Math.random() < step * 10) {
        this._spawnSnowPuff(this.santaX - 0.02, 0.83);
      }
      if (this.houseX <= 0.76) {
        this.phase = 'delivering';
        this.phaseTimer = 0.1;
        this.deliverThrowsDone = 0;
      }
    } else if (this.phase === 'delivering') {
      this._emitChimneySmoke(step);
      this.phaseTimer -= step;
      if (this.phaseTimer <= 0 && this.deliverThrowsDone < 4) {
        this.deliverThrowsDone += 1;
        this.phaseTimer = 0.22;
        this.santaLunge = 0.65;
        this.audio.playBell(784 + this.deliverThrowsDone * 110, 0.05, 0.16);
        this.projectiles.push({
          type: 'deliveryGift',
          x: this.santaX + 0.04,
          y: 0.58,
          startX: this.santaX + 0.04,
          startY: 0.58,
          targetX: this.houseX + 0.03,
          targetY: 0.34,
          t: 0,
          duration: 0.5,
        });
      }
      if (this.deliverThrowsDone >= 4 && this.phaseTimer <= -0.66) {
        this._completeStageDelivery();
      }
    } else if (this.phase === 'recovering') {
      this.recoverTimer -= step;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + (this.stats.maxHp / 1.3) * step);
      if (this.recoverTimer <= 0) {
        this.state.hp = this.stats.maxHp;
        this._startNextEncounter(false);
      }
    }

    this._updateEffects(step);

    const now = Date.now();
    if (now - this._lastSaveTime >= 5000) {
      this._lastSaveTime = now;
      this.save();
    }
  }

  _emitChimneySmoke(step) {
    this._smokeTimer -= step;
    if (this._smokeTimer <= 0) {
      this._smokeTimer = 0.22;
      this.chimneySmoke.push({
        x: this.houseX + 0.032 + (Math.random() - 0.5) * 0.012,
        y: 0.31,
        r: 4 + Math.random() * 4,
        life: 1.4,
        maxLife: 1.4,
      });
    }
  }

  _santaStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    const isCrit = Math.random() < this.stats.critChance;
    const dmg = Math.round(this.stats.atk * (isCrit ? this.stats.critMult : 1) * (0.94 + Math.random() * 0.12));

    this.santaLunge = 1.0;
    this.slashArcs.push({ x: this.enemyX - 0.04, y: 0.6, life: 0.22, maxLife: 0.22, crit: isCrit });
    if (isCrit) this._addFever(4.5);
    this._damageEnemy(dmg, isCrit, false);
  }

  _reindeerStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.reindeerLunge = 0.9;
    this.projectiles.push({
      type: 'snowball',
      x: this.santaX - 0.1,
      y: 0.64,
      startX: this.santaX - 0.1,
      startY: 0.64,
      targetX: this.enemyX - 0.02,
      targetY: 0.60,
      t: 0,
      duration: 0.27,
      damage: Math.max(2, Math.round(this.stats.reindeerDps * 1.12)),
      isCrit: false,
    });
  }

  _elfStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.elfLunge = 0.9;
    this.audio.playElfSparkle();

    // Elf magic star projectile
    this.projectiles.push({
      type: 'starBolt',
      x: this.santaX - 0.19,
      y: 0.61,
      startX: this.santaX - 0.19,
      startY: 0.61,
      targetX: this.enemyX - 0.02,
      targetY: 0.57,
      t: 0,
      duration: 0.3,
      damage: Math.max(3, Math.round(this.stats.elfDps * 1.2)),
      isCrit: Math.random() < this.stats.critChance * 0.5,
    });

    // Subtle supportive heal for Santa when injured
    if (this.state.hp < this.stats.maxHp && this.stats.elfHeal > 0) {
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + this.stats.elfHeal);
      this._spawnSparkleBurst(this.santaX, 0.56, '#7ef5b5', 4);
    }
  }

  _enemyStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.enemyLunge = 1.0;
    this.santaHitFlash = 0.9;
    const dmg = Math.max(1, Math.round(this.enemy.atk * (0.92 + Math.random() * 0.16)));
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this._spawnFloatingText(this.santaX, 0.45, `-${formatNum(dmg)}`, '#ff9494', false);
    if (this.state.hp <= 0) this._onSantaDefeated();
  }

  _bossUnleashSpecial() {
    if (!this.enemy) return;
    this.enemy.charging = false;
    this.enemy.chargeProgress = 0;
    this.enemy.specialCooldown = 7.2;
    this.enemyLunge = 1.3;
    this.santaHitFlash = 1.0;
    this.screenShake = Math.max(this.screenShake, 0.35);

    const dmg = Math.max(3, Math.round(this.enemy.atk * 1.72));
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this._spawnImpactRing(this.santaX, 0.64, '#ef4444', 56);
    this._spawnFloatingText(this.santaX, 0.38, `-${formatNum(dmg)} ⚡`, '#ff7b7b', true);
    if (this.state.hp <= 0) this._onSantaDefeated();
  }

  _damageEnemy(rawDmg, isCrit, isPlayerClick = false) {
    if (!this.enemy || this.enemy.hp <= 0) return;

    // Stunned bosses take +50% vulnerability damage!
    const vulnMult = this.enemy.stunTimer > 0 ? 1.5 : 1.0;
    const dmg = Math.round(rawDmg * vulnMult);

    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    this.enemyHitFlash = 1.0;

    // Chip Boss Charge bar (clicks deal extra break power!)
    if (this.enemy.isBoss && this.enemy.charging && this.enemy.hp > 0) {
      const breakDmg = isPlayerClick ? dmg * 1.85 : dmg * 0.85;
      this.enemy.breakHp = Math.max(0, this.enemy.breakHp - breakDmg);
      if (this.enemy.breakHp <= 0) {
        this.enemy.charging = false;
        this.enemy.chargeProgress = 0;
        this.enemy.specialCooldown = 8.2;
        this.enemy.stunTimer = 2.4;
        this.state.bossesBroken += 1;
        this._addFever(18);
        this.audio.playBossBreak();
        this.screenShake = Math.max(this.screenShake, 0.4);
        this._spawnImpactRing(this.enemyX, 0.6, '#7dd3fc', 76);
        this._spawnSparkleBurst(this.enemyX, 0.56, '#7dd3fc', 24);
        this._spawnFloatingText(this.enemyX, 0.32, '💥 BRISÉ ! +50% DMG', '#7dd3fc', true);
        this.logMessage = `Attaque de ${this.enemy.name} interrompue ! Étourdi (+50% dégâts) !`;
      }
    }

    if (isCrit) {
      this.screenShake = Math.max(this.screenShake, 0.24);
      this._spawnImpactRing(this.enemyX - 0.02, 0.6, '#ffd984', 44);
    }

    this.audio.playHit(isCrit);
    this._spawnSparkleBurst(this.enemyX - 0.02, 0.60, isCrit ? '#ffd984' : '#ffffff', isCrit ? 12 : 5);
    this._spawnFloatingText(
      this.enemyX + (Math.random() - 0.5) * 0.06,
      0.42 + (Math.random() - 0.5) * 0.05,
      `${formatNum(dmg)}${isCrit ? ' !' : ''}`,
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
          this._spawnImpactRing(p.targetX, p.targetY, '#ffd984', 36);
          if (this.enemy && this.phase === 'combat') {
            this._damageEnemy(p.damage, true, true);
          }
          this.projectiles.splice(i, 1);
        }
      } else {
        p.t += step / p.duration;
        const clamped = Math.min(1, p.t);
        p.x = p.startX + (p.targetX - p.startX) * clamped;
        const arcHeight = p.type === 'deliveryGift' ? 0.36 : p.type === 'starBolt' ? 0.11 : 0.14;
        p.y = p.startY + (p.targetY - p.startY) * clamped - Math.sin(clamped * Math.PI) * arcHeight;

        if (p.type === 'starBolt' && Math.random() < 0.6) {
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: -0.02,
            vy: -0.02,
            size: 2.2,
            color: '#ffe588',
            life: 0.22,
            maxLife: 0.22,
          });
        }

        if (p.t >= 1) {
          if (p.type === 'deliveryGift') {
            this._spawnImpactRing(p.targetX, p.targetY, '#ffd984', 44);
            this._spawnSparkleBurst(p.targetX, p.targetY, '#ffd984', 14);
            this._spawnSparkleBurst(p.targetX, p.targetY, '#ef4444', 6);
            this._spawnFloatingText(p.targetX, p.targetY - 0.06, '🎁 Livré !', '#8ff0ba', true);
          } else if (p.damage && this.enemy && this.phase === 'combat') {
            this._damageEnemy(p.damage, p.isCrit, Boolean(p.isPlayerClick));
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
      ft.y -= step * 0.25;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= step;
      pt.x += pt.vx * step;
      pt.y += pt.vy * step;
      pt.vy += 0.44 * step;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    // Slash arcs
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= step;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }

    // Shockwave impact rings
    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      this.impactRings[i].life -= step;
      if (this.impactRings[i].life <= 0) this.impactRings.splice(i, 1);
    }

    // Chimney smoke puffs
    for (let i = this.chimneySmoke.length - 1; i >= 0; i--) {
      const sm = this.chimneySmoke[i];
      sm.life -= step;
      sm.y -= step * 0.13;
      sm.x += step * 0.025;
      sm.r += step * 7;
      if (sm.life <= 0) this.chimneySmoke.splice(i, 1);
    }
  }

  _spawnFloatingText(x, y, text, color, big = false) {
    this.floatingTexts.push({ x, y, text, color, big, life: big ? 0.98 : 0.72, maxLife: big ? 0.98 : 0.72 });
  }

  _spawnImpactRing(x, y, color, maxRadius) {
    this.impactRings.push({ x, y, color, maxRadius, life: 0.3, maxLife: 0.3 });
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
        size: 2.2 + Math.random() * 3.4,
        color,
        life: 0.34 + Math.random() * 0.34,
        maxLife: 0.68,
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
    this.toastTimer = 4.0;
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
        gear: { ...fresh.gear, ...(parsed.gear || {}) },
        skills: {
          giftRain: { ...fresh.skills.giftRain, ...(parsed.skills?.giftRain || {}) },
          hotCocoa: { ...fresh.skills.hotCocoa, ...(parsed.skills?.hotCocoa || {}) },
          rudolphTurbo: { ...fresh.skills.rudolphTurbo, ...(parsed.skills?.rudolphTurbo || {}) },
        },
        unlockedRelics: Array.isArray(parsed.unlockedRelics) ? parsed.unlockedRelics : [],
      };

      const awaySec = Math.min(
        8 * 3600,
        Math.max(0, Math.floor((Date.now() - (this.state.lastSavedAt || Date.now())) / 1000))
      );
      if (awaySec >= 30) {
        this.recalcDerived(false);
        const stage = this.state.stage;
        const candyPerSec = (1.8 + stage * 1.15) * Math.pow(1.22, stage - 1) * this.stats.candyBonusMult * 0.48;
        const gainedCandy = Math.max(5, Math.round(candyPerSec * awaySec));
        const gainedGifts = Math.floor(awaySec / 70);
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
    this.fever = 0;
    this.feverActive = 0;
    this.combo = 0;
    this.goldenSleigh = null;
    this.recalcDerived(true);
    this._startNextEncounter(true);
    this.showToast('✨ Nouvelle tournée commencée !');
    this.save();
  }
}
