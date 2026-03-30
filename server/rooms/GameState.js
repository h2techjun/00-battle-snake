const { Schema, MapSchema, ArraySchema, type } = require('@colyseus/schema');

class Position extends Schema {
}
type('float32')(Position.prototype, 'x');
type('float32')(Position.prototype, 'y');

class SnakeSegment extends Schema {
}
type('float32')(SnakeSegment.prototype, 'x');
type('float32')(SnakeSegment.prototype, 'y');

class PlayerState extends Schema {
  constructor() {
    super();
    this.segments = new ArraySchema();
    this.dirX = 1;
    this.dirY = 0;
    this.speed = 150;
    this.alive = true;
    this.score = 0;
    this.swordActive = false;
    this.swordCooldown = 0;
    this.shieldActive = false;
    this.shieldCooldown = 0;
    this.nickname = 'Player';
    this.colorIndex = 0;
    this.isNPC = false;
    this.ready = false;
    this.growthPending = 0;
  }
}
type('string')(PlayerState.prototype, 'id');
type('string')(PlayerState.prototype, 'nickname');
type('int8')(PlayerState.prototype, 'colorIndex');
type('boolean')(PlayerState.prototype, 'alive');
type('float32')(PlayerState.prototype, 'score');
type('float32')(PlayerState.prototype, 'dirX');
type('float32')(PlayerState.prototype, 'dirY');
type('float32')(PlayerState.prototype, 'speed');
type('boolean')(PlayerState.prototype, 'swordActive');
type('float32')(PlayerState.prototype, 'swordCooldown');
type('boolean')(PlayerState.prototype, 'shieldActive');
type('float32')(PlayerState.prototype, 'shieldCooldown');
type('boolean')(PlayerState.prototype, 'isNPC');
type('boolean')(PlayerState.prototype, 'ready');
type('int16')(PlayerState.prototype, 'growthPending');
type([SnakeSegment])(PlayerState.prototype, 'segments');

class FoodState extends Schema {
}
type('string')(FoodState.prototype, 'id');
type('float32')(FoodState.prototype, 'x');
type('float32')(FoodState.prototype, 'y');
type('string')(FoodState.prototype, 'type'); // 'normal' or 'severed'
type('int8')(FoodState.prototype, 'colorIndex'); // for severed food

class ArenaState extends Schema {
  constructor() {
    super();
    this.left = 0;
    this.top = 0;
    this.right = 1200;
    this.bottom = 800;
  }
}
type('float32')(ArenaState.prototype, 'left');
type('float32')(ArenaState.prototype, 'top');
type('float32')(ArenaState.prototype, 'right');
type('float32')(ArenaState.prototype, 'bottom');

class GameState extends Schema {
  constructor() {
    super();
    this.players = new MapSchema();
    this.foods = new MapSchema();
    this.arena = new ArenaState();
    this.gamePhase = 'waiting'; // waiting, countdown, playing, ended
    this.gameTime = 0;
    this.countdownValue = 3;
    this.roomCode = '';
    this.isPublic = true;
  }
}
type({ map: PlayerState })(GameState.prototype, 'players');
type({ map: FoodState })(GameState.prototype, 'foods');
type(ArenaState)(GameState.prototype, 'arena');
type('string')(GameState.prototype, 'gamePhase');
type('float32')(GameState.prototype, 'gameTime');
type('int8')(GameState.prototype, 'countdownValue');
type('string')(GameState.prototype, 'roomCode');
type('boolean')(GameState.prototype, 'isPublic');

module.exports = { GameState, PlayerState, FoodState, SnakeSegment, ArenaState };
