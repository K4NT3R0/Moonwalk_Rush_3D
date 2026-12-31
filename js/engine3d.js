/* ==========================================================================
   MOONWALK RUSH 3D v2.0 — ARENA MASTER 3D ENGINE (THREE.JS r128)
   ACESFilmic PBR · 3D Treadmill Holo-Boards · Reactive EQ · Pooled Bubbles
   Zero Per-Race GPU Allocations · Strict Memory P90 Lifecycle
========================================================================== */
(function (global) {
  'use strict';

  var RACE_START_Z = -12;
  var RACE_LEN = 120;
  var RACE_FINISH_Z = RACE_START_Z - RACE_LEN;
  var PLAYER_LANE_X = -2.2;
  var RIVAL_LANE_X = 2.2;

  var renderer = null, scene = null, camera = null, clock = null;
  var playerRig = null, rivalRig = null, rivalAura = null;
  var treadmillMeshes = [];
  var guideArrow = null;
  var archCanvas = null, archCtx = null, archTex = null;
  var eqBars = [];
  var spotBeams = [];
  var bubblePool = [];
  var sparkPool = [];
  var tempVec3 = null;
  var sharedDisposables = { geos: [], mats: [], texs: [] };

  function trackGeo(g) { sharedDisposables.geos.push(g); return g; }
  function trackMat(m) { sharedDisposables.mats.push(m); return m; }
  function trackTex(t) { sharedDisposables.texs.push(t); return t; }

  function createFloorTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    var ctx = c.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#070c1e');
    grad.addColorStop(0.5, '#0b1430');
    grad.addColorStop(1, '#060a1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.strokeStyle = 'rgba(236, 72, 153, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(128, 0); ctx.lineTo(128, 256);
    ctx.moveTo(0, 128); ctx.lineTo(256, 128);
    ctx.stroke();
    var tex = trackTex(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(20, 20);
    return tex;
  }

  function createBeltTexture(hexColor) {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#0d152b';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (var r = 0; r < 256; r += 16) ctx.fillRect(0, r, 128, 4);
    ctx.strokeStyle = hexColor;
    ctx.lineWidth = 6;
    for (var y = 24; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(26, y + 22); ctx.lineTo(64, y); ctx.lineTo(102, y + 22);
      ctx.stroke();
    }
    var tex = trackTex(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    return tex;
  }

  function createCheckeredTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    var ctx = c.getContext('2d');
    var sz = 32;
    for (var y = 0; y < 2; y++) {
      for (var x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#0b1120';
        ctx.fillRect(x * sz, y * sz, sz, sz);
      }
    }
    var tex = trackTex(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function createTreadmillSignCanvas() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 112;
    return { canvas: c, ctx: c.getContext('2d'), tex: trackTex(new THREE.CanvasTexture(c)) };
  }

  function drawTreadmillSign(tmObj, unlocked) {
    var ctx = tmObj.sign.ctx;
    var tm = tmObj.data;
    ctx.fillStyle = '#060a1c';
    ctx.fillRect(0, 0, 256, 112);
    ctx.strokeStyle = unlocked ? tm.hex : '#ef4444';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 104);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(tm.short, 128, 34);
    ctx.fillStyle = tm.hex;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('+' + tm.rate + ' VEL/s', 128, 68);
    ctx.fillStyle = unlocked ? '#4ade80' : '#fca5a5';
    ctx.font = 'bold 18px system-ui, sans-serif';
    var status = unlocked ? 'ACTIVA · SUBE' : (tm.exclusive ? 'BLOQ · RULETA' : 'BLOQ · RENAC. R' + tm.reqRebirth);
    ctx.fillText(status, 128, 98);
    tmObj.sign.tex.needsUpdate = true;
  }

  function buildCharacterRig(outfit, isRival) {
    var root = new THREE.Group();
    var skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe5b89b, roughness: 0.52 }));
    var jacketMat = trackMat(new THREE.MeshStandardMaterial({ color: outfit.jacket, roughness: 0.28, metalness: 0.42 }));
    var pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: outfit.pants, roughness: 0.46, metalness: 0.18 }));
    var accentMat = trackMat(new THREE.MeshStandardMaterial({ color: outfit.accent, emissive: outfit.accent, emissiveIntensity: 0.55, roughness: 0.22 }));
    var hatMat = trackMat(new THREE.MeshStandardMaterial({ color: outfit.hat, roughness: 0.36, metalness: 0.25 }));
    var gloveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbae6fd, emissiveIntensity: 0.65, roughness: 0.18 }));
    var shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x090d1f, roughness: 0.2, metalness: 0.6 }));
    var sockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48 }));

    var pelvis = new THREE.Group();
    pelvis.position.y = 0.96;
    root.add(pelvis);

    // Sculpted torso + lapel stripe + shoulder pads
    var torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.68, 0.3)), jacketMat);
    torso.position.y = 0.36;
    pelvis.add(torso);
    var stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.13, 0.67, 0.32)), accentMat);
    stripe.position.y = 0.36;
    pelvis.add(stripe);

    // Head + tilted Fedora
    var headGrp = new THREE.Group();
    headGrp.position.y = 0.84;
    pelvis.add(headGrp);
    var head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 16, 14)), skinMat);
    headGrp.add(head);

    var brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.37, 0.39, 0.04, 18)), hatMat);
    brim.position.y = 0.15; brim.rotation.z = -0.14;
    headGrp.add(brim);
    var crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.23, 0.22, 16)), hatMat);
    crown.position.y = 0.27; crown.rotation.z = -0.14;
    headGrp.add(crown);
    var band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.226, 0.234, 0.055, 16)), accentMat);
    band.position.y = 0.19; band.rotation.z = -0.14;
    headGrp.add(band);

    function makeArm(side) {
      var shoulder = new THREE.Group();
      shoulder.position.set(side * 0.37, 0.62, 0);
      var upper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 10)), jacketMat);
      upper.position.y = -0.2;
      shoulder.add(upper);
      var forearm = new THREE.Group();
      forearm.position.y = -0.4;
      var lower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.06, 0.36, 10)), jacketMat);
      lower.position.y = -0.17;
      forearm.add(lower);
      var hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.076, 10, 10)), side < 0 ? gloveMat : skinMat);
      hand.position.y = -0.36;
      forearm.add(hand);
      shoulder.add(forearm);
      pelvis.add(shoulder);
      return { shoulder: shoulder, forearm: forearm };
    }
    var leftArm = makeArm(-1);
    var rightArm = makeArm(1);

    function makeLeg(side) {
      var hip = new THREE.Group();
      hip.position.set(side * 0.15, 0, 0);
      var thigh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.105, 0.09, 0.46, 10)), pantsMat);
      thigh.position.y = -0.23;
      hip.add(thigh);

      var knee = new THREE.Group();
      knee.position.y = -0.46;
      var shin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.07, 0.36, 10)), pantsMat);
      shin.position.y = -0.18;
      knee.add(shin);
      var sock = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.11, 10)), sockMat);
      sock.position.y = -0.41;
      knee.add(sock);

      var ankle = new THREE.Group();
      ankle.position.y = -0.46;
      var shoe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.145, 0.09, 0.295)), shoeMat);
      shoe.position.set(0, -0.02, 0.06);
      ankle.add(shoe);

      knee.add(ankle);
      hip.add(knee);
      pelvis.add(hip);
      return { hip: hip, knee: knee, ankle: ankle };
    }
    var leftLeg = makeLeg(-1);
    var rightLeg = makeLeg(1);

    // Subtle ground contact shadow disc (zero-cost realistic depth!)
    var shadowDisc = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.58, 16)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42 }))
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    root.add(shadowDisc);

    if (isRival) {
      rivalAura = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(0.58, 1.12, 28)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.0 }))
      );
      rivalAura.rotation.x = -Math.PI / 2;
      rivalAura.position.y = 0.055;
      root.add(rivalAura);
    }

    return {
      root: root, pelvis: pelvis, headGrp: headGrp,
      leftArm: leftArm, rightArm: rightArm,
      leftLeg: leftLeg, rightLeg: rightLeg,
      mats: { jacket: jacketMat, pants: pantsMat, accent: accentMat, hat: hatMat }
    };
  }

  function applyOutfitToPlayer() {
    if (!playerRig || !global.MWState) return;
    var st = global.MWState.get();
    var outfits = global.MWState.OUTFITS;
    var o = outfits[0];
    for (var i = 0; i < outfits.length; i++) if (outfits[i].id === st.equippedOutfit) o = outfits[i];
    playerRig.mats.jacket.color.setHex(o.jacket);
    playerRig.mats.pants.color.setHex(o.pants);
    playerRig.mats.accent.color.setHex(o.accent);
    playerRig.mats.accent.emissive.setHex(o.accent);
    playerRig.mats.hat.color.setHex(o.hat);
  }

  function animateMoonwalk(rig, phase) {
    var p = phase % (Math.PI * 2);
    var leftPop = Math.sin(p) >= 0;
    var sub = (p % Math.PI) / Math.PI;

    rig.pelvis.position.y = 0.94 + Math.abs(Math.sin(p)) * 0.04;
    rig.pelvis.rotation.z = Math.sin(p) * 0.075;
    rig.headGrp.rotation.x = 0.14 + Math.sin(p * 2) * 0.06;
    rig.headGrp.position.z = Math.sin(p * 2) * 0.04;

    rig.rightArm.shoulder.rotation.x = -2.25;
    rig.rightArm.shoulder.rotation.z = -0.35;
    rig.rightArm.forearm.rotation.x = -0.65;
    rig.leftArm.shoulder.rotation.x = -0.4 + Math.sin(p) * 0.56;
    rig.leftArm.shoulder.rotation.z = 0.25;
    rig.leftArm.forearm.rotation.x = -0.5;

    function setLeg(leg, popped, t) {
      if (popped) {
        leg.hip.rotation.x = -0.52;
        leg.knee.rotation.x = 0.88;
        leg.ankle.rotation.x = 0.52;
      } else {
        var glide = -0.25 + t * 0.72;
        leg.hip.rotation.x = glide;
        leg.knee.rotation.x = 0.08;
        leg.ankle.rotation.x = -glide * 0.85;
      }
    }
    setLeg(rig.leftLeg, leftPop, sub);
    setLeg(rig.rightLeg, !leftPop, sub);
  }

  function animateWalk(rig, phase, speedNorm) {
    var amp = Math.min(0.75, speedNorm * 0.72);
    rig.pelvis.position.y = 0.96 + Math.abs(Math.sin(phase)) * 0.04 * speedNorm;
    rig.pelvis.rotation.z = 0;
    rig.headGrp.rotation.x = 0;
    rig.headGrp.position.z = 0;

    rig.leftLeg.hip.rotation.x = Math.sin(phase) * amp;
    rig.leftLeg.knee.rotation.x = Math.max(0, -Math.sin(phase) * amp * 1.1);
    rig.leftLeg.ankle.rotation.x = 0;

    rig.rightLeg.hip.rotation.x = -Math.sin(phase) * amp;
    rig.rightLeg.knee.rotation.x = Math.max(0, Math.sin(phase) * amp * 1.1);
    rig.rightLeg.ankle.rotation.x = 0;

    rig.leftArm.shoulder.rotation.x = -Math.sin(phase) * amp * 0.8;
    rig.leftArm.shoulder.rotation.z = 0.1;
    rig.leftArm.forearm.rotation.x = -0.35;

    rig.rightArm.shoulder.rotation.x = Math.sin(phase) * amp * 0.8;
    rig.rightArm.shoulder.rotation.z = -0.1;
    rig.rightArm.forearm.rotation.x = -0.35;
  }

  function updateArchSign() {
    if (!archCtx || !archTex || !global.MWState) return;
    var st = global.MWState.get();
    var rec = global.MWState.getRecommendedSpeed(st.raceLevel);
    var eff = global.MWState.getEffectiveSpeed();
    var ready = eff >= rec;
    archCtx.fillStyle = '#060a1c';
    archCtx.fillRect(0, 0, 512, 160);
    archCtx.strokeStyle = ready ? '#22c55e' : '#f59e0b';
    archCtx.lineWidth = 8;
    archCtx.strokeRect(6, 6, 500, 148);
    archCtx.textAlign = 'center';
    archCtx.fillStyle = '#38bdf8';
    archCtx.font = 'bold 30px system-ui, sans-serif';
    archCtx.fillText('CARRERA · NIVEL ' + st.raceLevel, 256, 52);
    archCtx.fillStyle = '#fbbf24';
    archCtx.font = 'bold 28px system-ui, sans-serif';
    archCtx.fillText('VEL. RECOMENDADA: ' + global.MWState.fmtNum(rec), 256, 98);
    archCtx.fillStyle = ready ? '#4ade80' : '#f87171';
    archCtx.font = 'bold 21px system-ui, sans-serif';
    archCtx.fillText(ready ? '¡LISTO PARA DESAFIAR AL REY DEL GROOVE!' : 'ENTRENA MÁS O USA POCIÓN ×2', 256, 136);
    archTex.needsUpdate = true;
  }

  function applyQuality() {
    if (!renderer || !global.MWState) return;
    var st = global.MWState.get();
    var maxDpr = (st.batterySaver || st.quality !== 'ultra') ? 1.0 : 1.5;
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, maxDpr));
  }

  function isTreadmillUnlocked(tm) {
    var st = global.MWState.get();
    if (tm.exclusive) return !!st.hasGoldTreadmill;
    return st.rebirths >= tm.reqRebirth;
  }

  function refreshTreadmillLocks() {
    for (var i = 0; i < treadmillMeshes.length; i++) {
      var item = treadmillMeshes[i];
      var unlocked = isTreadmillUnlocked(item.data);
      item.lockGlass.visible = !unlocked;
      drawTreadmillSign(item, unlocked);
    }
  }

  function init(canvasEl) {
    tempVec3 = new THREE.Vector3();
    var st = global.MWState.get();

    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: st.quality === 'ultra' && !st.batterySaver,
      powerPreference: 'high-performance'
    });
    applyQuality();
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040714);
    scene.fog = new THREE.FogExp2(0x040714, 0.0095);

    camera = new THREE.PerspectiveCamera(58, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 260);
    clock = new THREE.Clock();

    // Multi-layered Pop Arena Studio Lighting
    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0b1126, 0.92));
    var keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(16, 28, 18);
    scene.add(keyLight);
    var fillLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    fillLight.position.set(-18, 14, -12);
    scene.add(fillLight);

    var neonCyan = new THREE.PointLight(0x38bdf8, 1.75, 48);
    neonCyan.position.set(-11, 9, 4);
    scene.add(neonCyan);
    var neonPink = new THREE.PointLight(0xec4899, 1.55, 48);
    neonPink.position.set(11, 9, 4);
    scene.add(neonPink);

    // Metallic Obsidian Arena Floor (Clean open center — ZERO central NPC!)
    var floorMat = trackMat(new THREE.MeshStandardMaterial({
      map: createFloorTexture(), roughness: 0.28, metalness: 0.55
    }));
    var arenaFloor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(22.5, 48)), floorMat);
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.set(0, 0, 2);
    scene.add(arenaFloor);

    // Luminous Center Stage Medallion (pure floor decor, 100% open walkable)
    var centerRing1 = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(2.6, 2.95, 36)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }))
    );
    centerRing1.rotation.x = -Math.PI / 2; centerRing1.position.set(0, 0.02, 2);
    scene.add(centerRing1);

    var outerRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(19.6, 20.4, 56)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }))
    );
    outerRing.rotation.x = -Math.PI / 2; outerRing.position.set(0, 0.03, 2);
    scene.add(outerRing);

    // Overhead Stage Truss Ring + 6 Pillars + Animated Volumetric Spotlights
    var trussMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.24 }));
    var overheadTruss = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(19.4, 0.34, 8, 40)), trussMat);
    overheadTruss.rotation.x = Math.PI / 2;
    overheadTruss.position.set(0, 12.6, 2);
    scene.add(overheadTruss);

    var pillarGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 12.6, 10));
    var coneGeo = trackGeo(new THREE.ConeGeometry(4.0, 12.6, 16, 1, true));
    spotBeams = [];
    for (var p = 0; p < 6; p++) {
      var ang = (p / 6) * Math.PI * 2 + Math.PI / 6;
      var px = Math.cos(ang) * 19.4;
      var pz = 2 + Math.sin(ang) * 19.4;
      var pil = new THREE.Mesh(pillarGeo, trussMat);
      pil.position.set(px, 6.3, pz);
      scene.add(pil);

      var beamCol = p % 3 === 0 ? 0x38bdf8 : (p % 3 === 1 ? 0xec4899 : 0xfbbf24);
      var beam = new THREE.Mesh(
        coneGeo,
        trackMat(new THREE.MeshBasicMaterial({
          color: beamCol, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false
        }))
      );
      beam.position.set(px * 0.78, 6.3, pz * 0.78);
      scene.add(beam);
      spotBeams.push({ mesh: beam, baseX: px * 0.78, baseZ: pz * 0.78, phase: p * 1.1 });
    }

    // Stadium Tiered Rim + Single-Draw-Call Crowd Lightsticks (THREE.Points)
    var standWall = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(28.5, 25.5, 4.2, 40, 1, true)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x0b1228, roughness: 0.85, side: THREE.BackSide }))
    );
    standWall.position.set(0, 2.1, 2);
    scene.add(standWall);

    var crowdCount = 260;
    var crowdPos = new Float32Array(crowdCount * 3);
    for (var c = 0; c < crowdCount; c++) {
      var ca = (c / crowdCount) * Math.PI * 1.65 - Math.PI * 0.32;
      var cr = 24.5 + (c % 3) * 1.4;
      crowdPos[c * 3] = Math.cos(ca) * cr;
      crowdPos[c * 3 + 1] = 1.6 + (c % 3) * 1.2 + Math.sin(c) * 0.3;
      crowdPos[c * 3 + 2] = 2 + Math.sin(ca) * cr;
    }
    var crowdGeo = trackGeo(new THREE.BufferGeometry());
    crowdGeo.setAttribute('position', new THREE.BufferAttribute(crowdPos, 3));
    var crowdPts = new THREE.Points(
      crowdGeo,
      trackMat(new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.28, transparent: true, opacity: 0.65 }))
    );
    scene.add(crowdPts);

    // 6 Semicircle Treadmills WITH Floating 3D Holographic Info Boards
    treadmillMeshes = [];
    var tms = global.MWState.TREADMILLS;
    for (var i = 0; i < tms.length; i++) {
      var tm = tms[i];
      var tAngle = Math.PI * 0.16 + (i / (tms.length - 1)) * Math.PI * 0.68;
      var tx = Math.cos(tAngle) * 11.6;
      var tz = 2.5 + Math.sin(tAngle) * 10.6;
      var grp = new THREE.Group();
      grp.position.set(tx, 0, tz);
      grp.lookAt(0, 0, 2); // Player faces arena while Moonwalking!

      var deck = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.3, 0.28, 3.65)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.68, roughness: 0.26 }))
      );
      deck.position.y = 0.14;
      grp.add(deck);

      var beltTex = createBeltTexture(tm.hex);
      var belt = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(1.76, 3.18)),
        trackMat(new THREE.MeshStandardMaterial({ map: beltTex, emissive: tm.color, emissiveIntensity: 0.28, roughness: 0.36 }))
      );
      belt.rotation.x = -Math.PI / 2;
      belt.position.y = 0.296;
      grp.add(belt);

      var railMat = trackMat(new THREE.MeshStandardMaterial({ color: tm.color, emissive: tm.color, emissiveIntensity: 0.78, metalness: 0.4, roughness: 0.2 }));
      var rL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.13, 0.13, 3.6)), railMat);
      rL.position.set(-1.04, 0.34, 0); grp.add(rL);
      var rR = rL.clone(); rR.position.x = 1.04; grp.add(rR);

      var consoleMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.96, 1.38, 0.28)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.72, roughness: 0.22 }))
      );
      consoleMesh.position.set(0, 0.9, -1.64);
      grp.add(consoleMesh);

      // 3D Floating Holographic Sign above the console
      var sign = createTreadmillSignCanvas();
      var signBoard = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(2.35, 1.04)),
        trackMat(new THREE.MeshBasicMaterial({ map: sign.tex, side: THREE.DoubleSide }))
      );
      signBoard.position.set(0, 2.38, -1.6);
      grp.add(signBoard);

      var lockGlass = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.42, 1.72, 3.82)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, transparent: true, opacity: 0.24, roughness: 0.1 }))
      );
      lockGlass.position.y = 0.92;
      grp.add(lockGlass);

      scene.add(grp);
      treadmillMeshes.push({
        data: tm, grp: grp, beltTex: beltTex, lockGlass: lockGlass, sign: sign,
        pos: new THREE.Vector3(tx, 0, tz)
      });
    }

    // 2-Lane Race Track (Player Sapphire X=-2.2, Rival Gold X=+2.2)
    var trackFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(9.8, RACE_LEN + 22)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x0a1126, roughness: 0.34, metalness: 0.45 }))
    );
    trackFloor.rotation.x = -Math.PI / 2;
    trackFloor.position.set(0, 0.01, RACE_START_Z - RACE_LEN / 2);
    scene.add(trackFloor);

    var laneP = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.6, RACE_LEN)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.22 }))
    );
    laneP.rotation.x = -Math.PI / 2; laneP.position.set(PLAYER_LANE_X, 0.026, RACE_START_Z - RACE_LEN / 2);
    scene.add(laneP);

    var laneR = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.6, RACE_LEN)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.18 }))
    );
    laneR.rotation.x = -Math.PI / 2; laneR.position.set(RIVAL_LANE_X, 0.026, RACE_START_Z - RACE_LEN / 2);
    scene.add(laneR);

    // Side track guard rails
    var railTrackGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.26, RACE_LEN));
    var railTrackL = new THREE.Mesh(railTrackGeo, trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })));
    railTrackL.position.set(-4.75, 0.14, RACE_START_Z - RACE_LEN / 2); scene.add(railTrackL);
    var railTrackR = new THREE.Mesh(railTrackGeo, trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 })));
    railTrackR.position.set(4.75, 0.14, RACE_START_Z - RACE_LEN / 2); scene.add(railTrackR);

    // Start Line & Checkered Finish Line + 3D Finish Arch
    var startLine = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(9.2, 0.55)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }))
    );
    startLine.rotation.x = -Math.PI / 2; startLine.position.set(0, 0.04, RACE_START_Z);
    scene.add(startLine);

    var checkTex = createCheckeredTexture();
    var finishLine = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(9.4, 2.2)),
      trackMat(new THREE.MeshBasicMaterial({ map: checkTex }))
    );
    finishLine.rotation.x = -Math.PI / 2; finishLine.position.set(0, 0.045, RACE_FINISH_Z);
    scene.add(finishLine);

    var finColMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.65 }));
    var fL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 6.2, 0.55)), finColMat);
    fL.position.set(-4.9, 3.1, RACE_FINISH_Z); scene.add(fL);
    var fR = fL.clone(); fR.position.x = 4.9; scene.add(fR);
    var finTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.3, 1.35, 0.4)), trackMat(new THREE.MeshBasicMaterial({ map: checkTex })));
    finTop.position.set(0, 5.9, RACE_FINISH_Z); scene.add(finTop);

    // Start Arch with Dynamic LED Sign + Reactive 3D LED Equalizer Columns
    var archColMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 }));
    var aL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 6.5, 0.55)), archColMat);
    aL.position.set(-4.9, 3.25, RACE_START_Z); scene.add(aL);
    var aR = aL.clone(); aR.position.x = 4.9; scene.add(aR);

    archCanvas = document.createElement('canvas');
    archCanvas.width = 512; archCanvas.height = 160;
    archCtx = archCanvas.getContext('2d');
    archTex = trackTex(new THREE.CanvasTexture(archCanvas));
    var archBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(10.3, 2.45, 0.45)),
      trackMat(new THREE.MeshBasicMaterial({ map: archTex }))
    );
    archBoard.position.set(0, 6.25, RACE_START_Z);
    scene.add(archBoard);
    updateArchSign();

    // 8 Reactive 3D LED Equalizer Bars flanking the Start Arch
    eqBars = [];
    var eqGeo = trackGeo(new THREE.BoxGeometry(0.45, 1, 0.45));
    for (var e = 0; e < 8; e++) {
      var side = e < 4 ? -1 : 1;
      var slot = e % 4;
      var eqCol = slot % 2 === 0 ? 0x38bdf8 : 0xec4899;
      var eqMesh = new THREE.Mesh(
        eqGeo,
        trackMat(new THREE.MeshStandardMaterial({ color: eqCol, emissive: eqCol, emissiveIntensity: 0.8 }))
      );
      eqMesh.position.set(side * (6.2 + slot * 0.72), 1.0, RACE_START_Z + 0.4);
      scene.add(eqMesh);
      eqBars.push({ mesh: eqMesh, phase: e * 0.85 });
    }

    // 3D Floor Guidance Arrow
    guideArrow = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.54, 1.32, 4)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.88 }))
    );
    guideArrow.rotation.x = Math.PI / 2;
    guideArrow.position.set(0, 0.34, 0);
    scene.add(guideArrow);

    // Characters
    playerRig = buildCharacterRig(global.MWState.OUTFITS[0], false);
    playerRig.root.position.set(0, 0, 2);
    scene.add(playerRig.root);
    applyOutfitToPlayer();

    rivalRig = buildCharacterRig({ jacket: 0xd97706, pants: 0x090d1f, accent: 0xfef08a, hat: 0x111827 }, true);
    rivalRig.root.position.set(RIVAL_LANE_X, 0, RACE_START_Z);
    rivalRig.root.rotation.y = Math.PI;
    scene.add(rivalRig.root);

    // PRE-ALLOCATED BOOST BUBBLE POOL (8 reusable meshes — ZERO per-race GPU leaks!)
    bubblePool = [];
    var bGeo = trackGeo(new THREE.SphereGeometry(0.64, 16, 12));
    var bMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0xec4899, emissiveIntensity: 0.6,
      transparent: true, opacity: 0.82, roughness: 0.1, metalness: 0.45
    }));
    for (var b = 0; b < 8; b++) {
      var bm = new THREE.Mesh(bGeo, bMat);
      bm.visible = false;
      scene.add(bm);
      bubblePool.push({ mesh: bm, z: 0, active: false, taken: false });
    }

    // PRE-ALLOCATED SPARK POOL (16 meshes)
    sparkPool = [];
    var sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
    var sparkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    for (var s = 0; s < 16; s++) {
      var sm = new THREE.Mesh(sparkGeo, sparkMat);
      sm.visible = false;
      scene.add(sm);
      sparkPool.push({ mesh: sm, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    refreshTreadmillLocks();
  }

  function resetBubblesForRace() {
    var idx = 0;
    for (var d = 18; d < RACE_LEN - 10 && idx < bubblePool.length; d += 18) {
      var bp = bubblePool[idx++];
      bp.z = RACE_START_Z - d;
      bp.active = true;
      bp.taken = false;
      bp.mesh.position.set(PLAYER_LANE_X, 1.08, bp.z);
      bp.mesh.visible = true;
    }
    for (; idx < bubblePool.length; idx++) {
      bubblePool[idx].active = false;
      bubblePool[idx].mesh.visible = false;
    }
  }

  function hideAllBubbles() {
    for (var i = 0; i < bubblePool.length; i++) {
      bubblePool[i].active = false;
      bubblePool[i].mesh.visible = false;
    }
  }

  function spawnSparks(pos, count) {
    var n = count || 5;
    for (var i = 0; i < sparkPool.length && n > 0; i++) {
      var sp = sparkPool[i];
      if (sp.life <= 0) {
        sp.life = 0.45;
        sp.mesh.visible = true;
        sp.mesh.position.set(pos.x + (Math.random() - 0.5) * 0.5, pos.y + 0.16, pos.z + (Math.random() - 0.5) * 0.5);
        sp.vx = (Math.random() - 0.5) * 3.4;
        sp.vy = 1.8 + Math.random() * 2.2;
        sp.vz = (Math.random() - 0.5) * 3.4;
        n--;
      }
    }
  }

  function updateEnvironment(dt, beatPhase) {
    var st = global.MWState.get();
    // Sparks update
    for (var s = 0; s < sparkPool.length; s++) {
      var sp = sparkPool[s];
      if (sp.life > 0) {
        sp.life -= dt;
        sp.vy -= 7.6 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        if (sp.life <= 0) sp.mesh.visible = false;
      }
    }
    if (st.batterySaver) return;

    var t = performance.now() * 0.001;
    var beatBump = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI * 2)), 2);

    for (var e = 0; e < eqBars.length; e++) {
      var bar = eqBars[e];
      var h = 1.2 + Math.abs(Math.sin(t * 3.6 + bar.phase)) * 2.8 + beatBump * 2.2;
      bar.mesh.scale.y = h;
      bar.mesh.position.y = h * 0.5;
    }

    for (var p = 0; p < spotBeams.length; p++) {
      var sb = spotBeams[p];
      sb.mesh.rotation.z = Math.sin(t * 0.7 + sb.phase) * 0.18;
      sb.mesh.rotation.x = Math.cos(t * 0.55 + sb.phase) * 0.14;
    }
  }

  function resize(w, h) {
    if (!camera || !renderer) return;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function render() {
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  function trimMemory() {
    try { if (renderer && renderer.renderLists) renderer.renderLists.dispose(); } catch (e) {}
  }

  function disposeAll() {
    try {
      for (var i = 0; i < sharedDisposables.geos.length; i++) sharedDisposables.geos[i].dispose();
      for (var j = 0; j < sharedDisposables.mats.length; j++) sharedDisposables.mats[j].dispose();
      for (var k = 0; k < sharedDisposables.texs.length; k++) sharedDisposables.texs[k].dispose();
      if (renderer) renderer.dispose();
    } catch (e) {}
  }

  global.MWEngine = {
    RACE_START_Z: RACE_START_Z,
    RACE_LEN: RACE_LEN,
    RACE_FINISH_Z: RACE_FINISH_Z,
    PLAYER_LANE_X: PLAYER_LANE_X,
    RIVAL_LANE_X: RIVAL_LANE_X,
    init: init,
    applyQuality: applyQuality,
    applyOutfitToPlayer: applyOutfitToPlayer,
    animateMoonwalk: animateMoonwalk,
    animateWalk: animateWalk,
    updateArchSign: updateArchSign,
    isTreadmillUnlocked: isTreadmillUnlocked,
    refreshTreadmillLocks: refreshTreadmillLocks,
    resetBubblesForRace: resetBubblesForRace,
    hideAllBubbles: hideAllBubbles,
    spawnSparks: spawnSparks,
    updateEnvironment: updateEnvironment,
    resize: resize,
    render: render,
    trimMemory: trimMemory,
    disposeAll: disposeAll,
    getPlayerRig: function () { return playerRig; },
    getRivalRig: function () { return rivalRig; },
    getRivalAura: function () { return rivalAura; },
    getTreadmills: function () { return treadmillMeshes; },
    getGuideArrow: function () { return guideArrow; },
    getBubbles: function () { return bubblePool; },
    getCamera: function () { return camera; },
    getClock: function () { return clock; },
    getTempVec3: function () { return tempVec3; }
  };
})(window);
