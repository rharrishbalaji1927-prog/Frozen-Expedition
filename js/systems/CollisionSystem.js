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
     * @param {{x:number,y:number,width:number,height:number,vx:number,vy:number,isGrounded:boolean}} entity
     * @param {number} dt
     * @returns {{ landed: boolean, hitWall: boolean, hitCeiling: boolean }}
     */
    moveAndCollide(entity, dt) {
      const wasGrounded = entity.isGrounded;
      const totalDx = entity.vx * dt;
      const totalDy = entity.vy * dt;

      const maxTravel = Math.max(Math.abs(totalDx), Math.abs(totalDy));
      const subSteps = Math.max(1, Math.ceil(maxTravel / 8));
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
        entity.y += stepDy;

        for (const box of this.colliders) {
          if (box.disabled || !this._overlaps(entity, box)) continue;
          if (stepDy >= 0) {
            entity.y = box.y - entity.height;
            entity.vy = 0;
            groundedThisFrame = true;
            groundCollider = box;
          } else if (stepDy < 0) {
            entity.y = box.y + box.height;
            entity.vy = 0;
            hitCeiling = true;
          }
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

    _overlaps(a, b) {
      return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
      );
    }

    update(_dt, _gameState) {}

    render(_ctx, _viewport) {}

    reset() {
      // Geometry is refreshed by LevelSystem on reset.
    }
  }

  FrozenExpedition.CollisionSystem = CollisionSystem;
})(window);
