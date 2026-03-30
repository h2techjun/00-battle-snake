import { CONFIG } from '../config.js';

export class Food {
  constructor(scene, x, y, type = 'normal', color = null) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.type = type; // 'normal' | 'severed' | 'boost_trail'
    this.radius = CONFIG.FOOD_RADIUS;
    this.baseRadius = CONFIG.FOOD_RADIUS;
    this.alive = true;
    // severed/boost_trail 음식은 생성 직후 짧은 시간 동안 못 먹게
    this.spawnDelay = (type === 'severed' || type === 'boost_trail') ? 0.4 : 0;
    this.pulsePhase = Math.random() * Math.PI * 2;
    this.sparkleAngle = Math.random() * Math.PI * 2;

    // Assign cartoon food type for normal foods
    if (type === 'normal') {
      const types = CONFIG.FOOD_TYPES;
      this.foodType = types[Math.floor(Math.random() * types.length)];
    } else {
      this.foodType = null;
    }

    // Color (used for glow / orb fallback)
    if (color) {
      this.color = color;
    } else if (type === 'boost_trail') {
      this.color = { primary: '#ffffff', glow: '#aaccff' };
      this.baseRadius = CONFIG.FOOD_RADIUS * 0.7;
      this.radius = this.baseRadius;
    } else {
      const palette = CONFIG.FOOD_COLORS;
      this.color = palette[Math.floor(Math.random() * palette.length)];
    }

    // Graphics for glow halo (under sprite)
    this.glowGfx = scene.add.graphics().setDepth(5);

    // Image sprite for cartoon foods
    if (type === 'normal' && this.foodType && scene.textures.exists(this.foodType)) {
      this.sprite = scene.add.image(x, y, this.foodType);
      this.sprite.setDisplaySize(this.baseRadius * 5.0, this.baseRadius * 5.0);
      this.sprite.setDepth(6);
    } else {
      this.sprite = null;
    }
  }

  update(dt) {
    if (this.spawnDelay > 0) this.spawnDelay -= dt;
    this.pulsePhase += CONFIG.FOOD_PULSE_SPEED * dt;
    this.sparkleAngle += dt * 2.5;
    this.radius = this.baseRadius + Math.sin(this.pulsePhase) * (this.baseRadius * 0.12);

    // Pulse sprite scale
    if (this.sprite && this.sprite.active) {
      const scale = (this.radius / this.baseRadius);
      const base = this.baseRadius * 5.0;
      this.sprite.setDisplaySize(base * scale, base * scale);
      // Gentle bob rotation
      this.sprite.setRotation(Math.sin(this.pulsePhase * 0.5) * 0.12);
    }
  }

  render() {
    if (!this.alive) return;

    const r = this.radius;
    const x = this.x;
    const y = this.y;

    const gfx = this.glowGfx;
    gfx.clear();

    const hex = this.color.primary.replace('#', '');
    const glowHex = this.color.glow.replace('#', '');
    const core = parseInt(hex, 16);
    const glow = parseInt(glowHex, 16);

    if (this.sprite) {
      // Glow halo beneath sprite (smaller ratio so sprite is dominant)
      gfx.fillStyle(glow, 0.07);
      gfx.fillCircle(x, y, r * 3.8);
      gfx.fillStyle(glow, 0.16);
      gfx.fillCircle(x, y, r * 2.2);

      // Orbiting sparkle dots
      const sparkleR = r * 1.9;
      const dotR = r * 0.16;
      for (let i = 0; i < 3; i++) {
        const angle = this.sparkleAngle + (i * Math.PI * 2) / 3;
        const sx = x + Math.cos(angle) * sparkleR;
        const sy = y + Math.sin(angle) * sparkleR;
        const alpha = 0.5 + 0.4 * Math.sin(this.pulsePhase + i * 1.2);
        gfx.fillStyle(0xffffff, alpha);
        gfx.fillCircle(sx, sy, dotR);
      }
    } else {
      // Fallback orb for severed / boost_trail
      gfx.fillStyle(glow, 0.05);
      gfx.fillCircle(x, y, r * 5.5);
      gfx.fillStyle(glow, 0.12);
      gfx.fillCircle(x, y, r * 3.0);
      gfx.fillStyle(glow, 0.22);
      gfx.fillCircle(x, y, r * 1.8);
      gfx.fillStyle(core, 0.92);
      gfx.fillCircle(x, y, r);
      gfx.fillStyle(0xffffff, 0.85);
      gfx.fillCircle(x - r * 0.22, y - r * 0.25, r * 0.32);

      if (this.type !== 'boost_trail') {
        const sparkleR = r * 1.7;
        const dotR = r * 0.18;
        for (let i = 0; i < 3; i++) {
          const angle = this.sparkleAngle + (i * Math.PI * 2) / 3;
          const sx = x + Math.cos(angle) * sparkleR;
          const sy = y + Math.sin(angle) * sparkleR;
          const alpha = 0.5 + 0.4 * Math.sin(this.pulsePhase + i * 1.2);
          gfx.fillStyle(0xffffff, alpha);
          gfx.fillCircle(sx, sy, dotR);
        }
      }
    }
  }

  // Called when food position changes (for severed foods)
  setPosition(x, y) {
    this.x = x;
    this.y = y;
    if (this.sprite) {
      this.sprite.setPosition(x, y);
    }
  }

  destroy() {
    this.alive = false;
    this.glowGfx.destroy();
    if (this.sprite) {
      this.sprite.destroy();
      this.sprite = null;
    }
  }
}
