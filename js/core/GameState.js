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
      const { GAME_STATES } = FrozenExpedition.Config;
      this.eventBus = eventBus;
      this.status = GAME_STATES.BOOT;
      this.previousStatus = null;
      this.elapsedSeconds = 0;
      this.activeSeconds = 0;
      this.currentLevelId = 1;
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
      const { GAME_STATES } = FrozenExpedition.Config;
      this.elapsedSeconds += dt;
      if (this.status === GAME_STATES.PLAYING) {
        this.activeSeconds += dt;
      }
    }

    isPlaying() {
      return this.status === FrozenExpedition.Config.GAME_STATES.PLAYING;
    }

    isStartScreen() {
      return this.status === FrozenExpedition.Config.GAME_STATES.START_SCREEN;
    }
  }

  FrozenExpedition.GameState = GameState;
})(window);
