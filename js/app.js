/* ==========================================================================
   MOONWALK RUSH 3D v2.0 — CORE APPLICATION CONTROLLER
   Ghost-Click-Proof UI · Groove Sync · Daily Missions · Race Pause · P90
========================================================================== */
(function (global) {
  'use strict';

  var S = global.MWState;
  var A = global.MWAudio;
  var E = global.MWEngine;

  var gameStarted = false;
  var pendingStart = false;
  var sceneReady = false;
  var isAppPaused = false;
  var isRacePaused = false;
  var isPortraitBlocked = false;
  var rafId = null;

  var mode = 'arena'; // 'arena' | 'treadmill' | 'countdown' | 'race'
  var activeTreadmill = null;

  // Input state
  var joyVec = { x: 0, y: 0 };
  var joyPointerId = null;
  var keysDown = {};

  // Right-hand 4-direction free camera
  var camYawOffset = 0;
  var camPitch = 0.34;
  var camPointerId = null;
  var camLastX = 0, camLastY = 0;
  var camMoved = false;

  // Race state
  var racePlayerZ = E.RACE_START_Z;
  var raceRivalZ = E.RACE_START_Z;
  var raceTapTimes = [];
  var raceLastFoot = '';
  var raceAltCombo = 0;
  var raceCadencePower = 0;
  var raceRivalTurboNotified = false;
  var raceCountdownEnd = 0;
  var racePauseRemainingMs = 0;

  // Modal anti-ghost-click state
  var lastModalOpenTs = 0;
  var downOnBackdropEl = null;

  var fxLayer = null;
  var toastTimer = null;

  /* ------------------------------------------------------------
     1. ANTI-GHOST-CLICK INTERACTION HELPERS & FEEDBACK
  ------------------------------------------------------------ */
  function bindTap(el, fn) {
    if (!el) return;
    var lastTs = 0;
    var downX = 0, downY = 0, activeId = null;

    function fire(e) {
      var now = Date.now();
      if (now - lastTs < 240) return;
      lastTs = now;
      A.haptic(12);
      fn(e);
    }

    el.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
      activeId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
    }, { passive: true });

    el.addEventListener('pointerup', function (e) {
      if (e.pointerId !== activeId) return;
      activeId = null;
      e.stopPropagation();
      if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 28) {
        e.preventDefault(); // Suppresses Android WebView synthetic ghost click!
        fire(e);
      }
    });

    el.addEventListener('pointercancel', function () { activeId = null; });

    el.addEventListener('click', function (e) {
      e.stopPropagation();
      fire(e);
    });
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2700);
  }

  function spawnFloatText(text, color, xPct, yPct) {
    if (isAppPaused || !fxLayer) return;
    if (fxLayer.childElementCount > 14) fxLayer.firstElementChild.remove();
    var div = document.createElement('div');
    div.className = 'float-txt';
    div.style.color = color || '#38bdf8';
    div.style.left = (xPct !== undefined ? xPct : (48 + (Math.random() - 0.5) * 14)) + '%';
    div.style.top = (yPct !== undefined ? yPct : (46 + (Math.random() - 0.5) * 10)) + '%';
    div.textContent = text;
    fxLayer.appendChild(div);
    setTimeout(function () { if (div.parentNode) div.remove(); }, 900);
  }

  function getOpenModal() {
    return document.querySelector('.modal-backdrop.open');
  }

  function openModal(id) {
    closeAllModals();
    var el = document.getElementById(id);
    if (!el) return;
    lastModalOpenTs = Date.now();
    el.classList.add('open');
    if (id === 'modal-shop') renderShop();
    if (id === 'modal-wardrobe') renderWardrobe();
    if (id === 'modal-rebirth') renderRebirth();
    if (id === 'modal-missions') renderMissions();
    if (id === 'modal-wheel') { drawWheel(); updateWheelUI(); }
    if (id === 'modal-settings') updateSettingsUI();
  }

  function closeAllModals() {
    var list = document.querySelectorAll('.modal-backdrop.open');
    for (var i = 0; i < list.length; i++) list[i].classList.remove('open');
  }

  /* ------------------------------------------------------------
     2. TREADMILL TRAINING + CONTACT (+15%) + GROOVE SYNC (+25%)
  ------------------------------------------------------------ */
  function mountTreadmill(tmObj) {
    activeTreadmill = tmObj;
    mode = 'treadmill';
    var rig = E.getPlayerRig();
    rig.root.position.set(tmObj.pos.x, 0.3, tmObj.pos.z);
    rig.root.lookAt(0, 0.3, 2); // Facing arena center!
    document.getElementById('train-panel').classList.add('show');
    document.getElementById('train-name').textContent = tmObj.data.name;
    document.getElementById('train-rate').textContent = '+' + tmObj.data.rate + ' Vel/s';
    A.startGroove();
    updateTrainingUI();
    A.playTone(440, 0.1, 'sine', 0.06);
  }

  function exitTreadmill() {
    if (mode !== 'treadmill') return;
    mode = 'arena';
    A.stopGroove();
    if (activeTreadmill) {
      var v = E.getTempVec3();
      v.set(0 - activeTreadmill.pos.x, 0, 2 - activeTreadmill.pos.z).normalize();
      E.getPlayerRig().root.position.set(
        activeTreadmill.pos.x + v.x * 2.65,
        0,
        activeTreadmill.pos.z + v.z * 2.65
      );
    }
    activeTreadmill = null;
    document.getElementById('train-panel').classList.remove('show');
  }

  function triggerContactBoost(fromTreadmillTap) {
    var st = S.get();
    var now = Date.now();
    S.setContactBoostEnd(now + 2000);
    var onBeat = fromTreadmillTap && A.isTapOnBeat();

    if (onBeat) {
      S.setGrooveBoostEnd(now + 2400);
      A.playPerfectGroove();
      A.haptic(20);
      E.spawnSparks(E.getPlayerRig().root.position, 8);
      if (S.addMissionProgress('groove', 1)) showToast('🎯 ¡Misión diaria lista para reclamar!');
    } else {
      A.playTone(620, 0.07, 'triangle', 0.05);
      A.haptic(12);
      E.spawnSparks(E.getPlayerRig().root.position, 4);
    }

    if (fromTreadmillTap && mode === 'treadmill' && activeTreadmill) {
      if (S.addMissionProgress('taps', 1)) showToast('🎯 ¡Misión diaria lista para reclamar!');
      var cap = S.getSpeedCap();
      var grooveMult = onBeat ? 1.25 : 1.0;
      var gain = activeTreadmill.data.rate * 0.32 * S.getItemSpeedMult() * (S.isPotionActive() ? 2 : 1) * 1.15 * grooveMult;

      if (st.speed < cap) {
        st.speed = Math.min(cap, st.speed + gain);
        spawnFloatText(
          onBeat ? ('✨ PERFECT GROOVE +' + gain.toFixed(1)) : ('+' + gain.toFixed(1) + ' VEL (+15%)'),
          onBeat ? '#4ade80' : '#38bdf8'
        );
      } else {
        spawnFloatText('LÍMITE 100% · RENACE +15%', '#fbbf24');
      }

      // Dancer Level progression (ZERO Jackcoins on treadmill level-ups!)
      var tapsNeed = 10 + st.level * 2;
      st.levelTapXp++;
      if (st.levelTapXp >= tapsNeed) {
        st.levelTapXp = 0;
        st.level++;
        A.playTone(784, 0.14, 'sine', 0.08);
        setTimeout(function () { A.playTone(1046, 0.22, 'sine', 0.08); }, 110);
        showToast('¡NIVEL DE BAILARÍN ' + st.level + '! Vence al Rey del Groove en carrera para ganar Jackcoins.');
        spawnFloatText('¡BAILARÍN NV. ' + st.level + '!', '#ec4899', 50, 34);
      }
      S.markDirty();
      updateTrainingUI();
      updateHUD();
    }
  }

  function updateTrainingUI() {
    var st = S.get();
    var tapsNeed = 10 + st.level * 2;
    var pct = Math.min(100, (st.levelTapXp / tapsNeed) * 100);
    document.getElementById('train-xp-fill').style.width = pct + '%';
    document.getElementById('train-xp-txt').textContent = 'Bailarín Nv.' + st.level + ' · Toques: ' + st.levelTapXp + '/' + tapsNeed;
  }

  /* ------------------------------------------------------------
     3. RACE ENGINE (EQUAL START, 2 PEDALS, PAUSE, HARD RIVAL)
  ------------------------------------------------------------ */
  function startRace() {
    exitTreadmill();
    closeAllModals();
    isRacePaused = false;
    mode = 'countdown';
    racePlayerZ = E.RACE_START_Z;
    raceRivalZ = E.RACE_START_Z;
    raceTapTimes = [];
    raceLastFoot = '';
    raceAltCombo = 0;
    raceCadencePower = 0;
    raceRivalTurboNotified = false;

    var pRig = E.getPlayerRig();
    var rRig = E.getRivalRig();
    pRig.root.position.set(E.PLAYER_LANE_X, 0, E.RACE_START_Z);
    pRig.root.rotation.y = Math.PI;
    rRig.root.position.set(E.RIVAL_LANE_X, 0, E.RACE_START_Z);
    rRig.root.rotation.y = Math.PI;
    if (E.getRivalAura()) E.getRivalAura().material.opacity = 0;

    E.resetBubblesForRace();
    A.startGroove();

    document.getElementById('joystick-zone').classList.add('hidden');
    document.getElementById('race-controls').classList.add('show');
    document.getElementById('race-hud').classList.add('show');
    document.getElementById('btn-race-pause').classList.add('show');
    document.getElementById('badge-rival').classList.remove('show');

    var st = S.get();
    document.getElementById('race-title-hud').textContent = 'CARRERA NV. ' + st.raceLevel + ' · META ' + E.RACE_LEN + ' m';
    document.getElementById('race-gap-hud').textContent = 'Salida igualada · 0.0 m';
    document.getElementById('race-fill-p').style.width = '0%';
    document.getElementById('race-mark-p').style.left = '0%';
    document.getElementById('race-mark-r').style.left = '0%';

    var rec = S.getRecommendedSpeed(st.raceLevel);
    var eff = Math.floor(S.getEffectiveSpeed());
    document.getElementById('countdown-info').textContent =
      'Nivel ' + st.raceLevel + ' · Tu Vel: ' + S.fmtNum(eff) + ' vs Rec: ' + S.fmtNum(rec);
    document.getElementById('countdown-banner').classList.add('show');
    raceCountdownEnd = Date.now() + 2600;
    A.playTone(440, 0.14, 'sine', 0.07);
  }

  function pauseRace() {
    if (mode !== 'race' && mode !== 'countdown') return;
    if (isRacePaused) return;
    isRacePaused = true;
    if (mode === 'countdown') racePauseRemainingMs = Math.max(200, raceCountdownEnd - Date.now());
    A.stopGroove();
    openModal('modal-pause');
  }

  function resumeRace() {
    if (!isRacePaused) return;
    isRacePaused = false;
    closeAllModals();
    if (mode === 'countdown') raceCountdownEnd = Date.now() + racePauseRemainingMs;
    A.startGroove();
  }

  function abortRaceToArena() {
    isRacePaused = false;
    mode = 'arena';
    A.stopGroove();
    E.hideAllBubbles();
    if (E.getRivalAura()) E.getRivalAura().material.opacity = 0;
    document.getElementById('countdown-banner').classList.remove('show');
    document.getElementById('badge-rival').classList.remove('show');
    document.getElementById('race-controls').classList.remove('show');
    document.getElementById('race-hud').classList.remove('show');
    document.getElementById('btn-race-pause').classList.remove('show');
    document.getElementById('joystick-zone').classList.remove('hidden');
    E.getPlayerRig().root.position.set(0, 0, 2);
    E.getPlayerRig().root.rotation.y = 0;
    E.getRivalRig().root.position.set(E.RIVAL_LANE_X, 0, E.RACE_START_Z);
    closeAllModals();
    updateHUD();
  }

  function registerRaceStep(foot) {
    if (mode !== 'race' || isRacePaused) return;
    var now = Date.now();
    raceTapTimes.push(now);
    if (S.addMissionProgress('steps', 1)) showToast('🎯 ¡Misión diaria lista para reclamar!');
    if (raceLastFoot && raceLastFoot !== foot) {
      raceAltCombo = Math.min(20, raceAltCombo + 1);
    } else {
      raceAltCombo = Math.max(0, raceAltCombo - 2);
    }
    raceLastFoot = foot;
    A.haptic(10);
    A.playTone(foot === 'L' ? 320 : 390, 0.05, 'triangle', 0.045);

    var btn = document.getElementById(foot === 'L' ? 'btn-step-left' : 'btn-step-right');
    if (btn) {
      btn.classList.add('pulse');
      setTimeout(function () { btn.classList.remove('pulse'); }, 75);
    }
  }

  function finishRace(playerWon) {
    isRacePaused = false;
    mode = 'arena';
    A.stopGroove();
    E.hideAllBubbles();
    if (E.getRivalAura()) E.getRivalAura().material.opacity = 0;
    document.getElementById('badge-rival').classList.remove('show');
    document.getElementById('race-controls').classList.remove('show');
    document.getElementById('race-hud').classList.remove('show');
    document.getElementById('btn-race-pause').classList.remove('show');
    document.getElementById('joystick-zone').classList.remove('hidden');

    E.getPlayerRig().root.position.set(0, 0, 2);
    E.getPlayerRig().root.rotation.y = 0;
    E.getRivalRig().root.position.set(E.RIVAL_LANE_X, 0, E.RACE_START_Z);

    var st = S.get();
    var titleEl = document.getElementById('res-title');
    var bodyEl = document.getElementById('res-body');

    if (playerWon) {
      var reward = S.getRaceRewardCoins(st.raceLevel);
      st.coins += reward;
      var cleared = st.raceLevel;
      st.raceLevel++;
      if (S.addMissionProgress('wins', 1)) showToast('🎯 ¡Misión diaria lista para reclamar!');
      S.save();
      E.updateArchSign();
      updateHUD();
      A.playTone(587, 0.14, 'sine', 0.08);
      setTimeout(function () { A.playTone(880, 0.25, 'sine', 0.09); }, 130);
      titleEl.textContent = '🏆 ¡VICTORIA EN NIVEL ' + cleared + '!';
      bodyEl.innerHTML = 'Superaste al <strong>Rey del Groove</strong> y ganaste <strong style="color:#fbbf24">+' + S.fmtNum(reward) + ' Jackcoins</strong>.<br>Siguiente desafío: <strong>Nivel ' + st.raceLevel + '</strong> (Recomendada: ' + S.fmtNum(S.getRecommendedSpeed(st.raceLevel)) + ' Vel).';
    } else {
      A.playTone(220, 0.28, 'sawtooth', 0.06);
      titleEl.textContent = '⚡ DERROTA EN NIVEL ' + st.raceLevel;
      bodyEl.innerHTML = 'El <strong>Rey del Groove</strong> cruzó antes la meta (0 Jackcoins en derrota).<br>Entrena en tu mejor cinta, alterna <strong>PASO IZQ / DER</strong> más rápido o usa una <strong>Poción ×2</strong>.';
    }
    openModal('modal-result');
    S.AdMob.maybeShowInterstitial();
  }

  function teleportToBestTreadmill() {
    closeAllModals();
    var tms = E.getTreadmills();
    var best = tms[0];
    for (var i = 0; i < tms.length; i++) {
      if (E.isTreadmillUnlocked(tms[i].data) && tms[i].data.rate > best.data.rate) best = tms[i];
    }
    mountTreadmill(best);
  }

  /* ------------------------------------------------------------
     4. MODALS: SHOP, WARDROBE, REBIRTH, MISSIONS, WHEEL, SETTINGS
  ------------------------------------------------------------ */
  function renderShop() {
    var st = S.get();
    var box = document.getElementById('shop-list');
    box.innerHTML = '';
    S.SHOP_ITEMS.forEach(function (it) {
      var owned = it.type !== 'potion' && st.ownedItems.indexOf(it.id) !== -1;
      var card = document.createElement('div');
      card.className = 'card-item' + (owned ? ' owned' : '');
      card.innerHTML = '<div><div class="item-name">' + it.name + '</div><div class="item-desc">' + it.desc + '</div></div>' +
        '<div class="item-foot"><span class="price-tag">' + (owned ? 'COMPRADO' : S.fmtNum(it.cost) + ' JC') + '</span></div>';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-3d ' + (owned ? 'green' : 'gold');
      btn.textContent = owned ? 'Activo' : 'Comprar';
      btn.disabled = owned || st.coins < it.cost;
      bindTap(btn, function () {
        if (st.coins < it.cost) return;
        st.coins -= it.cost;
        if (it.type === 'potion') {
          st.potionEndTs = Math.max(Date.now(), st.potionEndTs) + it.bonus * 1000;
          showToast('🧪 ¡Poción Velocidad ×2 activada (+' + it.bonus + ' s)!');
        } else {
          st.ownedItems.push(it.id);
          showToast('✨ Comprado: ' + it.name);
        }
        S.save(); updateHUD(); E.updateArchSign(); renderShop();
      });
      card.querySelector('.item-foot').appendChild(btn);
      box.appendChild(card);
    });
  }

  function renderWardrobe() {
    var st = S.get();
    var box = document.getElementById('wardrobe-list');
    box.innerHTML = '';
    S.OUTFITS.forEach(function (o) {
      var owned = st.ownedOutfits.indexOf(o.id) !== -1;
      var eq = st.equippedOutfit === o.id;
      var card = document.createElement('div');
      card.className = 'card-item' + (eq ? ' equipped' : (owned ? ' owned' : ''));
      card.innerHTML = '<div><div class="item-name">' + o.name + '</div><div class="item-desc">' + o.desc + '</div></div>' +
        '<div class="item-foot"><span class="price-tag">' + (eq ? 'EQUIPADO' : (owned ? 'EN ARMARIO' : S.fmtNum(o.cost) + ' JC')) + '</span></div>';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-3d ' + (eq ? 'green' : (owned ? 'cyan' : 'gold'));
      btn.textContent = eq ? 'Equipado' : (owned ? 'Equipar' : 'Comprar');
      btn.disabled = eq || (!owned && st.coins < o.cost);
      bindTap(btn, function () {
        if (!owned) {
          if (st.coins < o.cost) return;
          st.coins -= o.cost;
          st.ownedOutfits.push(o.id);
        }
        st.equippedOutfit = o.id;
        E.applyOutfitToPlayer();
        S.save(); updateHUD(); renderWardrobe();
        showToast('🎩 Traje equipado: ' + o.name);
      });
      card.querySelector('.item-foot').appendChild(btn);
      box.appendChild(card);
    });
  }

  function renderMissions() {
    var st = S.get();
    var box = document.getElementById('missions-list');
    box.innerHTML = '';
    st.missions.forEach(function (m) {
      var done = m.progress >= m.goal;
      var pct = Math.min(100, Math.round((m.progress / m.goal) * 100));
      var card = document.createElement('div');
      card.className = 'card-item' + (m.claimed ? ' owned' : (done ? ' ready' : ''));
      card.innerHTML =
        '<div><div class="item-name">' + m.title + '</div><div class="item-desc">' + m.desc + '</div></div>' +
        '<div class="mission-bar"><div class="mission-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="item-foot"><span style="font-size:12px;color:#cbd5e1;font-weight:700;">' + m.progress + ' / ' + m.goal + '</span><span class="price-tag">+' + m.reward + ' JC</span></div>';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-3d ' + (m.claimed ? '' : (done ? 'green' : ''));
      btn.textContent = m.claimed ? 'Reclamada ✓' : (done ? 'Reclamar +' + m.reward + ' JC' : 'En curso');
      btn.disabled = m.claimed || !done;
      bindTap(btn, function () {
        if (m.claimed || m.progress < m.goal) return;
        m.claimed = true;
        st.coins += m.reward;
        A.playPerfectGroove();
        S.save(); updateHUD(); renderMissions();
        showToast('🏆 +' + m.reward + ' Jackcoins por completar ' + m.title);
      });
      card.appendChild(btn);
      box.appendChild(card);
    });
  }

  function renderRebirth() {
    var st = S.get();
    var req = S.getRebirthReqLevel();
    var curCap = S.getSpeedCap();
    var nextCap = S.getSpeedCapForRebirths(st.rebirths + 1);
    var can = st.level >= req;
    var body = document.getElementById('rebirth-body');
    body.innerHTML =
      '<div style="background:rgba(236,72,153,0.12);border:1px solid rgba(236,72,153,0.45);border-radius:15px;padding:12px;line-height:1.55;">' +
      '<div><strong>Renacimientos actuales:</strong> R' + st.rebirths + '</div>' +
      '<div><strong>Límite de velocidad actual:</strong> ' + S.fmtNum(curCap) + ' Vel</div>' +
      '<div style="color:#4ade80;font-weight:900;">Nuevo límite (+15 % compuesto): ' + S.fmtNum(nextCap) + ' Vel</div>' +
      '</div>' +
      '<div>Requisito: alcanzar <strong>Nivel de Bailarín ' + req + '</strong> (actual: Nv. ' + st.level + ').</div>' +
      '<div style="color:#fca5a5;">Al renacer tu velocidad vuelve a 10 y tu nivel de bailarín a 1, pero conservas tus Jackcoins, Nivel de Carrera, objetos de Tienda, trajes y desbloqueas cintas más rápidas.</div>';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-3d pink';
    btn.style.minHeight = '48px';
    btn.textContent = can ? '🔄 CONFIRMAR RENACIMIENTO (+15% LÍMITE)' : 'Necesitas Nivel de Bailarín ' + req;
    btn.disabled = !can;
    bindTap(btn, function () {
      if (st.level < req) return;
      exitTreadmill();
      st.rebirths++;
      st.speed = 10;
      st.level = 1;
      st.levelTapXp = 0;
      E.refreshTreadmillLocks();
      S.save(); updateHUD(); E.updateArchSign();
      closeAllModals();
      showToast('🔄 ¡Renacimiento R' + st.rebirths + '! Nuevo límite: ' + S.fmtNum(S.getSpeedCap()) + ' Vel.');
    });
    body.appendChild(btn);
  }

  // DAILY WHEEL (1 FREE SPIN PER DAY + EXACT COUNTDOWN TO MIDNIGHT)
  var wheelAngle = 0;
  var wheelSpinning = false;

  function drawWheel() {
    var cv = document.getElementById('wheel-canvas');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var cx = 120, cy = 120, r = 112;
    ctx.clearRect(0, 0, 240, 240);
    var slices = S.WHEEL_SLICES;
    var sliceArc = (Math.PI * 2) / slices.length;
    for (var i = 0; i < slices.length; i++) {
      var a0 = wheelAngle + i * sliceArc - Math.PI / 2;
      var a1 = a0 + sliceArc;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a1); ctx.closePath();
      ctx.fillStyle = slices[i].color; ctx.fill();
      ctx.strokeStyle = '#040714'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(a0 + sliceArc / 2);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(slices[i].label, r - 12, 4);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a'; ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3; ctx.stroke();
  }

  function msUntilMidnight() {
    var now = new Date();
    var next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    return Math.max(0, next.getTime() - now.getTime());
  }

  function updateWheelUI() {
    var st = S.get();
    var freeAvail = st.lastDailySpinDate !== S.todayKey();
    var dot = document.getElementById('wheel-dot');
    if (dot) dot.classList.toggle('show', freeAvail);
    var btn = document.getElementById('btn-spin-free');
    var tm = document.getElementById('wheel-timer');
    if (!btn || !tm) return;
    if (freeAvail) {
      btn.disabled = wheelSpinning;
      btn.textContent = '🎡 GIRAR GRATIS HOY';
      tm.textContent = 'Tirada gratuita diaria disponible ahora';
    } else {
      btn.disabled = true;
      var ms = msUntilMidnight();
      var hh = String(Math.floor(ms / 3600000)).padStart(2, '0');
      var mm = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
      var ss = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
      btn.textContent = 'PRÓXIMA GRATIS EN ' + hh + ':' + mm + ':' + ss;
      tm.textContent = 'Tu tirada gratuita diaria se renueva a medianoche.';
    }
  }

  function spinWheel(isDailyFree) {
    if (wheelSpinning) return;
    var st = S.get();
    wheelSpinning = true;
    if (isDailyFree) {
      st.lastDailySpinDate = S.todayKey();
      S.save();
    }
    updateWheelUI();
    var slices = S.WHEEL_SLICES;
    var winIdx = Math.floor(Math.random() * slices.length);
    if (slices[winIdx].type === 'gold_treadmill' && st.hasGoldTreadmill) winIdx = 6;

    var sliceArc = (Math.PI * 2) / slices.length;
    var targetMod = (Math.PI * 2) - (winIdx * sliceArc + sliceArc / 2);
    var startAngle = wheelAngle;
    var totalRot = Math.PI * 10 + ((targetMod - (startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    var t0 = performance.now();
    var dur = 3200;

    function step(now) {
      var t = Math.min(1, (now - t0) / dur);
      var ease = 1 - Math.pow(1 - t, 3);
      wheelAngle = startAngle + totalRot * ease;
      drawWheel();
      if (t < 1 && !isAppPaused) {
        requestAnimationFrame(step);
      } else {
        wheelAngle = startAngle + totalRot;
        drawWheel();
        wheelSpinning = false;
        var prize = slices[winIdx];
        var resEl = document.getElementById('wheel-result');
        if (prize.type === 'coins') {
          st.coins += prize.val;
          resEl.textContent = '🎉 ¡Ganaste +' + S.fmtNum(prize.val) + ' Jackcoins!';
        } else if (prize.type === 'potion') {
          st.potionEndTs = Math.max(Date.now(), st.potionEndTs) + prize.val * 1000;
          resEl.textContent = '🧪 ¡Poción Velocidad ×2 por ' + prize.val + ' s!';
        } else if (prize.type === 'gold_treadmill') {
          st.hasGoldTreadmill = true;
          E.refreshTreadmillLocks();
          resEl.textContent = '🏆 ¡DESBLOQUEASTE LA CINTA GOLD MOONWALK (+350 Vel/s)!';
        }
        S.save(); updateHUD(); E.updateArchSign(); updateWheelUI();
        A.playTone(880, 0.25, 'sine', 0.08);
      }
    }
    requestAnimationFrame(step);
  }

  function updateSettingsUI() {
    var st = S.get();
    document.body.classList.toggle('battery-saver', !!st.batterySaver);
    document.getElementById('btn-set-quality').textContent = st.quality === 'ultra' ? 'Ultra PBR' : 'Fluido 60fps';
    var bBtn = document.getElementById('btn-set-battery');
    bBtn.textContent = st.batterySaver ? 'Activado' : 'Desactivado';
    bBtn.className = 'btn-3d ' + (st.batterySaver ? 'green' : '');
    var sBtn = document.getElementById('btn-set-sound');
    sBtn.textContent = st.sound ? 'Activado' : 'Silencio';
    sBtn.className = 'btn-3d ' + (st.sound ? 'green' : 'danger');
    var mBtn = document.getElementById('btn-set-music');
    mBtn.textContent = st.music ? 'Groove ON' : 'Groove OFF';
    mBtn.className = 'btn-3d ' + (st.music ? 'green' : '');
    var hBtn = document.getElementById('btn-set-haptics');
    hBtn.textContent = st.haptics ? 'Activada' : 'Desactivada';
    hBtn.className = 'btn-3d ' + (st.haptics ? 'green' : 'danger');
    document.getElementById('inp-cam-sens').value = String(st.camSens);
  }

  /* ------------------------------------------------------------
     5. HUD UPDATES
  ------------------------------------------------------------ */
  function updateHUD() {
    var st = S.get();
    var cap = S.getSpeedCap();
    var pct = Math.min(100, (st.speed / cap) * 100);
    document.getElementById('hud-speed').textContent = S.fmtNum(st.speed) + ' / ' + S.fmtNum(cap);
    var fill = document.getElementById('hud-cap-fill');
    fill.style.width = pct + '%';
    fill.classList.toggle('maxed', pct >= 99.5);
    document.getElementById('btn-cap-alert').classList.toggle('show', pct >= 99.5);

    document.getElementById('hud-coins').textContent = S.fmtNum(st.coins);
    document.getElementById('hud-levels').textContent = 'Nv.' + st.level + ' · C' + st.raceLevel;
    document.getElementById('hud-rebirths').textContent = 'R' + st.rebirths;

    var mDot = document.getElementById('missions-dot');
    if (mDot) mDot.classList.toggle('show', S.hasClaimableMission());

    var now = Date.now();
    document.getElementById('badge-contact').classList.toggle('show', now < S.getContactBoostEnd());
    document.getElementById('badge-groove').classList.toggle('show', now < S.getGrooveBoostEnd());
    var potEl = document.getElementById('badge-potion');
    if (now < st.potionEndTs) {
      potEl.classList.add('show');
      potEl.textContent = '🧪 POCIÓN ×2 · ' + Math.ceil((st.potionEndTs - now) / 1000) + 's';
    } else {
      potEl.classList.remove('show');
    }

    var objEl = document.getElementById('hud-objective');
    var rec = S.getRecommendedSpeed(st.raceLevel);
    if (mode === 'race' || mode === 'countdown') {
      objEl.textContent = '¡Alterna PASO IZQ / DER y revienta burbujas en tu carril!';
    } else if (mode === 'treadmill') {
      objEl.textContent = 'Toca al compás verde para PERFECT GROOVE (+25%) y +15% Vel';
    } else if (pct >= 99.5 && st.level >= S.getRebirthReqLevel()) {
      objEl.textContent = '¡Límite 100%! Pulsa Renacer para subir tu tope +15%';
    } else if (S.getEffectiveSpeed() >= rec) {
      objEl.textContent = '¡Listo! Cruza el arco LED para correr Carrera Nv. ' + st.raceLevel;
    } else {
      objEl.textContent = 'Entrena en cinta hasta ' + S.fmtNum(rec) + ' Vel (Carrera Nv.' + st.raceLevel + ')';
    }
  }

  /* ------------------------------------------------------------
     6. INPUTS, BACK BUTTON & EVENT WIRING
  ------------------------------------------------------------ */
  function initInputs() {
    fxLayer = document.getElementById('fx-layer');

    // Left Joystick
    var jZone = document.getElementById('joystick-zone');
    var jKnob = document.getElementById('joy-knob');
    var maxR = 36;
    function updateJoy(clientX, clientY) {
      var r = jZone.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var dx = clientX - cx, dy = clientY - cy;
      var dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      joyVec.x = dx / maxR;
      joyVec.y = dy / maxR;
      jKnob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
    }
    jZone.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
      joyPointerId = e.pointerId;
      try { jZone.setPointerCapture(e.pointerId); } catch (err) {}
      updateJoy(e.clientX, e.clientY);
    });
    jZone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== joyPointerId) return;
      updateJoy(e.clientX, e.clientY);
    });
    function resetJoy(e) {
      if (e.pointerId !== joyPointerId) return;
      joyPointerId = null; joyVec.x = 0; joyVec.y = 0;
      jKnob.style.transform = 'translate(-50%, -50%)';
    }
    jZone.addEventListener('pointerup', resetJoy);
    jZone.addEventListener('pointercancel', resetJoy);

    // Free 4-direction right-hand camera swipe + short tap contact boost
    var canvas = document.getElementById('game-canvas');
    canvas.addEventListener('pointerdown', function (e) {
      if (!gameStarted || isAppPaused || isRacePaused || isPortraitBlocked) return;
      if (e.clientX >= window.innerWidth * 0.36 && camPointerId === null) {
        camPointerId = e.pointerId;
        camLastX = e.clientX; camLastY = e.clientY;
        camMoved = false;
      } else if (mode === 'treadmill') {
        triggerContactBoost(true);
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerId !== camPointerId) return;
      var sens = S.get().camSens;
      var dx = e.clientX - camLastX;
      var dy = e.clientY - camLastY;
      if (Math.hypot(dx, dy) > 4) camMoved = true;
      camYawOffset -= dx * 0.0055 * sens;
      camPitch = Math.max(0.08, Math.min(1.18, camPitch + dy * 0.0045 * sens));
      camLastX = e.clientX; camLastY = e.clientY;
    });
    function endCam(e) {
      if (e.pointerId !== camPointerId) return;
      camPointerId = null;
      if (!camMoved && mode === 'treadmill') triggerContactBoost(true);
    }
    canvas.addEventListener('pointerup', endCam);
    canvas.addEventListener('pointercancel', endCam);

    // Keyboard controls
    window.addEventListener('keydown', function (e) {
      keysDown[e.code] = true;
      if (!gameStarted || isAppPaused) return;
      if (e.code === 'Escape') { handleBackAction(); return; }
      if (mode === 'race' && !isRacePaused) {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') registerRaceStep('L');
        if (e.code === 'KeyD' || e.code === 'ArrowRight') registerRaceStep('R');
      } else if (mode === 'treadmill' && e.code === 'Space') {
        e.preventDefault();
        triggerContactBoost(true);
      }
    });
    window.addEventListener('keyup', function (e) { keysDown[e.code] = false; });

    // Toolbar & Gameplay buttons
    bindTap(document.getElementById('btn-open-missions'), function () { openModal('modal-missions'); });
    bindTap(document.getElementById('btn-open-shop'), function () { openModal('modal-shop'); });
    bindTap(document.getElementById('btn-open-wheel'), function () { openModal('modal-wheel'); });
    bindTap(document.getElementById('btn-open-wardrobe'), function () { openModal('modal-wardrobe'); });
    bindTap(document.getElementById('btn-open-rebirth'), function () { openModal('modal-rebirth'); });
    bindTap(document.getElementById('btn-cap-alert'), function () { openModal('modal-rebirth'); });
    bindTap(document.getElementById('btn-open-settings'), function () { openModal('modal-settings'); });
    bindTap(document.getElementById('btn-recenter-cam'), function () {
      camYawOffset = 0; camPitch = 0.34;
      showToast('🎥 Cámara centrada');
    });
    bindTap(document.getElementById('btn-train-tap'), function () { triggerContactBoost(true); });
    bindTap(document.getElementById('btn-exit-treadmill'), exitTreadmill);
    bindTap(document.getElementById('btn-spin-free'), function () { if (S.get().lastDailySpinDate !== S.todayKey()) spinWheel(true); });
    bindTap(document.getElementById('btn-spin-ad'), function () { S.AdMob.showRewarded(function () { spinWheel(false); }, showToast); });
    bindTap(document.getElementById('btn-res-rematch'), startRace);
    bindTap(document.getElementById('btn-res-treadmill'), teleportToBestTreadmill);

    // Race Pause controls
    bindTap(document.getElementById('btn-race-pause'), pauseRace);
    bindTap(document.getElementById('btn-pause-resume'), resumeRace);
    bindTap(document.getElementById('btn-pause-restart'), startRace);
    bindTap(document.getElementById('btn-pause-abort'), abortRaceToArena);

    // Dual Race Pedals (zero-latency pointerdown!)
    var pL = document.getElementById('btn-step-left');
    var pR = document.getElementById('btn-step-right');
    pL.addEventListener('pointerdown', function (e) { e.stopPropagation(); e.preventDefault(); registerRaceStep('L'); });
    pR.addEventListener('pointerdown', function (e) { e.stopPropagation(); e.preventDefault(); registerRaceStep('R'); });

    // Settings buttons
    bindTap(document.getElementById('btn-set-quality'), function () {
      var st = S.get();
      st.quality = st.quality === 'ultra' ? 'fast' : 'ultra';
      E.applyQuality(); S.save(); updateSettingsUI();
    });
    bindTap(document.getElementById('btn-set-battery'), function () {
      var st = S.get();
      st.batterySaver = !st.batterySaver;
      E.applyQuality(); S.save(); updateSettingsUI();
    });
    bindTap(document.getElementById('btn-set-sound'), function () {
      var st = S.get();
      st.sound = !st.sound;
      if (!st.sound) A.suspend(); else A.resume(mode === 'treadmill' || mode === 'race');
      S.save(); updateSettingsUI();
    });
    bindTap(document.getElementById('btn-set-music'), function () {
      var st = S.get();
      st.music = !st.music;
      if (!st.music) A.stopGroove(); else if (mode === 'treadmill' || mode === 'race') A.startGroove();
      S.save(); updateSettingsUI();
    });
    bindTap(document.getElementById('btn-set-haptics'), function () {
      S.get().haptics = !S.get().haptics;
      S.save(); updateSettingsUI();
    });
    document.getElementById('inp-cam-sens').addEventListener('input', function (e) {
      S.get().camSens = parseFloat(e.target.value) || 1.1;
      S.save();
    });
    bindTap(document.getElementById('btn-ump-options'), function () { S.AdMob.openPrivacyOptions(showToast); });
    bindTap(document.getElementById('btn-privacy-link'), function () { window.open(S.PRIVACY_URL, '_blank', 'noopener'); });

    // Custom in-app Reset Confirmation Modal (replaces blocking native confirm())
    bindTap(document.getElementById('btn-reset-save'), function () { openModal('modal-confirm-reset'); });
    bindTap(document.getElementById('btn-confirm-reset-yes'), function () {
      exitTreadmill();
      S.reset();
      E.refreshTreadmillLocks();
      E.applyOutfitToPlayer();
      E.updateArchSign();
      updateSettingsUI();
      updateHUD();
      closeAllModals();
      showToast('Progreso local reiniciado.');
    });

    // Modal close buttons & anti-ghost-click backdrop guard
    var closers = document.querySelectorAll('[data-close-modal]');
    for (var i = 0; i < closers.length; i++) {
      (function (btn) {
        bindTap(btn, function () {
          if (isRacePaused) resumeRace();
          else closeAllModals();
        });
      })(closers[i]);
    }

    var backdrops = document.querySelectorAll('.modal-backdrop');
    for (var j = 0; j < backdrops.length; j++) {
      backdrops[j].addEventListener('pointerdown', function (e) {
        downOnBackdropEl = (e.target === e.currentTarget) ? e.currentTarget : null;
      });
      backdrops[j].addEventListener('pointerup', function (e) {
        if (e.target === e.currentTarget && downOnBackdropEl === e.currentTarget && (Date.now() - lastModalOpenTs > 350)) {
          e.preventDefault();
          if (isRacePaused) resumeRace();
          else closeAllModals();
        }
        downOnBackdropEl = null;
      });
    }
  }

  function handleBackAction() {
    if (getOpenModal()) {
      if (isRacePaused) resumeRace();
      else closeAllModals();
      return;
    }
    if (mode === 'race' || mode === 'countdown') {
      pauseRace();
      return;
    }
    if (mode === 'treadmill') {
      exitTreadmill();
    }
  }

  /* ------------------------------------------------------------
     7. MAIN 3D SIMULATION LOOP
  ------------------------------------------------------------ */
  var animPhase = 0;
  var lastHudTick = 0;

  function updateLoop(dt) {
    var st = S.get();
    var pRig = E.getPlayerRig();
    var rRig = E.getRivalRig();
    var beatPh = A.getBeatPhase();
    E.updateEnvironment(dt, beatPh);

    if (mode === 'arena') {
      var ix = joyVec.x, iy = joyVec.y;
      if (keysDown.KeyA || keysDown.ArrowLeft) ix -= 1;
      if (keysDown.KeyD || keysDown.ArrowRight) ix += 1;
      if (keysDown.KeyW || keysDown.ArrowUp) iy -= 1;
      if (keysDown.KeyS || keysDown.ArrowDown) iy += 1;
      var mag = Math.hypot(ix, iy);
      if (mag > 1) { ix /= mag; iy /= mag; mag = 1; }

      var moveSpeed = 6.5 + Math.min(5.0, (st.speed / Math.max(1, S.getSpeedCap())) * 5.0);
      if (mag > 0.08) {
        var sinY = Math.sin(camYawOffset), cosY = Math.cos(camYawOffset);
        var wx = ix * cosY + iy * sinY;
        var wz = -ix * sinY + iy * cosY;
        pRig.root.position.x += wx * moveSpeed * dt;
        pRig.root.position.z += wz * moveSpeed * dt;
        pRig.root.rotation.y = Math.atan2(wx, wz);

        var rDist = Math.hypot(pRig.root.position.x, pRig.root.position.z - 2);
        if (pRig.root.position.z > -10 && rDist > 19.2) {
          pRig.root.position.x *= 19.2 / rDist;
          pRig.root.position.z = 2 + (pRig.root.position.z - 2) * (19.2 / rDist);
        }
        animPhase += dt * (7.5 + mag * 4.5);
        E.animateWalk(pRig, animPhase, mag);
      } else {
        E.animateWalk(pRig, 0, 0);
      }

      // Check treadmill mount
      var tms = E.getTreadmills();
      for (var i = 0; i < tms.length; i++) {
        var tm = tms[i];
        var d = Math.hypot(pRig.root.position.x - tm.pos.x, pRig.root.position.z - tm.pos.z);
        if (d < 1.95) {
          if (E.isTreadmillUnlocked(tm.data)) {
            mountTreadmill(tm);
            break;
          } else {
            var msg = tm.data.exclusive
              ? '🔒 Cinta Gold Moonwalk: desbloquéala en la Ruleta diaria.'
              : '🔒 Necesitas Renacimiento R' + tm.data.reqRebirth + ' para usar ' + tm.data.name;
            showToast(msg);
            pRig.root.position.x *= 0.85;
            pRig.root.position.z = 2 + (pRig.root.position.z - 2) * 0.85;
          }
        }
      }

      // Check Race Arch entry
      if (pRig.root.position.z < -10.8 && Math.abs(pRig.root.position.x) < 4.8) {
        startRace();
      }

      // Update 3D guidance arrow
      var rec = S.getRecommendedSpeed(st.raceLevel);
      var targetX = 0, targetZ = E.RACE_START_Z;
      if (S.getEffectiveSpeed() < rec) {
        var best = tms[0];
        for (var k = 0; k < tms.length; k++) {
          if (E.isTreadmillUnlocked(tms[k].data) && tms[k].data.rate > best.data.rate) best = tms[k];
        }
        targetX = best.pos.x; targetZ = best.pos.z;
      }
      var arrow = E.getGuideArrow();
      arrow.visible = true;
      arrow.position.set(pRig.root.position.x, 0.34, pRig.root.position.z);
      var angTo = Math.atan2(targetX - pRig.root.position.x, targetZ - pRig.root.position.z);
      arrow.position.x += Math.sin(angTo) * 1.9;
      arrow.position.z += Math.cos(angTo) * 1.9;
      arrow.rotation.set(Math.PI / 2, 0, -angTo);

    } else if (mode === 'treadmill' && activeTreadmill) {
      E.getGuideArrow().visible = false;
      var boost = Date.now() < S.getContactBoostEnd() ? 1.15 : 1.0;
      var groove = Date.now() < S.getGrooveBoostEnd() ? 1.10 : 1.0;
      var pot = S.isPotionActive() ? 2.0 : 1.0;
      var gainPerSec = activeTreadmill.data.rate * S.getItemSpeedMult() * pot * boost * groove;
      var cap = S.getSpeedCap();
      if (st.speed < cap) {
        st.speed = Math.min(cap, st.speed + gainPerSec * dt);
        S.markDirty();
      }
      animPhase += dt * (6.8 * boost * groove * (pot > 1 ? 1.2 : 1));
      E.animateMoonwalk(pRig, animPhase);
      activeTreadmill.beltTex.offset.y -= dt * (1.85 * boost * groove);

      // Update Groove Sync cursor position (smooth triangle wave centered at beat!)
      var cursorEl = document.getElementById('groove-cursor');
      if (cursorEl) {
        var posPct = ((beatPh + 0.5) % 1) * 100;
        cursorEl.style.left = posPct + '%';
      }

    } else if (mode === 'countdown') {
      E.getGuideArrow().visible = false;
      var rem = Math.ceil((raceCountdownEnd - Date.now()) / 1000);
      var numEl = document.getElementById('countdown-num');
      if (rem > 0) {
        numEl.textContent = String(rem);
      } else {
        document.getElementById('countdown-banner').classList.remove('show');
        mode = 'race';
        A.playTone(880, 0.2, 'sine', 0.09);
      }
      E.animateMoonwalk(pRig, performance.now() * 0.005);
      E.animateMoonwalk(rRig, performance.now() * 0.005);

    } else if (mode === 'race') {
      E.getGuideArrow().visible = false;
      var now = Date.now();
      while (raceTapTimes.length && now - raceTapTimes[0] > 1000) raceTapTimes.shift();
      var tps = raceTapTimes.length;
      var targetFactor = Math.min(1.18, tps / 7.8);
      if (tps === 0) raceCadencePower = Math.max(0.06, raceCadencePower - dt * 2.4);
      else raceCadencePower += (targetFactor - raceCadencePower) * Math.min(1, dt * 8.5);
      var altMult = raceAltCombo >= 2 ? 1.10 : 1.0;

      document.getElementById('tacho-txt').textContent = tps.toFixed(1) + ' toques/s';
      document.getElementById('tacho-fill').style.width = Math.min(100, (tps / 8.5) * 100) + '%';
      document.getElementById('alt-bonus-txt').style.opacity = altMult > 1 ? '1' : '0.35';

      var recSpd = S.getRecommendedSpeed(st.raceLevel);
      var playerEff = S.getEffectiveSpeed();
      var baseTrackSpeed = 14.5;
      var luckSurge = Math.random() < S.getLuckChance() * dt * 0.8 ? 1.25 : 1.0;
      var playerAdvance = baseTrackSpeed * (playerEff / recSpd) * Math.max(0.12, raceCadencePower) * altMult * luckSurge;
      playerAdvance = Math.max(1.2, Math.min(34, playerAdvance));

      var rivalProgress = Math.max(0, (E.RACE_START_Z - raceRivalZ) / E.RACE_LEN);
      var rivalMult = 1.02;
      if (rivalProgress > 0.35 && rivalProgress < 0.58) rivalMult = 1.08;
      if (rivalProgress >= 0.65) {
        rivalMult = 1.18;
        var aura = E.getRivalAura();
        if (aura) aura.material.opacity = 0.64 + Math.sin(now * 0.012) * 0.25;
        if (!raceRivalTurboNotified) {
          raceRivalTurboNotified = true;
          document.getElementById('badge-rival').classList.add('show');
          showToast('⚠️ ¡EL REY DEL GROOVE ACTIVA SU TURBO (+18%)!');
          A.playTone(520, 0.18, 'sawtooth', 0.06);
        }
      }
      var rivalAdvance = baseTrackSpeed * rivalMult;

      racePlayerZ -= playerAdvance * dt;
      raceRivalZ -= rivalAdvance * dt;

      pRig.root.position.set(E.PLAYER_LANE_X, 0, racePlayerZ);
      rRig.root.position.set(E.RIVAL_LANE_X, 0, raceRivalZ);

      animPhase += dt * (4 + playerAdvance * 0.48);
      E.animateMoonwalk(pRig, animPhase);
      E.animateMoonwalk(rRig, animPhase * 1.05);

      // Pooled Player-Lane Bubbles (+15% Vel for 2s)
      var bubbles = E.getBubbles();
      for (var b = 0; b < bubbles.length; b++) {
        var bub = bubbles[b];
        if (bub.active && !bub.taken) {
          bub.mesh.position.y = 1.08 + Math.sin(now * 0.005 + b) * 0.18;
          if (Math.abs(racePlayerZ - bub.z) < 1.35) {
            bub.taken = true;
            bub.mesh.visible = false;
            S.setContactBoostEnd(now + 2000);
            if (S.addMissionProgress('bubbles', 1)) showToast('🎯 ¡Misión diaria lista para reclamar!');
            E.spawnSparks(pRig.root.position, 6);
            spawnFloatText('🫧 BURBUJA +15% VEL!', '#38bdf8', 50, 38);
            A.playTone(740, 0.1, 'sine', 0.07);
            A.haptic(18);
          }
        }
      }

      var pPct = Math.max(0, Math.min(100, ((E.RACE_START_Z - racePlayerZ) / E.RACE_LEN) * 100));
      var rPct = Math.max(0, Math.min(100, ((E.RACE_START_Z - raceRivalZ) / E.RACE_LEN) * 100));
      document.getElementById('race-fill-p').style.width = pPct + '%';
      document.getElementById('race-mark-p').style.left = pPct + '%';
      document.getElementById('race-mark-r').style.left = rPct + '%';
      var gap = (raceRivalZ - racePlayerZ);
      document.getElementById('race-gap-hud').textContent = (gap >= 0 ? 'Vas delante +' : 'Rival delante ') + Math.abs(gap).toFixed(1) + ' m';

      if (racePlayerZ <= E.RACE_FINISH_Z) { finishRace(true); return; }
      if (raceRivalZ <= E.RACE_FINISH_Z) { finishRace(false); return; }
    }

    // 4-Direction Free Orbit Camera
    var dist = mode === 'treadmill' ? 5.6 : (mode === 'race' ? 7.6 : 8.8);
    var baseYaw = (mode === 'race' || mode === 'countdown') ? 0 : (mode === 'treadmill' ? pRig.root.rotation.y : 0);
    var yaw = baseYaw + camYawOffset;
    var horiz = Math.cos(camPitch) * dist;
    var camY = Math.max(1.4, pRig.root.position.y + 1.55 + Math.sin(camPitch) * dist);
    var camX = pRig.root.position.x + Math.sin(yaw) * horiz;
    var camZ = pRig.root.position.z + Math.cos(yaw) * horiz;

    var cam = E.getCamera();
    cam.position.lerp(E.getTempVec3().set(camX, camY, camZ), Math.min(1, dt * 8.5));
    cam.lookAt(pRig.root.position.x, pRig.root.position.y + 1.35, pRig.root.position.z);

    var perfNow = performance.now();
    if (perfNow - lastHudTick > 200) {
      lastHudTick = perfNow;
      updateHUD();
      updateWheelUI();
      if (S.isDirty()) S.save();
    }
  }

  function animate() {
    if (isAppPaused) { rafId = null; return; }
    rafId = requestAnimationFrame(animate);
    var clk = E.getClock();
    var dt = Math.min(0.05, clk ? clk.getDelta() : 0.016);
    if (gameStarted && !isPortraitBlocked && !isRacePaused) {
      updateLoop(dt);
    }
    E.render();
  }

  function startMainLoop() {
    if (rafId !== null || isAppPaused) return;
    if (E.getClock()) E.getClock().getDelta();
    rafId = requestAnimationFrame(animate);
  }

  function stopMainLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  /* ------------------------------------------------------------
     8. MEMORY P90 LIFECYCLE, ORIENTATION & BOOTSTRAP
  ------------------------------------------------------------ */
  function handleBackgroundPause() {
    if (isAppPaused) return;
    isAppPaused = true;
    document.body.classList.add('app-paused');
    stopMainLoop();
    A.suspend();
    if (fxLayer) fxLayer.innerHTML = '';
    if (S.isDirty()) S.save();
    S.AdMob.pauseBanner();
    E.trimMemory();
  }

  function handleForegroundResume() {
    if (!isAppPaused) return;
    isAppPaused = false;
    document.body.classList.remove('app-paused');
    A.resume((mode === 'treadmill' || mode === 'race') && !isRacePaused);
    S.AdMob.resumeBanner();
    onResize();
    startMainLoop();
  }

  function handleTrimMemory() {
    if (fxLayer) fxLayer.innerHTML = '';
    E.trimMemory();
  }

  global.__onNativePause = handleBackgroundPause;
  global.__onNativeResume = handleForegroundResume;
  global.__onNativeTrimMemory = handleTrimMemory;

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') handleBackgroundPause();
    else handleForegroundResume();
  });
  window.addEventListener('pagehide', handleBackgroundPause);
  window.addEventListener('freeze', handleBackgroundPause);
  window.addEventListener('pageshow', handleForegroundResume);
  window.addEventListener('beforeunload', function () {
    handleBackgroundPause();
    E.disposeAll();
  });

  // Capacitor Native Lifecycle + Hardware Back Button
  try {
    if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.App) {
      var capApp = global.Capacitor.Plugins.App;
      capApp.addListener('appStateChange', function (st) {
        if (st && st.isActive === false) handleBackgroundPause();
        else handleForegroundResume();
      });
      capApp.addListener('backButton', function () {
        if (getOpenModal() || mode !== 'arena') {
          handleBackAction();
        } else {
          capApp.minimizeApp ? capApp.minimizeApp() : capApp.exitApp();
        }
      });
    }
  } catch (e) {}

  function onResize() {
    var vv = global.visualViewport;
    var w = Math.max(1, Math.round(vv ? vv.width : window.innerWidth));
    var h = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
    isPortraitBlocked = h > w * 1.02;
    document.getElementById('portrait-warning').classList.toggle('show', isPortraitBlocked);
    E.resize(w, h);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', function () { setTimeout(onResize, 120); });
  if (global.visualViewport) global.visualViewport.addEventListener('resize', onResize);

  global.startGame = function () {
    var ss = document.getElementById('start-screen');
    if (ss) ss.classList.add('hidden');
    if (!sceneReady) { pendingStart = true; return; }
    gameStarted = true;
    A.ensure();
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(function () {});
      }
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(function () {});
      }
    } catch (e) {}
    S.AdMob.init();
    updateHUD();
    updateWheelUI();
    onResize();
    startMainLoop();
  };

  global.__bootMoonwalk = function () {
    if (sceneReady) return;
    try {
      initInputs();
      E.init(document.getElementById('game-canvas'));
      document.body.classList.toggle('battery-saver', !!S.get().batterySaver);
      onResize();
      sceneReady = true;
      updateHUD();
      updateWheelUI();
      if (pendingStart) global.startGame();
      startMainLoop();
    } catch (err) {
      var eb = document.getElementById('error-banner');
      var em = document.getElementById('error-msg');
      if (em) em.textContent = String(err && err.message ? err.message : err);
      if (eb) eb.classList.add('show');
    }
  };

  if (global.__threeReady) global.__bootMoonwalk();

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})(window);
