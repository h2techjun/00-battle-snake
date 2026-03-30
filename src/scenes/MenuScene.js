import { CONFIG } from '../config.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create() {
    const W = CONFIG.GAME_WIDTH;
    const H = CONFIG.GAME_HEIGHT;
    const cx = W / 2;
    const cy = H / 2;

    this._t = 0;
    this._orbs = [];
    this._snakePts = [];

    // ── BACKGROUND ─────────────────────────────────────────
    // Deep dark gradient (darker in corners)
    this.bgGfx = this.add.graphics().setDepth(0);

    // ── ANIMATED BACKGROUND ELEMENTS ───────────────────────
    this.bgEffectsGfx = this.add.graphics().setDepth(1);

    // ── ANIMATED BACKGROUND SNAKE ──────────────────────────
    this.snakeGfx = this.add.graphics().setDepth(2);
    this._initBackgroundSnake(W, H);

    // ── FLOATING ORBS ──────────────────────────────────────
    this._initOrbs(W, H);

    // ── TITLE ──────────────────────────────────────────────
    this._buildTitle(cx, cy);

    // ── BUTTONS ────────────────────────────────────────────
    this._buildButtons(cx, cy, W, H);

    // ── BOTTOM BAR ─────────────────────────────────────────
    this._buildBottomBar(cx, H);

    // ── START ANIMATION LOOP ───────────────────────────────
    this.gfxOverlay = this.add.graphics().setDepth(50);
  }

  _initOrbs(W, H) {
    const palette = CONFIG.FOOD_COLORS;
    for (let i = 0; i < 30; i++) {
      const col = palette[i % palette.length];
      this._orbs.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 4 + Math.random() * 8,
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.5) * 18,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2,
        color: parseInt(col.primary.replace('#', ''), 16),
        glow: parseInt(col.glow.replace('#', ''), 16),
      });
    }
  }

  _initBackgroundSnake(W, H) {
    // Initialize two background snake paths
    this._bgSnakes = [
      { pts: [], phase: 0, amp: 80, freq: 0.018, speed: 0.6,  y: H * 0.25, color: 0x00f5ff, alpha: 0.12 },
      { pts: [], phase: 2.1, amp: 60, freq: 0.022, speed: 0.4, y: H * 0.75, color: 0xff00cc, alpha: 0.10 },
    ];
    for (const sn of this._bgSnakes) {
      for (let x = -80; x <= W + 80; x += 14) {
        sn.pts.push({ x, y: sn.y });
      }
    }
  }

  _buildTitle(cx, cy) {
    // Subtitle badge
    this.add.text(cx, cy - 200, '⚔  SWORD & SHIELD  ⚔', {
      fontFamily: 'monospace',
      fontSize: '18px',
      color: '#ff00cc',
      letterSpacing: 4,
    }).setOrigin(0.5).setDepth(10);

    // Main glowing title
    // Shadow / bloom layers
    for (let i = 4; i >= 1; i--) {
      this.add.text(cx, cy - 140, 'BATTLE SNAKE', {
        fontFamily: 'monospace',
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#004455',
        stroke: '#004455',
        strokeThickness: i * 8,
      }).setOrigin(0.5).setAlpha(0.15).setDepth(8);
    }

    // Title text (animated)
    this.titleText = this.add.text(cx, cy - 140, 'BATTLE SNAKE', {
      fontFamily: 'monospace',
      fontSize: '72px',
      fontStyle: 'bold',
      color: '#00f5ff',
      stroke: '#005566',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(10);

    this.tweens.add({
      targets: this.titleText,
      alpha: { from: 0.85, to: 1 },
      y: { from: cy - 145, to: cy - 135 },
      duration: 2200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Title glow underline
    this.titleUnderline = this.add.graphics().setDepth(9);
  }

  _buildButtons(cx, cy, W, H) {
    const btnData = [
      { y: cy + 20,  label: 'SOLO MODE',    color: '#00f5ff', hoverColor: '#ffffff', key: 'solo'  },
      { y: cy + 100, label: 'MULTIPLAYER',  color: '#ff00cc', hoverColor: '#ffffff', key: 'multi' },
    ];

    this.btnGfx = this.add.graphics().setDepth(10);
    this._buttons = [];

    for (const bd of btnData) {
      const btnW = 300;
      const btnH = 56;
      const bx = cx - btnW / 2;
      const by = bd.y - btnH / 2;

      // Button background graphics (drawn in update for animation)
      const btnInfo = { ...bd, btnW, btnH, bx, by, hovered: false };
      this._buttons.push(btnInfo);

      // Hit area
      const zone = this.add.zone(cx, bd.y, btnW, btnH)
        .setInteractive({ useHandCursor: true })
        .setDepth(20);

      zone.on('pointerover', () => { btnInfo.hovered = true; });
      zone.on('pointerout', () => { btnInfo.hovered = false; });
      zone.on('pointerdown', () => this._onButtonClick(bd.key));

      // Button text
      const col = parseInt(bd.color.replace('#', ''), 16);
      const txt = this.add.text(cx, bd.y, `[ ${bd.label} ]`, {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: bd.color,
      }).setOrigin(0.5).setDepth(21);
      btnInfo.textObj = txt;
    }

    // Controls hint
    this.add.text(cx, cy + 195, 'WASD · Move       SPACE · Boost       J · Sword       K · Shield', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#334466',
    }).setOrigin(0.5).setDepth(10);

    this.add.text(cx, cy + 218, 'Mobile: Joystick · Sword · Shield · Boost buttons', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#2a3550',
    }).setOrigin(0.5).setDepth(10);
  }

  _buildBottomBar(cx, H) {
    // Version
    this.add.text(CONFIG.GAME_WIDTH - 12, H - 12, 'v1.0', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#1a2233',
    }).setOrigin(1, 1).setDepth(10);
  }

  _onButtonClick(key) {
    const nickname = this.game.playerNickname || 'Player';
    if (key === 'solo') {
      this.scene.start('GameScene', { mode: 'solo', nickname });
    } else {
      this.scene.start('LobbyScene', { nickname });
    }
  }

  update(time, delta) {
    const dt = delta / 1000;
    this._t += dt;
    const t = this._t;

    const W = CONFIG.GAME_WIDTH;
    const H = CONFIG.GAME_HEIGHT;
    const cx = W / 2;

    const bgGfx = this.bgGfx;
    bgGfx.clear();

    // Background fill
    bgGfx.fillStyle(0x060612, 1);
    bgGfx.fillRect(0, 0, W, H);

    // Subtle center vignette glow
    bgGfx.fillStyle(0x001133, 0.5);
    bgGfx.fillCircle(cx, H / 2, W * 0.5);
    bgGfx.fillStyle(0x000822, 0.4);
    bgGfx.fillCircle(cx, H / 2, W * 0.32);

    // Animated background effects
    const efx = this.bgEffectsGfx;
    efx.clear();

    // ── BG SNAKE PATHS ───────────────────────────────────
    const sgfx = this.snakeGfx;
    sgfx.clear();
    for (const sn of this._bgSnakes) {
      sn.phase += dt * sn.speed;
      const pts = sn.pts;
      for (let i = 0; i < pts.length; i++) {
        pts[i].y = sn.y + Math.sin(pts[i].x * sn.freq + sn.phase) * sn.amp;
      }

      // Draw 3-pass glow
      sgfx.lineStyle(28, sn.color, sn.alpha * 0.25);
      this._drawPts(sgfx, pts);
      sgfx.lineStyle(16, sn.color, sn.alpha * 0.5);
      this._drawPts(sgfx, pts);
      sgfx.lineStyle(8, sn.color, sn.alpha);
      this._drawPts(sgfx, pts);

      // Moving head dot
      const headIdx = Math.floor((t * sn.speed * 40) % pts.length);
      const hp = pts[Phaser.Math.Clamp(headIdx, 0, pts.length - 1)];
      sgfx.fillStyle(sn.color, 0.6);
      sgfx.fillCircle(hp.x, hp.y, 12);
      sgfx.fillStyle(0xffffff, 0.4);
      sgfx.fillCircle(hp.x, hp.y, 5);
    }

    // ── FLOATING ORBS ────────────────────────────────────
    for (const orb of this._orbs) {
      orb.phase += dt * orb.speed;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      // Wrap around
      if (orb.x < -20) orb.x = W + 20;
      if (orb.x > W + 20) orb.x = -20;
      if (orb.y < -20) orb.y = H + 20;
      if (orb.y > H + 20) orb.y = -20;

      const pr = orb.r + Math.sin(orb.phase) * orb.r * 0.2;
      efx.fillStyle(orb.glow, 0.08);
      efx.fillCircle(orb.x, orb.y, pr * 3.5);
      efx.fillStyle(orb.glow, 0.15);
      efx.fillCircle(orb.x, orb.y, pr * 2);
      efx.fillStyle(orb.color, 0.7);
      efx.fillCircle(orb.x, orb.y, pr);
      efx.fillStyle(0xffffff, 0.6);
      efx.fillCircle(orb.x - pr * 0.2, orb.y - pr * 0.25, pr * 0.28);
    }

    // ── TITLE UNDERLINE PULSE ─────────────────────────────
    const uw = 300 + Math.sin(t * 2) * 30;
    this.titleUnderline.clear();
    this.titleUnderline.lineStyle(2, 0x00f5ff, 0.35 + Math.sin(t * 2) * 0.15);
    this.titleUnderline.lineBetween(cx - uw / 2, CONFIG.GAME_HEIGHT / 2 - 100,
                                    cx + uw / 2, CONFIG.GAME_HEIGHT / 2 - 100);

    // ── TITLE COLOR SHIFT ─────────────────────────────────
    const hue = (t * 30) % 360;
    const col = Phaser.Display.Color.HSLToColor(hue / 360, 1, 0.65).color32;
    // Subtle shimmer on title
    this.titleText.setTint(0xaaffff, 0x00f5ff, 0x88eeff, 0x00ddff);

    // ── BUTTON GLOW ──────────────────────────────────────
    this.btnGfx.clear();
    for (const btn of this._buttons) {
      const pulse = 0.5 + Math.sin(t * 3 + (btn.y * 0.01)) * 0.3;
      const col = parseInt(btn.color.replace('#', ''), 16);
      const alpha = btn.hovered ? 0.18 : 0.07 + pulse * 0.04;

      // Button bg glow
      this.btnGfx.fillStyle(col, alpha);
      this.btnGfx.fillRoundedRect(btn.bx - 6, btn.by - 4, btn.btnW + 12, btn.btnH + 8, 8);

      // Button border
      this.btnGfx.lineStyle(1.5, col, btn.hovered ? 0.9 : 0.35 + pulse * 0.2);
      this.btnGfx.strokeRoundedRect(btn.bx, btn.by, btn.btnW, btn.btnH, 6);

      // Scale text on hover
      const scale = btn.hovered ? 1.06 : 1.0;
      btn.textObj.setScale(scale);
      btn.textObj.setColor(btn.hovered ? btn.hoverColor : btn.color);
    }
  }

  _drawPts(gfx, pts) {
    if (pts.length < 2) return;
    gfx.beginPath();
    gfx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      gfx.lineTo(pts[i].x, pts[i].y);
    }
    gfx.strokePath();
  }
}
