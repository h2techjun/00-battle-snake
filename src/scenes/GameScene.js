import { CONFIG, getPlayerColor } from '../config.js';
import { Snake } from '../entities/Snake.js';
import { Food } from '../entities/Food.js';
import { CollisionSystem } from '../systems/CollisionSystem.js';
import { AISystem } from '../systems/AISystem.js';
import { ParticleEffects } from '../fx/ParticleEffects.js';
import { ScreenEffects } from '../fx/ScreenEffects.js';
import { GameSync } from '../network/GameSync.js';

export class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });
  }

  init(data) {
    this.gameMode = data.mode || 'solo';
    this.network = data.network || null;
    this.playerNickname = data.nickname || 'Player';

    // Expose classes for GameSync
    this.snakeClass = { Snake };
    this.foodClass = { Food };
  }

  create() {
    // Arena bounds
    this.arena = {
      left: 0,
      top: 0,
      right: CONFIG.WORLD_WIDTH,
      bottom: CONFIG.WORLD_HEIGHT,
      originalRight: CONFIG.WORLD_WIDTH,
      originalBottom: CONFIG.WORLD_HEIGHT,
    };

    // Game state
    this.snakes = [];
    this.foods = [];
    this.aiControllers = [];
    this.gameTime = 0;
    this.gamePhase = 'countdown'; // countdown, playing, ended
    this.countdownValue = 3;
    this.killFeed = [];

    // Effects systems
    this.particles = new ParticleEffects(this);
    this.screenFx = new ScreenEffects(this);
    this.particleGraphics = null; // initialized after other graphics

    // Graphics layers
    this.bgGraphics    = this.add.graphics().setDepth(0);
    this.arenaGraphics = this.add.graphics().setDepth(1);
    this.foodLayer = this.add.container(0, 0);
    this.snakeLayer = this.add.container(0, 0);
    this.uiLayer = this.add.container(0, 0);
    this.particleGraphics = this.add.graphics().setDepth(500);

    // Camera setup: world bounds + smooth follow
    this.cameras.main.setBounds(0, 0, CONFIG.WORLD_WIDTH, CONFIG.WORLD_HEIGHT);
    this.cameras.main.setZoom(0.5);
    this.camTarget = this.add.rectangle(
      CONFIG.WORLD_WIDTH / 2, CONFIG.WORLD_HEIGHT / 2, 2, 2, 0x000000, 0
    );
    this.cameras.main.startFollow(this.camTarget, true, 0.08, 0.08);

    // Multiplayer sync
    this.gameSync = null;

    if (this.gameMode === 'multiplayer' && this.network) {
      // Multiplayer: server provides all state
      this.gameSync = new GameSync(this, this.network);
      this.setupMultiplayerListeners();
    } else {
      // Solo mode: local game logic
      this.setupSoloMode();
    }

    // Setup input
    this.setupInput();

    // Countdown
    this.startCountdown();

    // HUD
    this.createHUD();

    // Static background (drawn once for performance)
    this._drawStaticBackground();
  }

  getSpawnPoints(count) {
    const W = CONFIG.WORLD_WIDTH;
    const H = CONFIG.WORLD_HEIGHT;
    const cx = W / 2;
    const cy = H / 2;
    const m = 500;
    const dirs = [
      { x: 1, y: 0 }, { x: -1, y: 0 },
      { x: 0, y: 1 }, { x: 0, y: -1 },
    ];
    const points = [
      { x: cx,           y: cy,           dir: dirs[0] },
      { x: m,            y: cy,           dir: dirs[0] },
      { x: W - m,        y: cy,           dir: dirs[1] },
      { x: cx,           y: m,            dir: dirs[2] },
      { x: cx,           y: H - m,        dir: dirs[3] },
      { x: m,            y: m,            dir: dirs[0] },
      { x: W - m,        y: m,            dir: dirs[1] },
      { x: m,            y: H - m,        dir: dirs[0] },
      { x: W - m,        y: H - m,        dir: dirs[1] },
      { x: cx * 0.5,     y: cy * 0.5,     dir: dirs[0] },
      { x: cx * 1.5,     y: cy * 0.5,     dir: dirs[1] },
      { x: cx * 0.5,     y: cy * 1.5,     dir: dirs[0] },
      { x: cx * 1.5,     y: cy * 1.5,     dir: dirs[1] },
      { x: cx,           y: cy * 0.4,     dir: dirs[2] },
      { x: cx,           y: cy * 1.6,     dir: dirs[3] },
      { x: cx * 0.3,     y: cy,           dir: dirs[0] },
      { x: cx * 1.7,     y: cy,           dir: dirs[1] },
    ];
    return points.slice(0, count);
  }

  getRandomSpawnPoint() {
    const W = CONFIG.WORLD_WIDTH;
    const H = CONFIG.WORLD_HEIGHT;
    const margin = 500;
    const x = Phaser.Math.Between(margin, W - margin);
    const y = Phaser.Math.Between(margin, H - margin);
    const dirs = [
      { x: 1, y: 0 }, { x: -1, y: 0 },
      { x: 0, y: 1 }, { x: 0,  y: -1 },
    ];
    return { x, y, dir: dirs[Math.floor(Math.random() * dirs.length)] };
  }

  repositionSnake(snake, x, y, dir) {
    snake.direction = dir;
    snake.segments = [];
    for (let i = 0; i < CONFIG.SNAKE_INITIAL_LENGTH; i++) {
      snake.segments.push({
        x: x - dir.x * i * CONFIG.SNAKE_SEGMENT_SPACING,
        y: y - dir.y * i * CONFIG.SNAKE_SEGMENT_SPACING,
      });
    }
  }

  setupSoloMode() {
    const player = new Snake(
      this,
      200, CONFIG.WORLD_HEIGHT / 2,
      getPlayerColor(0),
      'Player'
    );
    this.snakes.push(player);
    this.playerSnake = player;

    const aiCount = CONFIG.NPC_COUNT;
    const spawnPoints = this.getSpawnPoints(aiCount + 1);
    this.repositionSnake(player, spawnPoints[0].x, spawnPoints[0].y, spawnPoints[0].dir);

    for (let i = 0; i < aiCount; i++) {
      const sp = spawnPoints[i + 1];
      const ai = new Snake(this, sp.x, sp.y, getPlayerColor(i + 1), `NPC ${i + 1}`);
      ai.direction = sp.dir;
      this.snakes.push(ai);
      this.aiControllers.push(new AISystem(ai, this));
    }

    for (let i = 0; i < 120; i++) this.spawnFood();

    this.foodSpawnTimer = this.time.addEvent({
      delay: CONFIG.FOOD_SPAWN_INTERVAL, loop: true,
      callback: () => {
        if (this.gamePhase === 'playing' && this.foods.length < CONFIG.FOOD_MAX_COUNT) {
          this.spawnFood();
        }
      }
    });
  }

  setupMultiplayerListeners() {
    // Network events → local effects
    this.events.on('networkKill', (data) => {
      const victim = this.snakes.find(s => s.name === data.victimName);
      if (victim) {
        this.particles.deathExplosion(victim.head.x, victim.head.y, victim.color.primary);
        this.screenFx.killShake();
        this.addKillFeed(
          data.killerName ? `${data.killerName} killed ${data.victimName}` : `${data.victimName} died`,
          '#ffffff'
        );
      }
    });

    this.events.on('networkCut', (data) => {
      this.screenFx.cutShake();
      this.addKillFeed(`${data.attackerName} cut ${data.targetName}!`, '#ffcc00');
    });

    this.events.on('networkDeflect', (data) => {
      this.screenFx.deflectShake();
      this.addKillFeed('Shield deflect!', '#4488ff');
    });

    this.events.on('networkFoodEaten', (data) => {
      // Particle at food location handled by sync removal
    });

    this.events.on('networkGameOver', (data) => {
      this.gamePhase = 'ended';
      this.time.delayedCall(1500, () => {
        this.cleanup();
        this.scene.start('GameOverScene', {
          winner: data.winner ? {
            name: data.winner.nickname,
            color: getPlayerColor(data.winner.colorIndex).primary
          } : null,
          scores: data.scores.map(s => ({
            name: s.nickname,
            score: Math.floor(s.score),
            color: getPlayerColor(s.colorIndex).primary
          })),
          mode: 'multiplayer',
        });
      });
    });
  }

  setupInput() {
    const keys = CONFIG.KEYS_P1;
    const isMulti = this.gameMode === 'multiplayer';

    this.input.keyboard.on('keydown', (event) => {
      if (this.gamePhase !== 'playing') return;

      const key = event.key.toUpperCase();

      if (isMulti && this.network) {
        // Multiplayer: send input to server
        if (key === keys.UP) this.network.sendDirection(0, -1);
        else if (key === keys.DOWN) this.network.sendDirection(0, 1);
        else if (key === keys.LEFT) this.network.sendDirection(-1, 0);
        else if (key === keys.RIGHT) this.network.sendDirection(1, 0);
        else if (key === keys.SWORD) this.network.sendSword();
        else if (key === keys.SHIELD) this.network.sendShield();
      } else if (this.playerSnake) {
        // Solo: local input
        if (key === keys.UP) this.playerSnake.setDirection(0, -1);
        else if (key === keys.DOWN) this.playerSnake.setDirection(0, 1);
        else if (key === keys.LEFT) this.playerSnake.setDirection(-1, 0);
        else if (key === keys.RIGHT) this.playerSnake.setDirection(1, 0);
        else if (key === keys.SWORD) this.playerSnake.activateSword();
        else if (key === keys.SHIELD) this.playerSnake.activateShield();
        else if (event.code === 'Space') this.playerSnake.activateBoost(true);
      }
    });

    this.input.keyboard.on('keyup', (event) => {
      if (event.code === 'Space' && this.playerSnake) {
        this.playerSnake.activateBoost(false);
      }
    });

    // Touch controls for mobile
    this.setupTouchControls();
  }

  setupTouchControls() {
    // Virtual joystick - left side of screen
    let joystickActive = false;
    let joystickCenter = { x: 0, y: 0 };

    this.input.on('pointerdown', (pointer) => {
      if (this.gamePhase !== 'playing') return;

      // Left half = joystick
      if (pointer.x < CONFIG.WORLD_WIDTH / 2) {
        joystickActive = true;
        joystickCenter = { x: pointer.x, y: pointer.y };
      }
    });

    this.input.on('pointermove', (pointer) => {
      if (!joystickActive || this.gamePhase !== 'playing') return;

      const dx = pointer.x - joystickCenter.x;
      const dy = pointer.y - joystickCenter.y;
      const deadzone = 15;

      if (Math.abs(dx) < deadzone && Math.abs(dy) < deadzone) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        this.playerSnake.setDirection(dx > 0 ? 1 : -1, 0);
      } else {
        this.playerSnake.setDirection(0, dy > 0 ? 1 : -1);
      }
    });

    this.input.on('pointerup', () => {
      joystickActive = false;
    });

    // Sword & Shield buttons (HTML overlay)
    const swordBtn = document.getElementById('btn-sword');
    const shieldBtn = document.getElementById('btn-shield');

    if (swordBtn) {
      swordBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this.gamePhase === 'playing') this.playerSnake.activateSword();
      });
    }
    if (shieldBtn) {
      shieldBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this.gamePhase === 'playing') this.playerSnake.activateShield();
      });
    }

    // Boost button (hold)
    const boostBtn = document.getElementById('btn-boost');
    if (boostBtn) {
      boostBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this.gamePhase === 'playing') this.playerSnake.activateBoost(true);
      });
      boostBtn.addEventListener('touchend', (e) => {
        e.preventDefault();
        if (this.playerSnake) this.playerSnake.activateBoost(false);
      });
      boostBtn.addEventListener('touchcancel', () => {
        if (this.playerSnake) this.playerSnake.activateBoost(false);
      });
    }
  }

  startCountdown() {
    this.countdownText = this.add.text(
      CONFIG.GAME_WIDTH / 2, CONFIG.GAME_HEIGHT / 2,
      '3', {
        fontFamily: 'monospace',
        fontSize: '100px',
        fontStyle: 'bold',
        color: '#00ffff',
      }
    ).setOrigin(0.5).setDepth(1000).setScrollFactor(0);

    this.time.addEvent({
      delay: 1000,
      repeat: 2,
      callback: () => {
        this.countdownValue--;
        if (this.countdownValue > 0) {
          this.countdownText.setText(String(this.countdownValue));
          this.tweens.add({
            targets: this.countdownText,
            scaleX: { from: 1.5, to: 1 },
            scaleY: { from: 1.5, to: 1 },
            alpha: { from: 1, to: 0.8 },
            duration: 500,
            ease: 'Bounce.easeOut',
          });
        } else {
          this.countdownText.setText('FIGHT!');
          this.countdownText.setColor('#ff00ff');
          this.tweens.add({
            targets: this.countdownText,
            scaleX: { from: 2, to: 0 },
            scaleY: { from: 2, to: 0 },
            alpha: { from: 1, to: 0 },
            duration: 600,
            ease: 'Power2',
            onComplete: () => {
              this.countdownText.destroy();
            }
          });
          this.gamePhase = 'playing';
        }
      }
    });
  }

  spawnFood() {
    const pad = CONFIG.ARENA_PADDING + 30;
    const x = Phaser.Math.Between(this.arena.left + pad, this.arena.right - pad);
    const y = Phaser.Math.Between(this.arena.top + pad, this.arena.bottom - pad);
    const food = new Food(this, x, y);
    this.foods.push(food);
  }

  spawnSeveredFood(segments, color) {
    for (const seg of segments) {
      const food = new Food(this, seg.x, seg.y, 'severed', color);
      this.foods.push(food);
    }
  }

  createHUD() {
    // Score display for each snake (fixed to camera)
    this.scoreTexts = [];
    const maxPerRow = 4;
    this.snakes.forEach((snake, i) => {
      const col = i % maxPerRow;
      const row = Math.floor(i / maxPerRow);
      const text = this.add.text(8 + col * 220, 8 + row * 20, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: snake.color.primary,
      }).setDepth(999).setScrollFactor(0);
      this.scoreTexts.push(text);
    });

    // Timer (fixed to camera)
    this.timerText = this.add.text(CONFIG.GAME_WIDTH / 2, 8, '0:00', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#666688',
    }).setOrigin(0.5, 0).setDepth(999).setScrollFactor(0);

    // Kill feed
    this.killFeedTexts = [];
  }

  addKillFeed(message, color = '#ffffff') {
    this.killFeed.unshift({ message, color, timer: 3 });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  update(time, delta) {
    const dt = delta / 1000;

    // Multiplayer: sync from server
    if (this.gameMode === 'multiplayer' && this.gameSync) {
      this.gameSync.syncState();
    }

    if (this.gamePhase !== 'playing') {
      this.renderArena();
      this.snakes.forEach(s => s.render());
      this.foods.forEach(f => { f.update(dt); f.render(); });
      return;
    }

    if (this.gameMode === 'solo') {
      // Solo: local game logic
      this.gameTime += dt;

      this.aiControllers.forEach(ai => {
        ai.update(dt, this.snakes, this.foods, this.arena);
      });

      this.snakes.forEach(snake => snake.update(dt));
      this.foods.forEach(food => food.update(dt));

      // Boost trail food spawning (부스트 시 꼬리에서 먹이 떨어뜨리기)
      this.snakes.forEach(snake => {
        if (snake.boostActive && snake.segments.length > CONFIG.BOOST_MIN_LENGTH) {
          snake.boostTrailTimer += dt;
          if (snake.boostTrailTimer >= CONFIG.BOOST_TRAIL_INTERVAL) {
            snake.boostTrailTimer -= CONFIG.BOOST_TRAIL_INTERVAL;
            const tail = snake.segments[snake.segments.length - 1];
            if (tail) {
              const trailFood = new Food(this, tail.x, tail.y, 'boost_trail', snake.color);
              this.foods.push(trailFood);
            }
          }
        } else {
          snake.boostTrailTimer = 0;
        }
      });

      this.resolveCollisions();

      if (this.gameTime > CONFIG.SHRINK_START_TIME) {
        this.shrinkArena(dt);
      }

      this.checkWinCondition();
    } else {
      // Multiplayer: only update visual state (game logic on server)
      this.foods.forEach(food => food.update(dt));
    }

    // --- CAMERA FOLLOW ---
    if (this.playerSnake && this.playerSnake.alive && this.playerSnake.head) {
      this.camTarget.setPosition(this.playerSnake.head.x, this.playerSnake.head.y);
    }

    // --- EFFECTS PHASE ---
    this.particles.update(dt);

    // --- RENDER PHASE ---
    this.renderArena();
    this.foods.forEach(f => f.render());
    this.snakes.forEach(s => s.render());
    this.particleGraphics.clear();
    this.particles.render(this.particleGraphics);
    this.updateHUD();
    this.updateTouchCooldowns();
  }

  resolveCollisions() {
    const aliveSnakes = this.snakes.filter(s => s.alive);

    for (let i = 0; i < aliveSnakes.length; i++) {
      const snakeA = aliveSnakes[i];

      // Wall collision
      if (CollisionSystem.checkWallCollision(snakeA, this.arena)) {
        this.onSnakeDeath(snakeA, 'wall');
        continue;
      }

      // Food collision
      const foodIdx = CollisionSystem.checkFoodCollision(snakeA, this.foods);
      if (foodIdx >= 0) {
        const food = this.foods[foodIdx];
        snakeA.grow(CONFIG.SNAKE_GROWTH_PER_FOOD);
        this.particles.foodCollect(food.x, food.y);
        food.destroy();
        this.foods.splice(foodIdx, 1);
      }

      for (let j = 0; j < aliveSnakes.length; j++) {
        if (i === j) continue;
        const snakeB = aliveSnakes[j];

        // Sword checks (with shield deflection)
        if (snakeA.swordActive) {
          // Check shield deflect first
          if (CollisionSystem.checkShieldDeflect(snakeA, snakeB)) {
            snakeA.swordActive = false;
            this.onDeflect(snakeA, snakeB);
          } else {
            const swordHit = CollisionSystem.checkSwordHit(snakeA, snakeB);
            if (swordHit.hit) {
              // Sword spark at hit point
              const hitbox = snakeA.getSwordHitbox();
              if (hitbox) {
                this.particles.swordSpark(hitbox.x2, hitbox.y2, snakeA.direction.x, snakeA.direction.y);
              }
              if (swordHit.type === 'head') {
                this.screenFx.slowMotion(200);
                this.onSnakeDeath(snakeB, 'sword', snakeA);
              } else if (swordHit.type === 'body') {
                this.onSnakeCut(snakeB, swordHit.segmentIndex, snakeA);
                // 칼로 꼬리 자른 후 짧은 무적 (0.5초)
                snakeA.invincibleTimer = 0.5;
              }
              snakeA.swordActive = false;
            }
          }
        }

        // Head vs opponent body (무적 시간 중에는 무시)
        if (snakeA.invincibleTimer <= 0) {
          const bodyHit = CollisionSystem.checkBodyCollision(snakeA.head, snakeB);
          if (bodyHit >= 0) {
            if (snakeA.shieldActive) {
              // Shield deflects body collision
              this.onDeflect(snakeA, snakeB);
            } else {
              this.onSnakeDeath(snakeA, 'body', snakeB);
            }
          }
        }

        // Head vs head
        if (i < j && CollisionSystem.checkHeadCollision(snakeA, snakeB)) {
          const aShielded = CollisionSystem.isHeadShielded(snakeA);
          const bShielded = CollisionSystem.isHeadShielded(snakeB);

          if (aShielded && !bShielded) {
            this.onSnakeDeath(snakeB, 'headbutt', snakeA);
          } else if (!aShielded && bShielded) {
            this.onSnakeDeath(snakeA, 'headbutt', snakeB);
          } else if (!aShielded && !bShielded) {
            this.onSnakeDeath(snakeA, 'headbutt');
            this.onSnakeDeath(snakeB, 'headbutt');
          }
          // Both shielded = both bounce (no death)
        }
      }
    }
  }

  onSnakeDeath(snake, cause, killer = null) {
    if (!snake.alive) return;
    const headPos = { x: snake.head.x, y: snake.head.y };
    snake.kill();

    // Effects
    this.screenFx.killShake();
    this.screenFx.deathFlash(snake.color.primary);
    this.particles.deathExplosion(headPos.x, headPos.y, snake.color.primary);

    // Convert body to food
    const severed = snake.segments.slice(1);
    this.spawnSeveredFood(severed, snake.color);

    // Score
    if (killer) {
      killer.score++;
      this.addKillFeed(`${killer.name} killed ${snake.name}`, killer.color.primary);
    } else {
      this.addKillFeed(`${snake.name} died (${cause})`, '#888888');
    }

    // NPC respawn
    if (snake !== this.playerSnake && this.gameMode === 'solo') {
      this.scheduleNPCRespawn(snake);
    }
  }

  scheduleNPCRespawn(deadSnake) {
    const snakeIdx = this.snakes.indexOf(deadSnake);
    const aiIdx = this.aiControllers.findIndex(ai => ai.snake === deadSnake);

    this.time.delayedCall(CONFIG.NPC_RESPAWN_DELAY, () => {
      if (this.gamePhase !== 'playing') return;

      // Pick a random new color from all available player colors
      const colorKeys = Object.keys(CONFIG.COLORS).filter(k => k.startsWith('PLAYER_'));
      const randomKey = colorKeys[Math.floor(Math.random() * colorKeys.length)];
      const newColor = CONFIG.COLORS[randomKey];

      // Random spawn position
      const sp = this.getRandomSpawnPoint();

      // Destroy old graphics
      deadSnake.destroy();

      // Create fresh snake with new color
      const newSnake = new Snake(this, sp.x, sp.y, newColor, deadSnake.name);
      newSnake.direction = sp.dir;

      // Replace in snakes array
      if (snakeIdx >= 0) this.snakes[snakeIdx] = newSnake;
      else this.snakes.push(newSnake);

      // Replace AI controller
      const newAI = new AISystem(newSnake, this);
      if (aiIdx >= 0) this.aiControllers[aiIdx] = newAI;
      else this.aiControllers.push(newAI);

      // Update HUD color for that slot
      if (this.scoreTexts[snakeIdx]) {
        this.scoreTexts[snakeIdx].setColor(newColor.primary);
      }

      // Spawn flash
      this.particles.deathExplosion(sp.x, sp.y, newColor.primary);
      this.addKillFeed(`${deadSnake.name} respawned!`, newColor.primary);
    });
  }

  onSnakeCut(target, segmentIndex, attacker) {
    const cutPoint = target.segments[segmentIndex];
    const severed = target.cutAtIndex(segmentIndex);
    this.spawnSeveredFood(severed, target.color);

    attacker.score += 0.5;
    this.addKillFeed(`${attacker.name} cut ${target.name}!`, attacker.color.primary);

    // Effects
    this.screenFx.cutShake();
    if (cutPoint) {
      this.particles.bodyCut(cutPoint.x, cutPoint.y, target.color.primary);
    }
  }

  onDeflect(attacker, defender) {
    this.screenFx.deflectShake();
    this.particles.shieldDeflect(defender.head.x, defender.head.y);
    this.addKillFeed(`${defender.name} deflected ${attacker.name}!`, defender.color.primary);
  }

  shrinkArena(dt) {
    const shrinkAmount = CONFIG.SHRINK_SPEED * dt;
    this.arena.left += shrinkAmount;
    this.arena.top += shrinkAmount;
    this.arena.right -= shrinkAmount;
    this.arena.bottom -= shrinkAmount;

    // Clamp minimum size
    const minHalf = CONFIG.SHRINK_MIN_SIZE / 2;
    const cx = CONFIG.WORLD_WIDTH / 2;
    const cy = CONFIG.WORLD_HEIGHT / 2;
    this.arena.left = Math.min(this.arena.left, cx - minHalf);
    this.arena.right = Math.max(this.arena.right, cx + minHalf);
    this.arena.top = Math.min(this.arena.top, cy - minHalf);
    this.arena.bottom = Math.max(this.arena.bottom, cy + minHalf);
  }

  checkWinCondition() {
    const alive = this.snakes.filter(s => s.alive);

    // Solo mode: player death = game over
    const playerDead = this.gameMode === 'solo' && !this.playerSnake.alive;

    if (alive.length <= 1 || playerDead) {
      this.gamePhase = 'ended';

      const winner = alive.length === 1 ? {
        name: alive[0].name,
        color: alive[0].color.primary
      } : null;

      const scores = this.snakes.map(s => ({
        name: s.name,
        score: Math.floor(s.score),
        color: s.color.primary
      }));

      this.time.delayedCall(1500, () => {
        this.cleanup();
        this.scene.start('GameOverScene', {
          winner,
          scores,
          mode: this.gameMode,
        });
      });
    }
  }

  _drawStaticBackground() {
    const gfx = this.bgGraphics;
    const W = CONFIG.WORLD_WIDTH;
    const H = CONFIG.WORLD_HEIGHT;
    const cx = W / 2, cy = H / 2;

    // Deep space base
    gfx.fillStyle(0x060815, 1.0);
    gfx.fillRect(0, 0, W, H);

    // Nebula clouds (soft color pools)
    const nebulas = [
      { x: cx * 0.35, y: cy * 0.40, r: 1200, c: 0x001166, a: 0.09 },
      { x: cx * 1.65, y: cy * 0.55, r: 1000, c: 0x110044, a: 0.10 },
      { x: cx * 0.50, y: cy * 1.60, r: 1100, c: 0x001133, a: 0.08 },
      { x: cx * 1.55, y: cy * 1.45, r: 950,  c: 0x003322, a: 0.08 },
      { x: cx,        y: cy,        r: 1600, c: 0x000b28, a: 0.12 },
      { x: cx * 0.75, y: cy * 0.75, r: 700,  c: 0x002244, a: 0.09 },
      { x: cx * 1.25, y: cy * 1.25, r: 650,  c: 0x001122, a: 0.08 },
    ];
    for (const n of nebulas) {
      gfx.fillStyle(n.c, n.a);
      gfx.fillCircle(n.x, n.y, n.r);
      gfx.fillStyle(n.c, n.a * 2.2);
      gfx.fillCircle(n.x, n.y, n.r * 0.45);
    }

    // Radial center glow
    gfx.fillStyle(0x0033aa, 0.05);
    gfx.fillCircle(cx, cy, W * 0.45);
    gfx.fillStyle(0x002266, 0.07);
    gfx.fillCircle(cx, cy, W * 0.28);

    // Star field (seeded random for consistency)
    let seed = 54321;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < 1400; i++) {
      const sx = rand() * W;
      const sy = rand() * H;
      const sr = rand() * 2.0 + 0.4;
      const sa = rand() * 0.5 + 0.08;
      const hue = rand() < 0.3 ? 0xaaccff : (rand() < 0.55 ? 0xffffff : 0xffeecc);
      gfx.fillStyle(hue, sa);
      gfx.fillCircle(sx, sy, sr);
    }

    // Dot grid inside arena
    const dotSpacing = 80;
    for (let x = dotSpacing; x < W; x += dotSpacing) {
      for (let y = dotSpacing; y < H; y += dotSpacing) {
        gfx.fillStyle(0x3355bb, 0.045);
        gfx.fillCircle(x, y, 1.5);
      }
    }
  }

  renderArena() {
    const gfx = this.arenaGraphics;
    gfx.clear();

    const t = this.time.now * 0.001;
    const isShrinking = this.gameTime > CONFIG.SHRINK_START_TIME;
    const pulse = Math.sin(t * 3) * 0.5 + 0.5;
    const L = this.arena.left, T = this.arena.top;
    const R = this.arena.right, B = this.arena.bottom;
    const AW = R - L, AH = B - T;
    const WW = CONFIG.WORLD_WIDTH, WH = CONFIG.WORLD_HEIGHT;

    // Dark overlay outside arena boundary
    gfx.fillStyle(0x020208, 0.92);
    gfx.fillRect(0,  0,  WW, T);           // top strip
    gfx.fillRect(0,  B,  WW, WH - B);      // bottom strip
    gfx.fillRect(0,  T,  L,  AH);          // left strip
    gfx.fillRect(R,  T,  WW - R, AH);      // right strip

    if (isShrinking) {
      // ── Danger zone: lava wall ──────────────────────────────
      const lavaAlpha = 0.55 + pulse * 0.30;
      gfx.fillStyle(0x661100, lavaAlpha);
      gfx.fillRect(L - 20, T - 20, AW + 40, 20); // top wall block
      gfx.fillRect(L - 20, B,      AW + 40, 20); // bottom wall block
      gfx.fillRect(L - 20, T,      20, AH);       // left wall block
      gfx.fillRect(R,      T,      20, AH);       // right wall block

      // Danger glow layers
      gfx.lineStyle(30, 0xff1100, 0.10);
      gfx.strokeRect(L, T, AW, AH);
      gfx.lineStyle(14, 0xff3300, 0.22);
      gfx.strokeRect(L, T, AW, AH);
      gfx.lineStyle(6,  0xff5500, 0.70 + pulse * 0.25);
      gfx.strokeRect(L, T, AW, AH);
      gfx.lineStyle(2,  0xff9944, 0.65 + pulse * 0.30);
      gfx.strokeRect(L + 4, T + 4, AW - 8, AH - 8);

      // Red danger overlay outside
      gfx.fillStyle(0xff0000, 0.05 + pulse * 0.04);
      gfx.fillRect(0, 0, WW, T);
      gfx.fillRect(0, B, WW, WH - B);
      gfx.fillRect(0, T, L, AH);
      gfx.fillRect(R, T, WW - R, AH);
    } else {
      // ── Normal: cyan glowing wall ───────────────────────────
      // Outer soft glow
      gfx.lineStyle(50, 0x0033ff, 0.05);
      gfx.strokeRect(L, T, AW, AH);
      gfx.lineStyle(28, 0x0077ff, 0.09);
      gfx.strokeRect(L, T, AW, AH);
      gfx.lineStyle(14, 0x00bbff, 0.18);
      gfx.strokeRect(L, T, AW, AH);
      // Main bright border
      gfx.lineStyle(6, 0x00ffff, 0.85 + pulse * 0.12);
      gfx.strokeRect(L, T, AW, AH);
      // Inner white highlight line
      gfx.lineStyle(2, 0xffffff, 0.45 + pulse * 0.28);
      gfx.strokeRect(L + 4, T + 4, AW - 8, AH - 8);

      // Corner L-brackets
      const cw = 40;
      gfx.lineStyle(5, 0x00ffff, 1.0);
      const corners = [[L, T], [R, T], [L, B], [R, B]];
      for (const [cx2, cy2] of corners) {
        const sx = cx2 === L ? 1 : -1;
        const sy = cy2 === T ? 1 : -1;
        gfx.beginPath();
        gfx.moveTo(cx2 + sx * cw, cy2);
        gfx.lineTo(cx2, cy2);
        gfx.lineTo(cx2, cy2 + sy * cw);
        gfx.strokePath();
      }
      // Corner accent dots
      gfx.lineStyle(0);
      for (const [cx2, cy2] of corners) {
        gfx.fillStyle(0x00ffff, 0.9);
        gfx.fillCircle(cx2, cy2, 5);
        gfx.fillStyle(0xffffff, 0.8);
        gfx.fillCircle(cx2, cy2, 2.5);
      }
    }
  }

  updateHUD() {
    // Update score texts
    this.snakes.forEach((snake, i) => {
      if (this.scoreTexts[i]) {
        const status = snake.alive ? '' : ' [DEAD]';
        this.scoreTexts[i].setText(
          `${snake.name}: ${Math.floor(snake.score)} kills${status}`
        );
        this.scoreTexts[i].setAlpha(snake.alive ? 1 : 0.4);
      }
    });

    // Timer
    const minutes = Math.floor(this.gameTime / 60);
    const seconds = Math.floor(this.gameTime % 60);
    this.timerText.setText(`${minutes}:${seconds.toString().padStart(2, '0')}`);

    // Shrink warning
    if (this.gameTime > CONFIG.SHRINK_START_TIME - 10 && this.gameTime < CONFIG.SHRINK_START_TIME) {
      this.timerText.setColor('#ff3333');
    }

    // Kill feed rendering
    // Remove existing kill feed texts
    this.killFeedTexts.forEach(t => t.destroy());
    this.killFeedTexts = [];

    this.killFeed = this.killFeed.filter(k => {
      k.timer -= 1 / 60;
      return k.timer > 0;
    });

    this.killFeed.forEach((entry, i) => {
      const text = this.add.text(
        CONFIG.GAME_WIDTH - 10, 50 + i * 22,
        entry.message,
        {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: entry.color,
          alpha: Math.min(1, entry.timer),
        }
      ).setOrigin(1, 0).setDepth(999).setScrollFactor(0);
      this.killFeedTexts.push(text);
    });
  }

  updateTouchCooldowns() {
    // Update HTML touch button cooldown overlays
    const swordCd = document.getElementById('sword-cooldown');
    const shieldCd = document.getElementById('shield-cooldown');

    if (swordCd && this.playerSnake) {
      const pct = (this.playerSnake.swordCooldown / CONFIG.SWORD_COOLDOWN) * 100;
      swordCd.style.setProperty('--cooldown', `${pct}%`);
    }
    if (shieldCd && this.playerSnake) {
      const pct = (this.playerSnake.shieldCooldown / CONFIG.SHIELD_COOLDOWN) * 100;
      shieldCd.style.setProperty('--cooldown', `${pct}%`);
    }
  }

  cleanup() {
    this.snakes.forEach(s => s.destroy());
    this.foods.forEach(f => f.destroy());
    this.killFeedTexts.forEach(t => t.destroy());
    if (this.foodSpawnTimer) this.foodSpawnTimer.destroy();
    if (this.particleGraphics) this.particleGraphics.destroy();
    if (this.arenaGraphics) this.arenaGraphics.destroy();
    if (this.bgGraphics) this.bgGraphics.destroy();
    if (this.gameSync) this.gameSync.destroy();
    if (this.network && this.gameMode === 'multiplayer') this.network.disconnect();
  }
}
