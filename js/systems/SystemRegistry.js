/**
 * SystemRegistry coordinates deterministic lifecycle hooks across all game subsystems
 * so future development phases (02-20) plug directly into update/render/reset stages.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class SystemRegistry {
    constructor() {
      this.systems = [];
      this.byName = new Map();
    }

    /**
     * Register a subsystem instance.
     * @param {Object} system
     */
    register(system) {
      if (!system || !system.name) {
        throw new Error('Cannot register an unnamed system.');
      }
      if (this.byName.has(system.name)) {
        return;
      }
      this.systems.push(system);
      this.byName.set(system.name, system);
    }

    get(name) {
      return this.byName.get(name) || null;
    }

    initAll(context) {
      for (const system of this.systems) {
        if (typeof system.init === 'function') {
          system.init(context);
        }
      }
    }

    updateAll(dt, gameState) {
      for (const system of this.systems) {
        if (system.implemented && typeof system.update === 'function') {
          system.update(dt, gameState);
        }
      }
    }

    renderAll(ctx, viewport) {
      for (const system of this.systems) {
        if (system.implemented && typeof system.render === 'function') {
          system.render(ctx, viewport);
        }
      }
    }

    resetAll() {
      for (const system of this.systems) {
        if (typeof system.reset === 'function') {
          system.reset();
        }
      }
    }
  }

  FrozenExpedition.SystemRegistry = SystemRegistry;
})(window);
