import { CONFIG } from '../config.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    // Load food SVG sprites
    const foods = CONFIG.FOOD_TYPES;
    for (const type of foods) {
      this.load.svg(type, `assets/food/${type}.svg`, { width: 64, height: 64 });
    }
    // Snake head sprite (grayscale, tinted at runtime)
    this.load.svg('snake_head', 'assets/snake/head.svg', { width: 128, height: 128 });
  }

  create() {
    console.log('[BootScene] create called');
    try {
      const gfx = this.make.graphics({ add: false });
      gfx.fillStyle(0xffffff, 1);
      gfx.fillCircle(4, 4, 4);
      gfx.generateTexture('particle', 8, 8);
      gfx.destroy();
      console.log('[BootScene] textures created');
    } catch (e) {
      console.error('[BootScene] texture error:', e);
    }

    console.log('[BootScene] starting LoginScene');
    this.scene.start('LoginScene');
  }
}
