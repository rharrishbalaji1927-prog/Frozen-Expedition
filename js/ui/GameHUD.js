/**
 * GameHUD manages the Phase 02-03 in-game HUD (survival meters, inventory slots,
 * crystal counter, level progress bar, control hints), Pause Menu, Level Complete,
 * and Game Over overlays.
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
     *   onReturnToTitle: Function,
     *   onUseItem?: Function
     * }} deps
     */
    constructor({ eventBus, gameState, onRestart, onRestartExpedition, onRespawnCheckpoint, onReturnToTitle, onUseItem, onToggleShelter, onStokeShelter }) {
      this.eventBus = eventBus;
      this.gameState = gameState;
      this.onRestart = onRestart;
      this.onRestartExpedition = onRestartExpedition || onRestart;
      this.onRespawnCheckpoint = onRespawnCheckpoint;
      this.onReturnToTitle = onReturnToTitle;
      this.onUseItem = onUseItem;
      this.onToggleShelter = onToggleShelter;
      this.onStokeShelter = onStokeShelter;

      this.hudRootEl = document.getElementById('hud-root');
      this.levelNameLabelEl = document.getElementById('level-name-label');
      this.levelTimerEl = document.getElementById('level-timer');
      this.objectiveHintEl = document.getElementById('objective-hint');
      this.crystalCountEl = document.getElementById('crystal-count');
      this.progressPctEl = document.getElementById('level-progress-percent');
      this.progressBarEl = document.getElementById('level-progress-bar');
      this.progressFillEl = document.getElementById('level-progress-fill');
      this.pauseButtonEl = document.getElementById('pause-button');

      // Level arrival banner (Phase 06 Commit 3)
      this.levelBannerEl = document.getElementById('level-banner');
      this.bannerTitleEl = document.getElementById('banner-title');
      this.bannerSubtitleEl = document.getElementById('banner-subtitle');
      this._bannerTimer = null;
      this._hurtTimer = null;
      this._healTimer = null;
      this._checkpointTimer = null;
      this._wasWarmthCritical = false;
      this._lastWarmthAlertMs = 0;
      this._lastShelter = null;

      // Survival meters
      this.healthValueEl = document.getElementById('health-value');
      this.healthFillEl = document.getElementById('health-fill');
      this.healthBarEl = document.getElementById('health-bar');
      this.hungerValueEl = document.getElementById('hunger-value');
      this.hungerFillEl = document.getElementById('hunger-fill');
      this.hungerBarEl = document.getElementById('hunger-bar');
      this.warmthValueEl = document.getElementById('warmth-value');
      this.warmthFillEl = document.getElementById('warmth-fill');
      this.warmthBarEl = document.getElementById('warmth-bar');
      this.warmthWarningEl = document.getElementById('warmth-warning');

      // Inventory buttons & quantities
      this.foodCountEl = document.getElementById('food-count');
      this.medkitCountEl = document.getElementById('medkit-count');
      this.woodCountEl = document.getElementById('wood-count');
      this.useFoodBtnEl = document.getElementById('use-food-btn');
      this.useMedkitBtnEl = document.getElementById('use-medkit-btn');
      this.useWoodBtnEl = document.getElementById('use-wood-btn');
      this.shelterPromptEl = document.getElementById('shelter-prompt');
      this.shelterNameEl = document.getElementById('shelter-name');
      this.shelterFuelTextEl = document.getElementById('shelter-fuel-text');
      this.shelterActionBtnEl = document.getElementById('shelter-action-btn');
      this.shelterStokeBtnEl = document.getElementById('shelter-stoke-btn');

      // Pause menu
      this.pauseMenuEl = document.getElementById('pause-menu');
      this.pauseLevelLabelEl = document.getElementById('pause-level-label');
      this.resumeButtonEl = document.getElementById('resume-button');
      this.restartButtonEl = document.getElementById('restart-button');
      this.pauseTitleButtonEl = document.getElementById('pause-title-button');

      // Level transition overlay (Phase 06)
      this.transitionOverlayEl = document.getElementById('level-transition-overlay');
      this.transitionEyebrowEl = document.getElementById('transition-eyebrow');
      this.transitionTitleEl = document.getElementById('transition-title');
      this.transitionSubtitleEl = document.getElementById('transition-subtitle');
      this.transitionStatsEl = document.getElementById('transition-stats');
      this.transitionProgressFillEl = document.getElementById('transition-progress-fill');

      // Level complete menu
      this.completeMenuEl = document.getElementById('level-complete-menu');
      this.completeTitleEl = document.getElementById('complete-title');
      this.completeSummaryEl = document.getElementById('complete-summary');
      this.completeCrystalsEl = document.getElementById('complete-crystals');
      this.completeTimeEl = document.getElementById('complete-time');
      this.completeSectorsEl = document.getElementById('complete-sectors');
      this.completeRestartBtnEl = document.getElementById('complete-restart-button');
      this.completeTitleBtnEl = document.getElementById('complete-title-button');

      // Game over menu
      this.gameOverMenuEl = document.getElementById('game-over-menu');
      this.gameOverReasonEl = document.getElementById('game-over-reason');
      this.gameOverCrystalsEl = document.getElementById('game-over-crystals');
      this.gameOverTimeEl = document.getElementById('game-over-time');
      this.gameOverCheckpointBtnEl = document.getElementById('game-over-checkpoint-button');
      this.gameOverRestartBtnEl = document.getElementById('game-over-restart-button');
      this.gameOverTitleBtnEl = document.getElementById('game-over-title-button');

      this.srStatusEl = document.getElementById('sr-status');

      this._onPauseClick = () => this.pauseGame();
      this._onResumeClick = () => this.resumeGame();
      this._onRestartClick = () => this.restartGame();
      this._onRestartExpeditionClick = () => this.restartExpedition();
      this._onRespawnCheckpointClick = () => this.respawnAtCheckpoint();
      this._onTitleClick = () => this.returnToTitle();
      this._onUseFoodClick = () => this._triggerUseItem('food', this.useFoodBtnEl);
      this._onUseMedkitClick = () => this._triggerUseItem('medkit', this.useMedkitBtnEl);
      this._onUseWoodClick = () => this._triggerUseItem('wood', this.useWoodBtnEl);
      this._onShelterActionClick = () => {
        if (typeof this.onToggleShelter === 'function') this.onToggleShelter();
      };
      this._onShelterStokeClick = () => {
        if (typeof this.onStokeShelter === 'function') this.onStokeShelter();
      };
    }

    init() {
      const { EVENTS } = FrozenExpedition.Config;

      const clickBindings = [
        [this.pauseButtonEl, this._onPauseClick],
        [this.resumeButtonEl, this._onResumeClick],
        [this.restartButtonEl, this._onRestartClick],
        [this.pauseTitleButtonEl, this._onTitleClick],
        [this.completeRestartBtnEl, this._onRestartExpeditionClick],
        [this.completeTitleBtnEl, this._onTitleClick],
        [this.gameOverCheckpointBtnEl, this._onRespawnCheckpointClick],
        [this.gameOverRestartBtnEl, this._onRestartClick],
        [this.gameOverTitleBtnEl, this._onTitleClick],
        [this.useFoodBtnEl, this._onUseFoodClick],
        [this.useMedkitBtnEl, this._onUseMedkitClick],
        [this.useWoodBtnEl, this._onUseWoodClick],
        [this.shelterActionBtnEl, this._onShelterActionClick],
        [this.shelterStokeBtnEl, this._onShelterStokeClick]
      ];

      for (const [el, handler] of clickBindings) {
        if (el) {
          el.addEventListener('click', handler);
        }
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

      this.eventBus.on(EVENTS.LEVEL_TIMER_UPDATED, ({ remaining }) => {
        this.updateTimer(remaining);
      });

      this.eventBus.on(EVENTS.SURVIVAL_UPDATED, (stats) => {
        this.updateSurvival(stats);
      });

      this.eventBus.on(EVENTS.INVENTORY_UPDATED, (counts) => {
        this.updateInventory(counts);
      });

      this.eventBus.on(EVENTS.LEVEL_CHANGED, (info) => {
        this.updateLevelLabel(info.levelId, info.levelName);
        this.updateCrystals(0, this.gameState.totalCrystals);
        this.updateProgress(0);
        if (this.gameState.isPlaying() || this.gameState.isTransitioning()) {
          this.showLevelBanner(info.levelId, info.levelName, info.subtitle);
        }
      });

      this.eventBus.on(EVENTS.LEVEL_OBJECTIVE_UPDATED, ({ text }) => {
        this.updateObjective(text);
      });

      this.eventBus.on(EVENTS.LEVEL_TRANSITION_STARTED, (info) => {
        this._populateTransition(info);
      });

      this.eventBus.on(EVENTS.LEVEL_COMPLETED, (summary) => {
        if (!summary) return;
        if (summary.isFinalLevel) {
          this._populateCompleteSummary(summary);
        } else if (this.transitionStatsEl) {
          const secsLeft = Math.max(0, Math.ceil(summary.timeRemaining || 0));
          this.transitionStatsEl.textContent =
            `Crystals: ${summary.crystalsCollected} / ${summary.totalCrystals} • Time Left: ${secsLeft}s`;
        }
      });

      this.eventBus.on(EVENTS.GAME_OVER, (summary) => {
        this._populateGameOverSummary(summary);
      });

      this.eventBus.on(EVENTS.PLAYER_DAMAGED, (info) => {
        this._triggerHurtFeedback(info);
      });

      this.eventBus.on(EVENTS.PLAYER_HEALED, (info) => {
        this._triggerHealFeedback(info);
      });

      this.eventBus.on(EVENTS.CHECKPOINT_ACTIVATED, (info) => {
        this._triggerCheckpointFeedback(info);
      });

      this.eventBus.on(EVENTS.PLAYER_RESPAWNED, () => {
        this._announce('Respawned at latest checkpoint.');
      });

      this.eventBus.on(EVENTS.SHELTER_ENTERED, (info) => {
        this._announce(`Entered ${info && info.label ? info.label : 'shelter'}. Safe zone active.`);
      });

      this.eventBus.on(EVENTS.SHELTER_EXITED, () => {
        this._announce('Exited shelter.');
      });

      this.eventBus.on(EVENTS.SHELTER_STOKED, () => {
        this._announce('Stoked shelter hearth with wood.');
      });

      this.updateCrystals(0, this.gameState.totalCrystals);
      this.updateProgress(0);
      this.updateTimer(this.gameState.levelTimeRemaining);
      this.updateSurvival({
        health: this.gameState.survival.health,
        hunger: this.gameState.survival.hunger,
        warmth: this.gameState.survival.warmth,
        maxHealth: 100,
        maxHunger: 100,
        maxWarmth: 100,
        isCritical: false
      });
      this.updateInventory(this.gameState.inventory);
      this._syncView(this.gameState.status);
    }

    _triggerUseItem(type, buttonEl) {
      if (typeof this.onUseItem === 'function') {
        this.onUseItem(type);
      }
      if (buttonEl && typeof buttonEl.blur === 'function') {
        buttonEl.blur();
      }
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

    restartExpedition() {
      if (typeof this.onRestartExpedition === 'function') {
        this.onRestartExpedition();
      }
      this._announce('Expedition restarted from Level 1.');
    }

    respawnAtCheckpoint() {
      if (typeof this.onRespawnCheckpoint === 'function') {
        this.onRespawnCheckpoint();
      }
    }

    updateLevelLabel(levelId, levelName) {
      if (this.levelNameLabelEl) {
        this.levelNameLabelEl.textContent = `Level ${levelId} • ${levelName}`;
      }
      if (this.pauseLevelLabelEl) {
        this.pauseLevelLabelEl.textContent = `Level ${levelId} — ${levelName}`;
      }
    }

    updateObjective(text) {
      if (this.objectiveHintEl && typeof text === 'string') {
        this.objectiveHintEl.textContent = text;
      }
    }

    updateTransitionProgress(ratio) {
      if (this.transitionProgressFillEl) {
        const pct = Math.max(0, Math.min(100, Math.round((ratio || 0) * 100)));
        this.transitionProgressFillEl.style.width = `${pct}%`;
      }
    }

    showLevelBanner(levelId, levelName, subtitle) {
      if (!this.levelBannerEl) return;
      if (this._bannerTimer) {
        if (typeof global.clearTimeout === 'function') {
          global.clearTimeout(this._bannerTimer);
        }
        this._bannerTimer = null;
      }
      if (this.bannerTitleEl) {
        this.bannerTitleEl.textContent = `Level ${levelId} • ${levelName}`;
      }
      if (this.bannerSubtitleEl) {
        this.bannerSubtitleEl.textContent = subtitle || '';
      }
      this.levelBannerEl.classList.remove('is-hidden');
      this.levelBannerEl.setAttribute('aria-hidden', 'false');

      this._bannerTimer = global.setTimeout(() => {
        this.hideLevelBanner();
      }, 2600);
    }

    hideLevelBanner() {
      if (this._bannerTimer) {
        if (typeof global.clearTimeout === 'function') {
          global.clearTimeout(this._bannerTimer);
        }
        this._bannerTimer = null;
      }
      if (this.levelBannerEl) {
        this.levelBannerEl.classList.add('is-hidden');
        this.levelBannerEl.setAttribute('aria-hidden', 'true');
      }
    }

    _populateTransition(info) {
      if (!info) return;
      this.hideLevelBanner();
      this.updateTransitionProgress(0);
      if (this.transitionEyebrowEl && info.fromLevel) {
        this.transitionEyebrowEl.textContent = `Level ${info.fromLevel.id} Complete`;
      }
      if (this.transitionTitleEl && info.toLevel) {
        this.transitionTitleEl.textContent = `Level ${info.toLevel.id} • ${info.toLevel.name}`;
      }
      if (this.transitionSubtitleEl && info.toLevel) {
        this.transitionSubtitleEl.textContent = info.toLevel.subtitle || `Entering ${info.toLevel.name}...`;
      }
      if (info.fromLevel && info.toLevel) {
        this._announce(`Level ${info.fromLevel.id} complete. Entering Level ${info.toLevel.id}: ${info.toLevel.name}.`);
      }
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

    updateTimer(remainingSeconds) {
      if (!this.levelTimerEl) return;
      const totalSecs = Math.max(0, Math.ceil(remainingSeconds || 0));
      const mins = Math.floor(totalSecs / 60);
      const secs = totalSecs % 60;
      this.levelTimerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      this.levelTimerEl.classList.toggle('is-low-time', totalSecs <= 15);
    }

    updateSurvival(stats) {
      if (!stats) return;
      this._setMeter(this.healthValueEl, this.healthFillEl, this.healthBarEl, stats.health, stats.maxHealth || 100);
      this._setMeter(this.hungerValueEl, this.hungerFillEl, this.hungerBarEl, stats.hunger, stats.maxHunger || 100);
      this._setMeter(this.warmthValueEl, this.warmthFillEl, this.warmthBarEl, stats.warmth, stats.maxWarmth || 100);

      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      const threshold = (SURVIVAL_CONFIG && SURVIVAL_CONFIG.WARMTH_CRITICAL_THRESHOLD) || 20;
      const isWarmthCritical = Boolean(
        !stats.isDead &&
          (stats.isWarmthCritical !== undefined ? stats.isWarmthCritical : stats.warmth <= threshold)
      );

      if (this.warmthBarEl) {
        const warmthPct = (stats.warmth / Math.max(1, stats.maxWarmth || 100)) * 100;
        this.warmthBarEl.classList.toggle('is-wind-chill', Boolean(stats.inWindZone || stats.inColdZone));
        this.warmthBarEl.classList.toggle('is-cold-zone', Boolean(stats.inColdZone));
        this.warmthBarEl.classList.toggle('is-low', warmthPct <= 25);
        this.warmthBarEl.classList.toggle('is-warmth-critical', isWarmthCritical);
      }

      if (this.warmthWarningEl) {
        this.warmthWarningEl.hidden = !isWarmthCritical;
        if (isWarmthCritical) {
          this.warmthWarningEl.textContent =
            stats.warmth <= 0 ? 'Hypothermia! Burn Wood [3]' : 'Freezing! Burn Wood [3]';
        }
      }

      if (this.hudRootEl) {
        this.hudRootEl.classList.toggle('is-critical', Boolean(stats.isCritical));
        this.hudRootEl.classList.toggle('is-warmth-critical', isWarmthCritical);
        this.hudRootEl.classList.toggle('is-sheltered', Boolean(stats.inShelter));
      }

      if (this.shelterPromptEl) {
        const sh = stats.shelter;
        this._lastShelter = sh || null;
        const showShelter = Boolean(sh && !stats.isDead);
        this.shelterPromptEl.hidden = !showShelter;
        if (showShelter) {
          if (this.shelterNameEl) {
            this.shelterNameEl.textContent = stats.inShelter
              ? `${sh.label} • Resting (Safe)`
              : sh.label;
          }
          if (this.shelterFuelTextEl) {
            const fuelPct = Math.round((sh.fuel / Math.max(1, sh.maxFuel)) * 100);
            const healLeft = Math.ceil(sh.healthPoolRemaining || 0);
            this.shelterFuelTextEl.textContent = `Fuel: ${fuelPct}% • Heal Pool: +${healLeft} HP`;
          }
          if (this.shelterActionBtnEl) {
            this.shelterActionBtnEl.textContent = stats.inShelter ? 'Exit [E]' : 'Enter [E]';
          }
          if (this.shelterStokeBtnEl) {
            const woodCount = (this.gameState && this.gameState.inventory && this.gameState.inventory.wood) || 0;
            this.shelterStokeBtnEl.disabled = woodCount <= 0 || sh.fuel >= sh.maxFuel;
          }
        }
      }

      const isPlaying = Boolean(this.gameState && this.gameState.isPlaying());
      if (isWarmthCritical && isPlaying) {
        const now = typeof global.performance !== 'undefined' ? global.performance.now() : Date.now();
        if (!this._wasWarmthCritical) {
          this._lastWarmthAlertMs = now;
          this._announce('Warning: Body warmth critically low! Burn wood to stay warm.');
          this._playWarmthWarningAudio();
        } else if (now - this._lastWarmthAlertMs >= 4500) {
          this._lastWarmthAlertMs = now;
          this._playWarmthWarningAudio();
        }
      } else if (!isWarmthCritical) {
        this._lastWarmthAlertMs = 0;
      }
      this._wasWarmthCritical = isWarmthCritical;
    }

    _setMeter(valueEl, fillEl, barEl, current, max) {
      const pct = Math.max(0, Math.min(100, Math.round((current / Math.max(1, max)) * 100)));
      if (valueEl) {
        valueEl.textContent = `${pct}%`;
      }
      if (fillEl) {
        fillEl.style.width = `${pct}%`;
      }
      if (barEl) {
        barEl.setAttribute('aria-valuenow', String(pct));
      }
    }

    updateInventory(counts) {
      if (!counts) return;
      this._setSlotCount(this.foodCountEl, this.useFoodBtnEl, counts.food || 0);
      this._setSlotCount(this.medkitCountEl, this.useMedkitBtnEl, counts.medkit || 0);
      this._setSlotCount(this.woodCountEl, this.useWoodBtnEl, counts.wood || 0);
      if (this.shelterStokeBtnEl && this._lastShelter) {
        this.shelterStokeBtnEl.disabled =
          (counts.wood || 0) <= 0 || this._lastShelter.fuel >= this._lastShelter.maxFuel;
      }
    }

    _setSlotCount(countEl, buttonEl, count) {
      if (countEl) {
        countEl.textContent = String(count);
      }
      if (buttonEl) {
        buttonEl.disabled = count <= 0;
        buttonEl.classList.toggle('is-empty', count <= 0);
      }
    }

    _populateCompleteSummary(summary) {
      this.hideLevelBanner();
      const manifestLen = FrozenExpedition.Config.LEVEL_MANIFEST
        ? FrozenExpedition.Config.LEVEL_MANIFEST.length
        : 10;
      const totalLevels = (summary && summary.totalLevels) || manifestLen;
      if (this.completeTitleEl) {
        this.completeTitleEl.textContent = 'Expedition Complete!';
      }
      if (this.completeSummaryEl && summary) {
        this.completeSummaryEl.textContent =
          `You conquered ${summary.levelName} and completed all ${totalLevels} sectors of Frozen Expedition!`;
      }
      if (this.completeCrystalsEl && summary) {
        const collected = summary.expeditionCrystals !== undefined
          ? summary.expeditionCrystals
          : summary.crystalsCollected;
        const total = summary.expeditionMaxCrystals !== undefined
          ? summary.expeditionMaxCrystals
          : summary.totalCrystals;
        this.completeCrystalsEl.textContent = `${collected} / ${total}`;
      }
      if (this.completeTimeEl && summary) {
        const totalTime = summary.expeditionTime !== undefined
          ? summary.expeditionTime
          : summary.timeSeconds;
        this.completeTimeEl.textContent = `${totalTime.toFixed(1)}s`;
      }
      if (this.completeSectorsEl && summary) {
        this.completeSectorsEl.textContent = `${summary.levelsCleared || totalLevels} / ${totalLevels}`;
      }
      this._announce(`Expedition complete! All ${totalLevels} Arctic levels cleared.`);
      if (this.completeRestartBtnEl) {
        this.completeRestartBtnEl.focus();
      }
    }

    _populateGameOverSummary(summary) {
      this.hideLevelBanner();
      if (this.gameOverReasonEl && summary && summary.reason) {
        this.gameOverReasonEl.textContent = summary.reason;
      }
      if (this.gameOverCrystalsEl && summary) {
        this.gameOverCrystalsEl.textContent = `${summary.crystalsCollected} / ${summary.totalCrystals}`;
      }
      if (this.gameOverTimeEl && summary) {
        this.gameOverTimeEl.textContent = `${summary.timeSeconds.toFixed(1)}s`;
      }
      const hasCheckpoint = Boolean(summary && summary.hasCheckpoint);
      if (this.gameOverCheckpointBtnEl) {
        this.gameOverCheckpointBtnEl.hidden = !hasCheckpoint;
        this.gameOverCheckpointBtnEl.disabled = !hasCheckpoint;
      }
      if (hasCheckpoint) {
        this._announce('Game Over. Select Respawn at Checkpoint or Restart Level.');
        if (this.gameOverCheckpointBtnEl) {
          this.gameOverCheckpointBtnEl.focus();
        }
      } else {
        this._announce('Game Over. Select Restart Level to try again.');
        if (this.gameOverRestartBtnEl) {
          this.gameOverRestartBtnEl.focus();
        }
      }
    }

    _syncView(status) {
      const { GAME_STATES } = FrozenExpedition.Config;
      const showHud =
        status === GAME_STATES.PLAYING ||
        status === GAME_STATES.PAUSED ||
        status === GAME_STATES.LEVEL_TRANSITION ||
        status === GAME_STATES.LEVEL_COMPLETE ||
        status === GAME_STATES.GAME_OVER;
      const showPause = status === GAME_STATES.PAUSED;
      const showTransition = status === GAME_STATES.LEVEL_TRANSITION;
      const showComplete = status === GAME_STATES.LEVEL_COMPLETE;
      const showGameOver = status === GAME_STATES.GAME_OVER;

      if (this.hudRootEl) {
        this.hudRootEl.hidden = !showHud;
      }

      this._toggleOverlay(this.pauseMenuEl, showPause);
      this._toggleOverlay(this.transitionOverlayEl, showTransition);
      this._toggleOverlay(this.completeMenuEl, showComplete);
      this._toggleOverlay(this.gameOverMenuEl, showGameOver);
    }

    _triggerHurtFeedback(info) {
      if (this.hudRootEl) {
        if (this._hurtTimer && typeof global.clearTimeout === 'function') {
          global.clearTimeout(this._hurtTimer);
        }
        this.hudRootEl.classList.toggle('is-hurt', true);
        this._hurtTimer = global.setTimeout(() => {
          this._hurtTimer = null;
          if (this.hudRootEl) {
            this.hudRootEl.classList.toggle('is-hurt', false);
          }
        }, 240);
      }
      if (info && info.cause) {
        this._announce(info.cause);
      }
    }

    _triggerHealFeedback(info) {
      if (this.hudRootEl) {
        if (this._healTimer && typeof global.clearTimeout === 'function') {
          global.clearTimeout(this._healTimer);
        }
        this.hudRootEl.classList.toggle('is-healed', true);
        this._healTimer = global.setTimeout(() => {
          this._healTimer = null;
          if (this.hudRootEl) {
            this.hudRootEl.classList.toggle('is-healed', false);
          }
        }, 320);
      }
      if (info && info.healed > 0) {
        this._announce(`Restored ${Math.round(info.healed)} health.`);
      }
    }

    _triggerCheckpointFeedback(_info) {
      if (this.hudRootEl) {
        if (this._checkpointTimer && typeof global.clearTimeout === 'function') {
          global.clearTimeout(this._checkpointTimer);
        }
        this.hudRootEl.classList.toggle('is-checkpoint', true);
        this._checkpointTimer = global.setTimeout(() => {
          this._checkpointTimer = null;
          if (this.hudRootEl) {
            this.hudRootEl.classList.toggle('is-checkpoint', false);
          }
        }, 480);
      }
      this._announce('Checkpoint reached! Respawn point saved.');
    }

    /**
     * Play a subtle icy warning pulse using Web Audio when body warmth becomes critically low.
     */
    _playWarmthWarningAudio() {
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this._audioCtx) {
          this._audioCtx = new AudioCtx();
        }
        const ctx = this._audioCtx;
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const notes = [392, 311.13];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.11);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
          gain.gain.exponentialRampToValueAtTime(0.05, now + idx * 0.11 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.2);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.11);
          osc.stop(now + idx * 0.11 + 0.22);
        });
      } catch (_err) {
        // Ignore audio errors when unsupported or blocked.
      }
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
      const clickBindings = [
        [this.pauseButtonEl, this._onPauseClick],
        [this.resumeButtonEl, this._onResumeClick],
        [this.restartButtonEl, this._onRestartClick],
        [this.pauseTitleButtonEl, this._onTitleClick],
        [this.completeRestartBtnEl, this._onRestartExpeditionClick],
        [this.completeTitleBtnEl, this._onTitleClick],
        [this.gameOverCheckpointBtnEl, this._onRespawnCheckpointClick],
        [this.gameOverRestartBtnEl, this._onRestartClick],
        [this.gameOverTitleBtnEl, this._onTitleClick],
        [this.useFoodBtnEl, this._onUseFoodClick],
        [this.useMedkitBtnEl, this._onUseMedkitClick],
        [this.useWoodBtnEl, this._onUseWoodClick],
        [this.shelterActionBtnEl, this._onShelterActionClick],
        [this.shelterStokeBtnEl, this._onShelterStokeClick]
      ];
      for (const [el, handler] of clickBindings) {
        if (el) {
          el.removeEventListener('click', handler);
        }
      }
    }
  }

  FrozenExpedition.GameHUD = GameHUD;
})(window);
