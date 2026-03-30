import { CONFIG, getPlayerColor } from '../config.js';

/**
 * Synchronizes server state to local rendering.
 * In multiplayer mode, the server is authoritative.
 * This class bridges Colyseus state → local Snake/Food entities for rendering.
 */
export class GameSync {
  constructor(scene, network) {
    this.scene = scene;
    this.network = network;
    this.localSnakes = new Map(); // sessionId → local Snake-like render object
    this.localFoods = new Map();  // foodId → local Food-like render object
  }

  /**
   * Sync server state to local entities for rendering.
   * Called each frame in multiplayer mode.
   */
  syncState() {
    const room = this.network.room;
    if (!room || !room.state) return;

    const state = room.state;

    // Sync arena
    this.scene.arena.left = state.arena.left;
    this.scene.arena.top = state.arena.top;
    this.scene.arena.right = state.arena.right;
    this.scene.arena.bottom = state.arena.bottom;

    // Sync game phase
    this.scene.gamePhase = state.gamePhase;
    this.scene.gameTime = state.gameTime;

    // Sync players/snakes
    const activeIds = new Set();
    state.players.forEach((playerState, id) => {
      activeIds.add(id);

      let localSnake = this.localSnakes.get(id);
      if (!localSnake) {
        // Create new local snake for rendering
        const color = getPlayerColor(playerState.colorIndex);
        localSnake = this.createLocalSnake(id, color, playerState.nickname);
        this.localSnakes.set(id, localSnake);
        this.scene.snakes.push(localSnake);
      }

      // Update local snake from server state
      localSnake.alive = playerState.alive;
      localSnake.score = playerState.score;
      localSnake.direction.x = playerState.dirX;
      localSnake.direction.y = playerState.dirY;
      localSnake.swordActive = playerState.swordActive;
      localSnake.swordCooldown = playerState.swordCooldown;
      localSnake.shieldActive = playerState.shieldActive;
      localSnake.shieldCooldown = playerState.shieldCooldown;
      localSnake.name = playerState.nickname;

      // Sync segments (with interpolation)
      this.syncSegments(localSnake, playerState.segments);

      // Mark player snake
      if (id === this.network.getSessionId()) {
        this.scene.playerSnake = localSnake;
      }
    });

    // Remove disconnected players
    for (const [id, snake] of this.localSnakes) {
      if (!activeIds.has(id)) {
        snake.destroy();
        this.localSnakes.delete(id);
        const idx = this.scene.snakes.indexOf(snake);
        if (idx >= 0) this.scene.snakes.splice(idx, 1);
      }
    }

    // Sync foods
    const activeFoodIds = new Set();
    state.foods.forEach((foodState, foodId) => {
      activeFoodIds.add(foodId);

      if (!this.localFoods.has(foodId)) {
        const color = foodState.colorIndex >= 0 ? getPlayerColor(foodState.colorIndex) : null;
        const food = this.createLocalFood(foodId, foodState.x, foodState.y, foodState.type, color);
        this.localFoods.set(foodId, food);
        this.scene.foods.push(food);
      }
    });

    // Remove eaten foods
    for (const [foodId, food] of this.localFoods) {
      if (!activeFoodIds.has(foodId)) {
        food.destroy();
        this.localFoods.delete(foodId);
        const idx = this.scene.foods.indexOf(food);
        if (idx >= 0) this.scene.foods.splice(idx, 1);
      }
    }
  }

  syncSegments(localSnake, serverSegments) {
    // Simple approach: directly copy positions
    // For smoother results, interpolation could be added
    while (localSnake.segments.length > serverSegments.length) {
      localSnake.segments.pop();
    }
    while (localSnake.segments.length < serverSegments.length) {
      localSnake.segments.push({ x: 0, y: 0 });
    }

    for (let i = 0; i < serverSegments.length; i++) {
      const target = serverSegments[i];
      const local = localSnake.segments[i];

      // Lerp for smoothness
      const lerpFactor = 0.5;
      local.x = local.x + (target.x - local.x) * lerpFactor;
      local.y = local.y + (target.y - local.y) * lerpFactor;
    }
  }

  createLocalSnake(id, color, name) {
    // Import Snake dynamically would be circular, so create a minimal render object
    const { Snake } = this.scene.snakeClass;
    const snake = new Snake(this.scene, 0, 0, color, name);
    snake.segments = [];
    return snake;
  }

  createLocalFood(id, x, y, type, color) {
    const { Food } = this.scene.foodClass;
    return new Food(this.scene, x, y, type, color);
  }

  destroy() {
    this.localSnakes.forEach(s => s.destroy());
    this.localFoods.forEach(f => f.destroy());
    this.localSnakes.clear();
    this.localFoods.clear();
  }
}
