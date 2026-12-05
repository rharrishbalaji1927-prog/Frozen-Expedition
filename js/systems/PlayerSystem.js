/**
 * PlayerSystem for Phases 02-04.
 * Handles responsive horizontal acceleration/deceleration, gravity, controlled jump height,
 * ground-only jumping, movement-synced animation state & pose smoothing, snow particles,
 * and chasm safety respawn.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class PlayerSystem {
    constructor() {
      this.name = 'PlayerSystem';
      this.implemented = true;
      this.context = null;
      this.renderer = new FrozenExpedition.PlayerRenderer();
      this.player = this._createInitialPlayer();
      this.spawnPoint = { x: 110, y: 480 };
      this.particles = [];
    }

    _createInitialPlayer() {
      const { PLAYER_CONFIG } = FrozenExpedition.Config;
      return {
        x: 110,
        y: 480,
        width: PLAYER_CONFIG.WIDTH,
        height: PLAYER_CONFIG.HEIGHT,
        vx: 0,
        vy: 0,
        facing: 1,
        isGrounded: false,
        onIce: false,
        groundCollider: null,
        maxJumps: PLAYER_CONFIG.MAX_JUMPS || 2,
        jumpsRemaining: PLAYER_CONFIG.MAX_JUMPS || 2,
        jumpCount: 0,
        jumpBufferTimer: 0,
        coyoteTimer: 0,
        invulnTimer: 0,
        hitFlashTimer: 0,
        healFlashTimer: 0,
        maxHealth: PLAYER_CONFIG.MAX_HEALTH || 100,
        health: PLAYER_CONFIG.MAX_HEALTH || 100,
        isDead: false,
        isWarmthCritical: false,
        inShelter: false,
        activeShelterId: null,
        shelterLockTimer: 0,
        windForceX: 0,
        inWindZone: false,
        inColdZone: false,
        state: 'idle',
        animTime: 0,
        runCycle: 0,
        stepDustTimer: 0,
        anim: this.renderer.createAnimState(1)
      };
    }

    init(context) {
      this.context = context;
      this.reset();
    }

    setSpawnPoint(spawn) {
      if (!spawn) return;
      this.spawnPoint = { x: spawn.x, y: spawn.y };
    }

    spawnAt(x, y) {
      const { PLAYER_CONFIG } = FrozenExpedition.Config;

      const safeX = Number.isFinite(x) ? x : this.spawnPoint.x;
      const safeY = Number.isFinite(y) ? y : this.spawnPoint.y;

      this.player.x = safeX;
      this.player.y = safeY;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.facing = 1;
      this.player.isGrounded = false;
      this.player.onIce = false;
      this.player.groundCollider = null;
      this.player.maxJumps = PLAYER_CONFIG.MAX_JUMPS || 2;
      this.player.jumpsRemaining = this.player.maxJumps;
      this.player.jumpCount = 0;
      this.player.jumpBufferTimer = 0;
      this.player.coyoteTimer = 0;
      this.player.invulnTimer = 0;
      this.player.hitFlashTimer = 0;
      this.player.healFlashTimer = 0;
      this.player.isWarmthCritical = false;
      this.player.inShelter = false;
      this.player.activeShelterId = null;
      this.player.shelterLockTimer = 0;
      this.player.windForceX = 0;
      this.player.inWindZone = false;
      this.player.inColdZone = false;
      this.player.state = 'idle';
      this.player.animTime = 0;
      this.player.runCycle = 0;
      this.player.stepDustTimer = 0;
      this.player.anim = this.renderer.createAnimState(1);

      const survivalSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('SurvivalSystem')
          : null;
      this.player.maxHealth = survivalSystem
        ? survivalSystem.maxHealth
        : PLAYER_CONFIG.MAX_HEALTH || 100;
      this.player.health = survivalSystem ? survivalSystem.health : this.player.maxHealth;
      this.player.isDead = survivalSystem ? survivalSystem.isDead : false;

      const collisionSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('CollisionSystem')
          : null;
      if (collisionSystem && typeof collisionSystem.probeGrounded === 'function') {
        collisionSystem.probeGrounded(this.player);
        if (this.player.isGrounded) {
          this.player.coyoteTimer = PLAYER_CONFIG.COYOTE_TIME_SECONDS || 0.12;
        } else {
          this.player.jumpsRemaining = Math.max(0, this.player.maxJumps - 1);
        }
      }
    }

    /**
     * Clear transient jump timers cleanly when changing levels or reloading state.
     */
    resetJumpTimers() {
      const { PLAYER_CONFIG } = FrozenExpedition.Config;
      this.player.jumpBufferTimer = 0;
      this.player.coyoteTimer = this.player.isGrounded
        ? PLAYER_CONFIG.COYOTE_TIME_SECONDS || 0.12
        : 0;
    }

    update(dt, gameState) {
      if (!gameState || !gameState.isPlaying()) return;
      const { PLAYER_CONFIG, GAME_CONFIG, CAMERA_CONFIG, EVENTS } = FrozenExpedition.Config;
      const p = this.player;
      p.animTime += dt;
      this._updateParticles(dt);

      if (p.isDead || gameState.isGameOver()) {
        p.vx = 0;
        p.vy = 0;
        return;
      }

      const input = this.context.inputManager;
      const collisionSystem = this.context.systemRegistry.get('CollisionSystem');
      const levelSystem = this.context.systemRegistry.get('LevelSystem');

      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
      p.healFlashTimer = Math.max(0, (p.healFlashTimer || 0) - dt);

      if (p.inShelter) {
        p.shelterLockTimer = Math.max(0, (p.shelterLockTimer || 0) - dt);
        p.vx = 0;
        p.vy = 0;
        p.windForceX = 0;
        p.inWindZone = false;
        p.inColdZone = false;
        p.state = 'idle';
        this.renderer.updateAnim(p, dt, {
          justJumped: false,
          justDoubleJumped: false,
          justCoyoteJumped: false,
          justLanded: false,
          impactSpeed: 0
        });
        return;
      }

      const preImpactVy = p.vy;

      // Detach cleanly if platform broke, otherwise carry player smoothly with moving platform
      if (p.isGrounded && p.groundCollider) {
        if (p.groundCollider.disabled) {
          p.groundCollider = null;
          p.isGrounded = false;
          p.onIce = false;
        } else if (p.groundCollider.dx || p.groundCollider.dy) {
          p.x += p.groundCollider.dx || 0;
          p.y += p.groundCollider.dy || 0;
          if (levelSystem) {
            p.x = Math.max(0, Math.min(levelSystem.getLevelWidth() - p.width, p.x));
          }
        }
      }

      // Refresh current ground surface (handles snow/ice seams & ledge departures cleanly)
      if (p.isGrounded && collisionSystem && typeof collisionSystem.probeGrounded === 'function') {
        collisionSystem.probeGrounded(p);
      }
      if (p.isGrounded) {
        p.coyoteTimer = PLAYER_CONFIG.COYOTE_TIME_SECONDS || 0.12;
      } else {
        p.coyoteTimer = Math.max(0, (p.coyoteTimer || 0) - dt);
      }

      // 1. Horizontal input with responsive air steering & preserved snow/ice ground physics
      const axis = input ? input.getHorizontalAxis() : 0;
      const targetVx = axis * PLAYER_CONFIG.MAX_RUN_SPEED;
      let accel = PLAYER_CONFIG.AIR_ACCEL;
      let decel = PLAYER_CONFIG.AIR_DECEL;
      let turnAccel = PLAYER_CONFIG.AIR_TURN_ACCEL || PLAYER_CONFIG.AIR_ACCEL;
      if (p.isGrounded) {
        accel = p.onIce
          ? PLAYER_CONFIG.GROUND_ACCEL * PLAYER_CONFIG.ICE_ACCEL_MULTIPLIER
          : PLAYER_CONFIG.GROUND_ACCEL;
        decel = p.onIce
          ? PLAYER_CONFIG.GROUND_DECEL * PLAYER_CONFIG.ICE_DECEL_MULTIPLIER
          : PLAYER_CONFIG.GROUND_DECEL;
        turnAccel = decel;
      }

      if (axis !== 0) {
        p.facing = axis;
        const rate = Math.sign(targetVx) === Math.sign(p.vx) || p.vx === 0 ? accel : turnAccel;
        p.vx = this._moveToward(p.vx, targetVx, rate * dt);
      } else {
        p.vx = this._moveToward(p.vx, 0, decel * dt);
      }

      if (p.windForceX) {
        p.vx = Math.max(
          -PLAYER_CONFIG.MAX_RUN_SPEED * 1.15,
          Math.min(PLAYER_CONFIG.MAX_RUN_SPEED * 1.15, p.vx + p.windForceX * dt)
        );
        p.windForceX = 0;
      }

      // 2. Ground jump, coyote jump (counts as first jump), double-jump, jump buffer & cut
      p.maxJumps = PLAYER_CONFIG.MAX_JUMPS || 2;
      if (!p.isGrounded && p.jumpCount === 0) {
        // Walking off a ledge retains 1 midair jump (plus coyote first-jump window if still active)
        p.jumpsRemaining = Math.min(p.jumpsRemaining, Math.max(0, p.maxJumps - 1));
      }

      p.jumpBufferTimer = Math.max(0, (p.jumpBufferTimer || 0) - dt);
      const jumpPressed = Boolean(input && input.justPressed('jump'));
      const canCoyoteJump = !p.isGrounded && p.coyoteTimer > 0 && p.jumpCount === 0;
      const wantsFirstJump = p.isGrounded
        ? jumpPressed || p.jumpBufferTimer > 0
        : jumpPressed && canCoyoteJump;

      let justJumped = false;
      let justDoubleJumped = false;
      let justCoyoteJumped = false;
      if (wantsFirstJump && p.maxJumps > 0) {
        const wasCoyote = !p.isGrounded;
        p.vy = PLAYER_CONFIG.JUMP_VELOCITY;
        p.isGrounded = false;
        p.groundCollider = null;
        p.jumpCount = 1;
        p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
        p.jumpBufferTimer = 0;
        p.coyoteTimer = 0;
        justJumped = true;
        justCoyoteJumped = wasCoyote;
        this._spawnSnowBurst(
          p.x + p.width * 0.5 - (wasCoyote ? p.facing * 6 : 0),
          p.y + p.height,
          wasCoyote ? 6 : 7,
          wasCoyote ? 0.92 : 1,
          wasCoyote ? 'rgba(205, 244, 255,' : 'rgba(235, 248, 255,'
        );
      } else if (!p.isGrounded && jumpPressed) {
        if (p.jumpsRemaining > 0) {
          p.vy = PLAYER_CONFIG.DOUBLE_JUMP_VELOCITY || PLAYER_CONFIG.JUMP_VELOCITY;
          p.jumpCount = (p.jumpCount || 1) + 1;
          p.jumpsRemaining -= 1;
          p.jumpBufferTimer = 0;
          justJumped = true;
          justDoubleJumped = true;

          // Responsive directional air steer on double-jump
          if (axis !== 0) {
            p.facing = axis;
            const steerSpeed =
              PLAYER_CONFIG.MAX_RUN_SPEED * (PLAYER_CONFIG.DOUBLE_JUMP_STEER_RATIO || 0.94);
            if (Math.sign(p.vx) !== axis || Math.abs(p.vx) < steerSpeed) {
              p.vx = axis * steerSpeed;
            }
          }
          this._spawnDoubleJumpBurst(p.x + p.width * 0.5, p.y + p.height - 4);
        } else {
          // Out of midair jumps: buffer input for crisp landing jump if touching down soon
          p.jumpBufferTimer = PLAYER_CONFIG.JUMP_BUFFER_SECONDS || 0.11;
        }
      }

      if (input && input.justReleased('jump') && p.vy < 0) {
        p.vy *= PLAYER_CONFIG.JUMP_CUT_MULTIPLIER;
      }

      // 3. Natural gravity curve: lighter apex float while held, snappier descent
      let gravityMult = 1;
      if (
        !p.isGrounded &&
        Math.abs(p.vy) <= (PLAYER_CONFIG.APEX_VELOCITY_THRESHOLD || 110) &&
        input &&
        input.isHeld('jump')
      ) {
        gravityMult = PLAYER_CONFIG.APEX_GRAVITY_MULTIPLIER || 0.78;
      } else if (p.vy >= 0) {
        gravityMult = PLAYER_CONFIG.FALL_GRAVITY_MULTIPLIER;
      }
      p.vy = Math.min(
        PLAYER_CONFIG.MAX_FALL_SPEED,
        p.vy + PLAYER_CONFIG.GRAVITY * gravityMult * dt
      );

      // 4. Resolve collisions against ground, platforms, obstacles & bounds
      const result = collisionSystem
        ? collisionSystem.moveAndCollide(p, dt)
        : { landed: false, hitWall: false, hitCeiling: false };

      if (p.isGrounded) {
        p.jumpsRemaining = p.maxJumps;
        p.jumpCount = 0;
        p.coyoteTimer = PLAYER_CONFIG.COYOTE_TIME_SECONDS || 0.12;
      }

      if (result.landed) {
        const impactStrength = Math.min(1.35, Math.max(0.65, preImpactVy / 460));
        const dustCount = Math.min(12, Math.max(5, Math.round(preImpactVy / 75)));
        this._spawnSnowBurst(p.x + p.width * 0.5, p.y + p.height, dustCount, impactStrength);
        if (!p.onIce && axis === 0 && Math.abs(p.vx) < 8) {
          p.vx = 0;
        }
      }

      // 5. Safety respawn + cold-shock damage if player falls into a gap below level floor
      if (p.y > GAME_CONFIG.VIRTUAL_HEIGHT + CAMERA_CONFIG.FALL_RESPAWN_MARGIN) {
        this.hitHazard(
          FrozenExpedition.Config.SURVIVAL_CONFIG.CHASM_FALL_DAMAGE,
          'Fell into a glacial chasm.',
          0,
          0,
          { ignoreInvuln: true }
        );
        if (!p.isDead) {
          const safePoint = levelSystem
            ? typeof levelSystem.getActiveRespawnPoint === 'function'
              ? levelSystem.getActiveRespawnPoint()
              : levelSystem.getSpawnPoint()
            : this.spawnPoint;
          if (levelSystem && typeof levelSystem.resetHazardsNearPoint === 'function') {
            levelSystem.resetHazardsNearPoint(safePoint.x);
          }
          const enemySystem =
            this.context && this.context.systemRegistry
              ? this.context.systemRegistry.get('EnemySystem')
              : null;
          if (enemySystem && typeof enemySystem.resetNearPoint === 'function') {
            enemySystem.resetNearPoint(safePoint.x, safePoint.y);
          }
          this.spawnAt(safePoint.x, safePoint.y);
          p.invulnTimer = PLAYER_CONFIG.HAZARD_INVULN_SECONDS;
          p.hitFlashTimer = PLAYER_CONFIG.HIT_FLASH_SECONDS || 0.26;
          if (this.context.camera && levelSystem) {
            this.context.camera.follow(p, dt, levelSystem.getLevelWidth(), true);
          }
        }
      }

      // 6. Update movement-synchronized animation state machine
      const prevState = p.state;
      if (!p.isGrounded) {
        p.state = p.vy < 0 ? 'jumping' : 'falling';
        p.stepDustTimer = 0;
      } else if (Math.abs(p.vx) > 18) {
        p.state = 'running';
        // Synchronize stride frequency directly with horizontal travel distance
        const strideRadiansPerPx = 0.041;
        const prevSin = Math.sin(p.runCycle);
        p.runCycle += Math.abs(p.vx) * strideRadiansPerPx * dt;
        const currSin = Math.sin(p.runCycle);

        // Emit subtle footstep snow dust on stride zero-crossings
        if (prevSin * currSin <= 0 && Math.abs(p.vx) > 95) {
          this._spawnSnowBurst(
            p.x + p.width * 0.5 - p.facing * 5,
            p.y + p.height,
            3,
            0.55
          );
        }
      } else {
        p.state = 'idle';
        p.stepDustTimer = 0;
      }

      // 7. Update smooth animation pose blending, squash/stretch, scarf & backpack physics
      this.renderer.updateAnim(p, dt, {
        justJumped,
        justDoubleJumped,
        justCoyoteJumped,
        justLanded: result.landed,
        impactSpeed: preImpactVy
      });

      if (prevState !== p.state && this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.PLAYER_STATE_CHANGED, {
          previous: prevState,
          current: p.state
        });
      }

      if (this.context.eventBus && gameState) {
        this.context.eventBus.emit(EVENTS.PLAYER_MOVED, {
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          isGrounded: p.isGrounded,
          state: p.state
        });
      }
    }

    /**
     * Returns true while temporary post-damage invulnerability is active.
     * @returns {boolean}
     */
    isInvulnerable() {
      return this.player.invulnTimer > 0;
    }

    /**
     * Returns true if the player is still alive.
     * @returns {boolean}
     */
    isAlive() {
      return !this.player.isDead;
    }

    /**
     * Apply hazard damage with temporary invulnerability, knockback, death guard, and visual feedback.
     * @param {number} damage
     * @param {string} cause
     * @param {number} [knockbackVx=0]
     * @param {number} [knockbackVy=-260]
     * @param {{ ignoreInvuln?: boolean }} [options]
     * @returns {boolean}
     */
    hitHazard(damage, cause, knockbackVx = 0, knockbackVy = -260, options = {}) {
      const p = this.player;
      const survivalSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('SurvivalSystem')
          : null;

      if (p.isDead || (survivalSystem && survivalSystem.isDead) || damage <= 0) {
        return false;
      }
      if (!options.ignoreInvuln && p.invulnTimer > 0) {
        return false;
      }

      const { PLAYER_CONFIG, EVENTS } = FrozenExpedition.Config;
      p.invulnTimer = PLAYER_CONFIG.HAZARD_INVULN_SECONDS;
      p.hitFlashTimer = PLAYER_CONFIG.HIT_FLASH_SECONDS || 0.26;
      if (knockbackVx) {
        p.vx = knockbackVx;
      }
      if (knockbackVy) {
        p.vy = knockbackVy;
        p.isGrounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
      }
      this._spawnSnowBurst(p.x + p.width * 0.5, p.y + p.height * 0.6, 10, 1.2);
      if (this.context && this.context.camera && typeof this.context.camera.triggerShake === 'function') {
        this.context.camera.triggerShake(Math.min(10, 5 + damage * 0.16), 0.22);
      }

      if (survivalSystem) {
        survivalSystem.applyDamage(damage, cause);
      }
      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.PLAYER_DAMAGED, {
          damage,
          cause,
          health: p.health,
          maxHealth: p.maxHealth,
          isDead: p.isDead,
          invulnSeconds: PLAYER_CONFIG.HAZARD_INVULN_SECONDS
        });
      }
      return true;
    }

    /**
     * Convenience wrapper for enemy/combat damage using default knockback when omitted.
     */
    takeDamage(amount, cause, knockbackVx, knockbackVy) {
      const { PLAYER_CONFIG } = FrozenExpedition.Config;
      const kbVx =
        knockbackVx !== undefined
          ? knockbackVx
          : -this.player.facing * (PLAYER_CONFIG.DAMAGE_KNOCKBACK_VX || 210);
      const kbVy =
        knockbackVy !== undefined ? knockbackVy : PLAYER_CONFIG.DAMAGE_KNOCKBACK_VY || -260;
      return this.hitHazard(amount, cause, kbVx, kbVy);
    }

    /**
     * Respawn the explorer cleanly at an activated checkpoint with brief grace invulnerability.
     * @param {{x:number,y:number}} point
     */
    respawnAtCheckpoint(point) {
      if (!point) return;
      const { PLAYER_CONFIG } = FrozenExpedition.Config;
      this.spawnAt(point.x, point.y);
      this.player.invulnTimer = PLAYER_CONFIG.CHECKPOINT_RESPAWN_INVULN_SECONDS || 1.4;
      this.triggerHealFeedback(0);
    }

    /**
     * Trigger green/mint heal glow and upward particles when health is restored.
     * @param {number} [healedAmount=0]
     */
    triggerHealFeedback(_healedAmount = 0) {
      const { PLAYER_CONFIG } = FrozenExpedition.Config;
      const p = this.player;
      if (!p || p.isDead) return;
      p.healFlashTimer = PLAYER_CONFIG.HEAL_FLASH_SECONDS || 0.36;
      this._spawnSnowBurst(
        p.x + p.width * 0.5,
        p.y + p.height * 0.45,
        9,
        1.05,
        'rgba(110, 248, 186,'
      );
    }

    render(ctx, _viewport) {
      this._renderParticles(ctx);
      this.renderer.render(ctx, this.player);
    }

    _moveToward(current, target, maxDelta) {
      if (Math.abs(target - current) <= maxDelta) {
        return target;
      }
      return current + Math.sign(target - current) * maxDelta;
    }

    _spawnSnowBurst(x, y, count, power, colorPrefix = 'rgba(235, 248, 255,') {
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI + Math.random() * Math.PI;
        const speed = (28 + Math.random() * 68) * power;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y - 2,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.65 - 12,
          radius: 1.8 + Math.random() * 2.4,
          life: 0.3 + Math.random() * 0.25,
          maxLife: 0.55,
          color: colorPrefix
        });
      }
    }

    _spawnDoubleJumpBurst(x, y) {
      // Crisp outward frost ring beneath boots for distinct double-jump feedback
      const count = 10;
      for (let i = 0; i < count; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const spread = 0.25 + (i / count) * 0.75;
        this.particles.push({
          x: x + side * (4 + spread * 8),
          y,
          vx: side * (55 + spread * 95),
          vy: 18 + (i % 3) * 18,
          radius: 2.1 + (i % 2) * 1.1,
          life: 0.34,
          maxLife: 0.34,
          color: i % 2 === 0 ? 'rgba(136, 238, 255,' : 'rgba(230, 249, 255,'
        });
      }
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.vy += 260 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
    }

    _renderParticles(ctx) {
      for (const pt of this.particles) {
        const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife)) * 0.85;
        ctx.fillStyle = `${pt.color || 'rgba(235, 248, 255,'} ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    reset() {
      const levelSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('LevelSystem')
          : null;
      const spawn = levelSystem ? levelSystem.getSpawnPoint() : this.spawnPoint;
      this.spawnPoint = { x: spawn.x, y: spawn.y };
      this.spawnAt(spawn.x, spawn.y);
      this.particles.length = 0;
    }
  }

  FrozenExpedition.PlayerSystem = PlayerSystem;
})(window);
