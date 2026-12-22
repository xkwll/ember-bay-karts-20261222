/* Ember Bay Karts — karts.js
   Kart factory, arcade physics (accel/brake/reverse, speed-scaled steering,
   drift charge -> mini-turbo, surface slowdown, barrier bounce, soft
   kart-kart collisions), checkpoint progress, and the AI driver: racing-line
   lookahead, per-kart skill, mild rubber-banding and item use. */
(function () {
  'use strict';
  var EK = window.EK = window.EK || {};

  var RACERS = [
    { name: 'YOU',   color: '#00c2ff', dark: '#0077b6' },
    { name: 'MANGO', color: '#ff9f1c', dark: '#cc7400' },
    { name: 'CORAL', color: '#ef476f', dark: '#b81f47' },
    { name: 'LIME',  color: '#8ac926', dark: '#5c8a12' },
    { name: 'VIOLET', color: '#9d4edd', dark: '#6d28a8' },
    { name: 'SUNNY', color: '#ffd60a', dark: '#c9a400' },
    { name: 'TEAL',  color: '#06d6a0', dark: '#04936f' },
    { name: 'BERRY', color: '#ff5d8f', dark: '#c2335f' }
  ];

  function makeKart(i, isPlayer, rng) {
    var r = RACERS[i % RACERS.length];
    return {
      id: i, name: r.name, color: r.color, dark: r.dark, number: i + 1,
      isPlayer: !!isPlayer,
      x: 0, y: 0, vx: 0, vy: 0, angle: 0,
      index: 0, progress: 0, lap: 1, position: i + 1,
      item: null, shield: false,
      boostTime: 0, spinTime: 0, invulnTime: 0, padCooldown: 0,
      drifting: false, driftCharge: 0, driftDir: 0, wasDriftHeld: false,
      surface: 'road', finished: false, finishTime: 0,
      lapStart: 0, lastLap: 0, bestLap: 0,
      skill: isPlayer ? 1 : 0.93 + rng() * 0.07,
      lane: isPlayer ? 0 : (rng() * 2 - 1) * 44,
      phase: rng() * Math.PI * 2,
      rubber: 1, itemTimer: 0, stuckTime: 0
    };
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function forwardSpeed(kart) {
    return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
  }

  /* Checkpoint progress: unwrap the nearest centerline index so laps only
     count by actually travelling the loop (the shortcut legitimately jumps
     the nearest index forward; reversing can never farm a lap). */
  function updateProgress(kart) {
    var track = EK.track;
    var near = track.nearest(kart.x, kart.y, kart.index);
    var delta = near.index - kart.index;
    if (delta > track.count / 2) delta -= track.count;
    if (delta < -track.count / 2) delta += track.count;
    if (Math.abs(delta) <= 70) kart.progress += delta;
    kart.index = near.index;
    kart.lap = Math.max(1, Math.min(3, Math.floor(kart.progress / track.count) + 1));
    return near;
  }

  function nearestShortcutPoint(x, y) {
    var pts = EK.track.shortcutPts, best = pts[0], bestD = Infinity;
    for (var i = 0; i < pts.length; i++) {
      var dx = x - pts[i].x, dy = y - pts[i].y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = pts[i]; }
    }
    return { x: best.x, y: best.y, dist: Math.sqrt(bestD) };
  }

  var BASE_MAX = 438;

  function updateKart(game, kart, input, dt) {
    var track = EK.track;
    if (kart.boostTime > 0) kart.boostTime -= dt;
    if (kart.invulnTime > 0) kart.invulnTime -= dt;

    var surf = track.surfaceAt(kart.x, kart.y, kart.index);
    kart.surface = surf.kind;

    if (kart.spinTime > 0) {
      kart.spinTime -= dt;
      kart.angle += 10.5 * dt;
      kart.vx *= Math.exp(-3.2 * dt);
      kart.vy *= Math.exp(-3.2 * dt);
      kart.drifting = false; kart.driftCharge = 0;
    } else {
      var fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
      var fwd = kart.vx * fx + kart.vy * fy;
      var lat = -kart.vx * fy + kart.vy * fx;

      /* Drift state: hold drift while steering at speed to charge. */
      var wantDrift = input.drift && input.steer !== 0 && fwd > 185;
      if (wantDrift && !kart.drifting) {
        kart.drifting = true;
        kart.driftDir = Math.sign(input.steer);
        kart.driftCharge = 0;
      }
      if (kart.drifting) {
        if (!input.drift) {
          /* Release: mini-turbo tiers. */
          if (kart.driftCharge >= 1.35) kart.boostTime = Math.max(kart.boostTime, 1.35);
          else if (kart.driftCharge >= 0.65) kart.boostTime = Math.max(kart.boostTime, 0.8);
          if (kart.driftCharge >= 0.65) game.onEvent('boost', kart);
          kart.drifting = false; kart.driftCharge = 0;
        } else if (fwd < 120) {
          kart.drifting = false; kart.driftCharge = 0;
        } else {
          kart.driftCharge += dt;
          game.spawnParticles(
            kart.x - fx * 22 - fy * kart.driftDir * 14,
            kart.y - fy * 22 + fx * kart.driftDir * 14,
            { n: 2, color: kart.driftCharge >= 1.35 ? '#ff8500' :
                      kart.driftCharge >= 0.65 ? '#ffd60a' : '#4cc9f0',
              speed: 90, life: 0.35, size: 3.5 });
          if (Math.abs(fwd) > 200) {
            game.addSkid(kart.x - fy * 15, kart.y + fx * 15);
            game.addSkid(kart.x + fy * 15, kart.y - fx * 15);
            game.spawnParticles(kart.x - fx * 24, kart.y - fy * 24,
              { n: 1, color: 'rgba(240,240,245,0.8)', speed: 46, life: 0.55, size: 6 });
          }
        }
      }

      /* Steering, scaled by speed; drift turns harder. */
      var speedFactor = Math.min(1, Math.abs(fwd) / 150);
      var turnRate = 2.55 * speedFactor * (kart.drifting ? 1.5 : 1);
      var steer = kart.drifting
        ? kart.driftDir * (0.55 + 0.45 * Math.abs(input.steer))
        : input.steer;
      kart.angle += steer * turnRate * dt * (fwd < -5 ? -1 : 1);
      fx = Math.cos(kart.angle); fy = Math.sin(kart.angle);
      fwd = kart.vx * fx + kart.vy * fy;
      lat = -kart.vx * fy + kart.vy * fx;

      /* Surface + boost decide the speed ceiling. */
      var maxSpeed = BASE_MAX * kart.skill * (kart.isPlayer ? 1 : kart.rubber);
      if (surf.kind === 'dirt') maxSpeed *= 0.72;
      else if (surf.kind === 'off') maxSpeed *= 0.46;
      else if (surf.kind === 'kerb') maxSpeed *= 0.9;
      var boosting = kart.boostTime > 0;
      if (boosting) maxSpeed = Math.max(maxSpeed, 618);

      if (input.throttle > 0) {
        var accel = boosting ? 560 : 385;
        if (fwd < maxSpeed) { kart.vx += fx * accel * input.throttle * dt; kart.vy += fy * accel * input.throttle * dt; }
      } else if (input.throttle < 0) {
        var brake = fwd > 30 ? 620 : 300;
        if (fwd > -150) { kart.vx += fx * brake * input.throttle * dt; kart.vy += fy * brake * input.throttle * dt; }
      }
      if (boosting && fwd < maxSpeed) {
        kart.vx += fx * 420 * dt; kart.vy += fy * 420 * dt;
        game.spawnParticles(kart.x - fx * 30, kart.y - fy * 30,
          { n: 3, color: '#ff9f1c', speed: 60, life: 0.3, size: 6, vx: -fx * 260, vy: -fy * 260 });
      }

      /* Grip kills lateral slide (less while drifting); drag settles speed. */
      var grip = kart.drifting ? 2.1 : (surf.kind === 'off' ? 5.5 : 9);
      lat *= Math.exp(-grip * dt);
      var drag = surf.kind === 'off' ? 1.15 : surf.kind === 'dirt' ? 0.62 : 0.32;
      if (!boosting && fwd > maxSpeed) drag += 1.6;
      fwd *= Math.exp(-drag * dt * (input.throttle > 0 ? 0.35 : 1));
      kart.vx = fx * fwd - fy * lat;
      kart.vy = fy * fwd + fx * lat;

      if (surf.kind === 'off' && Math.abs(fwd) > 90) {
        game.spawnParticles(kart.x, kart.y,
          { n: 1, color: '#c9a86a', speed: 70, life: 0.5, size: 4 });
      }
    }

    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;

    /* Barrier: the drivable world is the road corridor plus the shortcut
       corridor; beyond that, bounce back in with a speed cut. */
    var cNear = track.nearest(kart.x, kart.y, kart.index);
    var sNear = nearestShortcutPoint(kart.x, kart.y);
    var roadLimit = track.kerbW + 58;
    var dirtLimit = track.shortcut.halfW + 58;
    if (cNear.dist > roadLimit && sNear.dist > dirtLimit) {
      var useRoad = (cNear.dist - roadLimit) < (sNear.dist - dirtLimit);
      var anchor = useRoad ? track.pts[cNear.index] : sNear;
      var limit = useRoad ? roadLimit : dirtLimit;
      var dx = kart.x - anchor.x, dy = kart.y - anchor.y;
      var d = Math.hypot(dx, dy) || 1;
      kart.x = anchor.x + dx / d * limit;
      kart.y = anchor.y + dy / d * limit;
      var outward = kart.vx * dx / d + kart.vy * dy / d;
      if (outward > 0) {
        kart.vx -= (1.45 * outward) * dx / d;
        kart.vy -= (1.45 * outward) * dy / d;
        kart.vx *= 0.72; kart.vy *= 0.72;
        if (kart.isPlayer && outward > 160) game.onEvent('bump', kart);
      }
    }
    kart.x = Math.max(30, Math.min(track.world.w - 30, kart.x));
    kart.y = Math.max(30, Math.min(track.world.h - 30, kart.y));

    updateProgress(kart);
  }

  /* Soft kart-kart collisions: push apart, trade a little momentum. */
  function collide(game) {
    var karts = game.karts;
    for (var i = 0; i < karts.length; i++) {
      for (var j = i + 1; j < karts.length; j++) {
        var a = karts[i], b = karts[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d2 = dx * dx + dy * dy, min = 46;
        if (d2 > min * min || d2 === 0) continue;
        var d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        var push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        var rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          var impulse = -rel * 0.55;
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
          if ((a.isPlayer || b.isPlayer) && -rel > 190) game.onEvent('bump', a.isPlayer ? a : b);
        }
      }
    }
  }

  /* AI driver: chase a lookahead point on the racing line. */
  function aiInput(game, kart, dt) {
    var track = EK.track;
    var speed = Math.abs(forwardSpeed(kart));
    var look = Math.round(8 + speed / 26);
    var laneWander = kart.lane + Math.sin(game.time * 0.35 + kart.phase) * 16;
    /* A few AI take the dirt shortcut when it comes around. */
    var target;
    var frac = ((kart.index % track.count) + track.count) % track.count / track.count;
    if (kart.takesShortcut && frac > 0.235 && frac < 0.30) {
      target = { x: track.shortcut.cx, y: track.shortcut.cy };
    } else if (kart.takesShortcut && frac >= 0.30 && frac < 0.375 &&
               track.distToShortcut(kart.x, kart.y) < 150) {
      target = { x: track.shortcut.bx, y: track.shortcut.by };
    } else {
      target = track.pointAt(kart.index + look, laneWander);
    }
    var desired = Math.atan2(target.y - kart.y, target.x - kart.x);
    var diff = wrapAngle(desired - kart.angle);

    /* Dodge slicks just ahead, sometimes. */
    for (var i = 0; i < game.slicks.length; i++) {
      var s = game.slicks[i];
      var sx = s.x - kart.x, sy = s.y - kart.y;
      var sd = Math.hypot(sx, sy);
      if (sd < 120 && sd > 1) {
        var aheadDot = (sx * Math.cos(kart.angle) + sy * Math.sin(kart.angle)) / sd;
        if (aheadDot > 0.75 && kart.skill > 0.95) {
          diff += (sx * Math.sin(kart.angle) - sy * Math.cos(kart.angle)) > 0 ? 0.7 : -0.7;
        }
      }
    }

    var curveAhead = track.pts[(kart.index + 16) % track.count].curve;
    var targetSpeed = BASE_MAX * kart.skill * (1 - Math.min(0.42, curveAhead * 0.5));
    var throttle = 1;
    if (speed > targetSpeed + 26) throttle = -0.55;
    else if (speed > targetSpeed) throttle = 0.25;
    if (Math.abs(diff) > 2.3) throttle = -0.7; /* facing backwards: reverse out */

    var drift = curveAhead > 0.62 && speed > 300 && Math.abs(diff) > 0.35 && kart.skill > 0.955;

    /* Item use on a personal timer once holding something. */
    if (kart.item && kart.spinTime <= 0) {
      kart.itemTimer -= dt;
      if (kart.itemTimer <= 0) {
        EK.items.useItem(game, kart);
        kart.itemTimer = 2 + game.rng() * 4;
      }
    } else if (!kart.item) {
      kart.itemTimer = 1.2 + game.rng() * 3.5;
    }

    return {
      throttle: throttle,
      steer: Math.max(-1, Math.min(1, diff * 2.1)),
      drift: drift
    };
  }

  EK.karts = {
    RACERS: RACERS,
    makeKart: makeKart,
    updateKart: updateKart,
    collide: collide,
    aiInput: aiInput,
    updateProgress: updateProgress,
    forwardSpeed: forwardSpeed,
    wrapAngle: wrapAngle,
    BASE_MAX: BASE_MAX
  };
})();
