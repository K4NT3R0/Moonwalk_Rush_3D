/* ==========================================================================
   MOONWALK RUSH 3D v2.0 — STATE, ECONOMY, DAILY MISSIONS & ADMOB/UMP BRIDGE
========================================================================== */
(function (global) {
  'use strict';

  var SAVE_KEY = 'moonwalk_rush_arena_master_v2';
  var LEGACY_KEYS = ['moonwalk_rush_studio_gp_v1', 'moonwalk_rush_studio_pro_v6'];
  var BASE_SPEED_CAP = 1500;
  var PRIVACY_URL = 'https://k4nt3r0.github.io/privacidad-moonwalkrush3d.html';

  var TREADMILLS = [
    { id: 0, name: 'Cinta 1 · Neon Base',     short: 'CINTA 1', rate: 4,   reqRebirth: 0, exclusive: false, color: 0x38bdf8, hex: '#38bdf8' },
    { id: 1, name: 'Cinta 2 · Pulso Azul',    short: 'CINTA 2', rate: 14,  reqRebirth: 1, exclusive: false, color: 0x3b82f6, hex: '#3b82f6' },
    { id: 2, name: 'Cinta 3 · Fucsia Stage',  short: 'CINTA 3', rate: 38,  reqRebirth: 2, exclusive: false, color: 0xec4899, hex: '#ec4899' },
    { id: 3, name: 'Cinta 4 · Voltio Morado', short: 'CINTA 4', rate: 95,  reqRebirth: 3, exclusive: false, color: 0xa855f7, hex: '#a855f7' },
    { id: 4, name: 'Cinta 5 · Prisma Titan',  short: 'CINTA 5', rate: 220, reqRebirth: 4, exclusive: false, color: 0x10b981, hex: '#10b981' },
    { id: 5, name: 'Gold Moonwalk Exclusiva', short: 'GOLD VIP', rate: 350, reqRebirth: 0, exclusive: true,  color: 0xfbbf24, hex: '#fbbf24' }
  ];

  var SHOP_ITEMS = [
    { id: 'gloves',    name: 'Guante Estelar',      desc: '+18% velocidad en cintas y carreras',     cost: 120,  type: 'speed',  bonus: 0.18 },
    { id: 'loafers',   name: 'Mocasines Pro Glide', desc: '+28% velocidad y mejor tracción',         cost: 420,  type: 'speed',  bonus: 0.28 },
    { id: 'hat',       name: 'Sombrero Aero',       desc: '+45% velocidad global permanente',        cost: 1250, type: 'speed',  bonus: 0.45 },
    { id: 'charm',     name: 'Amuleto del Compás',  desc: '+18% probabilidad de Impulso de Suerte',  cost: 220,  type: 'luck',   bonus: 0.18 },
    { id: 'spotlight', name: 'Foco de la Fortuna',  desc: '+30% suerte y potencia de burbujas',      cost: 780,  type: 'luck',   bonus: 0.30 },
    { id: 'potion',    name: 'Poción Velocidad ×2', desc: 'Duplica tu velocidad 45 s (acumulable)',  cost: 160,  type: 'potion', bonus: 45 }
  ];

  var OUTFITS = [
    { id: 'classic', name: 'Gala Nocturna',   desc: 'Chaqueta obsidiana brillante y sombrero clásico', cost: 0,    jacket: 0x111827, pants: 0x0f172a, accent: 0x38bdf8, hat: 0x0f172a },
    { id: 'crimson', name: 'Noche Roja',      desc: 'Chaqueta carmesí escénica con ribete dorado',     cost: 250,  jacket: 0xb91c1c, pants: 0x111827, accent: 0xfbbf24, hat: 0x111827 },
    { id: 'white',   name: 'Traje Blanco',    desc: 'Elegancia marfil de estudio con cinta cian neón', cost: 550,  jacket: 0xf1f5f9, pants: 0xe2e8f0, accent: 0x38bdf8, hat: 0xf8fafc },
    { id: 'urban',   name: 'Rebelde Urbano',  desc: 'Cuero grafito con destellos fucsia de escenario', cost: 950,  jacket: 0x1e293b, pants: 0x090d1f, accent: 0xec4899, hat: 0x1e293b },
    { id: 'gold',    name: 'Leyenda Dorada',  desc: 'Armadura escénica metálica dorada de alto brillo',cost: 1800, jacket: 0xd97706, pants: 0x111827, accent: 0xfef08a, hat: 0xb45309 },
    { id: 'tour',    name: 'Gira Eterna',     desc: 'Traje holográfico cian, índigo y oro prismático', cost: 3200, jacket: 0x0ea5e9, pants: 0x1e1b4b, accent: 0xfbbf24, hat: 0x0284c7 }
  ];

  var WHEEL_SLICES = [
    { label: '150 JC',     color: '#1d4ed8', type: 'coins',          val: 150 },
    { label: 'Poción ×2',  color: '#9333ea', type: 'potion',         val: 45 },
    { label: '350 JC',     color: '#0284c7', type: 'coins',          val: 350 },
    { label: 'GOLD CINTA', color: '#d97706', type: 'gold_treadmill', val: 1 },
    { label: '220 JC',     color: '#db2777', type: 'coins',          val: 220 },
    { label: 'Poción ×2',  color: '#7c3aed', type: 'potion',         val: 60 },
    { label: '600 JC',     color: '#059669', type: 'coins',          val: 600 },
    { label: '100 JC',     color: '#334155', type: 'coins',          val: 100 }
  ];

  var MISSION_TEMPLATES = [
    { key: 'taps',    title: 'Contacto Eléctrico',    desc: 'Consigue {goal} toques de Contacto +15% en cintas', goals: [20, 35, 50], rewards: [90, 140, 210] },
    { key: 'groove',  title: 'Sincronía Perfecta',    desc: 'Acierta {goal} toques PERFECT GROOVE al compás',    goals: [6, 12, 18],  rewards: [120, 190, 280] },
    { key: 'bubbles', title: 'Cazador de Burbujas',   desc: 'Revienta {goal} burbujas en tu carril de carrera',  goals: [5, 10, 16],  rewards: [110, 175, 250] },
    { key: 'wins',    title: 'Desafío al Rey',        desc: 'Vence al Rey del Groove en {goal} carrera(s)',      goals: [1, 2, 3],    rewards: [160, 280, 420] },
    { key: 'steps',   title: 'Cadencia Imparable',    desc: 'Pulsa los pedales de carrera {goal} veces',         goals: [40, 80, 130],rewards: [100, 165, 240] }
  ];

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // Deterministic PRNG (Mulberry32) for offline Daily Missions
  function mulberry32(seed) {
    return function () {
      var t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateDailyMissions(dateStr) {
    var numSeed = parseInt(dateStr.replace(/-/g, ''), 10) || 20261230;
    var rng = mulberry32(numSeed);
    var pool = MISSION_TEMPLATES.slice();
    var out = [];
    for (var i = 0; i < 3 && pool.length; i++) {
      var pick = Math.floor(rng() * pool.length);
      var tpl = pool.splice(pick, 1)[0];
      var tier = Math.floor(rng() * tpl.goals.length);
      var goal = tpl.goals[tier];
      out.push({
        id: dateStr + '_' + tpl.key,
        key: tpl.key,
        title: tpl.title,
        desc: tpl.desc.replace('{goal}', String(goal)),
        goal: goal,
        progress: 0,
        reward: tpl.rewards[tier],
        claimed: false
      });
    }
    return out;
  }

  function getSpeedCapForRebirths(r) {
    return Math.round(BASE_SPEED_CAP * Math.pow(1.15, Math.max(0, r)));
  }

  function defaultState() {
    var tk = todayKey();
    return {
      speed: 10,
      coins: 0,
      level: 1,
      levelTapXp: 0,
      raceLevel: 1,
      rebirths: 0,
      ownedItems: [],
      ownedOutfits: ['classic'],
      equippedOutfit: 'classic',
      hasGoldTreadmill: false,
      potionEndTs: 0,
      lastDailySpinDate: '',
      missionsDate: tk,
      missions: generateDailyMissions(tk),
      quality: 'ultra',
      batterySaver: false,
      sound: true,
      music: true,
      haptics: true,
      camSens: 1.1
    };
  }

  function loadState() {
    var def = defaultState();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        for (var i = 0; i < LEGACY_KEYS.length; i++) {
          var leg = localStorage.getItem(LEGACY_KEYS[i]);
          if (leg) { raw = leg; break; }
        }
      }
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      var s = Object.assign({}, def, parsed);
      if (!Number.isFinite(s.speed) || s.speed < 10) s.speed = 10;
      if (!Number.isFinite(s.coins) || s.coins < 0) s.coins = 0;
      if (!Number.isFinite(s.level) || s.level < 1) s.level = 1;
      if (!Number.isFinite(s.levelTapXp) || s.levelTapXp < 0) s.levelTapXp = 0;
      if (!Number.isFinite(s.raceLevel) || s.raceLevel < 1) s.raceLevel = 1;
      if (!Number.isFinite(s.rebirths) || s.rebirths < 0) s.rebirths = 0;
      if (!Array.isArray(s.ownedItems)) s.ownedItems = [];
      if (!Array.isArray(s.ownedOutfits) || !s.ownedOutfits.length) s.ownedOutfits = ['classic'];
      if (!Number.isFinite(s.camSens) || s.camSens < 0.5 || s.camSens > 2.2) s.camSens = 1.1;
      s.speed = Math.min(s.speed, getSpeedCapForRebirths(s.rebirths));
      var tk = todayKey();
      if (s.missionsDate !== tk || !Array.isArray(s.missions) || s.missions.length !== 3) {
        s.missionsDate = tk;
        s.missions = generateDailyMissions(tk);
      }
      return s;
    } catch (e) {
      return def;
    }
  }

  var state = loadState();
  var dirty = false;
  var contactBoostEnd = 0;
  var grooveBoostEnd = 0;

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      dirty = false;
    } catch (e) {}
  }

  function resetState() {
    state = defaultState();
    saveState();
    return state;
  }

  function getSpeedCap() { return getSpeedCapForRebirths(state.rebirths); }

  function getRecommendedSpeed(raceLvl) {
    var table = [0, 135, 250, 410, 610, 830, 1080, 1450, 1920, 2480, 3150, 3920, 4800];
    if (raceLvl < table.length) return table[raceLvl];
    return Math.round(4800 * Math.pow(1.22, raceLvl - 12));
  }

  function getRaceRewardCoins(raceLvl) {
    return Math.round(95 + raceLvl * 65 + Math.pow(raceLvl, 1.55) * 18);
  }

  function getRebirthReqLevel() {
    return 4 + state.rebirths * 4;
  }

  function getItemSpeedMult() {
    var m = 1;
    for (var i = 0; i < SHOP_ITEMS.length; i++) {
      if (SHOP_ITEMS[i].type === 'speed' && state.ownedItems.indexOf(SHOP_ITEMS[i].id) !== -1) {
        m += SHOP_ITEMS[i].bonus;
      }
    }
    return m;
  }

  function getLuckChance() {
    var c = 0.08;
    for (var i = 0; i < SHOP_ITEMS.length; i++) {
      if (SHOP_ITEMS[i].type === 'luck' && state.ownedItems.indexOf(SHOP_ITEMS[i].id) !== -1) {
        c += SHOP_ITEMS[i].bonus;
      }
    }
    return Math.min(0.65, c);
  }

  function isPotionActive() { return Date.now() < state.potionEndTs; }

  function getEffectiveSpeed() {
    var eff = state.speed * getItemSpeedMult();
    if (isPotionActive()) eff *= 2.0;
    if (Date.now() < contactBoostEnd) eff *= 1.15;
    if (Date.now() < grooveBoostEnd) eff *= 1.10;
    return eff;
  }

  function addMissionProgress(key, amount) {
    var tk = todayKey();
    if (state.missionsDate !== tk) {
      state.missionsDate = tk;
      state.missions = generateDailyMissions(tk);
    }
    var unlockedNew = false;
    for (var i = 0; i < state.missions.length; i++) {
      var m = state.missions[i];
      if (m.key === key && !m.claimed && m.progress < m.goal) {
        m.progress = Math.min(m.goal, m.progress + (amount || 1));
        dirty = true;
        if (m.progress >= m.goal) unlockedNew = true;
      }
    }
    return unlockedNew;
  }

  function hasClaimableMission() {
    for (var i = 0; i < state.missions.length; i++) {
      var m = state.missions[i];
      if (!m.claimed && m.progress >= m.goal) return true;
    }
    return false;
  }

  function fmtNum(n) { return Math.floor(n).toLocaleString('es-ES'); }

  // AdMob 6 + Google UMP Bridge (Blindaje Anti-Trafico No Valido)
  // Por defecto SIEMPRE IDs oficiales de prueba de Google y isTesting: true.
  // Solo el workflow inyecta IDs reales en el .aab de Google Play (NUNCA en el APK de pruebas).
  var TEST_ADMOB_DEFAULTS = {
    bannerId: 'ca-app-pub-3940256099942544/6300978111',
    interstitialId: 'ca-app-pub-3940256099942544/1033173712',
    rewardedId: 'ca-app-pub-3940256099942544/5224354917',
    isTesting: true,
    testingDevices: []
  };

  var APP_START_TS = Date.now();
  var INTERSTITIAL_COOLDOWN_MS = 240000; // Minimo 4 minutos entre intersticiales
  var STARTUP_GRACE_MS = 90000;          // Nunca mostrar intersticial en los primeros 90 s
  var BANNER_EXTRA_GAP_PX = 16;          // Respiro extra para evitar clics accidentales

  var AdMobManager = {
    initialized: false,
    bannerLoaded: false,
    bannerVisible: false,
    interstitialInFlight: false,
    lastInterstitialTs: 0,
    plugin: null,

    getConfig: function () {
      var raw = global.MOONWALK_ADMOB_CONFIG;
      if (!raw || typeof raw !== 'object') return TEST_ADMOB_DEFAULTS;
      return {
        bannerId: (raw.bannerId && raw.bannerId.indexOf('/') !== -1) ? raw.bannerId : TEST_ADMOB_DEFAULTS.bannerId,
        interstitialId: (raw.interstitialId && raw.interstitialId.indexOf('/') !== -1) ? raw.interstitialId : TEST_ADMOB_DEFAULTS.interstitialId,
        rewardedId: (raw.rewardedId && raw.rewardedId.indexOf('/') !== -1) ? raw.rewardedId : TEST_ADMOB_DEFAULTS.rewardedId,
        isTesting: raw.isTesting !== false,
        testingDevices: Array.isArray(raw.testingDevices) ? raw.testingDevices : []
      };
    },

    setBannerGap: function (hPx) {
      var px = hPx > 0 ? Math.round(hPx + BANNER_EXTRA_GAP_PX) : 0;
      document.documentElement.style.setProperty('--ad-banner-h', px + 'px');
      document.body.classList.toggle('ad-banner-active', px > 0);
    },

    init: async function () {
      if (this.initialized) return;
      this.initialized = true;
      try {
        var cap = global.Capacitor;
        if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
        var admob = cap.Plugins && cap.Plugins.AdMob;
        if (!admob) return;
        this.plugin = admob;
        var cfg = this.getConfig();

        // 1. Solicitar consentimiento UMP (EEE/UK) ANTES de inicializar AdMob
        try {
          if (typeof admob.requestConsentInfo === 'function') {
            var info = await admob.requestConsentInfo({ debugGeography: 0 });
            if (info && info.isConsentFormAvailable && info.status === 'REQUIRED') {
              await admob.showConsentForm();
            }
          }
        } catch (umpErr) {}

        // 2. Inicializar SDK respetando el modo test/produccion y testingDevices
        await admob.initialize({
          initializeForTesting: Boolean(cfg.isTesting),
          testingDevices: cfg.testingDevices
        });

        var self = this;
        if (typeof admob.addListener === 'function') {
          admob.addListener('bannerAdLoaded', function () {
            self.bannerVisible = true;
            self.setBannerGap(58);
          });
          admob.addListener('bannerAdSizeChanged', function (info) {
            var h = (info && info.height > 0) ? info.height : 0;
            if (h > 0) {
              self.bannerVisible = true;
              self.setBannerGap(h);
            } else {
              self.bannerVisible = false;
              self.setBannerGap(0);
            }
          });
          admob.addListener('bannerAdFailedToLoad', function () {
            self.bannerVisible = false;
            self.setBannerGap(0);
          });
          admob.addListener('interstitialAdDismissed', function () {
            self.interstitialInFlight = false;
            self.lastInterstitialTs = Date.now();
          });
          admob.addListener('interstitialAdFailedToLoad', function () {
            self.interstitialInFlight = false;
          });
        }

        this.showBannerOnce();
      } catch (e) {}
    },

    // Carga unica del banner por sesion (sin recargas repetidas al girar pantalla o volver de 2o plano)
    showBannerOnce: async function () {
      if (!this.plugin || this.bannerLoaded) return;
      var cfg = this.getConfig();
      if (!cfg.bannerId) return;
      this.bannerLoaded = true;
      try {
        await this.plugin.showBanner({
          adId: cfg.bannerId,
          adSize: 'ADAPTIVE_BANNER',
          position: 'TOP_CENTER',
          margin: 0,
          isTesting: Boolean(cfg.isTesting)
        });
        this.bannerVisible = true;
        this.setBannerGap(58);
      } catch (e) {
        this.bannerVisible = false;
        this.setBannerGap(0);
      }
    },

    pauseBanner: async function () {
      if (!this.plugin || !this.bannerVisible) return;
      try { await this.plugin.hideBanner(); } catch (e) {}
    },

    resumeBanner: async function () {
      if (!this.plugin || !this.bannerVisible) return;
      try { await this.plugin.resumeBanner(); } catch (e) {}
    },

    maybeShowInterstitial: async function () {
      if (!this.plugin || this.interstitialInFlight) return;
      var cfg = this.getConfig();
      if (!cfg.interstitialId) return;
      if (state.raceLevel < 2) return;
      var now = Date.now();
      if (now - APP_START_TS < STARTUP_GRACE_MS) return;
      if (this.lastInterstitialTs > 0 && (now - this.lastInterstitialTs < INTERSTITIAL_COOLDOWN_MS)) return;
      this.interstitialInFlight = true;
      try {
        this.lastInterstitialTs = now;
        await this.plugin.prepareInterstitial({
          adId: cfg.interstitialId,
          isTesting: Boolean(cfg.isTesting)
        });
        await this.plugin.showInterstitial();
      } catch (e) {
      } finally {
        this.interstitialInFlight = false;
      }
    },

    showRewarded: async function (onReward, onToast) {
      var cfg = this.getConfig();
      if (!this.plugin || !cfg.rewardedId) {
        if (onToast) onToast('Anuncio bonificado disponible en la app Android con AdMob activo.');
        return;
      }
      try {
        await this.plugin.prepareRewardVideoAd({
          adId: cfg.rewardedId,
          isTesting: Boolean(cfg.isTesting)
        });
        var reward = await this.plugin.showRewardVideoAd();
        if (reward && onReward) onReward();
      } catch (e) {
        if (onToast) onToast('No hay anuncio disponible ahora mismo. Inténtalo más tarde.');
      }
    },

    openPrivacyOptions: async function (onToast) {
      if (this.plugin && typeof this.plugin.showPrivacyOptionsForm === 'function') {
        try { await this.plugin.showPrivacyOptionsForm(); return; } catch (e) {}
      }
      if (this.plugin && typeof this.plugin.showConsentForm === 'function') {
        try { await this.plugin.showConsentForm(); return; } catch (e) {}
      }
      if (onToast) onToast('Las opciones de consentimiento UMP están activas en Android (EEE/UK).');
    }
  };

  global.MWState = {
    PRIVACY_URL: PRIVACY_URL,
    TREADMILLS: TREADMILLS,
    SHOP_ITEMS: SHOP_ITEMS,
    OUTFITS: OUTFITS,
    WHEEL_SLICES: WHEEL_SLICES,
    get: function () { return state; },
    markDirty: function () { dirty = true; },
    isDirty: function () { return dirty; },
    save: saveState,
    reset: resetState,
    todayKey: todayKey,
    getSpeedCap: getSpeedCap,
    getSpeedCapForRebirths: getSpeedCapForRebirths,
    getRecommendedSpeed: getRecommendedSpeed,
    getRaceRewardCoins: getRaceRewardCoins,
    getRebirthReqLevel: getRebirthReqLevel,
    getItemSpeedMult: getItemSpeedMult,
    getLuckChance: getLuckChance,
    isPotionActive: isPotionActive,
    getEffectiveSpeed: getEffectiveSpeed,
    getContactBoostEnd: function () { return contactBoostEnd; },
    setContactBoostEnd: function (ts) { contactBoostEnd = ts; },
    getGrooveBoostEnd: function () { return grooveBoostEnd; },
    setGrooveBoostEnd: function (ts) { grooveBoostEnd = ts; },
    addMissionProgress: addMissionProgress,
    hasClaimableMission: hasClaimableMission,
    fmtNum: fmtNum,
    AdMob: AdMobManager
  };
})(window);
