/* Ember Bay Karts — render.js
   All drawing: the pre-rendered sunset island circuit (water, sand, grass,
   asphalt ribbon with red/white kerbs, dirt shortcut, checker start line),
   karts, items, particles, skid marks, HUD, minimap, menu and finish panel.
   High contrast and big type so every screenshot reads at thumbnail size. */
(function () {
  'use strict';
  var EK = window.EK = window.EK || {};
  var W = 1280, H = 720;
  var START_BTN = { x: 440, y: 512, w: 400, h: 78 };
  var RESTART_BTN = { x: 760, y: 596, w: 300, h: 62 };

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function pathFrom(ctx, pts, close) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (close) ctx.closePath();
  }

  function strokeRibbon(ctx, pts, width, style, dash) {
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.lineWidth = width; ctx.strokeStyle = style;
    if (dash) ctx.setLineDash(dash);
    pathFrom(ctx, pts, true);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- pre-rendered island + circuit ---------- */
  var trackCanvas = null;
  function buildTrackCanvas() {
    var track = EK.track;
    var c = document.createElement('canvas');
    c.width = track.world.w; c.height = track.world.h;
    var ctx = c.getContext('2d');

    /* Ocean at sunset. */
    var sea = ctx.createLinearGradient(0, 0, 0, c.height);
    sea.addColorStop(0, '#274690'); sea.addColorStop(0.55, '#1d6f9f');
    sea.addColorStop(1, '#f4845f');
    ctx.fillStyle = sea; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3;
    var rng = EK.makeRng(777);
    for (var wi = 0; wi < 90; wi++) {
      var wx = rng() * c.width, wy = rng() * c.height, wl = 40 + rng() * 90;
      ctx.beginPath(); ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + wl / 2, wy - 7, wx + wl, wy); ctx.stroke();
    }

    /* Sand rim, then grass island. */
    function blob(rx, ry, style) {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.ellipse(1400, 950, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    blob(1360, 905, '#f2d492');
    blob(1300, 852, '#e9c46a');
    var grass = ctx.createLinearGradient(0, 80, 0, 1820);
    grass.addColorStop(0, '#3f9d4e'); grass.addColorStop(0.6, '#2e7d46');
    grass.addColorStop(1, '#256b4a');
    blob(1245, 800, grass);

    /* Infield lagoon. */
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath(); ctx.ellipse(1400, 930, 330, 210, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#48cae4';
    ctx.beginPath(); ctx.ellipse(1360, 900, 270, 160, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(1280, 855, 120, 34, -0.2, 0, Math.PI * 2); ctx.fill();

    /* Decoration under the asphalt. */
    track.decor.forEach(function (d) { drawDecor(ctx, d); });

    /* Dirt shortcut ribbon (tucks under the asphalt at both mouths). */
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.lineWidth = track.shortcut.halfW * 2 + 16; ctx.strokeStyle = '#8a5a33';
    pathFrom(ctx, track.shortcutPts, false); ctx.stroke();
    ctx.lineWidth = track.shortcut.halfW * 2; ctx.strokeStyle = '#b07a45';
    pathFrom(ctx, track.shortcutPts, false); ctx.stroke();
    ctx.lineWidth = track.shortcut.halfW * 2 - 34; ctx.strokeStyle = '#c18a52';
    pathFrom(ctx, track.shortcutPts, false); ctx.stroke();
    ctx.restore();
    /* Shortcut sign at the entrance. */
    ctx.save();
    ctx.translate(1965, 1335); ctx.rotate(0.5);
    ctx.fillStyle = '#5b3a1e'; ctx.fillRect(-6, 0, 12, 54);
    rr(ctx, -92, -46, 184, 52, 10);
    ctx.fillStyle = '#ffd60a'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#5b3a1e'; ctx.stroke();
    ctx.fillStyle = '#3a2408'; ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SHORTCUT →', 0, -19);
    ctx.restore();

    /* Kerbs: red band with white dashes, then dark asphalt on top. */
    strokeRibbon(ctx, track.pts, track.kerbW * 2 + 14, '#20242e');
    strokeRibbon(ctx, track.pts, track.kerbW * 2, '#e63946');
    strokeRibbon(ctx, track.pts, track.kerbW * 2, '#f8f9fa', [52, 52]);
    strokeRibbon(ctx, track.pts, track.halfW * 2, '#333a4d');
    strokeRibbon(ctx, track.pts, track.halfW * 2 - 26, '#3a4258');

    /* Edge lines + centre dashes. */
    [-1, 1].forEach(function (side) {
      var edge = track.pts.map(function (p) {
        return { x: p.x + p.nx * side * (track.halfW - 9), y: p.y + p.ny * side * (track.halfW - 9) };
      });
      strokeRibbon(ctx, edge, 6, 'rgba(255,255,255,0.92)');
    });
    strokeRibbon(ctx, track.pts, 5, 'rgba(255,214,10,0.55)', [34, 40]);

    /* Boost pad chevrons on the shortcut. */
    track.boostPads.forEach(function (pad) { drawPad(ctx, pad, 1); });

    /* Tyre stacks. */
    track.tyres.forEach(function (t) {
      [[0, 0], [22, 8], [-20, 10]].forEach(function (o) {
        ctx.fillStyle = '#1c1f26';
        ctx.beginPath(); ctx.arc(t.x + o[0], t.y + o[1], 17, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f1fa8c';
        ctx.beginPath(); ctx.arc(t.x + o[0], t.y + o[1], 7, 0, Math.PI * 2); ctx.fill();
      });
    });

    /* Start/finish checker strip across the road at sample 0. */
    var s0 = track.pts[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(Math.atan2(s0.ty, s0.tx));
    var cols = 8, rows = 3, cw = (track.halfW * 2) / cols, ch = 17;
    for (var cx = 0; cx < cols; cx++) {
      for (var cy = 0; cy < rows; cy++) {
        ctx.fillStyle = (cx + cy) % 2 ? '#14161c' : '#ffffff';
        ctx.fillRect(-ch * rows / 2 + cy * ch, -track.halfW + cx * cw, ch, cw);
      }
    }
    ctx.restore();

    /* Start gantry banner posts. */
    ctx.fillStyle = '#6d28a8';
    [1, -1].forEach(function (side) {
      var gx = s0.x + s0.nx * side * (track.kerbW + 24);
      var gy = s0.y + s0.ny * side * (track.kerbW + 24);
      ctx.beginPath(); ctx.arc(gx, gy, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath(); ctx.arc(gx, gy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d28a8';
    });

    return c;
  }

  function drawPad(ctx, pad, pulse) {
    ctx.save();
    ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(255,133,0,' + (0.75 * pulse) + ')';
    rr(ctx, -40, -38, 80, 76, 14); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 24 - 8, -24); ctx.lineTo(i * 24 + 14, 0); ctx.lineTo(i * 24 - 8, 24);
      ctx.lineTo(i * 24 - 18, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawDecor(ctx, d) {
    ctx.save();
    ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.scale(d.s, d.s);
    if (d.kind === 'palm') {
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 16); ctx.quadraticCurveTo(8, -14, 16, -34); ctx.stroke();
      ctx.strokeStyle = '#2f9e44'; ctx.lineWidth = 7;
      for (var i = 0; i < 6; i++) {
        var a = i / 6 * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(16, -34);
        ctx.quadraticCurveTo(16 + Math.cos(a) * 30, -34 + Math.sin(a) * 22 - 12,
                             16 + Math.cos(a) * 48, -34 + Math.sin(a) * 34 + 8);
        ctx.stroke();
      }
      ctx.fillStyle = '#5b3a1e';
      ctx.beginPath(); ctx.arc(12, -30, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(21, -28, 6, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 18, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aeb8c6';
      ctx.beginPath(); ctx.ellipse(-7, -6, 15, 10, 0.4, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'bush') {
      ctx.fillStyle = '#1f7a3d';
      [[0, 0, 24], [-18, 8, 17], [18, 8, 17]].forEach(function (b) {
        ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = '#37b24d';
      ctx.beginPath(); ctx.arc(-6, -8, 13, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'umbrella') {
      var cols = ['#ef476f', '#ffd60a', '#4cc9f0', '#ff9f1c'];
      for (var u = 0; u < 8; u++) {
        ctx.fillStyle = u % 2 ? '#ffffff' : cols[d.hue];
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.arc(0, 0, 34, u * Math.PI / 4, (u + 1) * Math.PI / 4);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#5b3a1e';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      var fcols = ['#ff5d8f', '#ffd60a', '#ffffff', '#c77dff'];
      ctx.fillStyle = fcols[d.hue];
      for (var f = 0; f < 7; f++) {
        ctx.beginPath();
        ctx.arc(Math.cos(f * 2.4) * 16, Math.sin(f * 2.4) * 13, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ---------- dynamic world pieces ---------- */
  function drawCrate(ctx, crate, time) {
    if (!crate.active) return;
    var bob = Math.sin(time * 3 + crate.x * 0.01) * 5;
    ctx.save();
    ctx.translate(crate.x, crate.y + bob);
    var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(255,230,109,0.85)');
    glow.addColorStop(1, 'rgba(255,230,109,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2 + crate.y * 0.01) * 0.14);
    rr(ctx, -24, -24, 48, 48, 10);
    var grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#ffe66d'); grad.addColorStop(0.5, '#ff9f1c');
    grad.addColorStop(1, '#ef476f');
    ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', 0, 2);
    ctx.restore();
  }

  function drawKart(ctx, kart, time) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    /* shadow */
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(4, 7, 34, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(kart.angle);

    /* boost flames */
    if (kart.boostTime > 0) {
      var fl = 34 + Math.sin(time * 40 + kart.id) * 10;
      var fg = ctx.createLinearGradient(-26, 0, -26 - fl, 0);
      fg.addColorStop(0, '#fff3b0'); fg.addColorStop(0.45, '#ff8500');
      fg.addColorStop(1, 'rgba(239,71,111,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-24, -11); ctx.lineTo(-26 - fl, 0); ctx.lineTo(-24, 11);
      ctx.closePath(); ctx.fill();
    }

    /* wheels */
    ctx.fillStyle = '#14161c';
    [[17, -21], [17, 13], [-20, -23], [-20, 15]].forEach(function (wpos) {
      rr(ctx, wpos[0], wpos[1], 17, 10, 4); ctx.fill();
    });
    /* spoiler */
    ctx.fillStyle = kart.dark;
    rr(ctx, -30, -22, 9, 44, 4); ctx.fill();
    /* body */
    rr(ctx, -26, -19, 56, 38, 13);
    ctx.fillStyle = kart.color; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
    /* nose stripe */
    ctx.fillStyle = '#ffffff';
    rr(ctx, 8, -6, 22, 12, 6); ctx.fill();
    /* cockpit + helmet */
    ctx.fillStyle = '#22223b';
    ctx.beginPath(); ctx.ellipse(-4, 0, 15, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-4, 0, 10.5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22223b';
    rr(ctx, 1, -6, 7, 12, 3); ctx.fill();
    /* number roundel */
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-17, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22223b';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.number), -17, 1);
    ctx.restore();

    /* shield bubble */
    if (kart.shield) {
      ctx.save();
      ctx.translate(kart.x, kart.y);
      ctx.fillStyle = 'rgba(76,201,240,0.22)';
      ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(160,235,255,0.95)'; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 38, -2.4, -1.5); ctx.stroke();
      ctx.restore();
    }
    /* spin stars */
    if (kart.spinTime > 0) {
      ctx.save();
      ctx.translate(kart.x, kart.y - 34);
      ctx.fillStyle = '#ffd60a';
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (var si = 0; si < 3; si++) {
        var sa = time * 7 + si * 2.1;
        ctx.fillText('★', Math.cos(sa) * 24, Math.sin(sa) * 8);
      }
      ctx.restore();
    }
    /* name label + player arrow */
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,10,25,0.75)';
    var label = kart.isPlayer ? '▼ YOU' : kart.name;
    ctx.strokeText(label, 0, -46);
    ctx.fillStyle = kart.isPlayer ? '#7df9ff' : '#ffffff';
    ctx.fillText(label, 0, -46);
    ctx.restore();
  }

  /* ---------- HUD ---------- */
  function panel(ctx, x, y, w, h) {
    rr(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(18,16,43,0.78)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec <= 0) return '0:00.0';
    var m = Math.floor(sec / 60), s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  function ordinal(n) {
    return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  }

  function drawMinimap(ctx, game) {
    var track = EK.track;
    var x = W - 252, y = 118, w = 228, h = 158;
    panel(ctx, x, y, w, h);
    var sx = (w - 24) / track.world.w, sy = (h - 24) / track.world.h;
    ctx.save();
    ctx.translate(x + 12, y + 12);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.pts.forEach(function (p, i) {
      if (i === 0) ctx.moveTo(p.x * sx, p.y * sy); else ctx.lineTo(p.x * sx, p.y * sy);
    });
    ctx.closePath();
    ctx.lineWidth = 9; ctx.strokeStyle = '#f8f9fa'; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#495057'; ctx.stroke();
    game.karts.forEach(function (kart) {
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(kart.x * sx, kart.y * sy, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      if (kart.isPlayer) {
        ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      }
    });
    ctx.restore();
  }

  function drawHUD(ctx, game) {
    var player = game.player;
    ctx.textBaseline = 'middle';

    /* Lap + timer, top-left. */
    panel(ctx, 22, 20, 252, 92);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd60a';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('LAP ' + player.lap + '/3', 40, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('⏱ ' + fmtTime(game.raceTime), 42, 94);

    /* Position, top-right. */
    panel(ctx, W - 252, 20, 230, 84);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText(ordinal(player.position), W - 168, 55);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('/ 8', W - 88, 62);

    drawMinimap(ctx, game);

    /* Live standings tower, left. */
    panel(ctx, 22, 128, 196, 8 * 27 + 18);
    ctx.textAlign = 'left';
    ctx.font = '800 19px system-ui, sans-serif';
    game.standings.forEach(function (kart, i) {
      var y = 128 + 24 + i * 27;
      ctx.fillStyle = kart.color;
      rr(ctx, 36, y - 9, 18, 18, 5); ctx.fill();
      ctx.fillStyle = kart.isPlayer ? '#7df9ff' : '#ffffff';
      ctx.fillText((i + 1) + '  ' + kart.name, 64, y + 1);
    });

    /* Item slot, bottom-right. */
    panel(ctx, W - 252, H - 128, 230, 106);
    ctx.textAlign = 'center';
    if (player.item) {
      var def = EK.items.DEFS[player.item];
      ctx.fillStyle = def.color;
      ctx.font = '900 52px system-ui, sans-serif';
      ctx.fillText(def.icon, W - 137, H - 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 21px system-ui, sans-serif';
      ctx.fillText(def.name, W - 137, H - 52);
      ctx.fillStyle = '#ffd60a';
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.fillText('press E / click', W - 137, H - 32);
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
      rr(ctx, W - 172, H - 116, 70, 62, 12); ctx.stroke();
      ctx.fillStyle = '#adb5bd';
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText('grab a ★ crate', W - 137, H - 38);
    }

    /* Speed + drift meter, bottom-left. */
    var kmh = Math.round(Math.abs(EK.karts.forwardSpeed(player)) * 0.42);
    panel(ctx, 22, H - 128, 230, 106);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText(String(kmh), 40, H - 88);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('km/h', 132, H - 78);
    /* drift charge bar */
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    rr(ctx, 40, H - 60, 194, 16, 8); ctx.fill();
    var charge = Math.min(1, player.driftCharge / 1.35);
    if (charge > 0) {
      ctx.fillStyle = player.driftCharge >= 1.35 ? '#ff8500' :
                      player.driftCharge >= 0.65 ? '#ffd60a' : '#4cc9f0';
      rr(ctx, 40, H - 60, 194 * charge, 16, 8); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(player.boostTime > 0 ? 'BOOST!' : 'DRIFT', 40, H - 33);

    if (player.shield) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a0ebff';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText('◯ SHIELD UP', W / 2, H - 34);
    }
    if (game.muted) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText('🔇 muted (M)', W / 2, 30);
    }

    /* Centre banner (lap calls, wrong way, final lap). */
    if (game.banner && game.bannerTime > 0) {
      ctx.textAlign = 'center';
      ctx.font = '900 64px system-ui, sans-serif';
      ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(18,16,43,0.85)';
      ctx.strokeText(game.banner, W / 2, 150);
      ctx.fillStyle = '#ffd60a';
      ctx.fillText(game.banner, W / 2, 150);
    }
  }

  function drawMenu(ctx, game) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(27,16,48,0.25)');
    grad.addColorStop(1, 'rgba(27,16,48,0.82)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    ctx.font = '900 96px system-ui, sans-serif';
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(18,16,43,0.9)';
    ctx.strokeText('EMBER BAY', W / 2, 118);
    var tg = ctx.createLinearGradient(0, 60, 0, 180);
    tg.addColorStop(0, '#ffe66d'); tg.addColorStop(0.55, '#ff9f1c');
    tg.addColorStop(1, '#ef476f');
    ctx.fillStyle = tg;
    ctx.fillText('EMBER BAY', W / 2, 118);
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(18,16,43,0.9)';
    ctx.strokeText('K A R T S', W / 2, 196);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('K A R T S', W / 2, 196);
    ctx.font = '700 25px system-ui, sans-serif';
    ctx.fillStyle = '#ffe8d6';
    ctx.fillText('8 karts · 3 laps · one sunset shortcut', W / 2, 248);

    panel(ctx, 290, 282, 700, 196);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px system-ui, sans-serif';
    var lines = [
      '🏁  WASD / arrows drive · Shift or Space drifts (release = mini-turbo)',
      '★  Grab glowing crates, press E for Turbo, Shield, Slick or Comet',
      '🌴  The dirt SHORTCUT cuts the hairpin — slower, but boost pads!',
      '🖱  Or hold the left / right side of the screen to steer'
    ];
    lines.forEach(function (line, i) { ctx.fillText(line, W / 2, 318 + i * 42); });

    /* Start button. */
    var hover = game.hoverStart;
    rr(ctx, START_BTN.x, START_BTN.y, START_BTN.w, START_BTN.h, 20);
    var bg = ctx.createLinearGradient(0, START_BTN.y, 0, START_BTN.y + START_BTN.h);
    bg.addColorStop(0, hover ? '#ffb703' : '#ff9f1c');
    bg.addColorStop(1, '#ef476f');
    ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText('▶  START RACE', W / 2, START_BTN.y + START_BTN.h / 2 + 2);

    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#dee2e6';
    var best = game.bestTotal ? 'Best total ' + fmtTime(game.bestTotal) + '   ·   ' : '';
    ctx.fillText(best + 'P pause · R restart · M mute', W / 2, 640);
  }

  function drawFinish(ctx, game) {
    ctx.fillStyle = 'rgba(18,16,43,0.42)';
    ctx.fillRect(0, 0, W, H);
    /* Panel sits right so the kart crossing the checker line stays visible. */
    panel(ctx, 600, 66, 620, 500);
    var cx = 910;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var place = game.player.position;
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(18,16,43,0.9)';
    var headline = ordinal(place) + (place === 1 ? '  🏆' : '!');
    ctx.strokeText(headline, cx, 142);
    ctx.fillStyle = place === 1 ? '#ffd60a' : '#ffffff';
    ctx.fillText(headline, cx, 142);
    ctx.font = '700 27px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Total ' + fmtTime(game.player.finishTime || game.raceTime) +
      '   ·   Best lap ' + fmtTime(game.player.bestLap), cx, 212);

    ctx.font = '800 23px system-ui, sans-serif';
    game.standings.forEach(function (kart, i) {
      var y = 262 + i * 36;
      ctx.fillStyle = kart.color;
      rr(ctx, 720, y - 12, 24, 24, 6); ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = kart.isPlayer ? '#7df9ff' : '#ffffff';
      ctx.fillText(ordinal(i + 1) + '  ' + kart.name, 760, y + 1);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#adb5bd';
      ctx.fillText(kart.finished ? fmtTime(kart.finishTime) : 'Lap ' + kart.lap + '/3', 1100, y + 1);
      ctx.textAlign = 'center';
    });

    rr(ctx, RESTART_BTN.x, RESTART_BTN.y, RESTART_BTN.w, RESTART_BTN.h, 18);
    var bg = ctx.createLinearGradient(0, RESTART_BTN.y, 0, RESTART_BTN.y + RESTART_BTN.h);
    bg.addColorStop(0, '#ff9f1c'); bg.addColorStop(1, '#ef476f');
    ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText('↻  RACE AGAIN', RESTART_BTN.x + RESTART_BTN.w / 2, RESTART_BTN.y + RESTART_BTN.h / 2 + 2);
  }

  function draw(ctx, game) {
    if (!trackCanvas) trackCanvas = buildTrackCanvas();
    var track = EK.track;
    ctx.fillStyle = '#1d6f9f';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    var shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 22 : 0;
    var shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 22 : 0;
    ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
    ctx.scale(game.camScale, game.camScale);
    ctx.translate(-game.camX, -game.camY);

    ctx.drawImage(trackCanvas, 0, 0);

    /* pulsing boost pads */
    track.boostPads.forEach(function (pad) {
      drawPad(ctx, pad, 0.75 + Math.sin(game.time * 6) * 0.25);
    });

    /* skid marks */
    game.skids.forEach(function (s) {
      ctx.fillStyle = 'rgba(20,20,28,' + (0.4 * s.life) + ')';
      ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.fill();
    });

    /* slicks */
    game.slicks.forEach(function (slick) {
      ctx.fillStyle = 'rgba(35,20,55,0.88)';
      ctx.beginPath(); ctx.ellipse(slick.x, slick.y, slick.r, slick.r * 0.72, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(157,78,221,0.55)';
      ctx.beginPath(); ctx.ellipse(slick.x - 8, slick.y - 6, 13, 7, 0.4, 0, Math.PI * 2); ctx.fill();
    });

    track.crates.forEach(function (crate) { drawCrate(ctx, crate, game.time); });

    /* comets */
    game.comets.forEach(function (comet) {
      var grad = ctx.createRadialGradient(comet.x, comet.y, 2, comet.x, comet.y, 34);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.4, '#ef476f');
      grad.addColorStop(1, 'rgba(239,71,111,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(comet.x, comet.y, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 26px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★', comet.x, comet.y + 1);
    });

    game.karts.forEach(function (kart) { drawKart(ctx, kart, game.time); });

    /* particles */
    game.particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      if (p.star) {
        ctx.font = '900 ' + (p.size * 3.4) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('★', p.x, p.y);
      } else if (p.confetti) {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-p.size, -p.size / 2, p.size * 2, p.size);
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
    ctx.restore();

    /* sunset grade + boost vignette */
    var grade = ctx.createLinearGradient(0, 0, 0, H);
    grade.addColorStop(0, 'rgba(255,133,0,0.10)');
    grade.addColorStop(1, 'rgba(60,20,90,0.16)');
    ctx.fillStyle = grade; ctx.fillRect(0, 0, W, H);
    if (game.player.boostTime > 0 && game.state === 'race') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var i = 0; i < 14; i++) {
        var side = i % 2 ? 1 : -1;
        var yy = (i * 173 + game.time * 900) % H;
        var xx = side > 0 ? W - 30 - (i * 37) % 120 : 30 + (i * 37) % 120;
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx - side * 70, yy); ctx.stroke();
      }
    }

    if (game.state === 'menu') {
      drawMenu(ctx, game);
    } else {
      drawHUD(ctx, game);
      if (game.state === 'countdown') {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var n = Math.ceil(game.countdown);
        var label = game.countdown > 0.15 ? String(Math.min(3, n)) : 'GO!';
        ctx.font = '900 150px system-ui, sans-serif';
        ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(18,16,43,0.9)';
        ctx.strokeText(label, W / 2 + 285, 190);
        ctx.fillStyle = label === 'GO!' ? '#06d6a0' : '#ffd60a';
        ctx.fillText(label, W / 2 + 285, 190);
        ctx.font = '900 34px system-ui, sans-serif';
        ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(18,16,43,0.85)';
        ctx.strokeText('EMBER BAY KARTS', W / 2, 64);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('EMBER BAY KARTS', W / 2, 64);
      }
      if (game.state === 'finish') drawFinish(ctx, game);
      if (game.paused) {
        ctx.fillStyle = 'rgba(18,16,43,0.6)'; ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 72px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('⏸ PAUSED', W / 2, H / 2 - 30);
        ctx.font = '700 26px system-ui, sans-serif';
        ctx.fillText('P resume · R restart · M mute', W / 2, H / 2 + 40);
      }
    }
  }

  EK.render = {
    draw: draw, fmtTime: fmtTime, ordinal: ordinal,
    START_BTN: START_BTN, RESTART_BTN: RESTART_BTN
  };
})();
