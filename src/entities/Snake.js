import { CONFIG } from '../config.js';

export class Snake {
  constructor(scene, x, y, color, name = 'Player') {
    this.scene = scene;
    this.name = name;
    this.color = color;
    this.alive = true;
    this.score = 0;
    this.growthPending = 0;

    this.speed = CONFIG.SNAKE_SPEED;
    this.direction = { x: 1, y: 0 };
    this.queuedDirection = null;
    this.segmentRadius = CONFIG.SNAKE_SEGMENT_RADIUS;
    this.segmentSpacing = CONFIG.SNAKE_SEGMENT_SPACING;

    this.segments = [];
    for (let i = 0; i < CONFIG.SNAKE_INITIAL_LENGTH; i++) {
      this.segments.push({ x: x - i * this.segmentSpacing, y });
    }

    this.swordActive = false;
    this.swordTimer = 0;
    this.swordCooldown = 0;
    this.shieldActive = false;
    this.shieldTimer = 0;
    this.shieldCooldown = 0;
    this.boostActive = false;
    this.boostTrailTimer = 0;
    this._boostDrainAccum = 0;

    // 칼로 적 꼬리 자른 후 짧은 무적 시간
    this.invincibleTimer = 0;

    // 눈 애니메이션 상태
    this._blinkTimer = 2 + Math.random() * 4;
    this._blinkPhase = 0; // 0=open, 1=closing, 2=closed, 3=opening
    this._blinkAmount = 0; // 0=fully open, 1=fully closed
    this._chompTimer = 0;  // > 0 이면 입 벌리는 중
    this._pupilOffsetX = 0;
    this._pupilOffsetY = 0;

    this.glowGraphics = scene.add.graphics().setDepth(10);
    this.graphics    = scene.add.graphics().setDepth(11);
    this.eyeGraphics = scene.add.graphics().setDepth(13);

    // Head sprite (tinted SVG)
    if (scene.textures.exists('snake_head')) {
      const headR = CONFIG.SNAKE_SEGMENT_RADIUS * 1.60;
      this.headSprite = scene.add.image(x, y, 'snake_head')
        .setDepth(12)
        .setDisplaySize(headR * 2.7, headR * 2.7);
    } else {
      this.headSprite = null;
    }

    this._parseColors();
    if (this.headSprite) {
      this.headSprite.setTint(this._headColor);
    }
  }

  _parseColors() {
    const hex2num = h => parseInt(h.replace('#', ''), 16);
    this._coreColor = hex2num(this.color.primary);
    this._glowColor = hex2num(this.color.glow);

    const r = (this._coreColor >> 16) & 0xff;
    const g = (this._coreColor >>  8) & 0xff;
    const b =  this._coreColor        & 0xff;

    // 밝은 머리 색상
    this._headColor = (Math.min(255, r + 55) << 16) |
                      (Math.min(255, g + 55) <<  8) |
                       Math.min(255, b + 55);

    // 교대 색상 (비늘 패턴)
    this._altColor  = (Math.max(0, r - 28) << 16) |
                      (Math.max(0, g - 28) <<  8) |
                       Math.max(0, b - 28);

    // 아웃라인
    this._outlineColor = (Math.max(0, r - 110) << 16) |
                         (Math.max(0, g - 110) <<  8) |
                          Math.max(0, b - 110);

    // 하이라이트 (매우 밝은 버전)
    this._highlightColor = (Math.min(255, r + 100) << 16) |
                           (Math.min(255, g + 100) <<  8) |
                            Math.min(255, b + 100);

    // 배 색상 (중심선 하이라이트)
    this._bellyColor = (Math.min(255, r + 80) << 16) |
                       (Math.min(255, g + 80) <<  8) |
                        Math.min(255, b + 80);
  }

  get head() { return this.segments[0]; }
  get body()  { return this.segments.slice(1); }

  setDirection(dx, dy) {
    if (this.direction.x === -dx && this.direction.y === -dy) return;
    if (this.direction.x ===  dx && this.direction.y ===  dy) return;
    this.queuedDirection = { x: dx, y: dy };
  }

  activateSword() {
    if (this.swordCooldown > 0 || this.swordActive || !this.alive) return false;
    this.swordActive = true;
    this.swordTimer  = CONFIG.SWORD_DURATION;
    this.swordCooldown = CONFIG.SWORD_COOLDOWN;
    return true;
  }

  activateShield() {
    if (this.shieldCooldown > 0 || this.shieldActive || !this.alive) return false;
    this.shieldActive = true;
    this.shieldTimer  = CONFIG.SHIELD_DURATION;
    this.shieldCooldown = CONFIG.SHIELD_COOLDOWN;
    return true;
  }

  activateBoost(active) {
    if (!this.alive) return;
    if (active && this.segments.length <= CONFIG.BOOST_MIN_LENGTH) return;
    this.boostActive = active;
  }

  getSwordHitbox() {
    if (!this.swordActive) return null;
    const h = this.head;
    return {
      x1: h.x, y1: h.y,
      x2: h.x + this.direction.x * CONFIG.SWORD_RANGE,
      y2: h.y + this.direction.y * CONFIG.SWORD_RANGE,
    };
  }

  grow(amount) {
    this.growthPending += amount;
    this._chompTimer = 0.25; // 입 벌리기 트리거
  }

  cutAtIndex(index) {
    if (index <= 0 || index >= this.segments.length) return [];
    return this.segments.splice(index);
  }

  kill() {
    this.alive = false;
    this.boostActive = false;
    this.graphics.clear();
    this.glowGraphics.clear();
  }

  update(dt) {
    if (!this.alive) return;

    if (this.queuedDirection) {
      this.direction = this.queuedDirection;
      this.queuedDirection = null;
    }

    const speed = this.boostActive
      ? this.speed * CONFIG.BOOST_SPEED_MULTIPLIER
      : this.speed;

    const newHead = {
      x: this.head.x + this.direction.x * speed * dt,
      y: this.head.y + this.direction.y * speed * dt,
    };
    this.segments.unshift(newHead);

    if (this.boostActive) {
      // 최소 길이 도달 시 부스트 즉시 중단
      if (this.segments.length <= CONFIG.BOOST_MIN_LENGTH) {
        this.boostActive = false;
        this._boostDrainAccum = 0;
        this.segments.pop(); // 머리 추가 대응
      } else {
        // 기본 1개 pop (머리 추가에 대응 - 길이 유지)
        this.segments.pop();
        // 추가 드레인 (부스트 소모 - 누적 방식)
        this._boostDrainAccum += CONFIG.BOOST_DRAIN_RATE * dt;
        const drain = Math.floor(this._boostDrainAccum);
        this._boostDrainAccum -= drain;
        for (let d = 0; d < drain; d++) {
          if (this.segments.length > CONFIG.BOOST_MIN_LENGTH) this.segments.pop();
          else { this.boostActive = false; this._boostDrainAccum = 0; break; }
        }
      }
    } else if (this.growthPending > 0) {
      this.growthPending--;
    } else {
      this.segments.pop();
    }

    for (let i = 1; i < this.segments.length; i++) {
      const prev = this.segments[i - 1];
      const curr = this.segments[i];
      const dx = curr.x - prev.x, dy = curr.y - prev.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > this.segmentSpacing) {
        const r = this.segmentSpacing / dist;
        curr.x = prev.x + dx * r;
        curr.y = prev.y + dy * r;
      }
    }

    if (this.swordActive) {
      this.swordTimer -= dt;
      if (this.swordTimer <= 0) { this.swordActive = false; this.swordTimer = 0; }
    }
    if (this.swordCooldown > 0) this.swordCooldown = Math.max(0, this.swordCooldown - dt);

    if (this.shieldActive) {
      this.shieldTimer -= dt;
      if (this.shieldTimer <= 0) { this.shieldActive = false; this.shieldTimer = 0; }
    }
    if (this.shieldCooldown > 0) this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);

    // ── 눈 깜빡임 업데이트 ──
    this._blinkTimer -= dt;
    if (this._blinkTimer <= 0 && this._blinkPhase === 0) {
      this._blinkPhase = 1; // 닫기 시작
    }
    if (this._blinkPhase === 1) {
      this._blinkAmount = Math.min(1, this._blinkAmount + dt * 12);
      if (this._blinkAmount >= 1) { this._blinkPhase = 2; this._blinkAmount = 1; }
    } else if (this._blinkPhase === 2) {
      // 잠깐 닫힌 상태 유지
      this._blinkTimer += dt;
      if (this._blinkTimer > -0.06) { this._blinkPhase = 3; }
    } else if (this._blinkPhase === 3) {
      this._blinkAmount = Math.max(0, this._blinkAmount - dt * 10);
      if (this._blinkAmount <= 0) {
        this._blinkPhase = 0;
        this._blinkAmount = 0;
        this._blinkTimer = 2.5 + Math.random() * 5;
      }
    }

    // 먹기 애니메이션
    if (this._chompTimer > 0) this._chompTimer = Math.max(0, this._chompTimer - dt);
  }

  // ─── RENDER ──────────────────────────────────────────────────────────────────
  render() {
    if (!this.alive) {
      this.graphics.clear();
      this.glowGraphics.clear();
      this.eyeGraphics.clear();
      if (this.headSprite) this.headSprite.setVisible(false);
      return;
    }

    if (this.headSprite) this.headSprite.setVisible(true);

    const gfx  = this.graphics;
    const glow = this.glowGraphics;
    const eyeGfx = this.eyeGraphics;
    gfx.clear();
    glow.clear();
    eyeGfx.clear();

    const n = this.segments.length;
    if (n < 1) return;

    const segR = this.segmentRadius;
    const ms   = this.scene.time.now;

    // ── 은은한 바디 글로우 (항상) ────────────────────────
    glow.lineStyle(segR * 3.5, this._glowColor, 0.06);
    this._drawSmoothPath(glow, 0, Math.min(n, 20));

    // ── BOOST TRAIL GLOW ────────────────────────────────
    if (this.boostActive) {
      glow.lineStyle(segR * 7, this._glowColor, 0.18);
      this._drawSmoothPath(glow, 0, Math.min(n, 12));
      glow.lineStyle(segR * 3, 0xffffff, 0.12);
      this._drawSmoothPath(glow, 0, Math.min(n, 8));

      for (let i = 1; i < Math.min(n, 10); i++) {
        const seg = this.segments[i];
        const fade = (1 - i / 10);
        glow.fillStyle(this._glowColor, fade * 0.35);
        glow.fillCircle(seg.x, seg.y, segR * 1.2 * fade);
      }
    }

    // ── CONNECTED BODY (부드러운 연결 바디) ──────────────
    this._drawConnectedBody(gfx, segR, n, ms);

    // ── HEAD ─────────────────────────────────────────────
    this._drawHead(gfx, glow, segR, ms);

    // ── EYES ────────────────────────────────────────────
    this._drawAnimatedEyes(eyeGfx, ms);

    // ── SWORD (tongue attack) ─────────────────────────────
    const head = this.segments[0];
    const headR = segR * 1.60;
    if (this.swordActive)  this._drawTongueAttack(gfx, glow, head, headR);

    // ── SHIELD ────────────────────────────────────────────
    if (this.shieldActive) this._drawShield(gfx, gfx, head, ms * 0.001);

    // ── COOLDOWN ARCS ────────────────────────────────────
    this._drawCooldowns(eyeGfx, head);
  }

  // ── 부드러운 연결 바디 렌더링 ──────────────────────────────────────────────
  _drawConnectedBody(gfx, segR, n, ms) {
    if (n < 2) return;

    for (let i = n - 1; i >= 1; i--) {
      const seg  = this.segments[i];
      const prev = this.segments[i - 1];
      const ratio = i / (n - 1);
      const r = segR * (1.0 - ratio * 0.35);
      const nextSeg = this.segments[Math.min(i + 1, n - 1)];

      // 세그먼트 간 연결 채우기 (이전 세그먼트와)
      const dx = prev.x - seg.x;
      const dy = prev.y - seg.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > 0.1 && i > 0) {
        const prevR = segR * (1.0 - ((i - 1) / (n - 1)) * 0.35);
        // 연결부 그림자
        gfx.lineStyle(Math.max(r, prevR) * 2 + 2, 0x000000, 0.15);
        gfx.lineBetween(seg.x + 1.5, seg.y + 2.5, prev.x + 1.5, prev.y + 2.5);
        // 연결부 아웃라인
        gfx.lineStyle(Math.max(r, prevR) * 2 + 4, this._outlineColor, 0.75);
        gfx.lineBetween(seg.x, seg.y, prev.x, prev.y);
        // 연결부 본체
        gfx.lineStyle(Math.max(r, prevR) * 2, i % 2 === 0 ? this._coreColor : this._altColor, 1.0);
        gfx.lineBetween(seg.x, seg.y, prev.x, prev.y);
      }

      // ── 세그먼트 원 ──
      // 그림자
      gfx.fillStyle(0x000000, 0.20);
      gfx.fillCircle(seg.x + 1.5, seg.y + 2.5, r * 0.92);

      // 아웃라인
      gfx.fillStyle(this._outlineColor, 0.78);
      gfx.fillCircle(seg.x, seg.y, r + 2.5);

      // 메인 색상
      gfx.fillStyle(i % 2 === 0 ? this._coreColor : this._altColor, 1.0);
      gfx.fillCircle(seg.x, seg.y, r);

      // ── 3D 셰이딩 (원통형 깊이감) ──
      // 가장자리 어둡게 (앰비언트 오클루전)
      const angle = Math.atan2(seg.y - nextSeg.y, seg.x - nextSeg.x);
      gfx.lineStyle(r * 0.35, this._outlineColor, 0.25);
      gfx.beginPath();
      gfx.arc(seg.x, seg.y, r * 0.80, angle + 0.5, angle + Math.PI - 0.5, false);
      gfx.strokePath();

      // 중심선 하이라이트 (배 부분 - 이동 방향 수직)
      if (r > 5) {
        const perpX = -dy / (dist || 1);
        const perpY =  dx / (dist || 1);
        gfx.fillStyle(this._bellyColor, 0.35);
        gfx.fillCircle(seg.x, seg.y, r * 0.45);

        // 상단 스펙큘러 하이라이트
        gfx.fillStyle(0xffffff, 0.28);
        gfx.fillCircle(seg.x - r * 0.22, seg.y - r * 0.25, r * 0.32);
        gfx.fillStyle(0xffffff, 0.12);
        gfx.fillCircle(seg.x + r * 0.15, seg.y - r * 0.18, r * 0.18);
      }

      // ── 비늘 패턴 (다이아몬드) ──
      if (r > 7 && i % 3 === 0) {
        const scaleAngle = angle;
        const sn = Math.sin(scaleAngle), cs = Math.cos(scaleAngle);
        const sr = r * 0.35;

        gfx.lineStyle(1.2, this._outlineColor, 0.22);
        // 다이아몬드 모양
        gfx.beginPath();
        gfx.moveTo(seg.x + cs * sr, seg.y + sn * sr);
        gfx.lineTo(seg.x - sn * sr * 0.5, seg.y + cs * sr * 0.5);
        gfx.lineTo(seg.x - cs * sr, seg.y - sn * sr);
        gfx.lineTo(seg.x + sn * sr * 0.5, seg.y - cs * sr * 0.5);
        gfx.closePath();
        gfx.strokePath();
      }
    }
  }

  // ── 머리 렌더링 (업그레이드) ───────────────────────────────────────────────
  _drawHead(gfx, glow, segR, ms) {
    const head  = this.segments[0];
    const headR = segR * 1.60;
    const fx = this.direction.x, fy = this.direction.y;
    const px = -fy, py = fx;

    // 머리 글로우
    glow.fillStyle(this._glowColor, 0.10);
    glow.fillCircle(head.x, head.y, headR * 2.2);

    // 그림자
    gfx.fillStyle(0x000000, 0.30);
    gfx.fillCircle(head.x + 2, head.y + 3.5, headR * 1.0);

    // 아웃라인 (두꺼운)
    gfx.fillStyle(this._outlineColor, 0.90);
    gfx.fillCircle(head.x, head.y, headR + 3.5);

    if (this.headSprite) {
      const angle = Math.atan2(fy, fx);
      this.headSprite.setPosition(head.x, head.y);
      this.headSprite.setRotation(angle);
    } else {
      // 프로시저럴 머리
      gfx.fillStyle(this._headColor, 1.0);
      gfx.fillCircle(head.x, head.y, headR);

      // 3D 셰이딩
      gfx.fillStyle(this._bellyColor, 0.30);
      gfx.fillCircle(head.x - fx * headR * 0.1, head.y - fy * headR * 0.1, headR * 0.55);

      // 스펙큘러 하이라이트
      gfx.fillStyle(0xffffff, 0.30);
      gfx.fillCircle(
        head.x - headR * 0.25 - fx * headR * 0.15,
        head.y - headR * 0.25 - fy * headR * 0.15,
        headR * 0.38
      );
      gfx.fillStyle(0xffffff, 0.15);
      gfx.fillCircle(
        head.x + headR * 0.12,
        head.y - headR * 0.18,
        headR * 0.20
      );
    }

    // ── 코구멍 ──
    const noseOffset = headR * 0.75;
    const noseSep = headR * 0.20;
    for (let side = -1; side <= 1; side += 2) {
      const nx = head.x + fx * noseOffset + px * noseSep * side;
      const ny = head.y + fy * noseOffset + py * noseSep * side;
      gfx.fillStyle(this._outlineColor, 0.60);
      gfx.fillCircle(nx, ny, 2.0);
    }

    // ── 입 (먹을 때 벌어짐) ──
    const mouthOpen = this._chompTimer > 0 ? Math.sin(this._chompTimer / 0.25 * Math.PI) * 0.8 : 0;
    if (mouthOpen > 0.1) {
      const mouthX = head.x + fx * headR * 0.85;
      const mouthY = head.y + fy * headR * 0.85;
      const mouthR = headR * 0.45 * mouthOpen;

      gfx.fillStyle(0x220000, 0.90);
      gfx.fillCircle(mouthX, mouthY, mouthR);
      // 혀
      gfx.fillStyle(0xff6688, 0.80);
      gfx.fillCircle(mouthX + fx * mouthR * 0.3, mouthY + fy * mouthR * 0.3, mouthR * 0.5);
    } else {
      // 미소 선
      const smileX = head.x + fx * headR * 0.55;
      const smileY = head.y + fy * headR * 0.55;
      const smileAngle = Math.atan2(fy, fx);
      gfx.lineStyle(1.5, this._outlineColor, 0.45);
      gfx.beginPath();
      gfx.arc(smileX, smileY, headR * 0.35, smileAngle + 0.3, smileAngle + Math.PI - 0.3, true);
      gfx.strokePath();
    }

    // ── 머리 위 비늘 패턴 (작은 호) ──
    const headScaleAngle = Math.atan2(fy, fx);
    for (let i = 0; i < 3; i++) {
      const sa = headScaleAngle + Math.PI + (i - 1) * 0.7;
      const sx = head.x + Math.cos(sa) * headR * 0.45;
      const sy = head.y + Math.sin(sa) * headR * 0.45;
      gfx.lineStyle(1.0, this._outlineColor, 0.18);
      gfx.beginPath();
      gfx.arc(sx, sy, headR * 0.22, sa - 0.8, sa + 0.8, false);
      gfx.strokePath();
    }
  }

  // ── 애니메이션 눈 ──────────────────────────────────────────────────────────
  _drawAnimatedEyes(gfx, ms) {
    const head = this.segments[0];
    const segR = this.segmentRadius;
    const headR = segR * 1.60;
    const fx = this.direction.x, fy = this.direction.y;
    const px = -fy, py = fx;

    const eyeFwd  = headR * 0.28;
    const eyeSide = headR * 0.48;
    const eyeR    = headR * 0.44;
    const irisR   = eyeR  * 0.65;
    const pupilR  = eyeR  * 0.35;

    const blink = this._blinkAmount;

    for (let side = -1; side <= 1; side += 2) {
      const ex = head.x + fx * eyeFwd + px * eyeSide * side;
      const ey = head.y + fy * eyeFwd + py * eyeSide * side;

      // 아웃라인
      gfx.fillStyle(this._outlineColor, 1.0);
      gfx.fillCircle(ex, ey, eyeR + 2.2);

      if (blink > 0.9) {
        // 완전히 감은 눈 (선)
        gfx.fillStyle(this._outlineColor, 0.6);
        gfx.fillCircle(ex, ey, eyeR);
        gfx.lineStyle(2.5, this._headColor, 1.0);
        const lineLen = eyeR * 0.7;
        gfx.lineBetween(
          ex - px * lineLen * side, ey - py * lineLen * side,
          ex + px * lineLen * side, ey + py * lineLen * side
        );
      } else {
        // 흰자 (깜빡임 시 찌그러짐)
        const eyeScaleY = 1.0 - blink * 0.8;
        gfx.fillStyle(0xffffff, 1.0);
        // 타원 시뮬레이션 (여러 원으로)
        if (eyeScaleY < 0.9) {
          for (let dy = -2; dy <= 2; dy++) {
            const yOff = dy * eyeR * 0.15;
            const rScale = Math.sqrt(1 - (dy * 0.2) * (dy * 0.2)) * eyeScaleY;
            if (rScale > 0) {
              gfx.fillCircle(ex, ey + yOff * (1 - eyeScaleY), eyeR * rScale);
            }
          }
        } else {
          gfx.fillCircle(ex, ey, eyeR);
        }

        // 홍채 (살짝 이동 방향 쪽으로)
        const irisX = ex + fx * irisR * 0.25;
        const irisY = ey + fy * irisR * 0.25;
        gfx.fillStyle(0x2255cc, 1.0);
        gfx.fillCircle(irisX, irisY, irisR * (1 - blink * 0.4));

        // 홍채 안쪽 그라디언트
        gfx.fillStyle(0x1133aa, 0.6);
        gfx.fillCircle(irisX, irisY, irisR * 0.65 * (1 - blink * 0.4));

        // 동공
        gfx.fillStyle(0x080811, 1.0);
        gfx.fillCircle(
          irisX + fx * pupilR * 0.2,
          irisY + fy * pupilR * 0.2,
          pupilR * (1 - blink * 0.5)
        );

        // 반사광 (큰거)
        gfx.fillStyle(0xffffff, 0.95);
        gfx.fillCircle(
          ex - px * eyeR * 0.15 * side - fx * eyeR * 0.05,
          ey - py * eyeR * 0.15 * side - fy * eyeR * 0.05,
          eyeR * 0.26
        );
        // 반사광 (작은거)
        gfx.fillStyle(0xffffff, 0.60);
        gfx.fillCircle(
          ex + px * eyeR * 0.18 * side + fx * eyeR * 0.15,
          ey + py * eyeR * 0.18 * side + fy * eyeR * 0.15,
          eyeR * 0.12
        );

        // 눈 위 눈썹 릿지
        gfx.lineStyle(2.0, this._outlineColor, 0.40);
        const browAngle = Math.atan2(fy, fx) + side * 0.4;
        gfx.beginPath();
        gfx.arc(ex, ey, eyeR + 3.5, browAngle - 0.6, browAngle + 0.6, false);
        gfx.strokePath();
      }
    }
  }

  _drawSmoothPath(gfx, start, end) {
    if (end - start < 2) return;
    gfx.beginPath();
    gfx.moveTo(this.segments[start].x, this.segments[start].y);
    for (let i = start + 1; i < end; i++) {
      gfx.lineTo(this.segments[i].x, this.segments[i].y);
    }
    gfx.strokePath();
  }

  _drawPath(gfx, start, end) {
    this._drawSmoothPath(gfx, start, end);
  }

  // 혀 공격 (칼 대신)
  _drawTongueAttack(gfx, glow, head, headR) {
    const fx = this.direction.x, fy = this.direction.y;
    const px = -fy, py = fx;
    const progress = this.swordTimer / CONFIG.SWORD_DURATION;
    const extend   = 1 - progress;

    const bx = head.x + fx * headR;
    const by = head.y + fy * headR;
    const tongueLen  = CONFIG.SWORD_RANGE * (0.25 + extend * 0.75);
    const forkLen    = headR * 1.2;
    const forkSpread = headR * 0.55 * (0.4 + extend * 0.6);

    const mx = bx + fx * tongueLen;
    const my = by + fy * tongueLen;

    glow.lineStyle(headR * 1.4, 0xff1144, 0.12 * progress);
    glow.lineBetween(bx, by, mx, my);
    glow.lineStyle(headR * 0.9, 0xff3366, 0.22 * progress);
    glow.lineBetween(bx, by, mx, my);

    gfx.lineStyle(headR * 0.60, 0xcc0033, 0.95 * progress);
    gfx.lineBetween(bx, by, mx, my);
    gfx.lineStyle(headR * 0.25, 0xff6688, progress);
    gfx.lineBetween(bx, by, mx, my);

    const fork1x = mx + fx * forkLen + px * forkSpread;
    const fork1y = my + fy * forkLen + py * forkSpread;
    const fork2x = mx + fx * forkLen - px * forkSpread;
    const fork2y = my + fy * forkLen - py * forkSpread;

    glow.lineStyle(headR * 0.85, 0xff1144, 0.18 * progress);
    glow.lineBetween(mx, my, fork1x, fork1y);
    glow.lineBetween(mx, my, fork2x, fork2y);

    gfx.lineStyle(headR * 0.55, 0xcc0033, 0.90 * progress);
    gfx.lineBetween(mx, my, fork1x, fork1y);
    gfx.lineBetween(mx, my, fork2x, fork2y);
    gfx.lineStyle(headR * 0.20, 0xff6688, progress);
    gfx.lineBetween(mx, my, fork1x, fork1y);
    gfx.lineBetween(mx, my, fork2x, fork2y);

    glow.fillStyle(0xff0033, progress * 0.5);
    glow.fillCircle(fork1x, fork1y, headR * 0.60);
    glow.fillCircle(fork2x, fork2y, headR * 0.60);
    gfx.fillStyle(0xff4477, progress * 0.90);
    gfx.fillCircle(fork1x, fork1y, headR * 0.32);
    gfx.fillCircle(fork2x, fork2y, headR * 0.32);
    gfx.fillStyle(0xffffff, progress * 0.70);
    gfx.fillCircle(fork1x, fork1y, headR * 0.14);
    gfx.fillCircle(fork2x, fork2y, headR * 0.14);
  }

  // 프리미엄 방패
  _drawShield(gfx, _unused, head, t) {
    const r     = CONFIG.SHIELD_RADIUS;
    const pulse = 0.60 + Math.sin(t * 9) * 0.35;
    const rot   =  t * 1.4;
    const rot2  = -t * 0.9;

    gfx.fillStyle(0x0044cc, 0.10);
    gfx.fillCircle(head.x, head.y, r * 2.0);
    gfx.fillStyle(0x1166ff, 0.14);
    gfx.fillCircle(head.x, head.y, r * 1.55);
    gfx.fillStyle(0x44aaff, 0.18);
    gfx.fillCircle(head.x, head.y, r * 1.15);

    gfx.fillStyle(0x2255ff, 0.12 + pulse * 0.08);
    gfx.fillCircle(head.x, head.y, r);

    gfx.lineStyle(2.0, 0x88ddff, pulse * 0.70);
    this._strokeHex(gfx, head.x, head.y, r * 1.25, rot);
    gfx.lineStyle(4.0, 0x55ccff, pulse * 1.0);
    this._strokeHex(gfx, head.x, head.y, r, rot);
    gfx.lineStyle(2.5, 0xaaddff, pulse * 0.75);
    this._strokeHex(gfx, head.x, head.y, r * 0.70, rot2);

    gfx.lineStyle(1.5, 0x99eeff, 0.60 * pulse);
    gfx.strokeCircle(head.x, head.y, r * 0.50);
    gfx.lineStyle(1.0, 0xccffff, 0.45 * pulse);
    gfx.strokeCircle(head.x, head.y, r * 0.30);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rot;
      const vx = head.x + Math.cos(a) * r;
      const vy = head.y + Math.sin(a) * r;
      const sp = 0.5 + Math.sin(t * 14 + i * 1.05) * 0.5;
      gfx.fillStyle(0x88ddff, sp * 0.55);
      gfx.fillCircle(vx, vy, 7);
      gfx.fillStyle(0xffffff, sp * 0.95);
      gfx.fillCircle(vx, vy, 3.5);
    }

    gfx.fillStyle(0xaaeeff, 0.22 * pulse);
    gfx.fillCircle(head.x, head.y, r * 0.24);
    gfx.fillStyle(0xffffff, 0.35 * pulse);
    gfx.fillCircle(head.x, head.y, r * 0.11);
  }

  _strokeHex(gfx, cx, cy, r, rotation) {
    gfx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rotation;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      i === 0 ? gfx.moveTo(x, y) : gfx.lineTo(x, y);
    }
    gfx.strokePath();
  }

  _drawCooldowns(gfx, head) {
    const ay = head.y - this.segmentRadius * 3.2;
    const by = head.y + this.segmentRadius * 3.2;

    if (this.swordCooldown > 0 && !this.swordActive) {
      const pct = 1 - this.swordCooldown / CONFIG.SWORD_COOLDOWN;
      gfx.lineStyle(2.5, 0x333333, 0.5);
      gfx.strokeCircle(head.x, ay, 5.5);
      gfx.lineStyle(2.5, 0xff8833, 0.9);
      gfx.beginPath();
      gfx.arc(head.x, ay, 5.5, Phaser.Math.DegToRad(-90), Phaser.Math.DegToRad(-90 + 360 * pct), false);
      gfx.strokePath();
    }
    if (this.shieldCooldown > 0 && !this.shieldActive) {
      const pct = 1 - this.shieldCooldown / CONFIG.SHIELD_COOLDOWN;
      gfx.lineStyle(2.5, 0x333333, 0.5);
      gfx.strokeCircle(head.x, by, 5.5);
      gfx.lineStyle(2.5, 0x4488ff, 0.9);
      gfx.beginPath();
      gfx.arc(head.x, by, 5.5, Phaser.Math.DegToRad(-90), Phaser.Math.DegToRad(-90 + 360 * pct), false);
      gfx.strokePath();
    }
  }

  destroy() {
    this.graphics.destroy();
    this.glowGraphics.destroy();
    this.eyeGraphics.destroy();
    if (this.headSprite) {
      this.headSprite.destroy();
      this.headSprite = null;
    }
  }
}
