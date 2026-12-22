/* Ember Bay Karts — items.js
   Item definitions and effects: Turbo Boost, Bubble Shield, Slick Drop and
   the homing Comet. Also crate pickups/respawn, boost pads, slicks and
   comet projectiles. A hit spins a kart exactly once: spin + a window of
   invulnerability stops chain-spins, and a shield eats one hit instead. */
(function () {
  'use strict';
  var EK = window.EK = window.EK || {};

  var DEFS = {
    turbo:  { name: 'Turbo Boost',   icon: '»', color: '#ff9f1c' },
    shield: { name: 'Bubble Shield', icon: '◯', color: '#4cc9f0' },
    slick:  { name: 'Slick Drop',    icon: '●', color: '#9d4edd' },
    comet:  { name: 'Comet',         icon: '★', color: '#ef476f' }
  };

  /* Comeback weighting: karts near the back roll stronger items. */
  function roll(position, total, rng) {
    var back = total > 1 ? (position - 1) / (total - 1) : 0; /* 0 leader, 1 last */
    var weights = [
      ['turbo', 34],
      ['shield', 26 - back * 8],
      ['slick', 30 - back * 16],
      ['comet', 6 + back * 34]
    ];
    var sum = 0, i;
    for (i = 0; i < weights.length; i++) sum += weights[i][1];
    var r = (rng ? rng() : Math.random()) * sum;
    for (i = 0; i < weights.length; i++) {
      r -= weights[i][1];
      if (r <= 0) return weights[i][0];
    }
    return 'turbo';
  }

  /* Apply a hit. Returns true if the kart actually spun. */
  function hitKart(game, target, source) {
    if (!target || target.finished || target.spinTime > 0 || target.invulnTime > 0) return false;
    if (target.shield) {
      target.shield = false;
      target.invulnTime = 1.4;
      game.spawnParticles(target.x, target.y, { n: 18, color: '#4cc9f0', speed: 190, life: 0.5, size: 4 });
      game.onEvent('shieldPop', target, source);
      return false;
    }
    target.spinTime = 1.1;
    target.invulnTime = 2.4; /* covers the spin plus a grace window */
    target.boostTime = 0;
    target.driftCharge = 0;
    game.spawnParticles(target.x, target.y, { n: 22, color: '#ffd166', speed: 230, life: 0.6, size: 4, star: true });
    game.onEvent('hit', target, source);
    return true;
  }

  function useItem(game, kart) {
    if (!kart.item || kart.spinTime > 0 || kart.finished) return false;
    var kind = kart.item;
    kart.item = null;
    var fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    if (kind === 'turbo') {
      kart.boostTime = Math.max(kart.boostTime, 1.7);
      game.onEvent('boost', kart);
    } else if (kind === 'shield') {
      kart.shield = true;
      game.spawnParticles(kart.x, kart.y, { n: 14, color: '#4cc9f0', speed: 130, life: 0.5, size: 4 });
      game.onEvent('shieldUp', kart);
    } else if (kind === 'slick') {
      game.slicks.push({
        x: kart.x - fx * 46, y: kart.y - fy * 46, r: 30,
        life: 26, owner: kart, ownerGrace: 2.2
      });
      game.onEvent('slick', kart);
    } else if (kind === 'comet') {
      /* Target the nearest kart ahead on progress; if leading, fire ahead. */
      var target = null, bestGap = Infinity;
      game.karts.forEach(function (other) {
        if (other === kart || other.finished) return;
        var gap = other.progress - kart.progress;
        if (gap > 0 && gap < bestGap) { bestGap = gap; target = other; }
      });
      game.comets.push({
        x: kart.x + fx * 44, y: kart.y + fy * 44,
        vx: fx * 560, vy: fy * 560,
        target: target, owner: kart, life: 6, r: 16
      });
      game.onEvent('launch', kart);
    }
    return true;
  }

  function update(game, dt) {
    var track = EK.track;

    /* Crates: respawn timer + pickup by any kart with an empty slot. */
    track.crates.forEach(function (crate) {
      if (!crate.active) {
        crate.timer -= dt;
        if (crate.timer <= 0) crate.active = true;
        return;
      }
      for (var i = 0; i < game.karts.length; i++) {
        var kart = game.karts[i];
        if (kart.item || kart.finished || kart.spinTime > 0) continue;
        var dx = kart.x - crate.x, dy = kart.y - crate.y;
        if (dx * dx + dy * dy < (crate.r + 24) * (crate.r + 24)) {
          crate.active = false;
          crate.timer = 6;
          kart.item = roll(kart.position, game.karts.length, game.rng);
          game.spawnParticles(crate.x, crate.y,
            { n: 20, color: '#ffe66d', speed: 210, life: 0.55, size: 4, star: true });
          game.onEvent('pickup', kart);
          break;
        }
      }
    });

    /* Shortcut boost pads. */
    game.karts.forEach(function (kart) {
      if (kart.padCooldown > 0) kart.padCooldown -= dt;
      if (kart.finished || kart.spinTime > 0 || kart.padCooldown > 0) return;
      track.boostPads.forEach(function (pad) {
        var dx = kart.x - pad.x, dy = kart.y - pad.y;
        if (dx * dx + dy * dy < pad.r * pad.r) {
          kart.boostTime = Math.max(kart.boostTime, 1.0);
          kart.padCooldown = 1.6;
          game.onEvent('boost', kart);
        }
      });
    });

    /* Slicks. */
    for (var s = game.slicks.length - 1; s >= 0; s--) {
      var slick = game.slicks[s];
      slick.life -= dt;
      if (slick.ownerGrace > 0) slick.ownerGrace -= dt;
      if (slick.life <= 0) { game.slicks.splice(s, 1); continue; }
      for (var k = 0; k < game.karts.length; k++) {
        var victim = game.karts[k];
        if (victim === slick.owner && slick.ownerGrace > 0) continue;
        var sx = victim.x - slick.x, sy = victim.y - slick.y;
        if (sx * sx + sy * sy < (slick.r + 20) * (slick.r + 20)) {
          if (hitKart(game, victim, slick.owner) || victim.invulnTime > 0) {
            game.slicks.splice(s, 1);
            break;
          }
        }
      }
    }

    /* Homing comets. */
    for (var c = game.comets.length - 1; c >= 0; c--) {
      var comet = game.comets[c];
      comet.life -= dt;
      if (comet.life <= 0) { game.comets.splice(c, 1); continue; }
      if (comet.target && !comet.target.finished) {
        var tx = comet.target.x - comet.x, ty = comet.target.y - comet.y;
        var td = Math.hypot(tx, ty) || 1;
        var steer = 1150 * dt;
        comet.vx += (tx / td) * steer;
        comet.vy += (ty / td) * steer;
        var sp = Math.hypot(comet.vx, comet.vy) || 1;
        var want = 640;
        comet.vx = comet.vx / sp * want;
        comet.vy = comet.vy / sp * want;
      }
      comet.x += comet.vx * dt;
      comet.y += comet.vy * dt;
      game.spawnParticles(comet.x, comet.y,
        { n: 2, color: '#ff8fa3', speed: 40, life: 0.4, size: 5 });
      var hit = false;
      for (var j = 0; j < game.karts.length; j++) {
        var other = game.karts[j];
        if (other === comet.owner) continue;
        var ox = other.x - comet.x, oy = other.y - comet.y;
        if (ox * ox + oy * oy < (comet.r + 24) * (comet.r + 24)) {
          hitKart(game, other, comet.owner);
          hit = true;
          break;
        }
      }
      if (hit) game.comets.splice(c, 1);
    }
  }

  EK.items = { DEFS: DEFS, roll: roll, useItem: useItem, hitKart: hitKart, update: update };
})();
