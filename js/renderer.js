/* ==========================================================================
   Santidle — High-DPI Taskbar Hero Canvas Renderer & Ambient Snowfield
   ========================================================================== */

import { ASSET_MANIFEST, getBiomeForStage, formatNum } from './data.js';

export class SantidleRenderer {
  constructor(canvas, snowCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.snowCanvas = snowCanvas;
    this.snowCtx = snowCanvas.getContext('2d');

    this.images = {};
    this.loaded = false;
    this.time = 0;

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.arenaFlakes = Array.from({ length: 42 }, () => this._makeFlake(true));
    this.bgFlakes = Array.from({ length: 75 }, () => this._makeFlake(false));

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
      r: forArena ? 1.1 + Math.random() * 2.1 : 1.0 + Math.random() * 2.6,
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
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(120, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this._lastEngine) {
      this._renderArena(this._lastEngine, 0);
    }
  }

  resizeSnow() {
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

      ctx.globalAlpha = f.alpha * 0.55;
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

    ctx.save();

    // Subtle micro screen shake on crits & gift rain
    if (engine.screenShake > 0 && !this.reducedMotion) {
      const mag = engine.screenShake * 5;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Seamless Parallax Backdrop
    this._drawScrollingBackground(ctx, w, h, biome, engine.scrollOffset);

    // 2. Subtle Warm Ground Path Glow
    const groundGrad = ctx.createLinearGradient(0, groundY - 20, 0, h);
    groundGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    groundGrad.addColorStop(1, 'rgba(6, 12, 24, 0.36)');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, groundY - 20, w, h - groundY + 20);

    // Compute proportional sprite height relative to taskbar strip height
    const unitSize = Math.min(h * 0.56, 138);

    // 3. Christmas Cottage & Chimney (during approach / delivery)
    if (engine.phase === 'approach_house' || engine.phase === 'delivering') {
      const hx = engine.houseX * w;
      const houseSize = unitSize * 1.38;
      this._drawShadow(ctx, hx, groundY + 4, houseSize * 0.48, 10);

      // Warm hearth beacon glow around house
      const glow = ctx.createRadialGradient(hx, groundY - houseSize * 0.45, 8, hx, groundY - houseSize * 0.45, houseSize * 0.8);
      glow.addColorStop(0, 'rgba(255, 214, 122, 0.28)');
      glow.addColorStop(1, 'rgba(255, 214, 122, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, groundY - houseSize * 0.45, houseSize * 0.8, 0, Math.PI * 2);
      ctx.fill();

      this._drawSprite(ctx, 'chimney_house', hx, groundY + 6, houseSize, 0, 0);
    }

    // 4. Rudolph Companion (when unlocked)
    if (engine.state.upgrades.reindeer > 0) {
      const rx = (engine.santaX - 0.115) * w + engine.reindeerLunge * 18;
      const isMoving = engine.phase === 'travel' || engine.phase === 'approach_house';
      const bob = isMoving ? Math.abs(Math.sin(this.time * 10 + 1.2)) * 7 : Math.sin(this.time * 3.5) * 2.5;
      const rSize = unitSize * 0.72;

      this._drawShadow(ctx, rx, groundY + 2, rSize * 0.38, 6);
      this._drawSprite(ctx, 'reindeer', rx, groundY - bob, rSize, 0, 0);

      // Tiny Rudolph glowing red nose highlight
      ctx.save();
      ctx.fillStyle = 'rgba(255, 65, 65, 0.32)';
      ctx.beginPath();
      ctx.arc(rx + rSize * 0.36, groundY - bob - rSize * 0.56, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Santa Claus Hero
    {
      const sx = engine.santaX * w + engine.santaLunge * 26;
      const isMoving = engine.phase === 'travel' || engine.phase === 'approach_house' || (engine.phase === 'combat' && engine.enemyX > 0.7);
      const speedMul = engine.state.skills.rudolphTurbo.active > 0 ? 1.55 : 1;
      const bob = isMoving
        ? Math.abs(Math.sin(this.time * 9.5 * speedMul)) * 8
        : Math.sin(this.time * 3.2) * 2.2;
      const tilt = engine.santaLunge * 0.14 + (isMoving ? Math.sin(this.time * 9.5 * speedMul) * 0.045 : 0);

      // Active buff auras under Santa
      if (engine.state.skills.rudolphTurbo.active > 0) {
        this._drawAura(ctx, sx, groundY - unitSize * 0.42, unitSize * 0.62, 'rgba(255, 217, 132, 0.32)');
      }
      if (engine.state.skills.hotCocoa.active > 0) {
        this._drawAura(ctx, sx, groundY - unitSize * 0.42, unitSize * 0.54, 'rgba(92, 224, 152, 0.28)');
      }

      this._drawShadow(ctx, sx, groundY + 3, unitSize * 0.42, 8);
      ctx.save();
      if (engine.phase === 'recovering') {
        ctx.globalAlpha = 0.65 + Math.sin(this.time * 14) * 0.2;
      }
      this._drawSprite(ctx, 'santa', sx, groundY - bob, unitSize, tilt, engine.santaHitFlash);
      ctx.restore();
    }

    // 6. Active Enemy / Boss
    if (engine.enemy && engine.phase === 'combat') {
      const en = engine.enemy;
      const knockback = engine.enemyHitFlash * 9;
      const ex = engine.enemyX * w - engine.enemyLunge * 24 + knockback;
      const eSize = unitSize * en.scale;
      const bob = Math.sin(this.time * 4.2 + 0.7) * 3;
      const tilt = -engine.enemyLunge * 0.14 + engine.enemyHitFlash * 0.08;

      if (en.isBoss) {
        this._drawAura(ctx, ex, groundY - eSize * 0.45, eSize * 0.65, 'rgba(220, 52, 60, 0.26)');
      }

      this._drawShadow(ctx, ex, groundY + 3, eSize * 0.42, en.isBoss ? 10 : 8);
      this._drawSprite(ctx, en.sprite, ex, groundY - bob, eSize, tilt, engine.enemyHitFlash);

      // Diegetic Enemy Health Bar & Nameplate
      const hudY = Math.max(22, groundY - eSize - 14);
      this._drawEnemyHud(ctx, en, ex, hudY, w);
    }

    // 7. Candy-Cane Slash Arcs
    for (const arc of engine.slashArcs) {
      const alpha = arc.life / arc.maxLife;
      const ax = arc.x * w;
      const ay = arc.y * h;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.crit ? '#ffd984' : '#ffffff';
      ctx.lineWidth = arc.crit ? 5 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ax, ay, 28 + (1 - alpha) * 18, -Math.PI * 0.55, Math.PI * 0.45);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Flying Projectiles (Click Gifts, Delivery Gifts, Rain Gifts, Rudolph Snowballs)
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
      } else {
        const gSize = p.type === 'rainGift' ? 36 : 30;
        const rot = this.time * 7;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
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

    // 9. Sparkle & Snow Particles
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

    // 10. Foreground Drifting Arena Snowflakes
    this._drawArenaSnow(ctx, w, h, dt, engine.phase === 'travel' || engine.phase === 'approach_house');

    // 11. Floating Combat Numbers
    for (const ft of engine.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      const fx = ft.x * w;
      const fy = ft.y * h;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = ft.big ? '800 18px "Plus Jakarta Sans", sans-serif' : '700 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 14, 28, 0.92)';
      ctx.strokeText(ft.text, fx, fy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, fx, fy);
      ctx.restore();
    }

    // 12. Subtle Warm Edge Vignette for Diorama Framing
    const vig = ctx.createLinearGradient(0, 0, w, 0);
    vig.addColorStop(0, 'rgba(6, 12, 24, 0.42)');
    vig.addColorStop(0.08, 'rgba(6, 12, 24, 0)');
    vig.addColorStop(0.92, 'rgba(6, 12, 24, 0)');
    vig.addColorStop(1, 'rgba(6, 12, 24, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  _drawScrollingBackground(ctx, w, h, biome, scrollOffset) {
    const img = this.images[biome.bgKey];
    if (!img) {
      ctx.fillStyle = '#0c1c36';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    // Fit height cleanly with slight overscan so bottom snowy/wood path stays anchored
    const aspect = img.width / img.height;
    const drawH = Math.max(h, Math.min(h * 1.22, w / aspect));
    const drawW = drawH * aspect;
    const yOffset = h - drawH;
    const shift = ((scrollOffset * 0.55) % drawW + drawW) % drawW;

    ctx.imageSmoothingEnabled = true;
    for (let x = -shift; x < w + drawW; x += drawW - 1) {
      ctx.drawImage(img, Math.floor(x), Math.floor(yOffset), Math.ceil(drawW), Math.ceil(drawH));
    }

    if (biome.skyTint) {
      ctx.fillStyle = biome.skyTint;
      ctx.fillRect(0, 0, w, h);
    }
  }

  _drawSprite(ctx, key, centerX, bottomY, targetHeight, tilt = 0, hitFlash = 0) {
    const img = this.images[key];
    if (!img) return;

    const aspect = img.width / img.height;
    const drawH = targetHeight;
    const drawW = drawH * aspect;

    ctx.save();
    ctx.translate(centerX, bottomY);
    if (tilt) ctx.rotate(tilt);

    ctx.imageSmoothingEnabled = true;
    if (hitFlash > 0.15) {
      ctx.filter = `brightness(${1 + hitFlash * 1.35})`;
    }
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  }

  _drawShadow(ctx, x, y, rx, ry) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 22, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawAura(ctx, x, y, radius, color) {
    const g = ctx.createRadialGradient(x, y, 6, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawEnemyHud(ctx, enemy, x, y, canvasW) {
    const barW = enemy.isBoss ? 168 : 126;
    const barH = enemy.isBoss ? 9 : 7;
    const clampedX = Math.max(barW / 2 + 12, Math.min(canvasW - barW / 2 - 12, x));
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

    ctx.save();
    // Name + HP on one crisp line above the bar so nothing ever touches the sprite head
    const prefix = enemy.isBoss ? '👑 ' : '';
    const label = `${prefix}${enemy.name}  ${formatNum(enemy.hp)}/${formatNum(enemy.maxHp)}`;
    ctx.font = enemy.isBoss ? '800 11.5px "Plus Jakarta Sans", sans-serif' : '700 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(6, 12, 24, 0.94)';
    ctx.strokeText(label, clampedX, y - 5);
    ctx.fillStyle = enemy.isBoss ? '#ffd984' : '#f7f1e3';
    ctx.fillText(label, clampedX, y - 5);

    // Bar track
    const bx = clampedX - barW / 2;
    const by = y;
    ctx.fillStyle = 'rgba(6, 12, 24, 0.85)';
    this._roundRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 6);
    ctx.fill();

    // Bar fill
    if (ratio > 0) {
      const grad = ctx.createLinearGradient(bx, by, bx + barW, by);
      if (enemy.isBoss) {
        grad.addColorStop(0, '#c82330');
        grad.addColorStop(1, '#f3a847');
      } else {
        grad.addColorStop(0, '#c92e36');
        grad.addColorStop(1, '#ef5c5c');
      }
      ctx.fillStyle = grad;
      this._roundRect(ctx, bx, by, Math.max(4, barW * ratio), barH, 5);
      ctx.fill();
    }

    // Border
    ctx.strokeStyle = enemy.isBoss ? 'rgba(255, 217, 132, 0.72)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    this._roundRect(ctx, bx - 0.5, by - 0.5, barW + 1, barH + 1, 5.5);
    ctx.stroke();
    ctx.restore();
  }

  _drawArenaSnow(ctx, w, h, dt, fastScroll) {
    const mult = this.reducedMotion ? 0.15 : 1;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (const f of this.arenaFlakes) {
      f.y += f.vy * dt * mult;
      f.x += (f.vx - (fastScroll ? 0.18 : 0.02)) * dt * mult;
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
