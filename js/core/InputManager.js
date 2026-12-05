/**
 * Keyboard InputManager supporting A/D, ArrowLeft/ArrowRight, Space (jump), and Escape (pause).
 * Tracks held, justPressed, and justReleased states per frame without sticky keys on focus loss.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  const CODE_TO_ACTION = Object.freeze({
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    Space: 'jump',
    KeyW: 'jump',
    ArrowUp: 'jump',
    Escape: 'pause',
    Digit1: 'useFood',
    Numpad1: 'useFood',
    Digit2: 'useMedkit',
    Numpad2: 'useMedkit',
    Digit3: 'useWood',
    Numpad3: 'useWood',
    KeyE: 'interact',
    KeyF: 'stokeShelter'
  });

  const KEY_TO_ACTION = Object.freeze({
    a: 'left',
    A: 'left',
    ArrowLeft: 'left',
    d: 'right',
    D: 'right',
    ArrowRight: 'right',
    ' ': 'jump',
    Spacebar: 'jump',
    w: 'jump',
    W: 'jump',
    ArrowUp: 'jump',
    Escape: 'pause',
    1: 'useFood',
    2: 'useMedkit',
    3: 'useWood',
    e: 'interact',
    E: 'interact',
    f: 'stokeShelter',
    F: 'stokeShelter'
  });

  class InputManager {
    constructor() {
      this.held = new Set();
      this.pressedThisFrame = new Set();
      this.releasedThisFrame = new Set();
      this.gameplayCaptureActive = false;

      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
      this._onBlur = this.clear.bind(this);
      this.initialized = false;
    }

    init() {
      if (this.initialized) return;

      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);
      global.addEventListener('blur', this._onBlur);

      this.initialized = true;
    }

    setGameplayCapture(enabled) {
      this.gameplayCaptureActive = Boolean(enabled);
      if (!this.gameplayCaptureActive) {
        this.held.delete('left');
        this.held.delete('right');
        this.held.delete('jump');
        this.held.delete('useFood');
        this.held.delete('useMedkit');
        this.held.delete('useWood');
        this.held.delete('interact');
        this.held.delete('stokeShelter');
      }
    }

    _resolveAction(event) {
      return CODE_TO_ACTION[event.code] || KEY_TO_ACTION[event.key] || null;
    }

    _handleKeyDown(event) {
      const action = this._resolveAction(event);
      if (!action) return;

      if (this.gameplayCaptureActive && action !== 'pause') {
        if (typeof event.preventDefault === 'function') {
          event.preventDefault();
        }
      }

      if (!this.held.has(action)) {
        this.pressedThisFrame.add(action);
      }
      this.held.add(action);
    }

    _handleKeyUp(event) {
      const action = this._resolveAction(event);
      if (!action) return;

      if (this.held.has(action)) {
        this.releasedThisFrame.add(action);
      }
      this.held.delete(action);
    }

    isHeld(action) {
      return this.held.has(action);
    }

    justPressed(action) {
      return this.pressedThisFrame.has(action);
    }

    justReleased(action) {
      return this.releasedThisFrame.has(action);
    }

    getHorizontalAxis() {
      const left = this.held.has('left') ? 1 : 0;
      const right = this.held.has('right') ? 1 : 0;
      return right - left;
    }

    endFrame() {
      this.pressedThisFrame.clear();
      this.releasedThisFrame.clear();
    }

    clear() {
      this.held.clear();
      this.pressedThisFrame.clear();
      this.releasedThisFrame.clear();
    }

    destroy() {
      if (!this.initialized) return;

      global.removeEventListener('keydown', this._onKeyDown);
      global.removeEventListener('keyup', this._onKeyUp);
      global.removeEventListener('blur', this._onBlur);

      this.initialized = false;
      this.clear();
    }
  }

  FrozenExpedition.InputManager = InputManager;
})(window);
