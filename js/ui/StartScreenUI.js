/**
 * Manages the Start Screen overlay and Play button transition into active gameplay.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class StartScreenUI {
    /**
     * @param {{
     *   eventBus: FrozenExpedition.EventBus,
     *   gameState: FrozenExpedition.GameState
     * }} deps
     */
    constructor({ eventBus, gameState }) {
      this.eventBus = eventBus;
      this.gameState = gameState;

      this.startScreenEl = document.getElementById('start-screen');
      this.playButtonEl = document.getElementById('play-button');
      this.srStatusEl = document.getElementById('sr-status');

      this._onPlayClick = this._handlePlayClick.bind(this);
    }

    init() {
      const { EVENTS } = FrozenExpedition.Config;

      if (this.playButtonEl) {
        this.playButtonEl.addEventListener('click', this._onPlayClick);
      }

      this.eventBus.on(EVENTS.STATE_CHANGED, ({ current }) => {
        this._syncView(current);
      });

      this._syncView(this.gameState.status);
    }

    _handlePlayClick() {
      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      this.eventBus.emit(EVENTS.GAME_STARTED, {
        phase: FrozenExpedition.Config.GAME_CONFIG.CURRENT_PHASE
      });
      this.gameState.setStatus(GAME_STATES.PLAYING);
      this._announce('Frozen Expedition started. Use A and D or arrow keys to move, Space to jump.');
    }

    focusPlayButton() {
      if (this.playButtonEl) {
        this.playButtonEl.focus();
      }
    }

    _syncView(status) {
      const { GAME_STATES } = FrozenExpedition.Config;
      const onStartScreen =
        status === GAME_STATES.START_SCREEN || status === GAME_STATES.BOOT;

      if (this.startScreenEl) {
        this.startScreenEl.classList.toggle('is-hidden', !onStartScreen);
        this.startScreenEl.inert = !onStartScreen;
        this.startScreenEl.setAttribute('aria-hidden', String(!onStartScreen));
      }
    }

    _announce(message) {
      if (!this.srStatusEl) return;
      this.srStatusEl.textContent = '';
      global.setTimeout(() => {
        if (this.srStatusEl) {
          this.srStatusEl.textContent = message;
        }
      }, 40);
    }

    destroy() {
      if (this.playButtonEl) {
        this.playButtonEl.removeEventListener('click', this._onPlayClick);
      }
    }
  }

  FrozenExpedition.StartScreenUI = StartScreenUI;
})(window);
