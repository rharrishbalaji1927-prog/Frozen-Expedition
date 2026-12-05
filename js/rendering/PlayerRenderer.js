/**
 * Polished 2D illustrated Arctic Adventurer renderer (Phase 04).
 * Features smooth pose blending across Idle, Running, Jumping, and Falling states,
 * squash & stretch on jump/landing, 2-segment articulated limbs, secondary backpack motion,
 * dynamic multi-point flowing scarf, and crisp Arctic gear details.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class PlayerRenderer {
    createAnimState(facing = 1) {
      return {
        bodyBob: 0,
        bodyTilt: 0,
        headTilt: 0,
        frontLegAngle: -0.05,
        rearLegAngle: 0.06,
        frontKneeBend: 0.04,
        rearKneeBend: 0.04,
        frontArmAngle: 0.08,
        rearArmAngle: -0.08,
        frontElbowBend: -0.18,
        rearElbowBend: -0.16,
        scaleX: 1,
        scaleY: 1,
        backpackBob: 0,
        backpackTilt: 0,
        scarfSpeedX: 0,
        scarfVelY: 0,
        scarfWaveTime: 0,
        doubleJumpPulse: 0,
        facingVisual: facing >= 0 ? 1 : -1
      };
    }

    /**
     * Smoothly update interpolated animation pose and secondary motion.
     * @param {Object} player
     * @param {number} dt
     * @param {{ justJumped?: boolean, justLanded?: boolean, impactSpeed?: number }} [events]
     */
    updateAnim(player, dt, events = {}) {
      if (!player.anim) {
        player.anim = this.createAnimState(player.facing);
      }

      const anim = player.anim;
      const t = player.animTime || 0;
      const state = player.state || 'idle';
      const speedRatio = Math.min(1, Math.abs(player.vx || 0) / 340);
      const facing = player.facing >= 0 ? 1 : -1;
      anim.doubleJumpPulse = Math.max(0, (anim.doubleJumpPulse || 0) - dt);

      // Target pose values
      let tBob = 0;
      let tTilt = 0;
      let tHeadTilt = 0;
      let tFrontLeg = -0.05;
      let tRearLeg = 0.06;
      let tFrontKnee = 0.04;
      let tRearKnee = 0.04;
      let tFrontArm = 0.08;
      let tRearArm = -0.08;
      let tFrontElbow = -0.18;
      let tRearElbow = -0.16;
      let tPackBob = 0;
      let tPackTilt = 0;
      let tScaleX = 1;
      let tScaleY = 1;

      if (state === 'idle') {
        const breathe = Math.sin(t * 2.5);
        tBob = breathe * 1.5;
        tTilt = breathe * 0.015;
        tHeadTilt = -breathe * 0.02;
        tFrontArm = 0.08 + breathe * 0.045;
        tRearArm = -0.08 - breathe * 0.035;
        tFrontElbow = -0.2 + breathe * 0.04;
        tRearElbow = -0.16 - breathe * 0.03;
        tPackBob = Math.sin(t * 2.5 - 0.4) * 0.9;
      } else if (state === 'running') {
        const cycle = player.runCycle || 0;
        const stride = Math.sin(cycle);
        const oppStride = Math.sin(cycle + Math.PI);

        tBob = -Math.abs(stride) * (2.6 + 1.8 * speedRatio);
        tTilt = 0.05 + 0.11 * speedRatio;
        tHeadTilt = -0.04 * speedRatio;

        const hipAmp = 0.32 + 0.48 * speedRatio;
        tFrontLeg = stride * hipAmp;
        tRearLeg = oppStride * hipAmp;

        // Bend knee on backward recovery swing, soften on forward plant
        tFrontKnee = (Math.max(0, -Math.cos(cycle)) * 0.85 + 0.12) * speedRatio;
        tRearKnee = (Math.max(0, -Math.cos(cycle + Math.PI)) * 0.85 + 0.12) * speedRatio;

        const armAmp = 0.3 + 0.48 * speedRatio;
        tFrontArm = -stride * armAmp;
        tRearArm = -oppStride * armAmp;
        tFrontElbow = -0.52 - 0.25 * speedRatio + Math.max(0, -stride) * 0.22;
        tRearElbow = -0.48 - 0.25 * speedRatio + Math.max(0, -oppStride) * 0.22;

        tPackBob = Math.sin(cycle * 2 - 0.65) * (1.8 + 1.1 * speedRatio);
        tPackTilt = -0.05 * speedRatio + Math.cos(cycle * 2) * 0.04;
      } else if (state === 'jumping') {
        const riseRatio = Math.min(1, Math.abs(player.vy || 0) / 660);
        const midAirTuck = (anim.doubleJumpPulse || 0) > 0;
        tBob = -1.5;
        tTilt = midAirTuck ? 0.16 : 0.08;
        tHeadTilt = -0.06;
        tFrontLeg = midAirTuck ? -0.64 : -0.48;
        tRearLeg = midAirTuck ? 0.48 : 0.36;
        tFrontKnee = midAirTuck ? 1.02 : 0.78;
        tRearKnee = midAirTuck ? 0.68 : 0.34;
        tFrontArm = -1.18 - riseRatio * 0.22;
        tRearArm = -0.82 - riseRatio * 0.18;
        tFrontElbow = -0.42;
        tRearElbow = -0.36;
        tPackBob = 2.6;
        tPackTilt = -0.1;
      } else if (state === 'falling') {
        const fallRatio = Math.min(1, Math.max(0, (player.vy || 0) / 760));
        tBob = 0.5;
        tTilt = -0.06;
        tHeadTilt = 0.06;
        tFrontLeg = -0.18;
        tRearLeg = 0.25;
        tFrontKnee = 0.3;
        tRearKnee = 0.38;
        tFrontArm = -1.36 - fallRatio * 0.18;
        tRearArm = -1.14 - fallRatio * 0.15;
        tFrontElbow = -0.24;
        tRearElbow = -0.22;
        tPackBob = -2.4 - fallRatio * 1.4;
        tPackTilt = 0.11 + fallRatio * 0.06;
        tScaleX = 1 - fallRatio * 0.05;
        tScaleY = 1 + fallRatio * 0.05;
      }

      // Squash & stretch impulses on first jump, coyote jump, double-jump boost, and landing
      if (events.justDoubleJumped) {
        anim.doubleJumpPulse = 0.34;
        anim.scaleX = 0.82;
        anim.scaleY = 1.19;
        anim.bodyTilt += 0.14;
        anim.backpackBob = Math.min(4.8, anim.backpackBob + 3.2);
        anim.scarfVelY += 110;
      } else if (events.justCoyoteJumped) {
        anim.scaleX = 0.85;
        anim.scaleY = 1.16;
        anim.bodyTilt += 0.08;
        anim.scarfVelY += 45;
      } else if (events.justJumped) {
        anim.scaleX = 0.86;
        anim.scaleY = 1.15;
      } else if (events.justLanded) {
        const impact = Math.max(220, Math.min(920, events.impactSpeed || 340));
        const squash = 0.06 + (impact / 920) * 0.14;
        anim.scaleX = 1 + squash;
        anim.scaleY = 1 - squash * 0.85;
        anim.backpackBob = Math.min(4.5, anim.backpackBob + 2.8);
      }

      const limbLerp = 1 - Math.exp(-17 * dt);
      const bodyLerp = 1 - Math.exp(-14 * dt);
      const packLerp = 1 - Math.exp(-11 * dt);
      const scaleLerp = 1 - Math.exp(-15 * dt);
      const scarfLerp = 1 - Math.exp(-9 * dt);

      anim.bodyBob = this._lerp(anim.bodyBob, tBob, bodyLerp);
      anim.bodyTilt = this._lerp(anim.bodyTilt, tTilt, bodyLerp);
      anim.headTilt = this._lerp(anim.headTilt, tHeadTilt, bodyLerp);

      anim.frontLegAngle = this._lerp(anim.frontLegAngle, tFrontLeg, limbLerp);
      anim.rearLegAngle = this._lerp(anim.rearLegAngle, tRearLeg, limbLerp);
      anim.frontKneeBend = this._lerp(anim.frontKneeBend, tFrontKnee, limbLerp);
      anim.rearKneeBend = this._lerp(anim.rearKneeBend, tRearKnee, limbLerp);

      anim.frontArmAngle = this._lerp(anim.frontArmAngle, tFrontArm, limbLerp);
      anim.rearArmAngle = this._lerp(anim.rearArmAngle, tRearArm, limbLerp);
      anim.frontElbowBend = this._lerp(anim.frontElbowBend, tFrontElbow, limbLerp);
      anim.rearElbowBend = this._lerp(anim.rearElbowBend, tRearElbow, limbLerp);

      anim.backpackBob = this._lerp(anim.backpackBob, tPackBob, packLerp);
      anim.backpackTilt = this._lerp(anim.backpackTilt, tPackTilt, packLerp);

      anim.scaleX = this._lerp(anim.scaleX, tScaleX, scaleLerp);
      anim.scaleY = this._lerp(anim.scaleY, tScaleY, scaleLerp);

      // Scarf lags smoothly behind actual horizontal & vertical velocity
      const localVx = (player.vx || 0) * facing;
      anim.scarfSpeedX = this._lerp(anim.scarfSpeedX, localVx, scarfLerp);
      anim.scarfVelY = this._lerp(anim.scarfVelY, player.vy || 0, scarfLerp);
      anim.scarfWaveTime += dt * (4.6 + speedRatio * 8.4);

      // Crisp but smooth turn-around scale without ever collapsing to zero width
      const turnStep = Math.min(1, 22 * dt);
      anim.facingVisual = this._lerp(anim.facingVisual, facing, turnStep);
      if (Math.abs(anim.facingVisual) < 0.25) {
        anim.facingVisual = facing * 0.25;
      }
    }

    /**
     * Draw the player character in world space.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} player
     */
    render(ctx, player) {
      if (!player.anim) {
        player.anim = this.createAnimState(player.facing);
      }

      const anim = player.anim;
      const centerX = player.x + player.width * 0.5;
      const bottomY = player.y + player.height;
      const t = player.animTime || 0;
      const facing = player.facing >= 0 ? 1 : -1;

      // Ground contact shadow when grounded (scales subtly with squash)
      if (player.isGrounded) {
        ctx.fillStyle = 'rgba(20, 48, 72, 0.28)';
        ctx.beginPath();
        ctx.ellipse(
          centerX,
          bottomY + 1,
          16.5 * anim.scaleX,
          4.4,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      } else if ((anim.doubleJumpPulse || 0) > 0) {
        // Expanding frost boost ring beneath boots on midair double-jump
        const progress = 1 - anim.doubleJumpPulse / 0.34;
        const alpha = Math.max(0, 0.55 * (1 - progress));
        ctx.strokeStyle = `rgba(148, 240, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(
          centerX,
          bottomY + 2 + progress * 10,
          11 + progress * 18,
          4 + progress * 3.5,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }

      ctx.save();
      if (player.hitFlashTimer > 0) {
        const hurtAlpha = Math.min(0.42, player.hitFlashTimer * 1.5);
        ctx.fillStyle = `rgba(255, 86, 102, ${hurtAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(centerX, bottomY - 29, 27, 0, Math.PI * 2);
        ctx.fill();
      }
      if (player.healFlashTimer > 0) {
        const healAlpha = Math.min(0.45, player.healFlashTimer * 1.35);
        ctx.fillStyle = `rgba(88, 242, 174, ${(healAlpha * 0.55).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(centerX, bottomY - 29, 28, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(145, 255, 206, ${healAlpha.toFixed(2)})`;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.arc(centerX, bottomY - 29, 28 + (0.36 - Math.min(0.36, player.healFlashTimer)) * 22, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (player.isWarmthCritical && !player.isDead) {
        const frostPulse = 0.55 + 0.45 * Math.sin((player.animTime || 0) * 7.5);
        ctx.strokeStyle = `rgba(136, 236, 255, ${(0.34 + 0.28 * frostPulse).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(centerX, bottomY - 29, 27 + frostPulse * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (player.inShelter) {
        ctx.globalAlpha = 0.24;
      } else if (player.invulnTimer > 0) {
        ctx.strokeStyle = 'rgba(255, 198, 178, 0.38)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(centerX, bottomY - 29, 25, 0, Math.PI * 2);
        ctx.stroke();
        if (Math.floor(player.invulnTimer * 16) % 2 === 0) {
          ctx.globalAlpha = 0.45;
        }
      }
      ctx.translate(centerX, bottomY + anim.bodyBob);
      ctx.scale(facing * Math.abs(anim.facingVisual) * anim.scaleX, anim.scaleY);
      ctx.rotate(anim.bodyTilt);

      // 1. Dynamic flowing scarf tail behind torso & backpack
      this._drawScarfTail(ctx, anim);

      // 2. Rear arm (behind torso)
      this._drawArm(
        ctx,
        -3,
        -38,
        anim.rearArmAngle,
        anim.rearElbowBend,
        '#9d2c1f',
        '#7e2117',
        '#3c2e2e'
      );

      // 3. Backpack with secondary bounce/tilt
      this._drawBackpack(ctx, anim);

      // 4. Rear articulated leg & snow boot
      this._drawLeg(
        ctx,
        -4,
        -21,
        anim.rearLegAngle,
        anim.rearKneeBend,
        '#1b3145',
        '#142536',
        '#2a2224'
      );

      // 5. Front articulated leg & snow boot
      this._drawLeg(
        ctx,
        4,
        -21,
        anim.frontLegAngle,
        anim.frontKneeBend,
        '#284761',
        '#1f3950',
        '#3b2e30'
      );

      // 6. Layered insulated parka torso + fur hem
      this._drawParka(ctx);

      // 7. Head, fur-trimmed hood, face, goggles & idle breath puff
      this._drawHeadAndHood(ctx, t, anim.headTilt, player.state);

      // 8. Scarf collar wrap
      this._drawScarfCollar(ctx);

      // 9. Front articulated arm & mitten
      this._drawArm(
        ctx,
        2.5,
        -37.5,
        anim.frontArmAngle,
        anim.frontElbowBend,
        '#d1442c',
        '#b33420',
        '#4f3b39'
      );

      ctx.restore();
    }

    _drawBackpack(ctx, anim) {
      ctx.save();
      ctx.translate(-12, -31 + anim.backpackBob);
      ctx.rotate(anim.backpackTilt);

      // Shoulder strap connecting pack to parka
      ctx.strokeStyle = '#3d2f26';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(4, -9);
      ctx.lineTo(10, -10);
      ctx.stroke();

      // Main pack body (offset relative to pivot at -12, -31)
      ctx.fillStyle = '#5c4637';
      this._roundRect(ctx, -7, -11, 12.5, 21.5, 4);
      ctx.fill();

      // Side gear pocket
      ctx.fillStyle = '#4c382b';
      this._roundRect(ctx, -8.5, -2, 4, 10, 2);
      ctx.fill();

      // Pack top lid flap
      ctx.fillStyle = '#7e614c';
      this._roundRect(ctx, -7.5, -11.5, 13, 8.5, 3.5);
      ctx.fill();

      // Rolled sleeping mat strapped on top
      ctx.fillStyle = '#5f91a1';
      ctx.beginPath();
      ctx.ellipse(-2.5, -13.5, 6.8, 4, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d2edf5';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Bedroll straps
      ctx.strokeStyle = '#3d2f26';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-5, -16.5);
      ctx.lineTo(-4, -10);
      ctx.moveTo(0.5, -16);
      ctx.lineTo(1.5, -10);
      ctx.stroke();

      // Brass buckle detail
      ctx.fillStyle = '#ebbf62';
      ctx.fillRect(-1.8, -4.5, 3.2, 3.2);

      ctx.restore();
    }

    _drawLeg(ctx, hipX, hipY, hipAngle, kneeBend, thighColor, shinColor, bootColor) {
      ctx.save();
      ctx.translate(hipX, hipY);
      ctx.rotate(hipAngle);

      // Upper thigh
      ctx.fillStyle = thighColor;
      this._roundRect(ctx, -4.4, -1, 8.8, 11, 3.2);
      ctx.fill();

      // Knee joint -> lower shin & boot
      ctx.translate(0, 9);
      ctx.rotate(Math.max(0, kneeBend));

      // Lower snow pants shin
      ctx.fillStyle = shinColor;
      this._roundRect(ctx, -4, -1, 8, 6, 2.5);
      ctx.fill();

      // Fur boot cuff
      ctx.fillStyle = '#ece3d4';
      this._roundRect(ctx, -4.8, 3.2, 9.6, 3.6, 1.6);
      ctx.fill();

      // Heavy snow boot
      ctx.fillStyle = bootColor;
      this._roundRect(ctx, -4.8, 5.6, 12.2, 6.8, 2.4);
      ctx.fill();

      // Boot toe cap & treaded sole
      ctx.fillStyle = '#181416';
      ctx.fillRect(-4.8, 10.6, 12.2, 2.1);

      ctx.restore();
    }

    _drawParka(ctx) {
      const parkaGrad = ctx.createLinearGradient(-10, -43, 12, -17);
      parkaGrad.addColorStop(0, '#e85e40');
      parkaGrad.addColorStop(0.65, '#c73e28');
      parkaGrad.addColorStop(1, '#9b291c');
      ctx.fillStyle = parkaGrad;

      ctx.beginPath();
      ctx.moveTo(-10.5, -42);
      ctx.lineTo(10.5, -42);
      ctx.quadraticCurveTo(13.5, -29, 12.5, -18.5);
      ctx.lineTo(-12.5, -18.5);
      ctx.quadraticCurveTo(-13.5, -29, -10.5, -42);
      ctx.closePath();
      ctx.fill();

      // Shoulder & chest rim highlight
      ctx.strokeStyle = 'rgba(255, 210, 192, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-7, -40.5);
      ctx.lineTo(8, -40.5);
      ctx.stroke();

      // Storm-flap placket & brass snap buttons
      ctx.strokeStyle = 'rgba(72, 16, 12, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(3.5, -40);
      ctx.lineTo(3.5, -19.5);
      ctx.stroke();

      ctx.fillStyle = '#e5b85b';
      ctx.beginPath();
      ctx.arc(5.5, -34, 1.1, 0, Math.PI * 2);
      ctx.arc(5.5, -28, 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Utility belt
      ctx.fillStyle = '#3b2c25';
      ctx.fillRect(-12, -26, 24, 3);
      ctx.fillStyle = '#e8be63';
      ctx.fillRect(1.5, -26.3, 4.2, 3.6);

      // Fluffy scalloped fur hem trim
      ctx.fillStyle = '#f2eadc';
      this._roundRect(ctx, -13, -21, 26, 4.8, 2.4);
      ctx.fill();
    }

    _drawHeadAndHood(ctx, t, headTilt, state) {
      ctx.save();
      ctx.translate(0, -42);
      ctx.rotate(headTilt);
      ctx.translate(0, 42);

      // Outer parka hood with back fold shadow
      ctx.fillStyle = '#a42b1d';
      ctx.beginPath();
      ctx.arc(-2, -48.5, 11.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#c93c28';
      ctx.beginPath();
      ctx.arc(-0.5, -49.2, 11.2, 0, Math.PI * 2);
      ctx.fill();

      // Layered fur hood halo
      ctx.fillStyle = '#f4ecde';
      ctx.beginPath();
      ctx.arc(2.4, -49, 9.8, -Math.PI * 0.72, Math.PI * 0.72);
      ctx.fill();

      // Warm face
      ctx.fillStyle = '#f3c6a5';
      ctx.beginPath();
      ctx.arc(3.8, -49, 7.2, 0, Math.PI * 2);
      ctx.fill();

      // Subtle nose & rosy cold-air cheek
      ctx.fillStyle = '#e5ad87';
      ctx.beginPath();
      ctx.arc(10.6, -48.3, 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(226, 108, 96, 0.56)';
      ctx.beginPath();
      ctx.ellipse(6.6, -46.3, 2.3, 1.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // Snow goggle strap & side clip
      ctx.fillStyle = '#243a4d';
      ctx.fillRect(-5.5, -52.8, 11.5, 3.3);
      ctx.fillStyle = '#8faec4';
      ctx.fillRect(-2, -53, 2.2, 3.6);

      // Snow goggle frame & gradient cyan lens
      ctx.fillStyle = '#1b2b3a';
      this._roundRect(ctx, 2.4, -54.4, 9.8, 6.5, 2.6);
      ctx.fill();

      const lensGrad = ctx.createLinearGradient(3.6, -53.4, 11.2, -48.8);
      lensGrad.addColorStop(0, '#a3f4ff');
      lensGrad.addColorStop(0.55, '#59d7f7');
      lensGrad.addColorStop(1, '#2695c7');
      ctx.fillStyle = lensGrad;
      this._roundRect(ctx, 3.6, -53.3, 7.6, 4.4, 1.8);
      ctx.fill();

      // Animated specular glint on goggle lens
      const glintAlpha = 0.62 + 0.28 * Math.sin(t * 3.5);
      ctx.fillStyle = `rgba(255, 255, 255, ${glintAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(5.2, -52.8);
      ctx.lineTo(7.7, -52.8);
      ctx.lineTo(6.2, -49.6);
      ctx.lineTo(4.3, -49.6);
      ctx.closePath();
      ctx.fill();

      // Subtle cold-breath puff when idle
      if (state === 'idle') {
        const breathPhase = (t * 0.55) % 1;
        if (breathPhase < 0.65) {
          const p = breathPhase / 0.65;
          const bx = 12 + p * 11;
          const by = -45.5 - p * 6.5;
          const alpha = (1 - p) * 0.42;
          ctx.fillStyle = `rgba(232, 247, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx, by, 2.2 + p * 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    _drawScarfCollar(ctx) {
      const scarfGrad = ctx.createLinearGradient(-9, -43.5, 11, -37);
      scarfGrad.addColorStop(0, '#f5c253');
      scarfGrad.addColorStop(1, '#dc982b');
      ctx.fillStyle = scarfGrad;
      this._roundRect(ctx, -9.2, -43.2, 20.4, 5.8, 2.8);
      ctx.fill();

      ctx.strokeStyle = '#b97b1c';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    _drawScarfTail(ctx, anim) {
      const speedFactor = Math.min(1.1, Math.abs(anim.scarfSpeedX) / 340);
      const dirFactor = anim.scarfSpeedX >= -20 ? 1 : 0.45;
      const tailLen = (13 + speedFactor * 14) * dirFactor;
      const liftY = Math.max(-12, Math.min(11, -anim.scarfVelY * 0.018));
      const waveA = Math.sin(anim.scarfWaveTime) * (2.2 + speedFactor * 3.4);
      const waveB = Math.cos(anim.scarfWaveTime * 1.25) * (2.8 + speedFactor * 4.2);

      const midX = -6 - tailLen * 0.52;
      const midY = -39.5 + liftY * 0.5 + waveA * 0.65;
      const endX = -6 - tailLen;
      const endY = -36 + liftY + waveB;

      const tailGrad = ctx.createLinearGradient(-6, -41, endX, endY);
      tailGrad.addColorStop(0, '#eab03e');
      tailGrad.addColorStop(1, '#d38a24');

      ctx.fillStyle = tailGrad;
      ctx.beginPath();
      ctx.moveTo(-6, -41.5);
      ctx.quadraticCurveTo(midX, midY - 1.5, endX, endY - 2);
      ctx.lineTo(endX + 2.5, endY + 3.2);
      ctx.quadraticCurveTo(midX, midY + 3.5, -6, -36.5);
      ctx.closePath();
      ctx.fill();

      // Woven stripe near scarf tip
      ctx.strokeStyle = '#9e3222';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(endX + 3.5, endY - 1.5);
      ctx.lineTo(endX + 4.8, endY + 2.6);
      ctx.stroke();
    }

    _drawArm(ctx, shoulderX, shoulderY, shoulderAngle, elbowBend, upperColor, lowerColor, mittenColor) {
      ctx.save();
      ctx.translate(shoulderX, shoulderY);
      ctx.rotate(shoulderAngle);

      // Upper sleeve
      ctx.fillStyle = upperColor;
      this._roundRect(ctx, -3.4, -1, 6.8, 8.2, 3);
      ctx.fill();

      // Elbow joint -> forearm + fur cuff + mitten
      ctx.translate(0, 6.5);
      ctx.rotate(elbowBend);

      ctx.fillStyle = lowerColor;
      this._roundRect(ctx, -3.1, -0.5, 6.2, 6.8, 2.6);
      ctx.fill();

      // Fur cuff
      ctx.fillStyle = '#f2eadc';
      this._roundRect(ctx, -3.7, 4.8, 7.4, 3, 1.5);
      ctx.fill();

      // Insulated mitten + thumb
      ctx.fillStyle = mittenColor;
      ctx.beginPath();
      ctx.arc(0, 9.6, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(2.8, 8.6, 1.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _lerp(a, b, t) {
      return a + (b - a) * t;
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
  }

  FrozenExpedition.PlayerRenderer = PlayerRenderer;
})(window);
