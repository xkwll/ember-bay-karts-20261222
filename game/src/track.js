/* Ember Bay Karts — track.js
   Track geometry: a closed-loop sunset coastal circuit built from a smooth
   Catmull-Rom centerline, a dirt shortcut chord, item-crate rows, boost pads
   and seeded decoration. Also the distance / progress helpers the physics
   and standings rely on. No rendering of karts or HUD here. */
(function () {
  'use strict';
  var EK = window.EK = window.EK || {};

  /* Deterministic RNG so decoration and shot states are identical every run. */
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  EK.makeRng = makeRng;

  var WORLD = { w: 2800, h: 1900 };
  var HALF_W = 96;            /* asphalt half-width in world units */
  var KERB_W = 112;           /* outer edge of the red/white kerbs */

  /* Control points of the loop, clockwise from the start/finish straight.
     The east side bulges out into a fast sweeper + hairpin that the dirt
     shortcut cuts across. */
  var CONTROL = [
    [520, 1480], [950, 1640], [1450, 1580], [1880, 1430], [2260, 1490],
    [2510, 1210], [2360, 860], [2560, 510], [2210, 260], [1760, 370],
    [1410, 210], [1060, 410], [720, 300], [420, 610], [570, 960], [370, 1250]
  ];

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  /* Sample the loop into evenly usable points with tangent + normal. */
  var SAMPLES_PER_SEG = 18;
  var pts = [];
  (function buildCenterline() {
    var n = CONTROL.length;
    for (var i = 0; i < n; i++) {
      var p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
      var p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
      for (var j = 0; j < SAMPLES_PER_SEG; j++) {
        var p = catmull(p0, p1, p2, p3, j / SAMPLES_PER_SEG);
        pts.push({ x: p[0], y: p[1], tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
      }
    }
    var m = pts.length;
    for (var k = 0; k < m; k++) {
      var a = pts[(k - 1 + m) % m], b = pts[(k + 1) % m];
      var dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.hypot(dx, dy) || 1;
      pts[k].tx = dx / len; pts[k].ty = dy / len;
      pts[k].nx = -pts[k].ty; pts[k].ny = pts[k].tx;
    }
    /* Curvature estimate: heading change a little ahead, for AI braking. */
    for (var q = 0; q < m; q++) {
      var ahead = pts[(q + 10) % m];
      var cross = pts[q].tx * ahead.ty - pts[q].ty * ahead.tx;
      var dot = pts[q].tx * ahead.tx + pts[q].ty * ahead.ty;
      pts[q].curve = Math.abs(Math.atan2(cross, dot));
    }
  })();
  var N = pts.length;

  /* Dirt shortcut: a quadratic chord from the sweeper entry to the hairpin
     exit. Shorter than the loop, slower surface, two boost pads reward it. */
  var SHORTCUT = { ax: 2050, ay: 1445, cx: 2265, cy: 1130, bx: 2405, by: 815, halfW: 62 };
  var shortcutPts = [];
  for (var si = 0; si <= 40; si++) {
    var st = si / 40, su = 1 - st;
    shortcutPts.push({
      x: su * su * SHORTCUT.ax + 2 * su * st * SHORTCUT.cx + st * st * SHORTCUT.bx,
      y: su * su * SHORTCUT.ay + 2 * su * st * SHORTCUT.cy + st * st * SHORTCUT.by
    });
  }
  var boostPads = [0.32, 0.68].map(function (t) {
    var i = Math.round(t * 40);
    var p = shortcutPts[i], q = shortcutPts[Math.min(40, i + 1)];
    return { x: p.x, y: p.y, angle: Math.atan2(q.y - p.y, q.x - p.x), r: 44 };
  });

  function distToShortcut(x, y) {
    var best = Infinity;
    for (var i = 0; i < shortcutPts.length; i++) {
      var dx = x - shortcutPts[i].x, dy = y - shortcutPts[i].y;
      var d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  /* Nearest centerline sample. Searches a window around the kart's last
     index (fast, and keeps progress continuous); falls back to a full scan
     if the window result looks lost (teleport / shot setup). */
  function nearest(x, y, hint) {
    var best = -1, bestD = Infinity, i, idx, dx, dy, d;
    if (typeof hint === 'number' && hint >= 0) {
      for (i = -34; i <= 34; i++) {
        idx = ((hint + i) % N + N) % N;
        dx = x - pts[idx].x; dy = y - pts[idx].y; d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = idx; }
      }
      if (bestD < 420 * 420) return { index: best, dist: Math.sqrt(bestD) };
    }
    bestD = Infinity;
    for (i = 0; i < N; i++) {
      dx = x - pts[i].x; dy = y - pts[i].y; d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  /* Surface under a point: 'road' | 'kerb' | 'dirt' | 'off'. */
  function surfaceAt(x, y, hint) {
    var near = nearest(x, y, hint);
    if (near.dist <= HALF_W) return { kind: 'road', index: near.index, dist: near.dist };
    if (distToShortcut(x, y) <= SHORTCUT.halfW) return { kind: 'dirt', index: near.index, dist: near.dist };
    if (near.dist <= KERB_W) return { kind: 'kerb', index: near.index, dist: near.dist };
    return { kind: 'off', index: near.index, dist: near.dist };
  }

  /* Item crates: four rows of three across the asphalt. */
  var crateRows = [0.14, 0.38, 0.62, 0.86];
  var crates = [];
  crateRows.forEach(function (frac) {
    var idx = Math.floor(frac * N) % N;
    var p = pts[idx];
    [-56, 0, 56].forEach(function (off) {
      crates.push({
        x: p.x + p.nx * off, y: p.y + p.ny * off,
        index: idx, active: true, timer: 0, r: 30
      });
    });
  });

  /* Seeded decoration kept clear of the asphalt and the shortcut. */
  var decor = [];
  (function buildDecor() {
    var rng = makeRng(20261222);
    var kinds = ['palm', 'palm', 'rock', 'bush', 'umbrella', 'flower'];
    var tries = 0;
    while (decor.length < 240 && tries < 4000) {
      tries++;
      var x = 60 + rng() * (WORLD.w - 120);
      var y = 60 + rng() * (WORLD.h - 120);
      var near = nearest(x, y, -1);
      if (near.dist < KERB_W + 46) continue;
      if (distToShortcut(x, y) < SHORTCUT.halfW + 40) continue;
      decor.push({
        kind: kinds[Math.floor(rng() * kinds.length)],
        x: x, y: y, s: 0.75 + rng() * 0.8, rot: rng() * Math.PI * 2,
        hue: Math.floor(rng() * 4)
      });
    }
  })();

  /* Tyre stacks on the outside of the sharpest corners. */
  var tyres = [];
  for (var ti = 0; ti < N; ti += 6) {
    if (pts[ti].curve > 0.55) {
      var side = (pts[ti].tx * pts[(ti + 10) % N].ty - pts[ti].ty * pts[(ti + 10) % N].tx) > 0 ? -1 : 1;
      tyres.push({
        x: pts[ti].x + pts[ti].nx * side * (KERB_W + 26),
        y: pts[ti].y + pts[ti].ny * side * (KERB_W + 26)
      });
    }
  }

  EK.track = {
    world: WORLD,
    halfW: HALF_W,
    kerbW: KERB_W,
    pts: pts,
    count: N,
    shortcut: SHORTCUT,
    shortcutPts: shortcutPts,
    boostPads: boostPads,
    crates: crates,
    decor: decor,
    tyres: tyres,
    nearest: nearest,
    surfaceAt: surfaceAt,
    distToShortcut: distToShortcut,
    pointAt: function (index, lateral) {
      var p = pts[((index % N) + N) % N];
      return { x: p.x + p.nx * (lateral || 0), y: p.y + p.ny * (lateral || 0),
               angle: Math.atan2(p.ty, p.tx), tx: p.tx, ty: p.ty, nx: p.nx, ny: p.ny };
    }
  };
})();
