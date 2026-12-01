/**
 * Global configuration, state enums, event names, and 20-phase architectural constants.
 * Loaded first to initialize the FrozenExpedition namespace cleanly without ES module CORS issues on file://.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  const GAME_CONFIG = Object.freeze({
    TITLE: 'FROZEN EXPEDITION',
    CURRENT_PHASE: 1,
    TOTAL_PLANNED_PHASES: 20,
    MAX_DELTA_SECONDS: 0.05,
    MAX_DEVICE_PIXEL_RATIO: 2,
    GROUND_RATIO: 0.72,
    SNOW_PARTICLE_COUNT: 110
  });

  const GAME_STATES = Object.freeze({
    BOOT: 'boot',
    START_SCREEN: 'start_screen',
    PLAYING: 'playing',
    PAUSED: 'paused'
  });

  const EVENTS = Object.freeze({
    ENGINE_READY: 'engine:ready',
    STATE_CHANGED: 'state:changed',
    GAME_STARTED: 'game:started',
    RETURN_TO_TITLE: 'game:returnToTitle',
    CANVAS_RESIZED: 'canvas:resized',

    // Reserved event contracts for future phases (Phases 02-20)
    PLAYER_MOVED: 'player:moved',
    COLLISION_DETECTED: 'collision:detected',
    INVENTORY_UPDATED: 'inventory:updated',
    SURVIVAL_UPDATED: 'survival:updated',
    LEVEL_CHANGED: 'level:changed'
  });

  /**
   * Five-level progression manifest reserved for future level-system phases.
   * No level gameplay logic is executed in Phase 01.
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
    groundShadow: '#8db8d4',
    iceRim: '#a9d7f0'
  });

  FrozenExpedition.Config = Object.freeze({
    GAME_CONFIG,
    GAME_STATES,
    EVENTS,
    LEVEL_MANIFEST,
    ARCTIC_PALETTE
  });
})(window);
