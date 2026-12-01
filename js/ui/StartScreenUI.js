/**
 * Manages the Phase 01 Start Screen overlay, Play trigger, and return-to-title navigation.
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
      this.activeControlsEl = document.getElementById('active-controls');
      this.returnTitleButtonEl = document.getElementById('return-title-button');
      this.srStatusEl = document.getElementById('sr-status');

      this._onPlayClick = this._handlePlayClick.bind(this);
      this._onReturnClick = this._handleReturnClick.bind(this);
      this._onKeyDown = this._handleKeyDown.bind(this);
    }

    init() {
      const { EVENTS } = FrozenExpedition.Config;

      if (this.playButtonEl) {
        this.playButtonEl.addEventListener('click', this._onPlayClick);
      }
      if (this.returnTitleButtonEl) {
        this.returnTitleButtonEl.addEventListener('click', this._onReturnClick);
      }
      document.addEventListener('keydown', this._onKeyDown);

      this.eventBus.on(EVENTS.STATE_CHANGED, ({ current }) => {
        this._syncView(current);
      });

      this._syncView(this.gameState.status);
    }

    _handlePlayClick() {
      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      this.gameState.setStatus(GAME_STATES.PLAYING);
      this.eventBus.emit(EVENTS.GAME_STARTED, {
        phase: FrozenExpedition.Config.GAME_CONFIG.CURRENT_PHASE
      });
      this._announce('Frozen Expedition started.');
      if (this.returnTitleButtonEl) {
        this.returnTitleButtonEl.focus();
      }
    }

    _handleReturnClick() {
      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      this.gameState.setStatus(GAME_STATES.START_SCREEN);
      this.eventBus.emit(EVENTS.RETURN_TO_TITLE);
      this._announce('Returned to title screen.');
      if (this.playButtonEl) {
        this.playButtonEl.focus();
      }
    }

    _handleKeyDown(event) {
      if (event.key === 'Escape' && this.gameState.isPlaying()) {
        this._handleReturnClick();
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

      if (this.activeControlsEl) {
        this.activeControlsEl.hidden = onStartScreen;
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
      if (this.returnTitleButtonEl) {
        this.returnTitleButtonEl.removeEventListener('click', this._onReturnClick);
      }
      document.removeEventListener('keydown', this._onKeyDown);
    }
  }

  FrozenExpedition.StartScreenUI = StartScreenUI;
})(window);
