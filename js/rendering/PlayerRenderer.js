/**
 * Original 2D illustrated Arctic Adventurer renderer.
 * Draws layered parka, fur trim, backpack, articulated limbs, goggles, and dynamic scarf
 * across Idle, Running, Jumping, and Falling states.
 */
(function (global) {
  'use strict';

  const FrozenExpedition = (global.FrozenExpedition = global.FrozenExpedition || {});

  class PlayerRenderer {
    /**
     * Draw the player character in world space.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} player
     */
    render(ctx, player) {
      const centerX = player.x + player.width * 0.5;
      const bottomY = player.y + player.height;
      const state = player.state;
      const t = player.animTime;

      let bodyBob = 0;
      let bodyTilt = 0;
      let legSwing = 0;
      let armSwing = 0;
      let rearKneeTuck = 0;
      let frontKneeTuck = 0;
      let armsLift = 0;

      if (state === 'idle') {
        bodyBob = Math.sin(t * 2.8) * 1.4;
        armSwing = Math.sin(t * 2.8) * 0.06;
      } else if (state === 'running') {
        const cycle = player.runCycle;
        bodyBob = Math.abs(Math.sin(cycle)) * -3.2;
        bodyTilt = 0.11;
        legSwing = Math.sin(cycle) * 0.72;
        armSwing = -Math.sin(cycle) * 0.65;
      } else if (state === 'jumping') {
        bodyTilt = 0.06;
        legSwing = 0.34;
        rearKneeTuck = 5;
        armsLift = -0.85;
      } else if (state === 'falling') {
        bodyTilt = -0.05;
        legSwing = -0.22;
        frontKneeTuck = 2;
        armsLift = -1.25;
      }

      // Ground contact shadow when grounded
      if (player.isGrounded) {
        ctx.fillStyle = 'rgba(20, 48, 72, 0.28)';
        ctx.beginPath();
        ctx.ellipse(centerX, bottomY + 1, 16, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(centerX, bottomY + bodyBob);
      ctx.scale(player.facing, 1);
      ctx.rotate(bodyTilt);

      // Dynamic trailing scarf behind body
      this._drawScarfTail(ctx, player, t);

      // Rear arm (behind torso)
      this._drawArm(ctx, -3, -38, armSwing * -0.9 + armsLift * 0.75, '#9d2c1f', '#3c2e2e');

      // Backpack with rolled bedroll
      this._drawBackpack(ctx);

      // Rear leg & boot
      this._drawLeg(ctx, -4, -20, -legSwing, rearKneeTuck, '#1d3448', '#2a2224');

      // Front leg & boot
      this._drawLeg(ctx, 4, -20, legSwing, frontKneeTuck, '#284761', '#382c2e');

      // Insulated parka torso + fur trim
      this._drawParka(ctx);

      // Head, fur-trimmed hood, face & goggles
      this._drawHeadAndHood(ctx, t);

      // Scarf collar wrap
      this._drawScarfCollar(ctx);

      // Front arm & mitten
      this._drawArm(ctx, 2, -37, armSwing + armsLift, '#c9412b', '#4d3a38');

      ctx.restore();
    }

    _drawBackpack(ctx) {
      // Main pack body
      ctx.fillStyle = '#5c4738';
      this._roundRect(ctx, -18, -42, 11, 21, 4);
      ctx.fill();

      // Pack highlight flap
      ctx.fillStyle = '#7b5f4a';
      this._roundRect(ctx, -18, -42, 11, 8, 3);
      ctx.fill();

      // Rolled sleeping mat strapped on top
      ctx.fillStyle = '#5f8d9c';
      ctx.beginPath();
      ctx.ellipse(-14, -44, 6.5, 4, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d2edf5';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Brass buckle detail
      ctx.fillStyle = '#e5b85b';
      ctx.fillRect(-13, -35, 3, 3);
    }

    _drawLeg(ctx, hipX, hipY, angle, kneeLift, pantColor, bootColor) {
      ctx.save();
      ctx.translate(hipX, hipY);
      ctx.rotate(angle);

      // Snow pants leg
      ctx.fillStyle = pantColor;
      this._roundRect(ctx, -4.5, 0, 9, 13 - kneeLift * 0.4, 3);
      ctx.fill();

      // Fur boot cuff
      ctx.fillStyle = '#e8dfd0';
      this._roundRect(ctx, -5, 10 - kneeLift * 0.4, 10, 3.5, 1.5);
      ctx.fill();

      // Heavy snow boot
      ctx.fillStyle = bootColor;
      this._roundRect(ctx, -5, 12.5 - kneeLift * 0.4, 12, 7.5, 2.5);
      ctx.fill();

      // Boot sole highlight
      ctx.fillStyle = '#181416';
      ctx.fillRect(-5, 18.2 - kneeLift * 0.4, 12, 2);

      ctx.restore();
    }

    _drawParka(ctx) {
      // Parka body
      const parkaGrad = ctx.createLinearGradient(-10, -43, 12, -17);
      parkaGrad.addColorStop(0, '#e3573b');
      parkaGrad.addColorStop(1, '#a93021');
      ctx.fillStyle = parkaGrad;

      ctx.beginPath();
      ctx.moveTo(-10, -42);
      ctx.lineTo(10, -42);
      ctx.quadraticCurveTo(13, -29, 12, -19);
      ctx.lineTo(-12, -19);
      ctx.quadraticCurveTo(-13, -29, -10, -42);
      ctx.closePath();
      ctx.fill();

      // Central zipper placket
      ctx.strokeStyle = 'rgba(72, 16, 12, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(3, -40);
      ctx.lineTo(3, -20);
      ctx.stroke();

      // Fur hem trim
      ctx.fillStyle = '#efe6d5';
      this._roundRect(ctx, -12.5, -21, 25, 4.5, 2.2);
      ctx.fill();
    }

    _drawHeadAndHood(ctx, t) {
      // Outer parka hood
      ctx.fillStyle = '#b93726';
      ctx.beginPath();
      ctx.arc(-1, -49, 11.5, 0, Math.PI * 2);
      ctx.fill();

      // Fur hood rim
      ctx.fillStyle = '#f2eadc';
      ctx.beginPath();
      ctx.arc(2.2, -49, 9.6, -Math.PI * 0.68, Math.PI * 0.68);
      ctx.fill();

      // Warm face
      ctx.fillStyle = '#f3c6a5';
      ctx.beginPath();
      ctx.arc(3.5, -49, 7.2, 0, Math.PI * 2);
      ctx.fill();

      // Rosy cheek
      ctx.fillStyle = 'rgba(226, 108, 96, 0.52)';
      ctx.beginPath();
      ctx.ellipse(6.5, -46.5, 2.2, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Snow goggle strap
      ctx.fillStyle = '#243a4d';
      ctx.fillRect(-5, -52.5, 11, 3.2);

      // Snow goggle frame & cyan lens
      ctx.fillStyle = '#1d2d3d';
      this._roundRect(ctx, 2.5, -54, 9.5, 6.2, 2.5);
      ctx.fill();

      ctx.fillStyle = '#6fe6ff';
      this._roundRect(ctx, 3.7, -53, 7.4, 4.2, 1.8);
      ctx.fill();

      // Glint on goggle lens
      const glintAlpha = 0.65 + 0.25 * Math.sin(t * 3.5);
      ctx.fillStyle = `rgba(255, 255, 255, ${glintAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(5, -52.5);
      ctx.lineTo(7.5, -52.5);
      ctx.lineTo(6, -49.5);
      ctx.lineTo(4.2, -49.5);
      ctx.closePath();
      ctx.fill();
    }

    _drawScarfCollar(ctx) {
      ctx.fillStyle = '#f2b949';
      this._roundRect(ctx, -9, -43, 20, 5.5, 2.6);
      ctx.fill();

      ctx.strokeStyle = '#c48622';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    _drawScarfTail(ctx, player, t) {
      const speedFactor = Math.min(1, Math.abs(player.vx) / 340);
      const liftY = Math.max(-10, Math.min(10, -player.vy * 0.015));
      const flutter = Math.sin(t * (6 + speedFactor * 9)) * (2.5 + speedFactor * 3.5);
      const tailLen = 13 + speedFactor * 10;

      ctx.fillStyle = '#eab03e';
      ctx.beginPath();
      ctx.moveTo(-6, -41);
      ctx.quadraticCurveTo(
        -6 - tailLen * 0.55,
        -40 + liftY * 0.5 + flutter * 0.5,
        -6 - tailLen,
        -37 + liftY + flutter
      );
      ctx.lineTo(-6 - tailLen + 2, -32 + liftY + flutter);
      ctx.quadraticCurveTo(
        -6 - tailLen * 0.5,
        -35 + liftY * 0.5 + flutter * 0.4,
        -6,
        -37
      );
      ctx.closePath();
      ctx.fill();
    }

    _drawArm(ctx, shoulderX, shoulderY, angle, sleeveColor, mittenColor) {
      ctx.save();
      ctx.translate(shoulderX, shoulderY);
      ctx.rotate(angle);

      // Sleeve
      ctx.fillStyle = sleeveColor;
      this._roundRect(ctx, -3.5, 0, 7, 13, 3.2);
      ctx.fill();

      // Fur cuff
      ctx.fillStyle = '#efe6d5';
      this._roundRect(ctx, -3.8, 10.5, 7.6, 3, 1.5);
      ctx.fill();

      // Insulated mitten
      ctx.fillStyle = mittenColor;
      ctx.beginPath();
      ctx.arc(0, 15.5, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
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
