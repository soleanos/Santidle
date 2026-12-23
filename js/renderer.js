/* ==========================================================================
   Santidle v3 — High-DPI Mobile-First Parallax Renderer,
   3 Companions, Flying Bosses, Frost Shield Dome & Boss Intro Banner
   ========================================================================== */

import { ASSET_MANIFEST, SANTA_CLASSES, getBiomeForStage, formatNum } from './data.js';

export class SantidleRenderer {
  constructor(canvas, snowCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.snowCanvas = snowCanvas;
    this.snowCtx = snowCanvas ? snowCanvas.getContext('2d') : null;

    this.images = {};
    this.loaded = false;
    this.time = 0;

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.arenaFlakes = Array.from({ length: 48 }, () => this._makeFlake(true));
    this.bgFlakes = Array.from({ length: 65 }, () => this._makeFlake(false));
    this.ambientMotes = Array.from({ length: 26 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.85,
      r: 1.5 + Math.random() * 2.5,
      vy: -0.04 - Math.random() * 0.06,
      phase: Math.random() * Math.PI * 2,
    }));

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(this.canvas.parentElement);
    window.addEventListener('resize', () => this.resizeSnow());

    this.resize();
    this.resizeSnow();
  }

  _makeFlake(forArena) {
    return {
      x: Math.random(),
      y: Math.random(),
      r: forArena ? 1.1 + Math.random() * 2.2 : 1.0 + Math.random() * 2.4,
      vy: forArena ? 0.14 + Math.random() * 0.22 : 0.025 + Math.random() * 0.05,
      vx: forArena ? -0.04 - Math.random() * 0.06 : (Math.random() - 0.5) * 0.018,
      alpha: 0.35 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
    };
  }

  async loadAssets() {
    const entries = Object.entries(ASSET_MANIFEST);
    await Promise.all(
      entries.map(
        ([key, src]) =>
          new Promise((resolve) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
              this.images[key] = img;
              resolve();
            };
            img.onerror = () => resolve();
            img.src = src;
          })
      )
    );
    this.loaded = true;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(300, Math.floor(rect.width));
    this.height = Math.max(130, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this._lastEngine) {
      this._renderArena(this._lastEngine, 0);
    }
  }

  resizeSnow() {
    if (!this.snowCanvas || !this.snowCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.snowW = window.innerWidth;
    this.snowH = window.innerHeight;
    this.snowCanvas.width = Math.floor(this.snowW * dpr);
    this.snowCanvas.height = Math.floor(this.snowH * dpr);
    this.snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(engine, dt) {
    this._lastEngine = engine;
    this.time += dt;
    this._renderAmbientSnow(dt);
    this._renderArena(engine, dt);
  }

  _renderAmbientSnow(dt) {
    if (!this.snowCtx) return;
    const ctx = this.snowCtx;
    const w = this.snowW;
    const h = this.snowH;
    ctx.clearRect(0, 0, w, h);

    const speed = this.reducedMotion ? 0.15 : 1;
    ctx.fillStyle = '#ffffff';
    for (const f of this.bgFlakes) {
      f.y += f.vy * dt * speed;
      f.x += (f.vx + Math.sin(this.time * 0.8 + f.phase) * 0.008) * dt * speed;
      if (f.y > 1.03) {
        f.y = -0.03;
        f.x = Math.random();
      }
      if (f.x < -0.02) f.x = 1.02;
      if (f.x > 1.02) f.x = -0.02;

      ctx.globalAlpha = f.alpha * 0.45;
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _renderArena(engine, dt) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const biome = getBiomeForStage(engine.state.stage);
    const groundY = Math.round(h * biome.groundLineRatio);
    // Reserve clean headroom at top for floating mobile HUD bar
    const hudSafeTop = w < 440 ? 98 : w < 720 ? 78 : 66;

    ctx.save();

    if (engine.screenShake > 0 && !this.reducedMotion) {
      const mag = engine.screenShake * 5.5;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Seamless Parallax Backdrop
    this._drawScrollingBackground(ctx, w, h, biome, engine.scrollOffset);

    // 2. Top sky subtle contrast gradient for floating HUD readability
    const topHudGrad = ctx.createLinearGradient(0, 0, 0, hudSafeTop + 26);
    topHudGrad.addColorStop(0, 'rgba(6, 13, 28, 0.72)');
    topHudGrad.addColorStop(0.68, 'rgba(6, 13, 28, 0.28)');
    topHudGrad.addColorStop(1, 'rgba(6, 13, 28, 0)');
    ctx.fillStyle = topHudGrad;
    ctx.fillRect(0, 0, w, hudSafeTop + 26);

    // 3. Fever Golden Sky Shimmer
    if (engine.feverActive > 0) {
      const pulse = 0.12 + Math.sin(this.time * 6) * 0.05;
      const fGrad = ctx.createLinearGradient(0, 0, 0, h);
      fGrad.addColorStop(0, `rgba(255, 217, 132, ${pulse + 0.08})`);
      fGrad.addColorStop(0.5, `rgba(255, 190, 90, ${pulse * 0.45})`);
      fGrad.addColorStop(1, 'rgba(255, 180, 70, 0)');
      ctx.fillStyle = fGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // 4. Biome-specific drifting ambient motes
    this._drawBiomeMotes(ctx, w, h, biome, dt);

    // 5. Flying Golden Sleigh Sky Event
    if (engine.goldenSleigh && !engine.goldenSleigh.caught) {
      this._drawGoldenSleigh(ctx, engine.goldenSleigh, w, h, hudSafeTop);
    }

    // 6. Subtle Ground Depth Gradient
    const groundGrad = ctx.createLinearGradient(0, groundY - 24, 0, h);
    groundGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    groundGrad.addColorStop(1, 'rgba(5, 10, 22, 0.56)');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, groundY - 24, w, h - groundY + 24);

    const isCompactW = w < 540;
    const availH = Math.max(96, groundY - hudSafeTop - 22);
    const unitSize = Math.min(availH * 0.64, w * (isCompactW ? 0.21 : 0.145), 132);
    const santaScreenX = (isCompactW ? 0.34 : engine.santaX) * w;
    const reindeerGap = isCompactW ? 0.135 : 0.095;
    const elfGap = isCompactW ? 0.245 : 0.175;
    const bearAhead = isCompactW ? 0.115 : 0.082;

    const isMoving =
      engine.phase === 'travel' ||
      engine.phase === 'approach_house' ||
      (engine.phase === 'combat' && engine.enemyX > 0.72);
    const speedMul =
      (engine.state.skills.rudolphTurbo.active > 0 ? 1.55 : 1) *
      (engine.feverActive > 0 ? 1.25 : 1);

    // 7. Christmas Cottage & Chimney Smoke
    if (engine.phase === 'approach_house' || engine.phase === 'delivering') {
      const hx = engine.houseX * w;
      const houseSize = unitSize * 1.38;

      for (const sm of engine.chimneySmoke) {
        const a = Math.max(0, (sm.life / sm.maxLife) * 0.45);
        ctx.save();
        ctx.fillStyle = `rgba(232, 240, 250, ${a})`;
        ctx.beginPath();
        ctx.arc(sm.x * w, sm.y * h, sm.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      this._drawShadow(ctx, hx, groundY + 4, houseSize * 0.48, 10);
      this._drawAdditiveGlow(ctx, hx, groundY - houseSize * 0.44, houseSize * 0.85, 'rgba(255, 210, 118, 0.34)');
      this._drawSprite(ctx, 'chimney_house', hx, groundY + 6, houseSize, 0, 0, 1, 1);
    }

    // 8. Workshop Elf Companion
    if (engine.state.upgrades.elf > 0) {
      const ex = Math.max(22, santaScreenX - elfGap * w) + engine.elfLunge * 14;
      const wave = isMoving ? Math.sin(this.time * 11 * speedMul + 2.1) : Math.sin(this.time * 3.8 + 1);
      const bob = isMoving ? Math.abs(wave) * 6.5 : wave * 2.2;
      const sqY = isMoving ? 1 - Math.abs(wave) * 0.05 : 1;
      const elfSize = unitSize * 0.64;

      this._drawShadow(ctx, ex, groundY + 2, elfSize * 0.36, 5.5);
      this._drawAdditiveGlow(ctx, ex + elfSize * 0.32, groundY - bob - elfSize * 0.62, 24, 'rgba(255, 232, 130, 0.32)');
      this._drawSprite(ctx, 'helper_elf', ex, groundY - bob, elfSize, engine.elfLunge * 0.12, 0, 1 / sqY, sqY);
    }

    // 9. Rudolph Companion
    if (engine.state.upgrades.reindeer > 0) {
      const rx = Math.max(32, santaScreenX - reindeerGap * w) + engine.reindeerLunge * 16;
      const wave = isMoving ? Math.sin(this.time * 10.2 * speedMul + 1.1) : Math.sin(this.time * 3.5);
      const bob = isMoving ? Math.abs(wave) * 7.5 : wave * 2.5;
      const sqY = isMoving ? 1 - Math.abs(wave) * 0.045 : 1;
      const rSize = unitSize * 0.70;

      this._drawShadow(ctx, rx, groundY + 2, rSize * 0.38, 6);
      this._drawSprite(ctx, 'reindeer', rx, groundY - bob, rSize, engine.reindeerLunge * 0.1, 0, 1 / sqY, sqY);
      this._drawAdditiveGlow(ctx, rx + rSize * 0.36, groundY - bob - rSize * 0.56, 15, 'rgba(255, 72, 72, 0.45)');
    }

    // 10. Santa Claus Hero (+ Frost Shield Barrier!)
    {
      const sx = santaScreenX + engine.santaLunge * (isCompactW ? 16 : 24);
      const wave = isMoving ? Math.sin(this.time * 9.5 * speedMul) : Math.sin(this.time * 3.2);
      const bob = isMoving ? Math.abs(wave) * 7.5 : wave * 2.2;
      const sqY = isMoving ? 1 - Math.abs(wave) * 0.055 : 1 + engine.santaLunge * 0.06;
      const tilt = engine.santaLunge * 0.15 + (isMoving ? wave * 0.045 : 0);

      const clsDef = SANTA_CLASSES[engine.state.heroClass] || SANTA_CLASSES.novice;
      if (clsDef.aura) {
        this._drawAdditiveGlow(ctx, sx, groundY - unitSize * 0.44, unitSize * 0.72, clsDef.aura);
      }
      if (engine.feverActive > 0) {
        this._drawAdditiveGlow(ctx, sx, groundY - unitSize * 0.45, unitSize * 0.82, 'rgba(255, 217, 132, 0.38)');
      } else if (engine.state.skills.rudolphTurbo.active > 0) {
        this._drawAdditiveGlow(ctx, sx, groundY - unitSize * 0.42, unitSize * 0.65, 'rgba(255, 217, 132, 0.3)');
      }
      if (engine.state.skills.hotCocoa.active > 0) {
        this._drawAdditiveGlow(ctx, sx, groundY - unitSize * 0.42, unitSize * 0.58, 'rgba(92, 224, 152, 0.28)');
      }

      this._drawShadow(ctx, sx, groundY + 3, unitSize * 0.42, 8);
      ctx.save();
      if (engine.phase === 'recovering') {
        ctx.globalAlpha = 0.62 + Math.sin(this.time * 14) * 0.2;
      }
      this._drawSprite(ctx, engine.getSantaSpriteKey(), sx, groundY - bob, unitSize, tilt, engine.santaHitFlash, 1 / sqY, sqY);
      ctx.restore();

      // Frost Shield crystalline energy dome around Santa
      if (engine.state.skills.frostShield.active > 0) {
        const shieldR = unitSize * 0.62;
        const scy = groundY - unitSize * 0.48;
        ctx.save();
        const sg = ctx.createRadialGradient(sx, scy, shieldR * 0.25, sx, scy, shieldR);
        sg.addColorStop(0, 'rgba(125, 211, 252, 0.06)');
        sg.addColorStop(0.75, 'rgba(56, 189, 248, 0.22)');
        sg.addColorStop(1, 'rgba(186, 230, 253, 0.55)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, scy, shieldR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(186, 230, 253, ${0.65 + Math.sin(this.time * 8) * 0.25})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 11. Barnabé the Armored Polar Bear Companion (marches slightly ahead as Vanguard Tank!)
    if (engine.state.upgrades.polarBear > 0) {
      const bx = santaScreenX + bearAhead * w + engine.bearLunge * 18;
      const wave = isMoving ? Math.sin(this.time * 8.4 * speedMul + 0.5) : Math.sin(this.time * 2.8);
      const bob = isMoving ? Math.abs(wave) * 5.5 : wave * 1.8;
      const sqY = isMoving ? 1 - Math.abs(wave) * 0.04 : 1;
      const bearSize = unitSize * 0.66;

      this._drawShadow(ctx, bx, groundY + 4, bearSize * 0.48, 6.5);
      this._drawAdditiveGlow(ctx, bx, groundY - bearSize * 0.42, bearSize * 0.56, 'rgba(125, 211, 252, 0.22)');
      this._drawSprite(ctx, 'helper_polar_bear', bx, groundY + 2 - bob, bearSize, engine.bearLunge * 0.14, 0, 1 / sqY, sqY);
    }

    // 12. Active Enemy / Boss + Flying Hover + Telegraph Ring & Stun Stars
    if (engine.enemy && engine.phase === 'combat') {
      const en = engine.enemy;
      const knockback = engine.enemyHitFlash * 9;
      const mappedEnemyNorm = isCompactW ? Math.min(1.08, engine.enemyX + 0.06) : engine.enemyX;
      const ex = mappedEnemyNorm * w - engine.enemyLunge * (isCompactW ? 16 : 24) + knockback;
      const eSize = Math.min(unitSize * en.scale, availH * (en.isBoss ? 0.84 : 0.72));
      const hoverLift = en.flying ? Math.min(28, h * 0.11) + Math.sin(this.time * 4.5) * 6 : 0;
      const bob = en.stunTimer > 0 ? 0 : en.flying ? 0 : Math.sin(this.time * 4.2 + 0.7) * 3;
      const tilt =
        en.stunTimer > 0
          ? Math.sin(this.time * 18) * 0.06
          : -engine.enemyLunge * 0.14 + engine.enemyHitFlash * 0.08;

      if (en.isBoss) {
        this._drawAdditiveGlow(
          ctx,
          ex,
          groundY - hoverLift - eSize * 0.45,
          eSize * 0.72,
          en.isRaid ? 'rgba(255, 217, 132, 0.44)' : en.charging ? 'rgba(255, 110, 64, 0.42)' : 'rgba(220, 52, 60, 0.25)'
        );
      }

      if (en.isBoss && en.charging) {
        const ringR = eSize * (0.42 + en.chargeProgress * 0.28);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 196, 86, ${0.45 + Math.sin(this.time * 18) * 0.3})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(ex, groundY + 2, ringR, ringR * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      this._drawShadow(
        ctx,
        ex,
        groundY + 3,
        eSize * (en.flying ? 0.34 : 0.42),
        en.isBoss ? 10 : 7.5
      );
      this._drawSprite(ctx, en.sprite, ex, groundY - hoverLift - bob, eSize, tilt, engine.enemyHitFlash, 1, 1);

      if (en.stunTimer > 0) {
        const sy = groundY - hoverLift - eSize + 8;
        for (let i = 0; i < 3; i++) {
          const ang = this.time * 5.5 + (i * Math.PI * 2) / 3;
          this._drawStar(ctx, ex + Math.cos(ang) * 26, sy + Math.sin(ang) * 6, 6, '#ffd984');
        }
      }

      if (engine.bossBannerTimer <= 0.25) {
        const hudY = Math.max(hudSafeTop + 18, groundY - hoverLift - eSize - 26);
        const timerSec = en.isRaid ? engine.raidTimer : en.isBoss ? engine.bossTimer : 0;
        this._drawEnemyHud(ctx, en, ex, hudY, w, timerSec);
      }
    }

    // 13. Shockwave Impact Rings & Tap Ripples
    for (const ring of engine.impactRings) {
      const p = 1 - ring.life / ring.maxLife;
      const rad = 10 + p * ring.maxRadius;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.78;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1.5, 4.5 * (1 - p));
      ctx.beginPath();
      ctx.arc(ring.x * w, ring.y * h, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const rp of engine.tapRipples) {
      const p = 1 - rp.life / rp.maxLife;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.55;
      ctx.strokeStyle = '#ffe588';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.x * w, rp.y * h, 6 + p * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 14. Candy-Cane Slash Arcs
    for (const arc of engine.slashArcs) {
      const alpha = arc.life / arc.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.crit ? '#ffd984' : '#ffffff';
      ctx.lineWidth = arc.crit ? 5 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(arc.x * w, arc.y * h, 28 + (1 - alpha) * 18, -Math.PI * 0.55, Math.PI * 0.45);
      ctx.stroke();
      ctx.restore();
    }

    // 15. Flying Projectiles (Gifts, Rain Gifts, Snowballs, Elf Stars, Archmage Meteors, Polar Frost Waves)
    for (const p of engine.projectiles) {
      if (p.delay && p.delay > 0) continue;
      const px = p.x * w;
      const py = p.y * h;
      if (p.type === 'snowball') {
        ctx.save();
        ctx.fillStyle = '#e8f7ff';
        ctx.shadowColor = '#8bd4f4';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'frostWave') {
        ctx.save();
        ctx.translate(px, py);
        ctx.strokeStyle = '#e0f2fe';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'meteorStar') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(this.time * 12);
        ctx.shadowColor = '#a78bfa';
        ctx.shadowBlur = 16;
        this._drawStar(ctx, 0, 0, 14, '#e9d5ff');
        this._drawStar(ctx, 0, 0, 8, '#fbbf24');
        ctx.restore();
      } else if (p.type === 'starBolt') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(this.time * 10);
        this._drawStar(ctx, 0, 0, 9.5, '#ffe588');
        ctx.restore();
      } else {
        const gSize = p.type === 'rainGift' ? 34 : 28;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(this.time * 7);
        const giftImg = this.images.gift;
        if (giftImg) {
          ctx.drawImage(giftImg, -gSize / 2, -gSize / 2, gSize, gSize);
        } else {
          ctx.fillStyle = '#cf2d35';
          ctx.fillRect(-10, -10, 20, 20);
        }
        ctx.restore();
      }
    }

    // 16. Sparkle & Snow Particles
    for (const pt of engine.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x * w, pt.y * h, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 17. Foreground Parallax Snowdrifts
    this._drawForegroundParallax(ctx, w, h, engine.scrollOffset, biome);

    // 18. Foreground Drifting Arena Snowflakes
    this._drawArenaSnow(ctx, w, h, dt, isMoving);

    // 19. Live Combo Pill (positioned cleanly below Top HUD!)
    if (engine.combo >= 2) {
      this._drawComboBadge(ctx, engine.combo, engine.feverActive > 0, hudSafeTop + 6);
    }

    // 20. Boss Incoming Cinematic Banner
    if (engine.bossBannerTimer > 0) {
      this._drawBossBanner(ctx, w, h, engine.bossBannerName, engine.bossBannerTimer, hudSafeTop);
    }

    // 21. Floating Combat Numbers
    for (const ft of engine.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      const fx = ft.x * w;
      const fy = Math.max(hudSafeTop + 14, ft.y * h);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = ft.big
        ? '800 18px "Fredoka", "Nunito", sans-serif'
        : '800 14px "Nunito", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 14, 28, 0.94)';
      ctx.strokeText(ft.text, fx, fy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, fx, fy);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawBossBanner(ctx, w, h, bossName, timer, hudSafeTop = 70) {
    const fade = Math.min(1, timer * 2.4, (2.0 - timer) * 4.5);
    const cy = Math.max(hudSafeTop + 30, Math.round(h * 0.42));
    const bh = 46;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    const grad = ctx.createLinearGradient(0, cy - bh / 2, w, cy - bh / 2);
    grad.addColorStop(0, 'rgba(130, 14, 24, 0)');
    grad.addColorStop(0.2, 'rgba(155, 22, 34, 0.92)');
    grad.addColorStop(0.8, 'rgba(155, 22, 34, 0.92)');
    grad.addColorStop(1, 'rgba(130, 14, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, cy - bh / 2, w, bh);

    ctx.strokeStyle = 'rgba(255, 217, 132, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, cy - bh / 2);
    ctx.lineTo(w * 0.9, cy - bh / 2);
    ctx.moveTo(w * 0.1, cy + bh / 2);
    ctx.lineTo(w * 0.9, cy + bh / 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11px "Nunito", sans-serif';
    ctx.fillStyle = '#ffe588';
    ctx.fillText('⚠️  BOSS DU NIVEAU  ⚠️', w / 2, cy - 9);

    ctx.font = '700 17px "Fredoka", sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(24, 6, 10, 0.9)';
    ctx.strokeText(bossName, w / 2, cy + 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(bossName, w / 2, cy + 10);
    ctx.restore();
  }

  _drawScrollingBackground(ctx, w, h, biome, scrollOffset) {
    const img = this.images[biome.bgKey];
    if (!img) {
      ctx.fillStyle = '#0c1c36';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    const aspect = img.width / img.height;
    const drawH = Math.max(h, Math.min(h * 1.18, w / aspect));
    const drawW = Math.ceil(drawH * aspect);
    const yOffset = Math.floor(h - drawH);
    const cycleW = drawW * 2;
    const shift = ((scrollOffset * 0.55) % cycleW + cycleW) % cycleW;

    ctx.imageSmoothingEnabled = true;
    const startTile = Math.floor(-shift / drawW);
    for (let t = startTile - 1; (t * drawW - shift) < w + drawW; t++) {
      const x = Math.floor(t * drawW - shift);
      const mirrored = ((t % 2) + 2) % 2 === 1;
      ctx.save();
      if (mirrored) {
        ctx.translate(x + drawW, yOffset);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, drawW + 1, Math.ceil(drawH));
      } else {
        ctx.drawImage(img, x, yOffset, drawW + 1, Math.ceil(drawH));
      }
      ctx.restore();
    }

    if (biome.skyTint) {
      ctx.fillStyle = biome.skyTint;
      ctx.fillRect(0, 0, w, h);
    }
  }

  _drawBiomeMotes(ctx, w, h, biome, dt) {
    const mult = this.reducedMotion ? 0.15 : 1;
    ctx.save();
    for (const m of this.ambientMotes) {
      m.y += m.vy * dt * mult;
      m.x += Math.sin(this.time * 1.4 + m.phase) * 0.015 * dt * mult;
      if (m.y < -0.05) {
        m.y = 0.92;
        m.x = Math.random();
      }
      const glow = 0.25 + Math.sin(this.time * 3 + m.phase) * 0.2;
      ctx.globalAlpha = Math.max(0.08, glow);
      ctx.fillStyle = biome.ambientColor;
      ctx.beginPath();
      if (biome.particleStyle === 'crystals') {
        const px = m.x * w;
        const py = m.y * h;
        const r = m.r * 1.3;
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r * 0.7, py);
        ctx.lineTo(px, py + r);
        ctx.lineTo(px - r * 0.7, py);
        ctx.closePath();
      } else {
        ctx.arc(m.x * w, m.y * h, biome.particleStyle === 'steam' ? m.r * 1.9 : m.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  _drawGoldenSleigh(ctx, sl, w, h, hudSafeTop) {
    const sx = sl.x * w;
    const sy = Math.max(hudSafeTop + 26, sl.y * h);
    const size = Math.min(h * 0.28, 66);

    this._drawAdditiveGlow(ctx, sx, sy, size * 0.95, 'rgba(255, 217, 132, 0.46)');

    const img = this.images.golden_sleigh;
    if (img) {
      const aspect = img.width / img.height;
      const drawH = size;
      const drawW = drawH * aspect;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.sin(this.time * 5) * 0.05);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    ctx.save();
    ctx.font = '800 11px "Nunito", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(10, 16, 30, 0.92)';
    ctx.strokeText('✨ Traîneau Doré !', sx, sy + size * 0.56);
    ctx.fillStyle = '#ffe588';
    ctx.fillText('✨ Traîneau Doré !', sx, sy + size * 0.56);
    ctx.restore();
  }

  _drawForegroundParallax(ctx, w, h, scrollOffset, biome) {
    const tileW = 260;
    const shift = ((scrollOffset * 1.15) % tileW + tileW) % tileW;
    ctx.save();
    ctx.fillStyle =
      biome.id === 'workshop'
        ? 'rgba(28, 16, 8, 0.36)'
        : biome.id === 'krampus_lair'
          ? 'rgba(20, 12, 24, 0.42)'
          : biome.id === 'crystal_cavern'
            ? 'rgba(120, 215, 255, 0.22)'
            : 'rgba(220, 236, 255, 0.22)';
    for (let x = -shift - tileW; x < w + tileW; x += tileW) {
      ctx.beginPath();
      ctx.ellipse(x + 80, h + 4, 95, 12, 0, Math.PI, Math.PI * 2);
      ctx.ellipse(x + 210, h + 5, 72, 9, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawComboBadge(ctx, combo, isFever, topY) {
    const label = isFever ? `🔥 FÉERIE ×${combo}` : `COMBO ×${combo}`;
    ctx.save();
    ctx.font = '800 12px "Fredoka", "Nunito", sans-serif';
    const textW = ctx.measureText(label).width;
    const padX = 10;
    const bx = 12;
    const by = topY;
    const bw = textW + padX * 2;
    const bh = 24;

    ctx.fillStyle = isFever ? 'rgba(217, 119, 6, 0.92)' : 'rgba(12, 24, 46, 0.85)';
    this._roundRect(ctx, bx, by, bw, bh, 999);
    ctx.fill();
    ctx.strokeStyle = isFever ? '#fef08a' : '#f59e0b';
    ctx.lineWidth = 1.6;
    this._roundRect(ctx, bx, by, bw, bh, 999);
    ctx.stroke();

    ctx.fillStyle = isFever ? '#fffdf0' : '#ffd984';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + padX, by + bh / 2 + 0.5);
    ctx.restore();
  }

  _drawSprite(ctx, key, centerX, bottomY, targetHeight, tilt = 0, hitFlash = 0, scaleX = 1, scaleY = 1) {
    const img = this.images[key];
    if (!img) return;

    const aspect = img.width / img.height;
    const drawH = targetHeight;
    const drawW = drawH * aspect;

    ctx.save();
    ctx.translate(centerX, bottomY);
    if (tilt) ctx.rotate(tilt);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);

    ctx.imageSmoothingEnabled = true;
    if (hitFlash > 0.15) {
      ctx.filter = `brightness(${1 + hitFlash * 1.35})`;
    }
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  }

  _drawShadow(ctx, x, y, rx, ry) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 22, 0.46)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawAdditiveGlow(ctx, x, y, radius, color) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 4, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawStar(ctx, cx, cy, outerR, color) {
    const innerR = outerR * 0.46;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawEnemyHud(ctx, enemy, x, y, canvasW, timerSec = 0) {
    const barW = enemy.isBoss ? Math.min(188, canvasW * 0.5) : Math.min(132, canvasW * 0.36);
    const barH = enemy.isBoss ? 10 : 8;
    const clampedX = Math.max(barW / 2 + 10, Math.min(canvasW - barW / 2 - 10, x));
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

    ctx.save();
    const prefix = enemy.isRaid ? '🎊 ' : enemy.isBoss ? '👑 ' : '';
    const stunTag = enemy.stunTimer > 0 ? ' [ÉTOURDI]' : '';
    const timeTag = timerSec > 0 ? ` · ⏱️${Math.ceil(timerSec)}s` : '';
    const label = `${prefix}${enemy.name}${stunTag}${timeTag}`;
    ctx.font = enemy.isBoss
      ? '700 12px "Fredoka", "Nunito", sans-serif'
      : '800 11px "Nunito", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(6, 12, 24, 0.95)';
    ctx.strokeText(label, clampedX, y - 5);
    const urgent = !enemy.isRaid && timerSec > 0 && timerSec <= 8;
    ctx.fillStyle = enemy.stunTimer > 0 ? '#7dd3fc' : urgent ? '#fb7185' : enemy.isBoss ? '#ffd984' : '#ffffff';
    ctx.fillText(label, clampedX, y - 5);

    const bx = clampedX - barW / 2;
    const by = y;
    ctx.fillStyle = 'rgba(6, 12, 24, 0.9)';
    this._roundRect(ctx, bx - 1.5, by - 1.5, barW + 3, barH + 3, 6);
    ctx.fill();

    if (ratio > 0) {
      const grad = ctx.createLinearGradient(bx, by, bx + barW, by);
      if (enemy.isRaid) {
        grad.addColorStop(0, '#a855f7');
        grad.addColorStop(1, '#fbbf24');
      } else if (enemy.isBoss) {
        grad.addColorStop(0, '#dc2626');
        grad.addColorStop(1, '#f59e0b');
      } else {
        grad.addColorStop(0, '#dc2626');
        grad.addColorStop(1, '#f87171');
      }
      ctx.fillStyle = grad;
      this._roundRect(ctx, bx, by, Math.max(4, barW * ratio), barH, 5);
      ctx.fill();
    }

    ctx.strokeStyle = enemy.isBoss ? 'rgba(255, 217, 132, 0.85)' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.2;
    this._roundRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 5.5);
    ctx.stroke();

    // HP number centered on/under bar
    ctx.font = '800 9.5px "Nunito", sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeText(`${formatNum(enemy.hp)} / ${formatNum(enemy.maxHp)}`, clampedX, by + barH + 10);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`${formatNum(enemy.hp)} / ${formatNum(enemy.maxHp)}`, clampedX, by + barH + 10);

    if (enemy.isBoss && enemy.charging) {
      const cy = by + barH + 14;
      const chH = 7;
      const breakRatio = Math.max(0, Math.min(1, enemy.breakHp / enemy.breakMax));
      ctx.fillStyle = 'rgba(6, 12, 24, 0.9)';
      this._roundRect(ctx, bx, cy, barW, chH, 4);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      this._roundRect(ctx, bx, cy, Math.max(4, barW * breakRatio), chH, 4);
      ctx.fill();

      ctx.font = '800 10.5px "Nunito", sans-serif';
      ctx.strokeText(`⚡ ${enemy.specialName} — Tapez !`, clampedX, cy + 17);
      ctx.fillStyle = '#ffe588';
      ctx.fillText(`⚡ ${enemy.specialName} — Tapez !`, clampedX, cy + 17);
    }

    ctx.restore();
  }

  _drawArenaSnow(ctx, w, h, dt, fastScroll) {
    const mult = this.reducedMotion ? 0.15 : 1;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (const f of this.arenaFlakes) {
      f.y += f.vy * dt * mult;
      f.x += (f.vx - (fastScroll ? 0.2 : 0.02)) * dt * mult;
      if (f.y > 1.05) {
        f.y = -0.05;
        f.x = Math.random();
      }
      if (f.x < -0.05) f.x = 1.05;
      ctx.globalAlpha = f.alpha * 0.65;
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }
}
