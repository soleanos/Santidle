/* ==========================================================================
   Santidle v3 — Viral Collector Trading Card Generator (HD Canvas -> PNG/Share)
   ========================================================================== */

import { GEAR_SLOTS, SANTA_CLASSES, getBiomeForStage, formatNum } from './data.js';

export function renderShareCard(canvas, engine, images) {
  const W = 960;
  const H = 540;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const s = engine.state;
  const st = engine.stats;
  const biome = getBiomeForStage(s.stage);
  const clsDef = SANTA_CLASSES[s.heroClass] || SANTA_CLASSES.novice;

  // 1. Scenic Biome Backdrop
  const bg = images[biome.bgKey];
  if (bg) {
    ctx.drawImage(bg, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#0c1b33';
    ctx.fillRect(0, 0, W, H);
  }

  // Atmospheric dark vignette so typography & sprites pop sharply
  const overlay = ctx.createLinearGradient(0, 0, W, H);
  overlay.addColorStop(0, 'rgba(7, 15, 30, 0.86)');
  overlay.addColorStop(0.5, 'rgba(11, 22, 42, 0.55)');
  overlay.addColorStop(1, 'rgba(7, 15, 30, 0.88)');
  ctx.fillStyle = overlay;
  ctx.fillRect(0, 0, W, H);

  // Ornate gilded double border
  ctx.strokeStyle = 'rgba(235, 183, 86, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(16, 16, W - 32, H - 32, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 244, 214, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 16);
  ctx.stroke();

  // 2. Left Showcase: Santa Squad Diorama + Magic Tree
  const groundY = 408;

  // Soft golden spotlight behind Santa
  const spot = ctx.createRadialGradient(250, groundY - 95, 15, 250, groundY - 95, 185);
  spot.addColorStop(0, 'rgba(255, 217, 132, 0.34)');
  spot.addColorStop(1, 'rgba(255, 217, 132, 0)');
  ctx.fillStyle = spot;
  ctx.beginPath();
  ctx.arc(250, groundY - 95, 185, 0, Math.PI * 2);
  ctx.fill();

  const drawUnit = (key, cx, by, th) => {
    const img = images[key];
    if (!img) return;
    const dw = th * (img.width / img.height);
    ctx.save();
    ctx.fillStyle = 'rgba(3, 8, 18, 0.5)';
    ctx.beginPath();
    ctx.ellipse(cx, by + 4, dw * 0.4, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(img, cx - dw / 2, by - th, dw, th);
    ctx.restore();
  };

  drawUnit('magic_tree', 102, groundY - 6, 168);
  if (s.upgrades.polarBear > 0) drawUnit('helper_polar_bear', 158, groundY + 4, 102);
  if (s.upgrades.elf > 0) drawUnit('helper_elf', 208, groundY + 2, 112);
  if (s.upgrades.reindeer > 0) drawUnit('reindeer', 265, groundY + 2, 124);
  drawUnit(engine.getSantaSpriteKey(), 348, groundY + 4, 176);

  // 3. Top Header Identity
  ctx.fillStyle = '#ffd984';
  ctx.font = '800 13px "Nunito", sans-serif';
  ctx.fillText('SANTIDLE  ·  CARTE OFFICIELLE (14 MONDES)', 46, 62);

  ctx.fillStyle = '#f7f1e3';
  ctx.font = '700 36px "Fredoka", "Nunito", sans-serif';
  ctx.fillText(`${clsDef.badge} ${engine.getHeroTitle()}`, 46, 106);

  ctx.fillStyle = '#bfd0e6';
  ctx.font = '700 16px "Nunito", sans-serif';
  ctx.fillText(`Héros Niv. ${s.heroLevel || 1}  ·  ${biome.name} (Niveau ${s.stage})`, 48, 136);

  // 4. Right Column: Power Banner, Core Stats & 6 Equipped Gear Slots
  const rx = 478;
  const rw = 436;

  // Combat Power Pill
  ctx.fillStyle = 'rgba(207, 45, 53, 0.34)';
  ctx.strokeStyle = 'rgba(255, 217, 132, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(rx, 52, rw, 78, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffd984';
  ctx.font = '800 12.5px "Nunito", sans-serif';
  ctx.fillText('PUISSANCE TOTALE DE COMBAT', rx + 20, 77);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Fredoka", "Nunito", sans-serif';
  ctx.fillText(`⚡ ${formatNum(st.combatPower)}`, rx + 20, 114);

  // 4 KPI Mini Cards
  const kpis = [
    ['NIVEAU RECORD', `Niveau ${s.bestStage}`],
    ['PAQUETS LIVRÉS', `🎁 ${formatNum(s.totalGiftsDelivered)}`],
    ['DPS TOTAL', `⚔️ ${formatNum(st.totalDps)}/s`],
    ['SAPIN MAGIQUE', `🎄 Niv. ${s.treeLevel || 1} (${s.totalTreePulls || 0} tirages)`],
  ];
  kpis.forEach(([label, val], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const kx = rx + col * 222;
    const ky = 146 + row * 72;
    ctx.fillStyle = 'rgba(13, 25, 45, 0.84)';
    ctx.strokeStyle = 'rgba(235, 224, 200, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(kx, ky, 212, 60, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8ea1bd';
    ctx.font = '800 11px "Nunito", sans-serif';
    ctx.fillText(label, kx + 14, ky + 22);

    ctx.fillStyle = '#f7f1e3';
    ctx.font = '800 17px "Nunito", sans-serif';
    ctx.fillText(val, kx + 14, ky + 46);
  });

  // 6 Gear Slots Row
  ctx.fillStyle = '#ffd984';
  ctx.font = '800 12.5px "Nunito", sans-serif';
  ctx.fillText('ÉQUIPEMENT DU SAPIN MAGIQUE', rx, 312);

  const slotEntries = Object.entries(GEAR_SLOTS);
  slotEntries.forEach(([slotKey, slotDef], idx) => {
    const gx = rx + idx * 74;
    const gy = 324;
    const item = s.gear[slotKey];

    ctx.fillStyle = item ? item.rarityBg || 'rgba(30, 45, 72, 0.9)' : 'rgba(12, 22, 40, 0.78)';
    ctx.strokeStyle = item ? item.rarityColor : 'rgba(235, 224, 200, 0.18)';
    ctx.lineWidth = item ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.roundRect(gx, gy, 66, 80, 12);
    ctx.fill();
    ctx.stroke();

    const gImg = images[slotDef.sprite];
    if (gImg) {
      ctx.save();
      if (!item) ctx.globalAlpha = 0.32;
      ctx.drawImage(gImg, gx + 13, gy + 8, 40, 40);
      ctx.restore();
    }

    ctx.fillStyle = item ? item.rarityColor : '#7c8fa9';
    ctx.font = '800 11px "Nunito", sans-serif';
    ctx.textAlign = 'center';
    const subTxt = item ? (item.level ? `Niv.${item.level}` : `+${Math.round(item.bonus * 100)}%`) : slotDef.label;
    ctx.fillText(subTxt, gx + 33, gy + 68);
    ctx.textAlign = 'left';
  });

  // 5. Footer Call-to-Action Strip
  ctx.fillStyle = 'rgba(10, 20, 38, 0.85)';
  ctx.beginPath();
  ctx.roundRect(44, 444, W - 88, 54, 14);
  ctx.fill();

  ctx.fillStyle = '#f7f1e3';
  ctx.font = '700 16px "Nunito", sans-serif';
  ctx.fillText('Jouez gratuitement sur navigateur & mobile :', 64, 477);

  ctx.fillStyle = '#ffd984';
  ctx.font = '800 17px "Nunito", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('soleanos.github.io/Santidle', W - 64, 477);
  ctx.textAlign = 'left';
}

export function buildShareSummaryText(engine) {
  const s = engine.state;
  const st = engine.stats;
  return (
    `🎄 Santidle — ${engine.getHeroTitle()} (Niv. ${s.heroLevel})\n` +
    `⚡ Puissance : ${formatNum(st.combatPower)} | 🏆 Niveau Record : ${s.bestStage}\n` +
    `🎁 Paquets livrés : ${formatNum(s.totalGiftsDelivered)} | 🎄 Sapin Magique Niv. ${s.treeLevel}\n` +
    `Viens aider le Père Noël : https://soleanos.github.io/Santidle/`
  );
}
