/**
 * Application entry point for Frozen Expedition (Phase 06 – Commit 1).
 * Bootstraps core engine, input, camera, renderers, systems, HUD, automatic level progression, and main loop.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  function createApplication() {
    const { GAME_STATES, GAME_CONFIG, TRANSITION_CONFIG, EVENTS } = FrozenExpedition.Config;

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
    const enemySystem = new FrozenExpedition.EnemySystem();
    const playerSystem = new FrozenExpedition.PlayerSystem();
    const inventorySystem = new FrozenExpedition.InventorySystem();
    const survivalSystem = new FrozenExpedition.SurvivalSystem();

    // Register systems in deterministic update/render order
    systemRegistry.register(levelSystem);
    systemRegistry.register(collisionSystem);
    systemRegistry.register(enemySystem);
    systemRegistry.register(playerSystem);
    systemRegistry.register(inventorySystem);
    systemRegistry.register(survivalSystem);

    const startScreenUI = new FrozenExpedition.StartScreenUI({ eventBus, gameState });

    const transitionState = {
      active: false,
      phase: 'idle',
      timer: 0,
      alpha: 0,
      swapped: false
    };

    function clearTransition() {
      transitionState.active = false;
      transitionState.phase = 'idle';
      transitionState.timer = 0;
      transitionState.alpha = 0;
      transitionState.swapped = false;
    }

    function resetRun(resetToFirstLevel = false) {
      clearTransition();
      gameState.resetRunState(resetToFirstLevel);
      if (resetToFirstLevel) {
        levelSystem.activeLevelIndex = 0;
      }
      systemRegistry.resetAll();
      inputManager.clear();
      const viewport = canvasManager.getViewport();
      camera.updateViewport(viewport);
      camera.follow(playerSystem.player, 0, levelSystem.getLevelWidth(), true);
      const currentLevel = levelSystem.getCurrentLevelInfo();
      arcticRenderer.setLevelTheme(currentLevel.id);
      gameHUD.updateLevelLabel(currentLevel.id, currentLevel.name);
      gameHUD.updateObjective(levelSystem.getObjectiveText());
      gameHUD.updateCrystals(0, levelSystem.getTotalCrystals());
      gameHUD.updateProgress(0);
      gameHUD.updateTimer(gameState.levelTimeRemaining);
      gameHUD.updateSurvival(survivalSystem.getStats());
      gameHUD.updateInventory(inventorySystem.getAllCounts());
    }

    function restartLevel() {
      resetRun(false);
      gameState.setStatus(GAME_STATES.PLAYING);
      const info = levelSystem.getCurrentLevelInfo();
      gameHUD.showLevelBanner(info.id, info.name, info.subtitle);
      eventBus.emit(EVENTS.GAME_RESTARTED);
    }

    function restartExpedition() {
      resetRun(true);
      gameState.setStatus(GAME_STATES.PLAYING);
      const info = levelSystem.getCurrentLevelInfo();
      gameHUD.showLevelBanner(info.id, info.name, info.subtitle);
      eventBus.emit(EVENTS.GAME_RESTARTED);
    }

    function returnToTitle() {
      resetRun(true);
      gameHUD.hideLevelBanner();
      arcticRenderer.setLevelTheme(1);
      gameState.setStatus(GAME_STATES.START_SCREEN);
      eventBus.emit(EVENTS.RETURN_TO_TITLE);
      startScreenUI.focusPlayButton();
    }

    function respawnAtCheckpoint() {
      if (typeof levelSystem.hasActiveCheckpoint !== 'function' || !levelSystem.hasActiveCheckpoint()) {
        return false;
      }
      clearTransition();
      const cpPoint = levelSystem.getActiveRespawnPoint();
      inputManager.clear();
      survivalSystem.reviveAtCheckpoint();
      if (typeof levelSystem.resetHazardsNearPoint === 'function') {
        levelSystem.resetHazardsNearPoint(cpPoint.x);
      }
      if (typeof enemySystem.resetNearPoint === 'function') {
        enemySystem.resetNearPoint(cpPoint.x, cpPoint.y);
      }
      playerSystem.respawnAtCheckpoint(cpPoint);
      survivalSystem._syncAndEmit();
      const viewport = canvasManager.getViewport();
      camera.updateViewport(viewport);
      camera.follow(playerSystem.player, 0, levelSystem.getLevelWidth(), true);
      if (typeof levelSystem.playCheckpointChime === 'function') {
        levelSystem.playCheckpointChime(true);
      }
      gameHUD.updateCrystals(levelSystem.getCollectedCrystals(), levelSystem.getTotalCrystals());
      gameHUD.updateObjective(levelSystem.getObjectiveText());
      gameHUD.updateInventory(inventorySystem.getAllCounts());
      gameState.setStatus(GAME_STATES.PLAYING);
      eventBus.emit(EVENTS.PLAYER_RESPAWNED, {
        checkpointId: cpPoint.checkpointId || null,
        x: cpPoint.x,
        y: cpPoint.y,
        health: survivalSystem.health,
        maxHealth: survivalSystem.maxHealth
      });
      return true;
    }

    const gameHUD = new FrozenExpedition.GameHUD({
      eventBus,
      gameState,
      onRestart: restartLevel,
      onRestartExpedition: restartExpedition,
      onRespawnCheckpoint: respawnAtCheckpoint,
      onReturnToTitle: returnToTitle,
      onUseItem: (type) => inventorySystem.useItem(type),
      onToggleShelter: () => levelSystem.toggleShelterForPlayer(),
      onStokeShelter: () => levelSystem.stokeActiveOrNearShelter()
    });

    // Reset world when Play is clicked from Start Screen
    eventBus.on(EVENTS.GAME_STARTED, () => {
      resetRun(true);
      const info = levelSystem.getCurrentLevelInfo();
      gameHUD.showLevelBanner(info.id, info.name, info.subtitle);
    });

    // Begin smooth level transition when a non-final level is completed
    eventBus.on(EVENTS.LEVEL_TRANSITION_STARTED, () => {
      transitionState.active = true;
      transitionState.phase = 'fade_out';
      transitionState.timer = 0;
      transitionState.alpha = 0;
      transitionState.swapped = false;
      inputManager.clear();
    });

    // Manage gameplay keyboard capture based on active state
    eventBus.on(EVENTS.STATE_CHANGED, ({ current }) => {
      inputManager.setGameplayCapture(current === GAME_STATES.PLAYING);
    });

    function updateLevelTransition(dt) {
      if (!transitionState.active) return;

      transitionState.timer += dt;
      const totalDuration =
        TRANSITION_CONFIG.FADE_OUT_SECONDS +
        TRANSITION_CONFIG.HOLD_SECONDS +
        TRANSITION_CONFIG.FADE_IN_SECONDS;

      if (transitionState.phase === 'fade_out') {
        gameHUD.updateTransitionProgress(transitionState.timer / Math.max(0.01, totalDuration));
        transitionState.alpha = Math.min(
          1,
          transitionState.timer / Math.max(0.01, TRANSITION_CONFIG.FADE_OUT_SECONDS)
        );
        if (transitionState.timer >= TRANSITION_CONFIG.FADE_OUT_SECONDS) {
          transitionState.phase = 'hold';
          transitionState.timer = 0;
          transitionState.alpha = 1;

          if (!transitionState.swapped) {
            transitionState.swapped = true;
            if (levelSystem.loadNextLevel()) {
              playerSystem.reset();
              survivalSystem._syncAndEmit();
              const viewport = canvasManager.getViewport();
              camera.updateViewport(viewport);
              camera.follow(playerSystem.player, 0, levelSystem.getLevelWidth(), true);
            }
          }
        }
      } else if (transitionState.phase === 'hold') {
        gameHUD.updateTransitionProgress(
          (TRANSITION_CONFIG.FADE_OUT_SECONDS + transitionState.timer) / Math.max(0.01, totalDuration)
        );
        transitionState.alpha = 1;
        if (transitionState.timer >= TRANSITION_CONFIG.HOLD_SECONDS) {
          transitionState.phase = 'fade_in';
          transitionState.timer = 0;
        }
      } else if (transitionState.phase === 'fade_in') {
        gameHUD.updateTransitionProgress(
          (TRANSITION_CONFIG.FADE_OUT_SECONDS + TRANSITION_CONFIG.HOLD_SECONDS + transitionState.timer) /
            Math.max(0.01, totalDuration)
        );
        transitionState.alpha = Math.max(
          0,
          1 - transitionState.timer / Math.max(0.01, TRANSITION_CONFIG.FADE_IN_SECONDS)
        );
        if (transitionState.timer >= TRANSITION_CONFIG.FADE_IN_SECONDS) {
          clearTransition();
          gameHUD.updateTransitionProgress(1);
          gameState.setStatus(GAME_STATES.PLAYING);
          const info = levelSystem.getCurrentLevelInfo();
          gameHUD.showLevelBanner(info.id, info.name, info.subtitle);
        }
      }
    }

    const gameLoop = new FrozenExpedition.GameLoop(
      (dt) => {
        if (inputManager.justPressed('pause')) {
          gameHUD.togglePause();
        }

        gameState.tick(dt);

        if (gameState.isStartScreen()) {
          arcticRenderer.update(dt);
        } else if (gameState.isTransitioning()) {
          arcticRenderer.update(dt);
          updateLevelTransition(dt);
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
        ctx.translate(-(camera.x + (camera.shakeX || 0)), -(camera.y + (camera.shakeY || 0)));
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

        // 4. Smooth level-transition fade curtain
        if (transitionState.active && transitionState.alpha > 0) {
          ctx.fillStyle = `rgba(6, 19, 34, ${transitionState.alpha.toFixed(3)})`;
          ctx.fillRect(0, 0, viewport.width, viewport.height);
        }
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
      enemySystem,
      playerSystem,
      inventorySystem,
      survivalSystem,
      startScreenUI,
      gameHUD,
      gameLoop,
      transitionState,
      restartLevel,
      restartExpedition,
      respawnAtCheckpoint,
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
