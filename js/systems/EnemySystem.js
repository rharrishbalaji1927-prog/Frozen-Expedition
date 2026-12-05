/**
 * EnemySystem (Phase 07 - Commit 2).
 * Modular enemy AI controller supporting distinct Arctic archetypes,
 * environment interactions (ice momentum, moving platforms, obstacle/spike vaulting,
 * chasm avoidance, wind drift, gate line-of-sight), attack variants, and squad coordination.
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

      const { ENEMY_CONFIG, LEVEL_MANIFEST } = FrozenExpedition.Config;
      const maxLevel = Array.isArray(LEVEL_MANIFEST) ? LEVEL_MANIFEST.length : 10;
      const levelId = Math.max(1, Math.min(maxLevel, levelData.id || 1));
      const scale = ENEMY_CONFIG.LEVEL_SCALING[levelId] || ENEMY_CONFIG.LEVEL_SCALING[1];

      this.enemies = levelData.enemies.map((spec, idx) => {
        const type = spec.type || 'frost_crawler';
        const base = ENEMY_CONFIG.ARCHETYPES[type] || ENEMY_CONFIG.ARCHETYPES.frost_crawler;
        const speedMult = (spec.speedMult || 1) * scale.speedMult;
        const aggMult = (spec.aggressionMult || 1) * scale.aggressionMult;
        const cooldownMult = (spec.cooldownMult || 1) * scale.cooldownMult;
        const damageMult = (spec.damageMult || 1) * scale.damageMult;

        const spawnPlat =
          typeof spec.platformIndex === 'number' && levelData.platforms
            ? levelData.platforms[spec.platformIndex] || null
            : null;
        const width = spec.width || base.width;
        const height = spec.height || base.height;
        const startX = spec.x;
        const startY = spawnPlat ? spawnPlat.y - height : spec.y;

        const enemy = {
          id: idx + 1,
          type,
          groupId: spec.groupId || null,
          x: startX,
          y: startY,
          baseX: startX,
          baseY: startY,
          width,
          height,
          minX: spec.minX,
          maxX: spec.maxX,
          followPlatformBounds: Boolean(spec.followPlatformBounds || spawnPlat),
          baseDir: spec.dir || 1,
          dir: spec.dir || 1,
          vx: 0,
          vy: 0,
          isGrounded: type === 'frost_crawler',
          onIce: false,
          inWindZone: false,
          groundCollider: spawnPlat,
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
          allowJump: spec.allowJump !== undefined ? spec.allowJump : levelId >= 2,
          allowPounce: spec.allowPounce !== undefined ? spec.allowPounce : levelId >= 3,
          fireMode: spec.fireMode || 'single',
          burstRemaining: 0,
          burstTimer: 0,
          burstDelay: base.burstDelay || 0.18,
          spreadAngle: base.spreadAngle || 0.16,
          fanAngle: base.fanAngle || 0.21,
          dropFrostShard: Boolean(spec.dropFrostShard),
          shardDropped: false,
          shardSpeed: Math.round((base.shardSpeed || 260) * speedMult),
          shardDamage: Math.round((base.shardDamage || 14) * damageMult),
          attackVariant: 'lunge',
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
          targetX: startX,
          targetY: startY,
          diveStartX: startX,
          diveStartY: startY
        };

        if (type === 'frost_crawler') {
          this._syncInitialSurface(enemy, levelData);
        }
        return enemy;
      });
    }

    /**
     * Clear in-flight projectiles and safely reset nearby enemies around a checkpoint respawn point.
     * @param {number} spawnX
     * @param {number} _spawnY
     * @param {number} [safeRadius=460]
     */
    resetNearPoint(spawnX, _spawnY, safeRadius = 460) {
      this.projectiles.length = 0;
      this.effects.length = 0;

      const levelSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('LevelSystem')
          : null;
      const levelData = levelSystem ? levelSystem.levelData : null;

      for (const e of this.enemies) {
        const minDist = Math.min(Math.abs(e.x - spawnX), Math.abs(e.baseX - spawnX));
        if (minDist > safeRadius) continue;

        let safeX = e.baseX;
        if (Math.abs(safeX - spawnX) < 150 && typeof e.minX === 'number' && typeof e.maxX === 'number') {
          safeX = Math.abs(e.minX - spawnX) > Math.abs(e.maxX - spawnX) ? e.minX : e.maxX;
        }
        e.x = safeX;
        e.y = e.baseY;
        e.dir = e.baseDir || 1;
        e.vx = 0;
        e.vy = 0;
        e.state = 'patrol';
        e.stateTimer = 0;
        e.cooldownTimer = Math.max(e.cooldownTimer || 0, 0.85);
        e.burstRemaining = 0;
        e.burstTimer = 0;
        e.shardDropped = false;
        if (e.type === 'frost_crawler') {
          this._syncInitialSurface(e, levelData);
        }
      }
    }

    _syncInitialSurface(enemy, levelData) {
      if (enemy.groundCollider) {
        enemy.onIce = enemy.groundCollider.surface === 'ice';
        return;
      }
      const footY = enemy.y + enemy.height;
      const footCx = enemy.x + enemy.width * 0.5;
      const surfaces = this._getGroundAndPlatforms(levelData);
      for (const surf of surfaces) {
        if (surf.disabled) continue;
        if (footCx >= surf.x && footCx <= surf.x + surf.width && Math.abs(footY - surf.y) <= 8) {
          enemy.groundCollider = surf;
          enemy.onIce = surf.surface === 'ice';
          return;
        }
      }
    }

    update(dt, gameState) {
      if (!gameState || !gameState.isPlaying()) return;

      this.animTime += dt;
      this._updateEffects(dt);

      const playerSystem = this.context.systemRegistry.get('PlayerSystem');
      const collisionSystem = this.context.systemRegistry.get('CollisionSystem');
      const levelSystem = this.context.systemRegistry.get('LevelSystem');
      if (!playerSystem) return;

      const levelData = levelSystem ? levelSystem.levelData : null;
      const p = playerSystem.player;

      for (const enemy of this.enemies) {
        if (enemy.cooldownTimer > 0) {
          enemy.cooldownTimer = Math.max(0, enemy.cooldownTimer - dt);
        }

        enemy.inWindZone = this._getWindForceAt(
          enemy.x + enemy.width * 0.5,
          enemy.y + enemy.height * 0.5,
          levelData
        ) !== 0;

        if (enemy.type === 'frost_crawler') {
          this._updateFrostCrawler(enemy, dt, p, levelData, levelSystem);
        } else if (enemy.type === 'ice_sentinel') {
          this._updateIceSentinel(enemy, dt, p, levelData, levelSystem);
        } else if (enemy.type === 'storm_wraith') {
          this._updateStormWraith(enemy, dt, p, levelData);
        }

        if (!p.inShelter) {
          this._checkPlayerContact(enemy, playerSystem, this._getContactCause(enemy.type));
        }
      }

      this._updateProjectiles(dt, playerSystem, collisionSystem, levelSystem, levelData);
    }

    _getContactCause(type) {
      if (type === 'ice_sentinel') return 'Struck by an Ice Sentinel drone.';
      if (type === 'storm_wraith') return 'Ambushed by a swooping Storm Wraith.';
      return 'Mauled by a Frost Stalker.';
    }

    _alertSquad(sourceEnemy, player) {
      if (!sourceEnemy.groupId) return;
      const pCx = player.x + player.width * 0.5;
      for (const ally of this.enemies) {
        if (ally === sourceEnemy || ally.groupId !== sourceEnemy.groupId) continue;
        if (ally.state !== 'patrol') continue;
        const allyCx = ally.x + ally.width * 0.5;
        ally.dir = pCx >= allyCx ? 1 : -1;
        if (ally.type === 'ice_sentinel') {
          ally.state = 'windup';
          ally.stateTimer = ally.windupDuration * 0.9;
          ally.targetX = pCx;
          ally.targetY = player.y + player.height * 0.5;
        } else {
          ally.state = 'alert';
          ally.stateTimer = Math.min(0.18, ally.alertDuration);
        }
      }
    }

    _updateFrostCrawler(e, dt, p, levelData, levelSystem) {
      // Carry crawler on moving/cracking platforms before computing distances
      this._carryOnPlatform(e);

      const pCx = p.x + p.width * 0.5;
      const pCy = p.y + p.height * 0.5;
      const eCx = e.x + e.width * 0.5;
      const eCy = e.y + e.height * 0.5;
      const dx = pCx - eCx;
      const dy = pCy - eCy;
      const distX = Math.abs(dx);
      const inBandY = Math.abs(dy) <= 145;
      const activeBounds = this._getActiveWalkBounds(e);
      const playerInsideLeash = pCx >= activeBounds.minX - 75 && pCx <= activeBounds.maxX + e.width + 75;
      let targetVx = 0;

      if (e.state === 'patrol') {
        targetVx = e.dir * e.patrolSpeed;
        if (!p.inShelter && e.cooldownTimer <= 0 && distX <= e.detectRange && inBandY && playerInsideLeash) {
          e.dir = dx >= 0 ? 1 : -1;
          e.state = 'alert';
          e.stateTimer = e.alertDuration;
          this._alertSquad(e, p);
          targetVx = 0;
        }
      } else if (e.state === 'alert') {
        e.dir = dx >= 0 ? 1 : -1;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'chase';
        }
      } else if (e.state === 'chase') {
        if (!playerInsideLeash || !inBandY || distX > e.detectRange * 1.4) {
          e.state = 'patrol';
        } else {
          if (Math.abs(dx) > 6) {
            e.dir = dx >= 0 ? 1 : -1;
          }
          const wantsPounce = e.allowPounce && e.isGrounded && dy < -34 && distX <= e.lungeRange * 1.35;
          const wantsLunge = e.allowLunge && distX <= e.lungeRange && Math.abs(dy) <= 68;

          if (e.cooldownTimer <= 0 && (wantsPounce || wantsLunge)) {
            e.attackVariant = wantsPounce ? 'pounce' : 'lunge';
            e.state = 'windup';
            e.stateTimer = e.windupDuration;
            targetVx = 0;
          } else {
            const { ENVIRONMENT } = FrozenExpedition.Config.ENEMY_CONFIG;
            const iceBoost = e.onIce ? ENVIRONMENT.ICE_SPEED_BOOST : 1;
            targetVx = e.dir * e.chaseSpeed * iceBoost;
          }
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const { ENVIRONMENT } = FrozenExpedition.Config.ENEMY_CONFIG;
          e.state = 'attack';
          e.stateTimer = e.attackDuration;
          if (e.attackVariant === 'pounce') {
            e.vx = e.dir * e.chaseSpeed * 1.24;
            e.vy = ENVIRONMENT.POUNCE_VY;
            e.isGrounded = false;
          } else {
            const iceBoost = e.onIce ? ENVIRONMENT.ICE_SPEED_BOOST : 1;
            e.vx = e.dir * e.attackSpeed * iceBoost;
          }
          this._spawnBurst(eCx, e.y + e.height - 4, 'rgba(170, 238, 255,', 6);
        }
      } else if (e.state === 'attack') {
        targetVx = e.vx;
        e.stateTimer -= dt;
        const atEdge = (e.dir < 0 && e.x <= activeBounds.minX) || (e.dir > 0 && e.x >= activeBounds.maxX);
        if (e.stateTimer <= 0 || (atEdge && e.attackVariant !== 'pounce')) {
          e.state = 'recover';
          e.stateTimer = e.recoverDuration;
          e.cooldownTimer = e.recoverDuration;
          targetVx = 0;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = distX <= e.detectRange && inBandY && playerInsideLeash ? 'chase' : 'patrol';
        }
      }

      this._stepGroundEnemyPhysics(e, targetVx, dt, levelData, activeBounds, levelSystem);
    }

    _carryOnPlatform(e) {
      if (!e.isGrounded || !e.groundCollider) return;
      if (e.groundCollider.disabled) {
        e.groundCollider = null;
        e.isGrounded = false;
        e.onIce = false;
        return;
      }
      if (e.groundCollider.dx || e.groundCollider.dy) {
        e.x += e.groundCollider.dx || 0;
        e.y += e.groundCollider.dy || 0;
      }
    }

    _getActiveWalkBounds(e) {
      if (e.followPlatformBounds && e.groundCollider && e.groundCollider.type === 'platform') {
        return {
          minX: e.groundCollider.x + 4,
          maxX: Math.max(e.groundCollider.x + 4, e.groundCollider.x + e.groundCollider.width - e.width - 4)
        };
      }
      return { minX: e.minX, maxX: e.maxX };
    }

    _stepGroundEnemyPhysics(e, targetVx, dt, levelData, bounds, levelSystem) {
      const { ENVIRONMENT } = FrozenExpedition.Config.ENEMY_CONFIG;
      const isDirectAttack = e.state === 'attack';

      // Horizontal acceleration/deceleration with realistic ice momentum
      if (isDirectAttack) {
        e.vx = targetVx;
      } else {
        const accel = e.onIce ? ENVIRONMENT.GROUND_ACCEL * ENVIRONMENT.ICE_ACCEL_MULT : ENVIRONMENT.GROUND_ACCEL;
        const decel = e.onIce ? ENVIRONMENT.GROUND_DECEL * ENVIRONMENT.ICE_DECEL_MULT : ENVIRONMENT.GROUND_DECEL;
        const reversingOnIce = e.onIce && targetVx !== 0 && e.vx !== 0 && Math.sign(targetVx) !== Math.sign(e.vx);
        const rate = targetVx === 0 || reversingOnIce ? decel : accel;
        e.vx = this._moveToward(e.vx, targetVx, rate * dt);
        if (reversingOnIce && Math.random() < 0.35) {
          this._spawnBurst(e.x + e.width * 0.5, e.y + e.height - 2, 'rgba(210, 246, 255,', 2);
        }
      }

      // Horizontal movement with obstacle/gate/spike/ledge lookahead
      const nextX = e.x + e.vx * dt;
      const canJump = e.allowJump && e.isGrounded;
      const probe = this._probeGroundStep(e, nextX, levelData, bounds, levelSystem);

      if (probe.blockedByWall) {
        e.x = probe.clampX;
        if (e.state === 'patrol') {
          e.vx = 0;
          e.dir *= -1;
        } else if (e.state === 'chase' && canJump && probe.jumpableWall) {
          e.vy = ENVIRONMENT.CRAWLER_JUMP_VY;
          e.vx = e.dir * e.chaseSpeed * 0.78;
          e.isGrounded = false;
        } else {
          e.vx = 0;
        }
      } else if (probe.hazardAhead) {
        if (e.state === 'patrol') {
          e.dir *= -1;
          e.vx = 0;
        } else if ((e.state === 'chase' || e.state === 'attack') && canJump) {
          e.vy = ENVIRONMENT.CRAWLER_JUMP_VY;
          e.vx = e.dir * Math.max(Math.abs(e.vx), e.chaseSpeed * 0.9);
          e.isGrounded = false;
          e.x = nextX;
        } else {
          e.x = nextX;
        }
      } else if (probe.edgeAhead) {
        e.x = Math.max(bounds.minX, Math.min(bounds.maxX, nextX));
        e.vx = 0;
        if (e.state === 'patrol') {
          e.dir *= -1;
        }
      } else {
        e.x = nextX;
      }

      if (e.x <= bounds.minX) {
        e.x = bounds.minX;
        if (e.vx < 0) e.vx = 0;
        if (e.state === 'patrol') e.dir = 1;
      } else if (e.x >= bounds.maxX) {
        e.x = bounds.maxX;
        if (e.vx > 0) e.vx = 0;
        if (e.state === 'patrol') e.dir = -1;
      }

      // Vertical gravity & terrain landing
      e.vy = Math.min(ENVIRONMENT.MAX_FALL_SPEED, e.vy + ENVIRONMENT.GRAVITY * dt);
      const prevBottom = e.y + e.height;
      e.y += e.vy * dt;

      const landedSurf = this._resolveGroundLanding(e, prevBottom, levelData);
      if (landedSurf) {
        e.y = landedSurf.y - e.height;
        e.vy = 0;
        e.isGrounded = true;
        e.groundCollider = landedSurf;
        e.onIce = landedSurf.surface === 'ice';
      } else {
        e.isGrounded = false;
        e.groundCollider = null;
        e.onIce = false;
      }

      const groundLimit = (levelData && levelData.groundY ? levelData.groundY : 562) + 150;
      if (e.y > groundLimit) {
        e.x = e.baseX;
        e.y = e.baseY;
        e.vx = 0;
        e.vy = 0;
        e.state = 'patrol';
        this._syncInitialSurface(e, levelData);
      }
    }

    _getRuntimeGates(levelSystem, levelData) {
      if (levelSystem && Array.isArray(levelSystem.gates)) {
        return levelSystem.gates;
      }
      return levelData && Array.isArray(levelData.gates) ? levelData.gates : [];
    }

    _probeGroundStep(e, nextX, levelData, bounds, levelSystem) {
      const result = { blockedByWall: false, jumpableWall: false, clampX: e.x, hazardAhead: false, edgeAhead: false };
      if (!levelData) return result;

      const stepDir = Math.sign(nextX - e.x) || e.dir;
      const bodyBox = { x: nextX, y: e.y + 4, width: e.width, height: e.height - 8 };

      // Check solid obstacles and closed runtime gates
      const walls = [];
      if (Array.isArray(levelData.obstacles)) walls.push(...levelData.obstacles);
      for (const gt of this._getRuntimeGates(levelSystem, levelData)) {
        if (!gt.disabled && !gt.opened) walls.push(gt);
      }

      for (const w of walls) {
        if (this._aabbOverlap(bodyBox, w)) {
          result.blockedByWall = true;
          result.jumpableWall = w.height <= 78;
          result.clampX = stepDir > 0 ? w.x - e.width - 1 : w.x + w.width + 1;
          return result;
        }
      }

      if (!e.isGrounded) return result;

      // Check spikes slightly ahead along leading edge
      const leadX = stepDir > 0 ? nextX + e.width + 8 : nextX - 8;
      if (Array.isArray(levelData.spikes)) {
        for (const sp of levelData.spikes) {
          const spHeight = sp.height || 20;
          if (leadX >= sp.x - 4 && leadX <= sp.x + sp.width + 4 && Math.abs(e.y + e.height - (sp.y + spHeight)) <= 24) {
            result.hazardAhead = true;
            return result;
          }
        }
      }

      // Check solid ground/platform support beneath leading foot so ice momentum stops at ledges
      const footX = stepDir > 0 ? nextX + e.width - 2 : nextX + 2;
      if (footX < bounds.minX - 6 || footX > bounds.maxX + e.width + 6) {
        result.edgeAhead = true;
        return result;
      }

      const surfaces = this._getGroundAndPlatforms(levelData);
      const footY = e.y + e.height;
      let hasSupport = false;
      for (const s of surfaces) {
        if (s.disabled) continue;
        if (footX >= s.x - 4 && footX <= s.x + s.width + 4 && s.y >= footY - 8 && s.y <= footY + 26) {
          hasSupport = true;
          break;
        }
      }
      if (!hasSupport) {
        result.edgeAhead = true;
      }
      return result;
    }

    _resolveGroundLanding(e, prevBottom, levelData) {
      if (!levelData || e.vy < 0) return null;
      const curBottom = e.y + e.height;
      const surfaces = this._getGroundAndPlatforms(levelData);

      for (const s of surfaces) {
        if (s.disabled) continue;
        if (e.x + e.width <= s.x + 2 || e.x >= s.x + s.width - 2) continue;
        if (prevBottom <= s.y + 10 && curBottom >= s.y) {
          return s;
        }
      }
      return null;
    }

    _getGroundAndPlatforms(levelData) {
      if (!levelData) return [];
      const list = [];
      if (Array.isArray(levelData.groundSegments)) list.push(...levelData.groundSegments);
      if (Array.isArray(levelData.platforms)) list.push(...levelData.platforms);
      return list;
    }

    _updateIceSentinel(e, dt, p, levelData, levelSystem) {
      const pCx = p.x + p.width * 0.5;
      const pCy = p.y + p.height * 0.5;
      const eCx = e.x + e.width * 0.5;
      const eCy = e.y + e.height * 0.5;
      const dx = pCx - eCx;
      const dy = pCy - eCy;
      const dist = Math.hypot(dx, dy);

      const windX = this._getWindForceAt(eCx, eCy, levelData);
      const swayOffset = windX ? Math.sin(this.animTime * 4.4 + e.phase) * 4 : 0;
      e.y = e.baseY + Math.sin(this.animTime * 2.6 + e.phase) * 8 + swayOffset;

      if (e.state === 'patrol') {
        this._moveHorizontally(e, e.dir * e.patrolSpeed, dt, true);
        if (
          !p.inShelter &&
          e.cooldownTimer <= 0 &&
          dist <= e.detectRange &&
          Math.abs(dy) <= 230 &&
          this._hasLineOfSight(eCx, eCy, pCx, pCy, levelData, levelSystem)
        ) {
          e.dir = dx >= 0 ? 1 : -1;
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.targetX = pCx;
          e.targetY = pCy;
          this._alertSquad(e, p);
        }
      } else if (e.state === 'windup') {
        e.dir = dx >= 0 ? 1 : -1;
        if (e.stateTimer > e.windupDuration * 0.35) {
          e.targetX = pCx;
          e.targetY = pCy;
        }
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          this._fireSentinelAttack(e);
          e.state = 'recover';
          e.stateTimer = e.recoverDuration * 0.45;
          e.cooldownTimer = e.recoverDuration;
        }
      } else if (e.state === 'recover') {
        if (e.burstRemaining > 0) {
          e.burstTimer -= dt;
          if (e.burstTimer <= 0) {
            e.burstRemaining -= 1;
            e.targetX = pCx;
            e.targetY = pCy;
            this._fireFrostBolt(e, 0);
          }
        }
        this._moveHorizontally(e, e.dir * e.patrolSpeed * 0.6, dt, true);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
        }
      }
    }

    _hasLineOfSight(x1, y1, x2, y2, levelData, levelSystem) {
      if (!levelData) return true;
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);

      for (const gt of this._getRuntimeGates(levelSystem, levelData)) {
        if (gt.disabled || gt.opened) continue;
        if (gt.x + gt.width >= minX && gt.x <= maxX && gt.y + gt.height >= minY && gt.y <= maxY) {
          return false;
        }
      }
      return true;
    }

    _fireSentinelAttack(e) {
      if (e.fireMode === 'spread') {
        this._fireFrostBolt(e, -e.spreadAngle);
        this._fireFrostBolt(e, e.spreadAngle);
      } else if (e.fireMode === 'fan') {
        this._fireFrostBolt(e, -e.fanAngle);
        this._fireFrostBolt(e, 0);
        this._fireFrostBolt(e, e.fanAngle);
      } else if (e.fireMode === 'burst') {
        this._fireFrostBolt(e, 0);
        e.burstRemaining = 1;
        e.burstTimer = e.burstDelay;
      } else {
        this._fireFrostBolt(e, 0);
      }
    }

    _updateStormWraith(e, dt, p, levelData) {
      const pCx = p.x + p.width * 0.5;
      const pCy = p.y + p.height * 0.5;
      const eCx = e.x + e.width * 0.5;
      const eCy = e.y + e.height * 0.5;
      const dx = pCx - eCx;
      const distX = Math.abs(dx);
      const inDiveZone = pCx >= e.minX - 90 && pCx <= e.maxX + e.width + 90 && pCy >= e.baseY - 35;

      if (e.state === 'patrol') {
        e.y = e.baseY + Math.sin(this.animTime * 3.1 + e.phase) * 9;
        this._moveHorizontally(e, e.dir * e.patrolSpeed, dt, true);
        if (!p.inShelter && e.cooldownTimer <= 0 && distX <= e.detectRange && inDiveZone) {
          e.dir = dx >= 0 ? 1 : -1;
          e.state = 'alert';
          e.stateTimer = e.alertDuration;
          this._alertSquad(e, p);
        }
      } else if (e.state === 'alert') {
        e.dir = dx >= 0 ? 1 : -1;
        e.y -= 35 * dt;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const windX = this._getWindForceAt(eCx, eCy, levelData);
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.targetX = Math.max(e.minX, Math.min(e.maxX, pCx - e.width * 0.5 + windX * 0.08));
          e.targetY = Math.min(522, Math.max(e.baseY + 45, p.y + 8));
          e.diveStartX = e.x;
          e.diveStartY = e.y;
          e.shardDropped = false;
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
        e.x = e.diveStartX + (e.targetX - e.diveStartX) * t;
        e.y = e.diveStartY + (e.targetY - e.diveStartY) * Math.sin(t * Math.PI);

        if (e.dropFrostShard && !e.shardDropped && t >= 0.48) {
          e.shardDropped = true;
          this._spawnShardProjectile(e);
        }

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

    _spawnShardProjectile(e) {
      const { ENEMY_CONFIG } = FrozenExpedition.Config;
      if (this.projectiles.length >= ENEMY_CONFIG.MAX_ACTIVE_PROJECTILES) {
        this.projectiles.shift();
      }
      const cx = e.x + e.width * 0.5;
      const cy = e.y + e.height;
      this.projectiles.push({
        kind: 'frost_shard',
        x: cx,
        y: cy,
        vx: e.dir * 32,
        vy: e.shardSpeed,
        radius: 6,
        damage: e.shardDamage,
        life: 1.8,
        phase: this.animTime
      });
      this._spawnBurst(cx, cy, 'rgba(205, 175, 255,', 5);
    }

    _getWindForceAt(x, y, levelData) {
      if (!levelData || !Array.isArray(levelData.windZones)) return 0;
      for (const wz of levelData.windZones) {
        if (x >= wz.x && x <= wz.x + wz.width && y >= wz.y && y <= wz.y + wz.height) {
          return wz.forceX || 0;
        }
      }
      return 0;
    }

    _moveToward(current, target, maxDelta) {
      if (Math.abs(target - current) <= maxDelta) return target;
      return current + Math.sign(target - current) * maxDelta;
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

    _fireFrostBolt(e, angleOffset = 0) {
      const { ENEMY_CONFIG } = FrozenExpedition.Config;
      if (this.projectiles.length >= ENEMY_CONFIG.MAX_ACTIVE_PROJECTILES) {
        this.projectiles.shift();
      }
      const startX = e.x + e.width * 0.5 + e.dir * 14;
      const startY = e.y + e.height * 0.5;
      const baseAngle = Math.atan2(e.targetY - startY, e.targetX - startX) + angleOffset;

      this.projectiles.push({
        kind: 'frost_bolt',
        x: startX,
        y: startY,
        vx: Math.cos(baseAngle) * e.projectileSpeed,
        vy: Math.sin(baseAngle) * e.projectileSpeed,
        radius: e.projectileRadius,
        damage: e.projectileDamage,
        life: 2.6,
        phase: this.animTime
      });
      this._spawnBurst(startX, startY, 'rgba(128, 240, 255,', 5);
    }

    _updateProjectiles(dt, playerSystem, collisionSystem, levelSystem, levelData) {
      const { ENVIRONMENT } = FrozenExpedition.Config.ENEMY_CONFIG;
      const p = playerSystem.player;
      const levelWidth = levelSystem ? levelSystem.getLevelWidth() : 4800;
      const colliders =
        collisionSystem && Array.isArray(collisionSystem.colliders) ? collisionSystem.colliders : [];

      for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
        const proj = this.projectiles[i];
        const windX = this._getWindForceAt(proj.x, proj.y, levelData);
        if (windX) {
          proj.vx += windX * ENVIRONMENT.WIND_DRIFT_MULT * dt;
        }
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

        if (!p.inShelter && this._aabbOverlap(p, box)) {
          const knockDir = proj.vx >= 0 ? 1 : -1;
          const cause =
            proj.kind === 'frost_shard'
              ? 'Struck by a Storm Wraith frost shard.'
              : 'Hit by an Ice Sentinel frost bolt.';
          playerSystem.hitHazard(proj.damage, cause, knockDir * 195, -235);
          this._spawnBurst(proj.x, proj.y, 'rgba(145, 242, 255,', 8);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (levelSystem && Array.isArray(levelSystem.shelters)) {
          let hitShelter = false;
          for (const sh of levelSystem.shelters) {
            const shBox = { x: sh.x - sh.width * 0.5, y: sh.y - sh.height, width: sh.width, height: sh.height };
            if (this._aabbOverlap(box, shBox)) {
              hitShelter = true;
              break;
            }
          }
          if (hitShelter) {
            this._spawnBurst(proj.x, proj.y, 'rgba(255, 214, 148,', 6);
            this.projectiles.splice(i, 1);
            continue;
          }
        }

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
      const crouch = e.state === 'windup' ? 3 : 0;

      ctx.save();
      ctx.translate(cx, bottomY);
      ctx.scale(e.dir, 1);

      ctx.fillStyle = e.onIce ? 'rgba(136, 224, 255, 0.25)' : 'rgba(11, 29, 46, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, e.width * 0.48, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1b4768';
      ctx.fillRect(-13 + stride * 0.7, -9, 6, 9);
      ctx.fillRect(6 - stride * 0.7, -9, 6, 9);

      ctx.fillStyle = aggressive ? '#235e87' : '#2a6f9c';
      ctx.beginPath();
      ctx.moveTo(-18, -8 + crouch);
      ctx.lineTo(-14, -22 + crouch);
      ctx.lineTo(0, -27 + crouch);
      ctx.lineTo(15, -22 + crouch);
      ctx.lineTo(19, -11 + crouch);
      ctx.lineTo(13, -6);
      ctx.lineTo(-15, -6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = aggressive ? '#ffb8b8' : '#aee9ff';
      ctx.beginPath();
      ctx.moveTo(-11, -21 + crouch);
      ctx.lineTo(-6, -32 + crouch);
      ctx.lineTo(-1, -24 + crouch);
      ctx.lineTo(5, -31 + crouch);
      ctx.lineTo(9, -22 + crouch);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = aggressive ? '#ff5f6d' : '#7ef3ff';
      ctx.beginPath();
      ctx.arc(11, -15 + crouch, 3, 0, Math.PI * 2);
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

      if (isCharging) {
        ctx.strokeStyle = `rgba(255, 118, 128, ${0.4 + chargePct * 0.55})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 22 + chargePct * 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.rotate(this.animTime * (isCharging ? 4.4 : 1.8));
      ctx.fillStyle = e.fireMode === 'fan' || e.fireMode === 'burst' ? '#2c3d7a' : '#1e5078';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(18, 0);
      ctx.lineTo(0, 18);
      ctx.lineTo(-18, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = e.fireMode === 'fan' ? '#ffb3d1' : '#9ceeff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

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

      ctx.strokeStyle = diving ? '#ff9db3' : '#9eeeff';
      ctx.lineWidth = 2;
      ctx.stroke();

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
        const isShard = proj.kind === 'frost_shard';
        ctx.fillStyle = isShard ? 'rgba(218, 152, 255, 0.36)' : 'rgba(116, 236, 255, 0.36)';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius * 1.75, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isShard ? '#f7d9ff' : '#d9fbff';
        if (isShard) {
          ctx.beginPath();
          ctx.moveTo(proj.x, proj.y - proj.radius * 1.4);
          ctx.lineTo(proj.x + proj.radius, proj.y);
          ctx.lineTo(proj.x, proj.y + proj.radius * 1.5);
          ctx.lineTo(proj.x - proj.radius, proj.y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
        }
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
