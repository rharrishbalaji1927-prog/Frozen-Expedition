/**
 * requestAnimationFrame game loop with clamped delta-time and clean update/render phases.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class GameLoop {
    /**
     * @param {Function} onUpdate - Called each frame with (dtSeconds, elapsedSeconds)
     * @param {Function} onRender - Called each frame after update
     */
    constructor(onUpdate, onRender) {
      this.onUpdate = onUpdate;
      this.onRender = onRender;
      this.running = false;
      this.rafId = null;
      this.lastTimestamp = 0;
      this.elapsedSeconds = 0;
      this.fps = 60;
      this._fpsFrames = 0;
      this._fpsAccumulator = 0;
      this._tick = this._tick.bind(this);
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.lastTimestamp = performance.now();
      this.rafId = global.requestAnimationFrame(this._tick);
    }

    stop() {
      if (!this.running) return;
      this.running = false;
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    /**
     * @param {number} timestamp
     */
    _tick(timestamp) {
      if (!this.running) return;

      const { GAME_CONFIG } = FrozenExpedition.Config;
      const safeTimestamp = Number.isFinite(timestamp)
        ? timestamp
        : this.lastTimestamp;

      const rawDt = Math.max(0, (safeTimestamp - this.lastTimestamp) / 1000);
      this.lastTimestamp = safeTimestamp;

      // Clamp delta time so tab switching or frame stalls never spike physics/particles.
      const dt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.MAX_DELTA_SECONDS);
      this.elapsedSeconds += dt;

      // Ignore unusually long frame intervals when measuring FPS.
      if (rawDt > 0 && rawDt <= GAME_CONFIG.MAX_DELTA_SECONDS) {
        this._fpsFrames += 1;
        this._fpsAccumulator += rawDt;

        if (this._fpsAccumulator >= 0.5) {
          this.fps = Math.round(this._fpsFrames / this._fpsAccumulator);
          this._fpsFrames = 0;
          this._fpsAccumulator = 0;
        }
      }

      if (typeof this.onUpdate === 'function') {
        this.onUpdate(dt, this.elapsedSeconds);
      }

      if (typeof this.onRender === 'function') {
        this.onRender();
      }

      this.rafId = global.requestAnimationFrame(this._tick);
    }
  }

  FrozenExpedition.GameLoop = GameLoop;
})(window);
