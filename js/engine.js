/* ==========================================================================
   Santidle v4 — Legend-of-North-Pole RPG Engine:
   14 Biomes, Bosses with 30s Enrage Timer & Break Bars, Grand Sapin Magique,
   6 Gear Slots, 3 Santa Class Evolutions, Pinata Raid & Offline Progress
   ========================================================================== */

import {
  BIOMES,
  ENEMY_TYPES,
  UPGRADES,
  SKILLS,
  RELICS,
  GEAR_SLOTS,
  RARITIES,
  CHEST_GIFT_COST,
  TREE_MAX_LEVEL,
  TREE_PULL_COST,
  CLASS_UNLOCK_LEVEL,
  SANTA_CLASSES,
  RAID_COOLDOWN,
  RAID_DURATION,
  BOSS_TIME_LIMIT,
  ELITE_AFFIXES,
  RANDOM_EVENTS,
  GUIDED_QUESTS,
  getTreeRarityWeights,
  getTreeUpgradeCost,
  getHeroXpRequired,
  getClassRank,
  getBiomeForStage,
  getTourNumber,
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
    this.bearAttackTimer = 0;
    this.archmageTimer = 2.4;
    this.autoTreeTimer = 0.55;
    this.recoverTimer = 0;
    this.farmKillsSinceLoss = 0;

    // Boss 26s Time Limit & Pinata Raid Express runtime
    this.bossTimer = 0;
    this.bossTimeMax = BOSS_TIME_LIMIT;
    this.raidActive = false;
    this.raidTimer = 0;
    this.raidHits = 0;
    this.raidCandyEarned = 0;
    this.raidBellsEarned = 0;
    this._preRaidEncounter = 0;
    this._preRaidFarming = false;

    // Random Live North Pole Events
    this.activeEvent = null;
    this.eventCooldown = 24 + Math.random() * 14;

    // Normalized arena coordinates (0..1)
    this.santaX = 0.30;
    this.enemyX = 1.12;
    this.houseX = 1.2;

    this.enemy = null;

    // Click combo & Fever ("Féerie de Noël")
    this.combo = 0;
    this.comboTimer = 0;
    this.fever = 0; // 0..100
    this.feverActive = 0; // remaining seconds when Fever active

    // Golden Sleigh sky event
    this.goldenSleigh = null;
    this.sleighCooldown = 24 + Math.random() * 14;

    // Boss intro banner
    this.bossBannerTimer = 0;
    this.bossBannerName = '';

    // Visual FX impulses & particles
    this.santaLunge = 0;
    this.santaHitFlash = 0;
    this.reindeerLunge = 0;
    this.elfLunge = 0;
    this.bearLunge = 0;
    this.enemyLunge = 0;
    this.enemyHitFlash = 0;
    this.screenShake = 0;
    this.treeShake = 0;
    this.deliverThrowsDone = 0;

    this.floatingTexts = [];
    this.particles = [];
    this.projectiles = [];
    this.slashArcs = [];
    this.impactRings = [];
    this.tapRipples = [];
    this.chimneySmoke = [];
    this._smokeTimer = 0;

    this.logMessage = 'Le Père Noël entame sa grande tournée de Noël.';
    this.toastMessage = '';
    this.toastTimer = 0;
    this.unseenRelics = false;
    this.lastChestResult = null;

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
      bellsCurrency: 12,
      giftsDelivered: 0,
      totalGiftsDelivered: 0,
      totalKills: 0,
      sleighsCaught: 0,
      bossesBroken: 0,
      chestsOpened: 0,
      skillsUsed: 0,
      questIndex: 0,
      stars: 0,
      prestiges: 0,
      hp: 100,
      heroLevel: 1,
      heroXp: 0,
      heroClass: 'novice',
      treeLevel: 1,
      totalTreePulls: 0,
      autoTree: false,
      autoRecycle: false,
      pendingGear: null,
      raidCooldown: 0,
      raidsCompleted: 0,
      upgrades: {
        cane: 1,
        coat: 1,
        boots: 1,
        sack: 0,
        reindeer: 0,
        elf: 0,
        polarBear: 0,
      },
      gear: {
        weapon: null,
        cloak: null,
        hat: null,
        gloves: null,
        boots: null,
        bells: null,
      },
      skills: {
        giftRain: { cd: 0, active: 0 },
        hotCocoa: { cd: 0, active: 0 },
        rudolphTurbo: { cd: 0, active: 0 },
        frostShield: { cd: 0, active: 0 },
      },
      autoCast: false,
      unlockedRelics: [],
      discoveredEnemies: [],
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

  getClassBonuses() {
    const cls = this.state.heroClass || 'novice';
    const rank = getClassRank(this.state.heroLevel || 1);
    const rScale = 1 + (rank - 1) * 0.25;
    const b = {
      atkMult: 0,
      doubleStrikeChance: 0,
      breakMult: 0,
      cdr: 0,
      feverMult: 0,
      companionMult: 0,
      candyMult: 0,
      armorFlat: 0,
    };
    if (cls === 'paladin') {
      b.atkMult = 0.30 * rScale;
      b.doubleStrikeChance = Math.min(0.35, 0.22 * rScale);
      b.breakMult = 0.60 * rScale;
    } else if (cls === 'archmage') {
      b.cdr = Math.min(0.32, 0.20 * rScale);
      b.feverMult = 0.35 * rScale;
      b.atkMult = 0.14 * rScale;
    } else if (cls === 'tamer') {
      b.companionMult = 0.70 * rScale;
      b.candyMult = 0.25 * rScale;
      b.armorFlat = Math.min(0.18, 0.10 * rScale);
    }
    return b;
  }

  getSantaSpriteKey() {
    const def = SANTA_CLASSES[this.state.heroClass] || SANTA_CLASSES.novice;
    return def.sprite || 'santa';
  }

  getHeroTitle() {
    const def = SANTA_CLASSES[this.state.heroClass] || SANTA_CLASSES.novice;
    if (def.id === 'novice') return def.name;
    const rank = getClassRank(this.state.heroLevel || 1);
    const numerals = ['', 'I', 'II', 'III'];
    return rank > 1 ? `${def.name} ${numerals[rank]}` : def.name;
  }

  _computeStatsForGear(gearMap) {
    const u = this.state.upgrades;
    const g = gearMap;
    const rb = this.getRelicBonuses();
    const cb = this.getClassBonuses();
    const pm = this.getPrestigeMult();
    const heroLvl = Math.max(1, this.state.heroLevel || 1);
    const heroMult = 1 + (heroLvl - 1) * 0.035;

    const gearAtk = g.weapon ? g.weapon.bonus : 0;
    const gearHp = g.cloak ? g.cloak.bonus : 0;
    const gearHat = g.hat ? g.hat.bonus : 0;
    const gearGloves = g.gloves ? g.gloves.bonus : 0;
    const gearBoots = g.boots ? g.boots.bonus : 0;
    const gearCandy = g.bells ? g.bells.bonus : 0;

    const baseAtk = 11 + (u.cane - 1) * 5 + Math.floor(Math.pow(u.cane - 1, 1.32) * 1.95);
    const atk = Math.round(baseAtk * (1 + rb.atkMult + cb.atkMult + gearAtk) * heroMult * pm);

    const baseHp = 100 + (u.coat - 1) * 38 + Math.floor(Math.pow(u.coat - 1, 1.3) * 11);
    const maxHp = Math.round(baseHp * (1 + rb.hpMult + gearHp) * heroMult * pm);

    const regen = (2.8 + (u.coat - 1) * 2.2) * (1 + rb.hpMult + gearHp) * pm;

    const evId = this.activeEvent ? this.activeEvent.id : null;
    const baseAs = Math.min(3.8, (0.98 + (u.boots - 1) * 0.085) * (1 + gearGloves * 0.32));
    const cocoaBoost = this.state.skills.hotCocoa.active > 0 ? 1.6 : 1.0;
    const turboBoost = this.state.skills.rudolphTurbo.active > 0 ? 1.55 : 1.0;
    const feverAsBoost = this.feverActive > 0 ? 1.65 : 1.0;
    const eventAsBoost = evId === 'aurora_chime' ? 1.4 : 1.0;
    const attackSpeed = baseAs * cocoaBoost * turboBoost * feverAsBoost * eventAsBoost;

    const critChance = Math.min(
      0.9,
      0.08 + (u.boots - 1) * 0.015 + rb.critFlat + gearHat * 0.22 + (this.feverActive > 0 ? 0.25 : 0)
    );
    const critMult = 2.15;

    const compBonus =
      (1 + rb.companionMult + cb.companionMult + gearBoots * 0.65) *
      pm *
      turboBoost *
      eventAsBoost *
      (this.feverActive > 0 ? 1.35 : 1.0);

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
        ? Math.round((3 + u.elf * 2.4) * (1 + rb.hpMult + cb.companionMult * 0.35) * pm)
        : 0;

    const bearDps =
      u.polarBear > 0
        ? Math.round((16 + u.polarBear * 12 + Math.pow(u.polarBear, 1.38) * 4.2) * compBonus)
        : 0;

    const bearArmor = Math.min(
      0.48,
      (u.polarBear > 0 ? Math.min(0.35, 0.08 + u.polarBear * 0.018) : 0) + cb.armorFlat
    );
    const shieldDR = this.state.skills.frostShield.active > 0 ? 0.6 : 0;
    const damageReduction = 1 - (1 - bearArmor) * (1 - shieldDR);

    const eventCandyBoost = evId === 'treasure_ambush' ? 3.0 : evId === 'krampus_curse' ? 2.5 : 1.0;
    const candyBonusMult =
      (1 + u.reindeer * 0.12 + u.sack * 0.05 + rb.candyMult + cb.candyMult + gearCandy) *
      pm *
      eventCandyBoost *
      (this.state.skills.rudolphTurbo.active > 0 ? 2.0 : 1.0) *
      (this.feverActive > 0 ? 2.0 : 1.0);

    const comboBonus = 1 + Math.min(this.combo, 18) * 0.05;
    const sackClickBonus = 1 + u.sack * 0.18;
    const clickDamage = Math.max(5, Math.round(atk * (0.78 + rb.clickMult * 0.65) * sackClickBonus * comboBonus));

    const expectedHit = atk * (1 - critChance + critChance * critMult) * (1 + cb.doubleStrikeChance);
    const archmageDps = this.state.heroClass === 'archmage' ? Math.round(atk * 0.55) : 0;
    const totalDps = Math.round(expectedHit * attackSpeed + reindeerDps + elfDps + bearDps + archmageDps);

    const combatPower = Math.max(
      10,
      Math.round(
        totalDps * 4.4 +
          maxHp * 0.65 +
          (reindeerDps + elfDps + bearDps) * 1.8 +
          heroLvl * 28 +
          this.state.stars * 180
      )
    );

    return {
      atk,
      maxHp,
      regen,
      attackSpeed,
      critChance,
      critMult,
      reindeerDps,
      elfDps,
      elfHeal,
      bearDps,
      bearArmor,
      damageReduction,
      candyBonusMult,
      clickDamage,
      totalDps,
      combatPower,
      cdr: Math.min(0.48, rb.cdr + cb.cdr),
      doubleStrikeChance: cb.doubleStrikeChance,
      breakMult: 1 + cb.breakMult,
      feverGainMult: (1 + rb.feverMult + cb.feverMult + u.sack * 0.08 + gearHat * 0.45) * (evId === 'star_shower' ? 1.6 : 1.0),
    };
  }

  recalcDerived(fillHp = false) {
    this.stats = this._computeStatsForGear(this.state.gear);

    if (fillHp) {
      this.state.hp = this.stats.maxHp;
    } else if (this.state.hp > this.stats.maxHp) {
      this.state.hp = this.stats.maxHp;
    }
  }

  /* ------------------------------------------------------------------------
     Hero XP & 3 Santa Class Evolutions (Legend of Mushroom style)
     ------------------------------------------------------------------------ */

  addHeroXp(amount) {
    this.state.heroXp = (this.state.heroXp || 0) + amount;
    let leveled = false;
    while (this.state.heroXp >= getHeroXpRequired(this.state.heroLevel)) {
      this.state.heroXp -= getHeroXpRequired(this.state.heroLevel);
      this.state.heroLevel += 1;
      leveled = true;
    }
    if (leveled) {
      this.recalcDerived(false);
      this.state.hp = this.stats.maxHp;
      this.audio.playUpgrade();
      this._spawnSparkleBurst(this.santaX, 0.56, '#ffd984', 22);
      this._spawnImpactRing(this.santaX, 0.62, '#ffd984', 56);
      if (this.state.heroLevel === CLASS_UNLOCK_LEVEL) {
        this.showToast('🌟 HÉROS NIV. 5 ! Éveil des 3 Classes du Père Noël débloqué (onglet Héros) !');
      } else {
        this.showToast(`⬆️ Héros Niveau ${this.state.heroLevel} ! Stats augmentées !`);
      }
    }
  }

  selectHeroClass(classId) {
    if (!SANTA_CLASSES[classId] || classId === 'novice') return false;
    if ((this.state.heroLevel || 1) < CLASS_UNLOCK_LEVEL) return false;
    if (this.state.heroClass === classId) return false;

    this.state.heroClass = classId;
    this.recalcDerived(false);
    this.state.hp = Math.min(this.stats.maxHp, this.state.hp + Math.round(this.stats.maxHp * 0.25));
    const cls = SANTA_CLASSES[classId];
    this.audio.playClassAwaken();
    this.screenShake = Math.max(this.screenShake, 0.35);
    this._spawnImpactRing(this.santaX, 0.62, '#ffd984', 82);
    this._spawnSparkleBurst(this.santaX, 0.56, '#ffd984', 34);
    this.showToast(`${cls.badge} Classe éveillée : ${this.getHeroTitle()} !`);
    this.logMessage = `Le Père Noël se métamorphose en ${this.getHeroTitle()} !`;
    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Grand Sapin Magique (Gacha Shrine, 6 Gear Slots, Comparison & Upgrade)
     ------------------------------------------------------------------------ */

  canPullMagicTree() {
    return (this.state.bellsCurrency || 0) >= TREE_PULL_COST;
  }

  _rollTreeItem() {
    const slotKeys = Object.keys(GEAR_SLOTS);
    const slotKey = slotKeys[Math.floor(Math.random() * slotKeys.length)];
    const slotDef = GEAR_SLOTS[slotKey];

    const weights = getTreeRarityWeights(this.state.treeLevel || 1);
    const totalW = weights.reduce((a, b) => a + b, 0);
    let pick = Math.random() * totalW;
    let rarityIdx = 0;
    for (let i = 0; i < weights.length; i++) {
      pick -= weights[i];
      if (pick <= 0) {
        rarityIdx = i;
        break;
      }
    }
    const rarity = RARITIES[Math.min(RARITIES.length - 1, rarityIdx)];

    const effectiveStage = Math.max(this.state.stage, this.state.bestStage);
    const itemLevel = Math.max(1, (this.state.heroLevel || 1) + Math.floor((effectiveStage - 1) * 0.85));
    const nameIdx = Math.min(
      slotDef.names.length - 1,
      Math.floor((effectiveStage - 1) / 2) + (rarityIdx >= 4 ? 1 : 0)
    );
    const variance = 0.94 + Math.random() * 0.16;
    const bonus = Number(((0.10 + itemLevel * 0.036 + effectiveStage * 0.032) * rarity.mult * variance).toFixed(2));

    const item = {
      slotKey,
      name: slotDef.names[nameIdx],
      level: itemLevel,
      rarityIdx,
      rarityId: rarity.id,
      rarityLabel: rarity.label,
      rarityColor: rarity.color,
      rarityBg: rarity.bg,
      bonus,
      stage: effectiveStage,
    };

    const simulatedGear = { ...this.state.gear, [slotKey]: item };
    const nextCp = this._computeStatsForGear(simulatedGear).combatPower;
    item.cpDelta = nextCp - this.stats.combatPower;
    return item;
  }

  _grantGearSalvage(item) {
    const rarity = RARITIES[item.rarityIdx ?? 0] || RARITIES[0];
    const stage = Math.max(1, this.state.stage);
    const xpGain = Math.max(6, Math.round((7 + (item.level || 1) * 1.4) * rarity.mult));
    const candyGain = Math.max(
      12,
      Math.round((16 + stage * 11) * Math.pow(1.22, stage - 1) * rarity.mult * 0.55)
    );
    this.state.candy += candyGain;
    this.addHeroXp(xpGain);
    return { xpGain, candyGain };
  }

  pullMagicTree(fromAuto = false) {
    if (!this.canPullMagicTree()) return null;

    // Never lose an unhandled pending item: recycle it before rolling a fresh one
    if (this.state.pendingGear) {
      this._grantGearSalvage(this.state.pendingGear);
      this.state.pendingGear = null;
    }

    this.state.bellsCurrency -= TREE_PULL_COST;
    this.state.totalTreePulls = (this.state.totalTreePulls || 0) + 1;
    this.treeShake = 1.0;

    const item = this._rollTreeItem();
    this.audio.playTreePull(item.rarityIdx);
    this._spawnSparkleBurst(this.santaX, 0.56, item.rarityColor, item.rarityIdx >= 3 ? 24 : 10);

    const current = this.state.gear[item.slotKey];
    const isUpgrade = !current || item.cpDelta > 0;

    if (fromAuto) {
      if (isUpgrade) {
        if (current) this._grantGearSalvage(current);
        this.state.gear[item.slotKey] = item;
        this.recalcDerived(false);
        const slotDef = GEAR_SLOTS[item.slotKey];
        if (item.rarityIdx >= 2) {
          this.showToast(`🎄 Auto-Sapin : ${slotDef.emoji} ${item.name} (${item.rarityLabel}) équipé !`);
        }
      } else {
        this._grantGearSalvage(item);
      }
      this.save();
      return item;
    }

    // Auto-Recycle mode on manual pull: immediately recycle weaker/equal drops!
    if (this.state.autoRecycle && !isUpgrade) {
      const { xpGain, candyGain } = this._grantGearSalvage(item);
      this.audio.playBell(920, 0.03, 0.11);
      this.showToast(`♻️ Auto-recyclé (${item.rarityLabel}) : +${xpGain} XP & +${formatNum(candyGain)} 🍬`);
      this.save();
      return item;
    }

    this.state.pendingGear = item;
    this.save();
    return item;
  }

  pullAndAutoRecycleAll() {
    let pulls = 0;
    let equipped = 0;
    let recycled = 0;
    let totalXp = 0;
    let totalCandy = 0;
    let bestRarityIdx = 0;
    let bestItem = null;

    // Resolve any pending item first
    if (this.state.pendingGear) {
      const pending = this.state.pendingGear;
      const cur = this.state.gear[pending.slotKey];
      if (!cur || pending.cpDelta > 0) {
        if (cur) {
          const sal = this._grantGearSalvage(cur);
          totalXp += sal.xpGain;
          totalCandy += sal.candyGain;
          recycled += 1;
        } else {
          this.addHeroXp(8);
          totalXp += 8;
        }
        this.state.gear[pending.slotKey] = pending;
        equipped += 1;
        this.recalcDerived(false);
      } else {
        const sal = this._grantGearSalvage(pending);
        totalXp += sal.xpGain;
        totalCandy += sal.candyGain;
        recycled += 1;
      }
      this.state.pendingGear = null;
    }

    const maxBatch = 200;
    while (this.canPullMagicTree() && pulls < maxBatch) {
      this.state.bellsCurrency -= TREE_PULL_COST;
      this.state.totalTreePulls = (this.state.totalTreePulls || 0) + 1;
      pulls += 1;

      const item = this._rollTreeItem();
      if (item.rarityIdx > bestRarityIdx) {
        bestRarityIdx = item.rarityIdx;
        bestItem = item;
      }

      const current = this.state.gear[item.slotKey];
      if (!current || item.cpDelta > 0) {
        if (current) {
          const sal = this._grantGearSalvage(current);
          totalXp += sal.xpGain;
          totalCandy += sal.candyGain;
          recycled += 1;
        } else {
          this.addHeroXp(8);
          totalXp += 8;
        }
        this.state.gear[item.slotKey] = item;
        equipped += 1;
        this.recalcDerived(false);
      } else {
        const sal = this._grantGearSalvage(item);
        totalXp += sal.xpGain;
        totalCandy += sal.candyGain;
        recycled += 1;
      }
    }

    if (pulls === 0 && recycled === 0 && equipped === 0) return null;

    this.treeShake = 1.0;
    this.audio.playTreePull(Math.max(2, bestRarityIdx));
    this.screenShake = Math.max(this.screenShake, 0.25);
    const fxColor = bestItem ? bestItem.rarityColor : '#ffd984';
    this._spawnImpactRing(this.santaX, 0.62, fxColor, 68);
    this._spawnSparkleBurst(this.santaX, 0.56, fxColor, 28);

    const parts = [];
    if (pulls > 0) parts.push(`${pulls} tirage${pulls > 1 ? 's' : ''}`);
    if (equipped > 0) parts.push(`${equipped} équipé${equipped > 1 ? 's' : ''}`);
    if (recycled > 0) parts.push(`${recycled} recyclé${recycled > 1 ? 's' : ''}`);
    this.showToast(`♻️ ${parts.join(' · ')} → +${formatNum(totalXp)} XP & +${formatNum(totalCandy)} 🍬 !`);
    this.save();
    return { pulls, equipped, recycled, totalXp, totalCandy };
  }

  equipPendingGear() {
    const item = this.state.pendingGear;
    if (!item) return false;
    const prev = this.state.gear[item.slotKey];
    let salvage = { xpGain: 8, candyGain: 0 };
    if (prev) {
      salvage = this._grantGearSalvage(prev);
    } else {
      this.addHeroXp(8);
    }
    this.state.gear[item.slotKey] = item;
    this.state.pendingGear = null;
    this.recalcDerived(false);
    this.audio.playUpgrade();
    this._spawnImpactRing(this.santaX, 0.62, item.rarityColor, 52);
    const slotDef = GEAR_SLOTS[item.slotKey];
    this.showToast(
      `✨ ${slotDef.emoji} ${item.name} (${item.rarityLabel}) équipé ! ${prev ? `+${salvage.xpGain} XP` : ''}`
    );
    this.save();
    return true;
  }

  recyclePendingGear() {
    const item = this.state.pendingGear;
    if (!item) return false;
    const { xpGain, candyGain } = this._grantGearSalvage(item);
    this.state.pendingGear = null;
    this.audio.playBell(920, 0.04, 0.14);
    this.showToast(`♻️ Recyclé : +${xpGain} XP Héros & +${formatNum(candyGain)} 🍬`);
    this.save();
    return true;
  }

  getMagicTreeUpgradeCost() {
    return getTreeUpgradeCost(this.state.treeLevel || 1);
  }

  canUpgradeMagicTree() {
    const lvl = this.state.treeLevel || 1;
    return lvl < TREE_MAX_LEVEL && this.state.candy >= getTreeUpgradeCost(lvl);
  }

  upgradeMagicTree() {
    if (!this.canUpgradeMagicTree()) return false;
    const cost = this.getMagicTreeUpgradeCost();
    this.state.candy -= cost;
    this.state.treeLevel = (this.state.treeLevel || 1) + 1;
    this.treeShake = 1.0;
    this.audio.playChestOpen(true);
    this._spawnImpactRing(this.santaX, 0.62, '#34d399', 64);
    this.showToast(`🎄 Grand Sapin Magique Niveau ${this.state.treeLevel} ! Chances d’objets rares augmentées !`);
    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Raid Express : Roi Coffre-Pinata (18s Treasure Boss Rush!)
     ------------------------------------------------------------------------ */

  canStartPinataRaid() {
    return !this.raidActive && (this.state.raidCooldown || 0) <= 0 && this.phase !== 'delivering';
  }

  startPinataRaid() {
    if (!this.canStartPinataRaid()) return false;

    this._preRaidEncounter = this.state.encounterIndex;
    this._preRaidFarming = this.state.farmingStage;
    this.raidActive = true;
    this.raidTimer = RAID_DURATION;
    this.raidHits = 0;
    this.raidCandyEarned = 0;
    this.raidBellsEarned = 0;
    this.state.raidsCompleted = (this.state.raidsCompleted || 0) + 1;

    const stage = Math.max(1, this.state.stage);
    const def = ENEMY_TYPES.pinataRaidBoss;
    this._recordDiscovery('pinataRaidBoss');

    const maxHp = Math.round((45 * Math.pow(1.48, stage - 1) + stage * 28) * def.hpMult);
    const candyPerHit = Math.max(3, Math.round((2.6 + stage * 1.4) * Math.pow(1.25, stage - 1)));

    this.enemy = {
      key: 'pinataRaidBoss',
      name: def.name,
      sprite: def.sprite,
      maxHp,
      hp: maxHp,
      atk: 0,
      candyReward: candyPerHit * 14,
      candyPerHit,
      scale: def.scale,
      attackInterval: 99,
      isBoss: true,
      isRaid: true,
      flying: false,
      charging: false,
      chargeProgress: 0,
      chargeDuration: 99,
      specialCooldown: 99,
      breakMax: 100,
      breakHp: 100,
      stunTimer: 0,
    };

    this.phase = 'combat';
    this.enemyX = 0.72;
    this.bossBannerTimer = 1.6;
    this.bossBannerName = '🎊 ROI COFFRE-PINATA !';
    this.audio.playFeverStart();
    this.showToast('🎊 RAID PINATA (18s) ! Tapez à fond : chaque coup fait pleuvoir 🍬 & 🔔 !');
    this.logMessage = 'Raid Coffre-Pinata ! Frappez le coffre royal avant la fin du chrono !';
    return true;
  }

  _endPinataRaid(killed = false) {
    if (!this.raidActive) return;
    this.raidActive = false;
    this.raidTimer = 0;
    this.state.raidCooldown = RAID_COOLDOWN;

    const bonusBells = killed ? 5 : 2;
    this.state.bellsCurrency = (this.state.bellsCurrency || 0) + bonusBells;
    this.raidBellsEarned += bonusBells;
    this.addHeroXp(killed ? 28 : 14);

    this.audio.playDeliveryFanfare();
    this.showToast(
      `🎊 Fin du Raid Pinata ! Butin : +${formatNum(this.raidCandyEarned)} 🍬 & +${this.raidBellsEarned} 🔔 !`
    );

    this.enemy = null;
    this.state.encounterIndex = this._preRaidEncounter;
    this.state.farmingStage = this._preRaidFarming;
    this._startNextEncounter(false);
    this.save();
  }

  getUpgradeCost(id, count = 1) {
    const def = UPGRADES[id];
    const startLvl = this.state.upgrades[id] || 0;
    let total = 0;
    for (let i = 0; i < count; i++) {
      total += Math.floor(def.baseCost * Math.pow(def.costGrowth, startLvl + i));
    }
    return total;
  }

  getMaxAffordable(id) {
    const def = UPGRADES[id];
    const startLvl = this.state.upgrades[id] || 0;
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

  hasAffordableInCategory(category) {
    for (const [id, def] of Object.entries(UPGRADES)) {
      if (def.category !== category) continue;
      const cost = this.getUpgradeCost(id, 1);
      if (this.state.candy >= cost) return true;
    }
    return false;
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
    const prevLvl = this.state.upgrades[id] || 0;

    this.state.candy -= cost;
    this.state.upgrades[id] = prevLvl + count;
    this.recalcDerived(false);

    if (id === 'coat') {
      const diff = this.stats.maxHp - oldMaxHp;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + diff);
    }

    this.audio.playUpgrade();
    this._spawnSparkleBurst(this.santaX, 0.64, '#ffd984', 12);
    this._spawnImpactRing(this.santaX, 0.68, '#ffd984', 34);

    if (id === 'reindeer' && prevLvl === 0) {
      this.showToast('🦌 Rodolphe rejoint la tournée !');
      this.logMessage = 'Rodolphe trotte désormais aux côtés du Père Noël !';
    } else if (id === 'elf' && prevLvl === 0) {
      this.showToast("🧝 Le Lutin d'Atelier rejoint l'équipe !");
      this.logMessage = "Le Lutin d'Atelier lance des étoiles magiques et soigne !";
    } else if (id === 'polarBear' && prevLvl === 0) {
      this.showToast("🐻‍❄️ Barnabé l'Ours Polaire rejoint la mêlée !");
      this.logMessage = 'Barnabé protège le Père Noël et déclenche des ondes de givre !';
    } else {
      this.logMessage = `${UPGRADES[id].name} amélioré au niveau ${this.state.upgrades[id]} !`;
    }

    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Guided Mobile-RPG Quests
     ------------------------------------------------------------------------ */

  getCurrentQuest() {
    const idx = this.state.questIndex || 0;
    let q;
    if (idx < GUIDED_QUESTS.length) {
      q = GUIDED_QUESTS[idx];
    } else {
      // Infinite cycling endgame quests
      const extra = idx - GUIDED_QUESTS.length;
      const kind = extra % 3;
      const tier = Math.floor(extra / 3) + 1;
      const baseCandy = Math.round(1800 * Math.pow(1.45, Math.min(25, extra)));
      if (kind === 0) {
        const target = 60 + tier * 30;
        q = { id: `end_${idx}`, text: `Vaincre ${target} ennemis`, metric: 'totalKills', target, rewardCandy: baseCandy, rewardGifts: 4, rewardBells: 6 };
      } else if (kind === 1) {
        const target = 14 + tier * 2;
        q = { id: `end_${idx}`, text: `Atteindre le Niveau ${target}`, metric: 'bestStage', target, rewardCandy: Math.round(baseCandy * 1.3), rewardGifts: 6, rewardBells: 8 };
      } else {
        const target = 25 + tier * 15;
        q = { id: `end_${idx}`, text: `Secouer le Sapin ${target} fois`, metric: 'totalTreePulls', target, rewardCandy: Math.round(baseCandy * 1.15), rewardGifts: 5, rewardBells: 7 };
      }
    }

    let current = 0;
    if (q.metric.startsWith('upg_')) {
      const k = q.metric.slice(4);
      current = this.state.upgrades[k] || 0;
    } else {
      current = this.state[q.metric] || 0;
    }

    return {
      number: idx + 1,
      rewardBells: 2,
      ...q,
      current: Math.min(current, q.target),
      completed: current >= q.target,
    };
  }

  claimCurrentQuest() {
    const q = this.getCurrentQuest();
    if (!q.completed) return false;

    const candyGain = Math.round(q.rewardCandy * Math.max(1, this.getPrestigeMult()));
    const bellsGain = q.rewardBells || 2;
    this.state.candy += candyGain;
    this.state.giftsDelivered += q.rewardGifts;
    this.state.totalGiftsDelivered += q.rewardGifts;
    this.state.bellsCurrency = (this.state.bellsCurrency || 0) + bellsGain;
    this.state.questIndex = (this.state.questIndex || 0) + 1;

    this.audio.playQuestClaim();
    this._spawnSparkleBurst(this.santaX, 0.56, '#ffd984', 20);
    this._spawnImpactRing(this.santaX, 0.62, '#34d399', 54);
    this._spawnFloatingText(this.santaX, 0.36, `+${formatNum(candyGain)} 🍬 +${bellsGain} 🔔`, '#ffd984', true);
    this.showToast(`🎯 Mission #${q.number} validée ! +${formatNum(candyGain)} 🍬, +${q.rewardGifts} 🎁 & +${bellsGain} 🔔`);
    this.save();
    return true;
  }

  /* ------------------------------------------------------------------------
     Gift Chests (Active Loot Loop spending Delivered Gifts -> Gear + Bells!)
     ------------------------------------------------------------------------ */

  canOpenGiftChest() {
    return this.state.giftsDelivered >= CHEST_GIFT_COST;
  }

  openGiftChest() {
    if (!this.canOpenGiftChest()) return null;

    this.state.giftsDelivered -= CHEST_GIFT_COST;
    this.state.chestsOpened = (this.state.chestsOpened || 0) + 1;
    const bonusBells = 3;
    this.state.bellsCurrency = (this.state.bellsCurrency || 0) + bonusBells;

    const item = this._rollTreeItem();
    const slotKey = item.slotKey;
    const slotDef = GEAR_SLOTS[slotKey];

    const current = this.state.gear[slotKey];
    let upgraded = false;
    let salvageCandy = 0;

    if (!current || item.cpDelta > 0) {
      if (current) this._grantGearSalvage(current);
      else this.addHeroXp(10);
      this.state.gear[slotKey] = item;
      upgraded = true;
      this.recalcDerived(false);
    } else {
      const sal = this._grantGearSalvage(item);
      salvageCandy = sal.candyGain;
    }

    const isHigh = item.rarityIdx >= 2;
    this.audio.playChestOpen(isHigh);
    this._spawnSparkleBurst(this.santaX, 0.56, item.rarityColor, isHigh ? 28 : 14);
    this._spawnImpactRing(this.santaX, 0.62, item.rarityColor, isHigh ? 68 : 42);

    const pct = Math.round(item.bonus * 100);
    if (upgraded) {
      this.showToast(`✨ Coffre ${item.rarityLabel} : ${slotDef.emoji} ${item.name} (+${pct}%) & +${bonusBells} 🔔 !`);
    } else {
      this.showToast(`🎁 Coffre recyclé : +${formatNum(salvageCandy)} 🍬 & +${bonusBells} 🔔 Clochettes !`);
    }

    this.lastChestResult = {
      upgraded,
      item,
      slotKey,
      slotDef,
      salvageCandy,
      bonusBells,
      ts: Date.now(),
    };
    this.save();
    return this.lastChestResult;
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
    this.state.skillsUsed = (this.state.skillsUsed || 0) + 1;

    if (id === 'frostShield') {
      this.audio.playFrostShield();
      this._spawnImpactRing(this.santaX, 0.62, '#38bdf8', 68);
      this._spawnSparkleBurst(this.santaX, 0.58, '#7dd3fc', 24);
      // Launch instant frost wave at enemy (huge break power!)
      if (this.enemy && this.phase === 'combat') {
        this.projectiles.push({
          type: 'frostWave',
          x: this.santaX + 0.05,
          y: 0.62,
          startX: this.santaX + 0.05,
          startY: 0.62,
          targetX: this.enemyX - 0.02,
          targetY: 0.60,
          t: 0,
          duration: 0.25,
          damage: Math.round(this.stats.atk * 2.2),
          isCrit: true,
          isPlayerClick: true,
        });
      }
      this.logMessage = 'Bouclier Boréal ! -60% dégâts subis pendant 7s & Onde de Givre !';
    } else {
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
            damage: Math.round(this.stats.atk * 1.3),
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
      this.showToast('✨ FÉERIE DE NOËL ! Vitesse, Critiques & Sucres ×2 (10s)');
      this.logMessage = 'La Féerie de Noël illumine la tournée !';
    }
  }

  _catchGoldenSleigh() {
    if (!this.goldenSleigh || this.goldenSleigh.caught) return;
    const sl = this.goldenSleigh;
    sl.caught = true;

    const stage = this.state.stage;
    const candyJackpot = Math.round((45 + stage * 25) * Math.pow(1.27, stage - 1) * this.stats.candyBonusMult);
    const bonusGifts = Math.max(2, Math.min(6, Math.ceil(stage / 2) + 1));
    const bonusBells = 4;

    this.state.candy += candyJackpot;
    this.state.giftsDelivered += bonusGifts;
    this.state.totalGiftsDelivered += bonusGifts;
    this.state.bellsCurrency = (this.state.bellsCurrency || 0) + bonusBells;
    this.state.sleighsCaught += 1;

    for (const sk of Object.values(this.state.skills)) {
      sk.cd = 0;
    }

    this._addFever(34);
    this.audio.playGoldenSleigh();
    this.screenShake = Math.max(this.screenShake, 0.32);
    this._spawnImpactRing(sl.x, sl.y, '#ffd984', 68);
    this._spawnSparkleBurst(sl.x, sl.y, '#ffd984', 32);
    this._spawnFloatingText(sl.x, sl.y, `+${formatNum(candyJackpot)} 🍬 +${bonusBells} 🔔`, '#ffd984', true);
    this.showToast(`🛷 Traîneau Doré ! +${formatNum(candyJackpot)} 🍬, +${bonusGifts} 🎁, +${bonusBells} 🔔 & Sorts prêts !`);
    this.logMessage = 'Jackpot du Traîneau Doré ! Tous vos pouvoirs sont rechargés !';
    this.goldenSleigh = null;
    this.sleighCooldown = 34 + Math.random() * 18;
    this.save();
  }

  handleCanvasClick(normX, normY) {
    this.tapRipples.push({ x: normX, y: normY, life: 0.32, maxLife: 0.32 });

    // 1. Check Golden Sleigh click first (generous mobile hitbox)
    if (this.goldenSleigh && !this.goldenSleigh.caught) {
      const dx = Math.abs(normX - this.goldenSleigh.x);
      const dy = Math.abs(normY - this.goldenSleigh.y);
      if (dx < 0.14 && dy < 0.24) {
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
          y: 0.64 - t * 0.06,
          startX: this.santaX + 0.04,
          startY: 0.64 - t * 0.06,
          targetX: this.enemyX - 0.02,
          targetY: (this.enemy.flying ? 0.50 : 0.60) + (t - 0.5) * 0.05,
          t: 0,
          duration: 0.21 + t * 0.06,
          damage: this.stats.clickDamage,
          isCrit: (this.activeEvent?.id === 'star_shower') || Math.random() < this.stats.critChance,
          isPlayerClick: true,
        });
      }
      this._addFever(2.4);
      this.santaLunge = Math.max(this.santaLunge, 0.48);
      this.audio.playBell(960 + Math.min(this.combo, 12) * 32, 0.032, 0.09);
    } else {
      this._spawnSparkleBurst(normX, normY, '#ffd984', 8);
      this.audio.playBell(1174, 0.028, 0.11);
    }
  }

  challengeBossNow() {
    if (!this.state.farmingStage || this.raidActive) return;
    this.state.farmingStage = false;
    this.state.encounterIndex = 4;
    this.state.hp = this.stats.maxHp;
    this.enemy = null;
    this.phase = 'travel';
    this.phaseTimer = 0.45;
    this.logMessage = 'Le Père Noël fonce défier le Boss du niveau !';
  }

  travelToWorld(targetStage) {
    if (this.raidActive) return false;
    const clamped = Math.max(1, Math.min(this.state.bestStage, Math.floor(targetStage)));
    if (clamped === this.state.stage) return false;
    this.state.stage = clamped;
    this.state.encounterIndex = 0;
    this.state.farmingStage = false;
    this.state.hp = this.stats.maxHp;
    this.enemy = null;
    this.bossTimer = 0;
    this.phase = 'travel';
    this.phaseTimer = 0.5;
    const b = getBiomeForStage(clamped);
    this.audio.playTabSwitch();
    this._spawnSparkleBurst(this.santaX, 0.6, b.ambientColor || '#ffd984', 18);
    this.showToast(`🗺️ Voyage vers Niv. ${clamped} — ${b.badge} ${b.name} !`);
    this.save();
    return true;
  }

  _triggerRandomEvent() {
    if (this.raidActive || this.activeEvent) return;
    const ev = RANDOM_EVENTS[Math.floor(Math.random() * RANDOM_EVENTS.length)];
    this.activeEvent = { ...ev, remaining: ev.duration, maxDuration: ev.duration };
    if (ev.id === 'hearth_warmth') {
      const heal = Math.round(this.stats.maxHp * 0.6);
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + heal);
      this._spawnFloatingText(this.santaX, 0.42, `+${formatNum(heal)} PV ☕`, '#fb923c', true);
    }
    this.recalcDerived(false);
    this.audio.playGoldenSleigh();
    this._spawnImpactRing(this.santaX, 0.58, ev.color, 64);
    this._spawnSparkleBurst(this.santaX, 0.52, ev.color, 22);
    this.showToast(`${ev.emoji} ÉVÉNEMENT : ${ev.name} — ${ev.desc}`);
    this.logMessage = `${ev.emoji} ${ev.name} : ${ev.desc}`;
  }

  /* ------------------------------------------------------------------------
     Encounter, Challenging Boss Scaling (30s Enrage), Gear Drops & Lifecycle
     ------------------------------------------------------------------------ */

  _recordDiscovery(enemyKey) {
    if (!Array.isArray(this.state.discoveredEnemies)) {
      this.state.discoveredEnemies = [];
    }
    if (!this.state.discoveredEnemies.includes(enemyKey)) {
      this.state.discoveredEnemies.push(enemyKey);
    }
  }

  _spawnEnemyForCurrentStep() {
    const stage = this.state.stage;
    const tour = getTourNumber(stage);
    const biome = getBiomeForStage(stage);
    const isBoss = this.state.encounterIndex === 4 && !this.state.farmingStage;

    const enemyKey = isBoss
      ? biome.boss
      : biome.enemies[Math.floor(Math.random() * biome.enemies.length)];
    const def = ENEMY_TYPES[enemyKey];
    this._recordDiscovery(enemyKey);

    // Tuned difficulty curve v6.0: steeper RPG challenge + Elite monsters + Boss Enrage!
    const tourMult = 1 + (tour - 1) * 1.15;
    const stageHpScale = (40 * Math.pow(1.62, stage - 1) + (stage - 1) * 28) * tourMult;
    const stageAtkScale = (7.2 * Math.pow(1.46, stage - 1) + (stage - 1) * 3.1) * (1 + (tour - 1) * 0.80);
    const stageCandyScale = (9.2 + (stage - 1) * 4.5) * Math.pow(1.32, stage - 1);

    // Elite affix chance on non-boss enemies starting from Stage 2
    let eliteAffix = null;
    if (!isBoss && stage >= 2) {
      const eliteChance = Math.min(0.38, 0.22 + (stage - 2) * 0.015);
      if (Math.random() < eliteChance) {
        eliteAffix = ELITE_AFFIXES[Math.floor(Math.random() * ELITE_AFFIXES.length)];
      }
    }

    const evId = this.activeEvent ? this.activeEvent.id : null;
    const evHpMult = evId === 'krampus_curse' ? 1.35 : 1.0;
    const evAtkMult = evId === 'krampus_curse' ? 1.35 : evId === 'blizzard' ? 1.25 : 1.0;

    const bossHpBoost = isBoss ? 1.28 : (eliteAffix ? eliteAffix.hpMult : 1.0);
    const bossAtkBoost = isBoss ? 1.24 : (eliteAffix ? eliteAffix.atkMult : 1.0);
    const maxHp = Math.round(stageHpScale * def.hpMult * bossHpBoost * evHpMult);
    const atk = Math.max(4, Math.round(stageAtkScale * def.atkMult * bossAtkBoost * evAtkMult));
    const candyReward = Math.max(4, Math.round(stageCandyScale * def.candyMult * (eliteAffix ? 1.85 : 1.0)));

    this.enemy = {
      key: enemyKey,
      name: eliteAffix ? `${eliteAffix.label} ${def.name}` : def.name,
      sprite: def.sprite,
      maxHp,
      hp: maxHp,
      atk,
      candyReward,
      scale: def.scale * (eliteAffix ? 1.1 : 1.0),
      attackInterval: Math.max(0.78, (def.attackInterval * (isBoss ? 0.90 : 0.95)) / (eliteAffix ? eliteAffix.speedMult : 1.0)),
      specialName: def.specialName || 'Coup Puissant',
      isBoss: Boolean(def.isBoss),
      isElite: Boolean(eliteAffix),
      eliteColor: eliteAffix ? eliteAffix.color : null,
      enraged: false,
      isRaid: false,
      flying: Boolean(def.flying),
      specialCooldown: Math.max(3.0, 4.5 - Math.min(1.4, stage * 0.09)),
      charging: false,
      chargeProgress: 0,
      chargeDuration: Math.max(1.85, 2.45 - Math.min(0.55, stage * 0.03)),
      breakMax: Math.max(30, Math.round(maxHp * 0.26)),
      breakHp: Math.max(30, Math.round(maxHp * 0.26)),
      stunTimer: 0,
    };

    if (this.enemy.isBoss) {
      this.bossBannerTimer = 2.0;
      this.bossBannerName = this.enemy.name;
      this.bossTimeMax = BOSS_TIME_LIMIT;
      this.bossTimer = BOSS_TIME_LIMIT;
    } else {
      this.bossTimer = 0;
    }

    this.enemyX = 1.08;
    this.enemyAttackTimer = 0.72;
    this.santaAttackTimer = 0.24;
  }

  _startNextEncounter(instant = false) {
    if (this.state.encounterIndex >= 5) {
      this.enemy = null;
      this.bossTimer = 0;
      this.houseX = 1.15;
      this.phase = 'approach_house';
      this.phaseTimer = 0;
      this.deliverThrowsDone = 0;
      this.logMessage = 'La maison de livraison est en vue ! Préparez la hotte !';
      return;
    }

    this.enemy = null;
    this.bossTimer = 0;
    this.phase = 'travel';
    this.phaseTimer = instant ? 0.45 : 0.92;
  }

  _rollBossGearDrop(stage) {
    const item = this._rollTreeItem();
    const slotKey = item.slotKey;
    const slotDef = GEAR_SLOTS[slotKey];
    const current = this.state.gear[slotKey];
    if (!current || item.cpDelta > 0) {
      if (current) this._grantGearSalvage(current);
      this.state.gear[slotKey] = item;
      this.unseenRelics = true;
      this.recalcDerived(false);
      const pct = Math.round(item.bonus * 100);
      this.showToast(`🎁 Butin Boss (${item.rarityLabel}) : ${slotDef.emoji} ${item.name} (+${pct}% ${slotDef.statLabel})`);
    } else {
      this._grantGearSalvage(item);
    }
  }

  _onEnemyDefeated() {
    if (!this.enemy) return;
    const defeated = this.enemy;

    if (defeated.isRaid) {
      const bonusCandy = Math.round(defeated.candyReward * this.stats.candyBonusMult);
      this.state.candy += bonusCandy;
      this.raidCandyEarned += bonusCandy;
      this._spawnImpactRing(this.enemyX, 0.62, '#ffd984', 82);
      this._spawnSparkleBurst(this.enemyX, 0.58, '#ffd984', 36);
      this._endPinataRaid(true);
      return;
    }

    const earnedCandy = Math.round(defeated.candyReward * this.stats.candyBonusMult);
    this.state.candy += earnedCandy;
    this.state.totalKills += 1;

    // Clochettes Magiques drops for the Grand Sapin Magique!
    const evId = this.activeEvent ? this.activeEvent.id : null;
    const xpMult = evId === 'blizzard' ? 2 : 1;
    let bellsDrop = 0;
    if (defeated.isBoss) {
      bellsDrop = 3;
      this.addHeroXp((18 + this.state.stage * 2) * xpMult);
    } else if (defeated.isElite) {
      bellsDrop = 1;
      this.addHeroXp(8 * xpMult);
    } else if (Math.random() < 0.58) {
      bellsDrop = 1;
      this.addHeroXp(3 * xpMult);
    }
    if (evId === 'treasure_ambush') bellsDrop += 2;
    else if (evId === 'aurora_chime' || evId === 'krampus_curse') bellsDrop += 1;
    if (bellsDrop > 0) {
      this.state.bellsCurrency = (this.state.bellsCurrency || 0) + bellsDrop;
    }

    this._addFever(defeated.isBoss ? 28 : 11);
    this._spawnImpactRing(this.enemyX, 0.64, defeated.isBoss ? '#ffd984' : '#ffffff', defeated.isBoss ? 64 : 38);
    this._spawnSparkleBurst(this.enemyX, 0.62, '#ffffff', defeated.isBoss ? 28 : 14);
    this._spawnSparkleBurst(this.enemyX, 0.58, '#ffd984', defeated.isBoss ? 22 : 10);
    const bellTag = bellsDrop > 0 ? ` +${bellsDrop} 🔔` : '';
    this._spawnFloatingText(this.enemyX, 0.44, `+${formatNum(earnedCandy)} 🍬${bellTag}`, '#ffd984', defeated.isBoss);

    if (defeated.isBoss) {
      this.bossTimer = 0;
      this.logMessage = `${defeated.name} est vaincu ! Direction la cheminée !`;
      this.audio.playSkill();
      this._rollBossGearDrop(this.state.stage);
    } else {
      this.logMessage = `${defeated.name} repoussé (+${formatNum(earnedCandy)} 🍬).`;
    }

    this.enemy = null;

    if (this.state.farmingStage) {
      this.farmKillsSinceLoss += 1;
      if (this.farmKillsSinceLoss >= 4) {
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

  _onSantaDefeated(reason = 'hp') {
    this.phase = 'recovering';
    this.recoverTimer = 1.35;
    this.enemy = null;
    this.bossTimer = 0;
    this.state.farmingStage = true;
    this.farmKillsSinceLoss = 0;
    this.state.encounterIndex = 0;
    if (reason === 'timeout') {
      this._spawnFloatingText(this.santaX, 0.44, '⏱️ Temps écoulé !', '#fbbf24', true);
      this.showToast('⏱️ Temps écoulé face au Boss ! Secouez le Sapin Magique ou améliorez vos stats !');
      this.logMessage = 'Le Boss a tenu 30s ! Améliorez votre équipement au Sapin Magique puis cliquez Défier le Boss.';
    } else {
      this._spawnFloatingText(this.santaX, 0.46, 'Pause Chocolat !', '#8bd4f4', true);
      this.logMessage = 'Le Boss est redoutable ! Le Père Noël reprend des forces et farm des Sucres & Clochettes.';
    }
  }

  _completeStageDelivery() {
    const stage = this.state.stage;
    const giftsThisStage = Math.max(2, Math.round(1.5 + stage * 0.9));
    const bonusCandy = Math.round((22 + stage * 14) * Math.pow(1.26, stage - 1) * this.stats.candyBonusMult);
    const bonusBells = 2;

    this.state.giftsDelivered += giftsThisStage;
    this.state.totalGiftsDelivered += giftsThisStage;
    this.state.candy += bonusCandy;
    this.state.bellsCurrency = (this.state.bellsCurrency || 0) + bonusBells;
    this.addHeroXp(12 + stage * 2);
    this.state.stage += 1;
    if (this.state.stage > this.state.bestStage) {
      this.state.bestStage = this.state.stage;
    }
    this.state.encounterIndex = 0;
    this.state.farmingStage = false;
    this.state.hp = this.stats.maxHp;

    this.audio.playDeliveryFanfare();
    this._checkRelics();

    this.showToast(`🎁 Niveau ${stage} livré ! +${giftsThisStage} 🎁, +${bonusBells} 🔔 & +${formatNum(bonusCandy)} 🍬`);
    this.logMessage = `En route vers le Niveau ${this.state.stage} — ${getBiomeForStage(this.state.stage).name} !`;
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
    if (gain <= 0 || this.raidActive) return false;

    const keep = {
      stars: this.state.stars + gain,
      prestiges: this.state.prestiges + 1,
      bestStage: this.state.bestStage,
      bellsCurrency: (this.state.bellsCurrency || 0) + 5,
      giftsDelivered: this.state.giftsDelivered,
      totalGiftsDelivered: this.state.totalGiftsDelivered,
      totalKills: this.state.totalKills,
      sleighsCaught: this.state.sleighsCaught,
      bossesBroken: this.state.bossesBroken,
      chestsOpened: this.state.chestsOpened,
      skillsUsed: this.state.skillsUsed,
      questIndex: this.state.questIndex,
      heroLevel: this.state.heroLevel,
      heroXp: this.state.heroXp,
      heroClass: this.state.heroClass,
      treeLevel: this.state.treeLevel,
      totalTreePulls: this.state.totalTreePulls,
      autoTree: this.state.autoTree,
      autoRecycle: this.state.autoRecycle,
      pendingGear: this.state.pendingGear,
      raidsCompleted: this.state.raidsCompleted,
      unlockedRelics: [...this.state.unlockedRelics],
      discoveredEnemies: [...(this.state.discoveredEnemies || [])],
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
    this.showToast(`★ Nouvelle Nuit ! +${gain} ★ & +5 🔔 (Sapin, Classe & Équipement conservés !)`);
    this.logMessage = `Magie de Noël : +${Math.round(this.state.stars * 25)}% !`;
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

    if (this.bossBannerTimer > 0) {
      this.bossBannerTimer = Math.max(0, this.bossBannerTimer - step);
    }

    if (this.treeShake > 0) {
      this.treeShake = Math.max(0, this.treeShake - step * 3.2);
    }

    if ((this.state.raidCooldown || 0) > 0 && !this.raidActive) {
      this.state.raidCooldown = Math.max(0, this.state.raidCooldown - step);
    }

    // Auto-Sapin Gacha Loop (Legend-of-Mushroom style!)
    if (this.state.autoTree && this.canPullMagicTree()) {
      this.autoTreeTimer -= step;
      if (this.autoTreeTimer <= 0) {
        this.autoTreeTimer = 0.45;
        this.pullMagicTree(true);
      }
    }

    if (this.combo > 0) {
      this.comboTimer -= step;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.recalcDerived(false);
      }
    }

    if (this.feverActive > 0) {
      this.feverActive = Math.max(0, this.feverActive - step);
      this.fever = (this.feverActive / 10) * 100;
      if (this.feverActive === 0) {
        this.fever = 0;
        this.recalcDerived(false);
      }
    }

    // Random Live North Pole Events ticker
    if (this.activeEvent) {
      this.activeEvent.remaining -= step;
      if (this.activeEvent.remaining <= 0) {
        this.activeEvent = null;
        this.eventCooldown = 32 + Math.random() * 18;
        this.recalcDerived(false);
      }
    } else if (!this.raidActive && (this.phase === 'combat' || this.phase === 'travel')) {
      this.eventCooldown -= step;
      if (this.eventCooldown <= 0) {
        this._triggerRandomEvent();
      }
    }

    const cdTickMult = this.activeEvent?.id === 'hearth_warmth' ? 2.0 : 1.0;
    let skillChanged = false;
    for (const sk of Object.values(this.state.skills)) {
      if (sk.cd > 0) sk.cd = Math.max(0, sk.cd - step * cdTickMult);
      if (sk.active > 0) {
        sk.active = Math.max(0, sk.active - step);
        if (sk.active === 0) skillChanged = true;
      }
    }
    if (skillChanged) this.recalcDerived(false);

    // Golden Sleigh sky event (stays below top HUD zone!)
    if (!this.goldenSleigh) {
      this.sleighCooldown -= step;
      if (this.sleighCooldown <= 0) {
        this.goldenSleigh = {
          x: -0.1,
          baseY: 0.31,
          y: 0.31,
          speed: 0.11,
          caught: false,
          phase: Math.random() * Math.PI * 2,
        };
        this.audio.playBell(1318.5, 0.035, 0.25);
        this.logMessage = '🛷 Un Traîneau Doré traverse le ciel ! Touchez-le pour un jackpot !';
      }
    } else {
      const sl = this.goldenSleigh;
      sl.x += sl.speed * step;
      sl.y = sl.baseY + Math.sin(sl.x * 11 + sl.phase) * 0.03;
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

    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - step);
    }

    this.santaLunge = Math.max(0, this.santaLunge - step * 4.5);
    this.reindeerLunge = Math.max(0, this.reindeerLunge - step * 4.5);
    this.elfLunge = Math.max(0, this.elfLunge - step * 4.5);
    this.bearLunge = Math.max(0, this.bearLunge - step * 4.2);
    this.santaHitFlash = Math.max(0, this.santaHitFlash - step * 5.0);
    this.enemyLunge = Math.max(0, this.enemyLunge - step * 4.5);
    this.enemyHitFlash = Math.max(0, this.enemyHitFlash - step * 5.5);
    this.screenShake = Math.max(0, this.screenShake - step * 2.2);

    if (this.phase !== 'recovering' && this.state.hp < this.stats.maxHp) {
      const regenMult = this.phase === 'travel' || this.phase === 'approach_house' ? 3.2 : 0.55;
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + this.stats.regen * regenMult * step);
    }

    // Auto-cast all 4 skills intelligently
    if (this.state.autoCast && this.phase === 'combat' && this.enemy) {
      if (this.state.skills.frostShield.cd <= 0 && (this.enemy.isBoss || this.state.hp < this.stats.maxHp * 0.65)) {
        this.triggerSkill('frostShield');
      } else if (this.state.skills.hotCocoa.cd <= 0 && (this.state.hp < this.stats.maxHp * 0.74 || this.enemy.isBoss)) {
        this.triggerSkill('hotCocoa');
      } else if (this.state.skills.giftRain.cd <= 0) {
        this.triggerSkill('giftRain');
      } else if (this.state.skills.rudolphTurbo.cd <= 0) {
        this.triggerSkill('rudolphTurbo');
      }
    }

    if (this.phase === 'travel') {
      this.scrollOffset += 160 * speedFactor * step;
      this.phaseTimer -= step * speedFactor;
      if (Math.random() < step * 9) {
        this._spawnSnowPuff(this.santaX - 0.02, 0.84);
      }
      if (this.phaseTimer <= 0) {
        this._spawnEnemyForCurrentStep();
        this.phase = 'combat';
      }
    } else if (this.phase === 'combat') {
      if (!this.enemy) {
        this._startNextEncounter(false);
      } else if (this.enemyX > 0.70) {
        this.scrollOffset += 125 * speedFactor * step;
        this.enemyX = Math.max(0.70, this.enemyX - 0.88 * speedFactor * step);
      } else {
        // Raid countdown OR 30s Boss Enrage Countdown!
        if (this.raidActive) {
          this.raidTimer -= step;
          if (this.raidTimer <= 0) {
            this._endPinataRaid(false);
            return;
          }
        } else if (this.enemy.isBoss && this.bossTimer > 0) {
          this.bossTimer -= step;
          if (!this.enemy.enraged && this.bossTimer <= 10) {
            this.enemy.enraged = true;
            this.screenShake = Math.max(this.screenShake, 0.35);
            this._spawnImpactRing(this.enemyX, 0.6, '#ef4444', 64);
            this._spawnFloatingText(this.enemyX, 0.34, '🔥 ENRAGÉ !', '#ef4444', true);
            this.showToast(`🔥 ${this.enemy.name} entre en RAGE ! (+45% vitesse, +30% ATK)`);
          }
          if (this.bossTimer <= 0) {
            this._onSantaDefeated('timeout');
            return;
          }
        }

        this.santaAttackTimer -= step;
        if (this.santaAttackTimer <= 0) {
          this.santaAttackTimer = 1 / this.stats.attackSpeed;
          this._santaStrike();
        }

        // Archmage Boreal Class Passive: Celestial Meteor Star every 3.4s!
        if (this.state.heroClass === 'archmage' && this.enemy && this.enemy.hp > 0) {
          this.archmageTimer -= step;
          if (this.archmageTimer <= 0) {
            this.archmageTimer = 3.4 / (this.feverActive > 0 ? 1.35 : 1);
            this._archmageMeteor();
          }
        }

        const tamerHaste = this.state.heroClass === 'tamer' ? 1.22 : 1.0;

        if (this.state.upgrades.reindeer > 0 && this.enemy && this.enemy.hp > 0) {
          this.reindeerAttackTimer -= step;
          if (this.reindeerAttackTimer <= 0) {
            this.reindeerAttackTimer = 1.12 / ((this.state.skills.rudolphTurbo.active > 0 ? 1.45 : 1) * tamerHaste);
            this._reindeerStrike();
          }
        }

        if (this.state.upgrades.elf > 0 && this.enemy && this.enemy.hp > 0) {
          this.elfAttackTimer -= step;
          if (this.elfAttackTimer <= 0) {
            this.elfAttackTimer = 1.25 / ((this.feverActive > 0 ? 1.3 : 1) * tamerHaste);
            this._elfStrike();
          }
        }

        if (this.state.upgrades.polarBear > 0 && this.enemy && this.enemy.hp > 0) {
          this.bearAttackTimer -= step;
          if (this.bearAttackTimer <= 0) {
            this.bearAttackTimer = 1.65 / ((this.feverActive > 0 ? 1.25 : 1) * tamerHaste);
            this._bearStrike();
          }
        }

        if (this.enemy && this.enemy.hp > 0 && !this.enemy.isRaid) {
          if (this.enemy.stunTimer > 0) {
            this.enemy.stunTimer = Math.max(0, this.enemy.stunTimer - step);
          } else if (this.enemy.isBoss && this.enemy.charging) {
            this.enemy.chargeProgress += step / this.enemy.chargeDuration;
            if (this.enemy.chargeProgress >= 1) {
              this._bossUnleashSpecial();
            }
          } else {
            this.enemyAttackTimer -= step * (this.enemy.enraged ? 1.45 : 1.0);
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
                this.logMessage = `⚡ ${this.enemy.name} prépare ${this.enemy.specialName} ! Tapez pour briser !`;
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
        this._spawnSnowPuff(this.santaX - 0.02, 0.84);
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
          y: 0.60,
          startX: this.santaX + 0.04,
          startY: 0.60,
          targetX: this.houseX + 0.03,
          targetY: 0.36,
          t: 0,
          duration: 0.5,
        });
      }
      if (this.deliverThrowsDone >= 4 && this.phaseTimer <= -0.66) {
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
        y: 0.34,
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
    this.slashArcs.push({ x: this.enemyX - 0.04, y: this.enemy.flying ? 0.54 : 0.62, life: 0.22, maxLife: 0.22, crit: isCrit });
    if (isCrit) this._addFever(4.5);
    this._damageEnemy(dmg, isCrit, false);

    // Paladin Class Passive: Golden Double Strike!
    if (this.enemy && this.enemy.hp > 0 && this.stats.doubleStrikeChance > 0 && Math.random() < this.stats.doubleStrikeChance) {
      const d2 = Math.round(dmg * 0.85);
      this.slashArcs.push({ x: this.enemyX - 0.02, y: this.enemy.flying ? 0.50 : 0.58, life: 0.24, maxLife: 0.24, crit: true });
      this._spawnFloatingText(this.santaX + 0.04, 0.38, '⚔️ Double !', '#fbbf24', false);
      this._damageEnemy(d2, true, true);
    }
  }

  _archmageMeteor() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.audio.playElfSparkle();
    this.projectiles.push({
      type: 'meteorStar',
      x: this.enemyX - 0.18,
      y: 0.05,
      startX: this.enemyX - 0.18,
      startY: 0.05,
      targetX: this.enemyX,
      targetY: this.enemy.flying ? 0.50 : 0.62,
      t: 0,
      duration: 0.34,
      damage: Math.round(this.stats.atk * 2.1),
      isCrit: true,
      isPlayerClick: true,
    });
  }

  _reindeerStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.reindeerLunge = 0.9;
    this.projectiles.push({
      type: 'snowball',
      x: this.santaX - 0.09,
      y: 0.66,
      startX: this.santaX - 0.09,
      startY: 0.66,
      targetX: this.enemyX - 0.02,
      targetY: this.enemy.flying ? 0.52 : 0.62,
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

    this.projectiles.push({
      type: 'starBolt',
      x: this.santaX - 0.17,
      y: 0.63,
      startX: this.santaX - 0.17,
      startY: 0.63,
      targetX: this.enemyX - 0.02,
      targetY: this.enemy.flying ? 0.50 : 0.59,
      t: 0,
      duration: 0.3,
      damage: Math.max(3, Math.round(this.stats.elfDps * 1.2)),
      isCrit: Math.random() < this.stats.critChance * 0.5,
    });

    if (this.state.hp < this.stats.maxHp && this.stats.elfHeal > 0) {
      this.state.hp = Math.min(this.stats.maxHp, this.state.hp + this.stats.elfHeal);
      this._spawnSparkleBurst(this.santaX, 0.58, '#7ef5b5', 4);
    }
  }

  _bearStrike() {
    if (!this.enemy || this.enemy.hp <= 0) return;
    this.bearLunge = 1.05;
    this.audio.playPolarSlam();
    this._spawnImpactRing(this.santaX + 0.08, 0.78, '#7dd3fc', 38);

    this.projectiles.push({
      type: 'frostWave',
      x: this.santaX + 0.08,
      y: 0.72,
      startX: this.santaX + 0.08,
      startY: 0.72,
      targetX: this.enemyX - 0.02,
      targetY: this.enemy.flying ? 0.56 : 0.66,
      t: 0,
      duration: 0.28,
      damage: Math.max(6, Math.round(this.stats.bearDps * 1.6)),
      isCrit: Math.random() < this.stats.critChance * 0.6,
      isPlayerClick: true, // Polar Bear frost slam chips Boss Break bars!
    });
  }

  _enemyStrike() {
    if (!this.enemy || this.enemy.hp <= 0 || this.enemy.isRaid) return;
    this.enemyLunge = 1.0;
    this.santaHitFlash = 0.9;
    const raw = this.enemy.atk * (this.enemy.enraged ? 1.3 : 1.0) * (0.92 + Math.random() * 0.16);
    const dmg = Math.max(1, Math.round(raw * (1 - this.stats.damageReduction)));
    this.state.hp = Math.max(0, this.state.hp - dmg);
    const shielded = this.state.skills.frostShield.active > 0;
    this._spawnFloatingText(this.santaX, 0.46, shielded ? `🛡️ -${formatNum(dmg)}` : `-${formatNum(dmg)}`, shielded ? '#7dd3fc' : '#ff9494', false);
    if (this.state.hp <= 0) this._onSantaDefeated('hp');
  }

  _bossUnleashSpecial() {
    if (!this.enemy) return;
    this.enemy.charging = false;
    this.enemy.chargeProgress = 0;
    this.enemy.specialCooldown = 6.5;
    this.enemyLunge = 1.3;
    this.santaHitFlash = 1.0;
    this.screenShake = Math.max(this.screenShake, 0.38);

    const raw = this.enemy.atk * 2.35;
    const dmg = Math.max(3, Math.round(raw * (1 - this.stats.damageReduction)));
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this._spawnImpactRing(this.santaX, 0.64, '#ef4444', 56);
    this._spawnFloatingText(this.santaX, 0.40, `-${formatNum(dmg)} ⚡`, '#ff7b7b', true);
    if (this.state.hp <= 0) this._onSantaDefeated('hp');
  }

  _damageEnemy(rawDmg, isCrit, isPlayerClick = false) {
    if (!this.enemy || this.enemy.hp <= 0) return;

    const vulnMult = this.enemy.stunTimer > 0 ? 1.5 : 1.0;
    const dmg = Math.round(rawDmg * vulnMult);

    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    this.enemyHitFlash = 1.0;

    // Pinata Raid: every hit showers Candy Canes + Clochettes Magiques!
    if (this.enemy.isRaid) {
      this.raidHits += 1;
      const hitCandy = Math.max(1, Math.round((this.enemy.candyPerHit || 4) * this.stats.candyBonusMult * (isPlayerClick ? 0.55 : 0.38)));
      this.state.candy += hitCandy;
      this.raidCandyEarned += hitCandy;
      if (this.raidHits % 5 === 0) {
        this.state.bellsCurrency = (this.state.bellsCurrency || 0) + 1;
        this.raidBellsEarned += 1;
        this._spawnFloatingText(this.enemyX + (Math.random() - 0.5) * 0.08, 0.34, '+1 🔔', '#fbbf24', true);
      }
    }

    if (this.enemy.isBoss && !this.enemy.isRaid && this.enemy.charging && this.enemy.hp > 0) {
      const breakDmg = (isPlayerClick ? dmg * 1.9 : dmg * 0.85) * (this.stats.breakMult || 1);
      this.enemy.breakHp = Math.max(0, this.enemy.breakHp - breakDmg);
      if (this.enemy.breakHp <= 0) {
        this.enemy.charging = false;
        this.enemy.chargeProgress = 0;
        this.enemy.specialCooldown = 7.8;
        this.enemy.stunTimer = 2.6;
        this.state.bossesBroken += 1;
        this._addFever(18);
        this.audio.playBossBreak();
        this.screenShake = Math.max(this.screenShake, 0.4);
        this._spawnImpactRing(this.enemyX, 0.6, '#7dd3fc', 76);
        this._spawnSparkleBurst(this.enemyX, 0.56, '#7dd3fc', 24);
        this._spawnFloatingText(this.enemyX, 0.36, '💥 BRISÉ ! +50%', '#7dd3fc', true);
        this.logMessage = `Attaque de ${this.enemy.name} interrompue ! Étourdi (+50% dégâts) !`;
      }
    }

    if (isCrit) {
      this.screenShake = Math.max(this.screenShake, 0.24);
      this._spawnImpactRing(this.enemyX - 0.02, 0.62, '#ffd984', 44);
    }

    this.audio.playHit(isCrit);
    this._spawnSparkleBurst(this.enemyX - 0.02, 0.62, isCrit ? '#ffd984' : '#ffffff', isCrit ? 12 : 5);
    this._spawnFloatingText(
      this.enemyX + (Math.random() - 0.5) * 0.06,
      0.44 + (Math.random() - 0.5) * 0.05,
      `${formatNum(dmg)}${isCrit ? ' !' : ''}`,
      isCrit ? '#ffd984' : '#ffffff',
      isCrit
    );

    if (this.enemy.hp <= 0) {
      this._onEnemyDefeated();
    }
  }

  _updateEffects(step) {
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
        const arcHeight =
          p.type === 'deliveryGift'
            ? 0.34
            : p.type === 'meteorStar'
              ? 0.02
              : p.type === 'frostWave'
                ? 0.03
                : p.type === 'starBolt'
                  ? 0.11
                  : 0.14;
        p.y = p.startY + (p.targetY - p.startY) * clamped - Math.sin(clamped * Math.PI) * arcHeight;

        if ((p.type === 'starBolt' || p.type === 'frostWave' || p.type === 'meteorStar') && Math.random() < 0.7) {
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: -0.02,
            vy: -0.02,
            size: p.type === 'meteorStar' ? 4.0 : p.type === 'frostWave' ? 3.2 : 2.2,
            color: p.type === 'meteorStar' ? '#c4b5fd' : p.type === 'frostWave' ? '#7dd3fc' : '#ffe588',
            life: 0.26,
            maxLife: 0.26,
          });
        }

        if (p.t >= 1) {
          if (p.type === 'deliveryGift') {
            this._spawnImpactRing(p.targetX, p.targetY, '#ffd984', 44);
            this._spawnSparkleBurst(p.targetX, p.targetY, '#ffd984', 14);
            this._spawnSparkleBurst(p.targetX, p.targetY, '#ef4444', 6);
            this._spawnFloatingText(p.targetX, p.targetY - 0.06, '🎁 Livré !', '#8ff0ba', true);
          } else if (p.damage && this.enemy && this.phase === 'combat') {
            if (p.type === 'frostWave' || p.type === 'meteorStar') {
              const col = p.type === 'meteorStar' ? '#c4b5fd' : '#7dd3fc';
              this._spawnImpactRing(p.targetX, p.targetY, col, p.type === 'meteorStar' ? 58 : 46);
              this._spawnSparkleBurst(p.targetX, p.targetY, col, 16);
            }
            this._damageEnemy(p.damage, p.isCrit, Boolean(p.isPlayerClick));
          } else {
            this._spawnSparkleBurst(p.x, p.y, '#8bd4f4', 6);
          }
          this.projectiles.splice(i, 1);
        }
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= step;
      ft.y -= step * 0.24;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= step;
      pt.x += pt.vx * step;
      pt.y += pt.vy * step;
      pt.vy += 0.44 * step;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= step;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }

    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      this.impactRings[i].life -= step;
      if (this.impactRings[i].life <= 0) this.impactRings.splice(i, 1);
    }

    for (let i = this.tapRipples.length - 1; i >= 0; i--) {
      this.tapRipples[i].life -= step;
      if (this.tapRipples[i].life <= 0) this.tapRipples.splice(i, 1);
    }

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
          frostShield: { ...fresh.skills.frostShield, ...(parsed.skills?.frostShield || {}) },
        },
        unlockedRelics: Array.isArray(parsed.unlockedRelics) ? parsed.unlockedRelics : [],
        discoveredEnemies: Array.isArray(parsed.discoveredEnemies) ? parsed.discoveredEnemies : [],
      };

      if (!SANTA_CLASSES[this.state.heroClass]) {
        this.state.heroClass = 'novice';
      }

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
        const gainedBells = Math.min(40, Math.floor(awaySec / 55));
        this.state.candy += gainedCandy;
        this.state.giftsDelivered += gainedGifts;
        this.state.totalGiftsDelivered += gainedGifts;
        this.state.bellsCurrency = (this.state.bellsCurrency || 0) + gainedBells;
        const mins = Math.max(1, Math.floor(awaySec / 60));
        this.showToast(`❄️ Bon retour (${mins} min) : +${formatNum(gainedCandy)} 🍬 & +${gainedBells} 🔔 !`);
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
    this.raidActive = false;
    this.raidTimer = 0;
    this.bossTimer = 0;
    this.goldenSleigh = null;
    this.lastChestResult = null;
    this.recalcDerived(true);
    this._startNextEncounter(true);
    this.showToast('✨ Nouvelle tournée commencée !');
    this.save();
  }
}
