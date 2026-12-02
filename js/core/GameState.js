/**
 * Centralized game state manager for lifecycle transitions and shared runtime state.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class GameState {
    /**
     * @param {FrozenExpedition.EventBus} eventBus
     */
    constructor(eventBus) {
      const { GAME_STATES, SURVIVAL_CONFIG } = FrozenExpedition.Config;
      this.eventBus = eventBus;
      this.status = GAME_STATES.BOOT;
      this.previousStatus = null;
      this.elapsedSeconds = 0;
      this.activeSeconds = 0;
      this.currentLevelId = 1;
      this.crystalsCollected = 0;
      this.totalCrystals = 12;
      this.expeditionCrystals = 0;
      this.expeditionMaxCrystals = 0;
      this.expeditionTime = 0;
      this.levelsCleared = 0;
      this.levelProgress = 0;
      this.levelTimeLimit = 120;
      this.levelTimeRemaining = 120;
      this.survival = {
        health: SURVIVAL_CONFIG.MAX_HEALTH,
        hunger: SURVIVAL_CONFIG.MAX_HUNGER,
        warmth: SURVIVAL_CONFIG.MAX_WARMTH
      };
      this.inventory = {
        food: 0,
        wood: 0,
        medkit: 0
      };
      this.gameOverReason = '';
    }

    /**
     * Transition to a validated game state.
     * @param {string} nextStatus
     */
    setStatus(nextStatus) {
      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      const validStatuses = Object.values(GAME_STATES);
      if (!validStatuses.includes(nextStatus) || this.status === nextStatus) {
        return;
      }

      this.previousStatus = this.status;
      this.status = nextStatus;

      this.eventBus.emit(EVENTS.STATE_CHANGED, {
        previous: this.previousStatus,
        current: this.status
      });
    }

    /**
     * Advance time counters each frame.
     * @param {number} dt
     */
    tick(dt) {
      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      this.elapsedSeconds += dt;
      if (this.status === GAME_STATES.PLAYING) {
        this.activeSeconds += dt;
        if (this.levelTimeRemaining > 0) {
          this.levelTimeRemaining = Math.max(0, this.levelTimeRemaining - dt);
          this.eventBus.emit(EVENTS.LEVEL_TIMER_UPDATED, {
            remaining: this.levelTimeRemaining,
            limit: this.levelTimeLimit
          });
        }
      }
    }

    setLevelTimer(limitSeconds) {
      const { EVENTS } = FrozenExpedition.Config;
      this.levelTimeLimit = Math.max(1, limitSeconds || 120);
      this.levelTimeRemaining = this.levelTimeLimit;
      this.eventBus.emit(EVENTS.LEVEL_TIMER_UPDATED, {
        remaining: this.levelTimeRemaining,
        limit: this.levelTimeLimit
      });
    }

    recordLevelCompletion(crystalsCollected, totalCrystals, levelSeconds) {
      this.expeditionCrystals += crystalsCollected || 0;
      this.expeditionMaxCrystals += totalCrystals || 0;
      this.expeditionTime += levelSeconds || 0;
      this.levelsCleared += 1;
    }

    resetRunState(resetExpedition = true) {
      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      this.activeSeconds = 0;
      this.crystalsCollected = 0;
      this.levelProgress = 0;
      this.levelTimeRemaining = this.levelTimeLimit;
      if (resetExpedition) {
        this.expeditionCrystals = 0;
        this.expeditionMaxCrystals = 0;
        this.expeditionTime = 0;
        this.levelsCleared = 0;
      }
      this.gameOverReason = '';
      this.survival.health = SURVIVAL_CONFIG.MAX_HEALTH;
      this.survival.hunger = SURVIVAL_CONFIG.MAX_HUNGER;
      this.survival.warmth = SURVIVAL_CONFIG.MAX_WARMTH;
      this.inventory.food = 0;
      this.inventory.wood = 0;
      this.inventory.medkit = 0;
    }

    isPlaying() {
      return this.status === FrozenExpedition.Config.GAME_STATES.PLAYING;
    }

    isPaused() {
      return this.status === FrozenExpedition.Config.GAME_STATES.PAUSED;
    }

    isLevelComplete() {
      return this.status === FrozenExpedition.Config.GAME_STATES.LEVEL_COMPLETE;
    }

    isTransitioning() {
      return this.status === FrozenExpedition.Config.GAME_STATES.LEVEL_TRANSITION;
    }

    isGameOver() {
      return this.status === FrozenExpedition.Config.GAME_STATES.GAME_OVER;
    }

    isStartScreen() {
      return this.status === FrozenExpedition.Config.GAME_STATES.START_SCREEN;
    }
  }

  FrozenExpedition.GameState = GameState;
})(window);
