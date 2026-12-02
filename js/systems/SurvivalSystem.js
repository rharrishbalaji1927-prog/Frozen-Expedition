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
    }

    init(context) {
      this.context = context;
      this.reset();
    }

    getStats() {
      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      return {
        health: this.health,
        hunger: this.hunger,
        warmth: this.warmth,
        maxHealth: this.maxHealth,
        maxHunger: SURVIVAL_CONFIG.MAX_HUNGER,
        maxWarmth: SURVIVAL_CONFIG.MAX_WARMTH,
        isDead: this.isDead,
        isCritical: this.health <= 30 || this.warmth <= 20 || this.hunger <= 20
      };
    }

    update(dt, gameState) {
      if (this.isDead || !gameState || !gameState.isPlaying()) return;

      const { SURVIVAL_CONFIG } = FrozenExpedition.Config;
      const playerSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('PlayerSystem')
          : null;
      const inWind = Boolean(playerSystem && playerSystem.player.inWindZone);
      const warmthMult = inWind ? 1.85 : 1;

      this.hunger = Math.max(0, this.hunger - SURVIVAL_CONFIG.HUNGER_DECAY_PER_SEC * dt);
      this.warmth = Math.max(0, this.warmth - SURVIVAL_CONFIG.WARMTH_DECAY_PER_SEC * warmthMult * dt);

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
