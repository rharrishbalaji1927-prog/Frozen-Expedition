/**
 * Global configuration, state enums, physics/survival tuning, event names, and 20-phase constants.
 * Loaded first to initialize the FrozenExpedition namespace without ES module CORS issues on file://.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  const GAME_CONFIG = Object.freeze({
    TITLE: 'FROZEN EXPEDITION',
    CURRENT_PHASE: 6,
    TOTAL_PLANNED_PHASES: 20,
    MAX_DELTA_SECONDS: 0.05,
    MAX_DEVICE_PIXEL_RATIO: 2,
    VIRTUAL_HEIGHT: 720,
    GROUND_RATIO: 0.78,
    SNOW_PARTICLE_COUNT: 110
  });

  const GAME_STATES = Object.freeze({
    BOOT: 'boot',
    START_SCREEN: 'start_screen',
    PLAYING: 'playing',
    PAUSED: 'paused',
    LEVEL_TRANSITION: 'level_transition',
    LEVEL_COMPLETE: 'level_complete',
    GAME_OVER: 'game_over'
  });

  const TRANSITION_CONFIG = Object.freeze({
    FADE_OUT_SECONDS: 0.45,
    HOLD_SECONDS: 0.55,
    FADE_IN_SECONDS: 0.45
  });

  const PLAYER_CONFIG = Object.freeze({
    WIDTH: 36,
    HEIGHT: 58,
    MAX_RUN_SPEED: 340,
    GROUND_ACCEL: 2400,
    GROUND_DECEL: 2800,
    ICE_ACCEL_MULTIPLIER: 0.42,
    ICE_DECEL_MULTIPLIER: 0.14,
    AIR_ACCEL: 2050,
    AIR_TURN_ACCEL: 2550,
    AIR_DECEL: 980,
    MAX_JUMPS: 2,
    JUMP_VELOCITY: -660,
    DOUBLE_JUMP_VELOCITY: -600,
    DOUBLE_JUMP_STEER_RATIO: 0.94,
    JUMP_CUT_MULTIPLIER: 0.48,
    JUMP_BUFFER_SECONDS: 0.11,
    COYOTE_TIME_SECONDS: 0.12,
    GRAVITY: 1520,
    APEX_VELOCITY_THRESHOLD: 110,
    APEX_GRAVITY_MULTIPLIER: 0.78,
    FALL_GRAVITY_MULTIPLIER: 1.18,
    MAX_FALL_SPEED: 920,
    PLATFORM_SNAP_TOLERANCE: 8,
    MAX_HEALTH: 100,
    HAZARD_INVULN_SECONDS: 0.9,
    CHECKPOINT_RESPAWN_INVULN_SECONDS: 1.4,
    CHECKPOINT_RESPAWN_HEALTH: 100,
    HIT_FLASH_SECONDS: 0.26,
    HEAL_FLASH_SECONDS: 0.36,
    DAMAGE_KNOCKBACK_VX: 210,
    DAMAGE_KNOCKBACK_VY: -260
  });

  const CAMERA_CONFIG = Object.freeze({
    FOLLOW_SMOOTHNESS: 7.5,
    LOOKAHEAD_RATIO: 0.34,
    FALL_RESPAWN_MARGIN: 140
  });

  const SURVIVAL_CONFIG = Object.freeze({
    MAX_HEALTH: 100,
    MAX_HUNGER: 100,
    MAX_WARMTH: 100,
    WARMTH_CRITICAL_THRESHOLD: 20,
    HUNGER_DECAY_PER_SEC: 1.65,
    WARMTH_DECAY_PER_SEC: 1.5,
    WARMTH_DECAY_BY_LEVEL: Object.freeze({
      1: 1.5,
      2: 1.95,
      3: 2.45,
      4: 2.95,
      5: 3.45,
      6: 3.7,
      7: 3.95,
      8: 4.2,
      9: 4.45,
      10: 4.7
    }),
    WIND_WARMTH_MULTIPLIER: 1.4,
    WIND_WARMTH_MULTIPLIER_BY_LEVEL: Object.freeze({
      1: 1.18,
      2: 1.22,
      3: 1.3,
      4: 1.4,
      5: 1.5,
      6: 1.54,
      7: 1.58,
      8: 1.62,
      9: 1.66,
      10: 1.7
    }),
    COLD_ZONE_WARMTH_MULTIPLIER_BY_LEVEL: Object.freeze({
      1: 1.1,
      2: 1.16,
      3: 1.22,
      4: 1.28,
      5: 1.34,
      6: 1.38,
      7: 1.42,
      8: 1.46,
      9: 1.5,
      10: 1.54
    }),
    ICE_WARMTH_MULTIPLIER_BY_LEVEL: Object.freeze({
      1: 1.0,
      2: 1.08,
      3: 1.12,
      4: 1.16,
      5: 1.2,
      6: 1.22,
      7: 1.24,
      8: 1.26,
      9: 1.28,
      10: 1.3
    }),
    MAX_ENV_WARMTH_MULTIPLIER: 1.8,
    STARVATION_DAMAGE_PER_SEC: 4.5,
    HYPOTHERMIA_DAMAGE_PER_SEC: 5.5,
    CHASM_FALL_DAMAGE: 15,
    FOOD_HUNGER_RESTORE: 35,
    MEDKIT_HEALTH_RESTORE: 40,
    HEALTH_PICKUP_RESTORE: 25,
    CHECKPOINT_MIN_HUNGER: 65,
    CHECKPOINT_MIN_WARMTH: 65,
    WOOD_WARMTH_RESTORE: 30
  });

  const ITEM_TYPES = Object.freeze({
    FOOD: 'food',
    WOOD: 'wood',
    MEDKIT: 'medkit'
  });

  const EVENTS = Object.freeze({
    ENGINE_READY: 'engine:ready',
    STATE_CHANGED: 'state:changed',
    GAME_STARTED: 'game:started',
    GAME_PAUSED: 'game:paused',
    GAME_RESUMED: 'game:resumed',
    GAME_RESTARTED: 'game:restarted',
    GAME_OVER: 'game:over',
    RETURN_TO_TITLE: 'game:returnToTitle',
    CANVAS_RESIZED: 'canvas:resized',

    PLAYER_MOVED: 'player:moved',
    PLAYER_STATE_CHANGED: 'player:stateChanged',
    PLAYER_DAMAGED: 'player:damaged',
    PLAYER_HEALED: 'player:healed',
    PLAYER_DIED: 'player:died',
    PLAYER_RESPAWNED: 'player:respawned',
    CHECKPOINT_ACTIVATED: 'level:checkpointActivated',
    SHELTER_ENTERED: 'shelter:entered',
    SHELTER_EXITED: 'shelter:exited',
    SHELTER_STOKED: 'shelter:stoked',
    COLLISION_DETECTED: 'collision:detected',
    CRYSTAL_COLLECTED: 'crystal:collected',
    ITEM_COLLECTED: 'inventory:itemCollected',
    ITEM_USED: 'inventory:itemUsed',
    INVENTORY_UPDATED: 'inventory:updated',
    SURVIVAL_UPDATED: 'survival:updated',
    LEVEL_PROGRESS: 'level:progress',
    LEVEL_TIMER_UPDATED: 'level:timerUpdated',
    LEVEL_OBJECTIVE_UPDATED: 'level:objectiveUpdated',
    LEVEL_COMPLETED: 'level:completed',
    LEVEL_TRANSITION_STARTED: 'level:transitionStarted',
    LEVEL_CHANGED: 'level:changed'
  });

  /**
   * Five-level progression manifest with progressively tighter expedition time limits.
   */
  const LEVEL_MANIFEST = Object.freeze([
    {
      id: 1,
      key: 'frost_outpost',
      name: 'Frostbite Outpost',
      timeLimit: 120,
      subtitle: 'Polar Dawn • Gentle Foothills',
      defaultObjective: 'Reach the Frostbite Outpost beacon'
    },
    {
      id: 2,
      key: 'pine_ridge',
      name: 'Whispering Pine Ridge',
      timeLimit: 95,
      subtitle: 'Boreal Dusk • Slippery Ice & Lifts',
      defaultObjective: 'Cross the frozen lake and moving lifts to the ridge beacon'
    },
    {
      id: 3,
      key: 'glacial_crevasse',
      name: 'Glacial Crevasse',
      timeLimit: 80,
      subtitle: 'Sapphire Twilight • Fragile Bridges & Traps',
      defaultObjective: 'Trigger the upper ice switch to open the crevasse gate'
    },
    {
      id: 4,
      key: 'blizzard_pass',
      name: 'Blizzard Pass',
      timeLimit: 70,
      subtitle: 'Storm Whiteout • Headwinds & Twin Gates',
      defaultObjective: 'Activate both gate switches through the blizzard gusts'
    },
    {
      id: 5,
      key: 'polar_summit',
      name: 'Polar Summit',
      timeLimit: 60,
      subtitle: 'Aurora Peak • Final Ascent',
      defaultObjective: 'Activate both Summit Switches to unseal the final beacon'
    },
    {
      id: 6,
      key: 'permafrost_cavern',
      name: 'Permafrost Cavern',
      timeLimit: 85,
      subtitle: 'Subglacial Vault • Twin Seals & Icicle Roofs',
      defaultObjective: 'Unseal both Cavern Switches past the falling icicles'
    },
    {
      id: 7,
      key: 'cryo_spire',
      name: 'Cryo Spire',
      timeLimit: 85,
      subtitle: 'Emerald Pinnacle • Vertical Lifts & Sniper Towers',
      defaultObjective: 'Ascend the Cryo Spire lifts to unlock both tower gates'
    },
    {
      id: 8,
      key: 'shattered_glacier',
      name: 'Shattered Glacier',
      timeLimit: 80,
      subtitle: 'Cobalt Gale • Fractured Floes & Triple Lock',
      defaultObjective: 'Trigger all three Glacier Locks across the wind-swept floes'
    },
    {
      id: 9,
      key: 'abyssal_rift',
      name: 'Abyssal Frost Rift',
      timeLimit: 75,
      subtitle: 'Crimson Polar Night • Crossfire & Twin Gates',
      defaultObjective: 'Breach both Rift Gates through sub-zero headwinds'
    },
    {
      id: 10,
      key: 'celestial_pole',
      name: 'Celestial Pole',
      timeLimit: 75,
      subtitle: 'Grand Aurora Crown • Expedition Finale',
      defaultObjective: 'Activate all three Citadel Switches to light the Celestial Beacon'
    }
  ]);

  const LEVEL_THEMES = Object.freeze({
    1: {
      skyTop: '#061527',
      skyMid: '#123354',
      skyHorizon: '#487ca4',
      horizonGlow: '#a6dcf5',
      auroraPrimary: 'rgba(92, 232, 198, 0.20)',
      auroraSecondary: 'rgba(116, 185, 255, 0.14)',
      sunCore: '#eef9ff',
      sunHalo: 'rgba(182, 230, 255, 0.26)',
      snowScale: 1.0,
      windScale: 1.0,
      mistAlpha: 0.28
    },
    2: {
      skyTop: '#061a24',
      skyMid: '#123d48',
      skyHorizon: '#417782',
      horizonGlow: '#9cd6d4',
      auroraPrimary: 'rgba(84, 245, 178, 0.24)',
      auroraSecondary: 'rgba(96, 206, 224, 0.15)',
      sunCore: '#e8fff9',
      sunHalo: 'rgba(155, 235, 220, 0.24)',
      snowScale: 1.15,
      windScale: 1.35,
      mistAlpha: 0.3
    },
    3: {
      skyTop: '#040e24',
      skyMid: '#0e2554',
      skyHorizon: '#37629c',
      horizonGlow: '#8bc5f2',
      auroraPrimary: 'rgba(118, 175, 255, 0.24)',
      auroraSecondary: 'rgba(165, 130, 255, 0.16)',
      sunCore: '#e8f4ff',
      sunHalo: 'rgba(148, 200, 255, 0.24)',
      snowScale: 1.25,
      windScale: 1.6,
      mistAlpha: 0.32
    },
    4: {
      skyTop: '#0c1826',
      skyMid: '#1f3447',
      skyHorizon: '#536e85',
      horizonGlow: '#a7c1d1',
      auroraPrimary: 'rgba(140, 204, 224, 0.12)',
      auroraSecondary: 'rgba(176, 210, 230, 0.10)',
      sunCore: '#ddecf5',
      sunHalo: 'rgba(188, 214, 230, 0.20)',
      snowScale: 1.55,
      windScale: 2.25,
      mistAlpha: 0.42
    },
    5: {
      skyTop: '#060c20',
      skyMid: '#1b254a',
      skyHorizon: '#5b4d78',
      horizonGlow: '#e8b39c',
      auroraPrimary: 'rgba(110, 248, 200, 0.24)',
      auroraSecondary: 'rgba(255, 182, 130, 0.16)',
      sunCore: '#fff3e2',
      sunHalo: 'rgba(255, 202, 152, 0.30)',
      snowScale: 1.4,
      windScale: 1.95,
      mistAlpha: 0.26
    },
    6: {
      skyTop: '#070a1c',
      skyMid: '#171f42',
      skyHorizon: '#2d5575',
      horizonGlow: '#7ad3eb',
      auroraPrimary: 'rgba(72, 224, 255, 0.22)',
      auroraSecondary: 'rgba(130, 146, 255, 0.18)',
      sunCore: '#dbf6ff',
      sunHalo: 'rgba(122, 214, 255, 0.24)',
      snowScale: 1.35,
      windScale: 1.75,
      mistAlpha: 0.36
    },
    7: {
      skyTop: '#04121c',
      skyMid: '#0e3242',
      skyHorizon: '#376c6e',
      horizonGlow: '#9ef2d2',
      auroraPrimary: 'rgba(90, 255, 198, 0.28)',
      auroraSecondary: 'rgba(164, 128, 255, 0.18)',
      sunCore: '#e6fff6',
      sunHalo: 'rgba(148, 248, 212, 0.28)',
      snowScale: 1.45,
      windScale: 2.05,
      mistAlpha: 0.32
    },
    8: {
      skyTop: '#050b1f',
      skyMid: '#11224f',
      skyHorizon: '#355c9c',
      horizonGlow: '#9ecbff',
      auroraPrimary: 'rgba(104, 194, 255, 0.26)',
      auroraSecondary: 'rgba(210, 240, 255, 0.16)',
      sunCore: '#eef7ff',
      sunHalo: 'rgba(164, 212, 255, 0.26)',
      snowScale: 1.65,
      windScale: 2.4,
      mistAlpha: 0.4
    },
    9: {
      skyTop: '#12081c',
      skyMid: '#2d1538',
      skyHorizon: '#6d3556',
      horizonGlow: '#f29ea8',
      auroraPrimary: 'rgba(255, 118, 168, 0.24)',
      auroraSecondary: 'rgba(128, 198, 255, 0.16)',
      sunCore: '#ffe6ec',
      sunHalo: 'rgba(255, 160, 184, 0.28)',
      snowScale: 1.75,
      windScale: 2.55,
      mistAlpha: 0.38
    },
    10: {
      skyTop: '#03081a',
      skyMid: '#10244a',
      skyHorizon: '#4c6592',
      horizonGlow: '#ffe0a3',
      auroraPrimary: 'rgba(116, 255, 214, 0.32)',
      auroraSecondary: 'rgba(255, 214, 122, 0.24)',
      sunCore: '#fff9e6',
      sunHalo: 'rgba(255, 224, 146, 0.38)',
      snowScale: 1.6,
      windScale: 2.35,
      mistAlpha: 0.28
    }
  });

  const ARCTIC_PALETTE = Object.freeze({
    skyTop: '#061527',
    skyMid: '#123354',
    skyHorizon: '#487ca4',
    horizonGlow: '#a6dcf5',
    auroraPrimary: 'rgba(92, 232, 198, 0.22)',
    auroraSecondary: 'rgba(116, 185, 255, 0.16)',
    sunCore: '#eef9ff',
    sunHalo: 'rgba(182, 230, 255, 0.26)',

    mountainFarLit: '#486e8f',
    mountainFarShadow: '#24415c',
    mountainMidLit: '#5b86aa',
    mountainMidShadow: '#203d58',
    mountainNearLit: '#79a5c7',
    mountainNearShadow: '#1c3751',
    mountainSnowCap: '#eaf6ff',

    treeFar: '#163547',
    treeMid: '#12313f',
    treeNear: '#0d2633',
    treeTrunk: '#2a2426',
    treeSnow: '#e4f4ff',

    groundBack: '#cce7f7',
    groundMid: '#dff2fc',
    groundFront: '#f2faff',
    groundSubsurface: '#294c6b',
    groundDeep: '#162f47',
    groundShadow: '#8db8d4',
    iceRim: '#a9d7f0',
    platformIce: '#7bc6ec',
    platformDeep: '#356a8f',
    crystalCore: '#c8f6ff',
    crystalMid: '#4ed9ff',
    crystalEdge: '#1a8bc2'
  });

  const ENEMY_CONFIG = Object.freeze({
    ARCHETYPES: Object.freeze({
      frost_crawler: Object.freeze({
        width: 40,
        height: 32,
        patrolSpeed: 92,
        chaseSpeed: 158,
        lungeSpeed: 285,
        detectRange: 235,
        lungeRange: 108,
        alertDuration: 0.24,
        windupDuration: 0.28,
        attackDuration: 0.34,
        recoverDuration: 0.72,
        damage: 16,
        knockbackVx: 220,
        knockbackVy: -275
      }),
      ice_sentinel: Object.freeze({
        width: 36,
        height: 36,
        patrolSpeed: 72,
        detectRange: 340,
        windupDuration: 0.56,
        recoverDuration: 1.65,
        projectileSpeed: 285,
        projectileRadius: 7,
        projectileDamage: 16,
        spreadAngle: 0.16,
        fanAngle: 0.21,
        burstDelay: 0.18,
        contactDamage: 18,
        knockbackVx: 210,
        knockbackVy: -265
      }),
      storm_wraith: Object.freeze({
        width: 44,
        height: 30,
        patrolSpeed: 118,
        swoopSpeed: 305,
        detectRange: 270,
        alertDuration: 0.2,
        windupDuration: 0.34,
        attackDuration: 0.58,
        recoverDuration: 0.95,
        damage: 20,
        shardSpeed: 260,
        shardDamage: 14,
        knockbackVx: 240,
        knockbackVy: -290
      })
    }),
    ENVIRONMENT: Object.freeze({
      GRAVITY: 1380,
      MAX_FALL_SPEED: 760,
      GROUND_ACCEL: 1950,
      GROUND_DECEL: 2200,
      ICE_ACCEL_MULT: 0.42,
      ICE_DECEL_MULT: 0.22,
      ICE_SPEED_BOOST: 1.12,
      CRAWLER_JUMP_VY: -495,
      POUNCE_VY: -410,
      WIND_DRIFT_MULT: 0.45
    }),
    LEVEL_SCALING: Object.freeze({
      1: Object.freeze({ speedMult: 0.82, aggressionMult: 0.84, cooldownMult: 1.25, damageMult: 0.85 }),
      2: Object.freeze({ speedMult: 0.96, aggressionMult: 0.96, cooldownMult: 1.05, damageMult: 0.95 }),
      3: Object.freeze({ speedMult: 1.08, aggressionMult: 1.1, cooldownMult: 0.92, damageMult: 1.05 }),
      4: Object.freeze({ speedMult: 1.2, aggressionMult: 1.22, cooldownMult: 0.8, damageMult: 1.15 }),
      5: Object.freeze({ speedMult: 1.32, aggressionMult: 1.34, cooldownMult: 0.7, damageMult: 1.25 }),
      6: Object.freeze({ speedMult: 1.38, aggressionMult: 1.38, cooldownMult: 0.67, damageMult: 1.28 }),
      7: Object.freeze({ speedMult: 1.43, aggressionMult: 1.43, cooldownMult: 0.64, damageMult: 1.32 }),
      8: Object.freeze({ speedMult: 1.48, aggressionMult: 1.48, cooldownMult: 0.61, damageMult: 1.36 }),
      9: Object.freeze({ speedMult: 1.53, aggressionMult: 1.53, cooldownMult: 0.58, damageMult: 1.4 }),
      10: Object.freeze({ speedMult: 1.58, aggressionMult: 1.58, cooldownMult: 0.55, damageMult: 1.45 })
    }),
    MAX_ACTIVE_PROJECTILES: 24
  });

  const SHELTER_TYPES = Object.freeze({
    timber_cabin: Object.freeze({
      label: 'Arctic Timber Cabin',
      width: 112,
      height: 82,
      maxFuel: 100,
      defaultFuel: 100,
      fuelBurnPerSec: 4.5,
      warmthRate: 24,
      healthRate: 6,
      maxHealthHeal: 30,
      stokeFuelGain: 45
    }),
    ice_igloo: Object.freeze({
      label: 'Glacial Ice Igloo',
      width: 106,
      height: 74,
      maxFuel: 100,
      defaultFuel: 80,
      fuelBurnPerSec: 5.2,
      warmthRate: 21,
      healthRate: 5,
      maxHealthHeal: 25,
      stokeFuelGain: 45
    }),
    research_tent: Object.freeze({
      label: 'Expedition Thermal Tent',
      width: 108,
      height: 76,
      maxFuel: 100,
      defaultFuel: 70,
      fuelBurnPerSec: 5.8,
      warmthRate: 22,
      healthRate: 5,
      maxHealthHeal: 25,
      stokeFuelGain: 45
    }),
    stone_bunker: Object.freeze({
      label: 'Citadel Storm Bunker',
      width: 118,
      height: 84,
      maxFuel: 100,
      defaultFuel: 55,
      fuelBurnPerSec: 6.5,
      warmthRate: 20,
      healthRate: 4,
      maxHealthHeal: 20,
      stokeFuelGain: 45
    })
  });

  FrozenExpedition.Config = Object.freeze({
    GAME_CONFIG,
    GAME_STATES,
    TRANSITION_CONFIG,
    PLAYER_CONFIG,
    CAMERA_CONFIG,
    SURVIVAL_CONFIG,
    ITEM_TYPES,
    EVENTS,
    LEVEL_MANIFEST,
    LEVEL_THEMES,
    ARCTIC_PALETTE,
    ENEMY_CONFIG,
    SHELTER_TYPES
  });
})(window);
