/**
 * Application entry point for Frozen Expedition (Phase 03).
 * Bootstraps core engine, input, camera, renderers, systems, HUD, and main loop.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  function createApplication() {
    const { GAME_STATES, GAME_CONFIG, EVENTS } = FrozenExpedition.Config;

    const canvasEl = document.getElementById('game-canvas');
    const viewportEl = document.getElementById('game-viewport');

    const eventBus = new FrozenExpedition.EventBus();
    const gameState = new FrozenExpedition.GameState(eventBus);
    const canvasManager = new FrozenExpedition.CanvasManager(canvasEl, viewportEl, eventBus);
    const inputManager = new FrozenExpedition.InputManager();
    const camera = new FrozenExpedition.Camera();
    const arcticRenderer = new FrozenExpedition.ArcticRenderer();
    const systemRegistry = new FrozenExpedition.SystemRegistry();

    const levelSystem = new FrozenExpedition.LevelSystem();
    const collisionSystem = new FrozenExpedition.CollisionSystem();
    const playerSystem = new FrozenExpedition.PlayerSystem();
    const inventorySystem = new FrozenExpedition.InventorySystem();
    const survivalSystem = new FrozenExpedition.SurvivalSystem();

    // Register systems in deterministic update/render order
    systemRegistry.register(levelSystem);
    systemRegistry.register(collisionSystem);
    systemRegistry.register(playerSystem);
    systemRegistry.register(inventorySystem);
    systemRegistry.register(survivalSystem);

    const startScreenUI = new FrozenExpedition.StartScreenUI({ eventBus, gameState });

    function resetRun() {
      gameState.resetRunState();
      systemRegistry.resetAll();
      inputManager.clear();
      const viewport = canvasManager.getViewport();
      camera.updateViewport(viewport);
      camera.follow(playerSystem.player, 0, levelSystem.getLevelWidth(), true);
      gameHUD.updateCrystals(0, levelSystem.getTotalCrystals());
      gameHUD.updateProgress(0);
      gameHUD.updateSurvival(survivalSystem.getStats());
      gameHUD.updateInventory(inventorySystem.getAllCounts());
    }

    function restartLevel() {
      resetRun();
      gameState.setStatus(GAME_STATES.PLAYING);
      eventBus.emit(EVENTS.GAME_RESTARTED);
    }

    function returnToTitle() {
      resetRun();
      gameState.setStatus(GAME_STATES.START_SCREEN);
      eventBus.emit(EVENTS.RETURN_TO_TITLE);
      startScreenUI.focusPlayButton();
    }

    const gameHUD = new FrozenExpedition.GameHUD({
      eventBus,
      gameState,
      onRestart: restartLevel,
      onReturnToTitle: returnToTitle,
      onUseItem: (type) => inventorySystem.useItem(type)
    });

    // Reset world when Play is clicked from Start Screen
    eventBus.on(EVENTS.GAME_STARTED, () => {
      resetRun();
    });

    // Manage gameplay keyboard capture based on active state
    eventBus.on(EVENTS.STATE_CHANGED, ({ current }) => {
      inputManager.setGameplayCapture(current === GAME_STATES.PLAYING);
    });

    const gameLoop = new FrozenExpedition.GameLoop(
      (dt) => {
        if (inputManager.justPressed('pause')) {
          gameHUD.togglePause();
        }

        gameState.tick(dt);

        if (gameState.isStartScreen()) {
          arcticRenderer.update(dt);
        } else if (gameState.isPlaying()) {
          arcticRenderer.update(dt);
          systemRegistry.updateAll(dt, gameState);
          camera.updateViewport(canvasManager.getViewport());
          camera.follow(playerSystem.player, dt, levelSystem.getLevelWidth(), false);
        }

        inputManager.endFrame();
      },
      () => {
        const viewport = canvasManager.getViewport();
        const ctx = canvasManager.ctx;
        canvasManager.clear();

        if (gameState.isStartScreen() || gameState.status === GAME_STATES.BOOT) {
          arcticRenderer.render(ctx, viewport, gameState.elapsedSeconds);
          return;
        }

        camera.updateViewport(viewport);
        const horizonY = viewport.height * GAME_CONFIG.GROUND_RATIO;

        // 1. Parallax Arctic sky, mountains, mist & distant pines
        arcticRenderer.renderBackground(
          ctx,
          viewport,
          gameState.elapsedSeconds,
          camera.x,
          horizonY
        );

        // 2. World-space level geometry, crystals, pickups, outpost & player
        ctx.save();
        ctx.scale(camera.scale, camera.scale);
        ctx.translate(-camera.x, -camera.y);
        systemRegistry.renderAll(ctx, {
          width: camera.viewWidth,
          height: camera.viewHeight
        });
        ctx.restore();

        // 3. Foreground snow particles & frost atmosphere
        arcticRenderer.renderAtmosphere(
          ctx,
          viewport,
          gameState.elapsedSeconds,
          camera.x,
          horizonY
        );
      }
    );

    function start() {
      canvasManager.init();
      inputManager.init();
      systemRegistry.initAll({
        eventBus,
        gameState,
        canvasManager,
        inputManager,
        camera,
        arcticRenderer,
        systemRegistry
      });
      startScreenUI.init();
      gameHUD.init();
      gameState.setStatus(GAME_STATES.START_SCREEN);
      eventBus.emit(EVENTS.ENGINE_READY, {
        phase: GAME_CONFIG.CURRENT_PHASE
      });
      gameLoop.start();
    }

    return {
      eventBus,
      gameState,
      canvasManager,
      inputManager,
      camera,
      arcticRenderer,
      systemRegistry,
      levelSystem,
      collisionSystem,
      playerSystem,
      inventorySystem,
      survivalSystem,
      startScreenUI,
      gameHUD,
      gameLoop,
      restartLevel,
      returnToTitle,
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
