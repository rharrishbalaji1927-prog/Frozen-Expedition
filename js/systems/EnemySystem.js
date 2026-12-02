/**
 * EnemySystem (Phase 07 - Commit 1).
 * Modular enemy AI controller supporting distinct Arctic enemy archetypes,
 * level-scaled speed/aggression, detection/chase/attack state machines,
 * ranged frost projectiles, terrain collision, and combat feedback.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class EnemySystem {
    constructor() {
      this.name = 'EnemySystem';
      this.implemented = true;
      this.context = null;
      this.enemies = [];
      this.projectiles = [];
      this.effects = [];
      this.animTime = 0;
    }

    init(context) {
      this.context = context;
      this.reset();
    }

    reset() {
      const levelSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('LevelSystem')
          : null;
      this.loadForLevel(levelSystem ? levelSystem.levelData : null);
    }

    /**
     * Spawn level enemies from active levelData with progressive difficulty scaling.
     * @param {Object|null} levelData
     */
    loadForLevel(levelData) {
      this.enemies = [];
      this.projectiles = [];
      this.effects = [];
      this.animTime = 0;

      if (!levelData || !Array.isArray(levelData.enemies)) {
        return;
      }

      const { ENEMY_CONFIG } = FrozenExpedition.Config;
      const levelId = Math.max(1, Math.min(5, levelData.id || 1));
      const scale = ENEMY_CONFIG.LEVEL_SCALING[levelId] || ENEMY_CONFIG.LEVEL_SCALING[1];

      this.enemies = levelData.enemies.map((spec, idx) => {
        const type = spec.type || 'frost_crawler';
        const base = ENEMY_CONFIG.ARCHETYPES[type] || ENEMY_CONFIG.ARCHETYPES.frost_crawler;
        const speedMult = (spec.speedMult || 1) * scale.speedMult;
        const aggMult = (spec.aggressionMult || 1) * scale.aggressionMult;
        const cooldownMult = (spec.cooldownMult || 1) * scale.cooldownMult;
        const damageMult = (spec.damageMult || 1) * scale.damageMult;

        return {
          id: idx + 1,
          type,
          x: spec.x,
          y: spec.y,
          baseX: spec.x,
          baseY: spec.y,
          width: spec.width || base.width,
          height: spec.height || base.height,
          minX: spec.minX,
          maxX: spec.maxX,
          dir: spec.dir || 1,
          vx: 0,
          vy: 0,
          state: 'patrol',
          stateTimer: 0,
          cooldownTimer: (spec.initialDelay || 0) * 0.5,
          phase: idx * 0.9,
          patrolSpeed: Math.round((spec.patrolSpeed || base.patrolSpeed) * speedMult),
          chaseSpeed: Math.round((spec.chaseSpeed || base.chaseSpeed || base.patrolSpeed * 1.5) * speedMult),
          attackSpeed: Math.round((spec.attackSpeed || base.lungeSpeed || base.swoopSpeed || 280) * speedMult),
          detectRange: Math.round((spec.detectRange || base.detectRange) * aggMult),
          lungeRange: Math.round((spec.lungeRange || base.lungeRange || 110) * Math.min(1.18, aggMult)),
          allowLunge: spec.allowLunge !== undefined ? spec.allowLunge : levelId >= 2,
          alertDuration: Math.max(0.14, (base.alertDuration || 0.22) / aggMult),
          windupDuration: Math.max(0.18, (base.windupDuration || 0.35) * cooldownMult),
          attackDuration: base.attackDuration || 0.4,
          recoverDuration: Math.max(0.45, (base.recoverDuration || 0.9) * cooldownMult),
          damage: Math.round((spec.damage || base.damage || base.contactDamage || 16) * damageMult),
          projectileDamage: Math.round((spec.projectileDamage || base.projectileDamage || 16) * damageMult),
          projectileSpeed: Math.round((spec.projectileSpeed || base.projectileSpeed || 280) * speedMult),
          projectileRadius: base.projectileRadius || 7,
          knockbackVx: base.knockbackVx || 220,
          knockbackVy: base.knockbackVy || -275,
          targetX: spec.x,
          targetY: spec.y,
          diveStartX: spec.x,
          diveStartY: spec.y,
          attackHitApplied: false
        };
      });
    }

    update(dt, gameState) {
      if (!gameState || !gameState.isPlaying()) return;

      this.animTime += dt;
      this._updateEffects(dt);

      const playerSystem = this.context.systemRegistry.get('PlayerSystem');
      const collisionSystem = this.context.systemRegistry.get('CollisionSystem');
      const levelSystem = this.context.systemRegistry.get('LevelSystem');
      if (!playerSystem) return;

      const p = playerSystem.player;
      for (const enemy of this.enemies) {
        if (enemy.cooldownTimer > 0) {
          enemy.cooldownTimer = Math.max(0, enemy.cooldownTimer - dt);
        }

        if (enemy.type === 'frost_crawler') {
          this._updateFrostCrawler(enemy, dt, p);
        } else if (enemy.type === 'ice_sentinel') {
          this._updateIceSentinel(enemy, dt, p);
        } else if (enemy.type === 'storm_wraith') {
          this._updateStormWraith(enemy, dt, p);
        }

        const cause = this._getContactCause(enemy.type);
        this._checkPlayerContact(enemy, playerSystem, cause);
      }

      this._updateProjectiles(dt, playerSystem, collisionSystem, levelSystem);
    }

    _getContactCause(type) {
      if (type === 'ice_sentinel') return 'Struck by an Ice Sentinel drone.';
      if (type === 'storm_wraith') return 'Ambushed by a swooping Storm Wraith.';
      return 'Mauled by a Frost Stalker.';
    }

    _updateFrostCrawler(e, dt, p) {
      const pCx = p.x + p.width * 0.5;
      const pCy = p.y + p.height * 0.5;
      const eCx = e.x + e.width * 0.5;
      const eCy = e.y + e.height * 0.5;
      const dx = pCx - eCx;
      const dy = pCy - eCy;
      const distX = Math.abs(dx);
      const inBandY = Math.abs(dy) <= 135;
      const playerInsideLeash = pCx >= e.minX - 65 && pCx <= e.maxX + e.width + 65;

      if (e.state === 'patrol') {
        e.vx = e.dir * e.patrolSpeed;
        this._moveHorizontally(e, e.vx, dt, true);

        if (e.cooldownTimer <= 0 && distX <= e.detectRange && inBandY && playerInsideLeash) {
          e.dir = dx >= 0 ? 1 : -1;
          e.state = 'alert';
          e.stateTimer = e.alertDuration;
          e.vx = 0;
        }
      } else if (e.state === 'alert') {
        e.dir = dx >= 0 ? 1 : -1;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'chase';
        }
      } else if (e.state === 'chase') {
        if (!playerInsideLeash || !inBandY || distX > e.detectRange * 1.38) {
          e.state = 'patrol';
          return;
        }

        if (Math.abs(dx) > 6) {
          e.dir = dx >= 0 ? 1 : -1;
        }

        if (e.allowLunge && e.cooldownTimer <= 0 && distX <= e.lungeRange && Math.abs(dy) <= 68) {
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.vx = 0;
          return;
        }

        e.vx = e.dir * e.chaseSpeed;
        this._moveHorizontally(e, e.vx, dt, false);
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = e.attackDuration;
          e.vx = e.dir * e.attackSpeed;
          this._spawnBurst(e.x + e.width * 0.5, e.y + e.height - 4, 'rgba(170, 238, 255,', 6);
        }
      } else if (e.state === 'attack') {
        this._moveHorizontally(e, e.vx, dt, false);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0 || (e.dir < 0 && e.x <= e.minX) || (e.dir > 0 && e.x >= e.maxX)) {
          e.state = 'recover';
          e.stateTimer = e.recoverDuration;
          e.cooldownTimer = e.recoverDuration;
          e.vx = 0;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = distX <= e.detectRange && inBandY && playerInsideLeash ? 'chase' : 'patrol';
        }
      }
    }

    _updateIceSentinel(e, dt, p) {
      const pCx = p.x + p.width * 0.5;
      const pCy = p.y + p.height * 0.5;
      const eCx = e.x + e.width * 0.5;
      const eCy = e.y + e.height * 0.5;
      const dx = pCx - eCx;
      const dy = pCy - eCy;
      const dist = Math.hypot(dx, dy);

      e.y = e.baseY + Math.sin(this.animTime * 2.6 + e.phase) * 8;

      if (e.state === 'patrol') {
        this._moveHorizontally(e, e.dir * e.patrolSpeed, dt, true);
        if (e.cooldownTimer <= 0 && dist <= e.detectRange && Math.abs(dy) <= 230) {
          e.dir = dx >= 0 ? 1 : -1;
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.targetX = pCx;
          e.targetY = pCy;
        }
      } else if (e.state === 'windup') {
        e.dir = dx >= 0 ? 1 : -1;
        // Track gently until final 35% lock-on so the shot is dodgeable
        if (e.stateTimer > e.windupDuration * 0.35) {
          e.targetX = pCx;
          e.targetY = pCy;
        }
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          this._fireFrostBolt(e);
          e.state = 'recover';
          e.stateTimer = e.recoverDuration * 0.45;
          e.cooldownTimer = e.recoverDuration;
        }
      } else if (e.state === 'recover') {
        this._moveHorizontally(e, e.dir * e.patrolSpeed * 0.6, dt, true);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
        }
      }
    }

    _updateStormWraith(e, dt, p) {
      const pCx = p.x + p.width * 0.5;
      const pCy = p.y + p.height * 0.5;
      const eCx = e.x + e.width * 0.5;
      const eCy = e.y + e.height * 0.5;
      const dx = pCx - eCx;
      const dy = pCy - eCy;
      const distX = Math.abs(dx);
      const inDiveZone = pCx >= e.minX - 90 && pCx <= e.maxX + e.width + 90 && pCy >= e.baseY - 35;

      if (e.state === 'patrol') {
        e.y = e.baseY + Math.sin(this.animTime * 3.1 + e.phase) * 9;
        this._moveHorizontally(e, e.dir * e.patrolSpeed, dt, true);
        if (e.cooldownTimer <= 0 && distX <= e.detectRange && inDiveZone) {
          e.dir = dx >= 0 ? 1 : -1;
          e.state = 'alert';
          e.stateTimer = e.alertDuration;
        }
      } else if (e.state === 'alert') {
        e.dir = dx >= 0 ? 1 : -1;
        e.y -= 35 * dt;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.targetX = Math.max(e.minX, Math.min(e.maxX, pCx - e.width * 0.5));
          e.targetY = Math.min(522, Math.max(e.baseY + 45, p.y + 8));
          e.diveStartX = e.x;
          e.diveStartY = e.y;
        }
      } else if (e.state === 'windup') {
        e.y -= 28 * dt;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = e.attackDuration;
          e.diveStartX = e.x;
          e.diveStartY = e.y;
          this._spawnBurst(eCx, eCy, 'rgba(130, 224, 255,', 6);
        }
      } else if (e.state === 'attack') {
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        const t = 1 - e.stateTimer / Math.max(0.01, e.attackDuration);
        // Smooth U-shaped swoop dive and upswing
        e.x = e.diveStartX + (e.targetX - e.diveStartX) * t;
        e.y = e.diveStartY + (e.targetY - e.diveStartY) * Math.sin(t * Math.PI);
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.recoverDuration * 0.55;
          e.cooldownTimer = e.recoverDuration;
        }
      } else if (e.state === 'recover') {
        e.y += (e.baseY - e.y) * Math.min(1, dt * 5.5);
        this._moveHorizontally(e, e.dir * e.patrolSpeed * 0.8, dt, true);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.y = e.baseY;
          e.state = 'patrol';
        }
      }
    }

    _moveHorizontally(e, vx, dt, bounceAtBounds) {
      e.x += vx * dt;
      if (e.x <= e.minX) {
        e.x = e.minX;
        if (bounceAtBounds) e.dir = 1;
      } else if (e.x >= e.maxX) {
        e.x = e.maxX;
        if (bounceAtBounds) e.dir = -1;
      }
    }

    _fireFrostBolt(e) {
      const { ENEMY_CONFIG } = FrozenExpedition.Config;
      if (this.projectiles.length >= ENEMY_CONFIG.MAX_ACTIVE_PROJECTILES) {
        this.projectiles.shift();
      }
      const startX = e.x + e.width * 0.5 + e.dir * 14;
      const startY = e.y + e.height * 0.5;
      const dx = e.targetX - startX;
      const dy = e.targetY - startY;
      const len = Math.max(1, Math.hypot(dx, dy));

      this.projectiles.push({
        x: startX,
        y: startY,
        vx: (dx / len) * e.projectileSpeed,
        vy: (dy / len) * e.projectileSpeed,
        radius: e.projectileRadius,
        damage: e.projectileDamage,
        life: 2.6,
        phase: this.animTime
      });
      this._spawnBurst(startX, startY, 'rgba(128, 240, 255,', 6);
    }

    _updateProjectiles(dt, playerSystem, collisionSystem, levelSystem) {
      const p = playerSystem.player;
      const levelWidth = levelSystem ? levelSystem.getLevelWidth() : 4800;
      const colliders =
        collisionSystem && Array.isArray(collisionSystem.colliders) ? collisionSystem.colliders : [];

      for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
        const proj = this.projectiles[i];
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        proj.life -= dt;

        if (proj.life <= 0 || proj.x < -40 || proj.x > levelWidth + 40 || proj.y < -40 || proj.y > 820) {
          this.projectiles.splice(i, 1);
          continue;
        }

        const box = {
          x: proj.x - proj.radius,
          y: proj.y - proj.radius,
          width: proj.radius * 2,
          height: proj.radius * 2
        };

        // Player hit check
        if (this._aabbOverlap(p, box)) {
          const knockDir = proj.vx >= 0 ? 1 : -1;
          playerSystem.hitHazard(
            proj.damage,
            'Hit by an Ice Sentinel frost bolt.',
            knockDir * 195,
            -235
          );
          this._spawnBurst(proj.x, proj.y, 'rgba(145, 242, 255,', 8);
          this.projectiles.splice(i, 1);
          continue;
        }

        // Solid terrain/gate shatter check
        let blocked = false;
        for (const col of colliders) {
          if (col.disabled) continue;
          if (this._aabbOverlap(box, col)) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          this._spawnBurst(proj.x, proj.y, 'rgba(175, 236, 255,', 5);
          this.projectiles.splice(i, 1);
        }
      }
    }

    _checkPlayerContact(enemy, playerSystem, cause) {
      const p = playerSystem.player;
      const hitbox = {
        x: enemy.x + 4,
        y: enemy.y + 4,
        width: Math.max(10, enemy.width - 8),
        height: Math.max(10, enemy.height - 6)
      };

      if (this._aabbOverlap(p, hitbox)) {
        const knockDir = p.x + p.width * 0.5 < enemy.x + enemy.width * 0.5 ? -1 : 1;
        const hit = playerSystem.hitHazard(
          enemy.damage,
          cause,
          knockDir * enemy.knockbackVx,
          enemy.knockbackVy
        );
        if (hit) {
          this._spawnBurst(
            p.x + p.width * 0.5,
            p.y + p.height * 0.5,
            'rgba(255, 138, 128,',
            9
          );
        }
      }
    }

    _spawnBurst(x, y, colorPrefix, count = 6) {
      for (let i = 0; i < count; i += 1) {
        const ang = (Math.PI * 2 * i) / count + this.animTime * 0.7;
        const spd = 40 + (i % 3) * 35;
        this.effects.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          life: 0.38,
          maxLife: 0.38,
          size: 2.2 + (i % 2) * 1.2,
          color: colorPrefix
        });
      }
    }

    _updateEffects(dt) {
      for (let i = this.effects.length - 1; i >= 0; i -= 1) {
        const ef = this.effects[i];
        ef.x += ef.vx * dt;
        ef.y += ef.vy * dt;
        ef.vy += 220 * dt;
        ef.life -= dt;
        if (ef.life <= 0) {
          this.effects.splice(i, 1);
        }
      }
    }

    _aabbOverlap(a, b) {
      return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
      );
    }

    _isVisible(x, width, viewLeft, viewRight, margin = 120) {
      return x + width >= viewLeft - margin && x <= viewRight + margin;
    }

    render(ctx, viewport) {
      const camera = this.context ? this.context.camera : null;
      const viewLeft = camera ? camera.x : 0;
      const viewWidth = camera ? camera.viewWidth : (viewport ? viewport.width : 1280);
      const viewRight = viewLeft + viewWidth;

      for (const enemy of this.enemies) {
        if (!this._isVisible(enemy.x, enemy.width, viewLeft, viewRight, 90)) continue;
        if (enemy.type === 'frost_crawler') {
          this._renderFrostCrawler(ctx, enemy);
        } else if (enemy.type === 'ice_sentinel') {
          this._renderIceSentinel(ctx, enemy);
        } else if (enemy.type === 'storm_wraith') {
          this._renderStormWraith(ctx, enemy);
        }
        if (enemy.state === 'alert' || enemy.state === 'windup') {
          this._renderTelegraphBadge(ctx, enemy);
        }
      }

      this._renderProjectiles(ctx, viewLeft, viewRight);
      this._renderEffects(ctx, viewLeft, viewRight);
    }

    _renderFrostCrawler(ctx, e) {
      const cx = e.x + e.width * 0.5;
      const bottomY = e.y + e.height;
      const aggressive = e.state === 'chase' || e.state === 'windup' || e.state === 'attack';
      const stride = Math.sin(this.animTime * (aggressive ? 18 : 10) + e.phase) * 5;

      ctx.save();
      ctx.translate(cx, bottomY);
      ctx.scale(e.dir, 1);

      // Ground contact shadow
      ctx.fillStyle = 'rgba(11, 29, 46, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, e.width * 0.48, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Articulated frost legs
      ctx.fillStyle = '#1b4768';
      ctx.fillRect(-13 + stride * 0.7, -9, 6, 9);
      ctx.fillRect(6 - stride * 0.7, -9, 6, 9);

      // Sleek crystalline beast torso
      ctx.fillStyle = aggressive ? '#235e87' : '#2a6f9c';
      ctx.beginPath();
      ctx.moveTo(-18, -8);
      ctx.lineTo(-14, -22);
      ctx.lineTo(0, -27);
      ctx.lineTo(15, -22);
      ctx.lineTo(19, -11);
      ctx.lineTo(13, -6);
      ctx.lineTo(-15, -6);
      ctx.closePath();
      ctx.fill();

      // Jagged dorsal frost spines
      ctx.fillStyle = aggressive ? '#ffb8b8' : '#aee9ff';
      ctx.beginPath();
      ctx.moveTo(-11, -21);
      ctx.lineTo(-6, -32);
      ctx.lineTo(-1, -24);
      ctx.lineTo(5, -31);
      ctx.lineTo(9, -22);
      ctx.closePath();
      ctx.fill();

      // Glowing eye
      ctx.fillStyle = aggressive ? '#ff5f6d' : '#7ef3ff';
      ctx.beginPath();
      ctx.arc(11, -15, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderIceSentinel(ctx, e) {
      const cx = e.x + e.width * 0.5;
      const cy = e.y + e.height * 0.5;
      const isCharging = e.state === 'windup';
      const chargePct = isCharging
        ? Math.max(0, Math.min(1, 1 - e.stateTimer / Math.max(0.01, e.windupDuration)))
        : 0;

      ctx.save();
      ctx.translate(cx, cy);

      // Charge halo telegraph
      if (isCharging) {
        ctx.strokeStyle = `rgba(255, 118, 128, ${0.4 + chargePct * 0.55})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 22 + chargePct * 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rotating outer cryo-diamond frame
      ctx.save();
      ctx.rotate(this.animTime * (isCharging ? 4.4 : 1.8));
      ctx.fillStyle = '#1e5078';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(18, 0);
      ctx.lineTo(0, 18);
      ctx.lineTo(-18, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#9ceeff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Aimed cryo eye core
      ctx.fillStyle = isCharging ? '#ff6b7a' : '#58e2ff';
      ctx.beginPath();
      ctx.arc(e.dir * 3, 0, 7 + chargePct * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.dir * 4.5, -1, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderStormWraith(ctx, e) {
      const cx = e.x + e.width * 0.5;
      const cy = e.y + e.height * 0.5;
      const diving = e.state === 'attack';
      const flap = Math.sin(this.animTime * (diving ? 20 : 9) + e.phase) * 7;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(e.dir, 1);

      // Wing sweep silhouette
      ctx.fillStyle = diving ? '#523474' : '#264b75';
      ctx.beginPath();
      ctx.moveTo(-20, -4 - flap * 0.6);
      ctx.lineTo(-4, -12);
      ctx.lineTo(16, -2);
      ctx.lineTo(22, 4);
      ctx.lineTo(3, 8);
      ctx.lineTo(-18, 5 + flap * 0.4);
      ctx.closePath();
      ctx.fill();

      // Frost wing edge trim
      ctx.strokeStyle = diving ? '#ff9db3' : '#9eeeff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Eye flare
      ctx.fillStyle = diving || e.state === 'windup' ? '#ff647d' : '#9ef6ff';
      ctx.beginPath();
      ctx.arc(11, -1, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderTelegraphBadge(ctx, e) {
      const bx = e.x + e.width * 0.5;
      const by = e.y - 14;
      ctx.save();
      ctx.fillStyle = e.state === 'windup' ? '#ff5f6d' : '#ffd166';
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#081828';
      ctx.fillRect(bx - 1.3, by - 4.5, 2.6, 5.2);
      ctx.fillRect(bx - 1.3, by + 2, 2.6, 2.2);
      ctx.restore();
    }

    _renderProjectiles(ctx, viewLeft, viewRight) {
      for (const proj of this.projectiles) {
        if (!this._isVisible(proj.x - proj.radius, proj.radius * 2, viewLeft, viewRight, 60)) continue;
        ctx.save();
        ctx.fillStyle = 'rgba(116, 236, 255, 0.36)';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius * 1.75, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#d9fbff';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _renderEffects(ctx, viewLeft, viewRight) {
      for (const ef of this.effects) {
        if (!this._isVisible(ef.x, ef.size * 2, viewLeft, viewRight, 40)) continue;
        const alpha = Math.max(0, ef.life / ef.maxLife);
        ctx.fillStyle = `${ef.color} ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  FrozenExpedition.EnemySystem = EnemySystem;
})(window);
