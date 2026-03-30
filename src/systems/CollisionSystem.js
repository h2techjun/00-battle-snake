import { CONFIG } from '../config.js';

export class CollisionSystem {

  /**
   * Check if a point is inside the arena bounds
   */
  static isOutOfBounds(x, y, arena) {
    const pad = CONFIG.ARENA_PADDING;
    return x < arena.left + pad || x > arena.right - pad ||
           y < arena.top + pad || y > arena.bottom - pad;
  }

  /**
   * Distance between two points
   */
  static distance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Point to line segment distance
   * Returns { distance, closestPoint }
   */
  static pointToLineSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;

    if (lenSq === 0) {
      // Line segment is a point
      const d = Math.sqrt((px - x1) ** 2 + (py - y1) ** 2);
      return { distance: d, closestPoint: { x: x1, y: y1 } };
    }

    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));

    const closestX = x1 + t * dx;
    const closestY = y1 + t * dy;
    const d = Math.sqrt((px - closestX) ** 2 + (py - closestY) ** 2);

    return { distance: d, closestPoint: { x: closestX, y: closestY } };
  }

  /**
   * Check snake head vs food collision
   * Returns food index or -1
   */
  static checkFoodCollision(snake, foods) {
    const head = snake.head;
    const hitRadius = (snake.segmentRadius + CONFIG.FOOD_RADIUS) * 3.5;

    for (let i = 0; i < foods.length; i++) {
      if (!foods[i].alive) continue;
      if (foods[i].spawnDelay > 0) continue;
      if (this.distance(head, foods[i]) < hitRadius) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Check snake head vs another snake's body (excluding head)
   * Returns segment index or -1
   */
  static checkBodyCollision(attackerHead, targetSnake) {
    const hitRadius = CONFIG.SNAKE_SEGMENT_RADIUS * 2;

    // Skip first few segments near head to avoid self-like collisions
    for (let i = 3; i < targetSnake.segments.length; i++) {
      const seg = targetSnake.segments[i];
      if (this.distance(attackerHead, seg) < hitRadius) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Check head-to-head collision between two snakes
   */
  static checkHeadCollision(snakeA, snakeB) {
    const hitRadius = CONFIG.SNAKE_SEGMENT_RADIUS * 2.5;
    return this.distance(snakeA.head, snakeB.head) < hitRadius;
  }

  /**
   * Check sword hit against a target snake
   * Returns { hit, type: 'head'|'body', segmentIndex }
   */
  static checkSwordHit(attacker, target) {
    if (!attacker.swordActive) return { hit: false };

    const hitbox = attacker.getSwordHitbox();
    if (!hitbox) return { hit: false };

    const hitRadius = CONFIG.SNAKE_SEGMENT_RADIUS * 1.5;

    // Check vs head first
    const headDist = this.pointToLineSegment(
      target.head.x, target.head.y,
      hitbox.x1, hitbox.y1, hitbox.x2, hitbox.y2
    );
    if (headDist.distance < hitRadius) {
      return { hit: true, type: 'head', segmentIndex: 0 };
    }

    // Check vs body segments
    for (let i = 1; i < target.segments.length; i++) {
      const seg = target.segments[i];
      const dist = this.pointToLineSegment(
        seg.x, seg.y,
        hitbox.x1, hitbox.y1, hitbox.x2, hitbox.y2
      );
      if (dist.distance < hitRadius) {
        return { hit: true, type: 'body', segmentIndex: i };
      }
    }

    return { hit: false };
  }

  /**
   * Check if a sword hit is deflected by target's shield
   */
  static checkShieldDeflect(attacker, target) {
    if (!target.shieldActive || !attacker.swordActive) return false;

    const hitbox = attacker.getSwordHitbox();
    if (!hitbox) return false;

    const dist = this.pointToLineSegment(
      target.head.x, target.head.y,
      hitbox.x1, hitbox.y1, hitbox.x2, hitbox.y2
    );

    return dist.distance < CONFIG.SHIELD_RADIUS;
  }

  /**
   * Check if head collision is shielded
   */
  static isHeadShielded(snake) {
    return snake.shieldActive;
  }

  /**
   * Check wall collision
   */
  static checkWallCollision(snake, arena) {
    return this.isOutOfBounds(snake.head.x, snake.head.y, arena);
  }
}
