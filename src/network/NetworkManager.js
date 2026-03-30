import { CONFIG, getPlayerColor } from '../config.js';

export class NetworkManager {
  constructor(scene) {
    this.scene = scene;
    this.client = null;
    this.room = null;
    this.connected = false;
    this.serverUrl = 'ws://localhost:2567';
  }

  async connect(serverUrl) {
    if (serverUrl) this.serverUrl = serverUrl;

    try {
      // Colyseus client loaded via CDN
      this.client = new Colyseus.Client(this.serverUrl);
      console.log('[Network] Connected to', this.serverUrl);
      return true;
    } catch (e) {
      console.error('[Network] Connection failed:', e);
      return false;
    }
  }

  async createRoom(options = {}) {
    try {
      this.room = await this.client.create('game', {
        nickname: options.nickname || 'Player',
        roomName: options.roomName || 'Battle Room',
        isPublic: options.isPublic !== false,
        roomCode: options.roomCode,
      });
      this.connected = true;
      this.setupRoomListeners();
      console.log('[Network] Created room:', this.room.id);
      return this.room;
    } catch (e) {
      console.error('[Network] Failed to create room:', e);
      return null;
    }
  }

  async joinRoom(roomId, options = {}) {
    try {
      this.room = await this.client.joinById(roomId, {
        nickname: options.nickname || 'Player',
      });
      this.connected = true;
      this.setupRoomListeners();
      console.log('[Network] Joined room:', this.room.id);
      return this.room;
    } catch (e) {
      console.error('[Network] Failed to join room:', e);
      return null;
    }
  }

  async joinByCode(roomCode, options = {}) {
    try {
      const rooms = await this.client.getAvailableRooms('game');
      const target = rooms.find(r => r.metadata?.roomCode === roomCode);
      if (target) {
        return this.joinRoom(target.roomId, options);
      }
      console.error('[Network] Room not found with code:', roomCode);
      return null;
    } catch (e) {
      console.error('[Network] Failed to find room:', e);
      return null;
    }
  }

  async getPublicRooms() {
    try {
      const rooms = await this.client.getAvailableRooms('game');
      return rooms.filter(r => r.metadata?.isPublic).map(r => ({
        roomId: r.roomId,
        name: r.metadata?.roomName || 'Battle Room',
        players: r.clients,
        maxPlayers: r.maxClients,
        gamePhase: r.metadata?.gamePhase || 'waiting',
      }));
    } catch (e) {
      console.error('[Network] Failed to get rooms:', e);
      return [];
    }
  }

  setupRoomListeners() {
    if (!this.room) return;

    this.room.onStateChange((state) => {
      this.scene.events.emit('networkStateUpdate', state);
    });

    this.room.onMessage('kill', (data) => {
      this.scene.events.emit('networkKill', data);
    });

    this.room.onMessage('cut', (data) => {
      this.scene.events.emit('networkCut', data);
    });

    this.room.onMessage('deflect', (data) => {
      this.scene.events.emit('networkDeflect', data);
    });

    this.room.onMessage('foodEaten', (data) => {
      this.scene.events.emit('networkFoodEaten', data);
    });

    this.room.onMessage('gameOver', (data) => {
      this.scene.events.emit('networkGameOver', data);
    });

    this.room.onMessage('playerJoined', (data) => {
      this.scene.events.emit('networkPlayerJoined', data);
    });

    this.room.onMessage('playerLeft', (data) => {
      this.scene.events.emit('networkPlayerLeft', data);
    });

    this.room.onError((code, message) => {
      console.error('[Network] Room error:', code, message);
      this.scene.events.emit('networkError', { code, message });
    });

    this.room.onLeave((code) => {
      console.log('[Network] Left room:', code);
      this.connected = false;
      this.scene.events.emit('networkDisconnected', { code });
    });
  }

  // Send player input to server
  sendDirection(dx, dy) {
    if (this.room && this.connected) {
      this.room.send('direction', { dx, dy });
    }
  }

  sendSword() {
    if (this.room && this.connected) {
      this.room.send('sword');
    }
  }

  sendShield() {
    if (this.room && this.connected) {
      this.room.send('shield');
    }
  }

  sendReady() {
    if (this.room && this.connected) {
      this.room.send('ready');
    }
  }

  getSessionId() {
    return this.room?.sessionId;
  }

  getRoomCode() {
    return this.room?.state?.roomCode;
  }

  disconnect() {
    if (this.room) {
      this.room.leave();
      this.room = null;
    }
    this.connected = false;
  }
}
