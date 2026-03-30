const { Room } = require('colyseus');
const { GameState, PlayerState, FoodState, SnakeSegment } = require('./GameState');

// Game constants (mirror client config)
const CONF = {
  WORLD_WIDTH: 1200,
  WORLD_HEIGHT: 800,
  ARENA_PADDING: 20,
  SNAKE_SPEED: 150,
  SNAKE_SEGMENT_RADIUS: 8,
  SNAKE_SEGMENT_SPACING: 16,
  SNAKE_INITIAL_LENGTH: 8,
  SNAKE_GROWTH_PER_FOOD: 3,
  SWORD_RANGE: 40,
  SWORD_DURATION: 0.3,
  SWORD_COOLDOWN: 2.5,
  SHIELD_DURATION: 1.0,
  SHIELD_COOLDOWN: 4.0,
  SHIELD_RADIUS: 25,
  FOOD_RADIUS: 6,
  FOOD_MAX_COUNT: 20,
  SHRINK_START_TIME: 90,
  SHRINK_SPEED: 0.5,
  SHRINK_MIN_SIZE: 300,
  TICK_RATE: 20,
  MAX_PLAYERS: 10,
  MIN_PLAYERS_TO_START: 2,
  NPC_COUNT: 2,
};

class GameRoom extends Room {

  onCreate(options) {
    this.setState(new GameState());
    this.maxClients = CONF.MAX_PLAYERS;

    // Room settings
    this.state.isPublic = options.isPublic !== false;
    this.state.roomCode = options.roomCode || this.generateRoomCode();

    this.setMetadata({
      roomName: options.roomName || 'Battle Room',
      isPublic: this.state.isPublic,
      gamePhase: 'waiting',
    });

    // Game tick
    this.setSimulationInterval((dt) => this.gameLoop(dt / 1000), 1000 / CONF.TICK_RATE);

    // Food spawn interval
    this.foodIdCounter = 0;
    this.npcIdCounter = 0;
    this.colorCounter = 0;

    this.clock.setInterval(() => {
      if (this.state.gamePhase === 'playing') {
        const foodCount = Object.keys(this.state.foods).length;
        if (foodCount < CONF.FOOD_MAX_COUNT) {
          this.spawnFood();
        }
      }
    }, 3000);

    // Message handlers
    this.onMessage('direction', (client, data) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || this.state.gamePhase !== 'playing') return;

      const { dx, dy } = data;
      // Prevent 180-degree reversal
      if (player.dirX === -dx && player.dirY === -dy) return;
      if (dx !== 0 || dy !== 0) {
        player.dirX = dx;
        player.dirY = dy;
      }
    });

    this.onMessage('sword', (client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || this.state.gamePhase !== 'playing') return;
      if (player.swordCooldown <= 0 && !player.swordActive) {
        player.swordActive = true;
        player.swordCooldown = CONF.SWORD_COOLDOWN;
        this.swordTimers.set(client.sessionId, CONF.SWORD_DURATION);
      }
    });

    this.onMessage('shield', (client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || this.state.gamePhase !== 'playing') return;
      if (player.shieldCooldown <= 0 && !player.shieldActive) {
        player.shieldActive = true;
        player.shieldCooldown = CONF.SHIELD_COOLDOWN;
        this.shieldTimers.set(client.sessionId, CONF.SHIELD_DURATION);
      }
    });

    this.onMessage('ready', (client) => {
      const player = this.state.players.get(client.sessionId);
      if (player) {
        player.ready = !player.ready;
        this.checkStartCondition();
      }
    });

    this.swordTimers = new Map();
    this.shieldTimers = new Map();
    this.aiTimers = new Map();

    console.log(`[GameRoom] Created room ${this.roomId} (code: ${this.state.roomCode})`);
  }

  onJoin(client, options) {
    const player = new PlayerState();
    player.id = client.sessionId;
    player.nickname = options.nickname || `Player ${this.colorCounter + 1}`;
    player.colorIndex = this.colorCounter++;
    player.isNPC = false;

    this.initSnake(player);
    this.state.players.set(client.sessionId, player);

    // If game is in progress, allow mid-join (public rooms)
    if (this.state.gamePhase === 'playing') {
      player.ready = true;
      this.respawnSnake(player);
    }

    this.setMetadata({ ...this.metadata, playerCount: this.clients.length });

    console.log(`[GameRoom] ${player.nickname} joined (${client.sessionId})`);

    // Broadcast join event
    this.broadcast('playerJoined', { nickname: player.nickname });
  }

  onLeave(client) {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      console.log(`[GameRoom] ${player.nickname} left`);
      this.broadcast('playerLeft', { nickname: player.nickname });
      this.state.players.delete(client.sessionId);
      this.swordTimers.delete(client.sessionId);
      this.shieldTimers.delete(client.sessionId);
    }

    this.setMetadata({ ...this.metadata, playerCount: this.clients.length });

    // Check if game should end
    if (this.state.gamePhase === 'playing') {
      this.checkWinCondition();
    }
  }

  // === GAME LOGIC ===

  gameLoop(dt) {
    if (this.state.gamePhase === 'countdown') {
      this.updateCountdown(dt);
      return;
    }

    if (this.state.gamePhase !== 'playing') return;

    this.state.gameTime += dt;

    // Update all players (including NPCs)
    this.state.players.forEach((player, id) => {
      if (!player.alive) return;

      // AI update for NPCs
      if (player.isNPC) {
        this.updateNPC(player, id, dt);
      }

      this.moveSnake(player, dt);
      this.updateTimers(player, id, dt);
    });

    // Collision detection
    this.resolveCollisions();

    // Arena shrink
    if (this.state.gameTime > CONF.SHRINK_START_TIME) {
      this.shrinkArena(dt);
    }

    // Win condition
    this.checkWinCondition();
  }

  moveSnake(player, dt) {
    if (player.segments.length === 0) return;

    const moveDistance = player.speed * dt;
    const head = player.segments[0];

    // Create new head position
    const newSeg = new SnakeSegment();
    newSeg.x = head.x + player.dirX * moveDistance;
    newSeg.y = head.y + player.dirY * moveDistance;

    // Add new head
    player.segments.unshift(newSeg);

    // Remove tail (unless growing)
    if (player.growthPending > 0) {
      player.growthPending--;
    } else {
      player.segments.pop();
    }

    // Enforce segment spacing
    for (let i = 1; i < player.segments.length; i++) {
      const prev = player.segments[i - 1];
      const curr = player.segments[i];
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > CONF.SNAKE_SEGMENT_SPACING) {
        const ratio = CONF.SNAKE_SEGMENT_SPACING / dist;
        curr.x = prev.x + dx * ratio;
        curr.y = prev.y + dy * ratio;
      }
    }
  }

  updateTimers(player, id, dt) {
    // Sword timer
    if (player.swordActive) {
      const timer = (this.swordTimers.get(id) || 0) - dt;
      if (timer <= 0) {
        player.swordActive = false;
        this.swordTimers.delete(id);
      } else {
        this.swordTimers.set(id, timer);
      }
    }
    if (player.swordCooldown > 0) {
      player.swordCooldown = Math.max(0, player.swordCooldown - dt);
    }

    // Shield timer
    if (player.shieldActive) {
      const timer = (this.shieldTimers.get(id) || 0) - dt;
      if (timer <= 0) {
        player.shieldActive = false;
        this.shieldTimers.delete(id);
      } else {
        this.shieldTimers.set(id, timer);
      }
    }
    if (player.shieldCooldown > 0) {
      player.shieldCooldown = Math.max(0, player.shieldCooldown - dt);
    }
  }

  resolveCollisions() {
    const players = [];
    this.state.players.forEach((p, id) => {
      if (p.alive && p.segments.length > 0) {
        players.push({ state: p, id });
      }
    });

    for (let i = 0; i < players.length; i++) {
      const { state: pA, id: idA } = players[i];
      const headA = pA.segments[0];

      // Wall collision
      const pad = CONF.ARENA_PADDING;
      if (headA.x < this.state.arena.left + pad || headA.x > this.state.arena.right - pad ||
          headA.y < this.state.arena.top + pad || headA.y > this.state.arena.bottom - pad) {
        this.killPlayer(pA, idA, 'wall');
        continue;
      }

      // Food collision
      this.state.foods.forEach((food, foodId) => {
        const dist = this.dist(headA, food);
        if (dist < CONF.SNAKE_SEGMENT_RADIUS + CONF.FOOD_RADIUS) {
          pA.growthPending += CONF.SNAKE_GROWTH_PER_FOOD;
          this.state.foods.delete(foodId);
          this.broadcast('foodEaten', { playerId: idA, foodId });
        }
      });

      for (let j = 0; j < players.length; j++) {
        if (i === j) continue;
        const { state: pB, id: idB } = players[j];

        // Sword vs Shield/Head/Body
        if (pA.swordActive) {
          const swordEnd = {
            x: headA.x + pA.dirX * CONF.SWORD_RANGE,
            y: headA.y + pA.dirY * CONF.SWORD_RANGE
          };

          // Shield deflect check
          if (pB.shieldActive) {
            const shieldDist = this.pointToLineDist(pB.segments[0], headA, swordEnd);
            if (shieldDist < CONF.SHIELD_RADIUS) {
              pA.swordActive = false;
              this.swordTimers.delete(idA);
              this.broadcast('deflect', { attacker: idA, defender: idB });
              continue;
            }
          }

          // Sword vs head
          const headDist = this.pointToLineDist(pB.segments[0], headA, swordEnd);
          if (headDist < CONF.SNAKE_SEGMENT_RADIUS * 1.5) {
            pA.swordActive = false;
            this.swordTimers.delete(idA);
            this.killPlayer(pB, idB, 'sword', pA, idA);
            continue;
          }

          // Sword vs body
          for (let s = 1; s < pB.segments.length; s++) {
            const segDist = this.pointToLineDist(pB.segments[s], headA, swordEnd);
            if (segDist < CONF.SNAKE_SEGMENT_RADIUS * 1.5) {
              pA.swordActive = false;
              this.swordTimers.delete(idA);
              this.cutPlayer(pB, idB, s, pA, idA);
              break;
            }
          }
        }

        // Head vs opponent body
        for (let s = 3; s < pB.segments.length; s++) {
          if (this.dist(headA, pB.segments[s]) < CONF.SNAKE_SEGMENT_RADIUS * 2) {
            if (pA.shieldActive) {
              this.broadcast('deflect', { attacker: idA, defender: idA });
            } else {
              this.killPlayer(pA, idA, 'body', pB, idB);
            }
            break;
          }
        }

        // Head vs Head
        if (i < j && this.dist(headA, pB.segments[0]) < CONF.SNAKE_SEGMENT_RADIUS * 2.5) {
          const aShielded = pA.shieldActive;
          const bShielded = pB.shieldActive;
          if (aShielded && !bShielded) {
            this.killPlayer(pB, idB, 'headbutt', pA, idA);
          } else if (!aShielded && bShielded) {
            this.killPlayer(pA, idA, 'headbutt', pB, idB);
          } else if (!aShielded && !bShielded) {
            this.killPlayer(pA, idA, 'headbutt');
            this.killPlayer(pB, idB, 'headbutt');
          }
        }
      }
    }
  }

  killPlayer(player, playerId, cause, killer = null, killerId = null) {
    if (!player.alive) return;
    player.alive = false;

    // Convert body to food
    for (let i = 1; i < player.segments.length; i++) {
      const seg = player.segments[i];
      this.spawnFood(seg.x, seg.y, 'severed', player.colorIndex);
    }

    if (killer) killer.score++;

    this.broadcast('kill', {
      victim: playerId,
      victimName: player.nickname,
      killer: killerId,
      killerName: killer?.nickname,
      cause,
    });
  }

  cutPlayer(target, targetId, segmentIndex, attacker, attackerId) {
    // Spawn severed segments as food
    for (let i = segmentIndex; i < target.segments.length; i++) {
      const seg = target.segments[i];
      this.spawnFood(seg.x, seg.y, 'severed', target.colorIndex);
    }

    // Remove segments from target
    while (target.segments.length > segmentIndex) {
      target.segments.pop();
    }

    attacker.score += 0.5;

    this.broadcast('cut', {
      target: targetId,
      targetName: target.nickname,
      attacker: attackerId,
      attackerName: attacker.nickname,
      segmentIndex,
    });
  }

  // === NPC AI ===

  updateNPC(npc, npcId, dt) {
    let aiTimer = this.aiTimers.get(npcId) || 0;
    aiTimer -= dt;
    if (aiTimer > 0) {
      this.aiTimers.set(npcId, aiTimer);
      return;
    }
    this.aiTimers.set(npcId, 0.15 + Math.random() * 0.1);

    const head = npc.segments[0];
    if (!head) return;

    const lookAhead = 100;
    const arena = this.state.arena;
    const pad = CONF.ARENA_PADDING + CONF.SNAKE_SEGMENT_RADIUS * 2;

    // Check danger ahead
    const futureX = head.x + npc.dirX * lookAhead;
    const futureY = head.y + npc.dirY * lookAhead;
    const wallDanger = futureX < arena.left + pad || futureX > arena.right - pad ||
                       futureY < arena.top + pad || futureY > arena.bottom - pad;

    if (wallDanger) {
      const dirs = this.getSafeDirs(head, npc, arena, pad);
      if (dirs.length > 0) {
        const d = dirs[Math.floor(Math.random() * dirs.length)];
        npc.dirX = d.x;
        npc.dirY = d.y;
      }
      return;
    }

    // Attack nearby enemies
    this.state.players.forEach((other, otherId) => {
      if (otherId === npcId || !other.alive || other.segments.length === 0) return;
      const dist = this.dist(head, other.segments[0]);

      if (dist < CONF.SWORD_RANGE * 2 && npc.swordCooldown <= 0 && !npc.swordActive) {
        const dot = (other.segments[0].x - head.x) * npc.dirX +
                    (other.segments[0].y - head.y) * npc.dirY;
        if (dot > 0) {
          npc.swordActive = true;
          npc.swordCooldown = CONF.SWORD_COOLDOWN;
          this.swordTimers.set(npcId, CONF.SWORD_DURATION);
        }
      }

      if (other.swordActive && dist < CONF.SWORD_RANGE * 3 && npc.shieldCooldown <= 0) {
        npc.shieldActive = true;
        npc.shieldCooldown = CONF.SHIELD_COOLDOWN;
        this.shieldTimers.set(npcId, CONF.SHIELD_DURATION);
      }
    });

    // Seek food
    let nearestFood = null;
    let nearestDist = Infinity;
    this.state.foods.forEach((food) => {
      const d = this.dist(head, food);
      if (d < nearestDist) {
        nearestDist = d;
        nearestFood = food;
      }
    });

    if (nearestFood && Math.random() < 0.7) {
      const dx = nearestFood.x - head.x;
      const dy = nearestFood.y - head.y;
      const newDir = Math.abs(dx) > Math.abs(dy)
        ? { x: dx > 0 ? 1 : -1, y: 0 }
        : { x: 0, y: dy > 0 ? 1 : -1 };

      if (!(npc.dirX === -newDir.x && npc.dirY === -newDir.y)) {
        npc.dirX = newDir.x;
        npc.dirY = newDir.y;
      }
    }
  }

  getSafeDirs(head, npc, arena, pad) {
    const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    return dirs.filter(d => {
      if (npc.dirX === -d.x && npc.dirY === -d.y) return false;
      const fx = head.x + d.x * 80;
      const fy = head.y + d.y * 80;
      return fx > arena.left + pad && fx < arena.right - pad &&
             fy > arena.top + pad && fy < arena.bottom - pad;
    });
  }

  // === HELPERS ===

  checkStartCondition() {
    const humanPlayers = [];
    this.state.players.forEach(p => { if (!p.isNPC) humanPlayers.push(p); });

    const allReady = humanPlayers.length >= CONF.MIN_PLAYERS_TO_START &&
                     humanPlayers.every(p => p.ready);

    if (allReady && this.state.gamePhase === 'waiting') {
      this.startCountdown();
    }
  }

  startCountdown() {
    this.state.gamePhase = 'countdown';
    this.state.countdownValue = 3;
    this.countdownTimer = 0;

    // Spawn NPCs
    for (let i = 0; i < CONF.NPC_COUNT; i++) {
      const npcId = `npc_${this.npcIdCounter++}`;
      const npc = new PlayerState();
      npc.id = npcId;
      npc.nickname = `NPC ${i + 1}`;
      npc.colorIndex = this.colorCounter++;
      npc.isNPC = true;
      npc.ready = true;
      this.initSnake(npc);
      this.state.players.set(npcId, npc);
    }

    // Reset all snakes to spawn positions
    const spawnPoints = this.getSpawnPoints();
    let idx = 0;
    this.state.players.forEach((player) => {
      const sp = spawnPoints[idx % spawnPoints.length];
      this.respawnSnake(player, sp);
      idx++;
    });

    // Spawn initial food
    for (let i = 0; i < 8; i++) {
      this.spawnFood();
    }

    this.setMetadata({ ...this.metadata, gamePhase: 'countdown' });
  }

  updateCountdown(dt) {
    this.countdownTimer = (this.countdownTimer || 0) + dt;
    if (this.countdownTimer >= 1) {
      this.countdownTimer -= 1;
      this.state.countdownValue--;
      if (this.state.countdownValue <= 0) {
        this.state.gamePhase = 'playing';
        this.state.gameTime = 0;
        this.setMetadata({ ...this.metadata, gamePhase: 'playing' });
      }
    }
  }

  checkWinCondition() {
    let aliveCount = 0;
    let lastAlive = null;
    this.state.players.forEach((p) => {
      if (p.alive) { aliveCount++; lastAlive = p; }
    });

    if (aliveCount <= 1) {
      this.state.gamePhase = 'ended';
      this.setMetadata({ ...this.metadata, gamePhase: 'ended' });

      const scores = [];
      this.state.players.forEach((p) => {
        scores.push({ nickname: p.nickname, score: p.score, colorIndex: p.colorIndex });
      });

      this.broadcast('gameOver', {
        winner: lastAlive ? { nickname: lastAlive.nickname, colorIndex: lastAlive.colorIndex } : null,
        scores: scores.sort((a, b) => b.score - a.score),
      });

      // Auto restart after 5 seconds
      this.clock.setTimeout(() => {
        this.resetGame();
      }, 5000);
    }
  }

  resetGame() {
    // Remove NPCs
    const npcIds = [];
    this.state.players.forEach((p, id) => {
      if (p.isNPC) npcIds.push(id);
    });
    npcIds.forEach(id => {
      this.state.players.delete(id);
      this.swordTimers.delete(id);
      this.shieldTimers.delete(id);
      this.aiTimers.delete(id);
    });

    // Reset human players
    this.state.players.forEach((p) => {
      p.ready = false;
      p.alive = true;
      p.score = 0;
      p.swordActive = false;
      p.swordCooldown = 0;
      p.shieldActive = false;
      p.shieldCooldown = 0;
      p.growthPending = 0;
    });

    // Clear food
    this.state.foods.clear();

    this.state.gamePhase = 'waiting';
    this.state.gameTime = 0;
    this.state.arena.left = 0;
    this.state.arena.top = 0;
    this.state.arena.right = CONF.WORLD_WIDTH;
    this.state.arena.bottom = CONF.WORLD_HEIGHT;

    this.setMetadata({ ...this.metadata, gamePhase: 'waiting' });
  }

  initSnake(player) {
    player.segments = [];
    player.dirX = 1;
    player.dirY = 0;
    player.alive = true;
    player.speed = CONF.SNAKE_SPEED;
  }

  respawnSnake(player, spawnPoint) {
    const sp = spawnPoint || this.getRandomSpawnPoint();
    player.segments.splice(0, player.segments.length); // clear

    for (let i = 0; i < CONF.SNAKE_INITIAL_LENGTH; i++) {
      const seg = new SnakeSegment();
      seg.x = sp.x - sp.dirX * i * CONF.SNAKE_SEGMENT_SPACING;
      seg.y = sp.y - sp.dirY * i * CONF.SNAKE_SEGMENT_SPACING;
      player.segments.push(seg);
    }

    player.dirX = sp.dirX;
    player.dirY = sp.dirY;
    player.alive = true;
    player.swordActive = false;
    player.swordCooldown = 0;
    player.shieldActive = false;
    player.shieldCooldown = 0;
    player.growthPending = 0;
  }

  getSpawnPoints() {
    const cx = CONF.WORLD_WIDTH / 2;
    const cy = CONF.WORLD_HEIGHT / 2;
    const m = 150;
    return [
      { x: m, y: cy, dirX: 1, dirY: 0 },
      { x: CONF.WORLD_WIDTH - m, y: cy, dirX: -1, dirY: 0 },
      { x: cx, y: m, dirX: 0, dirY: 1 },
      { x: cx, y: CONF.WORLD_HEIGHT - m, dirX: 0, dirY: -1 },
      { x: m, y: m, dirX: 1, dirY: 0 },
      { x: CONF.WORLD_WIDTH - m, y: m, dirX: -1, dirY: 0 },
      { x: m, y: CONF.WORLD_HEIGHT - m, dirX: 1, dirY: 0 },
      { x: CONF.WORLD_WIDTH - m, y: CONF.WORLD_HEIGHT - m, dirX: -1, dirY: 0 },
      { x: cx, y: cy - 100, dirX: 1, dirY: 0 },
      { x: cx, y: cy + 100, dirX: -1, dirY: 0 },
    ];
  }

  getRandomSpawnPoint() {
    const points = this.getSpawnPoints();
    return points[Math.floor(Math.random() * points.length)];
  }

  spawnFood(x, y, type = 'normal', colorIndex = -1) {
    const pad = 40;
    const food = new FoodState();
    food.id = `food_${this.foodIdCounter++}`;
    food.x = x ?? (this.state.arena.left + pad + Math.random() * (this.state.arena.right - this.state.arena.left - pad * 2));
    food.y = y ?? (this.state.arena.top + pad + Math.random() * (this.state.arena.bottom - this.state.arena.top - pad * 2));
    food.type = type;
    food.colorIndex = colorIndex;
    this.state.foods.set(food.id, food);
  }

  shrinkArena(dt) {
    const s = CONF.SHRINK_SPEED * dt;
    this.state.arena.left += s;
    this.state.arena.top += s;
    this.state.arena.right -= s;
    this.state.arena.bottom -= s;

    const minHalf = CONF.SHRINK_MIN_SIZE / 2;
    const cx = CONF.WORLD_WIDTH / 2;
    const cy = CONF.WORLD_HEIGHT / 2;
    this.state.arena.left = Math.min(this.state.arena.left, cx - minHalf);
    this.state.arena.right = Math.max(this.state.arena.right, cx + minHalf);
    this.state.arena.top = Math.min(this.state.arena.top, cy - minHalf);
    this.state.arena.bottom = Math.max(this.state.arena.bottom, cy + minHalf);
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  dist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  pointToLineDist(point, lineStart, lineEnd) {
    const dx = lineEnd.x - lineStart.x;
    const dy = lineEnd.y - lineStart.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return this.dist(point, lineStart);

    let t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));

    const closestX = lineStart.x + t * dx;
    const closestY = lineStart.y + t * dy;
    return Math.sqrt((point.x - closestX) ** 2 + (point.y - closestY) ** 2);
  }
}

module.exports = { GameRoom };
