import { CONFIG } from '../config.js';
import { SocialManager } from '../network/SocialManager.js';

export class LoginScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LoginScene' });
  }

  create() {
    const cx = CONFIG.GAME_WIDTH / 2;
    const cy = CONFIG.GAME_HEIGHT / 2;

    this.drawGrid();

    // Title
    this.add.text(cx, 120, 'BATTLE SNAKE', {
      fontFamily: 'monospace', fontSize: '48px', fontStyle: 'bold', color: '#00ffff',
    }).setOrigin(0.5);

    this.add.text(cx, 170, 'Sign in to save progress and play with friends', {
      fontFamily: 'monospace', fontSize: '14px', color: '#888888',
    }).setOrigin(0.5);

    // Social manager
    this.social = new SocialManager();
    const firebaseAvailable = this.social.init();

    // Nickname input
    this.add.text(cx, 250, 'NICKNAME:', {
      fontFamily: 'monospace', fontSize: '16px', color: '#aaaaaa',
    }).setOrigin(0.5);

    this.nicknameText = 'Player';
    this.nicknameDisplay = this.add.text(cx, 285, '[ Player ]', {
      fontFamily: 'monospace', fontSize: '24px', fontStyle: 'bold', color: '#00ffff',
    }).setOrigin(0.5).setInteractive();

    // Keyboard input for nickname
    this.nicknameEditing = false;
    this.nicknameDisplay.on('pointerdown', () => {
      this.nicknameEditing = true;
      this.nicknameText = '';
      this.nicknameDisplay.setColor('#ffff00');
      this.nicknameDisplay.setText('[ _ ]');
    });

    this.input.keyboard.on('keydown', (event) => {
      if (!this.nicknameEditing) return;

      if (event.key === 'Enter') {
        this.nicknameEditing = false;
        if (this.nicknameText.length === 0) this.nicknameText = 'Player';
        this.nicknameDisplay.setColor('#00ffff');
        this.nicknameDisplay.setText(`[ ${this.nicknameText} ]`);
      } else if (event.key === 'Backspace') {
        this.nicknameText = this.nicknameText.slice(0, -1);
        this.nicknameDisplay.setText(`[ ${this.nicknameText || '_'} ]`);
      } else if (event.key.length === 1 && this.nicknameText.length < 12) {
        this.nicknameText += event.key;
        this.nicknameDisplay.setText(`[ ${this.nicknameText} ]`);
      }
    });

    // Sign in buttons
    if (firebaseAvailable) {
      this.createButton(cx, 380, 'SIGN IN WITH GOOGLE', '#4285f4', async () => {
        this.statusText.setText('Signing in...');
        const user = await this.social.signInWithGoogle();
        if (user) {
          this.goToMenu();
        } else {
          this.statusText.setText('Sign in failed').setColor('#ff3333');
        }
      });
    }

    this.createButton(cx, 440, 'PLAY AS GUEST', '#00ff66', async () => {
      await this.social.signInAsGuest(this.nicknameText);
      this.goToMenu();
    });

    this.createButton(cx, 500, 'SKIP (OFFLINE)', '#888888', () => {
      this.goToMenu();
    });

    // Status text
    this.statusText = this.add.text(cx, 560, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#888888',
    }).setOrigin(0.5);

    // Check if already logged in
    if (this.social.isLoggedIn()) {
      this.statusText.setText(`Already signed in as ${this.social.getNickname()}`);
      this.time.delayedCall(1000, () => this.goToMenu());
    }
  }

  goToMenu() {
    // Store social manager globally for other scenes
    this.game.social = this.social;
    this.game.playerNickname = this.social.getNickname() || this.nicknameText || 'Player';

    this.scene.start('MenuScene');
  }

  drawGrid() {
    const gfx = this.add.graphics();
    gfx.lineStyle(1, 0x6666ff, 0.03);
    for (let x = 0; x < CONFIG.GAME_WIDTH; x += CONFIG.GRID_SIZE) {
      gfx.lineBetween(x, 0, x, CONFIG.GAME_HEIGHT);
    }
    for (let y = 0; y < CONFIG.GAME_HEIGHT; y += CONFIG.GRID_SIZE) {
      gfx.lineBetween(0, y, CONFIG.GAME_WIDTH, y);
    }
  }

  createButton(x, y, text, color, callback) {
    const btn = this.add.text(x, y, `[ ${text} ]`, {
      fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    btn.on('pointerover', () => { btn.setScale(1.05); btn.setColor('#ffffff'); });
    btn.on('pointerout', () => { btn.setScale(1.0); btn.setColor(color); });
    btn.on('pointerdown', callback);
    return btn;
  }
}
