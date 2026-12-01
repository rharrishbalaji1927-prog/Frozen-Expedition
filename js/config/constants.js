/**
 * Global configuration, state enums, physics tuning, event names, and 20-phase constants.
 * Loaded first to initialize the FrozenExpedition namespace without ES module CORS issues on file://.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  const GAME_CONFIG = Object.freeze({
    TITLE: 'FROZEN EXPEDITION',
    CURRENT_PHASE: 2,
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
    LEVEL_COMPLETE: 'level_complete'
  });

  const PLAYER_CONFIG = Object.freeze({
    WIDTH: 36,
    HEIGHT: 58,
    MAX_RUN_SPEED: 340,
    GROUND_ACCEL: 2400,
    GROUND_DECEL: 2800,
    AIR_ACCEL: 1650,
    AIR_DECEL: 750,
    JUMP_VELOCITY: -660,
    JUMP_CUT_MULTIPLIER: 0.48,
    GRAVITY: 1520,
    FALL_GRAVITY_MULTIPLIER: 1.18,
    MAX_FALL_SPEED: 920
  });

  const CAMERA_CONFIG = Object.freeze({
    FOLLOW_SMOOTHNESS: 7.5,
    LOOKAHEAD_RATIO: 0.34,
    FALL_RESPAWN_MARGIN: 140
  });

  const EVENTS = Object.freeze({
    ENGINE_READY: 'engine:ready',
    STATE_CHANGED: 'state:changed',
    GAME_STARTED: 'game:started',
    GAME_PAUSED: 'game:paused',
    GAME_RESUMED: 'game:resumed',
    GAME_RESTARTED: 'game:restarted',
    RETURN_TO_TITLE: 'game:returnToTitle',
    CANVAS_RESIZED: 'canvas:resized',

    PLAYER_MOVED: 'player:moved',
    PLAYER_STATE_CHANGED: 'player:stateChanged',
    COLLISION_DETECTED: 'collision:detected',
    CRYSTAL_COLLECTED: 'crystal:collected',
    LEVEL_PROGRESS: 'level:progress',
    LEVEL_COMPLETED: 'level:completed',

    // Reserved event contracts for future phases (Phases 03-20)
    INVENTORY_UPDATED: 'inventory:updated',
    SURVIVAL_UPDATED: 'survival:updated',
    LEVEL_CHANGED: 'level:changed'
  });

  /**
   * Five-level progression manifest.
   * Level 1 test section is playable in Phase 02; Levels 2-5 are reserved for future phases.
   */
  const LEVEL_MANIFEST = Object.freeze([
    { id: 1, key: 'frost_outpost', name: 'Frostbite Outpost' },
    { id: 2, key: 'pine_ridge', name: 'Whispering Pine Ridge' },
    { id: 3, key: 'glacial_crevasse', name: 'Glacial Crevasse' },
    { id: 4, key: 'blizzard_pass', name: 'Blizzard Pass' },
    { id: 5, key: 'polar_summit', name: 'Polar Summit' }
  ]);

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

  FrozenExpedition.Config = Object.freeze({
    GAME_CONFIG,
    GAME_STATES,
    PLAYER_CONFIG,
    CAMERA_CONFIG,
    EVENTS,
    LEVEL_MANIFEST,
    ARCTIC_PALETTE
  });
})(window);
