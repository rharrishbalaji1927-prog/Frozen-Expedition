/**
 * InventorySystem architectural stub (Reserved for future inventory & crafting phases).
 * Provides lifecycle contracts without implementing inventory gameplay in Phase 01.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class InventorySystem {
    constructor() {
      this.name = 'InventorySystem';
      this.implemented = false;
      this.context = null;
      this.slots = [];
    }

    init(context) {
      this.context = context;
    }

    update(_dt, _gameState) {
      // Reserved for future phase: item pickups, stacking, and crafting state updates.
    }

    render(_ctx, _viewport) {
      // Reserved for future phase: inventory slot rendering / HUD sync.
    }

    reset() {
      this.slots.length = 0;
    }
  }

  FrozenExpedition.InventorySystem = InventorySystem;
})(window);
