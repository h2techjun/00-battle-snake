import { CONFIG } from '../config.js';

export class ParticleEffects {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
  }

  /**
   * Emit particles at a position
   */
  emit(x, y, count, config = {}) {
    const {
      color = 0xffffff,
      speedMin = 50,
      speedMax = 200,
      lifeMin = 0.2,
      lifeMax = 0.6,
      sizeMin = 1,
      sizeMax = 4,
      angleMin = 0,
      angleMax = Math.PI * 2,
      gravity = 0,
    } = config;

    for (let i = 0; i < count; i++) {
      const angle = angleMin + Math.random() * (angleMax - angleMin);
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      const size = sizeMin + Math.random() * (sizeMax - sizeMin);

      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size,
        color,
        alpha: 1,
        gravity,
      });
    }

    // Cap particle count
    if (this.particles.length > CONFIG.PARTICLE_POOL_SIZE) {
      this.particles.splice(0, this.particles.length - CONFIG.PARTICLE_POOL_SIZE);
    }
  }

  /**
   * Sword slash spark effect
   */
  swordSpark(x, y, dirX, dirY, color = 0xffff88) {
    const perpAngle = Math.atan2(dirY, dirX);
    this.emit(x, y, 15, {
      color,
      speedMin: 100,
      speedMax: 300,
      lifeMin: 0.1,
      lifeMax: 0.3,
      sizeMin: 1,
      sizeMax: 3,
      angleMin: perpAngle - 0.8,
      angleMax: perpAngle + 0.8,
    });
  }

  /**
   * Death explosion effect
   */
  deathExplosion(x, y, color) {
    const colorHex = Phaser.Display.Color.HexStringToColor(color).color;
    this.emit(x, y, 40, {
      color: colorHex,
      speedMin: 50,
      speedMax: 350,
      lifeMin: 0.3,
      lifeMax: 0.8,
      sizeMin: 2,
      sizeMax: 6,
    });
    // White core burst
    this.emit(x, y, 15, {
      color: 0xffffff,
      speedMin: 100,
      speedMax: 200,
      lifeMin: 0.1,
      lifeMax: 0.3,
      sizeMin: 1,
      sizeMax: 3,
    });
  }

  /**
   * Shield deflect sparkle
   */
  shieldDeflect(x, y) {
    this.emit(x, y, 20, {
      color: 0x4488ff,
      speedMin: 80,
      speedMax: 250,
      lifeMin: 0.2,
      lifeMax: 0.5,
      sizeMin: 1,
      sizeMax: 4,
    });
  }

  /**
   * Food collect burst
   */
  foodCollect(x, y, color = 0xffcc00) {
    this.emit(x, y, 8, {
      color,
      speedMin: 30,
      speedMax: 120,
      lifeMin: 0.2,
      lifeMax: 0.4,
      sizeMin: 1,
      sizeMax: 3,
    });
  }

  /**
   * Body cut sparks
   */
  bodyCut(x, y, color) {
    const colorHex = Phaser.Display.Color.HexStringToColor(color).color;
    this.emit(x, y, 25, {
      color: colorHex,
      speedMin: 60,
      speedMax: 200,
      lifeMin: 0.2,
      lifeMax: 0.5,
      sizeMin: 2,
      sizeMax: 5,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
      p.alpha = Math.max(0, p.life / p.maxLife);

      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  render(graphics) {
    for (const p of this.particles) {
      graphics.fillStyle(p.color, p.alpha);
      graphics.fillCircle(p.x, p.y, p.size * p.alpha);
    }
  }
}
