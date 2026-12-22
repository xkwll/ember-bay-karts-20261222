/* Ember Bay Karts — main.js
   Game loop and state machine (menu -> countdown -> race -> finish), input
   (keyboard + mouse steering), camera, standings/lap timing, particles and
   skid marks, event wiring for audio/shake/banners, best-time storage, and
   the deterministic ?shot=grid|race|item|finish states used for screenshots
   (real game states, simulation frozen so the frame is stable). */
(function () {
  'use strict';
  var EK = window.EK;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720;

  var game = {
    state: 'menu',
    time: 0, raceTime: 0, countdown: 0, lastCountBeep: 4,
    karts: [], player: null, standings: [],
    slicks: [], comets: [], particles: [], skids: [],
    camX: 1400, camY: 950, camScale: 0.62,
    shake: 0, banner: '', bannerTime: 0,
    paused: false, muted: false, hoverStart: false,
    bestLap: 0, bestTotal: 0,
    rng: EK.makeRng(20261222),
    shotMode: null, wrongWayTime: 0
  };

  try {
    game.bestLap = parseFloat(localStorage.getItem('emberBayBestLap')) || 0;
    game.bestTotal = parseFloat(localStorage.getItem('emberBayBestTotal')) || 0;
  } catch (e) { /* storage unavailable */ }

  /* ---------- particles & skids (used by karts.js / items.js) ---------- */
  game.spawnParticles = function (x, y, opts) {
    opts = opts || {};
    var n = opts.n || 10;
    for (var i = 0; i < n; i++) {
      var a = game.rng() * Math.PI * 2;
      var sp = (opts.speed || 160) * (0.3 + game.rng() * 0.9);
      var life = (opts.life || 0.5) * (0.6 + game.rng() * 0.8);
      game.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp + (opts.vx || 0),
        vy: Math.sin(a) * sp + (opts.vy || 0) - (opts.confetti ? 160 : 0),
        life: life, maxLife: life,
        size: (opts.size || 4) * (0.7 + game.rng() * 0.7),
        color: opts.color || '#ffffff',
        star: !!opts.star, confetti: !!opts.confetti,
        rot: game.rng() * Math.PI * 2
      });
    }
    if (game.particles.length > 700) game.particles.splice(0, game.particles.length - 700);
  };
  game.addSkid = function (x, y) {
    game.skids.push({ x: x, y: y, life: 1 });
    if (game.skids.length > 420) game.skids.shift();
  };

  /* ---------- events from physics/items ---------- */
  game.onEvent = function (name, kart) {
    var isPlayer = kart && kart.isPlayer;
    if (name === 'pickup' && isPlayer) EK.audio.pickup();
    else if (name === 'boost' && isPlayer) EK.audio.boost();
    else if (name === 'launch' && isPlayer) EK.audio.launch();
    else if (name === 'shieldPop') {
      if (isPlayer) { EK.audio.shieldPop(); game.shake = Math.max(game.shake, 0.35); }
    } else if (name === 'hit') {
      if (isPlayer) { EK.audio.hit(); game.shake = 1; showBanner('SPUN OUT!'); }
    } else if (name === 'bump' && isPlayer) {
      game.shake = Math.max(game.shake, 0.4);
    }
  };

  function showBanner(text) {
    game.banner = text;
    game.bannerTime = 1.8;
  }

  /* ---------- race setup ---------- */
  function placeKart(kart, index, lateral, lapBase, speed) {
    var track = EK.track;
    var idx = ((index % track.count) + track.count) % track.count;
    var p = track.pointAt(idx, lateral);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = p.tx * (speed || 0); kart.vy = p.ty * (speed || 0);
    kart.index = idx;
    /* `index` may be negative (grid / just before the line) — progress is
       simply lapBase laps plus that signed offset along the loop. */
    kart.progress = lapBase * track.count + index;
    kart.lap = Math.max(1, Math.min(3, Math.floor(kart.progress / track.count) + 1));
    kart.nextLapAt = (Math.floor(Math.max(0, kart.progress) / track.count) + 1) * track.count;
    if (kart.progress < 0) kart.nextLapAt = track.count;
  }

  function setupRace() {
    var rng = EK.makeRng(987654);
    game.rng = EK.makeRng(20261222);
    game.karts = [];
    game.player = EK.karts.makeKart(0, true, rng);
    game.karts.push(game.player);
    for (var i = 1; i < 8; i++) {
      var ai = EK.karts.makeKart(i, false, rng);
      ai.takesShortcut = (i === 2 || i === 5);
      game.karts.push(ai);
    }
    /* Grid: two columns behind the line, player starts 5th. */
    var slotOrder = [1, 2, 3, 4, 0, 5, 6, 7];
    slotOrder.forEach(function (kartIdx, slot) {
      var row = Math.floor(slot / 2), col = slot % 2;
      placeKart(game.karts[kartIdx], -7 - row * 5, col === 0 ? -44 : 44, 0, 0);
    });
    EK.track.crates.forEach(function (c) { c.active = true; c.timer = 0; });
    game.slicks = []; game.comets = []; game.particles = []; game.skids = [];
    game.raceTime = 0; game.shake = 0; game.bannerTime = 0; game.wrongWayTime = 0;
    game.camScale = 1;
    game.camX = game.player.x; game.camY = game.player.y;
    computeStandings();
  }

  function computeStandings() {
    game.standings = game.karts.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    game.standings.forEach(function (kart, i) { kart.position = i + 1; });
  }

  function startCountdown() {
    setupRace();
    game.state = 'countdown';
    game.countdown = 3.4;
    game.lastCountBeep = 4;
    game.paused = false;
    EK.audio.unlock();
  }

  /* ---------- input ---------- */
  var keys = {};
  var pointer = { down: false, x: 0, y: 0 };
  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    keys[k] = true;
    EK.audio.unlock();
    if (k === 'm') game.muted = EK.audio.toggleMute();
    if (k === 'p' && (game.state === 'race' || game.state === 'countdown')) game.paused = !game.paused;
    if (k === 'r' && game.state !== 'menu' && !game.shotMode) startCountdown();
    if (k === 'enter' && game.state === 'menu') startCountdown();
    if (k === 'e' && game.state === 'race' && !game.paused) EK.items.useItem(game, game.player);
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

  function canvasPos(e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * W,
      y: (e.clientY - rect.top) / rect.height * H
    };
  }
  function inBtn(p, btn) {
    return p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h;
  }
  canvas.addEventListener('pointermove', function (e) {
    var p = canvasPos(e);
    pointer.x = p.x; pointer.y = p.y;
    game.hoverStart = game.state === 'menu' && inBtn(p, EK.render.START_BTN);
  });
  canvas.addEventListener('pointerdown', function (e) {
    var p = canvasPos(e);
    pointer.down = true; pointer.x = p.x; pointer.y = p.y;
    EK.audio.unlock();
    if (game.state === 'menu' && inBtn(p, EK.render.START_BTN)) { startCountdown(); return; }
    if (game.state === 'finish' && inBtn(p, EK.render.RESTART_BTN) && !game.shotMode) { startCountdown(); return; }
    if (game.state === 'race' && !game.paused && p.x >= W / 3 && p.x <= 2 * W / 3) {
      EK.items.useItem(game, game.player); /* centre click = item */
    }
  });
  window.addEventListener('pointerup', function () { pointer.down = false; });

  function playerInput() {
    var throttle = 0, steer = 0;
    if (keys['w'] || keys['arrowup']) throttle = 1;
    if (keys['s'] || keys['arrowdown']) throttle = -1;
    if (keys['a'] || keys['arrowleft']) steer -= 1;
    if (keys['d'] || keys['arrowright']) steer += 1;
    if (pointer.down && game.state === 'race') {
      if (pointer.x < W / 3) { steer = -1; throttle = Math.max(throttle, 1); }
      else if (pointer.x > 2 * W / 3) { steer = 1; throttle = Math.max(throttle, 1); }
    }
    return {
      throttle: throttle, steer: steer,
      drift: !!(keys['shift'] || keys[' '])
    };
  }

  /* ---------- race logic ---------- */
  function checkLapCrossings() {
    var track = EK.track;
    game.karts.forEach(function (kart) {
      while (!kart.finished && kart.progress >= kart.nextLapAt) {
        var lapTime = game.raceTime - kart.lapStart;
        if (kart.nextLapAt > track.count && lapTime > 5) {
          kart.lastLap = lapTime;
          if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
        }
        if (kart.nextLapAt >= track.count * 3) {
          kart.finished = true;
          kart.finishTime = game.raceTime;
          kart.lap = 3;
          if (kart.isPlayer) onPlayerFinish();
        } else {
          kart.lapStart = game.raceTime;
          if (kart.isPlayer && game.state === 'race') {
            EK.audio.lap();
            showBanner(kart.nextLapAt >= track.count * 2 ? 'FINAL LAP!' : 'LAP 2!');
          }
          kart.nextLapAt += track.count;
        }
      }
    });
  }

  function onPlayerFinish() {
    game.state = 'finish';
    EK.audio.finish();
    var colors = ['#ffd60a', '#ef476f', '#4cc9f0', '#06d6a0', '#ff9f1c'];
    colors.forEach(function (color) {
      game.spawnParticles(game.player.x, game.player.y - 30,
        { n: 26, color: color, speed: 320, life: 1.6, size: 6, confetti: true });
    });
    try {
      if (game.player.bestLap && (!game.bestLap || game.player.bestLap < game.bestLap)) {
        game.bestLap = game.player.bestLap;
        localStorage.setItem('emberBayBestLap', String(game.bestLap));
      }
      if (!game.bestTotal || game.player.finishTime < game.bestTotal) {
        game.bestTotal = game.player.finishTime;
        localStorage.setItem('emberBayBestTotal', String(game.bestTotal));
      }
    } catch (e) { /* storage unavailable */ }
  }

  function updateRace(dt) {
    game.raceTime += dt;
    var player = game.player;

    /* Mild rubber-banding around the player, capped both ways. */
    game.karts.forEach(function (kart) {
      if (kart.isPlayer) return;
      var gap = kart.progress - player.progress;
      kart.rubber = gap < -50 ? 1.045 : gap > 50 ? 0.962 : 1;
    });

    EK.karts.updateKart(game, player, playerInput(), dt);
    game.karts.forEach(function (kart) {
      if (kart.isPlayer) return;
      EK.karts.updateKart(game, kart, EK.karts.aiInput(game, kart, dt), dt);
    });
    EK.karts.collide(game);
    EK.items.update(game, dt);
    checkLapCrossings();
    computeStandings();

    /* Wrong-way warning. */
    var p = EK.track.pts[player.index];
    var along = player.vx * p.tx + player.vy * p.ty;
    if (along < -90 && !player.finished) {
      game.wrongWayTime += dt;
      if (game.wrongWayTime > 0.5) showBanner('WRONG WAY!');
    } else {
      game.wrongWayTime = 0;
    }
  }

  function updateParticles(dt) {
    for (var i = game.particles.length - 1; i >= 0; i--) {
      var p = game.particles[i];
      p.life -= dt;
      if (p.life <= 0) { game.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.exp(-1.6 * dt);
      p.vy = p.vy * Math.exp(-1.6 * dt) + (p.confetti ? 260 * dt : 0);
      p.rot += dt * 6;
    }
    for (var s = game.skids.length - 1; s >= 0; s--) {
      game.skids[s].life -= dt * 0.14;
      if (game.skids[s].life <= 0) game.skids.splice(s, 1);
    }
  }

  function updateCamera(dt) {
    if (game.state === 'menu') {
      game.camScale = 0.62;
      game.camX = 1400 + Math.sin(game.time * 0.07) * 260;
      game.camY = 950 + Math.cos(game.time * 0.05) * 150;
      return;
    }
    if (game.shotMode) return; /* shot framing is fixed */
    /* Ease the camera out a touch while boosting so speed reads on screen. */
    var targetScale = game.player.boostTime > 0 ? 0.9 : 1;
    game.camScale += (targetScale - game.camScale) * (1 - Math.exp(-3.5 * dt));
    var tx = game.player.x + game.player.vx * 0.32;
    var ty = game.player.y + game.player.vy * 0.32;
    var k = 1 - Math.exp(-5.5 * dt);
    game.camX += (tx - game.camX) * k;
    game.camY += (ty - game.camY) * k;
    var halfW = W / 2 / game.camScale, halfH = H / 2 / game.camScale;
    game.camX = Math.max(halfW - 160, Math.min(EK.track.world.w - halfW + 160, game.camX));
    game.camY = Math.max(halfH - 120, Math.min(EK.track.world.h - halfH + 120, game.camY));
  }

  /* ---------- deterministic shot states ---------- */
  function setupShot(name) {
    setupRace();
    game.shotMode = name;
    game.time = 12.34;
    var track = EK.track, N = track.count;
    var player = game.player;

    if (name === 'grid') {
      game.state = 'countdown';
      game.countdown = 2.6;
      game.raceTime = 0;
      var s0 = track.pts[0];
      game.camScale = 0.8;
      game.camX = s0.x - s0.tx * 190 + 60;
      game.camY = s0.y - s0.ty * 190;
    } else if (name === 'race') {
      game.state = 'race';
      game.raceTime = 74.3;
      var base = Math.floor(N * 0.375);
      placeKart(game.karts[1], base + 9, -40, 1, 390);
      placeKart(game.karts[2], base + 5, 42, 1, 385);
      placeKart(player, base, 6, 1, 400);
      placeKart(game.karts[3], base - 4, -48, 1, 380);
      placeKart(game.karts[4], base - 8, 38, 1, 372);
      placeKart(game.karts[5], base - 15, -20, 1, 360);
      placeKart(game.karts[6], base - 24, 30, 1, 350);
      placeKart(game.karts[7], base - 34, -34, 1, 340);
      game.karts[3].shield = true;
      player.driftCharge = 0.9;
      player.drifting = true;
      game.camScale = 1;
      game.camX = player.x + 60; game.camY = player.y - 30;
      game.spawnParticles(player.x - 30, player.y + 16,
        { n: 16, color: '#ffd60a', speed: 120, life: 0.5, size: 4 });
    } else if (name === 'item') {
      game.state = 'race';
      game.raceTime = 121.6;
      var ib = Math.floor(N * 0.085);
      placeKart(game.karts[1], ib + 8, -26, 1, 395);
      placeKart(player, ib, 18, 1, 560);
      placeKart(game.karts[2], ib - 7, -44, 1, 380);
      placeKart(game.karts[3], ib - 14, 40, 1, 368);
      placeKart(game.karts[4], ib - 22, -16, 1, 355);
      placeKart(game.karts[5], ib - 31, 26, 1, 345);
      placeKart(game.karts[6], ib - 42, -38, 1, 335);
      placeKart(game.karts[7], ib - 55, 12, 1, 325);
      player.item = 'comet';
      player.boostTime = 1.2;
      game.karts[1].shield = true;
      var ahead = game.karts[1];
      game.comets.push({
        x: (player.x + ahead.x) / 2, y: (player.y + ahead.y) / 2 - 26,
        vx: 500, vy: -80, target: ahead, owner: player, life: 5, r: 16
      });
      game.camScale = 1;
      game.camX = player.x + 110; game.camY = player.y - 20;
      game.spawnParticles(player.x - Math.cos(player.angle) * 46,
        player.y - Math.sin(player.angle) * 46,
        { n: 22, color: '#ff9f1c', speed: 90, life: 0.45, size: 6 });
    } else if (name === 'finish') {
      game.state = 'finish';
      game.raceTime = 186.4;
      placeKart(player, 3, 0, 3, 420);
      player.finished = true;
      player.finishTime = 186.4;
      player.bestLap = 58.2;
      player.lap = 3;
      player.boostTime = 0.8;
      var gaps = [10, 18, 27, 38, 50, 64, 80];
      for (var i = 1; i < 8; i++) {
        placeKart(game.karts[i], -gaps[i - 1], (i % 2 ? -42 : 42), 3, 380 - i * 6);
        game.karts[i].lap = 3;
      }
      game.camScale = 0.94;
      var f0 = track.pts[0];
      /* Frame the crossing kart left of the results panel. */
      game.camX = f0.x - f0.tx * 60 + 310;
      game.camY = f0.y - f0.ty * 60;
      var colors = ['#ffd60a', '#ef476f', '#4cc9f0', '#06d6a0', '#ff9f1c', '#ffffff'];
      colors.forEach(function (color) {
        game.spawnParticles(player.x + (game.rng() - 0.5) * 260,
          player.y - 60 - game.rng() * 140,
          { n: 30, color: color, speed: 200, life: 1.8, size: 6, confetti: true });
      });
      showBanner('');
      game.bannerTime = 0;
    }
    computeStandings();
  }

  /* ---------- boot + loop ---------- */
  setupRace();
  game.state = 'menu';
  var shotParam = null;
  try {
    shotParam = new URLSearchParams(window.location.search).get('shot');
  } catch (e) { /* no URL API */ }
  if (shotParam && ['grid', 'race', 'item', 'finish'].indexOf(shotParam) >= 0) {
    setupShot(shotParam);
  }

  var lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    if (game.shotMode) { EK.render.draw(ctx, game); return; }
    if (!game.paused) {
      game.time += dt;
      if (game.bannerTime > 0) game.bannerTime -= dt;
      if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 2.4);
      if (game.state === 'countdown') {
        game.countdown -= dt;
        var beep = Math.ceil(game.countdown);
        if (beep < game.lastCountBeep && beep >= 1) {
          game.lastCountBeep = beep;
          EK.audio.count(false);
        }
        if (game.countdown <= 0) {
          game.state = 'race';
          game.raceTime = 0;
          game.karts.forEach(function (kart) { kart.lapStart = 0; });
          EK.audio.count(true);
          showBanner('GO!');
        }
      } else if (game.state === 'race') {
        updateRace(dt);
      } else if (game.state === 'finish') {
        /* AI keep circulating behind the results panel. */
        game.raceTime += dt;
        game.karts.forEach(function (kart) {
          if (!kart.isPlayer) {
            EK.karts.updateKart(game, kart, EK.karts.aiInput(game, kart, dt), dt);
          } else {
            EK.karts.updateKart(game, kart, { throttle: 0.4, steer: 0, drift: false }, dt);
          }
        });
        EK.items.update(game, dt);
        checkLapCrossings();
        computeStandings();
      }
      updateParticles(dt);
      updateCamera(dt);
      var speed01 = Math.min(1, Math.abs(EK.karts.forwardSpeed(game.player)) / 620);
      EK.audio.engine(speed01, game.state === 'race');
    }
    EK.render.draw(ctx, game);
  }
  requestAnimationFrame(frame);
})();
