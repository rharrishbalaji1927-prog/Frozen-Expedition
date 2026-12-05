
/**
 * Smooth horizontal side-scrolling Camera with virtual-height viewport scaling
 * and strict level boundary clamping.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class Camera {
    constructor() {
      const { GAME_CONFIG } = FrozenExpedition.Config;
      this.x = 0;
      this.y = 0;
      this.scale = 1;
      this.viewWidth = 1280;
      this.viewHeight = GAME_CONFIG.VIRTUAL_HEIGHT;
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeIntensity = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    /**
     * Trigger brief subtle impact shake on damage or heavy collisions.
     * @param {number} [intensity=7]
     * @param {number} [duration=0.22]
     */
    triggerShake(intensity = 7, duration = 0.22) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeDuration = Math.max(this.shakeDuration, duration);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }

    /**
     * Recompute world-to-screen uniform scale for the current canvas viewport.
     * @param {{ width: number, height: number }} viewport
     */
    updateViewport(viewport) {
      const { GAME_CONFIG } = FrozenExpedition.Config;
      const vh = GAME_CONFIG.VIRTUAL_HEIGHT;

      const safeHeight = Number.isFinite(viewport.height)
        ? Math.max(1, viewport.height)
        : 1;

      const safeWidth = Number.isFinite(viewport.width)
        ? Math.max(1, viewport.width)
        : 1;

      this.scale = safeHeight / vh;
      this.viewHeight = vh;
      this.viewWidth = safeWidth / this.scale;
    }

    /**
     * Smoothly follow a world-space entity while respecting level bounds.
     * @param {{ x: number, width: number }} target
     * @param {number} dt
     * @param {number} levelWidth
     * @param {boolean} [immediate=false]
     */
    follow(target, dt, levelWidth, immediate) {
      const { CAMERA_CONFIG } = FrozenExpedition.Config;
      const safeDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;

      const maxScrollX = Math.max(0, levelWidth - this.viewWidth);
      const desiredX =
        target.x +
        target.width * 0.5 -
        this.viewWidth * CAMERA_CONFIG.LOOKAHEAD_RATIO;
      const clampedTargetX = Math.max(0, Math.min(maxScrollX, desiredX));

      if (this.shakeTime > 0 && !immediate) {
        this.shakeTime = Math.max(0, this.shakeTime - safeDt);
        const ratio = this.shakeTime / Math.max(0.01, this.shakeDuration);
        const amp = this.shakeIntensity * ratio;
        this.shakeX = Math.sin(this.shakeTime * 72) * amp;
        this.shakeY = Math.cos(this.shakeTime * 58) * amp * 0.65;

        if (this.shakeTime === 0) {
          this.shakeIntensity = 0;
          this.shakeDuration = 0;
        }
      } else {
        this.shakeX = 0;
        this.shakeY = 0;
      }

      if (immediate) {
        this.x = clampedTargetX;
        return;
      }

      const factor = 1 - Math.exp(-CAMERA_CONFIG.FOLLOW_SMOOTHNESS * safeDt);
      this.x += (clampedTargetX - this.x) * factor;
      this.x = Math.max(0, Math.min(maxScrollX, this.x));
    }

    reset() {
      this.x = 0;
      this.y = 0;
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeIntensity = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  FrozenExpedition.Camera = Camera;
})(window);
