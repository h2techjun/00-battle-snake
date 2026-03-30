import { CONFIG, getPlayerColor } from '../config.js';
import { FriendList } from '../ui/FriendList.js';

export class RoomScene extends Phaser.Scene {
  constructor() {
    super({ key: 'RoomScene' });
  }

  init(data) {
    this.network = data.network;
    this.nickname = data.nickname;
    this.isHost = data.isHost;
  }

  create() {
    const cx = CONFIG.WORLD_WIDTH / 2;

    this.drawGrid();

    // Title
    this.add.text(cx, 40, 'WAITING ROOM', {
      fontFamily: 'monospace', fontSize: '36px', fontStyle: 'bold', color: '#00ffff',
    }).setOrigin(0.5);

    // Room code
    const roomCode = this.network.getRoomCode() || '------';
    this.add.text(cx, 90, `Room Code: ${roomCode}`, {
      fontFamily: 'monospace', fontSize: '24px', fontStyle: 'bold', color: '#ffff00',
    }).setOrigin(0.5);

    this.add.text(cx, 120, 'Share this code with friends!', {
      fontFamily: 'monospace', fontSize: '12px', color: '#888888',
    }).setOrigin(0.5);

    // Player list
    this.add.text(cx, 170, '[ PLAYERS ]', {
      fontFamily: 'monospace', fontSize: '18px', color: '#666688',
    }).setOrigin(0.5);

    this.playerListTexts = [];

    // Ready button
    this.isReady = false;
    this.readyBtn = this.add.text(cx, CONFIG.WORLD_HEIGHT - 100, '[ READY ]', {
      fontFamily: 'monospace', fontSize: '32px', fontStyle: 'bold', color: '#00ff66',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.readyBtn.on('pointerdown', () => {
      this.isReady = !this.isReady;
      this.readyBtn.setColor(this.isReady ? '#ffcc00' : '#00ff66');
      this.readyBtn.setText(this.isReady ? '[ READY! ]' : '[ READY ]');
      this.network.sendReady();
    });

    // Back button
    this.createButton(100, 40, 'LEAVE', '#ff3333', () => {
      this.network.disconnect();
      this.scene.start('MenuScene');
    });

    // Friend invite button (host only, if social available)
    const social = this.game.social || null;
    this.friendList = new FriendList(this, social, this.network);
    this.friendList.create();

    const inviteBtn = this.createButton(cx + 250, 40, 'INVITE FRIENDS', '#ff00ff', () => {
      this.friendList.toggle();
    });
    inviteBtn.setFontSize('14px');

    // Status text
    this.statusText = this.add.text(cx, CONFIG.WORLD_HEIGHT - 50, 'Waiting for players...', {
      fontFamily: 'monospace', fontSize: '14px', color: '#888888',
    }).setOrigin(0.5);

    // Listen for state changes
    this.setupNetworkListeners();

    // Update player list periodically
    this.time.addEvent({
      delay: 500, loop: true,
      callback: () => this.updatePlayerList(),
    });
  }

  setupNetworkListeners() {
    this.events.on('networkStateUpdate', (state) => {
      // Check if game has started
      if (state.gamePhase === 'countdown' || state.gamePhase === 'playing') {
        this.scene.start('GameScene', {
          mode: 'multiplayer',
          network: this.network,
          nickname: this.nickname,
        });
      }
    });

    this.events.on('networkPlayerJoined', (data) => {
      this.statusText.setText(`${data.nickname} joined!`);
    });

    this.events.on('networkPlayerLeft', (data) => {
      this.statusText.setText(`${data.nickname} left`);
    });
  }

  updatePlayerList() {
    // Clear old texts
    this.playerListTexts.forEach(t => t.destroy());
    this.playerListTexts = [];

    const room = this.network.room;
    if (!room || !room.state) return;

    const cx = CONFIG.WORLD_WIDTH / 2;
    let idx = 0;

    room.state.players.forEach((player) => {
      if (player.isNPC) return; // Don't show NPCs in waiting room

      const color = getPlayerColor(player.colorIndex);
      const readyMark = player.ready ? ' [READY]' : '';
      const youMark = player.id === this.network.getSessionId() ? ' (You)' : '';

      const text = this.add.text(cx, 210 + idx * 30,
        `${player.nickname}${youMark}${readyMark}`, {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: color.primary,
        }
      ).setOrigin(0.5);

      this.playerListTexts.push(text);
      idx++;
    });

    // Update status
    const humanCount = idx;
    if (humanCount < 2) {
      this.statusText.setText('Need at least 2 players to start');
    } else {
      this.statusText.setText('All players press READY to start!');
    }
  }

  shutdown() {
    if (this.friendList) this.friendList.destroy();
  }

  drawGrid() {
    const gfx = this.add.graphics();
    gfx.lineStyle(1, 0x6666ff, 0.03);
    for (let x = 0; x < CONFIG.WORLD_WIDTH; x += CONFIG.GRID_SIZE) {
      gfx.lineBetween(x, 0, x, CONFIG.WORLD_HEIGHT);
    }
    for (let y = 0; y < CONFIG.WORLD_HEIGHT; y += CONFIG.GRID_SIZE) {
      gfx.lineBetween(0, y, CONFIG.WORLD_WIDTH, y);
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
