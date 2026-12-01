/**
 * Application entry point for Frozen Expedition (Phase 01).
 * Bootstraps core engine, canvas, Arctic renderer, UI, and future-phase system registry.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  function createApplication() {
    const { GAME_STATES, EVENTS } = FrozenExpedition.Config;

    const canvasEl = document.getElementById('game-canvas');
    const viewportEl = document.getElementById('game-viewport');

    const eventBus = new FrozenExpedition.EventBus();
    const gameState = new FrozenExpedition.GameState(eventBus);
    const canvasManager = new FrozenExpedition.CanvasManager(canvasEl, viewportEl, eventBus);
    const arcticRenderer = new FrozenExpedition.ArcticRenderer();
    const systemRegistry = new FrozenExpedition.SystemRegistry();

    // Register subsystem slots in deterministic execution order for Phases 02-20.
    systemRegistry.register(new FrozenExpedition.LevelSystem());
    systemRegistry.register(new FrozenExpedition.CollisionSystem());
    systemRegistry.register(new FrozenExpedition.PlayerSystem());
    systemRegistry.register(new FrozenExpedition.InventorySystem());
    systemRegistry.register(new FrozenExpedition.SurvivalSystem());

    const startScreenUI = new FrozenExpedition.StartScreenUI({ eventBus, gameState });

    const gameLoop = new FrozenExpedition.GameLoop(
      (dt) => {
        gameState.tick(dt);
        arcticRenderer.update(dt);

        if (gameState.isPlaying()) {
          systemRegistry.updateAll(dt, gameState);
        }
      },
      () => {
        const viewport = canvasManager.getViewport();
        canvasManager.clear();
        arcticRenderer.render(canvasManager.ctx, viewport, gameState.elapsedSeconds);

        if (gameState.isPlaying()) {
          systemRegistry.renderAll(canvasManager.ctx, viewport);
        }
      }
    );

    function start() {
      canvasManager.init();
      systemRegistry.initAll({ eventBus, gameState, canvasManager });
      startScreenUI.init();
      gameState.setStatus(GAME_STATES.START_SCREEN);
      eventBus.emit(EVENTS.ENGINE_READY, {
        phase: FrozenExpedition.Config.GAME_CONFIG.CURRENT_PHASE
      });
      gameLoop.start();
    }

    return {
      eventBus,
      gameState,
      canvasManager,
      arcticRenderer,
      systemRegistry,
      startScreenUI,
      gameLoop,
      start
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    try {
      const app = createApplication();
      FrozenExpedition.app = app;
      app.start();
    } catch (error) {
      console.error('[FrozenExpedition] Failed to initialize game:', error);
    }
  });
})(window);
