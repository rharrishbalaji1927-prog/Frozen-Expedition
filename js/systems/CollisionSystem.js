/**
 * CollisionSystem for Phase 02+.
 * Performs sub-stepped AABB resolution against level ground segments, platforms,
 * obstacles, and world boundary walls so entities never tunnel through surfaces.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class CollisionSystem {
    constructor() {
      this.name = 'CollisionSystem';
      this.implemented = true;
      this.context = null;
      this.colliders = [];
      this.levelBounds = { minX: 0, maxX: 3600 };
    }

    init(context) {
      this.context = context;
    }

    /**
     * Sync solid colliders from the active level geometry.
     * @param {Array<{x:number,y:number,width:number,height:number,type?:string}>} colliders
     * @param {{minX:number,maxX:number}} bounds
     */
    setWorldGeometry(colliders, bounds) {
      this.colliders = Array.isArray(colliders) ? colliders : [];
      if (bounds) {
        this.levelBounds = bounds;
      }
    }

    /**
     * Move an entity with sub-stepped X then Y axis AABB collision resolution.
     * Prevents platform tunneling, handles rising/descending moving platforms cleanly,
     * and probes ground contact accurately even at zero vertical velocity.
     * @param {{x:number,y:number,width:number,height:number,vx:number,vy:number,isGrounded:boolean}} entity
     * @param {number} dt
     * @returns {{ landed: boolean, hitWall: boolean, hitCeiling: boolean, groundCollider: Object|null }}
     */
    moveAndCollide(entity, dt) {
      const { PLAYER_CONFIG } = FrozenExpedition.Config;
      const snapTol = (PLAYER_CONFIG && PLAYER_CONFIG.PLATFORM_SNAP_TOLERANCE) || 8;
      const wasGrounded = entity.isGrounded;
      const startBottom = entity.y + entity.height;
      const safeDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      const totalDx = entity.vx * safeDt;
      const totalDy = entity.vy * safeDt;

      const maxTravel = Math.max(Math.abs(totalDx), Math.abs(totalDy));
      const subSteps = Math.max(1, Math.ceil(maxTravel / 6));
      const stepDx = totalDx / subSteps;
      const stepDy = totalDy / subSteps;

      let hitWall = false;
      let hitCeiling = false;
      let groundedThisFrame = false;
      let groundCollider = null;

      for (let step = 0; step < subSteps; step += 1) {
        // 1. Horizontal movement & solid wall resolution
        entity.x += stepDx;

        if (entity.x < this.levelBounds.minX) {
          entity.x = this.levelBounds.minX;
          if (entity.vx < 0) entity.vx = 0;
          hitWall = true;
        } else if (entity.x + entity.width > this.levelBounds.maxX) {
          entity.x = this.levelBounds.maxX - entity.width;
          if (entity.vx > 0) entity.vx = 0;
          hitWall = true;
        }

        for (const box of this.colliders) {
          if (box.disabled || !this._overlaps(entity, box)) continue;
          // Do not clip horizontally against top-edges of platforms the entity is above or landing onto
          if (
            (box.type === 'platform' || box.type === 'cracked_ice') &&
            startBottom <= box.y - (box.dy || 0) + snapTol
          ) {
            continue;
          }
          if (stepDx > 0) {
            entity.x = box.x - entity.width;
            entity.vx = 0;
            hitWall = true;
          } else if (stepDx < 0) {
            entity.x = box.x + box.width;
            entity.vx = 0;
            hitWall = true;
          }
        }

        // 2. Vertical movement & ground/platform/ceiling resolution
        const preStepBottom = entity.y + entity.height;
        entity.y += stepDy;

        for (const box of this.colliders) {
          if (box.disabled || !this._overlaps(entity, box)) continue;
          const isPlatform = box.type === 'platform' || box.type === 'cracked_ice';
          const prevBoxTop = box.y - (box.dy || 0);

          if (stepDy >= 0) {
            entity.y = box.y - entity.height;
            entity.vy = 0;
            groundedThisFrame = true;
            groundCollider = box;
          } else if (isPlatform && preStepBottom <= prevBoxTop + snapTol) {
            // Rising moving platform swept up into entity's feet: land smoothly on top
            entity.y = box.y - entity.height;
            entity.vy = 0;
            groundedThisFrame = true;
            groundCollider = box;
          } else {
            entity.y = box.y + box.height;
            entity.vy = 0;
            hitCeiling = true;
          }
        }
      }

      if (!groundedThisFrame && entity.vy >= 0) {
        const support = this._findGroundSupport(entity);
        if (support) {
          entity.y = support.y - entity.height;
          entity.vy = 0;
          groundedThisFrame = true;
          groundCollider = support;
        }
      }

      entity.isGrounded = groundedThisFrame;
      entity.groundCollider = groundCollider;
      entity.onIce = Boolean(groundCollider && groundCollider.surface === 'ice');

      const landed = !wasGrounded && entity.isGrounded;
      if ((landed || hitWall || hitCeiling) && this.context && this.context.eventBus) {
        this.context.eventBus.emit(FrozenExpedition.Config.EVENTS.COLLISION_DETECTED, {
          landed,
          hitWall,
          hitCeiling
        });
      }

      return { landed, hitWall, hitCeiling, groundCollider };
    }

    /**
     * Probe directly beneath an entity's feet to keep isGrounded accurate at rest or on spawn.
     * @param {{x:number,y:number,width:number,height:number,isGrounded?:boolean,groundCollider?:Object|null,onIce?:boolean}} entity
     * @returns {Object|null}
     */
    probeGrounded(entity) {
      const support = this._findGroundSupport(entity);
      entity.isGrounded = Boolean(support);
      entity.groundCollider = support;
      entity.onIce = Boolean(support && support.surface === 'ice');
      return support;
    }

    _findGroundSupport(entity) {
      const probeBox = {
        x: entity.x + 2,
        y: entity.y + entity.height,
        width: Math.max(4, entity.width - 4),
        height: 2
      };
      for (const box of this.colliders) {
        if (box.disabled) continue;
        if (Math.abs(entity.y + entity.height - box.y) <= 2 && this._overlaps(probeBox, box)) {
          return box;
        }
      }
      return null;
    }

    _overlaps(a, b) {
      return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
      );
    }

    update(_dt, _gameState) { }

    render(_ctx, _viewport) { }

    reset() {
      // Geometry is refreshed by LevelSystem on reset.
    }
  }

  FrozenExpedition.CollisionSystem = CollisionSystem;
})(window);
