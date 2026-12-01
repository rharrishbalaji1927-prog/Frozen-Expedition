/**
 * GameHUD manages the Phase 02 in-game HUD (crystal counter, level progress bar,
 * control instructions), Pause Menu (Resume / Restart / Title), and Level Complete overlay.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class GameHUD {
    /**
     * @param {{
     *   eventBus: FrozenExpedition.EventBus,
     *   gameState: FrozenExpedition.GameState,
     *   onRestart: Function,
     *   onReturnToTitle: Function
     * }} deps
     */
    constructor({ eventBus, gameState, onRestart, onReturnToTitle }) {
      this.eventBus = eventBus;
      this.gameState = gameState;
      this.onRestart = onRestart;
      this.onReturnToTitle = onReturnToTitle;

      this.hudRootEl = document.getElementById('hud-root');
      this.crystalCountEl = document.getElementById('crystal-count');
      this.progressPctEl = document.getElementById('level-progress-percent');
      this.progressBarEl = document.getElementById('level-progress-bar');
      this.progressFillEl = document.getElementById('level-progress-fill');
      this.pauseButtonEl = document.getElementById('pause-button');

      this.pauseMenuEl = document.getElementById('pause-menu');
      this.resumeButtonEl = document.getElementById('resume-button');
      this.restartButtonEl = document.getElementById('restart-button');
      this.pauseTitleButtonEl = document.getElementById('pause-title-button');

      this.completeMenuEl = document.getElementById('level-complete-menu');
      this.completeCrystalsEl = document.getElementById('complete-crystals');
      this.completeTimeEl = document.getElementById('complete-time');
      this.completeRestartBtnEl = document.getElementById('complete-restart-button');
      this.completeTitleBtnEl = document.getElementById('complete-title-button');
      this.srStatusEl = document.getElementById('sr-status');

      this._onPauseClick = () => this.pauseGame();
      this._onResumeClick = () => this.resumeGame();
      this._onRestartClick = () => this.restartGame();
      this._onTitleClick = () => this.returnToTitle();
    }

    init() {
      const { EVENTS } = FrozenExpedition.Config;

      if (this.pauseButtonEl) {
        this.pauseButtonEl.addEventListener('click', this._onPauseClick);
      }
      if (this.resumeButtonEl) {
        this.resumeButtonEl.addEventListener('click', this._onResumeClick);
      }
      if (this.restartButtonEl) {
        this.restartButtonEl.addEventListener('click', this._onRestartClick);
      }
      if (this.pauseTitleButtonEl) {
        this.pauseTitleButtonEl.addEventListener('click', this._onTitleClick);
      }
      if (this.completeRestartBtnEl) {
        this.completeRestartBtnEl.addEventListener('click', this._onRestartClick);
      }
      if (this.completeTitleBtnEl) {
        this.completeTitleBtnEl.addEventListener('click', this._onTitleClick);
      }

      this.eventBus.on(EVENTS.STATE_CHANGED, ({ current }) => {
        this._syncView(current);
      });

      this.eventBus.on(EVENTS.CRYSTAL_COLLECTED, ({ collected, total }) => {
        this.updateCrystals(collected, total);
      });

      this.eventBus.on(EVENTS.LEVEL_PROGRESS, ({ progress }) => {
        this.updateProgress(progress);
      });

      this.eventBus.on(EVENTS.LEVEL_COMPLETED, (summary) => {
        this._populateCompleteSummary(summary);
      });

      this.updateCrystals(0, this.gameState.totalCrystals);
      this.updateProgress(0);
      this._syncView(this.gameState.status);
    }

    pauseGame() {
      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      if (!this.gameState.isPlaying()) return;
      this.gameState.setStatus(GAME_STATES.PAUSED);
      this.eventBus.emit(EVENTS.GAME_PAUSED);
      this._announce('Game paused.');
      if (this.resumeButtonEl) {
        this.resumeButtonEl.focus();
      }
    }

    resumeGame() {
      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      if (!this.gameState.isPaused()) return;
      this.gameState.setStatus(GAME_STATES.PLAYING);
      this.eventBus.emit(EVENTS.GAME_RESUMED);
      this._announce('Game resumed.');
      if (this.pauseButtonEl && typeof this.pauseButtonEl.blur === 'function') {
        this.pauseButtonEl.blur();
      }
    }

    togglePause() {
      if (this.gameState.isPlaying()) {
        this.pauseGame();
      } else if (this.gameState.isPaused()) {
        this.resumeGame();
      }
    }

    restartGame() {
      if (typeof this.onRestart === 'function') {
        this.onRestart();
      }
      this._announce('Level restarted.');
    }

    returnToTitle() {
      if (typeof this.onReturnToTitle === 'function') {
        this.onReturnToTitle();
      }
      this._announce('Returned to title screen.');
    }

    updateCrystals(collected, total) {
      if (this.crystalCountEl) {
        this.crystalCountEl.textContent = `${collected} / ${total}`;
      }
    }

    updateProgress(progress) {
      const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
      if (this.progressPctEl) {
        this.progressPctEl.textContent = `${pct}%`;
      }
      if (this.progressFillEl) {
        this.progressFillEl.style.width = `${pct}%`;
      }
      if (this.progressBarEl) {
        this.progressBarEl.setAttribute('aria-valuenow', String(pct));
      }
    }

    _populateCompleteSummary(summary) {
      if (this.completeCrystalsEl && summary) {
        this.completeCrystalsEl.textContent = `${summary.crystalsCollected} / ${summary.totalCrystals}`;
      }
      if (this.completeTimeEl && summary) {
        this.completeTimeEl.textContent = `${summary.timeSeconds.toFixed(1)}s`;
      }
      this._announce('Level 1 test section complete!');
      if (this.completeRestartBtnEl) {
        this.completeRestartBtnEl.focus();
      }
    }

    _syncView(status) {
      const { GAME_STATES } = FrozenExpedition.Config;
      const showHud =
        status === GAME_STATES.PLAYING ||
        status === GAME_STATES.PAUSED ||
        status === GAME_STATES.LEVEL_COMPLETE;
      const showPause = status === GAME_STATES.PAUSED;
      const showComplete = status === GAME_STATES.LEVEL_COMPLETE;

      if (this.hudRootEl) {
        this.hudRootEl.hidden = !showHud;
      }

      this._toggleOverlay(this.pauseMenuEl, showPause);
      this._toggleOverlay(this.completeMenuEl, showComplete);
    }

    _toggleOverlay(el, visible) {
      if (!el) return;
      el.classList.toggle('is-hidden', !visible);
      el.inert = !visible;
      el.setAttribute('aria-hidden', String(!visible));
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
      if (this.pauseButtonEl) this.pauseButtonEl.removeEventListener('click', this._onPauseClick);
      if (this.resumeButtonEl) this.resumeButtonEl.removeEventListener('click', this._onResumeClick);
      if (this.restartButtonEl) this.restartButtonEl.removeEventListener('click', this._onRestartClick);
      if (this.pauseTitleButtonEl) this.pauseTitleButtonEl.removeEventListener('click', this._onTitleClick);
      if (this.completeRestartBtnEl) this.completeRestartBtnEl.removeEventListener('click', this._onRestartClick);
      if (this.completeTitleBtnEl) this.completeTitleBtnEl.removeEventListener('click', this._onTitleClick);
    }
  }

  FrozenExpedition.GameHUD = GameHUD;
})(window);
