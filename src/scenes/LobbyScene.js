import { CONFIG } from '../config.js';
import { NetworkManager } from '../network/NetworkManager.js';

export class LobbyScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LobbyScene' });
  }

  init(data) {
    this.nickname = data.nickname || 'Player';
  }

  create() {
    const cx = CONFIG.WORLD_WIDTH / 2;

    // Background grid
    this.drawGrid();

    // Title
    this.add.text(cx, 40, 'MULTIPLAYER LOBBY', {
      fontFamily: 'monospace', fontSize: '36px', fontStyle: 'bold', color: '#ff00ff',
    }).setOrigin(0.5);

    // Nickname display
    this.add.text(cx, 90, `Nickname: ${this.nickname}`, {
      fontFamily: 'monospace', fontSize: '16px', color: '#00ffff',
    }).setOrigin(0.5);

    // Network manager
    this.network = new NetworkManager(this);

    // Buttons
    this.createButton(cx, 180, 'CREATE PUBLIC ROOM', '#00ffff', () => this.createRoom(true));
    this.createButton(cx, 240, 'CREATE PRIVATE ROOM', '#ff9933', () => this.createRoom(false));

    // Room code input
    this.add.text(cx, 310, 'JOIN BY CODE:', {
      fontFamily: 'monospace', fontSize: '16px', color: '#888888',
    }).setOrigin(0.5);

    this.roomCodeText = '';
    this.roomCodeDisplay = this.add.text(cx, 345, '[ ______ ]', {
      fontFamily: 'monospace', fontSize: '28px', fontStyle: 'bold', color: '#ffff00',
    }).setOrigin(0.5);

    this.createButton(cx, 395, 'JOIN', '#66ff33', () => this.joinByCode());

    // Room list
    this.add.text(cx, 460, '[ PUBLIC ROOMS ]', {
      fontFamily: 'monospace', fontSize: '18px', color: '#666688',
    }).setOrigin(0.5);

    this.roomListContainer = this.add.container(0, 0);
    this.statusText = this.add.text(cx, 500, 'Connecting...', {
      fontFamily: 'monospace', fontSize: '14px', color: '#888888',
    }).setOrigin(0.5);

    // Back button
    this.createButton(100, 40, 'BACK', '#ff3333', () => {
      this.scene.start('MenuScene');
    });

    // Keyboard input for room code
    this.input.keyboard.on('keydown', (event) => {
      if (event.key === 'Backspace') {
        this.roomCodeText = this.roomCodeText.slice(0, -1);
      } else if (event.key.length === 1 && this.roomCodeText.length < 6) {
        this.roomCodeText += event.key.toUpperCase();
      }
      const padded = (this.roomCodeText + '______').substring(0, 6);
      this.roomCodeDisplay.setText(`[ ${padded} ]`);
    });

    // Connect and load rooms
    this.connectAndLoadRooms();
  }

  async connectAndLoadRooms() {
    const connected = await this.network.connect();
    if (!connected) {
      this.statusText.setText('Failed to connect to server');
      this.statusText.setColor('#ff3333');
      return;
    }

    this.loadRoomList();
    // Refresh every 5 seconds
    this.time.addEvent({
      delay: 5000, loop: true,
      callback: () => this.loadRoomList()
    });
  }

  async loadRoomList() {
    const rooms = await this.network.getPublicRooms();
    this.roomListContainer.removeAll(true);

    if (rooms.length === 0) {
      this.statusText.setText('No public rooms available');
      return;
    }

    this.statusText.setText('');
    const cx = CONFIG.WORLD_WIDTH / 2;

    rooms.forEach((room, i) => {
      const y = 500 + i * 40;
      const phaseColor = room.gamePhase === 'playing' ? '#ffcc00' : '#00ff66';
      const text = this.add.text(cx, y,
        `${room.name}  [${room.players}/${room.maxPlayers}]  ${room.gamePhase}`, {
          fontFamily: 'monospace', fontSize: '14px', color: phaseColor,
        }
      ).setOrigin(0.5).setInteractive({ useHandCursor: true });

      text.on('pointerover', () => text.setColor('#ffffff'));
      text.on('pointerout', () => text.setColor(phaseColor));
      text.on('pointerdown', () => this.joinRoom(room.roomId));

      this.roomListContainer.add(text);
    });
  }

  async createRoom(isPublic) {
    this.statusText.setText('Creating room...');
    const room = await this.network.createRoom({
      nickname: this.nickname,
      isPublic,
    });

    if (room) {
      this.scene.start('RoomScene', {
        network: this.network,
        nickname: this.nickname,
        isHost: true,
      });
    } else {
      this.statusText.setText('Failed to create room').setColor('#ff3333');
    }
  }

  async joinRoom(roomId) {
    this.statusText.setText('Joining room...');
    const room = await this.network.joinRoom(roomId, { nickname: this.nickname });

    if (room) {
      this.scene.start('RoomScene', {
        network: this.network,
        nickname: this.nickname,
        isHost: false,
      });
    } else {
      this.statusText.setText('Failed to join room').setColor('#ff3333');
    }
  }

  async joinByCode() {
    if (this.roomCodeText.length !== 6) {
      this.statusText.setText('Enter a 6-character room code').setColor('#ffcc00');
      return;
    }
    this.statusText.setText('Searching for room...');
    const room = await this.network.joinByCode(this.roomCodeText, { nickname: this.nickname });

    if (room) {
      this.scene.start('RoomScene', {
        network: this.network,
        nickname: this.nickname,
        isHost: false,
      });
    } else {
      this.statusText.setText('Room not found').setColor('#ff3333');
    }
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
