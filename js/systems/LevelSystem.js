/**
 * LevelSystem for Phase 02+.
 * Implements Level 1 Test Section ("Frostbite Outpost") with ground segments, gaps,
 * elevated snow/ice platforms, obstacles, collectible ice crystals, and the outpost endpoint.
 * Preserves the 5-level manifest for Phases 03-20.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class LevelSystem {
    constructor() {
      this.name = 'LevelSystem';
      this.implemented = true;
      this.context = null;
      this.levels = FrozenExpedition.Config.LEVEL_MANIFEST;
      this.activeLevelIndex = 0;
      this.levelData = null;
      this.crystals = [];
      this.pickups = [];
      this.healthPickups = [];
      this.checkpoints = [];
      this.activeCheckpointId = null;
      this.shelters = [];
      this.nearShelterId = null;
      this.pickupAnimations = [];
      this.patrols = [];
      this.spikes = [];
      this.fallingIcicles = [];
      this.windZones = [];
      this.coldZones = [];
      this.switches = [];
      this.gates = [];
      this.sparkleParticles = [];
      this.endpointReached = false;
      this.animTime = 0;
    }

    init(context) {
      this.context = context;
      this.loadLevel(0);
    }

    getLevelManifest() {
      return this.levels;
    }

    getCurrentLevelInfo() {
      return this.levels[this.activeLevelIndex] || this.levels[0];
    }

    getNextLevelInfo() {
      return this.hasNextLevel() ? this.levels[this.activeLevelIndex + 1] : null;
    }

    hasNextLevel() {
      return this.activeLevelIndex + 1 < this.levels.length;
    }

    isFinalLevel() {
      return !this.hasNextLevel();
    }

    getLevelWidth() {
      return this.levelData ? this.levelData.width : 3600;
    }

    getSpawnPoint() {
      return this.levelData ? this.levelData.spawn : { x: 110, y: 500 };
    }

    getActiveCheckpoint() {
      if (!this.activeCheckpointId) return null;
      return this.checkpoints.find((cp) => cp.id === this.activeCheckpointId) || null;
    }

    hasActiveCheckpoint() {
      return Boolean(this.getActiveCheckpoint());
    }

    getActiveRespawnPoint() {
      const cp = this.getActiveCheckpoint();
      if (cp) {
        return { x: cp.spawnX, y: cp.spawnY, checkpointId: cp.id };
      }
      return this.getSpawnPoint();
    }

    getNearShelter() {
      if (!this.nearShelterId) return null;
      return this.shelters.find((s) => s.id === this.nearShelterId) || null;
    }

    getActiveShelter(player = null) {
      const p =
        player ||
        (this.context && this.context.systemRegistry && this.context.systemRegistry.get('PlayerSystem')
          ? this.context.systemRegistry.get('PlayerSystem').player
          : null);
      if (!p || !p.inShelter || !p.activeShelterId) return null;
      return this.shelters.find((s) => s.id === p.activeShelterId) || null;
    }

    enterShelter(shelter, player) {
      if (!shelter || !player || player.isDead) return false;
      const { EVENTS } = FrozenExpedition.Config;
      for (const s of this.shelters) {
        s.occupied = s.id === shelter.id;
      }
      player.inShelter = true;
      player.activeShelterId = shelter.id;
      player.shelterLockTimer = 0.18;
      player.x = Math.round(shelter.x - player.width * 0.5);
      player.y = shelter.y - player.height;
      player.vx = 0;
      player.vy = 0;
      player.windForceX = 0;
      player.inWindZone = false;
      player.inColdZone = false;
      this._spawnSparkles(shelter.x, shelter.y - shelter.height * 0.45, 'rgba(255, 222, 148,');
      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.SHELTER_ENTERED, {
          shelterId: shelter.id,
          type: shelter.type,
          label: shelter.label,
          fuel: shelter.fuel,
          maxFuel: shelter.maxFuel,
          healthPoolRemaining: shelter.healthPoolRemaining
        });
      }
      return true;
    }

    exitShelter(player) {
      if (!player || !player.inShelter) return false;
      const { EVENTS } = FrozenExpedition.Config;
      const prevId = player.activeShelterId;
      for (const s of this.shelters) {
        s.occupied = false;
      }
      player.inShelter = false;
      player.activeShelterId = null;
      player.shelterLockTimer = 0;
      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.SHELTER_EXITED, { shelterId: prevId });
      }
      return true;
    }

    toggleShelterForPlayer() {
      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      const p = playerSystem ? playerSystem.player : null;
      if (!p || p.isDead) return false;
      if (p.inShelter) {
        return this.exitShelter(p);
      }
      const near = this.getNearShelter();
      if (near) {
        return this.enterShelter(near, p);
      }
      return false;
    }

    stokeActiveOrNearShelter() {
      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      const inventorySystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('InventorySystem')
          : null;
      const p = playerSystem ? playerSystem.player : null;
      if (!p || p.isDead || !inventorySystem) return false;

      const target = this.getActiveShelter(p) || this.getNearShelter();
      if (!target || target.fuel >= target.maxFuel) return false;
      if (inventorySystem.getCount('wood') <= 0) return false;

      inventorySystem.items.wood -= 1;
      inventorySystem._syncState();
      const { EVENTS } = FrozenExpedition.Config;
      target.fuel = Math.min(target.maxFuel, target.fuel + (target.stokeFuelGain || 45));
      this._spawnSparkles(target.x, target.y - target.height * 0.6, 'rgba(255, 198, 110,');

      if (this.context && this.context.eventBus) {
        const counts = inventorySystem.getAllCounts();
        this.context.eventBus.emit(EVENTS.ITEM_USED, {
          type: 'wood',
          remaining: counts.wood,
          counts
        });
        this.context.eventBus.emit(EVENTS.INVENTORY_UPDATED, counts);
        this.context.eventBus.emit(EVENTS.SHELTER_STOKED, {
          shelterId: target.id,
          fuel: target.fuel,
          maxFuel: target.maxFuel
        });
      }
      return true;
    }

    getTotalCrystals() {
      return this.crystals.length;
    }

    getCollectedCrystals() {
      let count = 0;
      for (const crystal of this.crystals) {
        if (crystal.collected) count += 1;
      }
      return count;
    }

    loadLevel(index) {
      if (index < 0 || index >= this.levels.length) {
        return false;
      }

      const { EVENTS, SURVIVAL_CONFIG, PLAYER_CONFIG, SHELTER_TYPES } = FrozenExpedition.Config;
      this.activeLevelIndex = index;
      this.levelData = this._buildLevelData(index);
      this.activeCheckpointId = null;
      this.nearShelterId = null;
      this.shelters = (this.levelData.shelters || []).map((sh, idx) => {
        const type = sh.type && SHELTER_TYPES[sh.type] ? sh.type : 'timber_cabin';
        const cfg = SHELTER_TYPES[type];
        const maxFuel = sh.maxFuel || cfg.maxFuel;
        const fuel = sh.fuel !== undefined ? sh.fuel : cfg.defaultFuel;
        const maxHealthHeal = sh.maxHealthHeal !== undefined ? sh.maxHealthHeal : cfg.maxHealthHeal;
        return {
          id: sh.id || `l${this.levelData.id}_sh${idx + 1}`,
          type,
          label: cfg.label,
          x: sh.x,
          y: sh.y,
          width: cfg.width,
          height: cfg.height,
          fuel,
          maxFuel,
          fuelBurnPerSec: cfg.fuelBurnPerSec,
          warmthRate: cfg.warmthRate,
          healthRate: cfg.healthRate,
          healthPoolRemaining: maxHealthHeal,
          maxHealthHeal,
          stokeFuelGain: cfg.stokeFuelGain,
          smokeTimer: 0,
          occupied: false
        };
      });
      this.checkpoints = (this.levelData.checkpoints || []).map((cp, idx) => ({
        id: cp.id || `l${this.levelData.id}_cp${idx + 1}`,
        x: cp.x,
        y: cp.y,
        width: 38,
        height: 70,
        spawnX: Math.max(0, Math.round(cp.x - PLAYER_CONFIG.WIDTH * 0.5)),
        spawnY: cp.y - PLAYER_CONFIG.HEIGHT,
        activated: false,
        activateAnim: 0,
        pulsePhase: idx * 0.85
      }));
      this.crystals = this.levelData.crystals.map((c, idx) => ({
        id: idx + 1,
        x: c.x,
        y: c.y,
        radius: 14,
        collected: false,
        phase: idx * 0.65
      }));
      this.pickups = this.levelData.pickups.map((item, idx) => ({
        id: idx + 1,
        type: item.type,
        x: item.x,
        y: item.y,
        radius: 15,
        collected: false,
        phase: idx * 0.8 + 0.4
      }));
      this.healthPickups = (this.levelData.healthPickups || []).map((item, idx) => ({
        id: idx + 1,
        type: 'health',
        x: item.x,
        y: item.y,
        radius: 15,
        healAmount: item.healAmount || SURVIVAL_CONFIG.HEALTH_PICKUP_RESTORE || 25,
        collected: false,
        phase: idx * 0.75 + 0.3,
        fullHintTimer: 0,
        fullHintCooldown: 0
      }));

      // Initialize dynamic moving platforms, hazards, and switch/gate puzzles
      for (const plat of this.levelData.platforms) {
        plat.baseX = plat.x;
        plat.baseY = plat.y;
        plat.dx = 0;
        plat.dy = 0;
        plat.disabled = false;
        plat.crackState = 'intact'; // 'intact' | 'shaking' | 'broken'
        plat.crackTimer = 0;
      }

      this.patrols = (this.levelData.patrols || []).map((pt, idx) => ({
        id: idx + 1,
        x: pt.x,
        y: pt.y,
        baseX: pt.x,
        baseDir: pt.dir || 1,
        width: pt.width || 34,
        height: pt.height || 30,
        minX: pt.minX,
        maxX: pt.maxX,
        speed: pt.speed || 110,
        dir: pt.dir || 1,
        spin: 0
      }));

      this.spikes = (this.levelData.spikes || []).map((sp) => ({
        x: sp.x,
        y: sp.y,
        width: sp.width,
        height: sp.height || 20
      }));

      this.fallingIcicles = (this.levelData.fallingIcicles || []).map((ic, idx) => ({
        id: idx + 1,
        x: ic.x,
        anchorY: ic.y,
        y: ic.y,
        width: 18,
        height: 40,
        vy: 0,
        triggerRange: ic.triggerRange || 90,
        state: 'hanging', // 'hanging' | 'warning' | 'falling' | 'cooldown'
        timer: 0
      }));

      this.windZones = (this.levelData.windZones || []).map((wz) => ({
        x: wz.x,
        y: wz.y,
        width: wz.width,
        height: wz.height,
        forceX: wz.forceX || -145
      }));

      this.coldZones = (this.levelData.coldZones || []).map((cz) => ({
        x: cz.x,
        y: cz.y,
        width: cz.width,
        height: cz.height
      }));

      this.switches = (this.levelData.switches || []).map((sw) => ({
        id: sw.id,
        x: sw.x,
        y: sw.y,
        width: 34,
        height: 16,
        activated: false
      }));

      this.gates = (this.levelData.gates || []).map((gt) => ({
        id: gt.id,
        x: gt.x,
        y: gt.y,
        baseY: gt.y,
        width: gt.width || 28,
        height: gt.height || 360,
        requiresSwitches: gt.requiresSwitches || [],
        opened: false,
        disabled: false
      }));

      this.sparkleParticles.length = 0;
      this.pickupAnimations.length = 0;
      this.endpointReached = false;
      this.animTime = 0;

      const collisionSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('CollisionSystem')
          : null;
      if (collisionSystem) {
        const colliders = [
          ...this.levelData.groundSegments,
          ...this.levelData.platforms,
          ...this.levelData.obstacles,
          ...this.gates
        ];
        collisionSystem.setWorldGeometry(colliders, {
          minX: 0,
          maxX: this.levelData.width
        });
      }

      if (this.context && this.context.arcticRenderer) {
        this.context.arcticRenderer.setLevelTheme(this.levelData.id);
      }

      const enemySystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('EnemySystem')
          : null;
      if (enemySystem && typeof enemySystem.loadForLevel === 'function') {
        enemySystem.loadForLevel(this.levelData);
      }

      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      if (playerSystem && typeof playerSystem.resetJumpTimers === 'function') {
        playerSystem.resetJumpTimers();
      }

      if (this.context && this.context.gameState) {
        this.context.gameState.currentLevelId = this.levelData.id;
        this.context.gameState.totalCrystals = this.crystals.length;
        this.context.gameState.crystalsCollected = 0;
        this.context.gameState.levelProgress = 0;
        this.context.gameState.setLevelTimer(this.levelData.timeLimit || 120);
      }

      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.LEVEL_CHANGED, {
          levelIndex: this.activeLevelIndex,
          levelId: this.levelData.id,
          levelName: this.levelData.name,
          subtitle: this.getCurrentLevelInfo().subtitle || '',
          totalLevels: this.levels.length
        });
        this.context.eventBus.emit(EVENTS.LEVEL_OBJECTIVE_UPDATED, {
          text: this.getObjectiveText()
        });
      }

      return true;
    }

    getObjectiveText() {
      const meta = this.getCurrentLevelInfo();
      const totalSwitches = this.switches.length;
      if (totalSwitches === 0) {
        return meta.defaultObjective || `Reach the ${meta.name} beacon`;
      }

      let activeSwitches = 0;
      for (const sw of this.switches) {
        if (sw.activated) activeSwitches += 1;
      }
      const lockedGates = this.gates.filter((g) => !g.opened).length;

      if (lockedGates === 0) {
        return `All gates unsealed! Reach the ${meta.name} beacon`;
      }
      if (totalSwitches === 1) {
        return 'Trigger the upper ice switch (0/1) to open the crevasse gate';
      }
      return `Activate gate switches (${activeSwitches}/${totalSwitches}) to advance`;
    }

    loadNextLevel() {
      if (!this.hasNextLevel()) {
        return false;
      }
      return this.loadLevel(this.activeLevelIndex + 1);
    }

    _buildLevelData(index) {
      if (index === 0) return this._buildLevelOneSection();
      if (index === 1) return this._buildLevelTwoSection();
      if (index === 2) return this._buildLevelThreeSection();
      if (index === 3) return this._buildLevelFourSection();
      if (index === 4) return this._buildLevelFiveSection();
      if (index === 5) return this._buildLevelSixSection();
      if (index === 6) return this._buildLevelSevenSection();
      if (index === 7) return this._buildLevelEightSection();
      if (index === 8) return this._buildLevelNineSection();
      return this._buildLevelTenSection();
    }

    _buildLevelTwoSection() {
      const groundY = 562;
      const meta = this.levels[1];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 3900,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 780, height: 190, type: 'ground' },
          // Slippery frozen lake stretch
          { x: 940, y: groundY, width: 610, height: 190, type: 'ground', surface: 'ice' },
          { x: 1930, y: groundY, width: 640, height: 190, type: 'ground' },
          { x: 2745, y: groundY, width: 1155, height: 190, type: 'ground', surface: 'ice' }
        ],

        platforms: [
          { x: 760, y: 472, width: 130, height: 24, type: 'platform' },
          // Horizontal moving ferry platform bridging wide chasm (1550..1930)
          { x: 1620, y: 486, width: 145, height: 24, type: 'platform', moveAxis: 'x', range: 110, speed: 1.55, phase: 0 },
          // Higher terraced pine ridge jumps with slippery ice shelf
          { x: 2100, y: 468, width: 135, height: 24, type: 'platform' },
          { x: 2295, y: 382, width: 155, height: 24, type: 'platform', surface: 'ice' },
          // Vertical moving lift
          { x: 2560, y: 430, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 72, speed: 1.7, phase: 0.8 },
          { x: 2920, y: 446, width: 160, height: 24, type: 'platform', surface: 'ice' },
          { x: 3155, y: 368, width: 150, height: 24, type: 'platform' }
        ],

        obstacles: [
          { x: 460, y: groundY - 54, width: 54, height: 54, type: 'boulder' },
          { x: 2040, y: groundY - 72, width: 56, height: 72, type: 'ice_pillar' },
          { x: 3360, y: groundY - 58, width: 56, height: 58, type: 'ice_pillar' }
        ],

        // Moving patrol hazards introduced in Level 2
        patrols: [
          { x: 1220, y: groundY - 30, minX: 1050, maxX: 1470, speed: 125, dir: 1 },
          { x: 3020, y: groundY - 30, minX: 2820, maxX: 3290, speed: 145, dir: -1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 2260, y: groundY - 32, minX: 2110, maxX: 2520, dir: -1 },
          { type: 'ice_sentinel', x: 3110, y: groundY - 134, minX: 2940, maxX: 3300, dir: -1, fireMode: 'single' },
          { type: 'frost_crawler', x: 3500, y: groundY - 32, minX: 3425, maxX: 3720, dir: -1 }
        ],

        windZones: [
          { x: 1080, y: 240, width: 320, height: 320, forceX: -65 }
        ],

        coldZones: [
          { x: 2820, y: 240, width: 300, height: 322 }
        ],

        crystals: [
          { x: 486, y: groundY - 102 },
          { x: 825, y: 424 },
          { x: 1160, y: groundY - 56 },
          { x: 1410, y: groundY - 56 },
          { x: 1695, y: 436 },
          { x: 2168, y: 420 },
          { x: 2372, y: 334 },
          { x: 2625, y: 340 },
          { x: 3000, y: 398 },
          { x: 3230, y: 320 },
          { x: 3388, y: groundY - 106 },
          { x: 3530, y: groundY - 56 }
        ],

        pickups: [
          { type: 'food', x: 320, y: groundY - 26 },
          { type: 'wood', x: 640, y: groundY - 26 },
          { type: 'food', x: 2168, y: 442 },
          { type: 'medkit', x: 2372, y: 354 },
          { type: 'food', x: 2830, y: groundY - 26 },
          { type: 'wood', x: 3470, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1500, y: groundY - 26, healAmount: 25 },
          { x: 3320, y: groundY - 26, healAmount: 25 }
        ],

        worldTrees: [
          { x: 55, y: groundY, scale: 0.98, depth: 1, phase: 0.2 },
          { x: 260, y: groundY, scale: 0.85, depth: 0, phase: 1.1 },
          { x: 690, y: groundY, scale: 0.92, depth: 1, phase: 2.3 },
          { x: 1995, y: groundY, scale: 0.88, depth: 0, phase: 1.5 },
          { x: 2480, y: groundY, scale: 1.0, depth: 1, phase: 2.9 },
          { x: 3770, y: groundY, scale: 1.05, depth: 2, phase: 0.7 }
        ],

        signpost: { x: 195, y: groundY },
        checkpoints: [
          { id: 'l2_cp1', x: 1975, y: groundY },
          { id: 'l2_cp2', x: 2768, y: groundY }
        ],
        shelters: [
          { id: 'l2_sh1', type: 'timber_cabin', x: 2015, y: groundY }
        ],
        landmarks: [
          { type: 'stone_cairn', x: 590, y: groundY },
          { type: 'ice_cluster', x: 990, y: groundY, scale: 1.1 },
          { type: 'lantern_post', x: 1960, y: groundY },
          { type: 'ice_cluster', x: 2790, y: groundY, scale: 1.0 },
          { type: 'lantern_post', x: 3550, y: groundY }
        ],
        decorProps: [
          { type: 'shrub', x: 290, y: groundY, scale: 1 },
          { type: 'shard', x: 1120, y: groundY, scale: 1.1 },
          { type: 'rock', x: 2150, y: groundY, scale: 0.9 }
        ],

        endpoint: { x: 3630, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelThreeSection() {
      const groundY = 562;
      const meta = this.levels[2];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 4200,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 760, height: 190, type: 'ground' },
          { x: 1290, y: groundY, width: 700, height: 190, type: 'ground', surface: 'ice' },
          { x: 2470, y: groundY, width: 760, height: 190, type: 'ground' },
          { x: 3390, y: groundY, width: 810, height: 190, type: 'ground', surface: 'ice' }
        ],

        platforms: [
          // Cracked ice bridge sequence across wide crevasse (760..1290)
          { x: 830, y: 500, width: 120, height: 24, type: 'cracked_ice' },
          { x: 1020, y: 454, width: 120, height: 24, type: 'cracked_ice' },
          // Mid crevasse moving lift & cracked bridge (1990..2470)
          { x: 2055, y: 492, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 65, speed: 1.85, phase: 0.3 },
          { x: 2275, y: 454, width: 120, height: 24, type: 'cracked_ice' },
          // Switch puzzle climb (2590 -> 2765 -> 2945) to unlock Glacial Gate at x=3140
          { x: 2590, y: 472, width: 135, height: 24, type: 'platform' },
          { x: 2770, y: 394, width: 135, height: 24, type: 'platform', surface: 'ice' },
          { x: 2950, y: 326, width: 145, height: 24, type: 'platform' },
          // Final gap helper
          { x: 3295, y: 486, width: 115, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 430, y: groundY - 56, width: 52, height: 56, type: 'ice_pillar' },
          { x: 1620, y: groundY - 68, width: 54, height: 68, type: 'ice_pillar' }
        ],

        spikes: [
          { x: 560, y: groundY - 20, width: 64 },
          { x: 1470, y: groundY - 20, width: 72 },
          { x: 2820, y: groundY - 20, width: 84 },
          { x: 3680, y: groundY - 20, width: 76 }
        ],

        fallingIcicles: [
          { x: 1380, y: 230, triggerRange: 95 },
          { x: 1840, y: 230, triggerRange: 95 },
          { x: 3560, y: 230, triggerRange: 95 }
        ],

        patrols: [
          { x: 1740, y: groundY - 30, minX: 1690, maxX: 1940, speed: 135, dir: 1 },
          { x: 3520, y: groundY - 30, minX: 3440, maxX: 3650, speed: 150, dir: 1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 1810, y: groundY - 32, minX: 1315, maxX: 1945, dir: -1 },
          { type: 'storm_wraith', x: 2610, y: groundY - 210, minX: 2490, maxX: 2820, dir: 1 },
          { type: 'ice_sentinel', x: 3000, y: 205, minX: 2890, maxX: 3100, dir: -1, fireMode: 'spread' }
        ],

        windZones: [
          { x: 1420, y: 210, width: 340, height: 350, forceX: -100 }
        ],

        coldZones: [
          { x: 800, y: 240, width: 420, height: 322 },
          { x: 2560, y: 220, width: 360, height: 342 }
        ],

        switches: [
          { id: 'l3_s1', x: 3005, y: 310 }
        ],

        gates: [
          { id: 'l3_g1', x: 3140, y: groundY - 360, width: 30, height: 360, requiresSwitches: ['l3_s1'] }
        ],

        crystals: [
          { x: 456, y: groundY - 104 },
          { x: 890, y: 454 },
          { x: 1080, y: 408 },
          { x: 1380, y: groundY - 58 },
          { x: 1647, y: groundY - 116 },
          { x: 2120, y: 444 },
          { x: 2335, y: 406 },
          { x: 2658, y: 424 },
          { x: 2838, y: 346 },
          { x: 3022, y: 274 },
          { x: 3352, y: 438 },
          { x: 3780, y: groundY - 58 }
        ],

        pickups: [
          { type: 'food', x: 310, y: groundY - 26 },
          { type: 'wood', x: 690, y: groundY - 26 },
          { type: 'medkit', x: 1910, y: groundY - 26 },
          { type: 'food', x: 2530, y: groundY - 26 },
          { type: 'food', x: 2658, y: 446 },
          { type: 'wood', x: 2838, y: 368 },
          { type: 'medkit', x: 3440, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1575, y: groundY - 26, healAmount: 25 },
          { x: 2740, y: groundY - 26, healAmount: 25 },
          { x: 3855, y: groundY - 26, healAmount: 25 }
        ],

        worldTrees: [
          { x: 50, y: groundY, scale: 0.9, depth: 1, phase: 0.4 },
          { x: 250, y: groundY, scale: 0.72, depth: 0, phase: 1.3 },
          { x: 2500, y: groundY, scale: 0.88, depth: 1, phase: 2.1 },
          { x: 4080, y: groundY, scale: 1.0, depth: 2, phase: 0.6 }
        ],

        signpost: { x: 190, y: groundY },
        checkpoints: [
          { id: 'l3_cp1', x: 1315, y: groundY },
          { id: 'l3_cp2', x: 2495, y: groundY }
        ],
        shelters: [
          { id: 'l3_sh1', type: 'ice_igloo', x: 1360, y: groundY },
          { id: 'l3_sh2', type: 'ice_igloo', x: 2540, y: groundY }
        ],
        landmarks: [
          { type: 'ice_cluster', x: 705, y: groundY, scale: 1.1 },
          { type: 'ice_cluster', x: 1330, y: groundY, scale: 1.2 },
          { type: 'camp_fire_ring', x: 2515, y: groundY },
          { type: 'lantern_post', x: 3820, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 370, y: groundY, scale: 1.1 },
          { type: 'shard', x: 1580, y: groundY, scale: 1.0 },
          { type: 'rock', x: 3460, y: groundY, scale: 0.9 }
        ],

        endpoint: { x: 3920, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelFourSection() {
      const groundY = 562;
      const meta = this.levels[3];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 4500,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 700, height: 190, type: 'ground' },
          { x: 1220, y: groundY, width: 620, height: 190, type: 'ground', surface: 'ice' },
          { x: 2380, y: groundY, width: 1080, height: 190, type: 'ground', surface: 'ice' },
          { x: 3630, y: groundY, width: 870, height: 190, type: 'ground' }
        ],

        platforms: [
          // Section 1: Wind crossing onto Switch A (l4_s1) -> opens Gate A (l4_g1 at x=1660)
          { x: 760, y: 492, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 960, y: 422, width: 130, height: 24, type: 'cracked_ice' },
          { x: 1285, y: 468, width: 125, height: 24, type: 'platform' },
          { x: 1455, y: 382, width: 145, height: 24, type: 'platform' },
          // Section 2: Moving vertical + horizontal platforms over wide blizzard chasm (1840..2380)
          { x: 1915, y: 472, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 64, speed: 1.9, phase: 0 },
          { x: 2135, y: 432, width: 135, height: 24, type: 'platform', moveAxis: 'x', range: 65, speed: 1.85, phase: 1.1 },
          // Section 3: Switch B climb (l4_s2) -> opens Gate B (l4_g2 at x=3320)
          { x: 2630, y: 472, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 2820, y: 392, width: 135, height: 24, type: 'cracked_ice' },
          { x: 3015, y: 324, width: 150, height: 24, type: 'platform' },
          // Final jump
          { x: 3500, y: 484, width: 115, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 420, y: groundY - 58, width: 54, height: 58, type: 'ice_pillar' },
          { x: 2510, y: groundY - 68, width: 54, height: 68, type: 'ice_pillar' }
        ],

        spikes: [
          { x: 540, y: groundY - 20, width: 68 },
          { x: 1390, y: groundY - 20, width: 76 },
          { x: 2770, y: groundY - 20, width: 84 },
          { x: 3820, y: groundY - 20, width: 88 }
        ],

        fallingIcicles: [
          { x: 1320, y: 210, triggerRange: 95 },
          { x: 2690, y: 210, triggerRange: 95 },
          { x: 3180, y: 210, triggerRange: 95 },
          { x: 3980, y: 210, triggerRange: 95 }
        ],

        patrols: [
          { x: 1540, y: groundY - 30, minX: 1490, maxX: 1625, speed: 145, dir: 1 },
          { x: 2980, y: groundY - 30, minX: 2885, maxX: 3270, speed: 170, dir: -1 },
          { x: 3740, y: groundY - 30, minX: 3670, maxX: 3790, speed: 155, dir: 1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 2630, y: groundY - 32, minX: 2580, maxX: 2920, dir: -1 },
          { type: 'frost_crawler', x: 3040, y: groundY - 32, minX: 2880, maxX: 3275, dir: 1, groupId: 'l4_gate_b' },
          { type: 'ice_sentinel', x: 3030, y: 205, minX: 2890, maxX: 3250, dir: -1, fireMode: 'spread', groupId: 'l4_gate_b' },
          { type: 'storm_wraith', x: 3740, y: groundY - 210, minX: 3650, maxX: 3980, dir: 1, dropFrostShard: true, groupId: 'l4_ridge' },
          { type: 'frost_crawler', x: 4040, y: groundY - 32, minX: 3925, maxX: 4160, dir: -1, groupId: 'l4_ridge' }
        ],

        // Blizzard headwind zones pushing left & draining warmth faster
        windZones: [
          { x: 740, y: 220, width: 390, height: 340, forceX: -155 },
          { x: 2580, y: 200, width: 580, height: 360, forceX: -165 }
        ],

        coldZones: [
          { x: 1320, y: 220, width: 300, height: 342 },
          { x: 3695, y: 220, width: 325, height: 342 }
        ],

        switches: [
          { id: 'l4_s1', x: 1510, y: 366 },
          { id: 'l4_s2', x: 3075, y: 308 }
        ],

        gates: [
          { id: 'l4_g1', x: 1660, y: groundY - 360, width: 30, height: 360, requiresSwitches: ['l4_s1'] },
          { id: 'l4_g2', x: 3320, y: groundY - 360, width: 30, height: 360, requiresSwitches: ['l4_s2'] }
        ],

        crystals: [
          { x: 447, y: groundY - 106 },
          { x: 825, y: 444 },
          { x: 1025, y: 376 },
          { x: 1348, y: 420 },
          { x: 1527, y: 330 },
          { x: 1980, y: 388 },
          { x: 2202, y: 384 },
          { x: 2695, y: 424 },
          { x: 2888, y: 346 },
          { x: 3090, y: 274 },
          { x: 3558, y: 438 },
          { x: 4050, y: groundY - 58 }
        ],

        pickups: [
          { type: 'wood', x: 285, y: groundY - 26 },
          { type: 'food', x: 645, y: groundY - 26 },
          { type: 'medkit', x: 1765, y: groundY - 26 },
          { type: 'wood', x: 2430, y: groundY - 26 },
          { type: 'food', x: 3250, y: groundY - 26 },
          { type: 'medkit', x: 4120, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1295, y: groundY - 26, healAmount: 25 },
          { x: 2945, y: groundY - 26, healAmount: 25 },
          { x: 3960, y: groundY - 26, healAmount: 25 }
        ],

        worldTrees: [
          { x: 48, y: groundY, scale: 0.92, depth: 1, phase: 0.5 },
          { x: 2420, y: groundY, scale: 0.84, depth: 0, phase: 1.7 },
          { x: 4380, y: groundY, scale: 1.04, depth: 2, phase: 0.9 }
        ],

        signpost: { x: 185, y: groundY },
        checkpoints: [
          { id: 'l4_cp1', x: 1245, y: groundY },
          { id: 'l4_cp2', x: 2415, y: groundY },
          { id: 'l4_cp3', x: 3655, y: groundY }
        ],
        shelters: [
          { id: 'l4_sh1', type: 'research_tent', x: 1290, y: groundY },
          { id: 'l4_sh2', type: 'research_tent', x: 2460, y: groundY }
        ],
        landmarks: [
          { type: 'lantern_post', x: 150, y: groundY },
          { type: 'ice_cluster', x: 1260, y: groundY, scale: 1.15 },
          { type: 'camp_fire_ring', x: 2440, y: groundY },
          { type: 'lantern_post', x: 4160, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 350, y: groundY, scale: 1.1 },
          { type: 'rock', x: 1790, y: groundY, scale: 0.9 },
          { type: 'shard', x: 3700, y: groundY, scale: 1.15 }
        ],

        endpoint: { x: 4240, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelFiveSection() {
      const groundY = 562;
      const meta = this.levels[4];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 4800,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 680, height: 190, type: 'ground', surface: 'ice' },
          { x: 1340, y: groundY, width: 860, height: 190, type: 'ground', surface: 'ice' },
          { x: 2740, y: groundY, width: 1080, height: 190, type: 'ground', surface: 'ice' },
          { x: 4000, y: groundY, width: 800, height: 190, type: 'ground' }
        ],

        platforms: [
          // Chained cracked ice + moving platform across first abyss (680..1340)
          { x: 750, y: 492, width: 120, height: 24, type: 'cracked_ice' },
          { x: 960, y: 446, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 60, speed: 2.0, phase: 0.2 },
          { x: 1175, y: 478, width: 115, height: 24, type: 'cracked_ice' },
          // High Summit Switch 1 (l5_s1) ascent
          { x: 1560, y: 470, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 1750, y: 388, width: 130, height: 24, type: 'cracked_ice' },
          { x: 1945, y: 312, width: 150, height: 24, type: 'platform' },
          // Second summit chasm with vertical & horizontal lifts (2200..2740)
          { x: 2275, y: 454, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 74, speed: 2.05, phase: 0.5 },
          { x: 2505, y: 432, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 65, speed: 2.0, phase: 1.4 },
          // Summit Switch 2 (l5_s2) cavern ledge -> both s1 & s2 unlock Final Summit Gate (l5_g1 at x=4160)
          { x: 3320, y: 472, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 3525, y: 392, width: 170, height: 24, type: 'platform' },
          // Final cracked bridge across summit gap (3820..4000)
          { x: 3855, y: 490, width: 115, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 400, y: groundY - 62, width: 54, height: 62, type: 'ice_pillar' },
          { x: 1470, y: groundY - 70, width: 54, height: 70, type: 'ice_pillar' },
          { x: 2920, y: groundY - 66, width: 54, height: 66, type: 'ice_pillar' }
        ],

        spikes: [
          { x: 520, y: groundY - 20, width: 76 },
          { x: 1640, y: groundY - 20, width: 88 },
          { x: 3040, y: groundY - 20, width: 92 },
          { x: 3440, y: groundY - 20, width: 88 }
        ],

        fallingIcicles: [
          { x: 1420, y: 205, triggerRange: 95 },
          { x: 1890, y: 205, triggerRange: 95 },
          { x: 2840, y: 205, triggerRange: 95 },
          { x: 3250, y: 205, triggerRange: 95 },
          { x: 3730, y: 205, triggerRange: 95 }
        ],

        patrols: [
          { x: 1920, y: groundY - 30, minX: 1790, maxX: 2140, speed: 175, dir: 1 },
          { x: 3200, y: groundY - 30, minX: 3155, maxX: 3410, speed: 180, dir: -1 },
          { x: 4060, y: groundY - 30, minX: 4020, maxX: 4125, speed: 150, dir: 1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 265, y: groundY - 32, minX: 215, maxX: 375, dir: 1 },
          { type: 'frost_crawler', x: 1860, y: groundY - 32, minX: 1540, maxX: 2155, dir: -1, groupId: 'l5_tower' },
          { type: 'ice_sentinel', x: 1960, y: 195, minX: 1825, maxX: 2130, dir: -1, fireMode: 'burst', groupId: 'l5_tower' },
          { type: 'frost_crawler', x: 3250, y: groundY - 32, minX: 3145, maxX: 3425, dir: -1, groupId: 'l5_summit' },
          { type: 'storm_wraith', x: 3240, y: groundY - 215, minX: 3145, maxX: 3425, dir: 1, dropFrostShard: true, groupId: 'l5_summit' },
          { type: 'ice_sentinel', x: 3610, y: 245, minX: 3510, maxX: 3790, dir: -1, fireMode: 'fan', groupId: 'l5_summit' }
        ],

        windZones: [
          { x: 720, y: 200, width: 580, height: 360, forceX: -165 },
          { x: 2980, y: 190, width: 800, height: 370, forceX: -175 }
        ],

        coldZones: [
          { x: 1560, y: 200, width: 460, height: 362 },
          { x: 3820, y: 210, width: 320, height: 352 }
        ],

        // Multi-step dual-switch puzzle: both switches required for Summit Gate
        switches: [
          { id: 'l5_s1', x: 2005, y: 296 },
          { id: 'l5_s2', x: 3595, y: 376 }
        ],

        gates: [
          { id: 'l5_g1', x: 4160, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l5_s1', 'l5_s2'] }
        ],

        crystals: [
          { x: 427, y: groundY - 110 },
          { x: 810, y: 446 },
          { x: 1025, y: 400 },
          { x: 1232, y: 432 },
          { x: 1625, y: 422 },
          { x: 1815, y: 342 },
          { x: 2020, y: 262 },
          { x: 2340, y: 368 },
          { x: 2570, y: 384 },
          { x: 3385, y: 424 },
          { x: 3610, y: 340 },
          { x: 4340, y: groundY - 58 }
        ],

        pickups: [
          { type: 'wood', x: 260, y: groundY - 26 },
          { type: 'food', x: 615, y: groundY - 26 },
          { type: 'medkit', x: 1390, y: groundY - 26 },
          { type: 'wood', x: 2145, y: groundY - 26 },
          { type: 'food', x: 2800, y: groundY - 26 },
          { type: 'medkit', x: 3765, y: groundY - 26 },
          { type: 'wood', x: 4250, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1790, y: groundY - 26, healAmount: 30 },
          { x: 2875, y: groundY - 26, healAmount: 30 },
          { x: 3660, y: groundY - 26, healAmount: 30 }
        ],

        worldTrees: [
          { x: 45, y: groundY, scale: 0.88, depth: 1, phase: 0.3 },
          { x: 4680, y: groundY, scale: 1.08, depth: 2, phase: 0.8 }
        ],

        signpost: { x: 180, y: groundY },
        checkpoints: [
          { id: 'l5_cp1', x: 1365, y: groundY },
          { id: 'l5_cp2', x: 2775, y: groundY }
        ],
        shelters: [
          { id: 'l5_sh1', type: 'stone_bunker', x: 1410, y: groundY },
          { id: 'l5_sh2', type: 'stone_bunker', x: 2820, y: groundY }
        ],
        landmarks: [
          { type: 'ice_cluster', x: 640, y: groundY, scale: 1.2 },
          { type: 'ice_cluster', x: 1380, y: groundY, scale: 1.15 },
          { type: 'camp_fire_ring', x: 2790, y: groundY },
          { type: 'lantern_post', x: 4380, y: groundY },
          { type: 'lantern_post', x: 4450, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 330, y: groundY, scale: 1.15 },
          { type: 'shard', x: 1550, y: groundY, scale: 1.1 },
          { type: 'shard', x: 3000, y: groundY, scale: 1.2 }
        ],

        endpoint: { x: 4510, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelSixSection() {
      const groundY = 562;
      const meta = this.levels[5];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 5200,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 760, height: 190, type: 'ground' },
          { x: 1420, y: groundY, width: 920, height: 190, type: 'ground', surface: 'ice' },
          { x: 2940, y: groundY, width: 1120, height: 190, type: 'ground', surface: 'ice' },
          { x: 4280, y: groundY, width: 920, height: 190, type: 'ground' }
        ],

        platforms: [
          { x: 830, y: 492, width: 125, height: 24, type: 'cracked_ice' },
          { x: 1045, y: 446, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 60, speed: 1.9, phase: 0.2 },
          { x: 1250, y: 478, width: 115, height: 24, type: 'cracked_ice' },
          { x: 1620, y: 470, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 1815, y: 388, width: 135, height: 24, type: 'platform' },
          { x: 2440, y: 470, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 68, speed: 2.0, phase: 0.4 },
          { x: 2675, y: 438, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 70, speed: 1.95, phase: 1.1 },
          { x: 3440, y: 468, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 3640, y: 388, width: 130, height: 24, type: 'cracked_ice' },
          { x: 3845, y: 316, width: 155, height: 24, type: 'platform' },
          { x: 4115, y: 486, width: 115, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 420, y: groundY - 60, width: 54, height: 60, type: 'ice_pillar' },
          { x: 2040, y: groundY - 72, width: 56, height: 72, type: 'ice_pillar' },
          { x: 3250, y: groundY - 64, width: 54, height: 64, type: 'boulder' }
        ],

        spikes: [
          { x: 545, y: groundY - 20, width: 76 },
          { x: 1700, y: groundY - 20, width: 84 },
          { x: 3340, y: groundY - 20, width: 88 },
          { x: 4460, y: groundY - 20, width: 84 }
        ],

        fallingIcicles: [
          { x: 1520, y: 205, triggerRange: 95 },
          { x: 2150, y: 205, triggerRange: 95 },
          { x: 3080, y: 205, triggerRange: 95 },
          { x: 3550, y: 205, triggerRange: 95 },
          { x: 4680, y: 205, triggerRange: 95 }
        ],

        patrols: [
          { x: 1900, y: groundY - 30, minX: 1800, maxX: 2020, speed: 165, dir: 1 },
          { x: 3620, y: groundY - 30, minX: 3460, maxX: 3940, speed: 180, dir: -1 },
          { x: 4620, y: groundY - 30, minX: 4560, maxX: 4820, speed: 175, dir: 1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 280, y: groundY - 32, minX: 210, maxX: 390, dir: 1 },
          { type: 'ice_sentinel', x: 1840, y: 210, minX: 1730, maxX: 1990, dir: -1, fireMode: 'spread', groupId: 'l6_vault' },
          { type: 'frost_crawler', x: 1870, y: groundY - 32, minX: 1790, maxX: 2020, dir: -1, groupId: 'l6_vault' },
          { type: 'storm_wraith', x: 3180, y: groundY - 210, minX: 3020, maxX: 3320, dir: 1, dropFrostShard: true },
          { type: 'frost_crawler', x: 3740, y: groundY - 32, minX: 3580, maxX: 3980, dir: -1, groupId: 'l6_seal' },
          { type: 'ice_sentinel', x: 3890, y: 200, minX: 3780, maxX: 4020, dir: -1, fireMode: 'burst', groupId: 'l6_seal' }
        ],

        windZones: [
          { x: 800, y: 210, width: 520, height: 350, forceX: -155 },
          { x: 3040, y: 200, width: 520, height: 360, forceX: -165 }
        ],

        coldZones: [
          { x: 1500, y: 220, width: 320, height: 342 },
          { x: 3580, y: 210, width: 380, height: 352 }
        ],

        switches: [
          { id: 'l6_s1', x: 1875, y: 372 },
          { id: 'l6_s2', x: 3905, y: 300 }
        ],

        gates: [
          { id: 'l6_g1', x: 4380, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l6_s1', 'l6_s2'] }
        ],

        crystals: [
          { x: 447, y: groundY - 108 },
          { x: 892, y: 446 },
          { x: 1110, y: 400 },
          { x: 1685, y: 422 },
          { x: 1882, y: 340 },
          { x: 2505, y: 384 },
          { x: 2740, y: 390 },
          { x: 3505, y: 420 },
          { x: 3705, y: 342 },
          { x: 3922, y: 268 },
          { x: 4172, y: 438 },
          { x: 4720, y: groundY - 58 }
        ],

        pickups: [
          { type: 'wood', x: 245, y: groundY - 26 },
          { type: 'food', x: 675, y: groundY - 26 },
          { type: 'medkit', x: 1470, y: groundY - 26 },
          { type: 'wood', x: 2260, y: groundY - 26 },
          { type: 'food', x: 2990, y: groundY - 26 },
          { type: 'medkit', x: 3980, y: groundY - 26 },
          { type: 'wood', x: 4840, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1610, y: groundY - 26, healAmount: 25 },
          { x: 3160, y: groundY - 26, healAmount: 30 },
          { x: 4425, y: groundY - 26, healAmount: 30 }
        ],

        worldTrees: [
          { x: 48, y: groundY, scale: 0.9, depth: 1, phase: 0.2 },
          { x: 5080, y: groundY, scale: 1.05, depth: 2, phase: 0.9 }
        ],

        signpost: { x: 180, y: groundY },
        checkpoints: [
          { id: 'l6_cp1', x: 1445, y: groundY },
          { id: 'l6_cp2', x: 2970, y: groundY }
        ],
        shelters: [
          { id: 'l6_sh1', type: 'ice_igloo', x: 1490, y: groundY },
          { id: 'l6_sh2', type: 'ice_igloo', x: 3020, y: groundY }
        ],
        landmarks: [
          { type: 'ice_cluster', x: 695, y: groundY, scale: 1.15 },
          { type: 'camp_fire_ring', x: 2990, y: groundY },
          { type: 'lantern_post', x: 4870, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 350, y: groundY, scale: 1.1 },
          { type: 'shard', x: 2210, y: groundY, scale: 1.15 }
        ],

        endpoint: { x: 4910, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelSevenSection() {
      const groundY = 562;
      const meta = this.levels[6];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 5600,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 700, height: 190, type: 'ground' },
          { x: 1380, y: groundY, width: 880, height: 190, type: 'ground', surface: 'ice' },
          { x: 2940, y: groundY, width: 960, height: 190, type: 'ground', surface: 'ice' },
          { x: 4540, y: groundY, width: 1060, height: 190, type: 'ground' }
        ],

        platforms: [
          { x: 770, y: 492, width: 120, height: 24, type: 'cracked_ice' },
          { x: 980, y: 444, width: 125, height: 24, type: 'platform', moveAxis: 'y', range: 64, speed: 2.0, phase: 0.1 },
          { x: 1190, y: 470, width: 125, height: 24, type: 'cracked_ice' },
          { x: 1560, y: 468, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 1755, y: 382, width: 130, height: 24, type: 'cracked_ice' },
          { x: 1950, y: 304, width: 150, height: 24, type: 'platform' },
          { x: 2360, y: 478, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 70, speed: 2.05, phase: 0.5 },
          { x: 2635, y: 432, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 74, speed: 2.1, phase: 1.2 },
          { x: 3180, y: 468, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 3380, y: 386, width: 130, height: 24, type: 'cracked_ice' },
          { x: 3580, y: 308, width: 155, height: 24, type: 'platform' },
          { x: 4000, y: 484, width: 125, height: 24, type: 'platform', moveAxis: 'x', range: 75, speed: 2.1, phase: 0.4 },
          { x: 4270, y: 468, width: 120, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 410, y: groundY - 62, width: 54, height: 62, type: 'ice_pillar' },
          { x: 1480, y: groundY - 70, width: 54, height: 70, type: 'ice_pillar' },
          { x: 3080, y: groundY - 66, width: 54, height: 66, type: 'ice_pillar' }
        ],

        spikes: [
          { x: 520, y: groundY - 20, width: 82 },
          { x: 1640, y: groundY - 20, width: 88 },
          { x: 3260, y: groundY - 20, width: 90 },
          { x: 4780, y: groundY - 20, width: 88 }
        ],

        fallingIcicles: [
          { x: 1430, y: 205, triggerRange: 95 },
          { x: 2080, y: 205, triggerRange: 95 },
          { x: 3030, y: 205, triggerRange: 95 },
          { x: 3740, y: 205, triggerRange: 95 },
          { x: 4980, y: 205, triggerRange: 95 }
        ],

        patrols: [
          { x: 1840, y: groundY - 30, minX: 1750, maxX: 2120, speed: 175, dir: -1 },
          { x: 3440, y: groundY - 30, minX: 3370, maxX: 3700, speed: 185, dir: 1 },
          { x: 4920, y: groundY - 30, minX: 4880, maxX: 5200, speed: 185, dir: -1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 260, y: groundY - 32, minX: 200, maxX: 380, dir: 1 },
          { type: 'ice_sentinel', x: 1990, y: 188, minX: 1870, maxX: 2150, dir: -1, fireMode: 'burst', groupId: 'l7_spire1' },
          { type: 'storm_wraith', x: 2740, y: groundY - 220, minX: 2560, maxX: 2880, dir: 1, dropFrostShard: true },
          { type: 'frost_crawler', x: 3460, y: groundY - 32, minX: 3370, maxX: 3720, dir: -1, groupId: 'l7_spire2' },
          { type: 'ice_sentinel', x: 3630, y: 192, minX: 3510, maxX: 3790, dir: -1, fireMode: 'fan', groupId: 'l7_spire2' },
          { type: 'storm_wraith', x: 4960, y: groundY - 215, minX: 4820, maxX: 5180, dir: -1, dropFrostShard: true }
        ],

        windZones: [
          { x: 760, y: 200, width: 540, height: 360, forceX: -165 },
          { x: 3960, y: 200, width: 520, height: 360, forceX: -175 }
        ],

        coldZones: [
          { x: 1580, y: 210, width: 340, height: 352 },
          { x: 3200, y: 200, width: 420, height: 362 }
        ],

        switches: [
          { id: 'l7_s1', x: 2010, y: 288 },
          { id: 'l7_s2', x: 3640, y: 292 }
        ],

        gates: [
          { id: 'l7_g1', x: 2180, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l7_s1'] },
          { id: 'l7_g2', x: 4680, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l7_s2'] }
        ],

        crystals: [
          { x: 437, y: groundY - 110 },
          { x: 830, y: 446 },
          { x: 1042, y: 382 },
          { x: 1625, y: 420 },
          { x: 1820, y: 336 },
          { x: 2025, y: 256 },
          { x: 2425, y: 430 },
          { x: 2700, y: 352 },
          { x: 3245, y: 420 },
          { x: 3445, y: 340 },
          { x: 3655, y: 260 },
          { x: 5140, y: groundY - 58 }
        ],

        pickups: [
          { type: 'wood', x: 255, y: groundY - 26 },
          { type: 'food', x: 635, y: groundY - 26 },
          { type: 'medkit', x: 1415, y: groundY - 26 },
          { type: 'wood', x: 2220, y: groundY - 26 },
          { type: 'food', x: 3000, y: groundY - 26 },
          { type: 'medkit', x: 3840, y: groundY - 26 },
          { type: 'wood', x: 5220, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1735, y: groundY - 26, healAmount: 30 },
          { x: 3145, y: groundY - 26, healAmount: 30 },
          { x: 4745, y: groundY - 26, healAmount: 30 }
        ],

        worldTrees: [
          { x: 46, y: groundY, scale: 0.9, depth: 1, phase: 0.3 },
          { x: 5480, y: groundY, scale: 1.06, depth: 2, phase: 0.7 }
        ],

        signpost: { x: 180, y: groundY },
        checkpoints: [
          { id: 'l7_cp1', x: 1405, y: groundY },
          { id: 'l7_cp2', x: 2965, y: groundY }
        ],
        shelters: [
          { id: 'l7_sh1', type: 'research_tent', x: 1450, y: groundY },
          { id: 'l7_sh2', type: 'research_tent', x: 3015, y: groundY }
        ],
        landmarks: [
          { type: 'ice_cluster', x: 655, y: groundY, scale: 1.2 },
          { type: 'camp_fire_ring', x: 2985, y: groundY },
          { type: 'lantern_post', x: 5260, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 335, y: groundY, scale: 1.15 },
          { type: 'shard', x: 3120, y: groundY, scale: 1.15 }
        ],

        endpoint: { x: 5310, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelEightSection() {
      const groundY = 562;
      const meta = this.levels[7];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 6000,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 680, height: 190, type: 'ground', surface: 'ice' },
          { x: 1320, y: groundY, width: 880, height: 190, type: 'ground', surface: 'ice' },
          { x: 2840, y: groundY, width: 960, height: 190, type: 'ground', surface: 'ice' },
          { x: 4440, y: groundY, width: 720, height: 190, type: 'ground', surface: 'ice' },
          { x: 5340, y: groundY, width: 660, height: 190, type: 'ground' }
        ],

        platforms: [
          { x: 750, y: 490, width: 120, height: 24, type: 'cracked_ice' },
          { x: 950, y: 442, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 65, speed: 2.05, phase: 0.2 },
          { x: 1165, y: 476, width: 115, height: 24, type: 'cracked_ice' },
          { x: 1520, y: 468, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 1715, y: 386, width: 130, height: 24, type: 'cracked_ice' },
          { x: 1915, y: 312, width: 145, height: 24, type: 'platform' },
          { x: 2290, y: 466, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 72, speed: 2.1, phase: 0.4 },
          { x: 2560, y: 432, width: 135, height: 24, type: 'platform', moveAxis: 'x', range: 75, speed: 2.1, phase: 1.2 },
          { x: 3060, y: 468, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 3260, y: 386, width: 130, height: 24, type: 'cracked_ice' },
          { x: 3465, y: 310, width: 145, height: 24, type: 'platform' },
          { x: 3900, y: 478, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 75, speed: 2.15, phase: 0.3 },
          { x: 4180, y: 454, width: 120, height: 24, type: 'cracked_ice' },
          { x: 4640, y: 468, width: 130, height: 24, type: 'platform', surface: 'ice' },
          { x: 4840, y: 386, width: 145, height: 24, type: 'platform' },
          { x: 5205, y: 486, width: 110, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 395, y: groundY - 62, width: 54, height: 62, type: 'ice_pillar' },
          { x: 1440, y: groundY - 68, width: 54, height: 68, type: 'ice_pillar' },
          { x: 2980, y: groundY - 66, width: 54, height: 66, type: 'ice_pillar' },
          { x: 4560, y: groundY - 66, width: 54, height: 66, type: 'boulder' }
        ],

        spikes: [
          { x: 510, y: groundY - 20, width: 86 },
          { x: 1600, y: groundY - 20, width: 92 },
          { x: 3140, y: groundY - 20, width: 94 },
          { x: 4720, y: groundY - 20, width: 90 }
        ],

        fallingIcicles: [
          { x: 1380, y: 200, triggerRange: 95 },
          { x: 2050, y: 200, triggerRange: 95 },
          { x: 2920, y: 200, triggerRange: 95 },
          { x: 3640, y: 200, triggerRange: 95 },
          { x: 4510, y: 200, triggerRange: 95 },
          { x: 5040, y: 200, triggerRange: 95 }
        ],

        patrols: [
          { x: 1800, y: groundY - 30, minX: 1710, maxX: 2080, speed: 180, dir: 1 },
          { x: 3340, y: groundY - 30, minX: 3250, maxX: 3680, speed: 190, dir: -1 },
          { x: 4920, y: groundY - 30, minX: 4820, maxX: 5120, speed: 185, dir: 1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 260, y: groundY - 32, minX: 200, maxX: 375, dir: 1 },
          { type: 'frost_crawler', x: 1840, y: groundY - 32, minX: 1705, maxX: 2140, dir: -1, groupId: 'l8_floe1' },
          { type: 'ice_sentinel', x: 1940, y: 195, minX: 1810, maxX: 2110, dir: -1, fireMode: 'burst', groupId: 'l8_floe1' },
          { type: 'storm_wraith', x: 3250, y: groundY - 215, minX: 3120, maxX: 3540, dir: 1, dropFrostShard: true, groupId: 'l8_floe2' },
          { type: 'frost_crawler', x: 3420, y: groundY - 32, minX: 3250, maxX: 3740, dir: -1, groupId: 'l8_floe2' },
          { type: 'ice_sentinel', x: 4870, y: 210, minX: 4740, maxX: 5040, dir: -1, fireMode: 'fan', groupId: 'l8_floe3' },
          { type: 'storm_wraith', x: 5450, y: groundY - 215, minX: 5360, maxX: 5640, dir: -1, dropFrostShard: true }
        ],

        windZones: [
          { x: 740, y: 200, width: 520, height: 360, forceX: -170 },
          { x: 3860, y: 190, width: 520, height: 370, forceX: -180 }
        ],

        coldZones: [
          { x: 1540, y: 210, width: 380, height: 352 },
          { x: 3080, y: 200, width: 420, height: 362 },
          { x: 4620, y: 210, width: 360, height: 352 }
        ],

        switches: [
          { id: 'l8_s1', x: 1975, y: 296 },
          { id: 'l8_s2', x: 3525, y: 294 },
          { id: 'l8_s3', x: 4900, y: 370 }
        ],

        gates: [
          { id: 'l8_g1', x: 5460, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l8_s1', 'l8_s2', 'l8_s3'] }
        ],

        crystals: [
          { x: 422, y: groundY - 110 },
          { x: 810, y: 444 },
          { x: 1015, y: 396 },
          { x: 1585, y: 420 },
          { x: 1780, y: 340 },
          { x: 1988, y: 264 },
          { x: 2355, y: 384 },
          { x: 2628, y: 386 },
          { x: 3125, y: 420 },
          { x: 3538, y: 262 },
          { x: 4705, y: 420 },
          { x: 5580, y: groundY - 58 }
        ],

        pickups: [
          { type: 'wood', x: 250, y: groundY - 26 },
          { type: 'food', x: 615, y: groundY - 26 },
          { type: 'medkit', x: 1365, y: groundY - 26 },
          { type: 'wood', x: 2120, y: groundY - 26 },
          { type: 'food', x: 2900, y: groundY - 26 },
          { type: 'medkit', x: 3720, y: groundY - 26 },
          { type: 'wood', x: 4490, y: groundY - 26 },
          { type: 'food', x: 5080, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1710, y: groundY - 26, healAmount: 30 },
          { x: 3245, y: groundY - 26, healAmount: 30 },
          { x: 4830, y: groundY - 26, healAmount: 30 }
        ],

        worldTrees: [
          { x: 45, y: groundY, scale: 0.88, depth: 1, phase: 0.4 },
          { x: 5880, y: groundY, scale: 1.08, depth: 2, phase: 0.9 }
        ],

        signpost: { x: 180, y: groundY },
        checkpoints: [
          { id: 'l8_cp1', x: 1345, y: groundY },
          { id: 'l8_cp2', x: 2865, y: groundY },
          { id: 'l8_cp3', x: 4465, y: groundY }
        ],
        shelters: [
          { id: 'l8_sh1', type: 'ice_igloo', x: 1390, y: groundY },
          { id: 'l8_sh2', type: 'ice_igloo', x: 2915, y: groundY }
        ],
        landmarks: [
          { type: 'ice_cluster', x: 640, y: groundY, scale: 1.2 },
          { type: 'camp_fire_ring', x: 2885, y: groundY },
          { type: 'lantern_post', x: 5650, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 330, y: groundY, scale: 1.15 },
          { type: 'shard', x: 3030, y: groundY, scale: 1.2 }
        ],

        endpoint: { x: 5710, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelNineSection() {
      const groundY = 562;
      const meta = this.levels[8];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 6400,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 680, height: 190, type: 'ground', surface: 'ice' },
          { x: 1360, y: groundY, width: 920, height: 190, type: 'ground', surface: 'ice' },
          { x: 2960, y: groundY, width: 1020, height: 190, type: 'ground', surface: 'ice' },
          { x: 4620, y: groundY, width: 880, height: 190, type: 'ground', surface: 'ice' },
          { x: 5720, y: groundY, width: 680, height: 190, type: 'ground' }
        ],

        platforms: [
          { x: 750, y: 492, width: 115, height: 24, type: 'cracked_ice' },
          { x: 960, y: 442, width: 125, height: 24, type: 'platform', moveAxis: 'y', range: 68, speed: 2.15, phase: 0.2 },
          { x: 1180, y: 474, width: 115, height: 24, type: 'cracked_ice' },
          { x: 1560, y: 468, width: 125, height: 24, type: 'platform', surface: 'ice' },
          { x: 1755, y: 382, width: 125, height: 24, type: 'cracked_ice' },
          { x: 1950, y: 306, width: 145, height: 24, type: 'platform' },
          { x: 2370, y: 468, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 78, speed: 2.15, phase: 0.5 },
          { x: 2660, y: 432, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 76, speed: 2.2, phase: 1.1 },
          { x: 3180, y: 468, width: 125, height: 24, type: 'platform', surface: 'ice' },
          { x: 3380, y: 382, width: 125, height: 24, type: 'cracked_ice' },
          { x: 3580, y: 304, width: 145, height: 24, type: 'platform' },
          { x: 4070, y: 478, width: 125, height: 24, type: 'platform', moveAxis: 'x', range: 80, speed: 2.2, phase: 0.3 },
          { x: 4355, y: 454, width: 115, height: 24, type: 'cracked_ice' },
          { x: 4840, y: 466, width: 125, height: 24, type: 'platform', surface: 'ice' },
          { x: 5040, y: 382, width: 145, height: 24, type: 'platform' },
          { x: 5560, y: 486, width: 110, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 390, y: groundY - 64, width: 54, height: 64, type: 'ice_pillar' },
          { x: 1475, y: groundY - 72, width: 54, height: 72, type: 'ice_pillar' },
          { x: 3090, y: groundY - 68, width: 54, height: 68, type: 'ice_pillar' },
          { x: 4740, y: groundY - 68, width: 54, height: 68, type: 'ice_pillar' }
        ],

        spikes: [
          { x: 505, y: groundY - 20, width: 92 },
          { x: 1640, y: groundY - 20, width: 94 },
          { x: 3260, y: groundY - 20, width: 96 },
          { x: 4920, y: groundY - 20, width: 96 }
        ],

        fallingIcicles: [
          { x: 1420, y: 195, triggerRange: 95 },
          { x: 2100, y: 195, triggerRange: 95 },
          { x: 3040, y: 195, triggerRange: 95 },
          { x: 3780, y: 195, triggerRange: 95 },
          { x: 4690, y: 195, triggerRange: 95 },
          { x: 5260, y: 195, triggerRange: 95 }
        ],

        patrols: [
          { x: 1840, y: groundY - 30, minX: 1750, maxX: 2140, speed: 190, dir: 1 },
          { x: 3440, y: groundY - 30, minX: 3370, maxX: 3820, speed: 195, dir: -1 },
          { x: 5120, y: groundY - 30, minX: 5030, maxX: 5440, speed: 195, dir: 1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 255, y: groundY - 32, minX: 195, maxX: 370, dir: 1 },
          { type: 'frost_crawler', x: 1880, y: groundY - 32, minX: 1750, maxX: 2160, dir: -1, groupId: 'l9_rift1' },
          { type: 'ice_sentinel', x: 1980, y: 185, minX: 1850, maxX: 2140, dir: -1, fireMode: 'fan', groupId: 'l9_rift1' },
          { type: 'storm_wraith', x: 3320, y: groundY - 220, minX: 3180, maxX: 3640, dir: 1, dropFrostShard: true, groupId: 'l9_rift2' },
          { type: 'frost_crawler', x: 3560, y: groundY - 32, minX: 3370, maxX: 3840, dir: -1, groupId: 'l9_rift2' },
          { type: 'ice_sentinel', x: 3630, y: 188, minX: 3500, maxX: 3800, dir: -1, fireMode: 'burst', groupId: 'l9_rift2' },
          { type: 'ice_sentinel', x: 5070, y: 198, minX: 4940, maxX: 5280, dir: -1, fireMode: 'fan', groupId: 'l9_rift3' },
          { type: 'storm_wraith', x: 5850, y: groundY - 215, minX: 5740, maxX: 6040, dir: -1, dropFrostShard: true }
        ],

        windZones: [
          { x: 740, y: 190, width: 560, height: 370, forceX: -180 },
          { x: 3980, y: 190, width: 580, height: 370, forceX: -185 }
        ],

        coldZones: [
          { x: 1580, y: 205, width: 380, height: 357 },
          { x: 3200, y: 195, width: 440, height: 367 },
          { x: 4840, y: 205, width: 400, height: 357 }
        ],

        switches: [
          { id: 'l9_s1', x: 2010, y: 290 },
          { id: 'l9_s2', x: 3640, y: 288 },
          { id: 'l9_s3', x: 5100, y: 366 }
        ],

        gates: [
          { id: 'l9_g1', x: 2210, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l9_s1'] },
          { id: 'l9_g2', x: 5840, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l9_s2', 'l9_s3'] }
        ],

        crystals: [
          { x: 417, y: groundY - 112 },
          { x: 808, y: 446 },
          { x: 1022, y: 380 },
          { x: 1622, y: 420 },
          { x: 2022, y: 258 },
          { x: 2435, y: 420 },
          { x: 2725, y: 350 },
          { x: 3242, y: 420 },
          { x: 3652, y: 256 },
          { x: 4132, y: 430 },
          { x: 5112, y: 334 },
          { x: 5980, y: groundY - 58 }
        ],

        pickups: [
          { type: 'wood', x: 250, y: groundY - 26 },
          { type: 'food', x: 620, y: groundY - 26 },
          { type: 'medkit', x: 1410, y: groundY - 26 },
          { type: 'wood', x: 2245, y: groundY - 26 },
          { type: 'food', x: 3020, y: groundY - 26 },
          { type: 'medkit', x: 3910, y: groundY - 26 },
          { type: 'wood', x: 4675, y: groundY - 26 },
          { type: 'food', x: 5400, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1745, y: groundY - 26, healAmount: 30 },
          { x: 3365, y: groundY - 26, healAmount: 30 },
          { x: 5030, y: groundY - 26, healAmount: 35 }
        ],

        worldTrees: [
          { x: 45, y: groundY, scale: 0.88, depth: 1, phase: 0.4 },
          { x: 6280, y: groundY, scale: 1.08, depth: 2, phase: 0.7 }
        ],

        signpost: { x: 180, y: groundY },
        checkpoints: [
          { id: 'l9_cp1', x: 1385, y: groundY },
          { id: 'l9_cp2', x: 2985, y: groundY },
          { id: 'l9_cp3', x: 4645, y: groundY }
        ],
        shelters: [
          { id: 'l9_sh1', type: 'stone_bunker', x: 1435, y: groundY },
          { id: 'l9_sh2', type: 'stone_bunker', x: 3035, y: groundY }
        ],
        landmarks: [
          { type: 'ice_cluster', x: 640, y: groundY, scale: 1.2 },
          { type: 'camp_fire_ring', x: 3005, y: groundY },
          { type: 'lantern_post', x: 6040, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 330, y: groundY, scale: 1.15 },
          { type: 'shard', x: 3140, y: groundY, scale: 1.2 }
        ],

        endpoint: { x: 6100, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelTenSection() {
      const groundY = 562;
      const meta = this.levels[9];
      return {
        id: meta.id,
        key: meta.key,
        name: meta.name,
        timeLimit: meta.timeLimit,
        width: 6800,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        groundSegments: [
          { x: 0, y: groundY, width: 680, height: 190, type: 'ground', surface: 'ice' },
          { x: 1380, y: groundY, width: 960, height: 190, type: 'ground', surface: 'ice' },
          { x: 3040, y: groundY, width: 1060, height: 190, type: 'ground', surface: 'ice' },
          { x: 4780, y: groundY, width: 980, height: 190, type: 'ground', surface: 'ice' },
          { x: 6000, y: groundY, width: 800, height: 190, type: 'ground' }
        ],

        platforms: [
          { x: 750, y: 490, width: 115, height: 24, type: 'cracked_ice' },
          { x: 965, y: 442, width: 125, height: 24, type: 'platform', moveAxis: 'x', range: 70, speed: 2.2, phase: 0.2 },
          { x: 1190, y: 476, width: 115, height: 24, type: 'cracked_ice' },
          { x: 1580, y: 468, width: 125, height: 24, type: 'platform', surface: 'ice' },
          { x: 1780, y: 382, width: 125, height: 24, type: 'cracked_ice' },
          { x: 1980, y: 304, width: 145, height: 24, type: 'platform' },
          { x: 2440, y: 462, width: 130, height: 24, type: 'platform', moveAxis: 'y', range: 78, speed: 2.25, phase: 0.4 },
          { x: 2735, y: 432, width: 130, height: 24, type: 'platform', moveAxis: 'x', range: 80, speed: 2.2, phase: 1.3 },
          { x: 3260, y: 468, width: 125, height: 24, type: 'platform', surface: 'ice' },
          { x: 3465, y: 382, width: 125, height: 24, type: 'cracked_ice' },
          { x: 3670, y: 302, width: 150, height: 24, type: 'platform' },
          { x: 4200, y: 476, width: 125, height: 24, type: 'platform', moveAxis: 'x', range: 82, speed: 2.25, phase: 0.3 },
          { x: 4500, y: 452, width: 115, height: 24, type: 'cracked_ice' },
          { x: 5000, y: 468, width: 125, height: 24, type: 'platform', surface: 'ice' },
          { x: 5205, y: 382, width: 125, height: 24, type: 'cracked_ice' },
          { x: 5410, y: 306, width: 150, height: 24, type: 'platform' },
          { x: 5830, y: 486, width: 110, height: 24, type: 'cracked_ice' }
        ],

        obstacles: [
          { x: 390, y: groundY - 64, width: 54, height: 64, type: 'ice_pillar' },
          { x: 1495, y: groundY - 72, width: 54, height: 72, type: 'ice_pillar' },
          { x: 3170, y: groundY - 70, width: 54, height: 70, type: 'ice_pillar' },
          { x: 4900, y: groundY - 70, width: 54, height: 70, type: 'ice_pillar' }
        ],

        spikes: [
          { x: 505, y: groundY - 20, width: 92 },
          { x: 1660, y: groundY - 20, width: 96 },
          { x: 3340, y: groundY - 20, width: 96 },
          { x: 5080, y: groundY - 20, width: 96 }
        ],

        fallingIcicles: [
          { x: 1440, y: 195, triggerRange: 95 },
          { x: 2140, y: 195, triggerRange: 95 },
          { x: 3120, y: 195, triggerRange: 95 },
          { x: 3880, y: 195, triggerRange: 95 },
          { x: 4850, y: 195, triggerRange: 95 },
          { x: 5580, y: 195, triggerRange: 95 }
        ],

        patrols: [
          { x: 1860, y: groundY - 30, minX: 1770, maxX: 2180, speed: 195, dir: 1 },
          { x: 3520, y: groundY - 30, minX: 3450, maxX: 3920, speed: 205, dir: -1 },
          { x: 5260, y: groundY - 30, minX: 5190, maxX: 5620, speed: 205, dir: 1 },
          { x: 6080, y: groundY - 30, minX: 6025, maxX: 6160, speed: 175, dir: 1 }
        ],

        enemies: [
          { type: 'frost_crawler', x: 255, y: groundY - 32, minX: 195, maxX: 370, dir: 1 },
          { type: 'frost_crawler', x: 1900, y: groundY - 32, minX: 1770, maxX: 2200, dir: -1, groupId: 'l10_citadel1' },
          { type: 'ice_sentinel', x: 2010, y: 184, minX: 1880, maxX: 2170, dir: -1, fireMode: 'fan', groupId: 'l10_citadel1' },
          { type: 'storm_wraith', x: 3420, y: groundY - 220, minX: 3260, maxX: 3740, dir: 1, dropFrostShard: true, groupId: 'l10_citadel2' },
          { type: 'frost_crawler', x: 3640, y: groundY - 32, minX: 3450, maxX: 3940, dir: -1, groupId: 'l10_citadel2' },
          { type: 'ice_sentinel', x: 3720, y: 184, minX: 3580, maxX: 3890, dir: -1, fireMode: 'burst', groupId: 'l10_citadel2' },
          { type: 'frost_crawler', x: 5340, y: groundY - 32, minX: 5190, maxX: 5660, dir: -1, groupId: 'l10_citadel3' },
          { type: 'storm_wraith', x: 5360, y: groundY - 220, minX: 5200, maxX: 5620, dir: 1, dropFrostShard: true, groupId: 'l10_citadel3' },
          { type: 'ice_sentinel', x: 5450, y: 186, minX: 5310, maxX: 5620, dir: -1, fireMode: 'fan', groupId: 'l10_citadel3' }
        ],

        windZones: [
          { x: 740, y: 190, width: 580, height: 370, forceX: -185 },
          { x: 4120, y: 190, width: 600, height: 370, forceX: -190 }
        ],

        coldZones: [
          { x: 1600, y: 205, width: 400, height: 357 },
          { x: 3280, y: 195, width: 460, height: 367 },
          { x: 5020, y: 205, width: 440, height: 357 }
        ],

        switches: [
          { id: 'l10_s1', x: 2040, y: 288 },
          { id: 'l10_s2', x: 3730, y: 286 },
          { id: 'l10_s3', x: 5470, y: 290 }
        ],

        gates: [
          { id: 'l10_g1', x: 2260, y: groundY - 360, width: 32, height: 360, requiresSwitches: ['l10_s1'] },
          { id: 'l10_g2', x: 6200, y: groundY - 360, width: 34, height: 360, requiresSwitches: ['l10_s1', 'l10_s2', 'l10_s3'] }
        ],

        crystals: [
          { x: 417, y: groundY - 112 },
          { x: 808, y: 444 },
          { x: 1028, y: 396 },
          { x: 1642, y: 420 },
          { x: 2052, y: 256 },
          { x: 2505, y: 380 },
          { x: 2800, y: 386 },
          { x: 3322, y: 420 },
          { x: 3745, y: 254 },
          { x: 5062, y: 420 },
          { x: 5485, y: 258 },
          { x: 6360, y: groundY - 58 }
        ],

        pickups: [
          { type: 'wood', x: 250, y: groundY - 26 },
          { type: 'food', x: 620, y: groundY - 26 },
          { type: 'medkit', x: 1430, y: groundY - 26 },
          { type: 'wood', x: 2295, y: groundY - 26 },
          { type: 'food', x: 3100, y: groundY - 26 },
          { type: 'medkit', x: 4010, y: groundY - 26 },
          { type: 'wood', x: 4835, y: groundY - 26 },
          { type: 'food', x: 5660, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1765, y: groundY - 26, healAmount: 35 },
          { x: 3445, y: groundY - 26, healAmount: 35 },
          { x: 5185, y: groundY - 26, healAmount: 35 },
          { x: 6290, y: groundY - 26, healAmount: 35 }
        ],

        worldTrees: [
          { x: 45, y: groundY, scale: 0.9, depth: 1, phase: 0.4 },
          { x: 6680, y: groundY, scale: 1.1, depth: 2, phase: 0.8 }
        ],

        signpost: { x: 180, y: groundY },
        checkpoints: [
          { id: 'l10_cp1', x: 1405, y: groundY },
          { id: 'l10_cp2', x: 3065, y: groundY },
          { id: 'l10_cp3', x: 4805, y: groundY }
        ],
        shelters: [
          { id: 'l10_sh1', type: 'stone_bunker', x: 1455, y: groundY },
          { id: 'l10_sh2', type: 'stone_bunker', x: 3115, y: groundY },
          { id: 'l10_sh3', type: 'stone_bunker', x: 4855, y: groundY }
        ],
        landmarks: [
          { type: 'ice_cluster', x: 640, y: groundY, scale: 1.2 },
          { type: 'camp_fire_ring', x: 3085, y: groundY },
          { type: 'lantern_post', x: 6410, y: groundY },
          { type: 'lantern_post', x: 6475, y: groundY }
        ],
        decorProps: [
          { type: 'shard', x: 330, y: groundY, scale: 1.15 },
          { type: 'shard', x: 3220, y: groundY, scale: 1.2 },
          { type: 'shard', x: 4960, y: groundY, scale: 1.2 }
        ],

        endpoint: { x: 6510, y: groundY - 134, width: 78, height: 134 }
      };
    }

    _buildLevelOneSection() {
      const groundY = 562;
      return {
        id: 1,
        name: 'Frostbite Outpost',
        timeLimit: this.levels[0].timeLimit,
        width: 3600,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        // Ground sections separated by small, clearly readable gaps
        groundSegments: [
          { x: 0, y: groundY, width: 860, height: 190, type: 'ground' },
          { x: 990, y: groundY, width: 530, height: 190, type: 'ground' },
          { x: 1655, y: groundY, width: 635, height: 190, type: 'ground' },
          { x: 2430, y: groundY, width: 1170, height: 190, type: 'ground' }
        ],

        // Reachable snow & ice shelf platforms
        platforms: [
          { x: 770, y: 472, width: 150, height: 24, type: 'platform' },
          { x: 1120, y: 454, width: 170, height: 24, type: 'platform' },
          { x: 1330, y: 374, width: 160, height: 24, type: 'platform' },
          { x: 1750, y: 472, width: 120, height: 24, type: 'platform' },
          { x: 1990, y: 428, width: 180, height: 24, type: 'platform' },
          { x: 2540, y: 474, width: 155, height: 24, type: 'platform' },
          { x: 2745, y: 402, width: 175, height: 24, type: 'platform' }
        ],

        // Solid environmental obstacles (ice boulders & frost blocks)
        obstacles: [
          { x: 460, y: groundY - 46, width: 52, height: 46, type: 'boulder' },
          { x: 1890, y: groundY - 68, width: 56, height: 68, type: 'ice_pillar' },
          { x: 2940, y: groundY - 52, width: 54, height: 52, type: 'boulder' }
        ],

        // Gentle beginner Arctic stalker introduction on the final open ground stretch
        enemies: [
          { type: 'frost_crawler', x: 2680, y: groundY - 32, minX: 2540, maxX: 2870, dir: -1, allowLunge: false, allowJump: false, allowPounce: false }
        ],

        // 12 Collectible Ice Crystals along jump arcs and elevated ridges
        crystals: [
          { x: 486, y: groundY - 96 },
          { x: 680, y: groundY - 56 },
          { x: 845, y: 426 },
          { x: 1205, y: 408 },
          { x: 1410, y: 328 },
          { x: 1588, y: 482 },
          { x: 1810, y: 426 },
          { x: 2080, y: 382 },
          { x: 2360, y: 482 },
          { x: 2832, y: 356 },
          { x: 2967, y: groundY - 102 },
          { x: 3140, y: groundY - 56 }
        ],

        // Collectible survival supplies: Food, Wood, and Medical Kits
        pickups: [
          { type: 'food', x: 335, y: groundY - 26 },
          { type: 'wood', x: 590, y: groundY - 26 },
          { type: 'food', x: 1205, y: groundY - 26 },
          { type: 'wood', x: 1410, y: groundY - 26 },
          { type: 'medkit', x: 1455, y: 344 },
          { type: 'wood', x: 1810, y: groundY - 26 },
          { type: 'food', x: 2080, y: groundY - 26 },
          { type: 'medkit', x: 2135, y: 398 },
          { type: 'food', x: 2618, y: 444 },
          { type: 'wood', x: 2832, y: groundY - 26 },
          { type: 'medkit', x: 3210, y: groundY - 26 }
        ],

        healthPickups: [
          { x: 1060, y: groundY - 26, healAmount: 25 },
          { x: 3055, y: groundY - 26, healAmount: 25 }
        ],

        // Decorative world-space pine trees placed on solid ground segments
        worldTrees: [
          { x: 52, y: groundY, scale: 0.95, depth: 1, phase: 0.3 },
          { x: 285, y: groundY, scale: 0.72, depth: 0, phase: 1.2 },
          { x: 615, y: groundY, scale: 0.85, depth: 1, phase: 2.1 },
          { x: 1055, y: groundY, scale: 0.76, depth: 0, phase: 0.8 },
          { x: 1465, y: groundY, scale: 0.9, depth: 1, phase: 1.9 },
          { x: 1705, y: groundY, scale: 0.72, depth: 0, phase: 2.6 },
          { x: 2215, y: groundY, scale: 0.96, depth: 1, phase: 3.3 },
          { x: 2495, y: groundY, scale: 0.8, depth: 0, phase: 1.4 },
          { x: 3060, y: groundY, scale: 0.92, depth: 1, phase: 2.8 },
          { x: 3485, y: groundY, scale: 1.04, depth: 2, phase: 0.5 }
        ],

        signpost: { x: 205, y: groundY },
        checkpoints: [
          { id: 'l1_cp1', x: 1735, y: groundY }
        ],
        shelters: [
          { id: 'l1_sh1', type: 'timber_cabin', x: 1690, y: groundY }
        ],

        // Non-blocking visual landmarks for Phase 05 environmental storytelling
        landmarks: [
          { type: 'supply_camp', x: 74, y: groundY },
          { type: 'lantern_post', x: 172, y: groundY },
          { type: 'stone_cairn', x: 690, y: groundY },
          { type: 'ice_cluster', x: 1028, y: groundY, scale: 1.05 },
          { type: 'ice_cluster', x: 1685, y: groundY, scale: 0.92 },
          { type: 'camp_fire_ring', x: 2475, y: groundY },
          { type: 'ice_cluster', x: 2660, y: groundY, scale: 1.15 },
          { type: 'lantern_post', x: 3185, y: groundY },
          { type: 'lantern_post', x: 3255, y: groundY }
        ],

        // Small decorative rocks, frozen reeds, and ice shards along the snowline
        decorProps: [
          { type: 'shrub', x: 255, y: groundY, scale: 1.0 },
          { type: 'rock', x: 385, y: groundY, scale: 0.9 },
          { type: 'shard', x: 545, y: groundY, scale: 1.0 },
          { type: 'shrub', x: 760, y: groundY, scale: 0.85 },
          { type: 'rock', x: 1105, y: groundY, scale: 0.8 },
          { type: 'shard', x: 1295, y: groundY, scale: 1.1 },
          { type: 'shrub', x: 1490, y: groundY, scale: 0.95 },
          { type: 'rock', x: 1745, y: groundY, scale: 0.9 },
          { type: 'shard', x: 2010, y: groundY, scale: 1.05 },
          { type: 'shrub', x: 2180, y: groundY, scale: 0.9 },
          { type: 'rock', x: 2565, y: groundY, scale: 0.85 },
          { type: 'shard', x: 2775, y: groundY, scale: 1.0 },
          { type: 'shrub', x: 3015, y: groundY, scale: 1.05 },
          { type: 'rock', x: 3425, y: groundY, scale: 0.95 }
        ],

        endpoint: {
          x: 3305,
          y: groundY - 134,
          width: 78,
          height: 134
        }
      };
    }

    update(dt, gameState) {
      if (!this.levelData || !gameState || !gameState.isPlaying()) return;

      const { EVENTS, GAME_STATES } = FrozenExpedition.Config;
      this.animTime += dt;
      this._updateSparkles(dt);

      const playerSystem = this.context.systemRegistry.get('PlayerSystem');
      if (!playerSystem) return;

      const p = playerSystem.player;
      const playerCenterX = p.x + p.width * 0.5;
      const playerCenterY = p.y + p.height * 0.5;

      // 0. Dynamic platforms, cracked ice, traps, wind gusts & puzzle switches/gates
      this._updateMovingPlatforms(dt);
      this._updateCrackedIce(dt, p);
      this._updateWindZones(p);
      this._updatePatrols(dt, playerSystem);
      this._updateSpikes(playerSystem);
      this._updateFallingIcicles(dt, playerSystem);
      this._updateSwitchesAndGates(p);

      // 1. Crystal pickup detection
      for (const crystal of this.crystals) {
        if (crystal.collected) continue;
        const bobY = crystal.y + Math.sin(this.animTime * 3.2 + crystal.phase) * 5;
        const dx = playerCenterX - crystal.x;
        const dy = playerCenterY - bobY;
        const pickupRadius = crystal.radius + 20;

        if (dx * dx + dy * dy <= pickupRadius * pickupRadius) {
          crystal.collected = true;
          this._spawnCrystalSparkles(crystal.x, bobY);

          const collectedCount = this.getCollectedCrystals();
          if (gameState) {
            gameState.crystalsCollected = collectedCount;
          }
          if (this.context.eventBus) {
            this.context.eventBus.emit(EVENTS.CRYSTAL_COLLECTED, {
              crystalId: crystal.id,
              collected: collectedCount,
              total: this.crystals.length
            });
          }
        }
      }

      // 1b. Survival supply pickup detection (food, wood, medical kits)
      const inventorySystem = this.context.systemRegistry.get('InventorySystem');
      for (const pickup of this.pickups) {
        if (pickup.collected) continue;
        const bobY = pickup.y + Math.sin(this.animTime * 2.8 + pickup.phase) * 3.5;
        const dx = playerCenterX - pickup.x;
        const dy = playerCenterY - bobY;
        const pickupRadius = pickup.radius + 20;

        if (dx * dx + dy * dy <= pickupRadius * pickupRadius) {
          pickup.collected = true;
          const burstColors = {
            food: 'rgba(255, 198, 102,',
            wood: 'rgba(222, 162, 104,',
            medkit: 'rgba(255, 118, 128,'
          };
          this._spawnSparkles(
            pickup.x,
            bobY,
            burstColors[pickup.type] || 'rgba(170, 245, 255,'
          );
          if (inventorySystem) {
            inventorySystem.addItem(pickup.type, 1);
          }
        }
      }

      // 1c. Instant Health Pickups (prevent duplicate & full-health collection)
      this._updateHealthPickups(dt, p, playerCenterX, playerCenterY);

      // 1d. Checkpoints (activate once with visual/audio feedback)
      this._updateCheckpoints(dt, p);

      // 1e. Shelters (safe zones, fuel ember smoke & enter/exit/stoke interaction)
      this._updateShelters(dt, p);

      // 2. Progress toward endpoint
      const startX = this.levelData.spawn.x;
      const endX = this.levelData.endpoint.x + this.levelData.endpoint.width * 0.4;
      const rawProgress = (p.x - startX) / Math.max(1, endX - startX);
      const clampedProgress = Math.max(0, Math.min(1, rawProgress));
      if (gameState) {
        gameState.levelProgress = clampedProgress;
      }
      if (this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.LEVEL_PROGRESS, {
          progress: clampedProgress,
          levelName: this.levelData.name
        });
      }

      // 3. Endpoint arrival check (guarded against duplicate triggers)
      const ep = this.levelData.endpoint;
      if (
        !this.endpointReached &&
        p.x + p.width > ep.x &&
        p.x < ep.x + ep.width &&
        p.y + p.height > ep.y &&
        p.y < ep.y + ep.height
      ) {
        this.endpointReached = true;
        gameState.levelProgress = 1;
        const levelCrystals = this.getCollectedCrystals();
        const levelTotalCrystals = this.crystals.length;
        gameState.recordLevelCompletion(levelCrystals, levelTotalCrystals, gameState.activeSeconds);

        const hasNext = this.hasNextLevel();
        const nextLevel = this.getNextLevelInfo();

        if (this.context.eventBus) {
          this.context.eventBus.emit(EVENTS.LEVEL_PROGRESS, {
            progress: 1,
            levelName: this.levelData.name
          });
          this.context.eventBus.emit(EVENTS.LEVEL_COMPLETED, {
            levelId: this.levelData.id,
            levelIndex: this.activeLevelIndex,
            levelName: this.levelData.name,
            isFinalLevel: !hasNext,
            nextLevelId: nextLevel ? nextLevel.id : null,
            nextLevelName: nextLevel ? nextLevel.name : null,
            crystalsCollected: levelCrystals,
            totalCrystals: levelTotalCrystals,
            timeSeconds: gameState.activeSeconds,
            timeRemaining: gameState.levelTimeRemaining,
            expeditionCrystals: gameState.expeditionCrystals,
            expeditionMaxCrystals: gameState.expeditionMaxCrystals,
            expeditionTime: gameState.expeditionTime,
            levelsCleared: gameState.levelsCleared,
            totalLevels: this.levels.length
          });
        }

        if (hasNext) {
          if (this.context.eventBus) {
            this.context.eventBus.emit(EVENTS.LEVEL_TRANSITION_STARTED, {
              fromLevel: this.getCurrentLevelInfo(),
              toLevel: nextLevel
            });
          }
          gameState.setStatus(GAME_STATES.LEVEL_TRANSITION);
        } else {
          gameState.setStatus(GAME_STATES.LEVEL_COMPLETE);
        }
      }
    }

    render(ctx, viewport) {
      if (!this.levelData) return;

      const camera = this.context ? this.context.camera : null;
      const viewLeft = camera ? camera.x : 0;
      const viewWidth = camera ? camera.viewWidth : (viewport ? viewport.width : 1280);
      const viewRight = viewLeft + viewWidth;

      this._renderChasmMist(ctx, viewLeft, viewRight);
      this._renderColdZones(ctx, viewLeft, viewRight);
      this._renderWindZones(ctx, viewLeft, viewRight);
      this._renderLandmarks(ctx, viewLeft, viewRight);
      this._renderWorldTrees(ctx, viewLeft, viewRight);
      this._renderDecorProps(ctx, viewLeft, viewRight);
      this._renderSignpost(ctx);
      this._renderGroundSegments(ctx, viewLeft, viewRight);
      this._renderPlatforms(ctx, viewLeft, viewRight);
      this._renderSwitches(ctx, viewLeft, viewRight);
      this._renderGates(ctx, viewLeft, viewRight);
      this._renderObstacles(ctx, viewLeft, viewRight);
      this._renderSpikes(ctx, viewLeft, viewRight);
      this._renderPatrols(ctx, viewLeft, viewRight);
      this._renderFallingIcicles(ctx, viewLeft, viewRight);
      this._renderShelters(ctx, viewLeft, viewRight);
      this._renderCheckpoints(ctx, viewLeft, viewRight);
      this._renderEndpoint(ctx);
      this._renderCrystals(ctx, viewLeft, viewRight);
      this._renderPickups(ctx, viewLeft, viewRight);
      this._renderHealthPickups(ctx, viewLeft, viewRight);
      this._renderPickupAnimations(ctx);
      this._renderSparkles(ctx);
    }

    _updateMovingPlatforms(dt) {
      for (const plat of this.levelData.platforms) {
        if (!plat.moveAxis) {
          plat.dx = 0;
          plat.dy = 0;
          continue;
        }
        const prevX = plat.x;
        const prevY = plat.y;
        const offset = Math.sin(this.animTime * plat.speed + (plat.phase || 0)) * plat.range;
        if (plat.moveAxis === 'x') {
          plat.x = plat.baseX + offset;
        } else if (plat.moveAxis === 'y') {
          plat.y = plat.baseY + offset;
        }
        plat.dx = plat.x - prevX;
        plat.dy = plat.y - prevY;
      }
    }

    _updateCrackedIce(dt, player) {
      for (const plat of this.levelData.platforms) {
        if (plat.type !== 'cracked_ice') continue;

        if (plat.crackState === 'intact') {
          if (player.isGrounded && player.groundCollider === plat) {
            plat.crackState = 'shaking';
            plat.crackTimer = 0.65;
          }
        } else if (plat.crackState === 'shaking') {
          plat.crackTimer -= dt;
          if (plat.crackTimer <= 0) {
            plat.crackState = 'broken';
            plat.disabled = true;
            plat.crackTimer = 2.6;
            this._spawnSparkles(plat.x + plat.width * 0.5, plat.y + 10, 'rgba(180, 238, 255,');
          }
        } else if (plat.crackState === 'broken') {
          plat.crackTimer -= dt;
          if (plat.crackTimer <= 0) {
            plat.crackState = 'intact';
            plat.disabled = false;
            plat.crackTimer = 0;
          }
        }
      }
    }

    _updateWindZones(player) {
      player.inWindZone = false;
      player.windForceX = 0;
      player.inColdZone = false;
      if (player.inShelter) return;

      for (const wz of this.windZones) {
        if (this._aabbOverlap(player, wz)) {
          player.inWindZone = true;
          player.windForceX = wz.forceX;
          break;
        }
      }

      for (const cz of this.coldZones) {
        if (this._aabbOverlap(player, cz)) {
          player.inColdZone = true;
          break;
        }
      }
    }

    _updatePatrols(dt, playerSystem) {
      const p = playerSystem.player;
      const pCx = p.x + p.width * 0.5;
      const levelId = this.levelData ? this.levelData.id : 1;
      for (const pt of this.patrols) {
        const ptCx = pt.x + pt.width * 0.5;
        const nearPlayer = levelId >= 3 && Math.abs(pCx - ptCx) <= 170 && Math.abs(p.y - pt.y) <= 95;
        const activeSpeed = nearPlayer ? pt.speed * 1.32 : pt.speed;
        pt.x += pt.dir * activeSpeed * dt;
        pt.spin += dt * (nearPlayer ? 7.2 : 4.5) * pt.dir;
        if (pt.x <= pt.minX) {
          pt.x = pt.minX;
          pt.dir = 1;
        } else if (pt.x >= pt.maxX) {
          pt.x = pt.maxX;
          pt.dir = -1;
        }

        if (!p.inShelter && this._aabbOverlap(p, pt)) {
          const knockDir = p.x + p.width * 0.5 < pt.x + pt.width * 0.5 ? -1 : 1;
          playerSystem.hitHazard(20, 'Struck by a patrolling glacier shard.', knockDir * 210, -260);
        }
      }
    }

    _updateSpikes(playerSystem) {
      const p = playerSystem.player;
      for (const sp of this.spikes) {
        const hitbox = {
          x: sp.x + 4,
          y: sp.y + 4,
          width: Math.max(8, sp.width - 8),
          height: sp.height - 4
        };
        if (!p.inShelter && this._aabbOverlap(p, hitbox)) {
          const knockDir = p.x + p.width * 0.5 < sp.x + sp.width * 0.5 ? -1 : 1;
          playerSystem.hitHazard(22, 'Impaled by jagged ice spikes.', knockDir * 170, -285);
        }
      }
    }

    _updateFallingIcicles(dt, playerSystem) {
      const p = playerSystem.player;
      const pCenterX = p.x + p.width * 0.5;
      const groundY = this.levelData.groundY || 562;

      for (const ic of this.fallingIcicles) {
        if (ic.state === 'hanging') {
          if (Math.abs(pCenterX - (ic.x + ic.width * 0.5)) <= ic.triggerRange && p.y > ic.anchorY) {
            ic.state = 'warning';
            ic.timer = 0.32;
          }
        } else if (ic.state === 'warning') {
          ic.timer -= dt;
          if (ic.timer <= 0) {
            ic.state = 'falling';
            ic.vy = 60;
          }
        } else if (ic.state === 'falling') {
          ic.vy += 980 * dt;
          ic.y += ic.vy * dt;
          if (!p.inShelter && this._aabbOverlap(p, ic)) {
            playerSystem.hitHazard(25, 'Hit by a falling glacial icicle.', 0, -200);
            this._spawnSparkles(ic.x + ic.width * 0.5, ic.y + ic.height * 0.5, 'rgba(195, 244, 255,');
            ic.state = 'cooldown';
            ic.timer = 2.8;
          } else if (ic.y + ic.height >= groundY) {
            this._spawnSparkles(ic.x + ic.width * 0.5, groundY - 4, 'rgba(195, 244, 255,');
            ic.state = 'cooldown';
            ic.timer = 2.8;
          }
        } else if (ic.state === 'cooldown') {
          ic.timer -= dt;
          if (ic.timer <= 0) {
            ic.state = 'hanging';
            ic.y = ic.anchorY;
            ic.vy = 0;
          }
        }
      }
    }

    _updateSwitchesAndGates(player) {
      let changed = false;
      for (const sw of this.switches) {
        if (!sw.activated && this._aabbOverlap(player, sw)) {
          sw.activated = true;
          changed = true;
          this._spawnSparkles(sw.x + sw.width * 0.5, sw.y, 'rgba(110, 245, 210,');
        }
      }

      for (const gate of this.gates) {
        if (gate.opened) continue;
        const allActive = gate.requiresSwitches.every((reqId) => {
          const sw = this.switches.find((item) => item.id === reqId);
          return Boolean(sw && sw.activated);
        });
        if (allActive) {
          gate.opened = true;
          gate.disabled = true;
          changed = true;
          this._spawnSparkles(gate.x + gate.width * 0.5, gate.baseY + gate.height - 40, 'rgba(130, 245, 255,');
        }
      }

      if (changed && this.context && this.context.eventBus) {
        this.context.eventBus.emit(FrozenExpedition.Config.EVENTS.LEVEL_OBJECTIVE_UPDATED, {
          text: this.getObjectiveText()
        });
      }
    }

    _aabbOverlap(a, b) {
      return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
      );
    }

    _isVisible(x, width, viewLeft, viewRight, margin = 160) {
      return x + width >= viewLeft - margin && x <= viewRight + margin;
    }

    _renderChasmMist(ctx, viewLeft, viewRight) {
      const segs = this.levelData.groundSegments;
      for (let i = 0; i < segs.length - 1; i += 1) {
        const gapStart = segs[i].x + segs[i].width;
        const gapEnd = segs[i + 1].x;
        const gapW = gapEnd - gapStart;
        if (!this._isVisible(gapStart, gapW, viewLeft, viewRight, 120)) continue;

        const baseY = segs[i].y;
        const drift = Math.sin(this.animTime * 1.4 + i * 1.7) * 8;
        const mistGrad = ctx.createLinearGradient(0, baseY - 12, 0, baseY + 150);
        mistGrad.addColorStop(0, 'rgba(182, 232, 255, 0)');
        mistGrad.addColorStop(0.45, 'rgba(182, 232, 255, 0.22)');
        mistGrad.addColorStop(1, 'rgba(140, 206, 240, 0.35)');
        ctx.fillStyle = mistGrad;
        ctx.fillRect(gapStart - 16 + drift, baseY - 12, gapW + 32, 162);
      }
    }

    _renderLandmarks(ctx, viewLeft, viewRight) {
      if (!this.levelData.landmarks) return;
      for (const lm of this.levelData.landmarks) {
        if (!this._isVisible(lm.x - 80, 160, viewLeft, viewRight, 160)) continue;
        if (lm.type === 'supply_camp') {
          this._drawSupplyCampLandmark(ctx, lm.x, lm.y);
        } else if (lm.type === 'lantern_post') {
          this._drawLanternPost(ctx, lm.x, lm.y);
        } else if (lm.type === 'stone_cairn') {
          this._drawStoneCairn(ctx, lm.x, lm.y);
        } else if (lm.type === 'ice_cluster') {
          this._drawIceFormation(ctx, lm.x, lm.y, lm.scale || 1);
        } else if (lm.type === 'camp_fire_ring') {
          this._drawCampFireRing(ctx, lm.x, lm.y);
        }
      }
    }

    _drawSupplyCampLandmark(ctx, x, y) {
      // Wooden supply sled & crate silhouette at base trailhead
      ctx.fillStyle = '#4e392a';
      ctx.fillRect(x - 24, y - 24, 28, 24);
      ctx.fillStyle = '#654b38';
      ctx.fillRect(x - 22, y - 22, 24, 7);
      ctx.strokeStyle = '#332419';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x - 24, y - 24, 28, 24);

      // Tarpaulin & snow cap
      ctx.fillStyle = '#4f7a8c';
      ctx.beginPath();
      ctx.moveTo(x - 27, y - 24);
      ctx.lineTo(x + 6, y - 24);
      ctx.lineTo(x + 4, y - 16);
      ctx.lineTo(x - 25, y - 16);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#eef8ff';
      ctx.beginPath();
      ctx.ellipse(x - 10, y - 25, 16, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Small upright ski poles leaning beside crate
      ctx.strokeStyle = '#8fa9bc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 12, y);
      ctx.lineTo(x + 5, y - 42);
      ctx.moveTo(x + 18, y);
      ctx.lineTo(x + 11, y - 40);
      ctx.stroke();
    }

    _drawLanternPost(ctx, x, y) {
      const flicker = 0.85 + 0.15 * Math.sin(this.animTime * 6.5 + x * 0.05);
      // Timber post + crossarm
      ctx.fillStyle = '#433328';
      ctx.fillRect(x - 3, y - 62, 6, 62);
      ctx.fillRect(x - 3, y - 60, 20, 4);

      // Snow cap on top
      ctx.fillStyle = '#f2faff';
      ctx.beginPath();
      ctx.ellipse(x + 6, y - 61, 12, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hanging lantern & warm amber aura
      const lx = x + 14;
      const ly = y - 48;
      ctx.strokeStyle = '#253442';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, y - 56);
      ctx.lineTo(lx, ly - 5);
      ctx.stroke();

      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36 * flicker);
      glow.addColorStop(0, 'rgba(255, 228, 145, 0.58)');
      glow.addColorStop(0.45, 'rgba(255, 186, 82, 0.22)');
      glow.addColorStop(1, 'rgba(255, 186, 82, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 36 * flicker, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#233445';
      ctx.fillRect(lx - 4, ly - 6, 8, 12);
      ctx.fillStyle = '#ffe28a';
      ctx.fillRect(lx - 2.5, ly - 4, 5, 8);
    }

    _drawStoneCairn(ctx, x, y) {
      const stones = [
        { dx: 0, dy: -6, rx: 16, ry: 7, color: '#395770' },
        { dx: -1, dy: -16, rx: 12, ry: 6, color: '#456885' },
        { dx: 1, dy: -25, rx: 9, ry: 5, color: '#527896' },
        { dx: 0, dy: -32, rx: 6, ry: 4, color: '#6189a8' }
      ];
      for (const st of stones) {
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.ellipse(x + st.dx, y + st.dy, st.rx, st.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(240, 250, 255, 0.72)';
        ctx.beginPath();
        ctx.ellipse(x + st.dx, y + st.dy - st.ry * 0.45, st.rx * 0.78, st.ry * 0.35, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      }

      // Fluttering orange trail marker ribbon
      const wave = Math.sin(this.animTime * 4.6) * 3;
      ctx.strokeStyle = '#e86a3a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 4, y - 26);
      ctx.quadraticCurveTo(x + 14, y - 26 + wave, x + 21, y - 22 + wave * 0.7);
      ctx.stroke();
    }

    _drawIceFormation(ctx, x, y, scale) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      const spires = [
        { ox: -18, w: 18, h: 46, lean: -6 },
        { ox: 0, w: 24, h: 68, lean: 4 },
        { ox: 18, w: 16, h: 38, lean: 7 }
      ];
      for (const sp of spires) {
        const grad = ctx.createLinearGradient(sp.ox, -sp.h, sp.ox, 0);
        grad.addColorStop(0, 'rgba(205, 248, 255, 0.85)');
        grad.addColorStop(0.55, 'rgba(104, 198, 236, 0.72)');
        grad.addColorStop(1, 'rgba(46, 118, 162, 0.82)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sp.ox - sp.w * 0.5, 2);
        ctx.lineTo(sp.ox + sp.lean, -sp.h);
        ctx.lineTo(sp.ox + sp.w * 0.5, 2);
        ctx.closePath();
        ctx.fill();

        // Crisp translucent highlight facet
        ctx.fillStyle = 'rgba(245, 253, 255, 0.45)';
        ctx.beginPath();
        ctx.moveTo(sp.ox + sp.lean, -sp.h);
        ctx.lineTo(sp.ox + sp.w * 0.14, 2);
        ctx.lineTo(sp.ox - sp.w * 0.22, 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawCampFireRing(ctx, x, y) {
      // Survey flag pole behind fire ring
      ctx.fillStyle = '#384c5e';
      ctx.fillRect(x + 18, y - 54, 3, 54);
      const wave = Math.sin(this.animTime * 5.0 + 1.2) * 3.5;
      ctx.fillStyle = '#d94e34';
      ctx.beginPath();
      ctx.moveTo(x + 21, y - 53);
      ctx.quadraticCurveTo(x + 34, y - 54 + wave, x + 44, y - 47 + wave * 0.6);
      ctx.lineTo(x + 21, y - 41);
      ctx.closePath();
      ctx.fill();

      // Charred logs inside snow-dusted stone ring
      ctx.fillStyle = '#3d2c24';
      ctx.fillRect(x - 10, y - 7, 20, 5);
      ctx.fillStyle = '#2a1f1a';
      ctx.fillRect(x - 6, y - 10, 14, 4);

      for (let i = -2; i <= 2; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#46627a' : '#354f66';
        ctx.beginPath();
        ctx.ellipse(x + i * 7, y - 2, 5, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _renderDecorProps(ctx, viewLeft, viewRight) {
      if (!this.levelData.decorProps) return;
      for (const prop of this.levelData.decorProps) {
        if (!this._isVisible(prop.x - 24, 48, viewLeft, viewRight, 120)) continue;
        if (prop.type === 'rock') {
          this._drawDecorRock(ctx, prop.x, prop.y, prop.scale || 1);
        } else if (prop.type === 'shrub') {
          this._drawFrozenShrub(ctx, prop.x, prop.y, prop.scale || 1);
        } else if (prop.type === 'shard') {
          this._drawSmallIceShard(ctx, prop.x, prop.y, prop.scale || 1);
        }
      }
    }

    _drawDecorRock(ctx, x, y, scale) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#35536d';
      ctx.beginPath();
      ctx.moveTo(-14, 2);
      ctx.lineTo(-9, -11);
      ctx.lineTo(3, -14);
      ctx.lineTo(14, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#eef8ff';
      ctx.beginPath();
      ctx.moveTo(-9, -11);
      ctx.lineTo(3, -14);
      ctx.lineTo(10, -5);
      ctx.lineTo(-3, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawFrozenShrub(ctx, x, y, scale) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      const blades = [-0.45, -0.15, 0.18, 0.48];
      for (const ang of blades) {
        ctx.strokeStyle = '#48768f';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.quadraticCurveTo(Math.sin(ang) * 10, -10, Math.sin(ang) * 16, -18);
        ctx.stroke();

        ctx.fillStyle = '#e7f6ff';
        ctx.beginPath();
        ctx.arc(Math.sin(ang) * 16, -18, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawSmallIceShard(ctx, x, y, scale) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(130, 218, 248, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(-1, -18);
      ctx.lineTo(6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(236, 251, 255, 0.72)';
      ctx.beginPath();
      ctx.moveTo(-1, -18);
      ctx.lineTo(2, 2);
      ctx.lineTo(-3, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _renderWorldTrees(ctx, viewLeft, viewRight) {
      const arcticRenderer = this.context ? this.context.arcticRenderer : null;
      if (!arcticRenderer) return;

      for (const tree of this.levelData.worldTrees) {
        if (!this._isVisible(tree.x - 60, 120, viewLeft, viewRight, 160)) continue;
        const sway = Math.sin(this.animTime * 1.2 + tree.phase) * (2.4 * tree.scale);
        arcticRenderer.drawPineTree(
          ctx,
          tree.x,
          tree.y + 4,
          122 * tree.scale,
          sway,
          tree.depth
        );
      }
    }

    _renderSignpost(ctx) {
      const { x, y } = this.levelData.signpost;
      // Post
      ctx.fillStyle = '#4e3b2e';
      ctx.fillRect(x - 4, y - 46, 8, 48);

      // Snow cap on post
      ctx.fillStyle = '#f2faff';
      ctx.beginPath();
      ctx.ellipse(x, y - 46, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Arrow board
      ctx.fillStyle = '#6c523e';
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 40);
      ctx.lineTo(x + 22, y - 40);
      ctx.lineTo(x + 32, y - 32);
      ctx.lineTo(x + 22, y - 24);
      ctx.lineTo(x - 18, y - 24);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#332419';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Painted directional chevron
      ctx.strokeStyle = '#cbeeff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 35);
      ctx.lineTo(x + 12, y - 32);
      ctx.lineTo(x - 4, y - 29);
      ctx.stroke();
    }

    _renderGroundSegments(ctx, viewLeft, viewRight) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;

      for (const seg of this.levelData.groundSegments) {
        if (!this._isVisible(seg.x, seg.width, viewLeft, viewRight, 80)) continue;

        // Subsurface permafrost cliff face
        const earthGrad = ctx.createLinearGradient(0, seg.y, 0, seg.y + seg.height);
        earthGrad.addColorStop(0, '#345d80');
        earthGrad.addColorStop(0.28, P.groundSubsurface);
        earthGrad.addColorStop(1, P.groundDeep);
        ctx.fillStyle = earthGrad;
        ctx.fillRect(seg.x, seg.y + 12, seg.width, seg.height);

        // Permafrost rock strata & frozen ice veins
        ctx.fillStyle = 'rgba(130, 194, 232, 0.14)';
        ctx.fillRect(seg.x + 8, seg.y + 42, seg.width - 16, 8);
        ctx.fillStyle = 'rgba(12, 28, 44, 0.24)';
        ctx.fillRect(seg.x + 10, seg.y + 78, seg.width - 20, 12);

        // Chasm cliff-edge shading
        ctx.fillStyle = 'rgba(11, 28, 44, 0.38)';
        ctx.fillRect(seg.x, seg.y + 12, 12, seg.height);
        ctx.fillRect(seg.x + seg.width - 12, seg.y + 12, 12, seg.height);

        // Hanging icicles along chasm edges
        if (seg.x > 0) {
          this._drawEdgeIcicles(ctx, seg.x + 4, seg.y + 18, 3);
        }
        if (seg.x + seg.width < this.levelData.width) {
          this._drawEdgeIcicles(ctx, seg.x + seg.width - 24, seg.y + 18, 3);
        }

        // Top snow blanket OR glossy slippery ice surface
        const isIce = seg.surface === 'ice';
        const snowGrad = ctx.createLinearGradient(0, seg.y, 0, seg.y + 24);
        if (isIce) {
          snowGrad.addColorStop(0, '#c8f4ff');
          snowGrad.addColorStop(1, '#58b4e3');
        } else {
          snowGrad.addColorStop(0, P.groundFront);
          snowGrad.addColorStop(1, P.groundBack);
        }
        ctx.fillStyle = snowGrad;

        ctx.beginPath();
        ctx.moveTo(seg.x, seg.y + 18);
        ctx.lineTo(seg.x, seg.y + 3);
        ctx.quadraticCurveTo(seg.x + 8, seg.y, seg.x + 18, seg.y);
        ctx.lineTo(seg.x + seg.width - 18, seg.y);
        ctx.quadraticCurveTo(seg.x + seg.width - 8, seg.y, seg.x + seg.width, seg.y + 3);
        ctx.lineTo(seg.x + seg.width, seg.y + 18);

        // Scalloped snow overhang along cliff
        const step = 36;
        for (let sx = seg.x + seg.width; sx > seg.x; sx -= step) {
          const nextX = Math.max(seg.x, sx - step);
          const midX = (sx + nextX) * 0.5;
          ctx.quadraticCurveTo(midX, seg.y + 25, nextX, seg.y + 18);
        }
        ctx.closePath();
        ctx.fill();

        // Subtle snow-crust contour shadow & specular rim
        ctx.strokeStyle = 'rgba(145, 198, 232, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(seg.x + 14, seg.y + 9);
        ctx.lineTo(seg.x + seg.width - 14, seg.y + 9);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(seg.x + 6, seg.y + 1);
        ctx.lineTo(seg.x + seg.width - 6, seg.y + 1);
        ctx.stroke();
      }
    }

    _drawEdgeIcicles(ctx, startX, startY, count) {
      for (let i = 0; i < count; i += 1) {
        const ix = startX + i * 8;
        const ih = 11 + ((i * 7) % 10);
        ctx.fillStyle = 'rgba(176, 232, 255, 0.78)';
        ctx.beginPath();
        ctx.moveTo(ix, startY);
        ctx.lineTo(ix + 6, startY);
        ctx.lineTo(ix + 3, startY + ih);
        ctx.closePath();
        ctx.fill();
      }
    }

    _renderPlatforms(ctx, viewLeft, viewRight) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;

      for (const plat of this.levelData.platforms) {
        if (!this._isVisible(plat.x, plat.width, viewLeft, viewRight, 80)) continue;

        if (plat.type === 'cracked_ice' && plat.crackState === 'broken') {
          ctx.strokeStyle = 'rgba(165, 228, 255, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(plat.x + 2, plat.y + 2, plat.width - 4, plat.height - 4);
          continue;
        }

        const shakeX =
          plat.type === 'cracked_ice' && plat.crackState === 'shaking'
            ? Math.sin(this.animTime * 48) * 3.5
            : 0;
        const px = plat.x + shakeX;
        const py = plat.y;

        // Hanging icicles underneath platform
        const icicleCount = Math.max(3, Math.floor(plat.width / 34));
        for (let i = 0; i < icicleCount; i += 1) {
          const ix = px + 16 + i * ((plat.width - 32) / Math.max(1, icicleCount - 1));
          const ih = 8 + (i % 3) * 4;
          ctx.fillStyle = 'rgba(176, 232, 255, 0.72)';
          ctx.beginPath();
          ctx.moveTo(ix - 3, py + plat.height - 1);
          ctx.lineTo(ix + 3, py + plat.height - 1);
          ctx.lineTo(ix, py + plat.height + ih);
          ctx.closePath();
          ctx.fill();
        }

        // Glacial underside
        const iceGrad = ctx.createLinearGradient(0, py + 6, 0, py + plat.height);
        iceGrad.addColorStop(0, P.platformIce);
        iceGrad.addColorStop(1, P.platformDeep);
        ctx.fillStyle = iceGrad;

        ctx.beginPath();
        ctx.moveTo(px + 4, py + 8);
        ctx.lineTo(px + plat.width - 4, py + 8);
        ctx.lineTo(px + plat.width - 10, py + plat.height);
        ctx.lineTo(px + 10, py + plat.height);
        ctx.closePath();
        ctx.fill();

        // Faceted ice shine
        ctx.fillStyle = 'rgba(210, 246, 255, 0.3)';
        ctx.beginPath();
        ctx.moveTo(px + 16, py + 9);
        ctx.lineTo(px + 44, py + 9);
        ctx.lineTo(px + 34, py + plat.height);
        ctx.lineTo(px + 14, py + plat.height);
        ctx.closePath();
        ctx.fill();

        // Top crust: glossy blue for ice, warm glowing stripe for moving, fractured for cracked_ice
        ctx.fillStyle = plat.surface === 'ice' ? '#9be8ff' : plat.type === 'cracked_ice' ? '#bfe6fa' : P.groundFront;
        ctx.beginPath();
        ctx.roundRect
          ? ctx.roundRect(px, py, plat.width, 11, 5)
          : ctx.rect(px, py, plat.width, 11);
        ctx.fill();

        if (plat.type === 'cracked_ice') {
          ctx.strokeStyle = '#285e82';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(px + plat.width * 0.28, py + 1);
          ctx.lineTo(px + plat.width * 0.36, py + 10);
          ctx.lineTo(px + plat.width * 0.44, py + 18);
          ctx.moveTo(px + plat.width * 0.68, py + 1);
          ctx.lineTo(px + plat.width * 0.62, py + 12);
          ctx.stroke();
        }

        if (plat.moveAxis) {
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(px + plat.width * 0.5 - 12, py + plat.height - 5, 24, 3);
        }

        // Rim highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px + 6, py + 1.5);
        ctx.lineTo(px + plat.width - 6, py + 1.5);
        ctx.stroke();
      }
    }

    _renderColdZones(ctx, viewLeft, viewRight) {
      for (const cz of this.coldZones) {
        if (!this._isVisible(cz.x, cz.width, viewLeft, viewRight, 80)) continue;
        const grad = ctx.createLinearGradient(0, cz.y, 0, cz.y + cz.height);
        grad.addColorStop(0, 'rgba(128, 214, 255, 0)');
        grad.addColorStop(0.55, 'rgba(128, 214, 255, 0.1)');
        grad.addColorStop(1, 'rgba(156, 232, 255, 0.24)');
        ctx.fillStyle = grad;
        ctx.fillRect(cz.x, cz.y, cz.width, cz.height);

        ctx.fillStyle = 'rgba(220, 248, 255, 0.45)';
        for (let i = 0; i < 6; i += 1) {
          const px = cz.x + ((i * 67 + this.animTime * 22) % cz.width);
          const py = cz.y + cz.height - 24 - ((i * 43 + this.animTime * 18) % 90);
          ctx.beginPath();
          ctx.arc(px, py, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _renderWindZones(ctx, viewLeft, viewRight) {
      for (const wz of this.windZones) {
        if (!this._isVisible(wz.x, wz.width, viewLeft, viewRight, 80)) continue;
        const grad = ctx.createLinearGradient(wz.x, 0, wz.x + wz.width, 0);
        grad.addColorStop(0, 'rgba(170, 232, 255, 0)');
        grad.addColorStop(0.5, 'rgba(170, 232, 255, 0.14)');
        grad.addColorStop(1, 'rgba(170, 232, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(wz.x, wz.y, wz.width, wz.height);

        ctx.strokeStyle = 'rgba(225, 248, 255, 0.42)';
        ctx.lineWidth = 1.6;
        const dir = wz.forceX < 0 ? -1 : 1;
        for (let i = 0; i < 6; i += 1) {
          const offset = ((this.animTime * 210 + i * 75) % wz.width);
          const sx = dir < 0 ? wz.x + wz.width - offset : wz.x + offset;
          const sy = wz.y + 40 + i * 48;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + dir * 42, sy - 4);
          ctx.stroke();
        }
      }
    }

    _renderSpikes(ctx, viewLeft, viewRight) {
      for (const sp of this.spikes) {
        if (!this._isVisible(sp.x, sp.width, viewLeft, viewRight, 60)) continue;
        const toothW = 14;
        const count = Math.max(2, Math.floor(sp.width / toothW));
        const step = sp.width / count;

        for (let i = 0; i < count; i += 1) {
          const sx = sp.x + i * step;
          ctx.fillStyle = '#5bbce8';
          ctx.beginPath();
          ctx.moveTo(sx, sp.y + sp.height);
          ctx.lineTo(sx + step * 0.5, sp.y);
          ctx.lineTo(sx + step, sp.y + sp.height);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#dff7ff';
          ctx.beginPath();
          ctx.moveTo(sx + step * 0.5, sp.y);
          ctx.lineTo(sx + step * 0.55, sp.y + sp.height);
          ctx.lineTo(sx + 2, sp.y + sp.height);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    _renderPatrols(ctx, viewLeft, viewRight) {
      for (const pt of this.patrols) {
        if (!this._isVisible(pt.x, pt.width, viewLeft, viewRight, 60)) continue;
        const cx = pt.x + pt.width * 0.5;
        const cy = pt.y + pt.height * 0.5;
        const r = pt.width * 0.48;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(pt.spin);

        // Jagged rotating ice shard hazard
        ctx.fillStyle = '#3399cc';
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const ang = (Math.PI * 2 * i) / 8;
          const rad = i % 2 === 0 ? r * 1.15 : r * 0.68;
          const vx = Math.cos(ang) * rad;
          const vy = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    _renderFallingIcicles(ctx, viewLeft, viewRight) {
      for (const ic of this.fallingIcicles) {
        if (ic.state === 'cooldown') continue;
        if (!this._isVisible(ic.x, ic.width, viewLeft, viewRight, 60)) continue;
        const jitter = ic.state === 'warning' ? Math.sin(this.animTime * 55) * 2.5 : 0;
        const ix = ic.x + jitter;

        ctx.fillStyle = '#9be8ff';
        ctx.beginPath();
        ctx.moveTo(ix, ic.y);
        ctx.lineTo(ix + ic.width, ic.y);
        ctx.lineTo(ix + ic.width * 0.5, ic.y + ic.height);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#eefbff';
        ctx.beginPath();
        ctx.moveTo(ix + 3, ic.y);
        ctx.lineTo(ix + ic.width * 0.55, ic.y);
        ctx.lineTo(ix + ic.width * 0.5, ic.y + ic.height * 0.85);
        ctx.closePath();
        ctx.fill();
      }
    }

    _renderSwitches(ctx, viewLeft, viewRight) {
      for (const sw of this.switches) {
        if (!this._isVisible(sw.x, sw.width, viewLeft, viewRight, 60)) continue;
        const cx = sw.x + sw.width * 0.5;
        ctx.fillStyle = '#334e68';
        ctx.fillRect(sw.x, sw.y + 8, sw.width, 8);

        ctx.fillStyle = sw.activated ? '#4ef2b8' : '#ff7b54';
        ctx.fillRect(sw.x + 5, sw.y + (sw.activated ? 5 : 2), sw.width - 10, sw.activated ? 4 : 7);

        // Pulsing beacon crystal above switch so players spot it cleanly
        const bob = Math.sin(this.animTime * 4) * 3;
        ctx.fillStyle = sw.activated ? 'rgba(78, 242, 184, 0.85)' : 'rgba(255, 166, 102, 0.9)';
        ctx.beginPath();
        ctx.moveTo(cx, sw.y - 22 + bob);
        ctx.lineTo(cx + 6, sw.y - 14 + bob);
        ctx.lineTo(cx, sw.y - 6 + bob);
        ctx.lineTo(cx - 6, sw.y - 14 + bob);
        ctx.closePath();
        ctx.fill();
      }
    }

    _renderGates(ctx, viewLeft, viewRight) {
      for (const gate of this.gates) {
        if (gate.opened) continue;
        if (!this._isVisible(gate.x, gate.width, viewLeft, viewRight, 80)) continue;

        const grad = ctx.createLinearGradient(gate.x, gate.y, gate.x + gate.width, gate.y + gate.height);
        grad.addColorStop(0, 'rgba(130, 224, 255, 0.88)');
        grad.addColorStop(1, 'rgba(36, 98, 145, 0.94)');
        ctx.fillStyle = grad;
        ctx.fillRect(gate.x, gate.y, gate.width, gate.height);

        ctx.strokeStyle = '#ff9f68';
        ctx.lineWidth = 2;
        ctx.strokeRect(gate.x + 2, gate.y + 2, gate.width - 4, gate.height - 4);

        // Lock rune nodes showing required switch states
        const reqs = gate.requiresSwitches || [];
        const cx = gate.x + gate.width * 0.5;
        for (let i = 0; i < reqs.length; i += 1) {
          const sw = this.switches.find((item) => item.id === reqs[i]);
          const active = Boolean(sw && sw.activated);
          ctx.fillStyle = active ? '#4ef2b8' : '#ffd166';
          ctx.beginPath();
          ctx.arc(cx, gate.y + gate.height - 72 - i * 22, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _renderObstacles(ctx, viewLeft, viewRight) {
      for (const obs of this.levelData.obstacles) {
        if (!this._isVisible(obs.x, obs.width, viewLeft, viewRight, 80)) continue;
        if (obs.type === 'ice_pillar') {
          // Translucent jagged ice block
          const grad = ctx.createLinearGradient(obs.x, obs.y, obs.x + obs.width, obs.y + obs.height);
          grad.addColorStop(0, '#b5f0ff');
          grad.addColorStop(0.55, '#4da8d8');
          grad.addColorStop(1, '#23597e');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(obs.x + 3, obs.y + obs.height);
          ctx.lineTo(obs.x, obs.y + 10);
          ctx.lineTo(obs.x + obs.width * 0.25, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.78, obs.y + 4);
          ctx.lineTo(obs.x + obs.width, obs.y + 14);
          ctx.lineTo(obs.x + obs.width - 2, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Ice facet highlight
          ctx.fillStyle = 'rgba(235, 251, 255, 0.48)';
          ctx.beginPath();
          ctx.moveTo(obs.x + obs.width * 0.25, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.56, obs.y + 3);
          ctx.lineTo(obs.x + obs.width * 0.42, obs.y + obs.height);
          ctx.lineTo(obs.x + obs.width * 0.14, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Snow drift mound at base
          ctx.fillStyle = '#eef8ff';
          ctx.beginPath();
          ctx.ellipse(obs.x + obs.width * 0.5, obs.y + obs.height, obs.width * 0.58, 5.5, 0, Math.PI, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(218, 246, 255, 0.75)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(obs.x + 1, obs.y + 10, obs.width - 2, obs.height - 10);
        } else {
          // Snow-capped arctic rock boulder
          ctx.fillStyle = '#33526c';
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y + obs.height);
          ctx.lineTo(obs.x + 5, obs.y + 14);
          ctx.lineTo(obs.x + obs.width * 0.38, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.82, obs.y + 6);
          ctx.lineTo(obs.x + obs.width, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Chiseled rock highlight face
          ctx.fillStyle = '#486b88';
          ctx.beginPath();
          ctx.moveTo(obs.x + obs.width * 0.38, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.82, obs.y + 6);
          ctx.lineTo(obs.x + obs.width * 0.65, obs.y + obs.height);
          ctx.lineTo(obs.x + obs.width * 0.3, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Snow cap
          ctx.fillStyle = '#eef8ff';
          ctx.beginPath();
          ctx.moveTo(obs.x + 5, obs.y + 14);
          ctx.lineTo(obs.x + obs.width * 0.38, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.82, obs.y + 6);
          ctx.lineTo(obs.x + obs.width * 0.9, obs.y + 18);
          ctx.quadraticCurveTo(
            obs.x + obs.width * 0.48,
            obs.y + 13,
            obs.x + 5,
            obs.y + 18
          );
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    _renderCrystals(ctx, viewLeft, viewRight) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;

      for (const crystal of this.crystals) {
        if (crystal.collected) continue;
        if (!this._isVisible(crystal.x - 30, 60, viewLeft, viewRight, 80)) continue;
        const cy = crystal.y + Math.sin(this.animTime * 3.2 + crystal.phase) * 5;
        const cx = crystal.x;
        const r = crystal.radius;

        // Soft ambient glow
        const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 2.1);
        glow.addColorStop(0, 'rgba(130, 240, 255, 0.55)');
        glow.addColorStop(1, 'rgba(78, 217, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
        ctx.fill();

        // Outer crystal diamond
        ctx.fillStyle = P.crystalMid;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.68, cy - r * 0.15);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.68, cy - r * 0.15);
        ctx.closePath();
        ctx.fill();

        // Bright inner facet
        ctx.fillStyle = P.crystalCore;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.25, cy - r * 0.15);
        ctx.lineTo(cx, cy + r * 0.72);
        ctx.lineTo(cx - r * 0.32, cy - r * 0.15);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.68, cy - r * 0.15);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.68, cy - r * 0.15);
        ctx.closePath();
        ctx.stroke();
      }
    }

    /**
     * Safely reset cracked platforms and nearby icicles/patrols around a respawn point.
     * @param {number} spawnX
     * @param {number} [safeRadius=460]
     */
    resetHazardsNearPoint(spawnX, safeRadius = 460) {
      if (this.levelData && Array.isArray(this.levelData.platforms)) {
        for (const plat of this.levelData.platforms) {
          if (plat.type === 'cracked_ice') {
            plat.crackState = 'intact';
            plat.disabled = false;
            plat.crackTimer = 0;
          }
        }
      }

      for (const ic of this.fallingIcicles) {
        if (Math.abs(ic.x - spawnX) <= safeRadius) {
          ic.state = 'hanging';
          ic.y = ic.anchorY;
          ic.vy = 0;
          ic.timer = 0;
        }
      }

      for (const pt of this.patrols) {
        const minDist = Math.min(Math.abs(pt.x - spawnX), Math.abs(pt.baseX - spawnX));
        if (minDist <= safeRadius) {
          let safeX = pt.baseX;
          if (Math.abs(safeX - spawnX) < 150 && typeof pt.minX === 'number' && typeof pt.maxX === 'number') {
            safeX = Math.abs(pt.minX - spawnX) > Math.abs(pt.maxX - spawnX) ? pt.minX : pt.maxX;
          }
          pt.x = safeX;
          pt.dir = pt.baseDir || 1;
        }
      }
    }

    _updateShelters(dt, player) {
      this.nearShelterId = null;
      if (!player || player.isDead) return;

      const input = this.context ? this.context.inputManager : null;
      for (const sh of this.shelters) {
        const doorBox = {
          x: sh.x - sh.width * 0.55,
          y: sh.y - sh.height,
          width: sh.width * 1.1,
          height: sh.height + 8
        };
        if (this._aabbOverlap(player, doorBox)) {
          this.nearShelterId = sh.id;
        }
        if (sh.fuel > 0) {
          sh.smokeTimer += dt;
          if (sh.smokeTimer >= (sh.occupied ? 0.34 : 0.72)) {
            sh.smokeTimer = 0;
            this.sparkleParticles.push({
              x: sh.x + (sh.type === 'timber_cabin' ? 24 : 0) + (Math.random() - 0.5) * 6,
              y: sh.y - sh.height - 4,
              vx: (Math.random() - 0.5) * 14,
              vy: -24 - Math.random() * 14,
              radius: 2.8 + Math.random() * 1.8,
              life: 0.75,
              maxLife: 0.75,
              colorPrefix: sh.occupied ? 'rgba(255, 224, 152,' : 'rgba(220, 240, 255,'
            });
          }
        }
      }

      if (!input) return;
      if (input.justPressed('interact')) {
        this.toggleShelterForPlayer();
        return;
      }
      if (
        player.inShelter &&
        (player.shelterLockTimer || 0) <= 0 &&
        (input.justPressed('jump') || Math.abs(input.getHorizontalAxis()) > 0)
      ) {
        this.exitShelter(player);
        return;
      }
      if (input.justPressed('stokeShelter')) {
        this.stokeActiveOrNearShelter();
      }
    }

    _renderShelters(ctx, viewLeft, viewRight) {
      for (const sh of this.shelters) {
        if (!this._isVisible(sh.x - sh.width * 0.7, sh.width * 1.4, viewLeft, viewRight, 120)) continue;
        const lit = sh.fuel > 0;
        const flicker = 0.78 + 0.22 * Math.sin(this.animTime * 6.4 + sh.x * 0.02);

        // Warm protective aura when lit or occupied
        if (lit || sh.occupied) {
          const halo = ctx.createRadialGradient(sh.x, sh.y - sh.height * 0.45, 8, sh.x, sh.y - sh.height * 0.45, sh.width * 0.85);
          halo.addColorStop(0, sh.occupied ? `rgba(255, 206, 114, ${(0.36 * flicker).toFixed(3)})` : `rgba(255, 198, 108, ${(0.2 * flicker).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(255, 198, 108, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sh.x, sh.y - sh.height * 0.45, sh.width * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }

        if (sh.type === 'ice_igloo') {
          this._drawIceIgloo(ctx, sh, lit, flicker);
        } else if (sh.type === 'research_tent') {
          this._drawResearchTent(ctx, sh, lit, flicker);
        } else if (sh.type === 'stone_bunker') {
          this._drawStoneBunker(ctx, sh, lit, flicker);
        } else {
          this._drawTimberCabin(ctx, sh, lit, flicker);
        }

        // Fuel gauge & interaction prompt above shelter when player is nearby or inside
        if (this.nearShelterId === sh.id || sh.occupied) {
          const barW = 54;
          const barX = sh.x - barW * 0.5;
          const barY = sh.y - sh.height - 22;
          ctx.fillStyle = 'rgba(8, 22, 38, 0.82)';
          ctx.fillRect(barX - 2, barY - 2, barW + 4, 9);
          ctx.fillStyle = lit ? '#ffbe55' : '#64859e';
          ctx.fillRect(barX, barY, barW * Math.max(0, Math.min(1, sh.fuel / Math.max(1, sh.maxFuel))), 5);
        }
      }
    }

    _drawTimberCabin(ctx, sh, lit, flicker) {
      const left = sh.x - sh.width * 0.5;
      const top = sh.y - sh.height;
      // Chimney
      ctx.fillStyle = '#4f5d6e';
      ctx.fillRect(sh.x + 18, top - 10, 14, 28);
      // Timber walls
      ctx.fillStyle = '#6c472d';
      ctx.fillRect(left + 8, top + 24, sh.width - 16, sh.height - 24);
      ctx.fillStyle = '#533520';
      ctx.fillRect(left + 8, top + 24, sh.width - 16, 6);
      // Pitched roof + snow cap
      ctx.fillStyle = '#3b281c';
      ctx.beginPath();
      ctx.moveTo(left, top + 28);
      ctx.lineTo(sh.x, top);
      ctx.lineTo(left + sh.width, top + 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#eef8ff';
      ctx.beginPath();
      ctx.moveTo(left + 2, top + 25);
      ctx.lineTo(sh.x, top - 3);
      ctx.lineTo(left + sh.width - 2, top + 25);
      ctx.lineTo(sh.x, top + 8);
      ctx.closePath();
      ctx.fill();
      // Doorway & warm window
      ctx.fillStyle = lit ? `rgba(255, 206, 108, ${(0.85 * flicker).toFixed(2)})` : '#25394a';
      ctx.fillRect(sh.x - 28, sh.y - 40, 22, 40);
      ctx.fillRect(sh.x + 8, sh.y - 38, 22, 18);
      ctx.strokeStyle = '#322014';
      ctx.lineWidth = 2;
      ctx.strokeRect(sh.x + 8, sh.y - 38, 22, 18);
    }

    _drawIceIgloo(ctx, sh, lit, flicker) {
      const r = sh.width * 0.46;
      const baseY = sh.y;
      ctx.fillStyle = '#8ad6f5';
      ctx.beginPath();
      ctx.arc(sh.x, baseY, r, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#d8f5ff';
      ctx.beginPath();
      ctx.arc(sh.x - 6, baseY - 2, r * 0.82, Math.PI, Math.PI * 1.75);
      ctx.lineTo(sh.x, baseY);
      ctx.closePath();
      ctx.fill();

      // Entrance arch glow
      ctx.fillStyle = lit ? `rgba(255, 212, 128, ${(0.88 * flicker).toFixed(2)})` : '#285270';
      ctx.beginPath();
      ctx.arc(sh.x, baseY, 17, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e8fbff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sh.x, baseY, r, Math.PI, 0);
      ctx.stroke();
    }

    _drawResearchTent(ctx, sh, lit, flicker) {
      const left = sh.x - sh.width * 0.5;
      const top = sh.y - sh.height;
      // Storm guy-lines
      ctx.strokeStyle = 'rgba(216, 240, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(left + 12, top + 24);
      ctx.lineTo(left - 6, sh.y);
      ctx.moveTo(left + sh.width - 12, top + 24);
      ctx.lineTo(left + sh.width + 6, sh.y);
      ctx.stroke();

      // Orange thermal canvas dome
      ctx.fillStyle = '#d9622b';
      ctx.beginPath();
      ctx.moveTo(left + 6, sh.y);
      ctx.quadraticCurveTo(sh.x, top - 14, left + sh.width - 6, sh.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f2994a';
      ctx.beginPath();
      ctx.moveTo(left + 18, sh.y);
      ctx.quadraticCurveTo(sh.x, top + 2, sh.x + 14, sh.y);
      ctx.closePath();
      ctx.fill();

      // Door flap & heater light
      ctx.fillStyle = lit ? `rgba(255, 224, 134, ${(0.9 * flicker).toFixed(2)})` : '#243a4d';
      ctx.beginPath();
      ctx.moveTo(sh.x - 15, sh.y);
      ctx.lineTo(sh.x, sh.y - 36);
      ctx.lineTo(sh.x + 15, sh.y);
      ctx.closePath();
      ctx.fill();
    }

    _drawStoneBunker(ctx, sh, lit, flicker) {
      const left = sh.x - sh.width * 0.5;
      const top = sh.y - sh.height;
      ctx.fillStyle = '#314559';
      ctx.fillRect(left + 6, top + 16, sh.width - 12, sh.height - 16);
      ctx.fillStyle = '#47617a';
      ctx.fillRect(left, top + 10, sh.width, 12);
      // Snow cap
      ctx.fillStyle = '#e8f6ff';
      ctx.fillRect(left + 4, top + 6, sh.width - 8, 6);
      // Blast doorway & thermal vents
      ctx.fillStyle = lit ? `rgba(116, 248, 206, ${(0.86 * flicker).toFixed(2)})` : '#1d2d3d';
      ctx.fillRect(sh.x - 16, sh.y - 42, 32, 42);
      ctx.fillStyle = lit ? '#ffd166' : '#4a647a';
      ctx.fillRect(left + 16, top + 28, 14, 7);
      ctx.fillRect(left + sh.width - 30, top + 28, 14, 7);
    }

    _updateCheckpoints(dt, player) {
      if (player.isDead) return;
      const { EVENTS } = FrozenExpedition.Config;

      for (const cp of this.checkpoints) {
        if (cp.activateAnim > 0) {
          cp.activateAnim = Math.max(0, cp.activateAnim - dt);
        }
        if (cp.activated) continue;

        const box = {
          x: cp.x - 24,
          y: cp.y - cp.height,
          width: cp.width + 10,
          height: cp.height
        };
        if (!this._aabbOverlap(player, box)) continue;

        cp.activated = true;
        cp.activateAnim = 0.7;
        const current = this.getActiveCheckpoint();
        if (!current || cp.x >= current.x) {
          this.activeCheckpointId = cp.id;
        }

        this._spawnSparkles(cp.x, cp.y - cp.height + 16, 'rgba(104, 248, 212,');
        this.playCheckpointChime(false);

        if (this.context && this.context.eventBus) {
          this.context.eventBus.emit(EVENTS.CHECKPOINT_ACTIVATED, {
            checkpointId: cp.id,
            levelId: this.levelData ? this.levelData.id : 1,
            x: cp.x,
            y: cp.y,
            spawnX: cp.spawnX,
            spawnY: cp.spawnY
          });
        }
      }
    }

    /**
     * Play a soft synthesized Arctic chime using Web Audio when available in browser runtimes.
     * @param {boolean} [isRespawn=false]
     */
    playCheckpointChime(isRespawn = false) {
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this._audioCtx) {
          this._audioCtx = new AudioCtx();
        }
        const ctx = this._audioCtx;
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const notes = isRespawn ? [440, 659.25] : [587.33, 880];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.085);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
          gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.085 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.28);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.085);
          osc.stop(now + idx * 0.085 + 0.3);
        });
      } catch (_err) {
        // Ignore audio failures when audio is blocked or unsupported.
      }
    }

    _renderCheckpoints(ctx, viewLeft, viewRight) {
      for (const cp of this.checkpoints) {
        if (!this._isVisible(cp.x - 40, 80, viewLeft, viewRight, 100)) continue;

        const baseX = cp.x;
        const baseY = cp.y;
        const topY = baseY - cp.height;
        const pulse = 0.72 + 0.28 * Math.sin(this.animTime * 3.4 + cp.pulsePhase);

        // Snow pedestal base
        ctx.fillStyle = '#33526d';
        ctx.fillRect(baseX - 11, baseY - 8, 22, 8);
        ctx.fillStyle = '#eef8ff';
        ctx.beginPath();
        ctx.ellipse(baseX, baseY - 8, 12, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Beacon pole
        ctx.fillStyle = cp.activated ? '#2c5a73' : '#263b4e';
        ctx.fillRect(baseX - 2.5, topY + 10, 5, cp.height - 18);

        // Banner pennant
        const wave = cp.activated ? Math.sin(this.animTime * 5.2 + cp.pulsePhase) * 3.2 : 0;
        ctx.fillStyle = cp.activated ? '#35dca8' : '#5f7e99';
        ctx.beginPath();
        ctx.moveTo(baseX + 2.5, topY + 20);
        if (cp.activated) {
          ctx.quadraticCurveTo(baseX + 16, topY + 18 + wave, baseX + 28, topY + 24 + wave * 0.6);
          ctx.lineTo(baseX + 2.5, topY + 32);
        } else {
          ctx.lineTo(baseX + 14, topY + 26);
          ctx.lineTo(baseX + 8, topY + 38);
          ctx.lineTo(baseX + 2.5, topY + 34);
        }
        ctx.closePath();
        ctx.fill();

        // Activated halo + expanding burst ring
        const orbY = topY + 10;
        if (cp.activated) {
          const glow = ctx.createRadialGradient(baseX, orbY, 2, baseX, orbY, 28 * pulse);
          glow.addColorStop(0, 'rgba(116, 255, 214, 0.85)');
          glow.addColorStop(0.5, 'rgba(62, 224, 184, 0.35)');
          glow.addColorStop(1, 'rgba(62, 224, 184, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(baseX, orbY, 28 * pulse, 0, Math.PI * 2);
          ctx.fill();
        }

        if (cp.activateAnim > 0) {
          const prog = 1 - cp.activateAnim / 0.7;
          ctx.strokeStyle = `rgba(130, 255, 220, ${(0.85 * (1 - prog)).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(baseX, orbY, 10 + prog * 34, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Lantern crystal core
        ctx.fillStyle = cp.activated ? '#79ffdb' : '#7ba6c4';
        ctx.beginPath();
        ctx.arc(baseX, orbY, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = cp.activated ? '#e8fff9' : '#b7d6ea';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(baseX, orbY, 6.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    _renderEndpoint(ctx) {
      const ep = this.levelData.endpoint;
      const baseX = ep.x + ep.width * 0.5;
      const baseY = ep.y + ep.height;
      const pulse = 0.7 + 0.3 * Math.sin(this.animTime * 3.4);

      // Beacon light beam into Arctic sky
      const beamGrad = ctx.createLinearGradient(0, baseY - 260, 0, baseY);
      beamGrad.addColorStop(0, 'rgba(255, 224, 130, 0)');
      beamGrad.addColorStop(0.65, `rgba(255, 214, 110, ${(0.14 * pulse).toFixed(3)})`);
      beamGrad.addColorStop(1, `rgba(255, 226, 145, ${(0.32 * pulse).toFixed(3)})`);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(baseX - 24, baseY - 260, 48, 260);

      // Outpost shelter silhouette
      ctx.fillStyle = '#3b4e63';
      ctx.beginPath();
      ctx.moveTo(ep.x - 16, baseY);
      ctx.lineTo(ep.x + 8, baseY - 62);
      ctx.lineTo(ep.x + 64, baseY - 62);
      ctx.lineTo(ep.x + 86, baseY);
      ctx.closePath();
      ctx.fill();

      // Snow on outpost roof
      ctx.fillStyle = '#eff8ff';
      ctx.beginPath();
      ctx.moveTo(ep.x + 2, baseY - 58);
      ctx.lineTo(ep.x + 36, baseY - 76);
      ctx.lineTo(ep.x + 70, baseY - 58);
      ctx.lineTo(ep.x + 64, baseY - 52);
      ctx.lineTo(ep.x + 8, baseY - 52);
      ctx.closePath();
      ctx.fill();

      // Warm lit window
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(ep.x + 26, baseY - 40, 20, 16);

      // Beacon pole & glowing lantern
      ctx.fillStyle = '#1f3347';
      ctx.fillRect(baseX - 3, baseY - 134, 6, 134);

      const lanternY = baseY - 124;
      const lanternGlow = ctx.createRadialGradient(baseX, lanternY, 4, baseX, lanternY, 38 * pulse);
      lanternGlow.addColorStop(0, 'rgba(255, 244, 194, 0.95)');
      lanternGlow.addColorStop(0.4, 'rgba(255, 200, 88, 0.55)');
      lanternGlow.addColorStop(1, 'rgba(255, 190, 70, 0)');
      ctx.fillStyle = lanternGlow;
      ctx.beginPath();
      ctx.arc(baseX, lanternY, 38 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe58f';
      ctx.beginPath();
      ctx.arc(baseX, lanternY, 8, 0, Math.PI * 2);
      ctx.fill();

      // Fluttering expedition pennant flag
      const wave = Math.sin(this.animTime * 5.2) * 4;
      ctx.fillStyle = '#e3573b';
      ctx.beginPath();
      ctx.moveTo(baseX + 3, baseY - 114);
      ctx.quadraticCurveTo(baseX + 24, baseY - 116 + wave, baseX + 44, baseY - 106 + wave * 0.7);
      ctx.lineTo(baseX + 3, baseY - 96);
      ctx.closePath();
      ctx.fill();
    }

    _renderPickups(ctx, viewLeft, viewRight) {
      for (const item of this.pickups) {
        if (item.collected) continue;
        if (!this._isVisible(item.x - 30, 60, viewLeft, viewRight, 80)) continue;
        const cy = item.y + Math.sin(this.animTime * 2.8 + item.phase) * 3.5;
        const cx = item.x;

        if (item.type === 'food') {
          this._drawFoodPickup(ctx, cx, cy);
        } else if (item.type === 'wood') {
          this._drawWoodPickup(ctx, cx, cy);
        } else if (item.type === 'medkit') {
          this._drawMedkitPickup(ctx, cx, cy);
        }
      }
    }

    _drawFoodPickup(ctx, cx, cy) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
      glow.addColorStop(0, 'rgba(255, 194, 92, 0.45)');
      glow.addColorStop(1, 'rgba(255, 194, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();

      // Insulated ration pouch
      ctx.fillStyle = '#c8712c';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 12, cy - 10, 24, 20, 5) : ctx.rect(cx - 12, cy - 10, 24, 20);
      ctx.fill();

      ctx.fillStyle = '#f4b459';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 12, cy - 10, 24, 7, 4) : ctx.rect(cx - 12, cy - 10, 24, 7);
      ctx.fill();

      // Leaf/grain emblem
      ctx.fillStyle = '#fff3d4';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 5, 3.5, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffd999';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - 11.5, cy - 9.5, 23, 19);
    }

    _drawWoodPickup(ctx, cx, cy) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
      glow.addColorStop(0, 'rgba(232, 168, 108, 0.42)');
      glow.addColorStop(1, 'rgba(232, 168, 108, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();

      // Stacked firewood logs
      const logs = [
        { x: cx - 12, y: cy + 1, w: 24, h: 7, color: '#6f472c' },
        { x: cx - 10, y: cy - 5, w: 22, h: 7, color: '#8a5938' },
        { x: cx - 7, y: cy - 10, w: 18, h: 6, color: '#a06a45' }
      ];
      for (const log of logs) {
        ctx.fillStyle = log.color;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(log.x, log.y, log.w, log.h, 3) : ctx.rect(log.x, log.y, log.w, log.h);
        ctx.fill();
        ctx.fillStyle = '#e5be91';
        ctx.beginPath();
        ctx.arc(log.x + log.w - 2.5, log.y + log.h * 0.5, log.h * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rope binding
      ctx.strokeStyle = '#d9c5a0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 2, cy - 10);
      ctx.lineTo(cx - 2, cy + 8);
      ctx.stroke();
    }

    _drawMedkitPickup(ctx, cx, cy) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
      glow.addColorStop(0, 'rgba(255, 110, 122, 0.45)');
      glow.addColorStop(1, 'rgba(255, 110, 122, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();

      // Top carry handle
      ctx.strokeStyle = '#9ac6df';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(cx - 5, cy - 13, 10, 4);

      // White medical case
      ctx.fillStyle = '#f3faff';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 13, cy - 9, 26, 20, 4) : ctx.rect(cx - 13, cy - 9, 26, 20);
      ctx.fill();

      ctx.strokeStyle = '#8cc2e0';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - 12.5, cy - 8.5, 25, 19);

      // Red cross emblem
      ctx.fillStyle = '#e63946';
      ctx.fillRect(cx - 2.2, cy - 5, 4.4, 12);
      ctx.fillRect(cx - 6, cy - 1.2, 12, 4.4);
    }

    _updateHealthPickups(dt, player, playerCenterX, playerCenterY) {
      const survivalSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('SurvivalSystem')
          : null;
      if (!survivalSystem || player.isDead || survivalSystem.isDead) return;

      for (const item of this.healthPickups) {
        if (item.fullHintTimer > 0) {
          item.fullHintTimer = Math.max(0, item.fullHintTimer - dt);
        }
        if (item.fullHintCooldown > 0) {
          item.fullHintCooldown = Math.max(0, item.fullHintCooldown - dt);
        }
        if (item.collected) continue;

        const bobY = item.y + Math.sin(this.animTime * 3.0 + item.phase) * 4;
        const dx = playerCenterX - item.x;
        const dy = playerCenterY - bobY;
        const pickupRadius = item.radius + 20;
        if (dx * dx + dy * dy > pickupRadius * pickupRadius) continue;

        // Guard against wasting pickup when already at MAX_HEALTH
        if (survivalSystem.health >= survivalSystem.maxHealth) {
          if (item.fullHintCooldown <= 0) {
            item.fullHintTimer = 0.5;
            item.fullHintCooldown = 0.85;
          }
          continue;
        }

        if (survivalSystem.restoreHealth(item.healAmount, 'pickup')) {
          item.collected = true;
          this._spawnSparkles(item.x, bobY, 'rgba(110, 248, 186,');
          this.pickupAnimations.push({
            x: item.x,
            y: bobY,
            life: 0.48,
            maxLife: 0.48
          });
        }
      }
    }

    _renderHealthPickups(ctx, viewLeft, viewRight) {
      for (const item of this.healthPickups) {
        if (item.collected) continue;
        if (!this._isVisible(item.x - 32, 64, viewLeft, viewRight, 80)) continue;

        const bobY = item.y + Math.sin(this.animTime * 3.0 + item.phase) * 4;
        const pulse = 1 + Math.sin(this.animTime * 4.2 + item.phase) * 0.08;
        const cx = item.x;

        // Soft emerald healing aura
        const glow = ctx.createRadialGradient(cx, bobY, 2, cx, bobY, 26 * pulse);
        glow.addColorStop(0, 'rgba(84, 242, 174, 0.52)');
        glow.addColorStop(1, 'rgba(84, 242, 174, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, bobY, 26 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // Subtle pulse ring when touched at full health
        if (item.fullHintTimer > 0) {
          const hintAlpha = Math.min(0.8, item.fullHintTimer * 1.6);
          ctx.strokeStyle = `rgba(220, 248, 255, ${hintAlpha.toFixed(2)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(cx, bobY, 17 + (0.5 - item.fullHintTimer) * 18, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Translucent frost-rimmed emerald tonic orb/capsule
        const r = 12 * pulse;
        ctx.fillStyle = '#189e6c';
        ctx.beginPath();
        ctx.arc(cx, bobY, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#4de8a8';
        ctx.beginPath();
        ctx.arc(cx - r * 0.15, bobY - r * 0.18, r * 0.72, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#d9fff0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, bobY, r, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp white healing cross emblem
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 2, bobY - 6, 4, 12);
        ctx.fillRect(cx - 6, bobY - 2, 12, 4);

        // Orbiting glint sparkle
        const orbitAngle = this.animTime * 2.8 + item.phase;
        ctx.fillStyle = 'rgba(230, 255, 244, 0.88)';
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(orbitAngle) * (r + 4),
          bobY + Math.sin(orbitAngle) * (r * 0.55),
          1.8,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    _renderPickupAnimations(ctx) {
      for (const anim of this.pickupAnimations) {
        const progress = 1 - anim.life / anim.maxLife;
        const alpha = Math.max(0, 1 - progress);
        const riseY = anim.y - progress * 34;

        ctx.strokeStyle = `rgba(122, 252, 194, ${(alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(anim.x, riseY, 12 + progress * 22, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(220, 255, 240, ${alpha.toFixed(3)})`;
        ctx.fillRect(anim.x - 2, riseY - 6, 4, 12);
        ctx.fillRect(anim.x - 6, riseY - 2, 12, 4);
      }
    }

    _spawnCrystalSparkles(x, y) {
      this._spawnSparkles(x, y, 'rgba(170, 245, 255,');
    }

    _spawnSparkles(x, y, colorPrefix) {
      for (let i = 0; i < 12; i += 1) {
        const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
        const speed = 45 + Math.random() * 85;
        this.sparkleParticles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2 + Math.random() * 2.5,
          life: 0.45,
          maxLife: 0.45,
          colorPrefix: colorPrefix || 'rgba(170, 245, 255,'
        });
      }
    }

    _updateSparkles(dt) {
      for (let i = this.pickupAnimations.length - 1; i >= 0; i -= 1) {
        const anim = this.pickupAnimations[i];
        anim.life -= dt;
        if (anim.life <= 0) {
          this.pickupAnimations.splice(i, 1);
        }
      }
      for (let i = this.sparkleParticles.length - 1; i >= 0; i -= 1) {
        const pt = this.sparkleParticles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.sparkleParticles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
    }

    _renderSparkles(ctx) {
      for (const pt of this.sparkleParticles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = `${pt.colorPrefix || 'rgba(170, 245, 255,'} ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    reset() {
      this.loadLevel(this.activeLevelIndex);
    }
  }

  FrozenExpedition.LevelSystem = LevelSystem;
})(window);
