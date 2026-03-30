import { CONFIG } from '../config.js';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameOverScene' });
  }

  init(data) {
    this.winner = data.winner || null;
    this.scores = data.scores || [];
    this.gameMode = data.mode || 'solo';
  }

  create() {
    const cx = CONFIG.GAME_WIDTH / 2;
    const cy = CONFIG.GAME_HEIGHT / 2;

    // Update Firebase stats (non-blocking)
    this._updateStats();


    // Dimmed background
    this.add.rectangle(cx, cy, CONFIG.GAME_WIDTH, CONFIG.GAME_HEIGHT, 0x000000, 0.7);

    // Game Over title
    const title = this.add.text(cx, 120, 'GAME OVER', {
      fontFamily: 'monospace',
      fontSize: '56px',
      fontStyle: 'bold',
      color: '#ff3333',
      stroke: '#440000',
      strokeThickness: 4,
    }).setOrigin(0.5);

    // Winner announcement
    if (this.winner) {
      const winColor = this.winner.color || '#00ffff';
      this.add.text(cx, 200, `${this.winner.name} WINS!`, {
        fontFamily: 'monospace',
        fontSize: '36px',
        fontStyle: 'bold',
        color: winColor,
      }).setOrigin(0.5);
    }

    // Scores — top 8 only, compact layout
    if (this.scores.length > 0) {
      this.add.text(cx, 220, '[ SCOREBOARD ]', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#888888',
      }).setOrigin(0.5);

      const topScores = [...this.scores].sort((a, b) => b.score - a.score).slice(0, 8);
      topScores.forEach((entry, i) => {
        const medal = i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
        this.add.text(cx, 250 + i * 24, `${medal} ${entry.name}: ${entry.score} kills`, {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: entry.color || '#aaaaaa',
        }).setOrigin(0.5);
      });
    }

    // Buttons always fixed near bottom
    this.createButton(cx, cy + 160, 'PLAY AGAIN', '#00ffff', () => {
      this.scene.start('GameScene', { mode: this.gameMode });
    });

    this.createButton(cx, cy + 220, 'MAIN MENU', '#ff00ff', () => {
      this.scene.start('MenuScene');
    });

    // Pulse animation on title
    this.tweens.add({
      targets: title,
      scaleX: { from: 1, to: 1.05 },
      scaleY: { from: 1, to: 1.05 },
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  _updateStats() {
    const social = this.game.social;
    if (!social || !social.isLoggedIn() || social.isGuest()) return;

    const nickname = social.getNickname();
    const myScore = this.scores.find(s => s.name === nickname);
    const won = this.winner && this.winner.name === nickname;
    const kills = myScore ? myScore.score : 0;

    social.updateStats(won, kills).catch(() => {});
  }

  createButton(x, y, text, color, callback) {
    const btn = this.add.text(x, y, `[ ${text} ]`, {
      fontFamily: 'monospace',
      fontSize: '24px',
      fontStyle: 'bold',
      color: color,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    btn.on('pointerover', () => { btn.setScale(1.1); btn.setColor('#ffffff'); });
    btn.on('pointerout', () => { btn.setScale(1.0); btn.setColor(color); });
    btn.on('pointerdown', callback);
  }
}
