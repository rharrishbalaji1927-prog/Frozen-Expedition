/**
 * LevelSystem for Phase 02+.
 * Implements Level 1 Test Section ("Frostbite Outpost") with ground segments, gaps,
 * elevated snow/ice platforms, obstacles, collectible ice crystals, and the outpost endpoint.
 * Preserves the 5-level manifest for Phases 03-20.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class LevelSystem {
    constructor() {
      this.name = 'LevelSystem';
      this.implemented = true;
      this.context = null;
      this.levels = FrozenExpedition.Config.LEVEL_MANIFEST;
      this.activeLevelIndex = 0;
      this.levelData = null;
      this.crystals = [];
      this.pickups = [];
      this.sparkleParticles = [];
      this.endpointReached = false;
      this.animTime = 0;
    }

    init(context) {
      this.context = context;
      this.loadLevel(0);
    }

    getLevelManifest() {
      return this.levels;
    }

    getCurrentLevelInfo() {
      return this.levels[this.activeLevelIndex] || this.levels[0];
    }

    getNextLevelInfo() {
      return this.hasNextLevel() ? this.levels[this.activeLevelIndex + 1] : null;
    }

    hasNextLevel() {
      return this.activeLevelIndex + 1 < this.levels.length;
    }

    isFinalLevel() {
      return !this.hasNextLevel();
    }

    getLevelWidth() {
      return this.levelData ? this.levelData.width : 3600;
    }

    getSpawnPoint() {
      return this.levelData ? this.levelData.spawn : { x: 110, y: 500 };
    }

    getTotalCrystals() {
      return this.crystals.length;
    }

    getCollectedCrystals() {
      let count = 0;
      for (const crystal of this.crystals) {
        if (crystal.collected) count += 1;
      }
      return count;
    }

    loadLevel(index) {
      if (index < 0 || index >= this.levels.length) {
        return false;
      }

      const { EVENTS } = FrozenExpedition.Config;
      this.activeLevelIndex = index;
      this.levelData = this._buildLevelData(index);
      this.crystals = this.levelData.crystals.map((c, idx) => ({
        id: idx + 1,
        x: c.x,
        y: c.y,
        radius: 14,
        collected: false,
        phase: idx * 0.65
      }));
      this.pickups = this.levelData.pickups.map((item, idx) => ({
        id: idx + 1,
        type: item.type,
        x: item.x,
        y: item.y,
        radius: 15,
        collected: false,
        phase: idx * 0.8 + 0.4
      }));
      this.sparkleParticles.length = 0;
      this.endpointReached = false;
      this.animTime = 0;

      const collisionSystem =
        this.context && this.context.systemRegistry
          ? this.context.systemRegistry.get('CollisionSystem')
          : null;
      if (collisionSystem) {
        const colliders = [
          ...this.levelData.groundSegments,
          ...this.levelData.platforms,
          ...this.levelData.obstacles
        ];
        collisionSystem.setWorldGeometry(colliders, {
          minX: 0,
          maxX: this.levelData.width
        });
      }

      if (this.context && this.context.gameState) {
        this.context.gameState.currentLevelId = this.levelData.id;
        this.context.gameState.totalCrystals = this.crystals.length;
        this.context.gameState.crystalsCollected = 0;
        this.context.gameState.levelProgress = 0;
      }

      if (this.context && this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.LEVEL_CHANGED, {
          levelIndex: this.activeLevelIndex,
          levelId: this.levelData.id,
          levelName: this.levelData.name,
          totalLevels: this.levels.length
        });
      }

      return true;
    }

    loadNextLevel() {
      if (!this.hasNextLevel()) {
        return false;
      }
      return this.loadLevel(this.activeLevelIndex + 1);
    }

    _buildLevelData(index) {
      if (index === 0) {
        return this._buildLevelOneSection();
      }
      const meta = this.levels[index] || this.levels[0];
      const base = this._buildLevelOneSection();
      return Object.assign(base, {
        id: meta.id,
        key: meta.key,
        name: meta.name
      });
    }

    _buildLevelOneSection() {
      const groundY = 562;
      return {
        id: 1,
        name: 'Frostbite Outpost',
        width: 3600,
        groundY,
        spawn: { x: 110, y: groundY - 58 },

        // Ground sections separated by small, clearly readable gaps
        groundSegments: [
          { x: 0, y: groundY, width: 860, height: 190, type: 'ground' },
          { x: 990, y: groundY, width: 530, height: 190, type: 'ground' },
          { x: 1655, y: groundY, width: 635, height: 190, type: 'ground' },
          { x: 2430, y: groundY, width: 1170, height: 190, type: 'ground' }
        ],

        // Reachable snow & ice shelf platforms
        platforms: [
          { x: 770, y: 472, width: 150, height: 24, type: 'platform' },
          { x: 1120, y: 454, width: 170, height: 24, type: 'platform' },
          { x: 1330, y: 374, width: 160, height: 24, type: 'platform' },
          { x: 1750, y: 472, width: 120, height: 24, type: 'platform' },
          { x: 1990, y: 428, width: 180, height: 24, type: 'platform' },
          { x: 2540, y: 474, width: 155, height: 24, type: 'platform' },
          { x: 2745, y: 402, width: 175, height: 24, type: 'platform' }
        ],

        // Solid environmental obstacles (ice boulders & frost blocks)
        obstacles: [
          { x: 460, y: groundY - 46, width: 52, height: 46, type: 'boulder' },
          { x: 1890, y: groundY - 68, width: 56, height: 68, type: 'ice_pillar' },
          { x: 2940, y: groundY - 52, width: 54, height: 52, type: 'boulder' }
        ],

        // 12 Collectible Ice Crystals along jump arcs and elevated ridges
        crystals: [
          { x: 486, y: groundY - 96 },
          { x: 680, y: groundY - 56 },
          { x: 845, y: 426 },
          { x: 1205, y: 408 },
          { x: 1410, y: 328 },
          { x: 1588, y: 482 },
          { x: 1810, y: 426 },
          { x: 2080, y: 382 },
          { x: 2360, y: 482 },
          { x: 2832, y: 356 },
          { x: 2967, y: groundY - 102 },
          { x: 3140, y: groundY - 56 }
        ],

        // Collectible survival supplies: Food, Wood, and Medical Kits
        pickups: [
          { type: 'food', x: 335, y: groundY - 26 },
          { type: 'wood', x: 590, y: groundY - 26 },
          { type: 'food', x: 1205, y: groundY - 26 },
          { type: 'wood', x: 1410, y: groundY - 26 },
          { type: 'medkit', x: 1455, y: 344 },
          { type: 'wood', x: 1810, y: groundY - 26 },
          { type: 'food', x: 2080, y: groundY - 26 },
          { type: 'medkit', x: 2135, y: 398 },
          { type: 'food', x: 2618, y: 444 },
          { type: 'wood', x: 2832, y: groundY - 26 },
          { type: 'medkit', x: 3210, y: groundY - 26 }
        ],

        // Decorative world-space pine trees placed on solid ground segments
        worldTrees: [
          { x: 52, y: groundY, scale: 0.95, depth: 1, phase: 0.3 },
          { x: 285, y: groundY, scale: 0.72, depth: 0, phase: 1.2 },
          { x: 615, y: groundY, scale: 0.85, depth: 1, phase: 2.1 },
          { x: 1055, y: groundY, scale: 0.76, depth: 0, phase: 0.8 },
          { x: 1465, y: groundY, scale: 0.9, depth: 1, phase: 1.9 },
          { x: 1705, y: groundY, scale: 0.72, depth: 0, phase: 2.6 },
          { x: 2215, y: groundY, scale: 0.96, depth: 1, phase: 3.3 },
          { x: 2495, y: groundY, scale: 0.8, depth: 0, phase: 1.4 },
          { x: 3060, y: groundY, scale: 0.92, depth: 1, phase: 2.8 },
          { x: 3485, y: groundY, scale: 1.04, depth: 2, phase: 0.5 }
        ],

        signpost: { x: 205, y: groundY },

        // Non-blocking visual landmarks for Phase 05 environmental storytelling
        landmarks: [
          { type: 'supply_camp', x: 74, y: groundY },
          { type: 'lantern_post', x: 172, y: groundY },
          { type: 'stone_cairn', x: 690, y: groundY },
          { type: 'ice_cluster', x: 1028, y: groundY, scale: 1.05 },
          { type: 'ice_cluster', x: 1685, y: groundY, scale: 0.92 },
          { type: 'camp_fire_ring', x: 2475, y: groundY },
          { type: 'ice_cluster', x: 2660, y: groundY, scale: 1.15 },
          { type: 'lantern_post', x: 3185, y: groundY },
          { type: 'lantern_post', x: 3255, y: groundY }
        ],

        // Small decorative rocks, frozen reeds, and ice shards along the snowline
        decorProps: [
          { type: 'shrub', x: 255, y: groundY, scale: 1.0 },
          { type: 'rock', x: 385, y: groundY, scale: 0.9 },
          { type: 'shard', x: 545, y: groundY, scale: 1.0 },
          { type: 'shrub', x: 760, y: groundY, scale: 0.85 },
          { type: 'rock', x: 1105, y: groundY, scale: 0.8 },
          { type: 'shard', x: 1295, y: groundY, scale: 1.1 },
          { type: 'shrub', x: 1490, y: groundY, scale: 0.95 },
          { type: 'rock', x: 1745, y: groundY, scale: 0.9 },
          { type: 'shard', x: 2010, y: groundY, scale: 1.05 },
          { type: 'shrub', x: 2180, y: groundY, scale: 0.9 },
          { type: 'rock', x: 2565, y: groundY, scale: 0.85 },
          { type: 'shard', x: 2775, y: groundY, scale: 1.0 },
          { type: 'shrub', x: 3015, y: groundY, scale: 1.05 },
          { type: 'rock', x: 3425, y: groundY, scale: 0.95 }
        ],

        endpoint: {
          x: 3305,
          y: groundY - 134,
          width: 78,
          height: 134
        }
      };
    }

    update(dt, gameState) {
      if (!this.levelData || !gameState || !gameState.isPlaying()) return;

      const { EVENTS, GAME_STATES } = FrozenExpedition.Config;
      this.animTime += dt;
      this._updateSparkles(dt);

      const playerSystem = this.context.systemRegistry.get('PlayerSystem');
      if (!playerSystem) return;

      const p = playerSystem.player;
      const playerCenterX = p.x + p.width * 0.5;
      const playerCenterY = p.y + p.height * 0.5;

      // 1. Crystal pickup detection
      for (const crystal of this.crystals) {
        if (crystal.collected) continue;
        const bobY = crystal.y + Math.sin(this.animTime * 3.2 + crystal.phase) * 5;
        const dx = playerCenterX - crystal.x;
        const dy = playerCenterY - bobY;
        const pickupRadius = crystal.radius + 20;

        if (dx * dx + dy * dy <= pickupRadius * pickupRadius) {
          crystal.collected = true;
          this._spawnCrystalSparkles(crystal.x, bobY);

          const collectedCount = this.getCollectedCrystals();
          if (gameState) {
            gameState.crystalsCollected = collectedCount;
          }
          if (this.context.eventBus) {
            this.context.eventBus.emit(EVENTS.CRYSTAL_COLLECTED, {
              crystalId: crystal.id,
              collected: collectedCount,
              total: this.crystals.length
            });
          }
        }
      }

      // 1b. Survival supply pickup detection (food, wood, medical kits)
      const inventorySystem = this.context.systemRegistry.get('InventorySystem');
      for (const pickup of this.pickups) {
        if (pickup.collected) continue;
        const bobY = pickup.y + Math.sin(this.animTime * 2.8 + pickup.phase) * 3.5;
        const dx = playerCenterX - pickup.x;
        const dy = playerCenterY - bobY;
        const pickupRadius = pickup.radius + 20;

        if (dx * dx + dy * dy <= pickupRadius * pickupRadius) {
          pickup.collected = true;
          const burstColors = {
            food: 'rgba(255, 198, 102,',
            wood: 'rgba(222, 162, 104,',
            medkit: 'rgba(255, 118, 128,'
          };
          this._spawnSparkles(
            pickup.x,
            bobY,
            burstColors[pickup.type] || 'rgba(170, 245, 255,'
          );
          if (inventorySystem) {
            inventorySystem.addItem(pickup.type, 1);
          }
        }
      }

      // 2. Progress toward endpoint
      const startX = this.levelData.spawn.x;
      const endX = this.levelData.endpoint.x + this.levelData.endpoint.width * 0.4;
      const rawProgress = (p.x - startX) / Math.max(1, endX - startX);
      const clampedProgress = Math.max(0, Math.min(1, rawProgress));
      if (gameState) {
        gameState.levelProgress = clampedProgress;
      }
      if (this.context.eventBus) {
        this.context.eventBus.emit(EVENTS.LEVEL_PROGRESS, {
          progress: clampedProgress,
          levelName: this.levelData.name
        });
      }

      // 3. Endpoint arrival check (guarded against duplicate triggers)
      const ep = this.levelData.endpoint;
      if (
        !this.endpointReached &&
        p.x + p.width > ep.x &&
        p.x < ep.x + ep.width &&
        p.y + p.height > ep.y &&
        p.y < ep.y + ep.height
      ) {
        this.endpointReached = true;
        gameState.levelProgress = 1;

        const hasNext = this.hasNextLevel();
        const nextLevel = this.getNextLevelInfo();

        if (this.context.eventBus) {
          this.context.eventBus.emit(EVENTS.LEVEL_PROGRESS, {
            progress: 1,
            levelName: this.levelData.name
          });
          this.context.eventBus.emit(EVENTS.LEVEL_COMPLETED, {
            levelId: this.levelData.id,
            levelIndex: this.activeLevelIndex,
            levelName: this.levelData.name,
            isFinalLevel: !hasNext,
            nextLevelId: nextLevel ? nextLevel.id : null,
            nextLevelName: nextLevel ? nextLevel.name : null,
            crystalsCollected: this.getCollectedCrystals(),
            totalCrystals: this.crystals.length,
            timeSeconds: gameState.activeSeconds
          });
        }

        if (hasNext) {
          if (this.context.eventBus) {
            this.context.eventBus.emit(EVENTS.LEVEL_TRANSITION_STARTED, {
              fromLevel: this.getCurrentLevelInfo(),
              toLevel: nextLevel
            });
          }
          gameState.setStatus(GAME_STATES.LEVEL_TRANSITION);
        } else {
          gameState.setStatus(GAME_STATES.LEVEL_COMPLETE);
        }
      }
    }

    render(ctx, _viewport) {
      if (!this.levelData) return;

      this._renderWorldTrees(ctx);
      this._renderSignpost(ctx);
      this._renderGroundSegments(ctx);
      this._renderPlatforms(ctx);
      this._renderObstacles(ctx);
      this._renderEndpoint(ctx);
      this._renderCrystals(ctx);
      this._renderPickups(ctx);
      this._renderSparkles(ctx);
    }

    _renderWorldTrees(ctx) {
      const arcticRenderer = this.context ? this.context.arcticRenderer : null;
      if (!arcticRenderer) return;

      for (const tree of this.levelData.worldTrees) {
        const sway = Math.sin(this.animTime * 1.2 + tree.phase) * (2.4 * tree.scale);
        arcticRenderer.drawPineTree(
          ctx,
          tree.x,
          tree.y + 4,
          122 * tree.scale,
          sway,
          tree.depth
        );
      }
    }

    _renderSignpost(ctx) {
      const { x, y } = this.levelData.signpost;
      // Post
      ctx.fillStyle = '#4e3b2e';
      ctx.fillRect(x - 4, y - 46, 8, 48);

      // Snow cap on post
      ctx.fillStyle = '#f2faff';
      ctx.beginPath();
      ctx.ellipse(x, y - 46, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Arrow board
      ctx.fillStyle = '#6c523e';
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 40);
      ctx.lineTo(x + 22, y - 40);
      ctx.lineTo(x + 32, y - 32);
      ctx.lineTo(x + 22, y - 24);
      ctx.lineTo(x - 18, y - 24);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#332419';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Painted directional chevron
      ctx.strokeStyle = '#cbeeff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 35);
      ctx.lineTo(x + 12, y - 32);
      ctx.lineTo(x - 4, y - 29);
      ctx.stroke();
    }

    _renderGroundSegments(ctx) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;

      for (const seg of this.levelData.groundSegments) {
        // Subsurface permafrost cliff face
        const earthGrad = ctx.createLinearGradient(0, seg.y, 0, seg.y + seg.height);
        earthGrad.addColorStop(0, '#345d80');
        earthGrad.addColorStop(0.28, P.groundSubsurface);
        earthGrad.addColorStop(1, P.groundDeep);
        ctx.fillStyle = earthGrad;
        ctx.fillRect(seg.x, seg.y + 12, seg.width, seg.height);

        // Permafrost rock strata & frozen ice veins
        ctx.fillStyle = 'rgba(130, 194, 232, 0.14)';
        ctx.fillRect(seg.x + 8, seg.y + 42, seg.width - 16, 8);
        ctx.fillStyle = 'rgba(12, 28, 44, 0.24)';
        ctx.fillRect(seg.x + 10, seg.y + 78, seg.width - 20, 12);

        // Chasm cliff-edge shading
        ctx.fillStyle = 'rgba(11, 28, 44, 0.38)';
        ctx.fillRect(seg.x, seg.y + 12, 12, seg.height);
        ctx.fillRect(seg.x + seg.width - 12, seg.y + 12, 12, seg.height);

        // Hanging icicles along chasm edges
        if (seg.x > 0) {
          this._drawEdgeIcicles(ctx, seg.x + 4, seg.y + 18, 3);
        }
        if (seg.x + seg.width < this.levelData.width) {
          this._drawEdgeIcicles(ctx, seg.x + seg.width - 24, seg.y + 18, 3);
        }

        // Top snow blanket
        const snowGrad = ctx.createLinearGradient(0, seg.y, 0, seg.y + 24);
        snowGrad.addColorStop(0, P.groundFront);
        snowGrad.addColorStop(1, P.groundBack);
        ctx.fillStyle = snowGrad;

        ctx.beginPath();
        ctx.moveTo(seg.x, seg.y + 18);
        ctx.lineTo(seg.x, seg.y + 3);
        ctx.quadraticCurveTo(seg.x + 8, seg.y, seg.x + 18, seg.y);
        ctx.lineTo(seg.x + seg.width - 18, seg.y);
        ctx.quadraticCurveTo(seg.x + seg.width - 8, seg.y, seg.x + seg.width, seg.y + 3);
        ctx.lineTo(seg.x + seg.width, seg.y + 18);

        // Scalloped snow overhang along cliff
        const step = 36;
        for (let sx = seg.x + seg.width; sx > seg.x; sx -= step) {
          const nextX = Math.max(seg.x, sx - step);
          const midX = (sx + nextX) * 0.5;
          ctx.quadraticCurveTo(midX, seg.y + 25, nextX, seg.y + 18);
        }
        ctx.closePath();
        ctx.fill();

        // Subtle snow-crust contour shadow & specular rim
        ctx.strokeStyle = 'rgba(145, 198, 232, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(seg.x + 14, seg.y + 9);
        ctx.lineTo(seg.x + seg.width - 14, seg.y + 9);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(seg.x + 6, seg.y + 1);
        ctx.lineTo(seg.x + seg.width - 6, seg.y + 1);
        ctx.stroke();
      }
    }

    _drawEdgeIcicles(ctx, startX, startY, count) {
      for (let i = 0; i < count; i += 1) {
        const ix = startX + i * 8;
        const ih = 11 + ((i * 7) % 10);
        ctx.fillStyle = 'rgba(176, 232, 255, 0.78)';
        ctx.beginPath();
        ctx.moveTo(ix, startY);
        ctx.lineTo(ix + 6, startY);
        ctx.lineTo(ix + 3, startY + ih);
        ctx.closePath();
        ctx.fill();
      }
    }

    _renderPlatforms(ctx, viewLeft, viewRight) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;

      for (const plat of this.levelData.platforms) {
        // Glacial underside
        const iceGrad = ctx.createLinearGradient(0, plat.y + 6, 0, plat.y + plat.height);
        iceGrad.addColorStop(0, P.platformIce);
        iceGrad.addColorStop(1, P.platformDeep);
        ctx.fillStyle = iceGrad;

        ctx.beginPath();
        ctx.moveTo(plat.x + 4, plat.y + 8);
        ctx.lineTo(plat.x + plat.width - 4, plat.y + 8);
        ctx.lineTo(plat.x + plat.width - 10, plat.y + plat.height);
        ctx.lineTo(plat.x + 10, plat.y + plat.height);
        ctx.closePath();
        ctx.fill();

        // Faceted ice shine
        ctx.fillStyle = 'rgba(210, 246, 255, 0.3)';
        ctx.beginPath();
        ctx.moveTo(plat.x + 16, plat.y + 9);
        ctx.lineTo(plat.x + 44, plat.y + 9);
        ctx.lineTo(plat.x + 34, plat.y + plat.height);
        ctx.lineTo(plat.x + 14, plat.y + plat.height);
        ctx.closePath();
        ctx.fill();

        // Snow top crust
        ctx.fillStyle = P.groundFront;
        ctx.beginPath();
        ctx.roundRect
          ? ctx.roundRect(plat.x, plat.y, plat.width, 11, 5)
          : ctx.rect(plat.x, plat.y, plat.width, 11);
        ctx.fill();

        // Rim highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(plat.x + 6, plat.y + 1.5);
        ctx.lineTo(plat.x + plat.width - 6, plat.y + 1.5);
        ctx.stroke();
      }
    }

    _renderObstacles(ctx) {
      for (const obs of this.levelData.obstacles) {
        if (obs.type === 'ice_pillar') {
          // Translucent jagged ice block
          const grad = ctx.createLinearGradient(obs.x, obs.y, obs.x + obs.width, obs.y + obs.height);
          grad.addColorStop(0, '#b5f0ff');
          grad.addColorStop(0.55, '#4da8d8');
          grad.addColorStop(1, '#23597e');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(obs.x + 3, obs.y + obs.height);
          ctx.lineTo(obs.x, obs.y + 10);
          ctx.lineTo(obs.x + obs.width * 0.25, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.78, obs.y + 4);
          ctx.lineTo(obs.x + obs.width, obs.y + 14);
          ctx.lineTo(obs.x + obs.width - 2, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Ice facet highlight
          ctx.fillStyle = 'rgba(235, 251, 255, 0.48)';
          ctx.beginPath();
          ctx.moveTo(obs.x + obs.width * 0.25, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.56, obs.y + 3);
          ctx.lineTo(obs.x + obs.width * 0.42, obs.y + obs.height);
          ctx.lineTo(obs.x + obs.width * 0.14, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Snow drift mound at base
          ctx.fillStyle = '#eef8ff';
          ctx.beginPath();
          ctx.ellipse(obs.x + obs.width * 0.5, obs.y + obs.height, obs.width * 0.58, 5.5, 0, Math.PI, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(218, 246, 255, 0.75)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(obs.x + 1, obs.y + 10, obs.width - 2, obs.height - 10);
        } else {
          // Snow-capped arctic rock boulder
          ctx.fillStyle = '#33526c';
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y + obs.height);
          ctx.lineTo(obs.x + 5, obs.y + 14);
          ctx.lineTo(obs.x + obs.width * 0.38, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.82, obs.y + 6);
          ctx.lineTo(obs.x + obs.width, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Chiseled rock highlight face
          ctx.fillStyle = '#486b88';
          ctx.beginPath();
          ctx.moveTo(obs.x + obs.width * 0.38, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.82, obs.y + 6);
          ctx.lineTo(obs.x + obs.width * 0.65, obs.y + obs.height);
          ctx.lineTo(obs.x + obs.width * 0.3, obs.y + obs.height);
          ctx.closePath();
          ctx.fill();

          // Snow cap
          ctx.fillStyle = '#eef8ff';
          ctx.beginPath();
          ctx.moveTo(obs.x + 5, obs.y + 14);
          ctx.lineTo(obs.x + obs.width * 0.38, obs.y);
          ctx.lineTo(obs.x + obs.width * 0.82, obs.y + 6);
          ctx.lineTo(obs.x + obs.width * 0.9, obs.y + 18);
          ctx.quadraticCurveTo(
            obs.x + obs.width * 0.48,
            obs.y + 13,
            obs.x + 5,
            obs.y + 18
          );
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    _renderCrystals(ctx) {
      const P = FrozenExpedition.Config.ARCTIC_PALETTE;

      for (const crystal of this.crystals) {
        if (crystal.collected) continue;
        const cy = crystal.y + Math.sin(this.animTime * 3.2 + crystal.phase) * 5;
        const cx = crystal.x;
        const r = crystal.radius;

        // Soft ambient glow
        const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 2.1);
        glow.addColorStop(0, 'rgba(130, 240, 255, 0.55)');
        glow.addColorStop(1, 'rgba(78, 217, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
        ctx.fill();

        // Outer crystal diamond
        ctx.fillStyle = P.crystalMid;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.68, cy - r * 0.15);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.68, cy - r * 0.15);
        ctx.closePath();
        ctx.fill();

        // Bright inner facet
        ctx.fillStyle = P.crystalCore;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.25, cy - r * 0.15);
        ctx.lineTo(cx, cy + r * 0.72);
        ctx.lineTo(cx - r * 0.32, cy - r * 0.15);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.68, cy - r * 0.15);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.68, cy - r * 0.15);
        ctx.closePath();
        ctx.stroke();
      }
    }

    _renderEndpoint(ctx) {
      const ep = this.levelData.endpoint;
      const baseX = ep.x + ep.width * 0.5;
      const baseY = ep.y + ep.height;
      const pulse = 0.7 + 0.3 * Math.sin(this.animTime * 3.4);

      // Beacon light beam into Arctic sky
      const beamGrad = ctx.createLinearGradient(0, baseY - 260, 0, baseY);
      beamGrad.addColorStop(0, 'rgba(255, 224, 130, 0)');
      beamGrad.addColorStop(0.65, `rgba(255, 214, 110, ${(0.14 * pulse).toFixed(3)})`);
      beamGrad.addColorStop(1, `rgba(255, 226, 145, ${(0.32 * pulse).toFixed(3)})`);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(baseX - 24, baseY - 260, 48, 260);

      // Outpost shelter silhouette
      ctx.fillStyle = '#3b4e63';
      ctx.beginPath();
      ctx.moveTo(ep.x - 16, baseY);
      ctx.lineTo(ep.x + 8, baseY - 62);
      ctx.lineTo(ep.x + 64, baseY - 62);
      ctx.lineTo(ep.x + 86, baseY);
      ctx.closePath();
      ctx.fill();

      // Snow on outpost roof
      ctx.fillStyle = '#eff8ff';
      ctx.beginPath();
      ctx.moveTo(ep.x + 2, baseY - 58);
      ctx.lineTo(ep.x + 36, baseY - 76);
      ctx.lineTo(ep.x + 70, baseY - 58);
      ctx.lineTo(ep.x + 64, baseY - 52);
      ctx.lineTo(ep.x + 8, baseY - 52);
      ctx.closePath();
      ctx.fill();

      // Warm lit window
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(ep.x + 26, baseY - 40, 20, 16);

      // Beacon pole & glowing lantern
      ctx.fillStyle = '#1f3347';
      ctx.fillRect(baseX - 3, baseY - 134, 6, 134);

      const lanternY = baseY - 124;
      const lanternGlow = ctx.createRadialGradient(baseX, lanternY, 4, baseX, lanternY, 38 * pulse);
      lanternGlow.addColorStop(0, 'rgba(255, 244, 194, 0.95)');
      lanternGlow.addColorStop(0.4, 'rgba(255, 200, 88, 0.55)');
      lanternGlow.addColorStop(1, 'rgba(255, 190, 70, 0)');
      ctx.fillStyle = lanternGlow;
      ctx.beginPath();
      ctx.arc(baseX, lanternY, 38 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe58f';
      ctx.beginPath();
      ctx.arc(baseX, lanternY, 8, 0, Math.PI * 2);
      ctx.fill();

      // Fluttering expedition pennant flag
      const wave = Math.sin(this.animTime * 5.2) * 4;
      ctx.fillStyle = '#e3573b';
      ctx.beginPath();
      ctx.moveTo(baseX + 3, baseY - 114);
      ctx.quadraticCurveTo(baseX + 24, baseY - 116 + wave, baseX + 44, baseY - 106 + wave * 0.7);
      ctx.lineTo(baseX + 3, baseY - 96);
      ctx.closePath();
      ctx.fill();
    }

    _renderPickups(ctx) {
      for (const item of this.pickups) {
        if (item.collected) continue;
        const cy = item.y + Math.sin(this.animTime * 2.8 + item.phase) * 3.5;
        const cx = item.x;

        if (item.type === 'food') {
          this._drawFoodPickup(ctx, cx, cy);
        } else if (item.type === 'wood') {
          this._drawWoodPickup(ctx, cx, cy);
        } else if (item.type === 'medkit') {
          this._drawMedkitPickup(ctx, cx, cy);
        }
      }
    }

    _drawFoodPickup(ctx, cx, cy) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
      glow.addColorStop(0, 'rgba(255, 194, 92, 0.45)');
      glow.addColorStop(1, 'rgba(255, 194, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();

      // Insulated ration pouch
      ctx.fillStyle = '#c8712c';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 12, cy - 10, 24, 20, 5) : ctx.rect(cx - 12, cy - 10, 24, 20);
      ctx.fill();

      ctx.fillStyle = '#f4b459';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 12, cy - 10, 24, 7, 4) : ctx.rect(cx - 12, cy - 10, 24, 7);
      ctx.fill();

      // Leaf/grain emblem
      ctx.fillStyle = '#fff3d4';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 5, 3.5, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffd999';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - 11.5, cy - 9.5, 23, 19);
    }

    _drawWoodPickup(ctx, cx, cy) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
      glow.addColorStop(0, 'rgba(232, 168, 108, 0.42)');
      glow.addColorStop(1, 'rgba(232, 168, 108, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();

      // Stacked firewood logs
      const logs = [
        { x: cx - 12, y: cy + 1, w: 24, h: 7, color: '#6f472c' },
        { x: cx - 10, y: cy - 5, w: 22, h: 7, color: '#8a5938' },
        { x: cx - 7, y: cy - 10, w: 18, h: 6, color: '#a06a45' }
      ];
      for (const log of logs) {
        ctx.fillStyle = log.color;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(log.x, log.y, log.w, log.h, 3) : ctx.rect(log.x, log.y, log.w, log.h);
        ctx.fill();
        ctx.fillStyle = '#e5be91';
        ctx.beginPath();
        ctx.arc(log.x + log.w - 2.5, log.y + log.h * 0.5, log.h * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rope binding
      ctx.strokeStyle = '#d9c5a0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 2, cy - 10);
      ctx.lineTo(cx - 2, cy + 8);
      ctx.stroke();
    }

    _drawMedkitPickup(ctx, cx, cy) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
      glow.addColorStop(0, 'rgba(255, 110, 122, 0.45)');
      glow.addColorStop(1, 'rgba(255, 110, 122, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();

      // Top carry handle
      ctx.strokeStyle = '#9ac6df';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(cx - 5, cy - 13, 10, 4);

      // White medical case
      ctx.fillStyle = '#f3faff';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 13, cy - 9, 26, 20, 4) : ctx.rect(cx - 13, cy - 9, 26, 20);
      ctx.fill();

      ctx.strokeStyle = '#8cc2e0';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - 12.5, cy - 8.5, 25, 19);

      // Red cross emblem
      ctx.fillStyle = '#e63946';
      ctx.fillRect(cx - 2.2, cy - 5, 4.4, 12);
      ctx.fillRect(cx - 6, cy - 1.2, 12, 4.4);
    }

    _spawnCrystalSparkles(x, y) {
      this._spawnSparkles(x, y, 'rgba(170, 245, 255,');
    }

    _spawnSparkles(x, y, colorPrefix) {
      for (let i = 0; i < 12; i += 1) {
        const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
        const speed = 45 + Math.random() * 85;
        this.sparkleParticles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2 + Math.random() * 2.5,
          life: 0.45,
          maxLife: 0.45,
          colorPrefix: colorPrefix || 'rgba(170, 245, 255,'
        });
      }
    }

    _updateSparkles(dt) {
      for (let i = this.sparkleParticles.length - 1; i >= 0; i -= 1) {
        const pt = this.sparkleParticles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.sparkleParticles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
    }

    _renderSparkles(ctx) {
      for (const pt of this.sparkleParticles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = `${pt.colorPrefix || 'rgba(170, 245, 255,'} ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    reset() {
      this.loadLevel(this.activeLevelIndex);
    }
  }

  FrozenExpedition.LevelSystem = LevelSystem;
})(window);
