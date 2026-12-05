/**
 * Responsive HTML5 Canvas manager with HiDPI scaling and resize observation.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class CanvasManager {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {HTMLElement} container
     * @param {FrozenExpedition.EventBus} eventBus
     */
    constructor(canvas, container, eventBus) {
      if (!canvas || !(canvas instanceof HTMLCanvasElement)) {
        throw new Error('CanvasManager requires a valid HTMLCanvasElement.');
      }

      this.canvas = canvas;
      this.container = container || canvas.parentElement || document.body;
      this.eventBus = eventBus;
      this.ctx = canvas.getContext('2d', { alpha: false });

      if (!this.ctx) {
        throw new Error('Failed to acquire 2D rendering context.');
      }

      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.resizeObserver = null;
      this.initialized = false;
      this._boundResize = () => this.resize();
    }

    init() {
      if (this.initialized) return;

      this.initialized = true;
      this.resize();

      if (typeof global.ResizeObserver === 'function') {
        this.resizeObserver = new global.ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.container);
      }

      global.addEventListener('resize', this._boundResize);
    }

    resize() {
      const { GAME_CONFIG, EVENTS } = FrozenExpedition.Config;
      const rect = this.container.getBoundingClientRect();

      const rawWidth = Number.isFinite(rect.width) ? rect.width : global.innerWidth;
      const rawHeight = Number.isFinite(rect.height) ? rect.height : global.innerHeight;

      const nextWidth = Math.max(1, Math.floor(rawWidth));
      const nextHeight = Math.max(1, Math.floor(rawHeight));

      const rawDpr = Number.isFinite(global.devicePixelRatio)
        ? global.devicePixelRatio
        : 1;

      const maxDpr = Number.isFinite(GAME_CONFIG.MAX_DEVICE_PIXEL_RATIO)
        ? Math.max(1, GAME_CONFIG.MAX_DEVICE_PIXEL_RATIO)
        : 1;

      const nextDpr = Math.max(1, Math.min(rawDpr, maxDpr));

      if (
        nextWidth === this.width &&
        nextHeight === this.height &&
        nextDpr === this.dpr
      ) {
        return;
      }

      this.width = nextWidth;
      this.height = nextHeight;
      this.dpr = nextDpr;

      this.canvas.width = Math.round(nextWidth * nextDpr);
      this.canvas.height = Math.round(nextHeight * nextDpr);
      this.canvas.style.width = `${nextWidth}px`;
      this.canvas.style.height = `${nextHeight}px`;

      this.ctx.setTransform(nextDpr, 0, 0, nextDpr, 0, 0);

      if (this.eventBus) {
        this.eventBus.emit(EVENTS.CANVAS_RESIZED, this.getViewport());
      }
    }

    getViewport() {
      return {
        width: this.width,
        height: this.height,
        dpr: this.dpr,
        aspectRatio: this.height > 0 ? this.width / this.height : 1
      };
    }

    clear() {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }

    destroy() {
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }
      global.removeEventListener('resize', this._boundResize);
      this.initialized = false;
    }
  }

  FrozenExpedition.CanvasManager = CanvasManager;
})(window);
