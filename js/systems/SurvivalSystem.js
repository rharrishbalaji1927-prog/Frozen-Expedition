/**
 * SurvivalSystem for Phase 03+.
 * Manages player health, hunger, and body warmth meters, passive cold/hunger decay,
 * starvation/hypothermia damage, item restoration, and Game Over triggers.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class SurvivalSystem {
    constructor() {
      const { SURVIVAL_CONFIG, PLAYER_CONFIG } = FrozenExpedition.Config;
      const maxHp =
        (PLAYER_CONFIG && PLAYER_CONFIG.MAX_HEALTH) || SURVIVAL_CONFIG.MAX_HEALTH || 100;
      this.name = 'SurvivalSystem';
      this.implemented = true;
      this.context = null;
      this.maxHealth = maxHp;
      this.health = maxHp;
      this.hunger = SURVIVAL_CONFIG.MAX_HUNGER;
      this.warmth = SURVIVAL_CONFIG.MAX_WARMTH;
      this.isDead = false;
      this.lastDamageCause = '';
      this._levelListenerBound = false;
    }

    init(context) {
      this.context = context;
      if (this.context && this.context.eventBus && !this._levelListenerBound) {
        this._levelListenerBound = true;
        this.context.eventBus.on(FrozenExpedition.Config.EVENTS.LEVEL_CHANGED, () => {
          this._syncAndEmit();
        });
      }
      this.reset();
    }

    _getCurrentLevelId() {
      const { LEVEL_MANIFEST } = FrozenExpedition.Config;
      const maxLevel = Array.isArray(LEVEL_MANIFEST) ? LEVEL_MANIFEST.length : 10;
      const levelSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('LevelSystem')
          : null;
      if (levelSystem && typeof levelSystem.getCurrentLevelInfo === 'function') {
        const info = levelSystem.getCurrentLevelInfo();
        if (info && typeof info.id === 'number') {
          return Math.max(1, Math.min(maxLevel, info.id));
        }
      }
      const gameState = this.context ? this.context.gameState : null;
      if (gameState && typeof gameState.currentLevelId === 'number') {
        return Math.max(1, Math.min(maxLevel, gameState.currentLevelId));
      }
      return 1;
    }

    /**
     * Resolve progressive warmth decay rate (units/sec) for the active level.
     * @param {number} [levelId]
     * @returns {number}
     */
    getWarmthDecayRate(levelId = this._getCurrentLevelId()) {
      const { SURVIVAL_CONFIG, LEVEL_MANIFEST } = FrozenExpedition.Config;
      const maxLevel = Array.isArray(LEVEL_MANIFEST) ? LEVEL_MANIFEST.length : 10;
      const byLevel = SURVIVAL_CONFIG.WARMTH_DECAY_BY_LEVEL;
      const normalized = Math.max(1, Math.min(maxLevel, Number(levelId) || 1));
      if (byLevel && typeof byLevel[normalized] === 'number') {
        return byLevel[normalized];
      }
      return SURVIVAL_CONFIG.WARMTH_DECAY_PER_SEC;
    }

    /**
     * Resolve progressive environmental chill multiplier from wind exposure,
     * cold pockets, and ice contact, safely capped to avoid sudden spikes.
     * @param {number} [levelId]
     * @param {{inWindZone?:boolean,inColdZone?:boolean,onIce?:boolean}} [player]
     * @returns {number}
     */
    getEnvironmentalWarmthMultiplier(levelId = this._getCurrentLevelId(), player = null) {
      const { SURVIVAL_CONFIG, LEVEL_MANIFEST } = FrozenExpedition.Config;
      const maxLevel = Array.isArray(LEVEL_MANIFEST) ? LEVEL_MANIFEST.length : 10;
      const normalized = Math.max(1, Math.min(maxLevel, Number(levelId) || 1));
      const p =
        player ||
        (this.context && this.context.systemRegistry && this.context.systemRegistry.get('PlayerSystem')
          ? this.context.systemRegistry.get('PlayerSystem').player
          : null);
      if (!p) return 1;

      const windByLevel = SURVIVAL_CONFIG.WIND_WARMTH_MULTIPLIER_BY_LEVEL;
      const coldByLevel = SURVIVAL_CONFIG.COLD_ZONE_WARMTH_MULTIPLIER_BY_LEVEL;
      const iceByLevel = SURVIVAL_CONFIG.ICE_WARMTH_MULTIPLIER_BY_LEVEL;

      const windBonus = p.inWindZone
        ? Math.max(0, ((windByLevel && windByLevel[normalized]) || SURVIVAL_CONFIG.WIND_WARMTH_MULTIPLIER || 1.35) - 1)
        : 0;
      const coldBonus = p.inColdZone
        ? Math.max(0, ((coldByLevel && coldByLevel[normalized]) || 1.2) - 1)
        : 0;
      const iceBonus = p.onIce
        ? Math.max(0, ((iceByLevel && iceByLevel[normalized]) || 1.1) - 1)
        : 0;

      const maxMult = SURVIVAL_CONFIG.MAX_ENV_WARMTH_MULTIPLIER || 1.75;
      return Math.min(maxMult, 1 + windBonus + coldBonus + iceBonus);
    }

    getStats() {
      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      const levelId = this._getCurrentLevelId();
      const baseWarmthRate = this.getWarmthDecayRate(levelId);
      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      const player = playerSystem ? playerSystem.player : null;
      const inWindZone = Boolean(player && player.inWindZone && !player.inShelter);
      const inColdZone = Boolean(player && player.inColdZone && !player.inShelter);
      const onIce = Boolean(player && player.onIce && !player.inShelter);
      const inShelter = Boolean(player && player.inShelter);
      const levelSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('LevelSystem')
          : null;
      const shelterObj =
        levelSystem && typeof levelSystem.getActiveShelter === 'function'
          ? levelSystem.getActiveShelter(player) ||
            (typeof levelSystem.getNearShelter === 'function' ? levelSystem.getNearShelter() : null)
          : null;
      const envMult = inShelter ? 0 : this.getEnvironmentalWarmthMultiplier(levelId, player);
      return {
        health: this.health,
        hunger: this.hunger,
        warmth: this.warmth,
        maxHealth: this.maxHealth,
        maxHunger: SURVIVAL_CONFIG.MAX_HUNGER,
        maxWarmth: SURVIVAL_CONFIG.MAX_WARMTH,
        levelId,
        warmthDecayRate: baseWarmthRate,
        environmentWarmthMultiplier: envMult,
        effectiveWarmthDecayRate: baseWarmthRate * envMult,
        inWindZone,
        inColdZone,
        onIce,
        inShelter,
        shelter: shelterObj
          ? {
              id: shelterObj.id,
              type: shelterObj.type,
              label: shelterObj.label,
              fuel: shelterObj.fuel,
              maxFuel: shelterObj.maxFuel,
              healthPoolRemaining: shelterObj.healthPoolRemaining
            }
          : null,
        isWarmthCritical: this.warmth <= (SURVIVAL_CONFIG.WARMTH_CRITICAL_THRESHOLD || 20),
        isDead: this.isDead,
        isCritical:
          this.health <= 30 ||
          this.warmth <= (SURVIVAL_CONFIG.WARMTH_CRITICAL_THRESHOLD || 20) ||
          this.hunger <= 20
      };
    }

    update(dt, gameState) {
      if (this.isDead || !gameState || !gameState.isPlaying()) return;

      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      const levelId = this._getCurrentLevelId();
      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      const player = playerSystem ? playerSystem.player : null;
      const levelSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('LevelSystem')
          : null;

      if (player && player.inShelter) {
        this.hunger = Math.max(0, this.hunger - SURVIVAL_CONFIG.HUNGER_DECAY_PER_SEC * 0.35 * dt);
        const activeShelter =
          levelSystem && typeof levelSystem.getActiveShelter === 'function'
            ? levelSystem.getActiveShelter(player)
            : null;
        if (activeShelter && activeShelter.fuel > 0) {
          activeShelter.fuel = Math.max(0, activeShelter.fuel - activeShelter.fuelBurnPerSec * dt);
          this.warmth = Math.min(
            SURVIVAL_CONFIG.MAX_WARMTH,
            this.warmth + activeShelter.warmthRate * dt
          );
          if (this.health < this.maxHealth && activeShelter.healthPoolRemaining > 0) {
            const healDelta = Math.min(
              activeShelter.healthRate * dt,
              activeShelter.healthPoolRemaining,
              this.maxHealth - this.health
            );
            this.health += healDelta;
            activeShelter.healthPoolRemaining = Math.max(
              0,
              activeShelter.healthPoolRemaining - healDelta
            );
          }
        }
        if (gameState.levelTimeRemaining <= 0) {
          this.applyDamage(
            SURVIVAL_CONFIG.MAX_HEALTH * 2,
            'Expedition time expired before reaching the outpost beacon.'
          );
          return;
        }
        this._syncAndEmit();
        return;
      }

      const baseWarmthRate = this.getWarmthDecayRate(levelId);
      const envMult = this.getEnvironmentalWarmthMultiplier(levelId, player);

      this.hunger = Math.max(0, this.hunger - SURVIVAL_CONFIG.HUNGER_DECAY_PER_SEC * dt);
      this.warmth = Math.max(0, this.warmth - baseWarmthRate * envMult * dt);

      if (gameState.levelTimeRemaining <= 0) {
        this.applyDamage(
          SURVIVAL_CONFIG.MAX_HEALTH * 2,
          'Expedition time expired before reaching the outpost beacon.'
        );
        return;
      }

      let healthLoss = 0;
      let cause = '';

      if (this.warmth <= 0) {
        healthLoss += SURVIVAL_CONFIG.HYPOTHERMIA_DAMAGE_PER_SEC * dt;
        cause = 'Hypothermia depleted your warmth.';
      }
      if (this.hunger <= 0) {
        healthLoss += SURVIVAL_CONFIG.STARVATION_DAMAGE_PER_SEC * dt;
        cause = cause
          ? 'Starvation and extreme cold overwhelmed your expedition.'
          : 'Starvation depleted your strength.';
      }

      if (healthLoss > 0) {
        this.applyDamage(healthLoss, cause);
      } else {
        this._syncAndEmit();
      }
    }

    applyDamage(amount, cause) {
      if (this.isDead || amount <= 0) return;

      const { GAME_STATES, EVENTS } = FrozenExpedition.Config;
      this.health = Math.max(0, this.health - amount);
      if (cause) {
        this.lastDamageCause = cause;
      }

      const diedNow = this.health <= 0 && !this.isDead;
      if (diedNow) {
        this.isDead = true;
      }

      this._syncAndEmit();

      if (diedNow) {
        const gameState = this.context ? this.context.gameState : null;
        const reason = this.lastDamageCause || 'Your health reached zero in the Arctic.';

        if (gameState) {
          gameState.gameOverReason = reason;
        }

        if (this.context && this.context.eventBus) {
          const levelSystem =
            this.context && this.context.systemRegistry
              ? this.context.systemRegistry.get('LevelSystem')
              : null;
          this.context.eventBus.emit(EVENTS.PLAYER_DIED, { reason });
          this.context.eventBus.emit(EVENTS.GAME_OVER, {
            reason,
            crystalsCollected: gameState ? gameState.crystalsCollected : 0,
            totalCrystals: gameState ? gameState.totalCrystals : 12,
            timeSeconds: gameState ? gameState.activeSeconds : 0,
            hasCheckpoint: Boolean(
              levelSystem &&
                typeof levelSystem.hasActiveCheckpoint === 'function' &&
                levelSystem.hasActiveCheckpoint()
            )
          });
        }

        if (gameState) {
          gameState.setStatus(GAME_STATES.GAME_OVER);
        }
      }
    }

    /**
     * Restore appropriate health and survival minimums when respawning at a checkpoint.
     */
    reviveAtCheckpoint() {
      const { PLAYER_CONFIG, SURVIVAL_CONFIG } = FrozenExpedition.Config;
      this.isDead = false;
      this.lastDamageCause = '';
      this.health = Math.min(
        this.maxHealth,
        (PLAYER_CONFIG && PLAYER_CONFIG.CHECKPOINT_RESPAWN_HEALTH) || this.maxHealth
      );
      this.hunger = Math.max(
        this.hunger,
        (SURVIVAL_CONFIG && SURVIVAL_CONFIG.CHECKPOINT_MIN_HUNGER) || 65
      );
      this.warmth = Math.max(
        this.warmth,
        (SURVIVAL_CONFIG && SURVIVAL_CONFIG.CHECKPOINT_MIN_WARMTH) || 65
      );
      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      if (playerSystem && playerSystem.player) {
        playerSystem.player.inWindZone = false;
        playerSystem.player.inColdZone = false;
        playerSystem.player.windForceX = 0;
      }
      if (this.context && this.context.gameState) {
        this.context.gameState.gameOverReason = '';
      }
      this._syncAndEmit();
    }

    restoreHealth(amount, source = 'medkit') {
      if (this.isDead || amount <= 0 || this.health >= this.maxHealth) {
        return false;
      }
      const prevHealth = this.health;
      this.health = Math.min(this.maxHealth, this.health + amount);
      const healed = Math.max(0, this.health - prevHealth);
      this._syncAndEmit();

      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      if (playerSystem && typeof playerSystem.triggerHealFeedback === 'function') {
        playerSystem.triggerHealFeedback(healed);
      }

      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(FrozenExpedition.Config.EVENTS.PLAYER_HEALED, {
          amount,
          healed,
          health: this.health,
          maxHealth: this.maxHealth,
          source
        });
      }
      return true;
    }

    restoreHunger(amount) {
      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      if (this.isDead || amount <= 0 || this.hunger >= SURVIVAL_CONFIG.MAX_HUNGER) {
        return false;
      }
      this.hunger = Math.min(SURVIVAL_CONFIG.MAX_HUNGER, this.hunger + amount);
      this._syncAndEmit();
      return true;
    }

    restoreWarmth(amount) {
      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      if (this.isDead || amount <= 0 || this.warmth >= SURVIVAL_CONFIG.MAX_WARMTH) {
        return false;
      }
      this.warmth = Math.min(SURVIVAL_CONFIG.MAX_WARMTH, this.warmth + amount);
      this._syncAndEmit();
      return true;
    }

    render(_ctx, _viewport) {
      // Survival indicators and critical frost border are displayed by GameHUD.
    }

    _syncAndEmit() {
      const stats = this.getStats();
      if (this.context && this.context.gameState) {
        this.context.gameState.survival = {
          health: this.health,
          hunger: this.hunger,
          warmth: this.warmth
        };
      }
      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      if (playerSystem && playerSystem.player) {
        playerSystem.player.health = this.health;
        playerSystem.player.maxHealth = this.maxHealth;
        playerSystem.player.isDead = this.isDead;
        playerSystem.player.isWarmthCritical = Boolean(stats.isWarmthCritical);
      }
      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(FrozenExpedition.Config.EVENTS.SURVIVAL_UPDATED, stats);
      }
    }

    reset() {
      const { SURVIVAL_CONFIG, PLAYER_CONFIG } = FrozenExpedition.Config;
      this.maxHealth =
        (PLAYER_CONFIG && PLAYER_CONFIG.MAX_HEALTH) || SURVIVAL_CONFIG.MAX_HEALTH || 100;
      this.health = this.maxHealth;
      this.hunger = SURVIVAL_CONFIG.MAX_HUNGER;
      this.warmth = SURVIVAL_CONFIG.MAX_WARMTH;
      this.isDead = false;
      this.lastDamageCause = '';
      this._syncAndEmit();
    }
  }

  FrozenExpedition.SurvivalSystem = SurvivalSystem;
})(window);
