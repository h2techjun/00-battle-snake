import { CONFIG } from './config.js';
import { BootScene } from './scenes/BootScene.js';
import { LoginScene } from './scenes/LoginScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { LobbyScene } from './scenes/LobbyScene.js';
import { RoomScene } from './scenes/RoomScene.js';
import { GameScene } from './scenes/GameScene.js';
import { GameOverScene } from './scenes/GameOverScene.js';

const config = {
  type: Phaser.CANVAS,
  parent: 'game-container',
  width: CONFIG.GAME_WIDTH,
  height: CONFIG.GAME_HEIGHT,
  backgroundColor: CONFIG.COLORS.ARENA_BG,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, LoginScene, MenuScene, LobbyScene, RoomScene, GameScene, GameOverScene],
  fps: {
    target: 60,
    forceSetTimeOut: true,
  },
  render: {
    antialias: true,
  },
};

const game = new Phaser.Game(config);
window.__PHASER_GAME__ = game;
