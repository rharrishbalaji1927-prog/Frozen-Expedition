/**
 * Procedural 2D Arctic Illustrator for Phases 01–05.
 * Renders multi-layer parallax skies, aurora, polar sun rays, drifting ice clouds,
 * glacier spires, faceted mountain ranges, valley fog banks, snow-dusted pine forests,
 * blowing wind streaks, spindrift, and multi-depth snowfall.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class ArcticRenderer {
    constructor() {
      this.stars = this._createStars(60);
      this.clouds = this._createClouds(8);
      this.snowflakes = this._createSnowflakes(
        FrozenExpedition.Config.GAME_CONFIG.SNOW_PARTICLE_COUNT
      );
      this.spindrift = this._createSpindrift(20);
      this.windStreaks = this._createWindStreaks(10);
      this.trees = this._createTreeLayout();
      this.parallaxPines = this._createParallaxPines();
      this.activeThemeId = 1;
      this.motionScale = this._detectReducedMotion() ? 0.18 : 1;
    }

    setLevelTheme(levelId) {
      const { LEVEL_THEMES } = FrozenExpedition.Config;
      this.activeThemeId = LEVEL_THEMES && LEVEL_THEMES[levelId] ? levelId : 1;
    }

    _getTheme() {
      const { LEVEL_THEMES } = FrozenExpedition.Config;
      return (LEVEL_THEMES && LEVEL_THEMES[this.activeThemeId]) || FrozenExpedition.Config.ARCTIC_PALETTE;
    }

    _detectReducedMotion() {
      return (
        typeof global.matchMedia === 'function' &&
        global.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    }

    /**
     * Deterministic pseudo-random generator for stable procedural scenery across frames/resizes.
     * @param {number} seed
     * @returns {Function}
     */
    _createSeededRandom(seed) {
      let state = seed >>> 0;
      return function nextRandom() {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
      };
    }

    _createStars(count) {
      const rand = this._createSeededRandom(4109);
      const stars = [];
      for (let i = 0; i < count; i += 1) {
        stars.push({
          xRatio: rand(),
          yRatio: rand() * 0.42,
          radius: 0.6 + rand() * 1.4,
          phase: rand() * Math.PI * 2,
          speed: 0.8 + rand() * 1.6,
          alpha: 0.25 + rand() * 0.55
        });
      }
      return stars;
    }

    _createClouds(count) {
      const rand = this._createSeededRandom(6203);
      const clouds = [];
      for (let i = 0; i < count; i += 1) {
        clouds.push({
          xNorm: rand(),
          yRatio: 0.12 + rand() * 0.28,
          width: 150 + rand() * 220,
          height: 20 + rand() * 24,
          speed: 0.003 + rand() * 0.004,
          alpha: 0.06 + rand() * 0.09
        });
      }
      return clouds;
    }

    _createSnowflakes(count) {
      const rand = this._createSeededRandom(9821);
      const flakes = [];
      for (let i = 0; i < count; i += 1) {
        const layer = rand(); // 0 = far, 1 = near
        flakes.push({
          xNorm: rand(),
          yNorm: rand(),
          layer,
          radius: 0.9 + layer * 2.5,
          speedY: 0.025 + layer * 0.068,
          driftX: 0.012 + layer * 0.028,
          swayAmp: 0.008 + layer * 0.018,
          swayFreq: 0.6 + rand() * 1.1,
          phase: rand() * Math.PI * 2,
          alpha: 0.26 + layer * 0.62
        });
      }
      return flakes;
    }

    _createSpindrift(count) {
      const rand = this._createSeededRandom(7331);
      const wisps = [];
      for (let i = 0; i < count; i += 1) {
        wisps.push({
          xNorm: rand(),
          yOffset: rand(),
          length: 55 + rand() * 125,
          thickness: 1 + rand() * 2.2,
          speed: 0.06 + rand() * 0.09,
          alpha: 0.08 + rand() * 0.14
        });
      }
      return wisps;
    }

    _createWindStreaks(count) {
      const rand = this._createSeededRandom(8419);
      const streaks = [];
      for (let i = 0; i < count; i += 1) {
        streaks.push({
          xNorm: rand(),
          yRatio: 0.16 + rand() * 0.68,
          length: 90 + rand() * 190,
          speed: 0.18 + rand() * 0.22,
          phase: rand() * Math.PI * 2,
          alpha: 0.04 + rand() * 0.07
        });
      }
      return streaks;
    }

    _createTreeLayout() {
      return [
        { xNorm: 0.04, groundBias: 0.02, scale: 0.72, depth: 0, phase: 0.4 },
        { xNorm: 0.10, groundBias: 0.03, scale: 0.92, depth: 1, phase: 1.1 },
        { xNorm: 0.17, groundBias: 0.015, scale: 0.68, depth: 0, phase: 2.0 },
        { xNorm: 0.24, groundBias: 0.02, scale: 0.54, depth: 0, phase: 2.8 },
        { xNorm: 0.34, groundBias: -0.01, scale: 0.38, depth: 0, phase: 3.4 },
        { xNorm: 0.63, groundBias: -0.01, scale: 0.42, depth: 0, phase: 4.1 },
        { xNorm: 0.71, groundBias: 0.01, scale: 0.56, depth: 0, phase: 0.9 },
        { xNorm: 0.79, groundBias: 0.02, scale: 0.76, depth: 1, phase: 1.7 },
        { xNorm: 0.87, groundBias: 0.035, scale: 1.05, depth: 2, phase: 2.5 },
        { xNorm: 0.95, groundBias: 0.025, scale: 0.84, depth: 1, phase: 3.9 },
        { xNorm: 0.02, groundBias: 0.07, scale: 1.12, depth: 2, phase: 0.8 }
      ];
    }

    _createParallaxPines() {
      return [
        { xNorm: 0.06, scale: 0.62, depth: 0, phase: 0.4 },
        { xNorm: 0.14, scale: 0.78, depth: 1, phase: 1.2 },
        { xNorm: 0.27, scale: 0.52, depth: 0, phase: 2.1 },
        { xNorm: 0.41, scale: 0.66, depth: 0, phase: 2.9 },
        { xNorm: 0.55, scale: 0.82, depth: 1, phase: 0.9 },
        { xNorm: 0.68, scale: 0.58, depth: 0, phase: 1.8 },
        { xNorm: 0.82, scale: 0.74, depth: 1, phase: 2.6 },
        { xNorm: 0.93, scale: 0.56, depth: 0, phase: 3.7 }
      ];
    }

    update(dt) {
      const theme = this._getTheme();
      const step = dt * this.motionScale;
      const snowMult = theme.snowScale || 1;
      const windMult = theme.windScale || 1;

      for (const cloud of this.clouds) {
        cloud.xNorm += cloud.speed * step * windMult;
        if (cloud.xNorm > 1.2) {
          cloud.xNorm = -0.25;
        }
      }

      for (const flake of this.snowflakes) {
        flake.yNorm += flake.speedY * step * snowMult;
        flake.xNorm += flake.driftX * step * windMult;
        if (flake.yNorm > 1.04) {
          flake.yNorm = -0.04;
        }
        if (flake.xNorm > 1.04) {
          flake.xNorm = -0.04;
        }
      }

      for (const wisp of this.spindrift) {
        wisp.xNorm += wisp.speed * step * windMult;
        if (wisp.xNorm > 1.2) {
          wisp.xNorm = -0.25;
        }
      }

      for (const streak of this.windStreaks) {
        streak.xNorm += streak.speed * step * windMult;
        if (streak.xNorm > 1.25) {
          streak.xNorm = -0.25;
        }
      }
    }

    /**
     * Phase 01 Start Screen render (full non-scrolling Arctic vista).
     */
    render(ctx, viewport, elapsed) {
      const { width, height } = viewport;
      if (width <= 0 || height <= 0) return;

      const animTime = elapsed * this.motionScale;
      const horizonY = height * 0.72;

      this.renderBackground(ctx, viewport, elapsed, 0, horizonY);
      this._drawSnowGround(ctx, width, height, horizonY);
      this._drawPineTrees(ctx, width, height, horizonY, animTime);
      this._drawForegroundRocksAndIce(ctx, width, height, horizonY);
      this.renderAtmosphere(ctx, viewport, elapsed, 0, horizonY);
    }

    /**
     * Parallax background layers rendered behind world geometry & player.
     */
    renderBackground(ctx, viewport, elapsed, cameraX = 0, customHorizonY) {
      const { width, height } = viewport;
      if (width <= 0 || height <= 0) return;

      const animTime = elapsed * this.motionScale;
      const horizonY =
        typeof customHorizonY === 'number'
          ? customHorizonY
          : height * FrozenExpedition.Config.GAME_CONFIG.GROUND_RATIO;

      this._drawSky(ctx, width, height, horizonY);
      this._drawStars(ctx, width, height, animTime, cameraX);
      this._drawAurora(ctx, width, height, animTime, cameraX);
      this._drawPolarSun(ctx, width, horizonY, cameraX);
      this._drawPolarClouds(ctx, width, height, cameraX);
      this._drawMountainLayers(ctx, width, horizonY, cameraX);
      this._drawValleyMist(ctx, width, horizonY, animTime, cameraX);
      this._drawDistantTreeline(ctx, width, horizonY, cameraX);

      if (cameraX !== 0 || customHorizonY !== undefined) {
        this._drawParallaxMidPines(ctx, width, horizonY, animTime, cameraX);
        this._drawForegroundMistBand(ctx, width, horizonY, animTime, cameraX);
      }
    }

    /**
     * Foreground snowfall, blowing wind streaks, spindrift, and frost vignette.
     */
    renderAtmosphere(ctx, viewport, elapsed, cameraX = 0, customHorizonY) {
      const { width, height } = viewport;
      if (width <= 0 || height <= 0) return;

      const animTime = elapsed * this.motionScale;
      const horizonY =
        typeof customHorizonY === 'number'
          ? customHorizonY
          : height * FrozenExpedition.Config.GAME_CONFIG.GROUND_RATIO;

      this._drawWindStreaks(ctx, width, height, animTime);
      this._drawSpindrift(ctx, width, height, horizonY);
      this._drawSnowfall(ctx, width, height, animTime, cameraX);
      this._drawFrostVignette(ctx, width, height);
    }

    _drawSky(ctx, width, height, horizonY) {
      const theme = this._getTheme();
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY * 1.05);
      skyGrad.addColorStop(0, theme.skyTop);
      skyGrad.addColorStop(0.5, theme.skyMid);
      skyGrad.addColorStop(0.84, theme.skyHorizon);
      skyGrad.addColorStop(1, theme.horizonGlow);

      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);
    }

    _drawStars(ctx, width, height, elapsed, cameraX) {
      const shiftX = (cameraX * 0.015) % width;
      for (const star of this.stars) {
        const twinkle = 0.65 + 0.35 * Math.sin(elapsed * star.speed + star.phase);
        const sx = ((star.xRatio * width - shiftX) % width + width) % width;
        ctx.fillStyle = `rgba(232, 247, 255, ${(star.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, star.yRatio * height, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawAurora(ctx, width, height, elapsed, cameraX) {
      const theme = this._getTheme();
      const parallaxShift = cameraX * 0.03;
      const ribbons = [
        {
          yBase: height * 0.16,
          amp: height * 0.036,
          thickness: height * 0.15,
          colorTop: 'rgba(84, 240, 200, 0)',
          colorMid: theme.auroraPrimary || 'rgba(92, 232, 198, 0.20)',
          colorBottom: 'rgba(116, 185, 255, 0)',
          speed: 0.35,
          phase: 0.3
        },
        {
          yBase: height * 0.24,
          amp: height * 0.028,
          thickness: height * 0.11,
          colorTop: 'rgba(130, 210, 255, 0)',
          colorMid: theme.auroraSecondary || 'rgba(130, 210, 255, 0.14)',
          colorBottom: 'rgba(92, 232, 198, 0)',
          speed: 0.24,
          phase: 2.1
        }
      ];

      for (const ribbon of ribbons) {
        const grad = ctx.createLinearGradient(
          0,
          ribbon.yBase - ribbon.thickness * 0.5,
          0,
          ribbon.yBase + ribbon.thickness * 0.8
        );
        grad.addColorStop(0, ribbon.colorTop);
        grad.addColorStop(0.45, ribbon.colorMid);
        grad.addColorStop(1, ribbon.colorBottom);

        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();

        const segments = 10;
        for (let i = 0; i <= segments; i += 1) {
          const t = i / segments;
          const x = t * width;
          const phasePos = t * 4.2 + parallaxShift * 0.002;
          const wave =
            Math.sin(phasePos + elapsed * ribbon.speed + ribbon.phase) * ribbon.amp +
            Math.cos(phasePos * 0.5 - elapsed * ribbon.speed * 0.6) * (ribbon.amp * 0.45);
          const y = ribbon.yBase + wave;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        for (let i = segments; i >= 0; i -= 1) {
          const t = i / segments;
          const x = t * width;
          const phasePos = t * 4.2 + parallaxShift * 0.002;
          const wave =
            Math.sin(phasePos + elapsed * ribbon.speed + ribbon.phase) * ribbon.amp +
            Math.cos(phasePos * 0.5 - elapsed * ribbon.speed * 0.6) * (ribbon.amp * 0.45);
          ctx.lineTo(x, ribbon.yBase + wave + ribbon.thickness);
        }

        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    _drawPolarSun(ctx, width, horizonY, cameraX) {
      const theme = this._getTheme();
      const sunX = width * 0.72 - cameraX * 0.025;
      const sunY = horizonY * 0.56;
      const haloRadius = Math.max(width, horizonY) * 0.27;

      // Soft sunbeams radiating across the upper ridge
      ctx.save();
      const rayGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, haloRadius * 1.45);
      rayGrad.addColorStop(0, 'rgba(225, 248, 255, 0.16)');
      rayGrad.addColorStop(1, 'rgba(182, 230, 255, 0)');
      ctx.fillStyle = rayGrad;
      const rayAngles = [-0.55, -0.18, 0.22, 0.62];
      for (const ang of rayAngles) {
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.lineTo(
          sunX + Math.cos(ang + 1.15) * haloRadius * 1.4,
          sunY + Math.sin(ang + 1.15) * haloRadius * 1.4
        );
        ctx.lineTo(
          sunX + Math.cos(ang + 1.35) * haloRadius * 1.4,
          sunY + Math.sin(ang + 1.35) * haloRadius * 1.4
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, haloRadius);
      halo.addColorStop(0, 'rgba(242, 251, 255, 0.62)');
      halo.addColorStop(0.28, theme.sunHalo);
      halo.addColorStop(1, 'rgba(166, 220, 245, 0)');

      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      const discRadius = Math.max(18, Math.min(width, horizonY) * 0.045);
      ctx.fillStyle = theme.sunCore;
      ctx.beginPath();
      ctx.arc(sunX, sunY, discRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawPolarClouds(ctx, width, height, cameraX) {
      const parallax = cameraX * 0.045;
      for (const cloud of this.clouds) {
        const cx = (((cloud.xNorm * width - parallax) % (width + 320)) + (width + 320)) % (width + 320) - 160;
        const cy = cloud.yRatio * height;
        ctx.fillStyle = `rgba(216, 242, 255, ${cloud.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cloud.width * 0.5, cloud.height * 0.5, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - cloud.width * 0.24, cy + 3, cloud.width * 0.3, cloud.height * 0.38, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + cloud.width * 0.26, cy + 2, cloud.width * 0.28, cloud.height * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawMountainLayers(ctx, width, horizonY, cameraX) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;
      const tileW = Math.max(width, 1280);

      const farPeaks = [
        { x: 0, y: 0.76 },
        { x: 0.11, y: 0.52 },
        { x: 0.24, y: 0.68 },
        { x: 0.39, y: 0.44 },
        { x: 0.54, y: 0.66 },
        { x: 0.68, y: 0.49 },
        { x: 0.84, y: 0.64 },
        { x: 0.94, y: 0.54 },
        { x: 1.0, y: 0.76 }
      ];

      const midPeaks = [
        { x: 0, y: 0.83 },
        { x: 0.14, y: 0.43 },
        { x: 0.30, y: 0.71 },
        { x: 0.48, y: 0.40 },
        { x: 0.63, y: 0.69 },
        { x: 0.78, y: 0.42 },
        { x: 0.91, y: 0.68 },
        { x: 1.0, y: 0.83 }
      ];

      const glacierSpires = [
        { x: 0, y: 0.94 },
        { x: 0.08, y: 0.71 },
        { x: 0.16, y: 0.88 },
        { x: 0.29, y: 0.65 },
        { x: 0.38, y: 0.89 },
        { x: 0.54, y: 0.69 },
        { x: 0.67, y: 0.90 },
        { x: 0.80, y: 0.64 },
        { x: 0.90, y: 0.87 },
        { x: 1.0, y: 0.94 }
      ];

      const nearPeaks = [
        { x: 0, y: 0.90 },
        { x: 0.12, y: 0.56 },
        { x: 0.28, y: 0.85 },
        { x: 0.44, y: 0.66 },
        { x: 0.61, y: 0.87 },
        { x: 0.82, y: 0.52 },
        { x: 1.0, y: 0.90 }
      ];

      this._drawTiledMountainRange(ctx, tileW, width, horizonY, cameraX * 0.07, farPeaks, {
        litColor: P.mountainFarLit,
        shadowColor: P.mountainFarShadow,
        snowColor: 'rgba(234, 246, 255, 0.62)',
        snowCapDepth: 0.28
      });

      this._drawTiledMountainRange(ctx, tileW, width, horizonY, cameraX * 0.15, midPeaks, {
        litColor: P.mountainMidLit,
        shadowColor: P.mountainMidShadow,
        snowColor: 'rgba(238, 248, 255, 0.85)',
        snowCapDepth: 0.34
      });

      this._drawTiledMountainRange(ctx, tileW, width, horizonY, cameraX * 0.21, glacierSpires, {
        litColor: '#82bddc',
        shadowColor: '#37678c',
        snowColor: 'rgba(244, 252, 255, 0.9)',
        snowCapDepth: 0.42
      });

      this._drawTiledMountainRange(ctx, tileW, width, horizonY, cameraX * 0.28, nearPeaks, {
        litColor: P.mountainNearLit,
        shadowColor: P.mountainNearShadow,
        snowColor: P.mountainSnowCap,
        snowCapDepth: 0.36
      });
    }

    _drawTiledMountainRange(ctx, tileW, viewportW, horizonY, scrollX, points, style) {
      const startX = -((scrollX % tileW + tileW) % tileW);
      for (let tileOffset = startX; tileOffset < viewportW; tileOffset += tileW) {
        this._drawFacetedMountainRange(ctx, tileW, tileOffset, horizonY, points, style);
      }
    }

    _drawFacetedMountainRange(ctx, tileW, offsetX, horizonY, points, style) {
      const baseLineY = horizonY + 42;

      ctx.beginPath();
      ctx.moveTo(offsetX + points[0].x * tileW, baseLineY);
      for (const pt of points) {
        ctx.lineTo(offsetX + pt.x * tileW, pt.y * horizonY);
      }
      ctx.lineTo(offsetX + points[points.length - 1].x * tileW, baseLineY);
      ctx.closePath();

      const bodyGrad = ctx.createLinearGradient(0, horizonY * 0.35, 0, baseLineY);
      bodyGrad.addColorStop(0, style.litColor);
      bodyGrad.addColorStop(1, style.shadowColor);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      for (let i = 1; i < points.length - 1; i += 2) {
        const left = points[i - 1];
        const peak = points[i];
        const right = points[i + 1];

        const lx = offsetX + left.x * tileW;
        const ly = left.y * horizonY;
        const px = offsetX + peak.x * tileW;
        const py = peak.y * horizonY;
        const rx = offsetX + right.x * tileW;
        const ry = right.y * horizonY;

        const ridgeBottomX = px - (px - lx) * 0.12;
        const ridgeBottomY = baseLineY;

        ctx.fillStyle = style.shadowColor;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(lx, ly);
        ctx.lineTo(lx, ridgeBottomY);
        ctx.lineTo(ridgeBottomX, ridgeBottomY);
        ctx.closePath();
        ctx.fill();

        const snowRatio = style.snowCapDepth;
        const sLeftX = px + (lx - px) * snowRatio;
        const sLeftY = py + (ly - py) * snowRatio;
        const sRightX = px + (rx - px) * snowRatio;
        const sRightY = py + (ry - py) * snowRatio;
        const sMidX = px + (rx - lx) * 0.04;
        const sMidY = py + Math.max(sLeftY - py, sRightY - py) * 0.72;

        ctx.fillStyle = style.snowColor;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sRightX, sRightY);
        ctx.lineTo(px + (sRightX - px) * 0.45, sRightY + 10);
        ctx.lineTo(sMidX, sMidY);
        ctx.lineTo(px - (px - sLeftX) * 0.38, sLeftY + 8);
        ctx.lineTo(sLeftX, sLeftY);
        ctx.closePath();
        ctx.fill();
      }
    }

    _drawValleyMist(ctx, width, horizonY, elapsed, cameraX) {
      const mistOffset = Math.sin(elapsed * 0.22 - cameraX * 0.001) * width * 0.03;
      const mistGrad = ctx.createLinearGradient(0, horizonY * 0.7, 0, horizonY * 1.05);
      mistGrad.addColorStop(0, 'rgba(180, 224, 248, 0)');
      mistGrad.addColorStop(0.55, 'rgba(206, 236, 252, 0.28)');
      mistGrad.addColorStop(1, 'rgba(220, 242, 255, 0)');

      ctx.fillStyle = mistGrad;
      ctx.fillRect(-50 + mistOffset, horizonY * 0.7, width + 100, horizonY * 0.36);
    }

    _drawForegroundMistBand(ctx, width, horizonY, elapsed, cameraX) {
      const mistOffset = Math.cos(elapsed * 0.3 - cameraX * 0.0018) * width * 0.035;
      const bandGrad = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 28);
      bandGrad.addColorStop(0, 'rgba(218, 244, 255, 0)');
      bandGrad.addColorStop(0.5, 'rgba(225, 246, 255, 0.22)');
      bandGrad.addColorStop(1, 'rgba(225, 246, 255, 0)');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(-60 + mistOffset, horizonY - 46, width + 120, 74);
    }

    _drawDistantTreeline(ctx, width, horizonY, cameraX) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;
      const tileW = Math.max(width, 1280);
      const scrollX = cameraX * 0.38;
      const startX = -((scrollX % tileW + tileW) % tileW);
      const step = Math.max(14, tileW / 64);

      for (let tileOffset = startX; tileOffset < width; tileOffset += tileW) {
        const rand = this._createSeededRandom(5512);
        ctx.fillStyle = P.treeFar;
        ctx.beginPath();
        ctx.moveTo(tileOffset, horizonY + 24);

        for (let x = 0; x <= tileW + step; x += step) {
          const treeH = 14 + rand() * 24;
          const halfW = step * (0.55 + rand() * 0.35);
          const baseY = horizonY + 4 + Math.sin(x * 0.008) * 6;
          ctx.lineTo(tileOffset + x - halfW, baseY);
          ctx.lineTo(tileOffset + x, baseY - treeH);
          ctx.lineTo(tileOffset + x + halfW, baseY);
        }

        ctx.lineTo(tileOffset + tileW + step, horizonY + 28);
        ctx.closePath();
        ctx.fill();
      }
    }

    _drawParallaxMidPines(ctx, width, horizonY, elapsed, cameraX) {
      const tileW = Math.max(width, 1280);
      const scrollX = cameraX * 0.54;
      const startX = -((scrollX % tileW + tileW) % tileW);

      for (let tileOffset = startX; tileOffset < width; tileOffset += tileW) {
        for (const tree of this.parallaxPines) {
          const x = tileOffset + tree.xNorm * tileW;
          if (x < -120 || x > width + 120) continue;
          const treeH = 114 * tree.scale;
          const sway = Math.sin(elapsed * 1.1 + tree.phase) * (2.2 * tree.scale);
          this.drawPineTree(ctx, x, horizonY + 14, treeH, sway, tree.depth);
        }
      }
    }

    _drawSnowGround(ctx, width, height, horizonY) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;

      ctx.fillStyle = P.groundBack;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.bezierCurveTo(
        width * 0.28,
        horizonY - 18,
        width * 0.65,
        horizonY + 16,
        width,
        horizonY - 8
      );
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      const midY = horizonY + (height - horizonY) * 0.28;
      const midGrad = ctx.createLinearGradient(0, midY - 24, 0, height);
      midGrad.addColorStop(0, P.groundMid);
      midGrad.addColorStop(1, P.groundShadow);
      ctx.fillStyle = midGrad;
      ctx.beginPath();
      ctx.moveTo(0, midY + 12);
      ctx.bezierCurveTo(
        width * 0.32,
        midY - 26,
        width * 0.72,
        midY + 28,
        width,
        midY - 6
      );
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      const frontY = horizonY + (height - horizonY) * 0.56;
      const frontGrad = ctx.createLinearGradient(0, frontY - 20, 0, height);
      frontGrad.addColorStop(0, P.groundFront);
      frontGrad.addColorStop(0.65, P.groundMid);
      frontGrad.addColorStop(1, '#bfe0f2');
      ctx.fillStyle = frontGrad;
      ctx.beginPath();
      ctx.moveTo(0, frontY - 10);
      ctx.bezierCurveTo(
        width * 0.25,
        frontY + 26,
        width * 0.68,
        frontY - 22,
        width,
        frontY + 14
      );
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, frontY - 10);
      ctx.bezierCurveTo(
        width * 0.25,
        frontY + 26,
        width * 0.68,
        frontY - 22,
        width,
        frontY + 14
      );
      ctx.stroke();
    }

    _drawPineTrees(ctx, width, height, horizonY, elapsed) {
      const baseUnit = Math.min(width, height);
      const groundSpan = height - horizonY;

      for (const tree of this.trees) {
        const x = tree.xNorm * width;
        const y = horizonY + tree.groundBias * groundSpan * 2.2;
        const treeHeight = Math.max(54, baseUnit * 0.24 * tree.scale);
        const sway = Math.sin(elapsed * 1.15 + tree.phase) * (2.5 * tree.scale);

        this.drawPineTree(ctx, x, y, treeHeight, sway, tree.depth);
      }
    }

    /**
     * Reusable snow-dusted pine tree illustration used by both background & world props.
     */
    drawPineTree(ctx, baseX, baseY, height, sway, depth) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;
      const foliageColors = [P.treeFar, P.treeMid, P.treeNear];
      const foliageColor = foliageColors[Math.min(depth, foliageColors.length - 1)];

      const trunkW = Math.max(4, height * 0.08);
      const trunkH = height * 0.16;

      ctx.fillStyle = 'rgba(98, 148, 182, 0.32)';
      ctx.beginPath();
      ctx.ellipse(baseX, baseY + 2, height * 0.26, Math.max(3, height * 0.045), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = P.treeTrunk;
      ctx.fillRect(baseX - trunkW * 0.5, baseY - trunkH, trunkW, trunkH + 2);

      // Subtle bark highlight
      ctx.fillStyle = 'rgba(130, 108, 96, 0.35)';
      ctx.fillRect(baseX, baseY - trunkH, trunkW * 0.35, trunkH);

      const tiers = 4;
      for (let i = 0; i < tiers; i += 1) {
        const progress = i / tiers;
        const nextProgress = (i + 1) / tiers;
        const tierBottomY = baseY - trunkH * 0.72 - progress * (height * 0.64);
        const tierTopY = baseY - trunkH * 0.72 - nextProgress * (height * 0.84) - height * 0.06;
        const tierHalfW = height * (0.34 - progress * 0.068);
        const tierSway = sway * (0.25 + progress * 0.75);

        ctx.fillStyle = foliageColor;
        ctx.beginPath();
        ctx.moveTo(baseX + tierSway, tierTopY);
        ctx.lineTo(baseX + tierHalfW + tierSway * 0.4, tierBottomY);
        ctx.quadraticCurveTo(
          baseX + tierSway * 0.4,
          tierBottomY + height * 0.03,
          baseX - tierHalfW + tierSway * 0.4,
          tierBottomY
        );
        ctx.closePath();
        ctx.fill();

        const snowDrop = (tierBottomY - tierTopY) * 0.48;
        ctx.fillStyle = P.treeSnow;
        ctx.beginPath();
        ctx.moveTo(baseX + tierSway, tierTopY);
        ctx.lineTo(baseX + tierHalfW * 0.62 + tierSway * 0.65, tierTopY + snowDrop);
        ctx.quadraticCurveTo(
          baseX + tierHalfW * 0.2 + tierSway * 0.65,
          tierTopY + snowDrop * 0.72,
          baseX + tierSway * 0.7,
          tierTopY + snowDrop * 0.96
        );
        ctx.quadraticCurveTo(
          baseX - tierHalfW * 0.25 + tierSway * 0.65,
          tierTopY + snowDrop * 0.68,
          baseX - tierHalfW * 0.62 + tierSway * 0.65,
          tierTopY + snowDrop
        );
        ctx.closePath();
        ctx.fill();
      }
    }

    _drawForegroundRocksAndIce(ctx, width, height, horizonY) {
      const groundSpan = height - horizonY;
      const rocks = [
        { x: width * 0.16, y: horizonY + groundSpan * 0.66, w: 38, h: 18 },
        { x: width * 0.82, y: horizonY + groundSpan * 0.74, w: 46, h: 21 },
        { x: width * 0.64, y: horizonY + groundSpan * 0.42, w: 26, h: 12 }
      ];

      for (const rock of rocks) {
        ctx.fillStyle = 'rgba(110, 158, 190, 0.35)';
        ctx.beginPath();
        ctx.ellipse(rock.x + 4, rock.y + 3, rock.w * 0.62, rock.h * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#33536d';
        ctx.beginPath();
        ctx.moveTo(rock.x - rock.w * 0.5, rock.y + 2);
        ctx.lineTo(rock.x - rock.w * 0.28, rock.y - rock.h * 0.8);
        ctx.lineTo(rock.x + rock.w * 0.14, rock.y - rock.h);
        ctx.lineTo(rock.x + rock.w * 0.52, rock.y + 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#eef8ff';
        ctx.beginPath();
        ctx.moveTo(rock.x - rock.w * 0.28, rock.y - rock.h * 0.8);
        ctx.lineTo(rock.x + rock.w * 0.14, rock.y - rock.h);
        ctx.lineTo(rock.x + rock.w * 0.34, rock.y - rock.h * 0.42);
        ctx.lineTo(rock.x - rock.w * 0.05, rock.y - rock.h * 0.34);
        ctx.closePath();
        ctx.fill();
      }
    }

    _drawWindStreaks(ctx, width, height, elapsed) {
      const windAlphaBoost = Math.min(2, (this._getTheme().windScale || 1));
      ctx.save();
      ctx.lineCap = 'round';
      for (const streak of this.windStreaks) {
        const x = streak.xNorm * width;
        const y = streak.yRatio * height + Math.sin(elapsed * 1.4 + streak.phase) * 8;
        ctx.strokeStyle = `rgba(222, 245, 255, ${(streak.alpha * windAlphaBoost).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(
          x + streak.length * 0.5,
          y - 6,
          x + streak.length,
          y - 2
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawSpindrift(ctx, width, height, horizonY) {
      const groundSpan = height - horizonY;
      ctx.save();
      ctx.lineCap = 'round';
      for (const wisp of this.spindrift) {
        const x = wisp.xNorm * width;
        const y = horizonY + wisp.yOffset * groundSpan;
        ctx.strokeStyle = `rgba(244, 251, 255, ${wisp.alpha.toFixed(3)})`;
        ctx.lineWidth = wisp.thickness;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + wisp.length, y - 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawSnowfall(ctx, width, height, elapsed, cameraX) {
      ctx.save();
      for (const flake of this.snowflakes) {
        const swayX = Math.sin(elapsed * flake.swayFreq + flake.phase) * flake.swayAmp;
        const parallaxOffset = (cameraX * (0.25 + flake.layer * 0.55)) / Math.max(1, width);
        const normX = ((flake.xNorm + swayX - parallaxOffset) % 1 + 1) % 1;
        const x = normX * width;
        const y = flake.yNorm * height;

        ctx.fillStyle = `rgba(242, 250, 255, ${flake.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, flake.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawFrostVignette(ctx, width, height) {
      const outerRadius = Math.hypot(width, height) * 0.62;
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        outerRadius * 0.52,
        width * 0.5,
        height * 0.5,
        outerRadius
      );
      vignette.addColorStop(0, 'rgba(6, 19, 34, 0)');
      vignette.addColorStop(1, 'rgba(5, 17, 32, 0.42)');

      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
    }
  }

  FrozenExpedition.ArcticRenderer = ArcticRenderer;
})(window);
