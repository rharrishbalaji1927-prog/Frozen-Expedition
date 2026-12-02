/**
 * InventorySystem for Phase 03+.
 * Manages collectible survival items (food, wood, medical kits), hotkey/UI usage,
 * and event synchronization with SurvivalSystem and GameHUD.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class InventorySystem {
    constructor() {
      this.name = 'InventorySystem';
      this.implemented = true;
      this.context = null;
      this.items = {
        food: 0,
        wood: 0,
        medkit: 0
      };
      this.slots = [];
    }

    init(context) {
      this.context = context;
      this.reset();
    }

    getCount(type) {
      return Object.prototype.hasOwnProperty.call(this.items, type)
        ? this.items[type]
        : 0;
    }

    getAllCounts() {
      return {
        food: this.items.food,
        wood: this.items.wood,
        medkit: this.items.medkit
      };
    }

    /**
     * Add collectible items to inventory.
     * @param {'food'|'wood'|'medkit'} type
     * @param {number} [amount=1]
     * @returns {boolean}
     */
    addItem(type, amount = 1) {
      if (!Object.prototype.hasOwnProperty.call(this.items, type) || amount <= 0) {
        return false;
      }

      const { EVENTS } = FrozenExpedition.Config;
      this.items[type] += amount;
      this._syncState();

      if (this.context && this.context.eventBus) {
        const counts = this.getAllCounts();
        this.context.eventBus.emit(EVENTS.ITEM_COLLECTED, {
          type,
          amount,
          count: this.items[type],
          counts
        });
        this.context.eventBus.emit(EVENTS.INVENTORY_UPDATED, counts);
      }

      return true;
    }

    /**
     * Consume an item from inventory to restore the matching survival meter.
     * @param {'food'|'wood'|'medkit'} type
     * @returns {boolean} True if an item was consumed.
     */
    useItem(type) {
      if (this.getCount(type) <= 0) {
        return false;
      }

      const gameState = this.context ? this.context.gameState : null;
      if (gameState && !gameState.isPlaying()) {
        return false;
      }

      const survivalSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('SurvivalSystem')
          : null;
      if (!survivalSystem) {
        return false;
      }

      const { ITEM_TYPES, SURVIVAL_CONFIG, EVENTS } = FrozenExpedition.Config;
      let applied = false;

      if (type === ITEM_TYPES.FOOD) {
        applied = survivalSystem.restoreHunger(SURVIVAL_CONFIG.FOOD_HUNGER_RESTORE);
      } else if (type === ITEM_TYPES.MEDKIT) {
        applied = survivalSystem.restoreHealth(SURVIVAL_CONFIG.MEDKIT_HEALTH_RESTORE);
      } else if (type === ITEM_TYPES.WOOD) {
        applied = survivalSystem.restoreWarmth(SURVIVAL_CONFIG.WOOD_WARMTH_RESTORE);
      }

      if (!applied) {
        return false;
      }

      this.items[type] -= 1;
      this._syncState();

      if (this.context && this.context.eventBus) {
        const counts = this.getAllCounts();
        this.context.eventBus.emit(EVENTS.ITEM_USED, {
          type,
          remaining: this.items[type],
          counts
        });
        this.context.eventBus.emit(EVENTS.INVENTORY_UPDATED, counts);
      }

      return true;
    }

    update(_dt, gameState) {
      if (!gameState || !gameState.isPlaying()) return;
      const input = this.context ? this.context.inputManager : null;
      if (!input) return;

      const { ITEM_TYPES } = FrozenExpedition.Config;
      if (input.justPressed('useFood')) {
        this.useItem(ITEM_TYPES.FOOD);
      }
      if (input.justPressed('useMedkit')) {
        this.useItem(ITEM_TYPES.MEDKIT);
      }
      if (input.justPressed('useWood')) {
        this.useItem(ITEM_TYPES.WOOD);
      }
    }

    render(_ctx, _viewport) {
      // Inventory quantities are presented in GameHUD.
    }

    _syncState() {
      this.slots = [
        { type: 'food', count: this.items.food },
        { type: 'medkit', count: this.items.medkit },
        { type: 'wood', count: this.items.wood }
      ];

      if (this.context && this.context.gameState) {
        this.context.gameState.inventory = this.getAllCounts();
      }
    }

    reset() {
      this.items.food = 0;
      this.items.wood = 0;
      this.items.medkit = 0;
      this._syncState();

      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(
          FrozenExpedition.Config.EVENTS.INVENTORY_UPDATED,
          this.getAllCounts()
        );
      }
    }
  }

  FrozenExpedition.InventorySystem = InventorySystem;
})(window);
