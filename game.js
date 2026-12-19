/* 雪球大作战 2026 — browser-native 3D H5 game (Three.js) */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };

  var CFG = {
    roundTime: 60,
    maxTargets: 6,
    spawnInterval: 0.78,
    throwCooldown: 0.26,
    comboWindow: 2.2,
    doubleDuration: 8
  };

  var el = {
    canvas: $('scene'), hud: $('hud'), start: $('start-screen'), end: $('end-screen'),
    loading: $('loading'), score: $('score'), time: $('time'), combo: $('combo'),
    comboCard: $('combo-card'), timeCard: document.querySelector('.time-card'),
    crosshair: $('crosshair'), floatLayer: $('float-layer'), powerup: $('powerup-banner'),
    pauseOverlay: $('pause-overlay'), muteBtn: $('mute-btn'), pauseBtn: $('pause-btn'),
    startBtn: $('start-btn'), restartBtn: $('restart-btn'), bestStart: $('best-start'),
    finalScore: $('final-score'), finalCombo: $('final-combo'), finalHits: $('final-hits'),
    finalBest: $('final-best'), newRecord: $('new-record'),
    comboFill: $('combo-fill'), accuracy: $('accuracy'), throws: $('throws'),
    countdown: $('countdown'), cinematic: $('cinematic'), cineLine: $('cine-line'),
    cineSkip: $('cine-skip'), cineBtn: $('cinematic-btn'), posterBtn: $('poster-btn'),
    posterModal: $('poster-modal'), posterClose: $('poster-close'),
    grade: $('grade'), finalAccuracy: $('final-accuracy'),
    resumeBtn: $('resume-btn'), pauseRestartBtn: $('pause-restart-btn'), homeBtn: $('home-btn'),
    endHomeBtn: $('end-home-btn'), endPosterBtn: $('end-poster-btn'),
    musicBtn: $('music-btn'), musicBtnStart: $('music-btn-start'), musicPanel: $('music-panel'),
    musicClose: $('music-close'), musicTracks: $('music-tracks'), musicAuto: $('music-auto')
  };

  var state = {
    phase: 'loading', score: 0, time: CFG.roundTime, combo: 0, bestCombo: 0,
    hits: 0, throws: 0, comboTimer: 0, doubleTimer: 0, throwTimer: 0, spawnTimer: 0,
    firing: false, muted: false, best: 0, countdown: 0, countdownEnd: 0,
    pointer: new THREE.Vector2(0, 0), px: window.innerWidth / 2, py: window.innerHeight / 2
  };

  try { state.best = parseInt(localStorage.getItem('xmas2026_snowball_best') || '0', 10) || 0; } catch (e) { state.best = 0; }
  try { state.muted = localStorage.getItem('xmas2026_muted') === '1'; } catch (e) {}
  el.bestStart.textContent = state.best;
  el.muteBtn.textContent = state.muted ? '🔇' : '🔊';

  // ---------------------------------------------------------------- renderer
  var renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x131b3e);
  scene.fog = new THREE.Fog(0x2b3159, 26, 72);

  var camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 4.6, 11.4);
  camera.lookAt(0, 1.75, -1.5);

  // ---------------------------------------------------------------- lighting
  scene.add(new THREE.HemisphereLight(0xdce8ff, 0x3b4762, 1.15));
  var moon = new THREE.DirectionalLight(0xfff0dc, 1.35);
  moon.position.set(-9, 17, 9);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.left = -18; moon.shadow.camera.right = 18;
  moon.shadow.camera.top = 18; moon.shadow.camera.bottom = -18;
  moon.shadow.camera.near = 1; moon.shadow.camera.far = 50;
  moon.shadow.bias = -0.0012;
  scene.add(moon);
  var treeLight = new THREE.PointLight(0xffc06a, 3.4, 24, 2);
  treeLight.position.set(-7, 4.5, -6);
  scene.add(treeLight);
  var coolLight = new THREE.PointLight(0x8fd4ff, 1.3, 18, 2);
  coolLight.position.set(7, 3.8, -8);
  scene.add(coolLight);
  var warmFill = new THREE.PointLight(0xffb469, 1.2, 26, 2);
  warmFill.position.set(0, 3, -12);
  scene.add(warmFill);

  // ---------------------------------------------------------------- helpers
  function glowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  var glow = glowTexture();

  function mat(color, rough, metal, emissive, ei) {
    return new THREE.MeshStandardMaterial({
      color: color, roughness: rough === undefined ? 0.72 : rough,
      metalness: metal || 0, emissive: emissive || 0x000000,
      emissiveIntensity: ei || 0
    });
  }

  // ---------------------------------------------------------------- sky
  var skyURLs = ['./assets/sky.png'];
  function loadSky(i) {
    if (i >= skyURLs.length) return;
    var loader = new THREE.TextureLoader();
    loader.setCrossOrigin('');
    loader.load(skyURLs[i], function (tex) {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      scene.background = tex;
      scene.fog.color.set(0x1a2748);
    }, undefined, function () { loadSky(i + 1); });
  }
  loadSky(0);

  // big warm moon with soft halo
  var moonDisc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ color: 0xfff4dd, transparent: true, opacity: 0.9 }));
  moonDisc.position.set(23, 15, -42); scene.add(moonDisc);
  var moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffe8b8, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  moonHalo.position.copy(moonDisc.position); moonHalo.scale.set(14, 14, 1); scene.add(moonHalo);

  // ---------------------------------------------------------------- ground
  var groundGeo = new THREE.PlaneGeometry(150, 150, 70, 70);
  groundGeo.rotateX(-Math.PI / 2);
  var gp = groundGeo.attributes.position;
  for (var gi = 0; gi < gp.count; gi++) {
    var gx = gp.getX(gi), gz = gp.getZ(gi);
    gp.setY(gi, Math.sin(gx * 0.15) * Math.cos(gz * 0.13) * 0.24 + Math.sin(gx * 0.045 + gz * 0.06) * 0.3);
  }
  groundGeo.computeVertexNormals();
  var ground = new THREE.Mesh(groundGeo, mat(0xe8f2ff, 0.88, 0.02));
  ground.receiveShadow = true;
  scene.add(ground);

  // ---------------------------------------------------------------- poster scenery
  function starShape(r) {
    var s = new THREE.Shape();
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 2 + i * Math.PI / 5, rr = (i % 2) ? r * 0.45 : r;
      var x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
    }
    s.closePath(); return s;
  }
  var warmLights = [];
  function addGlowSprite(parent, color, pos, size, opacity) {
    var hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: color, transparent: true, opacity: opacity || 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    hl.position.copy(pos); hl.scale.set(size, size, 1); parent.add(hl); return hl;
  }
  function buildCabin(x, z, s, rot) {
    var g = new THREE.Group();
    var wood = mat(0x6b4630, 0.95), snow = mat(0xf2f8ff, 0.9);
    var base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 2.2), wood);
    base.position.y = 0.85; base.castShadow = true; g.add(base);
    for (var i = 0; i < 4; i++) {
      var log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.65, 6), mat(0x4a2f1e, 0.95));
      log.rotation.z = Math.PI / 2; log.position.set(0, 0.35 + i * 0.4, 1.12); g.add(log);
    }
    var r1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 2.6), snow);
    r1.position.set(-0.68, 2.15, 0); r1.rotation.z = 0.62; g.add(r1);
    var r2 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 2.6), snow);
    r2.position.set(0.68, 2.15, 0); r2.rotation.z = -0.62; g.add(r2);
    var winMat = mat(0xffd07a, 0.4, 0, 0xffb046, 2.2);
    [-0.8, 0.8].forEach(function (wx) {
      var w = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.6), winMat);
      w.position.set(wx, 1.0, 1.115); g.add(w);
      addGlowSprite(g, 0xffc46a, new THREE.Vector3(wx, 1.0, 1.25), 1.7, 0.5);
    });
    var door = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.08), mat(0x3a2418, 0.9));
    door.position.set(0, 0.48, 1.14); g.add(door);
    var ch = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 0.35), mat(0x5a3b2b, 0.9));
    ch.position.set(0.75, 2.45, -0.4); g.add(ch);
    var chSnow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.42), snow);
    chSnow.position.set(0.75, 2.8, -0.4); g.add(chSnow);
    var pl = new THREE.PointLight(0xffb45e, 1.5, 9, 2);
    pl.position.set(0, 1.4, 1.2); g.add(pl); warmLights.push(pl);
    g.position.set(x, 0, z); g.rotation.y = rot || 0; g.scale.setScalar(s || 1);
    scene.add(g); return g;
  }
  buildCabin(-12, -11, 1.05, 0.25);
  buildCabin(-5.5, -15.5, 0.85, 0.05);
  buildCabin(4.5, -15, 0.9, -0.1);
  buildCabin(12, -11.5, 1.0, -0.3);
  buildCabin(0, -19.5, 0.8, 0);

  // frozen pond with subtle ice cracks
  var pond = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({
    color: 0x8fb9dd, roughness: 0.18, metalness: 0.4, emissive: 0x16324f, emissiveIntensity: 0.3,
    transparent: true, opacity: 0.88
  }));
  pond.rotation.x = -Math.PI / 2; pond.scale.set(4.2, 2.0, 1); pond.position.set(-2.2, 0.035, 3.2);
  scene.add(pond);
  for (var ic = 0; ic < 6; ic++) {
    var ang = rand(0, 6.283), rr = rand(0.4, 1.4);
    var pts = [new THREE.Vector3(-2.2 + Math.cos(ang) * rr, 0.05, 3.2 + Math.sin(ang) * rr * 0.5),
      new THREE.Vector3(-2.2 + Math.cos(ang + 0.6) * (rr + 0.7), 0.05, 3.2 + Math.sin(ang + 0.6) * (rr + 0.7) * 0.5)];
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.45 })));
  }

  // snow drifts
  var driftMat = mat(0xf4f9ff, 0.92);
  for (var sd = 0; sd < 18; sd++) {
    var da = rand(0, 6.283), dr = rand(10, 26);
    var drift = new THREE.Mesh(new THREE.SphereGeometry(rand(0.7, 2.1), 10, 7), driftMat);
    drift.position.set(Math.cos(da) * dr, -0.15, Math.sin(da) * dr - 4);
    drift.scale.set(1, rand(0.18, 0.34), rand(0.7, 1.2)); scene.add(drift);
  }

  // wooden fence behind the play area
  var fenceMat = mat(0x6b4a32, 0.95);
  for (var f = -12; f <= 12; f += 1.2) {
    if (Math.abs(f) < 3) continue;
    var post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.12), fenceMat);
    post.position.set(f, 0.32, -9.6); scene.add(post);
  }
  [-1, 1].forEach(function (side) {
    var rail = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.08, 0.08), fenceMat);
    rail.position.set(side * 7.5, 0.45, -9.6); scene.add(rail);
  });

  function buildLantern(x, z) {
    var g = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 8), mat(0x4a3324, 0.9));
    pole.position.y = 0.75; g.add(pole);
    var lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.3), mat(0xffd98a, 0.35, 0, 0xffae45, 2.2));
    lamp.position.y = 1.65; g.add(lamp);
    addGlowSprite(g, 0xffc46a, new THREE.Vector3(0, 1.65, 0), 2.2, 0.7);
    g.position.set(x, 0, z); scene.add(g);
  }
  buildLantern(-3.4, -5.4); buildLantern(2.6, -7.2); buildLantern(-10, -8.5); buildLantern(10, -8.5);

  // distant mountains
  for (var m = 0; m < 9; m++) {
    var mx = -40 + m * 10 + rand(-3, 3), mh = rand(8, 16);
    var mt = new THREE.Mesh(new THREE.ConeGeometry(rand(5, 9), mh, 5), mat(0x5f6f92, 1));
    mt.position.set(mx, mh / 2 - 1, -46); scene.add(mt);
    var cap = new THREE.Mesh(new THREE.ConeGeometry(rand(2, 3.5), mh * 0.35, 5), mat(0xe3edfa, 0.95));
    cap.position.set(mx, mh * 0.82 - 1, -46); scene.add(cap);
  }

  // distant castle on the right cliff
  var castle = new THREE.Group();
  var stone = mat(0x39435e, 0.95);
  [-2.2, 0, 2.2].forEach(function (cx, i) {
    var h = i === 1 ? 7.5 : 5.2;
    var tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, h, 8), stone);
    tower.position.set(cx, h / 2, 0); castle.add(tower);
    var roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 8), mat(0x1d2b46, 0.9));
    roof.position.set(cx, h + 1.2, 0); castle.add(roof);
    var win = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.5), mat(0xffcf7a, 0.4, 0, 0xffa83c, 2));
    win.position.set(cx, h * 0.6, 1.12); castle.add(win);
  });
  castle.position.set(22, 0, -32); castle.scale.setScalar(1.5); scene.add(castle);

  // ground sparkles
  var sparkCount = 1400, sparkPos = new Float32Array(sparkCount * 3);
  for (var si = 0; si < sparkCount; si++) {
    sparkPos[si * 3] = rand(-24, 24);
    sparkPos[si * 3 + 1] = rand(0.06, 0.5);
    sparkPos[si * 3 + 2] = rand(-26, 12);
  }
  var sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  var sparkMat = new THREE.PointsMaterial({ color: 0xbfe8ff, size: 0.13, map: glow, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  var sparkles = new THREE.Points(sparkGeo, sparkMat);
  scene.add(sparkles);

  // falling snow
  var snowCount = 1500, snowPos = new Float32Array(snowCount * 3), snowData = [];
  for (var ni = 0; ni < snowCount; ni++) {
    snowPos[ni * 3] = rand(-32, 32);
    snowPos[ni * 3 + 1] = rand(0, 28);
    snowPos[ni * 3 + 2] = rand(-34, 16);
    snowData.push({ speed: rand(0.7, 2.1), phase: rand(0, 6.28), sway: rand(0.2, 0.7) });
  }
  var snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  var snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: glow, transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  var snow = new THREE.Points(snowGeo, snowMat);
  scene.add(snow);

  // floating celebration motes in festive colors
  var moteCount = 300, motePos = new Float32Array(moteCount * 3), moteCol = new Float32Array(moteCount * 3), moteData = [];
  var motePalette = [[1, 0.84, 0.42], [1, 0.55, 0.62], [0.65, 0.95, 0.85], [1, 0.96, 0.8]];
  for (var mo = 0; mo < moteCount; mo++) {
    motePos[mo * 3] = rand(-16, 16); motePos[mo * 3 + 1] = rand(0.5, 11); motePos[mo * 3 + 2] = rand(-16, 5);
    var mc = motePalette[mo % motePalette.length];
    moteCol[mo * 3] = mc[0]; moteCol[mo * 3 + 1] = mc[1]; moteCol[mo * 3 + 2] = mc[2];
    moteData.push({ speed: rand(0.12, 0.55), phase: rand(0, 6.28) });
  }
  var moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
  var moteMat = new THREE.PointsMaterial({ size: 0.19, map: glow, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  var motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // ---------------------------------------------------------------- christmas tree
  var treeBulbs = [];
  function buildTree(x, z, s) {
    var g = new THREE.Group();
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 1.3, 10), mat(0x6b4127, 0.9));
    trunk.position.y = 0.65; trunk.castShadow = true; g.add(trunk);
    var green = [0x0d4a35, 0x105a40, 0x0e523b];
    var layers = [{ r: 2.4, h: 2.5, y: 2.0 }, { r: 1.85, h: 2.3, y: 3.25 }, { r: 1.25, h: 2.1, y: 4.4 }];
    for (var l = 0; l < layers.length; l++) {
      var cone = new THREE.Mesh(new THREE.ConeGeometry(layers[l].r, layers[l].h, 11), mat(green[l], 0.78, 0, 0x062018, 0.35));
      cone.position.y = layers[l].y; cone.castShadow = true; cone.receiveShadow = true; g.add(cone);
    }
    var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.62), mat(0xffd75e, 0.25, 0.4, 0xffb020, 2.4));
    star.position.y = 5.85; star.scale.set(1, 1.4, 1); g.add(star);
    var starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd76b, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    starGlow.position.y = 5.85; starGlow.scale.set(4.4, 4.4, 1); g.add(starGlow);
    var garlandMat = mat(0xffc964, 0.35, 0.55, 0x8a5a10, 0.4);
    [[1.95, 2.05], [3.2, 1.52], [4.35, 0.98]].forEach(function (gl) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(gl[1], 0.045, 6, 30), garlandMat);
      ring.rotation.x = Math.PI / 2; ring.position.y = gl[0]; g.add(ring);
    });
    var bulbColors = [0xffd76b, 0xffc14d, 0xff9a5a, 0xff6b7d, 0xffd76b, 0xffe9a8];
    for (var b = 0; b < 84; b++) {
      var ly = rand(1.25, 5.0);
      var maxR = ly < 2.4 ? 2.1 : ly < 3.5 ? 1.6 : ly < 4.6 ? 1.05 : 0.55;
      var a = rand(0, 6.283), r = rand(0.28, maxR);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 7), mat(0xffffff, 0.3, 0, bulbColors[b % bulbColors.length], 2.1));
      bulb.position.set(Math.cos(a) * r, ly, Math.sin(a) * r);
      g.add(bulb);
      var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: bulbColors[b % bulbColors.length], transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.position.copy(bulb.position); halo.scale.set(0.6, 0.6, 1); g.add(halo);
      treeBulbs.push({ bulb: bulb, halo: halo, phase: rand(0, 6.28) });
    }

    // hanging baubles with gold caps and soft halos
    var ornamentColors = [0xe23b4f, 0xffd76b, 0x2b7fc4, 0x8ee6c8, 0xff8fbf];
    for (var o = 0; o < 22; o++) {
      var oy = rand(1.5, 4.9);
      var oMax = oy < 2.4 ? 1.9 : oy < 3.5 ? 1.4 : oy < 4.6 ? 0.9 : 0.45;
      var oa = rand(0, 6.283), orad = rand(0.35, oMax);
      var op = new THREE.Vector3(Math.cos(oa) * orad, oy, Math.sin(oa) * orad);
      var ocol = ornamentColors[o % ornamentColors.length];
      var ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat(ocol, 0.16, 0.55, ocol, 0.3));
      ball.position.copy(op); g.add(ball);
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), mat(0xffd76b, 0.28, 0.75));
      cap.position.copy(op); cap.position.y += 0.17; g.add(cap);
      var bhalo = addGlowSprite(g, ocol, op, 0.8, 0.42);
      treeBulbs.push({ bulb: ball, halo: bhalo, phase: rand(0, 6.28) });
    }

    // candy canes, pinecones and ribbon bows
    for (var c = 0; c < 9; c++) {
      var cy = rand(1.6, 4.3), cMax = cy < 2.4 ? 1.85 : cy < 3.5 ? 1.35 : 0.85;
      var ca = rand(0, 6.283), crad = rand(0.4, cMax);
      var cane = new THREE.Group();
      var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.44, 8), mat(0xfff4e4, 0.45));
      cane.add(stick);
      var hook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.045, 8, 14, Math.PI * 1.15), mat(0xe23b4f, 0.45));
      hook.position.y = 0.22; hook.rotation.z = Math.PI / 2; cane.add(hook);
      for (var st = 0; st < 3; st++) {
        var stripe = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.014, 6, 10), mat(0xe23b4f, 0.45));
        stripe.rotation.x = Math.PI / 2; stripe.position.y = -0.14 + st * 0.13; cane.add(stripe);
      }
      cane.position.set(Math.cos(ca) * crad, cy, Math.sin(ca) * crad);
      cane.rotation.z = rand(-0.35, 0.35); g.add(cane);
    }
    for (var pc = 0; pc < 12; pc++) {
      var py = rand(1.4, 4.6), pMax = py < 2.4 ? 1.9 : py < 3.5 ? 1.4 : 0.85;
      var pa = rand(0, 6.283), prad = rand(0.4, pMax);
      var coneOrn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 8), mat(0x8b5a33, 0.9));
      coneOrn.position.set(Math.cos(pa) * prad, py, Math.sin(pa) * prad);
      coneOrn.rotation.z = Math.PI; g.add(coneOrn);
      var coneSnow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mat(0xf6fbff, 0.9));
      coneSnow.position.copy(coneOrn.position); coneSnow.position.y += 0.12; g.add(coneSnow);
    }
    for (var bw = 0; bw < 6; bw++) {
      var by = rand(1.8, 4.2), bMax = by < 2.4 ? 1.8 : by < 3.5 ? 1.3 : 0.8;
      var ba = rand(0, 6.283), brad = rand(0.4, bMax);
      var bow = new THREE.Group();
      [-1, 1].forEach(function (side) {
        var loop = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 14), mat(side > 0 ? 0xe23b4f : 0xff9a5a, 0.45));
        loop.position.x = side * 0.12; loop.rotation.y = Math.PI / 2; bow.add(loop);
      });
      var knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), mat(0xffd76b, 0.3, 0.5));
      bow.add(knot);
      bow.position.set(Math.cos(ba) * brad, by, Math.sin(ba) * brad); g.add(bow);
    }
    // fine tinsel strands
    for (var ts = 0; ts < 5; ts++) {
      var ta = rand(0, 6.283), tpts = [];
      for (var tp = 0; tp < 8; tp++) {
        var tt = tp / 7;
        tpts.push(new THREE.Vector3(Math.cos(ta) * (0.2 + tt * 1.6), 5.0 - tt * 3.5, Math.sin(ta) * (0.2 + tt * 1.6)));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(tpts), new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.55 })));
    }

    var giftCols = [0xc62b3d, 0x156b4f, 0x2b5fa8, 0xe0a52c];
    for (var k = 0; k < 5; k++) {
      var box = new THREE.Mesh(new THREE.BoxGeometry(rand(0.5, 0.85), rand(0.45, 0.7), rand(0.5, 0.85)), mat(giftCols[k % 4], 0.55, 0.05));
      var ang = rand(0, 6.283), rr = rand(1.1, 2.1);
      box.position.set(Math.cos(ang) * rr, box.geometry.parameters.height / 2, Math.sin(ang) * rr);
      box.rotation.y = rand(0, 3.14); box.castShadow = true; g.add(box);
      var ribbon = new THREE.Mesh(new THREE.BoxGeometry(box.geometry.parameters.width * 1.02, 0.09, 0.12), mat(0xffd76b, 0.4, 0.3));
      ribbon.position.copy(box.position); ribbon.position.y += box.geometry.parameters.height / 2 + 0.01;
      ribbon.rotation.y = box.rotation.y; g.add(ribbon);
    }
    g.position.set(x, 0, z); g.scale.setScalar(s || 1);
    scene.add(g);
    return { group: g, star: star, glow: starGlow };
  }
  var mainTree = buildTree(-7.4, -6.2, 1);
  var smallTree = buildTree(8.6, -9.5, 0.62);

  // distant pines
  for (var dt = 0; dt < 22; dt++) {
    var px = rand(-34, 34), pz = rand(-30, -16);
    var pine = new THREE.Mesh(new THREE.ConeGeometry(rand(1.1, 2.4), rand(3.5, 6.5), 7), mat(0x123b39, 0.95));
    pine.position.set(px, pine.geometry.parameters.height / 2 - 0.2, pz);
    scene.add(pine);
  }

  // string lights
  var stringBulbs = [];
  var curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-13, 5.6, -12), new THREE.Vector3(-6, 4.4, -13),
    new THREE.Vector3(0, 5.1, -13.5), new THREE.Vector3(6, 4.3, -13),
    new THREE.Vector3(13, 5.6, -12)
  ]);
  for (var sb = 0; sb < 26; sb++) {
    var p = curve.getPoint(sb / 25);
    var col = [0xffd76b, 0xffb75e, 0xffe9a8][sb % 3];
    var bl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat(0xffffff, 0.3, 0, col, 2));
    bl.position.copy(p); scene.add(bl);
    var hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: col, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
    hl.position.copy(p); hl.scale.set(0.9, 0.9, 1); scene.add(hl);
    stringBulbs.push({ bulb: bl, halo: hl, phase: rand(0, 6.28) });
  }

  // ---------------------------------------------------------------- player
  function buildPlayer() {
    var g = new THREE.Group();
    var white = mat(0xf6fbff, 0.82);
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), white);
    body.position.y = 0.95; body.scale.y = 1.12; body.castShadow = true; g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14), white);
    head.position.y = 1.72; head.castShadow = true; g.add(head);
    var eyeMat = mat(0x1a2230, 0.5);
    [-0.15, 0.15].forEach(function (ex) {
      var e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      e.position.set(ex, 1.78, -0.4); g.add(e);
    });
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 8), mat(0xff8c33, 0.6));
    nose.rotation.x = -Math.PI / 2; nose.position.set(0, 1.68, -0.5); g.add(nose);
    var scarf = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.11, 8, 18), mat(0xd42b3f, 0.8));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.36; g.add(scarf);
    var tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.1), mat(0xd42b3f, 0.8));
    tail.position.set(0.28, 1.12, 0.12); tail.rotation.z = -0.3; g.add(tail);
    var coalBtn = mat(0x1c222c, 0.6);
    [0.75, 1.0, 1.25].forEach(function (by) {
      var btn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), coalBtn);
      btn.position.set(0, by, -0.56); g.add(btn);
    });
    var hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.44, 14), mat(0xc62b3d, 0.8));
    hat.position.y = 2.16; g.add(hat);
    var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.09, 16), mat(0xc62b3d, 0.8));
    brim.position.y = 1.96; g.add(brim);
    var pom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), white);
    pom.position.y = 2.42; g.add(pom);
    var armPivot = new THREE.Group();
    armPivot.position.set(0.52, 1.32, 0);
    var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 10), white);
    arm.position.y = -0.3; arm.castShadow = true; armPivot.add(arm);
    var mitten = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), mat(0xc62b3d, 0.8));
    mitten.position.y = -0.68; armPivot.add(mitten);
    armPivot.rotation.z = -0.35; g.add(armPivot);
    var leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 10), white);
    leftArm.position.set(-0.52, 1.02, 0); leftArm.rotation.z = 0.3; g.add(leftArm);
    g.position.set(0, 0, 5.0); g.scale.setScalar(0.95);
    scene.add(g);
    return { group: g, arm: armPivot };
  }
  var player = buildPlayer();

  // ---------------------------------------------------------------- snowball friends
  var friends = [], friendBalls = [], friendThrowT = 1.2;
  function buildFriend(x, z, scarfColor, hatColor, topHat) {
    var g = new THREE.Group();
    var white = mat(0xf7fbff, 0.85);
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), white);
    body.position.y = 0.62; body.scale.y = 1.08; body.castShadow = true; g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), white);
    head.position.y = 1.18; head.castShadow = true; g.add(head);
    var eyeMat = mat(0x1a2230, 0.5);
    [-0.1, 0.1].forEach(function (ex) {
      var e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeMat);
      e.position.set(ex, 1.23, -0.27); g.add(e);
    });
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 8), mat(0xff8c33, 0.6));
    nose.rotation.x = -Math.PI / 2; nose.position.set(0, 1.16, -0.33); g.add(nose);
    var scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.075, 8, 16), mat(scarfColor, 0.8));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.92; g.add(scarf);
    [0.46, 0.66].forEach(function (by) {
      var b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), mat(0x1c222c, 0.6));
      b.position.set(0, by, -0.39); g.add(b);
    });
    if (topHat) {
      var h = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.32, 12), mat(0x1f2a3a, 0.8));
      h.position.y = 1.55; g.add(h);
      var br = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), mat(0x1f2a3a, 0.8));
      br.position.y = 1.4; g.add(br);
    } else {
      var be = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10, 0, 6.283, 0, Math.PI / 2), mat(hatColor, 0.8));
      be.position.y = 1.4; g.add(be);
      var pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), white);
      pom.position.y = 1.67; g.add(pom);
    }
    var arm = new THREE.Group();
    arm.position.set(0.36, 0.98, 0);
    var limb = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.48, 8), white);
    limb.position.y = -0.22; arm.add(limb);
    var mitten = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat(scarfColor, 0.8));
    mitten.position.y = -0.47; arm.add(mitten);
    arm.rotation.z = -0.4; g.add(arm);
    var leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.48, 8), white);
    leftArm.position.set(-0.36, 0.86, 0); leftArm.rotation.z = 0.5; g.add(leftArm);
    var spark = addGlowSprite(g, 0xffd76b, new THREE.Vector3(0, 1.75, 0), 1.1, 0.45);
    g.position.set(x, 0, z); g.scale.setScalar(0.95);
    g.rotation.y = Math.atan2(-x, -z + 1);
    scene.add(g);
    var rec = { group: g, arm: arm, spark: spark, phase: rand(0, 6.28), pos: new THREE.Vector3(x, 0, z) };
    friends.push(rec);
    return rec;
  }
  buildFriend(-8.6, -2.5, 0xe23b4f, 0x2b7fc4, false);
  buildFriend(8.6, -2.5, 0x2f8f6b, 0xe23b4f, true);
  buildFriend(-9.2, -6.5, 0xffb43c, 0x6b4fa8, false);
  buildFriend(9.2, -6.5, 0xe23b4f, 0x156b4f, true);
  buildFriend(-3.8, -10.8, 0x2b7fc4, 0xe23b4f, false);
  buildFriend(3.8, -10.8, 0x8ee6c8, 0x2b7fc4, true);

  function friendThrow() {
    if (friends.length < 2) return;
    var a = friends[Math.floor(Math.random() * friends.length)];
    var b = friends[Math.floor(Math.random() * friends.length)];
    if (a === b) return;
    var start = a.pos.clone().add(new THREE.Vector3(0, 1.05, 0));
    var end = b.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
    var ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(0xffffff, 0.7, 0, 0x99ccff, 0.2));
    ball.position.copy(start); scene.add(ball);
    friendBalls.push({ mesh: ball, start: start, end: end, t: 0, dur: rand(0.7, 1.1), arc: rand(0.8, 1.5) });
    a.arm.rotation.x = -1.1;
  }
  function updateFriends(dt, time) {
    for (var i = 0; i < friends.length; i++) {
      var f = friends[i];
      f.group.position.y = Math.abs(Math.sin(time * 2.4 + f.phase)) * 0.12;
      f.group.rotation.z = Math.sin(time * 1.8 + f.phase) * 0.06;
      f.arm.rotation.x += (0 - f.arm.rotation.x) * Math.min(1, dt * 5);
      f.spark.material.opacity = 0.32 + 0.22 * Math.sin(time * 3 + f.phase);
    }
    friendThrowT -= dt;
    if (friendThrowT <= 0) { friendThrow(); friendThrowT = rand(0.8, 1.6); }
    for (var k = friendBalls.length - 1; k >= 0; k--) {
      var fb = friendBalls[k]; fb.t += dt;
      var p = Math.min(1, fb.t / fb.dur);
      fb.mesh.position.lerpVectors(fb.start, fb.end, p);
      fb.mesh.position.y += Math.sin(p * Math.PI) * fb.arc;
      if (p >= 1) {
        burst(fb.mesh.position.clone(), 0xdff2ff, 12, 0.8);
        scene.remove(fb.mesh); fb.mesh.geometry.dispose(); fb.mesh.material.dispose();
        friendBalls.splice(k, 1);
      }
    }
  }

  // ---------------------------------------------------------------- santa sleigh
  var sleighGifts = [], sleighT = 0, giftDropT = 0;
  function buildSleigh() {
    var root = new THREE.Group();
    var red = mat(0xc62b3d, 0.62, 0.05);
    var gold = mat(0xffcf5a, 0.32, 0.6, 0x8a5c00, 0.3);
    var white = mat(0xf5e8d5, 0.85);
    var dark = mat(0x2a1d1c, 0.7);
    var rig = { root: root, deer: [] };

    for (var d = 0; d < 2; d++) {
      var deer = new THREE.Group();
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), white);
      body.scale.set(1.5, 0.9, 0.9); deer.add(body);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.75, 10), white);
      neck.position.set(0.72, 0.38, 0); neck.rotation.z = -0.5; deer.add(neck);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), white);
      head.position.set(1.06, 0.72, 0); deer.add(head);
      var snout = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(0xe8c9a8, 0.8));
      snout.position.set(1.3, 0.62, 0); snout.scale.set(1.3, 0.8, 0.8); deer.add(snout);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), mat(0xff5a5a, 0.35, 0, 0xff2a2a, 1.6));
      nose.position.set(1.45, 0.62, 0); deer.add(nose);
      [-0.16, 0.16].forEach(function (ey) {
        var e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), dark);
        e.position.set(1.18, 0.8, ey); deer.add(e);
      });
      var antlerMat = mat(0xa97a4a, 0.85);
      [-1, 1].forEach(function (side) {
        var a1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.72, 6), antlerMat);
        a1.position.set(0.96, 1.14, side * 0.12); a1.rotation.z = -0.25; a1.rotation.x = side * 0.3; deer.add(a1);
        var a2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.05, 0.5, 6), antlerMat);
        a2.position.set(0.8, 1.46, side * 0.22); a2.rotation.z = -0.6; a2.rotation.x = side * 0.5; deer.add(a2);
        var a3 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.04, 0.34, 6), antlerMat);
        a3.position.set(1.14, 1.5, side * 0.14); a3.rotation.z = 0.35; a3.rotation.x = side * 0.25; deer.add(a3);
        var a4 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.28, 6), antlerMat);
        a4.position.set(0.66, 1.72, side * 0.26); a4.rotation.z = -0.35; a4.rotation.x = side * 0.6; deer.add(a4);
      });
      var legs = [];
      [[-0.55, -0.28], [0.5, -0.28], [-0.55, 0.28], [0.5, 0.28]].forEach(function (p) {
        var pivot = new THREE.Group(); pivot.position.set(p[0], -0.38, p[1]);
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.65, 8), white);
        leg.position.y = -0.32; pivot.add(leg);
        var hoof = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), dark);
        hoof.position.y = -0.65; pivot.add(hoof);
        deer.add(pivot); legs.push(pivot);
      });
      var harness = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 8, 16), red);
      harness.rotation.y = Math.PI / 2; harness.position.set(0.2, 0.05, 0); deer.add(harness);
      var bell = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), gold);
      bell.position.set(0.2, -0.5, 0); deer.add(bell);
      deer.position.set(d === 0 ? -3.1 : -1.3, 0, d === 0 ? -0.25 : 0.25);
      root.add(deer); rig.deer.push({ group: deer, legs: legs, phase: d * 1.6 });
    }

    [0, 1].forEach(function (i) {
      var pts = [new THREE.Vector3(-1.0, 0.1, i ? 0.22 : -0.22), new THREE.Vector3(0.6, 0.05, i ? 0.22 : -0.22)];
      var geo = new THREE.BufferGeometry().setFromPoints(pts);
      root.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.85 })));
    });

    var sleigh = new THREE.Group();
    var hull = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.75, 1.25), red);
    hull.position.y = 0.15; sleigh.add(hull);
    var inner = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 1.0), mat(0x5a101c, 0.8));
    inner.position.y = 0.55; sleigh.add(inner);
    var trim = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.09, 1.3), gold);
    trim.position.y = 0.56; sleigh.add(trim);
    var emblemGeo = new THREE.ShapeGeometry(starShape(0.34));
    var emblemMat = new THREE.MeshBasicMaterial({ color: 0xffd76b, side: THREE.DoubleSide });
    [1, -1].forEach(function (side) {
      var emblem = new THREE.Mesh(emblemGeo, emblemMat);
      emblem.position.set(0.15, 0.18, side * 0.64);
      if (side < 0) emblem.rotation.y = Math.PI;
      sleigh.add(emblem);
    });
    var back = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 1.25), red);
    back.position.set(-1.1, 0.7, 0); sleigh.add(back);
    [-1, 1].forEach(function (side) {
      var curl = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.075, 8, 18, Math.PI * 1.25), gold);
      curl.position.set(1.2, 0.55, side * 0.58); curl.rotation.y = Math.PI / 2; curl.rotation.z = -0.5; sleigh.add(curl);
      var runner = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.055, 6, 26, Math.PI), gold);
      runner.position.set(0, -0.45, side * 0.6); runner.rotation.y = Math.PI / 2; sleigh.add(runner);
    });
    for (var k = 0; k < 3; k++) {
      var b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.32, 0.35), mat([0xffcf5a, 0x2f8f6b, 0xe23b4f][k], 0.5));
      b.position.set(-0.5 + k * 0.5, 0.78, (k - 1) * 0.18); b.rotation.y = rand(-0.3, 0.3); sleigh.add(b);
    }
    var santa = new THREE.Group();
    var coat = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), red);
    coat.scale.y = 1.15; coat.position.y = 0.95; santa.add(coat);
    var face = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), mat(0xffd9b8, 0.85));
    face.position.y = 1.5; santa.add(face);
    var beard = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), white);
    beard.position.set(0.08, 1.34, 0); beard.scale.set(0.95, 1.2, 0.95); santa.add(beard);
    var hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 12), red);
    hat.position.y = 1.88; hat.rotation.z = -0.25; santa.add(hat);
    var pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), white);
    pom.position.set(0.14, 2.12, 0); santa.add(pom);
    var belt = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.06, 8, 16), mat(0x1a1a1a, 0.7));
    belt.rotation.x = Math.PI / 2; belt.position.y = 0.88; santa.add(belt);
    santa.position.set(-0.35, 0.28, 0); sleigh.add(santa);
    sleigh.position.set(1.35, 0, 0); root.add(sleigh);

    var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd76b, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(-0.8, 0.2, 0); halo.scale.set(6, 4, 1); root.add(halo);
    rig.halo = halo;
    root.scale.setScalar(0.95);
    root.position.set(-7, 7.6, -8.5);
    scene.add(root);
    return rig;
  }
  var sleigh = buildSleigh();

  function dropSleighGift() {
    var pos = sleigh.root.position.clone().add(new THREE.Vector3(2.0, -0.4, rand(-0.4, 0.4)));
    var g = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat(0xffcf5a, 0.4, 0.25, 0xffa410, 0.5));
    g.position.copy(pos); scene.add(g);
    var ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.06), mat(0xc62b3d, 0.5));
    ribbon.position.copy(pos); scene.add(ribbon);
    sleighGifts.push({ mesh: g, ribbon: ribbon, vel: new THREE.Vector3(rand(-0.2, 0.2), 0, 0), age: 0, life: 3.2, trail: 0 });
  }

  function updateSleigh(dt, time) {
    sleighT += dt;
    var phase = (sleighT % 12) / 12;
    sleigh.root.position.x = -7 + phase * 14;
    sleigh.root.position.y = 7.6 + Math.sin(time * 1.4) * 0.28;
    sleigh.root.position.z = -8.5 + Math.sin(time * 0.35) * 0.5;
    sleigh.root.rotation.z = Math.sin(time * 1.4) * 0.04;
    for (var i = 0; i < sleigh.deer.length; i++) {
      var dr = sleigh.deer[i];
      for (var j = 0; j < dr.legs.length; j++) dr.legs[j].rotation.x = Math.sin(time * 7 + dr.phase + j * 1.7) * 0.55;
      dr.group.position.y = Math.sin(time * 7 + dr.phase) * 0.1;
    }
    sleigh.halo.material.opacity = 0.42 + Math.sin(time * 2.4) * 0.16;
    giftDropT -= dt;
    if (giftDropT <= 0 && sleigh.root.position.x > -6 && sleigh.root.position.x < 7) {
      dropSleighGift(); giftDropT = rand(0.7, 1.3);
    }
    for (var k = sleighGifts.length - 1; k >= 0; k--) {
      var g = sleighGifts[k]; g.age += dt;
      g.vel.y -= 5.5 * dt;
      g.mesh.position.addScaledVector(g.vel, dt);
      g.mesh.rotation.x += dt * 3; g.mesh.rotation.z += dt * 2;
      g.ribbon.position.copy(g.mesh.position); g.ribbon.rotation.copy(g.mesh.rotation);
      g.trail -= dt;
      if (g.trail <= 0) { burst(g.mesh.position.clone(), 0xffd76b, 7, 0.45); g.trail = 0.28; }
      if (g.age >= g.life || g.mesh.position.y < 0.4) {
        burst(g.mesh.position.clone(), 0xffe9a8, 20, 1.2);
        scene.remove(g.mesh); scene.remove(g.ribbon);
        g.mesh.geometry.dispose(); g.mesh.material.dispose(); g.ribbon.geometry.dispose(); g.ribbon.material.dispose();
        sleighGifts.splice(k, 1);
      }
    }
  }

  // ---------------------------------------------------------------- targets
  var targets = [], snowballGeo = new THREE.SphereGeometry(0.2, 12, 10);
  var snowballMat = mat(0xffffff, 0.6, 0, 0x88bbff, 0.25);

  var TYPES = {
    snowman: { points: 10, life: 5.2, weight: 44, color: 0xffffff },
    gift: { points: 15, life: 4.8, weight: 26, color: 0xff6b7d },
    golden: { points: 30, life: 4.0, weight: 12, color: 0xffd34e },
    bomb: { points: -15, life: 4.6, weight: 12, color: 0x6b7280 },
    star: { points: 0, life: 4.4, weight: 6, color: 0xffe27a }
  };

  function makeSnowman(g, golden) {
    var bodyMat = golden ? mat(0xffd75e, 0.38, 0.45, 0xffa41c, 0.45) : mat(0xf7fbff, 0.85);
    var b1 = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), bodyMat);
    b1.position.y = 0.62; b1.scale.y = 1.05; b1.castShadow = true; g.add(b1);
    var b2 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), bodyMat);
    b2.position.y = 1.42; b2.castShadow = true; g.add(b2);
    var eye = mat(0x1b2430, 0.5);
    [-0.13, 0.13].forEach(function (ex) {
      var e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eye);
      e.position.set(ex, 1.5, -0.34); g.add(e);
    });
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 8), mat(0xff8c33, 0.6));
    nose.rotation.x = -Math.PI / 2; nose.position.set(0, 1.42, -0.46); g.add(nose);
    var scarf = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.085, 8, 16), mat(0xd42b3f, 0.8));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.11; g.add(scarf);
    var coal = mat(0x1c222c, 0.6);
    [0.52, 0.76, 1.0].forEach(function (by) {
      var btn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), coal);
      btn.position.set(0, by, -0.51); g.add(btn);
    });
    [-1, 1].forEach(function (side) {
      var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 6), mat(0x6b4a32, 0.95));
      stick.position.set(side * 0.65, 0.98, 0); stick.rotation.z = side * 0.85; g.add(stick);
    });
    if (golden) {
      var crown = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.42, 6), mat(0xfff0a0, 0.3, 0.6, 0xffc83c, 0.8));
      crown.position.y = 1.98; g.add(crown);
      var ch = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd34e, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
      ch.position.y = 1.75; ch.scale.set(2.4, 2.4, 1); g.add(ch);
    } else {
      var hat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.38, 12), mat(0x1f2a3a, 0.8));
      hat.position.y = 1.86; g.add(hat);
      var br = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 14), mat(0x1f2a3a, 0.8));
      br.position.y = 1.68; g.add(br);
    }
  }

  function makeGift(g) {
    var cols = [0xe23b4f, 0x2f8f6b, 0x3573c4, 0xe0a52c];
    var c = cols[Math.floor(Math.random() * cols.length)];
    var w = rand(0.8, 1.0), h = rand(0.7, 0.95), d = rand(0.8, 1.0);
    var box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, 0.5, 0.06));
    box.position.y = h / 2 + 0.1; box.rotation.y = rand(-0.4, 0.4); box.castShadow = true; g.add(box);
    var rb = mat(0xffd76b, 0.35, 0.35, 0x8a5c00, 0.25);
    var r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.03, h * 1.02, 0.1), rb);
    r1.position.copy(box.position); r1.rotation.y = box.rotation.y; g.add(r1);
    var r2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, h * 1.02, d * 1.03), rb);
    r2.position.copy(box.position); r2.rotation.y = box.rotation.y; g.add(r2);
    var bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 8, 14), rb);
    bow.position.set(0, h + 0.14, 0); bow.rotation.x = Math.PI / 2; g.add(bow);
  }

  function makeBomb(g) {
    var core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mat(0x252a33, 0.5, 0.35, 0x330000, 0.4));
    core.position.y = 0.66; core.castShadow = true; g.add(core);
    var fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), mat(0xb08a54, 0.9));
    fuse.position.set(0, 1.33, 0); fuse.rotation.z = 0.35; g.add(fuse);
    var spark = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mat(0xff9d3c, 0.3, 0, 0xff5a1c, 2.4));
    spark.position.set(0.12, 1.55, 0); g.add(spark);
    var hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff6a2c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    hl.position.copy(spark.position); hl.scale.set(1.5, 1.5, 1); g.add(hl);
    [-0.18, 0.18].forEach(function (ex) {
      var e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), mat(0xff3b3b, 0.4, 0, 0xff0000, 2));
      e.position.set(ex, 0.75, -0.5); g.add(e);
    });
  }

  function makeStar(g) {
    var st = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), mat(0xffe066, 0.22, 0.5, 0xffbb22, 2.4));
    st.scale.set(1, 1.3, 1); st.position.y = 1.0; g.add(st);
    var hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffe066, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    hl.position.y = 1.0; hl.scale.set(3.4, 3.4, 1); g.add(hl);
  }

  var hasStar = false;
  function spawnTarget(decor) {
    if (targets.length >= CFG.maxTargets && !decor) return;
    var r = Math.random() * 100, acc = 0, type = 'snowman';
    for (var k in TYPES) { acc += TYPES[k].weight / 100; if (r <= acc * 100) { type = k; break; } }
    if (decor) type = ['snowman', 'gift', 'golden'][Math.floor(Math.random() * 3)];
    if (type === 'star') { if (hasStar) type = 'gift'; else hasStar = true; }
    var def = TYPES[type];
    var g = new THREE.Group();
    if (type === 'golden' || type === 'snowman') makeSnowman(g, type === 'golden');
    else if (type === 'gift') makeGift(g);
    else if (type === 'bomb') makeBomb(g);
    else makeStar(g);
    var x = 0, z = 0, tries = 0;
    do {
      x = rand(-6.8, 6.8); z = rand(-9, 1.2); tries++;
    } while (tries < 16 && targets.some(function (t) { return Math.abs(t.position.x - x) < 2.1 && Math.abs(t.position.z - z) < 2.1; }));
    g.position.set(x, 0, z);
    g.userData = { type: type, points: def.points, life: decor ? 9999 : def.life, age: 0, bob: rand(0, 6.28), alive: true, spin: type === 'star' || type === 'bomb', decor: !!decor, hitMeshes: [] };
    g.scale.setScalar(0.01);
    g.traverse(function (c) { if (c.isMesh || c.isSprite) { c.userData.target = g; if (c.isMesh) g.userData.hitMeshes.push(c); } });
    scene.add(g); targets.push(g);
  }

  function removeTarget(t) {
    var idx = targets.indexOf(t);
    if (idx >= 0) targets.splice(idx, 1);
    if (t.userData.type === 'star') hasStar = false;
    scene.remove(t);
    t.traverse(function (c) {
      if (c.geometry) c.geometry.dispose();
      if (c.material) { if (Array.isArray(c.material)) c.material.forEach(function (m) { m.dispose(); }); else c.material.dispose(); }
    });
  }
  function clearTargets() { while (targets.length) removeTarget(targets[0]); }

  // ---------------------------------------------------------------- particles
  var bursts = [];
  function burst(pos, color, count, power) {
    var geo = new THREE.BufferGeometry();
    var arr = new Float32Array(count * 3), vs = [];
    for (var i = 0; i < count; i++) {
      arr[i * 3] = pos.x; arr[i * 3 + 1] = pos.y; arr[i * 3 + 2] = pos.z;
      vs.push(new THREE.Vector3(rand(-1, 1), rand(0.1, 1.3), rand(-1, 1)).normalize().multiplyScalar(rand(0.8, 2.6) * power));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    var m = new THREE.PointsMaterial({ color: color, size: 0.26, map: glow, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    var pts = new THREE.Points(geo, m); scene.add(pts);
    bursts.push({ pts: pts, vel: vs, age: 0, life: 0.8 });
  }

  // ---------------------------------------------------------------- audio
  var audio = { tracks: [], index: 0, playing: false, auto: true, timer: 0, hit: null, ctx: null };
  var TRACK_NAMES = ['雪夜序曲', '圣诞颂歌', '欢乐雪仗'];
  function initAudio() {
    try {
      var data = window.__AUDIO_DATA || {};
      audio.tracks = [];
      ['bgm', 'bgm2', 'bgm3'].forEach(function (key) {
        if (!data[key]) return;
        var a = new Audio(data[key]); a.loop = true; a.volume = 0.32; a.muted = state.muted;
        audio.tracks.push(a);
      });
      if (!audio.tracks.length) audio.tracks.push(new Audio('./assets/bgm.mp3'));
      audio.hit = new Audio(data.hit || './assets/hit.mp3'); audio.hit.volume = 0.62;
      audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
      try { audio.auto = localStorage.getItem('xmas2026_music_auto') !== '0'; } catch (e) { audio.auto = true; }
      buildMusicUI();
    } catch (e) { audio.ctx = null; }
  }
  function buildMusicUI() {
    el.musicTracks.innerHTML = '';
    audio.tracks.forEach(function (a, i) {
      var b = document.createElement('button');
      b.className = 'music-track';
      b.innerHTML = '<span>' + (TRACK_NAMES[i] || ('曲目 ' + (i + 1))) + '</span><span class="playing"></span>';
      b.addEventListener('click', function () { selectTrack(i); });
      el.musicTracks.appendChild(b);
    });
    updateMusicUI();
  }
  function updateMusicUI() {
    var nodes = el.musicTracks.children;
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('active', i === audio.index);
      nodes[i].querySelector('.playing').textContent = (i === audio.index && audio.playing) ? '♪ 播放中' : '';
    }
    el.musicAuto.textContent = '自动切换：' + (audio.auto ? '开' : '关');
    el.musicBtn.classList.toggle('active', audio.playing);
  }
  function playTrack(reset) {
    if (!audio.tracks.length) return;
    for (var i = 0; i < audio.tracks.length; i++) { try { audio.tracks[i].pause(); } catch (e) {} }
    var a = audio.tracks[audio.index];
    if (reset) { try { a.currentTime = 0; } catch (e) {} }
    var p = a.play(); if (p && p.catch) p.catch(function () {});
    audio.playing = true; updateMusicUI();
  }
  function startBGM() { audio.timer = 0; playTrack(true); }
  function pauseBGM() {
    for (var i = 0; i < audio.tracks.length; i++) { try { audio.tracks[i].pause(); } catch (e) {} }
    audio.playing = false; updateMusicUI();
  }
  function resumeBGM() {
    if (!audio.tracks.length) return;
    var p = audio.tracks[audio.index].play(); if (p && p.catch) p.catch(function () {});
    audio.playing = true; updateMusicUI();
  }
  function selectTrack(i) {
    if (i < 0 || i >= audio.tracks.length) return;
    audio.index = i; audio.timer = 0;
    if (audio.playing) playTrack(true); else updateMusicUI();
  }
  function switchBGM(step) {
    if (!audio.tracks.length) return;
    selectTrack((audio.index + step + audio.tracks.length) % audio.tracks.length);
  }
  function toggleAutoMusic() {
    audio.auto = !audio.auto;
    try { localStorage.setItem('xmas2026_music_auto', audio.auto ? '1' : '0'); } catch (e) {}
    updateMusicUI();
  }
  function updateMusic(dt) {
    if (audio.auto && audio.playing && state.phase === 'playing') {
      audio.timer += dt;
      if (audio.timer >= 28) { audio.timer = 0; switchBGM(1); }
    }
  }
  function playHit() {
    if (state.muted || !audio.hit) return;
    try { var a = audio.hit.cloneNode(); a.volume = 0.62; var pr = a.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
  }
  function tone(freq, dur, type, vol) {
    if (state.muted || !audio.ctx) return;
    try {
      var c = audio.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, c.currentTime);
      g.gain.setValueAtTime(vol || 0.07, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur);
    } catch (e) {}
  }
  function playWhoosh() { tone(rand(150, 210), 0.08, 'triangle', 0.03); }
  function playCombo() { tone(660, 0.12, 'sine', 0.06); setTimeout(function () { tone(990, 0.16, 'sine', 0.05); }, 65); }
  function playPower() { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.2, 'sine', 0.06); }, i * 80); }); }
  function playEnd() { [523, 440, 349].forEach(function (f, i) { setTimeout(function () { tone(f, 0.3, 'triangle', 0.06); }, i * 130); }); }

  // ---------------------------------------------------------------- HUD
  function comboMult() { return Math.min(5, 1 + Math.floor(state.combo / 3)); }
  function updateHUD() {
    el.score.textContent = state.score;
    el.time.textContent = Math.max(0, Math.ceil(state.time));
    var mult = comboMult();
    el.combo.textContent = 'x' + mult;
    var comboProgress = mult >= 5 ? 100 : (state.combo > 0 && state.combo % 3 === 0 ? 100 : (state.combo % 3) / 3 * 100);
    el.comboFill.style.width = comboProgress + '%';
    el.comboCard.classList.toggle('hot', state.combo >= 3);
    el.timeCard.classList.toggle('urgent', state.time <= 10);
    el.powerup.classList.toggle('hidden', state.doubleTimer <= 0);
    el.throws.textContent = state.throws;
    el.accuracy.textContent = state.throws ? Math.round(state.hits / state.throws * 100) + '%' : '--';
  }
  function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
  function targetMeshes() {
    var meshes = [];
    for (var i = 0; i < targets.length; i++) {
      var u = targets[i].userData;
      if (!u.decor && u.alive && u.hitMeshes) meshes = meshes.concat(u.hitMeshes);
    }
    return meshes;
  }
  function updateReticle() {
    var lock = false, danger = false;
    if (state.phase === 'playing') {
      var ray = new THREE.Raycaster();
      ray.setFromCamera(state.pointer, camera);
      var hits = ray.intersectObjects(targetMeshes(), false);
      if (hits.length) {
        var t = hits[0].object.userData.target;
        if (t) { danger = t.userData.type === 'bomb'; lock = !danger; }
      }
    }
    el.crosshair.classList.toggle('lock', lock);
    el.crosshair.classList.toggle('danger', danger);
  }
  function project(pos) {
    var p = pos.clone().project(camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
  }
  function floatNum(text, pos, cls) {
    var s = project(pos), d = document.createElement('div');
    d.className = 'float-num ' + (cls || '');
    d.textContent = typeof text === 'number' ? (text >= 0 ? '+' + text : '' + text) : text;
    d.style.left = s.x + 'px'; d.style.top = s.y + 'px';
    el.floatLayer.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 950);
  }
  function breakCombo() { state.combo = 0; state.comboTimer = 0; updateHUD(); }

  // ---------------------------------------------------------------- throwing
  var projectiles = [], armAnim = 0;
  function throwSnowball() {
    if (state.phase !== 'playing' || state.throwTimer > 0) return;
    state.throwTimer = CFG.throwCooldown;
    state.throws++;
    armAnim = 1;
    el.crosshair.classList.remove('fire');
    void el.crosshair.offsetWidth;
    el.crosshair.classList.add('fire');
    var ray = new THREE.Raycaster();
    ray.setFromCamera(state.pointer, camera);
    var hits = ray.intersectObjects(targetMeshes(), false);
    var target = null, dest = null;
    if (hits.length) {
      target = hits[0].object.userData.target;
      if (target && target.userData.alive) dest = target.position.clone().add(new THREE.Vector3(0, 0.85, 0));
    }
    if (!dest) {
      var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, p)) dest = p;
      else dest = ray.ray.at(28, new THREE.Vector3());
      if (dest.distanceTo(camera.position) > 32) dest = ray.ray.at(28, new THREE.Vector3());
    }
    var mesh = new THREE.Mesh(snowballGeo, snowballMat);
    var start = player.group.position.clone().add(new THREE.Vector3(0.5, 1.5, -0.2));
    mesh.position.copy(start); mesh.castShadow = true; scene.add(mesh);
    var dist = start.distanceTo(dest);
    projectiles.push({ mesh: mesh, start: start, dest: dest, target: target, t: 0, dur: clamp(dist * 0.035, 0.24, 0.58) });
    playWhoosh();
  }

  function resolveProjectile(p) {
    var impact = p.mesh.position.clone();
    if (p.target && p.target.userData.alive && targets.indexOf(p.target) >= 0) {
      var t = p.target, u = t.userData;
      impact = t.position.clone().add(new THREE.Vector3(0, 0.9, 0));
      u.alive = false;
      if (u.type === 'star') {
        vibrate(35);
        state.doubleTimer = CFG.doubleDuration;
        burst(impact, 0xffe066, 40, 1.8);
        floatNum('双倍得分!', impact, 'gold');
        playPower();
      } else if (u.points < 0) {
        vibrate([35, 45, 35]);
        state.score = Math.max(0, state.score + u.points);
        burst(impact, 0xff5a4a, 24, 1.4);
        floatNum(u.points, impact, 'bad');
        breakCombo();
        tone(140, 0.28, 'sawtooth', 0.08);
      } else {
        vibrate(18);
        state.combo++; state.comboTimer = CFG.comboWindow;
        state.bestCombo = Math.max(state.bestCombo, state.combo);
        var mult = comboMult();
        var gained = u.points * mult * (state.doubleTimer > 0 ? 2 : 1);
        state.score += gained; state.hits++;
        burst(impact, u.color, 30, 1.5);
        floatNum(gained, impact, u.points >= 30 ? 'gold' : '');
        if (state.combo > 0 && state.combo % 3 === 0) {
          floatNum('连击 x' + mult, impact.clone().add(new THREE.Vector3(0, 0.75, 0)), 'combo');
          playCombo();
        }
        playHit();
      }
      removeTarget(t);
      updateHUD();
    } else {
      burst(impact, 0xdff0ff, 14, 0.85);
      vibrate(10);
      breakCombo();
    }
  }

  // ---------------------------------------------------------------- flow
  function startGame() {
    state.score = 0; state.time = CFG.roundTime;
    state.combo = 0; state.bestCombo = 0; state.hits = 0; state.throws = 0;
    state.comboTimer = 0; state.doubleTimer = 0; state.throwTimer = 0; state.spawnTimer = 0;
    state.firing = false; state.countdown = 2.6; state.countdownEnd = performance.now() + 2600; state.phase = 'countdown';
    clearTargets();
    while (projectiles.length) { scene.remove(projectiles[0].mesh); projectiles.shift(); }
    el.start.classList.add('hidden'); el.end.classList.add('hidden');
    el.cinematic.classList.add('hidden'); el.posterModal.classList.add('hidden');
    el.hud.classList.remove('hidden'); el.pauseOverlay.classList.add('hidden');
    el.countdown.classList.remove('hidden'); el.countdown.textContent = '3';
    for (var i = 0; i < 4; i++) spawnTarget(false);
    updateHUD();
    startBGM();
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  }

  function accuracy() { return state.throws ? Math.round(state.hits / state.throws * 100) : 0; }

  function endGame() {
    state.phase = 'ended'; state.firing = false;
    pauseBGM();
    playEnd();
    var isNew = state.score > state.best;
    if (isNew) {
      state.best = state.score;
      try { localStorage.setItem('xmas2026_snowball_best', String(state.best)); } catch (e) {}
    }
    el.finalScore.textContent = state.score;
    el.finalCombo.textContent = 'x' + Math.min(5, 1 + Math.floor(state.bestCombo / 3));
    el.finalHits.textContent = state.hits;
    el.finalAccuracy.textContent = accuracy() + '%';
    el.finalBest.textContent = state.best;
    el.grade.textContent = state.score >= 900 ? 'S' : state.score >= 600 ? 'A' : state.score >= 350 ? 'B' : 'C';
    el.newRecord.classList.toggle('hidden', !isNew);
    el.bestStart.textContent = state.best;
    el.hud.classList.add('hidden');
    el.end.classList.remove('hidden');
  }

  function goHome() {
    state.phase = 'menu'; state.firing = false;
    pauseBGM();
    clearTargets();
    while (projectiles.length) { scene.remove(projectiles[0].mesh); projectiles.shift(); }
    el.end.classList.add('hidden'); el.hud.classList.add('hidden');
    el.posterModal.classList.add('hidden'); el.cinematic.classList.add('hidden');
    el.pauseOverlay.classList.add('hidden'); el.start.classList.remove('hidden');
    camera.position.set(0, 4.6, 11.4); camera.lookAt(0, 1.75, -1.5);
    for (var i = 0; i < 3; i++) spawnTarget(true);
  }

  function togglePause() {
    if (state.phase === 'playing') {
      state.phase = 'paused'; state.firing = false;
      el.pauseOverlay.classList.remove('hidden');
      pauseBGM();
    } else if (state.phase === 'paused') {
      state.phase = 'playing';
      el.pauseOverlay.classList.add('hidden');
      resumeBGM();
    }
  }

  // ---------------------------------------------------------------- cinematic
  var cineActive = false, cineT = 0;
  function startCinematic() {
    if (state.phase === 'playing' || state.phase === 'countdown') return;
    initAudio();
    cineActive = true; cineT = 0;
    el.start.classList.add('hidden'); el.end.classList.add('hidden');
    el.cinematic.classList.remove('hidden');
    el.cineLine.textContent = '圣诞老人的雪橇正在穿过极光…';
    resumeBGM();
  }
  function stopCinematic() {
    cineActive = false;
    el.cinematic.classList.add('hidden');
    camera.position.set(0, 4.6, 11.4); camera.lookAt(0, 1.75, -1.5);
    pauseBGM();
    if (state.phase === 'menu') el.start.classList.remove('hidden');
    if (state.phase === 'ended') el.end.classList.remove('hidden');
  }
  function updateCinematic(dt) {
    cineT += dt;
    camera.position.set(Math.sin(cineT * 0.45) * 3.4, 6.2 + Math.sin(cineT * 0.5) * 0.9, 13 - cineT * 0.4);
    camera.lookAt(0, 3.4, -6);
    sleigh.root.position.x = -7 + ((cineT * 2.2) % 14);
    sleigh.root.position.y = 8.2 + Math.sin(cineT * 1.6) * 0.3;
    el.cineLine.textContent = cineT < 2.8 ? '圣诞老人的雪橇正在穿过极光…' : cineT < 5.6 ? '白鹿踏雪，礼物从天而降…' : '准备好你的雪球了吗？';
    if (cineT > 8.4) stopCinematic();
  }
  function openPoster() { el.posterModal.classList.remove('hidden'); }
  function closePoster() { el.posterModal.classList.add('hidden'); }

  // ---------------------------------------------------------------- input
  function setPointer(x, y) {
    state.px = x; state.py = y;
    state.pointer.x = (x / window.innerWidth) * 2 - 1;
    state.pointer.y = -(y / window.innerHeight) * 2 + 1;
    el.crosshair.style.left = x + 'px';
    el.crosshair.style.top = y + 'px';
  }
  el.canvas.addEventListener('pointerdown', function (e) {
    if (state.phase !== 'playing') return;
    setPointer(e.clientX, e.clientY);
    el.crosshair.classList.add('active');
    state.firing = true;
    throwSnowball();
    try { el.canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  el.canvas.addEventListener('pointermove', function (e) {
    setPointer(e.clientX, e.clientY);
    if (state.phase === 'playing') el.crosshair.classList.add('active');
  });
  window.addEventListener('pointerup', function () { state.firing = false; });
  window.addEventListener('pointercancel', function () { state.firing = false; });
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space') { e.preventDefault(); throwSnowball(); }
    if (e.code === 'Escape') {
      if (!el.posterModal.classList.contains('hidden')) closePoster();
      else if (cineActive) stopCinematic();
      else togglePause();
    }
    if (e.code === 'KeyP') togglePause();
  });

  el.startBtn.addEventListener('click', function () { initAudio(); startGame(); });
  el.restartBtn.addEventListener('click', startGame);
  el.pauseBtn.addEventListener('click', togglePause);
  el.muteBtn.addEventListener('click', function () {
    state.muted = !state.muted;
    el.muteBtn.textContent = state.muted ? '🔇' : '🔊';
    for (var i = 0; i < audio.tracks.length; i++) audio.tracks[i].muted = state.muted;
    try { localStorage.setItem('xmas2026_muted', state.muted ? '1' : '0'); } catch (e) {}
  });
  function openMusic() { if (!audio.tracks.length) initAudio(); el.musicPanel.classList.remove('hidden'); }
  function closeMusic() { el.musicPanel.classList.add('hidden'); }
  el.musicBtn.addEventListener('click', openMusic);
  el.musicBtnStart.addEventListener('click', openMusic);
  el.musicClose.addEventListener('click', closeMusic);
  el.musicPanel.addEventListener('click', function (e) { if (e.target === el.musicPanel) closeMusic(); });
  el.musicAuto.addEventListener('click', toggleAutoMusic);
  el.resumeBtn.addEventListener('click', togglePause);
  el.pauseRestartBtn.addEventListener('click', startGame);
  el.homeBtn.addEventListener('click', goHome);
  el.endHomeBtn.addEventListener('click', goHome);
  el.cineBtn.addEventListener('click', startCinematic);
  el.cineSkip.addEventListener('click', stopCinematic);
  el.posterBtn.addEventListener('click', openPoster);
  el.endPosterBtn.addEventListener('click', openPoster);
  el.posterClose.addEventListener('click', closePoster);
  el.posterModal.addEventListener('click', function (e) { if (e.target === el.posterModal) closePoster(); });
  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  // ---------------------------------------------------------------- update
  function updateWorld(dt, time) {
    updateSleigh(dt, time);
    updateFriends(dt, time);
    var mp = moteGeo.attributes.position;
    for (var mi = 0; mi < moteCount; mi++) {
      var md = moteData[mi];
      var my = mp.getY(mi) + md.speed * dt;
      var mx = mp.getX(mi) + Math.sin(time * 0.8 + md.phase) * dt * 0.18;
      if (my > 11) { my = 0.2; mx = rand(-16, 16); }
      mp.setY(mi, my); mp.setX(mi, mx);
    }
    mp.needsUpdate = true;
    var sp = snowGeo.attributes.position;
    for (var i = 0; i < snowCount; i++) {
      var d = snowData[i];
      var y = sp.getY(i) - d.speed * dt;
      var x = sp.getX(i) + Math.sin(time * d.sway + d.phase) * dt * 0.32;
      if (y < -0.5) { y = 28; x = rand(-32, 32); }
      if (x > 32) x = -32; if (x < -32) x = 32;
      sp.setY(i, y); sp.setX(i, x);
    }
    sp.needsUpdate = true;
    sparkMat.opacity = 0.42 + Math.sin(time * 1.7) * 0.16;
    for (var b = 0; b < treeBulbs.length; b++) {
      var tb = treeBulbs[b];
      var v = 0.55 + 0.45 * Math.sin(time * 3.2 + tb.phase);
      tb.halo.material.opacity = v * 0.8; tb.bulb.material.emissiveIntensity = 1.1 + v;
    }
    for (var s = 0; s < stringBulbs.length; s++) {
      var sb = stringBulbs[s];
      var v2 = 0.4 + 0.6 * Math.sin(time * 2.6 + sb.phase);
      sb.halo.material.opacity = v2 * 0.75; sb.bulb.material.emissiveIntensity = 1 + v2;
    }
    mainTree.star.rotation.y += dt * 0.8;
    smallTree.star.rotation.y -= dt * 0.6;
    mainTree.glow.material.opacity = 0.68 + Math.sin(time * 2.1) * 0.2;
    treeLight.intensity = 3.2 + Math.sin(time * 1.6) * 0.4;
    for (var wl = 0; wl < warmLights.length; wl++) warmLights[wl].intensity = 1.3 + Math.sin(time * 2.2 + wl) * 0.18;
    camera.position.x = Math.sin(time * 0.24) * 0.14;
    camera.lookAt(0, 1.75, -1.5);
  }

  function updateTargets(dt, time) {
    for (var i = targets.length - 1; i >= 0; i--) {
      var t = targets[i], u = t.userData;
      u.age += dt;
      var appear = clamp(u.age / 0.3, 0, 1), ease = 1 - Math.pow(1 - appear, 3);
      var scale = ease;
      if (!u.decor && u.age > u.life - 0.4) scale *= clamp((u.life - u.age) / 0.4, 0, 1);
      t.scale.setScalar(scale);
      t.position.y = 0.04 + Math.sin(time * 2.1 + u.bob) * 0.11;
      if (u.spin) t.rotation.y += dt * 1.6;
      else t.rotation.y = Math.sin(time * 0.9 + u.bob) * 0.32;
      if (!u.decor && u.age >= u.life) {
        burst(t.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xbdd8f0, 10, 0.7);
        removeTarget(t);
      }
    }
  }

  function updateEffects(dt) {
    for (var i = bursts.length - 1; i >= 0; i--) {
      var b = bursts[i]; b.age += dt;
      var ps = b.pts.geometry.attributes.position;
      for (var j = 0; j < b.vel.length; j++) {
        var v = b.vel[j]; v.y -= 4.2 * dt;
        ps.setXYZ(j, ps.getX(j) + v.x * dt, ps.getY(j) + v.y * dt, ps.getZ(j) + v.z * dt);
      }
      ps.needsUpdate = true;
      b.pts.material.opacity = clamp(1 - b.age / b.life, 0, 1);
      if (b.age >= b.life) {
        scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1);
      }
    }
    for (var k = projectiles.length - 1; k >= 0; k--) {
      var p = projectiles[k]; p.t += dt;
      var f = clamp(p.t / p.dur, 0, 1);
      p.mesh.position.lerpVectors(p.start, p.dest, f);
      p.mesh.position.y += Math.sin(f * Math.PI) * (0.9 + p.start.distanceTo(p.dest) * 0.055);
      p.mesh.rotation.x += dt * 14; p.mesh.rotation.z += dt * 9;
      if (f >= 1) { resolveProjectile(p); scene.remove(p.mesh); projectiles.splice(k, 1); }
    }
    if (armAnim > 0) {
      armAnim = Math.max(0, armAnim - dt * 3.2);
      player.arm.rotation.x = -Math.sin(armAnim * Math.PI) * 1.15;
    }
  }

  function updateGame(dt) {
    updateMusic(dt);
    state.time -= dt;
    if (state.time <= 0) { state.time = 0; updateHUD(); endGame(); return; }
    state.throwTimer = Math.max(0, state.throwTimer - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.doubleTimer > 0) state.doubleTimer = Math.max(0, state.doubleTimer - dt);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && targets.filter(function (t) { return !t.userData.decor; }).length < CFG.maxTargets) {
      spawnTarget(false);
      state.spawnTimer = CFG.spawnInterval * rand(0.8, 1.25);
    }
    if (state.firing) throwSnowball();
    updateHUD();
  }

  // ---------------------------------------------------------------- loop
  function updateCountdown() {
    var remain = (state.countdownEnd - performance.now()) / 1000;
    var n = Math.ceil(remain);
    el.countdown.textContent = n > 0 ? String(n) : 'GO!';
    if (remain <= -0.35) {
      el.countdown.classList.add('hidden');
      state.phase = 'playing';
    }
  }

  var last = performance.now(), elapsed = 0, started = false;
  function animate(now) {
    requestAnimationFrame(animate);
    var dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
    updateWorld(dt, elapsed);
    updateTargets(dt, elapsed);
    updateEffects(dt);
    if (cineActive) updateCinematic(dt);
    if (state.phase === 'countdown') updateCountdown();
    if (state.phase === 'playing') updateGame(dt);
    updateReticle();
    renderer.render(scene, camera);
    if (!started) {
      started = true;
      loading.classList.add('hidden');
      state.phase = 'menu';
      for (var i = 0; i < 3; i++) spawnTarget(true);
    }
  }
  requestAnimationFrame(animate);
})();
