/**
 * Lightweight publish/subscribe EventBus for decoupled system communication across all 20 phases.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class EventBus {
    constructor() {
      /** @type {Map<string, Set<Function>>} */
      this.listeners = new Map();
    }

    /**
     * Subscribe to a named event.
     * @param {string} eventName
     * @param {Function} handler
     * @returns {Function} Unsubscribe callback
     */
    on(eventName, handler) {
      if (typeof eventName !== 'string' || !eventName.trim()) {
        return function noop() { };
      }

      if (typeof handler !== 'function') {
        return function noop() { };
      }
      if (!this.listeners.has(eventName)) {
        this.listeners.set(eventName, new Set());
      }
      this.listeners.get(eventName).add(handler);
      return () => this.off(eventName, handler);
    }

    /**
     * Subscribe to an event for a single invocation.
     * @param {string} eventName
     * @param {Function} handler
     * @returns {Function} Unsubscribe callback
     */
    once(eventName, handler) {
      if (typeof eventName !== 'string' || !eventName.trim()) {
        return function noop() { };
      }

      if (typeof handler !== 'function') {
        return function noop() { };
      }

      const unsubscribe = this.on(eventName, (payload) => {
        unsubscribe();
        handler(payload);
      });

      return unsubscribe;
    }

    /**
     * Remove a listener for an event.
     * @param {string} eventName
     * @param {Function} handler
     */
    off(eventName, handler) {
      const bucket = this.listeners.get(eventName);
      if (!bucket) return;
      bucket.delete(handler);
      if (bucket.size === 0) {
        this.listeners.delete(eventName);
      }
    }

    /**
     * Emit an event with an optional payload.
     * @param {string} eventName
     * @param {*} [payload]
     */
    emit(eventName, payload) {
      const bucket = this.listeners.get(eventName);
      if (!bucket) return;

      for (const handler of Array.from(bucket)) {
        try {
          handler(payload);
        } catch (err) {
          console.error(`[EventBus] Listener error for "${eventName}":`, err);
        }
      }
    }

    clear() {
      this.listeners.clear();
    }
  }

  FrozenExpedition.EventBus = EventBus;
})(window);
