/**
 * CollisionSystem architectural stub (Reserved for future collision phases).
 * Provides lifecycle contracts without implementing collision checks in Phase 01.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class CollisionSystem {
    constructor() {
      this.name = 'CollisionSystem';
      this.implemented = false;
      this.context = null;
      this.colliders = [];
    }

    init(context) {
      this.context = context;
    }

    update(_dt, _gameState) {
      // Reserved for future phase: terrain bounds, obstacle AABB, and trigger resolution.
    }

    render(_ctx, _viewport) {
      // Reserved for future phase: optional debug collider overlays.
    }

    reset() {
      this.colliders.length = 0;
    }
  }

  FrozenExpedition.CollisionSystem = CollisionSystem;
})(window);
