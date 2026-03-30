import { CONFIG } from '../config.js';

export class AISystem {
  constructor(snake, scene) {
    this.snake = snake;
    this.scene = scene;
    this.reactionTimer = 0;
    this.targetFood = null;
  }

  update(dt, snakes, foods, arena) {
    if (!this.snake.alive) return;

    this.reactionTimer -= dt;
    if (this.reactionTimer > 0) return;
    this.reactionTimer = CONFIG.AI_REACTION_DELAY + Math.random() * 0.1;

    const head = this.snake.head;
    const dir = this.snake.direction;
    const lookAhead = CONFIG.AI_LOOK_AHEAD;

    // 1. DANGER AVOIDANCE (highest priority)
    const dangerDir = this.checkDanger(head, dir, snakes, arena, lookAhead);
    if (dangerDir) {
      this.snake.setDirection(dangerDir.x, dangerDir.y);
      return;
    }

    // 2. ATTACK (medium priority)
    const enemies = snakes.filter(s => s !== this.snake && s.alive);
    for (const enemy of enemies) {
      const dist = this.dist(head, enemy.head);

      // Use sword if enemy head is close and aligned
      if (dist < CONFIG.SWORD_RANGE * 2 && this.snake.swordCooldown <= 0) {
        const toEnemy = { x: enemy.head.x - head.x, y: enemy.head.y - head.y };
        const dot = toEnemy.x * dir.x + toEnemy.y * dir.y;
        if (dot > 0) { // Enemy is in front
          this.snake.activateSword();
        }
      }

      // Use shield if enemy sword is active and close
      if (enemy.swordActive && dist < CONFIG.SWORD_RANGE * 3) {
        if (this.snake.shieldCooldown <= 0) {
          this.snake.activateShield();
        }
      }

      // Chase enemy if aggressive
      if (Math.random() < CONFIG.AI_AGGRESSIVENESS && dist < lookAhead * 2) {
        const chaseDir = this.getDirectionToward(head, enemy.head);
        if (chaseDir && !this.isDirectionDangerous(head, chaseDir, snakes, arena)) {
          this.snake.setDirection(chaseDir.x, chaseDir.y);
          return;
        }
      }
    }

    // 3. FOOD SEEKING (low priority)
    const nearestFood = this.findNearestFood(head, foods);
    if (nearestFood) {
      const foodDir = this.getDirectionToward(head, nearestFood);
      if (foodDir && !this.isDirectionDangerous(head, foodDir, snakes, arena)) {
        this.snake.setDirection(foodDir.x, foodDir.y);
        return;
      }
    }

    // 4. Random turn to avoid being too predictable
    if (Math.random() < 0.05) {
      const randomDir = this.getRandomSafeDirection(head, snakes, arena);
      if (randomDir) {
        this.snake.setDirection(randomDir.x, randomDir.y);
      }
    }
  }

  checkDanger(head, dir, snakes, arena, lookAhead) {
    // Check forward
    const futureX = head.x + dir.x * lookAhead;
    const futureY = head.y + dir.y * lookAhead;

    const pad = CONFIG.ARENA_PADDING + CONFIG.SNAKE_SEGMENT_RADIUS;
    const isWallAhead =
      futureX < arena.left + pad || futureX > arena.right - pad ||
      futureY < arena.top + pad || futureY > arena.bottom - pad;

    const isBodyAhead = this.isBodyInPath(head, dir, lookAhead, snakes);

    if (isWallAhead || isBodyAhead) {
      // Try turning left or right
      const leftDir = { x: dir.y, y: -dir.x };
      const rightDir = { x: -dir.y, y: dir.x };

      const leftSafe = !this.isDirectionDangerous(head, leftDir, snakes, arena);
      const rightSafe = !this.isDirectionDangerous(head, rightDir, snakes, arena);

      if (leftSafe && rightSafe) {
        return Math.random() < 0.5 ? leftDir : rightDir;
      }
      if (leftSafe) return leftDir;
      if (rightSafe) return rightDir;

      // Both blocked, try reversing (desperation)
      return { x: -dir.x, y: -dir.y };
    }

    return null;
  }

  isBodyInPath(head, dir, distance, snakes) {
    const steps = 5;
    const stepDist = distance / steps;

    for (let s = 1; s <= steps; s++) {
      const checkX = head.x + dir.x * stepDist * s;
      const checkY = head.y + dir.y * stepDist * s;

      for (const snake of snakes) {
        if (snake === this.snake || !snake.alive) continue;
        for (let i = 0; i < snake.segments.length; i++) {
          const seg = snake.segments[i];
          const dx = checkX - seg.x;
          const dy = checkY - seg.y;
          if (dx * dx + dy * dy < (CONFIG.SNAKE_SEGMENT_RADIUS * 3) ** 2) {
            return true;
          }
        }
      }
    }
    return false;
  }

  isDirectionDangerous(head, dir, snakes, arena) {
    const checkDist = CONFIG.SNAKE_SPEED * 0.5; // half second ahead
    const futureX = head.x + dir.x * checkDist;
    const futureY = head.y + dir.y * checkDist;

    const pad = CONFIG.ARENA_PADDING + CONFIG.SNAKE_SEGMENT_RADIUS * 2;
    if (futureX < arena.left + pad || futureX > arena.right - pad ||
        futureY < arena.top + pad || futureY > arena.bottom - pad) {
      return true;
    }

    return this.isBodyInPath(head, dir, checkDist, snakes);
  }

  getDirectionToward(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;

    if (Math.abs(dx) > Math.abs(dy)) {
      return { x: dx > 0 ? 1 : -1, y: 0 };
    } else {
      return { x: 0, y: dy > 0 ? 1 : -1 };
    }
  }

  findNearestFood(head, foods) {
    let nearest = null;
    let minDist = Infinity;

    for (const food of foods) {
      if (!food.alive) continue;
      const d = this.dist(head, food);
      if (d < minDist) {
        minDist = d;
        nearest = food;
      }
    }
    return nearest;
  }

  getRandomSafeDirection(head, snakes, arena) {
    const dirs = [
      { x: 1, y: 0 }, { x: -1, y: 0 },
      { x: 0, y: 1 }, { x: 0, y: -1 }
    ];
    const safe = dirs.filter(d => !this.isDirectionDangerous(head, d, snakes, arena));
    return safe.length > 0 ? safe[Math.floor(Math.random() * safe.length)] : null;
  }

  dist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
