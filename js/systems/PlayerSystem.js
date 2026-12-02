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
      this.player.x = x;
      this.player.y = y;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.facing = 1;
      this.player.isGrounded = false;
      this.player.state = 'idle';
      this.player.animTime = 0;
      this.player.runCycle = 0;
      this.player.stepDustTimer = 0;
      this.player.anim = this.renderer.createAnimState(1);
    }

    update(dt, gameState) {
      const { PLAYER_CONFIG, GAME_CONFIG, CAMERA_CONFIG, EVENTS } = FrozenExpedition.Config;
      const input = this.context.inputManager;
      const collisionSystem = this.context.systemRegistry.get('CollisionSystem');
      const levelSystem = this.context.systemRegistry.get('LevelSystem');

      const p = this.player;
      p.animTime += dt;
      const preImpactVy = p.vy;

      // 1. Horizontal input with smooth acceleration & deceleration
      const axis = input ? input.getHorizontalAxis() : 0;
      const targetVx = axis * PLAYER_CONFIG.MAX_RUN_SPEED;
      const accel = p.isGrounded ? PLAYER_CONFIG.GROUND_ACCEL : PLAYER_CONFIG.AIR_ACCEL;
      const decel = p.isGrounded ? PLAYER_CONFIG.GROUND_DECEL : PLAYER_CONFIG.AIR_DECEL;

      if (axis !== 0) {
        p.facing = axis;
        const rate = Math.sign(targetVx) === Math.sign(p.vx) || p.vx === 0 ? accel : decel;
        p.vx = this._moveToward(p.vx, targetVx, rate * dt);
      } else {
        p.vx = this._moveToward(p.vx, 0, decel * dt);
      }

      // 2. Ground-only jump + variable jump height on early release
      let justJumped = false;
      if (input && input.justPressed('jump') && p.isGrounded) {
        p.vy = PLAYER_CONFIG.JUMP_VELOCITY;
        p.isGrounded = false;
        justJumped = true;
        this._spawnSnowBurst(p.x + p.width * 0.5, p.y + p.height, 7, 1);
      }

      if (input && input.justReleased('jump') && p.vy < 0) {
        p.vy *= PLAYER_CONFIG.JUMP_CUT_MULTIPLIER;
      }

      // 3. Gravity with slightly snappier descent
      const gravityMult = p.vy >= 0 ? PLAYER_CONFIG.FALL_GRAVITY_MULTIPLIER : 1;
      p.vy = Math.min(
        PLAYER_CONFIG.MAX_FALL_SPEED,
        p.vy + PLAYER_CONFIG.GRAVITY * gravityMult * dt
      );

      // 4. Resolve collisions against ground, platforms, obstacles & bounds
      const result = collisionSystem
        ? collisionSystem.moveAndCollide(p, dt)
        : { landed: false, hitWall: false, hitCeiling: false };

      if (result.landed) {
        this._spawnSnowBurst(p.x + p.width * 0.5, p.y + p.height, 9, 1.15);
      }

      // 5. Safety respawn + cold-shock damage if player falls into a gap below level floor
      if (p.y > GAME_CONFIG.VIRTUAL_HEIGHT + CAMERA_CONFIG.FALL_RESPAWN_MARGIN) {
        const safePoint = levelSystem ? levelSystem.getSpawnPoint() : this.spawnPoint;
        this.spawnAt(safePoint.x, safePoint.y);
        if (this.context.camera && levelSystem) {
          this.context.camera.follow(p, dt, levelSystem.getLevelWidth(), true);
        }
        const survivalSystem = this.context.systemRegistry
          ? this.context.systemRegistry.get('SurvivalSystem')
          : null;
        if (survivalSystem) {
          survivalSystem.applyDamage(
            FrozenExpedition.Config.SURVIVAL_CONFIG.CHASM_FALL_DAMAGE,
            'Fell into a glacial chasm.'
          );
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
        justLanded: result.landed,
        impactSpeed: preImpactVy
      });

      this._updateParticles(dt);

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

    _spawnSnowBurst(x, y, count, power) {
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
          maxLife: 0.55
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
        ctx.fillStyle = `rgba(235, 248, 255, ${alpha.toFixed(3)})`;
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
