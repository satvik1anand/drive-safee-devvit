/**
 * DrivingScene.ts — Core game scene for Drive Safe
 *
 * Ported from calm-franklin's RacingScene.js (Phaser 3) and converted to
 * Phaser 4 TypeScript. Extended with:
 *  - Speed control (brake / accelerate via tap-hold regions)
 *  - Speed limit system (60 → 200 km/h progression)
 *  - Rear-end collision if too slow
 *  - Diverse obstacles (potholes, lane endings, road debris, traffic from behind)
 *  - Crash animation with particles + cause indicator
 *  - In-scene HUD (score, speed, speed limit)
 *  - Speed limit notification
 *
 * All UI is rendered via Phaser objects — no React/HTML overlays.
 */

import { Scene } from 'phaser';
import * as Phaser from 'phaser';

// ─── Constants ──────────────────────────────────────────────────────

const LANE_COUNT = 5;
const START_LANE = 2; // Middle of 5 lanes
const LANE_SWITCH_DURATION = 200; // ms
const SWIPE_THRESHOLD = 30; // px
const SWIPE_MAX_TIME = 300; // ms

// Speed (internal units — displayed as km/h via speedToKmh)
const BASE_SPEED = 2;
const SPEED_UNIT_TO_KMH = 15; // 1 internal unit ≈ 15 km/h for display
const AUTO_ACCEL_RATE = 5 / 60; // 5 speed-units/s → per-frame at 60fps
const BRAKE_MIN_RATE = 10 / 60;
const BRAKE_MAX_RATE = 30 / 60;
const BRAKE_RAMP_TIME = 1000; // ms to reach max brake deceleration
const ACCEL_EXTRA_FRACTION = 0.30; // can go 30% above speed limit

// Speed limit progression
const INITIAL_SPEED_LIMIT_KMH = 40;
const SPEED_LIMIT_INCREMENT_KMH = 10;
const SPEED_LIMIT_INCREMENT_DIST = 1500;
const MAX_SPEED_LIMIT_KMH = 120;

// Touch regions for brake/accelerate
const BRAKE_ZONE_FRACTION = 0.40; // bottom 40% = brake
const REACTION_TIME = 1.5; // seconds


// Obstacle types
type ObstacleKind = 'slow_car' | 'fast_car' | 'truck' | 'roadblock' | 'pothole' | 'road_debris' | 'lane_ending';
type CrashCause = 'Hit a slow vehicle' | 'Rear-ended by a fast vehicle' | 'Hit a pothole' | 'Hit road debris' | 'Lane ended' | 'Rear-ended (too slow)';

type ObstacleSprite = Phaser.GameObjects.Sprite & {
  body?: {
    velocity?: {
      x: number;
      y: number;
    } | null;
  } | null;
};

// ─── Scene ──────────────────────────────────────────────────────────

export class DrivingScene extends Scene {
  // Road geometry
  private roadWidth = 0;
  private roadLeft = 0;
    private laneWidth = 0;
  private lanePositions: number[] = [];

  // Road visuals
  private roadTile!: Phaser.GameObjects.TileSprite;
  private pauseText: Phaser.GameObjects.Text | null = null;
  private lastRearEndSpawnTime = 0;
  private playerShadow!: Phaser.GameObjects.Sprite;
    private gameHeight = 0;
  private speedLines: Phaser.GameObjects.Rectangle[] = [];

  // Player
  private player!: Phaser.Physics.Arcade.Sprite;
  private currentLane = START_LANE;
  private isMovingLane = false;
  private pendingLaneSwitch: number | null = null;

  // Speed
  private currentSpeed = BASE_SPEED;
  private speedLimitKmh = INITIAL_SPEED_LIMIT_KMH;
  private speedLimitInternal = INITIAL_SPEED_LIMIT_KMH / SPEED_UNIT_TO_KMH;

  // Input state
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;
  private holdPointerId: number | null = null;
  private holdStartTime = 0;
  private holdRegion: 'brake' | 'accel' | null = null;

  // Scoring
  private score = 0;
  private distanceTraveled = 0;

  // Obstacles
  private obstacles!: Phaser.Physics.Arcade.Group;
  private isFormationActive = false;
  private targetCarCount = 5;
  private targetStationaryCount = 1;
  private obstacleTextureKeys: string[] = ['obstacle_car_0', 'obstacle_car_1', 'obstacle_car_2', 'obstacle_car_3', 'obstacle_car_4'];
  private safeLane = 1;
  private nextSafeLane = 1;
    
  // Game state
  private gameState: 'countdown' | 'playing' | 'crashed' | 'paused' = 'countdown';
  private crashCause: CrashCause = 'Hit a slow vehicle';
  
  // Ghost Data
  private seed: number = 0;
  private ghostEvents: Array<{ d: number, a: string }> = [];
  private isChallengeMode: boolean = false;
  private challengeGhostData: Array<{ d: number, a: string }> = [];
  
  private ghostSprite: Phaser.GameObjects.Sprite | null = null;
  private ghostDistance: number = 0;
  private ghostSpeed: number = BASE_SPEED;
  private ghostLane: number = START_LANE;
  private ghostNextEventIdx: number = 0;
  private ghostHoldRegion: 'brake' | 'accel' | null = null;
  private ghostCrashed: boolean = false;

  // HUD elements
  private scoreEl!: HTMLElement;
  private speedEl!: HTMLElement;
  private limitEl!: HTMLElement;
  private limitNotification: Phaser.GameObjects.Text | null = null;

  constructor() { super('DrivingScene'); }

  init(data: { seed?: number; events?: Array<{ d: number, a: string }> }) {
    if (data && data.seed) {
      this.isChallengeMode = true;
      this.seed = data.seed;
      this.challengeGhostData = data.events || [];
    } else {
      this.isChallengeMode = false;
      this.seed = Date.now();
      this.challengeGhostData = [];
    }
  }

  // ─── Lifecycle ──────────────────────────────────────────────────

  create() {

    // Reset state
    this.isFormationActive = false;
    this.lastRearEndSpawnTime = 0;
    this.score = 0;
    this.distanceTraveled = 0;
    this.currentSpeed = BASE_SPEED;
    this.speedLimitKmh = INITIAL_SPEED_LIMIT_KMH;
    this.speedLimitInternal = INITIAL_SPEED_LIMIT_KMH / SPEED_UNIT_TO_KMH;
    this.currentLane = START_LANE;
    this.isMovingLane = false;
    this.pendingLaneSwitch = null;
    this.gameState = 'countdown';
    this.ghostEvents = [];
    Phaser.Math.RND.sow([this.seed.toString()]);
    
    this.ghostDistance = 0;
    this.ghostSpeed = BASE_SPEED;
    this.ghostLane = START_LANE;
    this.ghostNextEventIdx = 0;
    this.ghostHoldRegion = null;
    this.ghostCrashed = false;
    this.speedLines = [];
    this.safeLane = Phaser.Math.RND.between(0, 2);
    this.nextSafeLane = this.safeLane;
            this.holdPointerId = null; if (this.holdRegion) this.recordEvent(this.holdRegion + '_end'); this.holdRegion = null;
        
    const { width, height } = this.scale;
    

    this.gameHeight = height;

    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // Build the scene
    this.computeRoadGeometry(width);
    this.createRoadBackground(width, height);
    this.createPlayerCar();
    this.createHUD(width);
    this.setupInput();

    // Physics group for obstacles
    this.obstacles = this.physics.add.group({ classType: Phaser.Physics.Arcade.Sprite, runChildUpdate: true });
    this.prepopulatePools();
    this.physics.add.overlap(
      this.player,
      this.obstacles,
      (_player, obstacle) => this.handleObstacleCollision(obstacle as Phaser.Physics.Arcade.Sprite),
      undefined,
      this
    );

    // Countdown
    this.runCountdown();

    // Resize handler
    
  }

  override update(_time: number, delta: number) {
    if (this.gameState === 'crashed' || this.gameState === 'paused') return;

    const dt = delta / 1000; // seconds

    if (this.gameState === 'countdown') {
      // Keep road scrolling and update player shadow during countdown for seamless transition
      this.scrollStripes(dt);
      
      const timeMs = this.time.now;
      const swayOriginX = Math.sin(timeMs * 0.0025) * 0.089;
      this.player.setOrigin(0.5 + swayOriginX, 0.5);

      this.playerShadow.x = this.player.x + 2 - (swayOriginX * 56);
      this.playerShadow.y = this.player.y + 4;
      return;
    }

    // ── Speed control ──
    this.updateSpeed();

    // ── Scroll road ──
    this.scrollStripes(dt);

    // 🚗 Update player shadow 🚗
      const timeMs = this.time.now;
      let swayMultiplier = 1.0;
      if (this.holdRegion === 'accel') {
         swayMultiplier = 0.0;
      }
      const swayOriginX = Math.sin(timeMs * 0.0025) * 0.089 * swayMultiplier;
      this.player.setOrigin(0.5 + swayOriginX, 0.5);

      this.playerShadow.x = this.player.x + 2 - (swayOriginX * 56);
      this.playerShadow.y = this.player.y + 4;
      
      // 💨 Update Speed Lines 💨
      if (this.holdRegion === 'accel' && this.currentSpeed > this.speedLimitInternal * 0.5) {
        if (Math.random() < 0.4) {
           const inactive = this.speedLines.find(l => !l.visible);
           if (inactive) {
              inactive.setPosition(Phaser.Math.Between(0, this.scale.width), -50);
              inactive.height = Phaser.Math.Between(40, 100);
              inactive.alpha = Phaser.Math.FloatBetween(0.2, 0.6);
              inactive.setVisible(true);
           }
        }
      }
      for (const line of this.speedLines) {
        if (line.visible) {
          line.y += dt * this.currentSpeed * 25;
          if (line.y > this.gameHeight + 100) {
             line.setVisible(false);
          }
        }
      }



    // ── Distance & score ──
    const distanceThisFrame = this.currentSpeed * dt * 10;
    this.distanceTraveled += distanceThisFrame;
    this.score += distanceThisFrame + dt * 2; // Distance + time-alive bonus

    // ── Speed limit progression ──
    this.updateSpeedLimit();

    // ── Ghost Update ──
    if (this.isChallengeMode && this.ghostSprite) {
      const gdt = delta / 1000;
      
      const maxSpeed = this.speedLimitInternal * (1 + ACCEL_EXTRA_FRACTION);
      if (this.ghostCrashed) {
         this.ghostSpeed = 0;
      } else if (this.ghostHoldRegion === 'brake') {
         this.ghostSpeed = Math.max(0.5, this.ghostSpeed - BRAKE_MAX_RATE);
      } else if (this.ghostHoldRegion === 'accel') {
         this.ghostSpeed = Math.min(maxSpeed, this.ghostSpeed + AUTO_ACCEL_RATE * 1.5);
      } else {
         if (this.ghostSpeed < this.speedLimitInternal) {
           this.ghostSpeed = Math.min(this.speedLimitInternal, this.ghostSpeed + AUTO_ACCEL_RATE);
         } else if (this.ghostSpeed > this.speedLimitInternal) {
           this.ghostSpeed = Math.max(this.speedLimitInternal, this.ghostSpeed - AUTO_ACCEL_RATE * 0.5);
         }
      }
      
      this.ghostDistance += this.ghostSpeed * gdt * 10;
      
      while (this.ghostNextEventIdx < this.challengeGhostData.length) {
        const ev = this.challengeGhostData[this.ghostNextEventIdx];
        if (!ev || ev.d > this.ghostDistance) break;
        
        if (ev.a === 'lane_left' && this.ghostLane > 0) {
          this.ghostLane--;
          this.tweens.add({ targets: this.ghostSprite, x: this.lanePositions[this.ghostLane], duration: LANE_SWITCH_DURATION, ease: 'Power2' });
        } else if (ev.a === 'lane_right' && this.ghostLane < LANE_COUNT - 1) {
          this.ghostLane++;
          this.tweens.add({ targets: this.ghostSprite, x: this.lanePositions[this.ghostLane], duration: LANE_SWITCH_DURATION, ease: 'Power2' });
        } else if (ev.a === 'brake_start') {
          this.ghostHoldRegion = 'brake';
        } else if (ev.a === 'brake_end') {
          if (this.ghostHoldRegion === 'brake') this.ghostHoldRegion = null;
        } else if (ev.a === 'accel_start') {
          this.ghostHoldRegion = 'accel';
        } else if (ev.a === 'accel_end') {
          if (this.ghostHoldRegion === 'accel') this.ghostHoldRegion = null;
        } else if (ev.a === 'crash') {
          this.ghostSprite.setTint(0xff0000);
          this.ghostSpeed = 0;
          this.ghostCrashed = true;
        }
        
        this.ghostNextEventIdx++;
      }
      
      const distDiff = this.ghostDistance - this.distanceTraveled;
      this.ghostSprite.y = this.gameHeight * 0.5 - (distDiff * 5);
      
      if (this.ghostSprite.y < -100 || this.ghostSprite.y > this.gameHeight + 100) {
         this.ghostSprite.setVisible(false);
      } else {
         this.ghostSprite.setVisible(true);
      }
    }

    // ── Rear-end check ──
    const rearEndThreshold = this.speedLimitInternal * 0.2;
    if (this.currentSpeed < rearEndThreshold) {
      const timeMs = this.time.now;
      if (timeMs - this.lastRearEndSpawnTime > 5000) {
        this.lastRearEndSpawnTime = timeMs;
        this.spawnFastCar(this.currentLane);
      }
    }

    // ── Move obstacles ──
    let index = -1; for(const child of this.obstacles.getChildren()) { if(!child.active) continue; index++; const obs = child;
      const sprite = obs as Phaser.Physics.Arcade.Sprite;
      const kind = sprite.getData('kind') as ObstacleKind;

      // Trailing simulation: Leading car speeds up to match trailing fast car's speed
      let leadingObstacle: ObstacleSprite | null = null;
      let closestDist = Infinity;
      let leadingKind: string = 'slow_car';

      // 1. Scan physics obstacles group
      for (const otherObs of this.obstacles.getChildren()) { if (!otherObs.active) continue;
        const other = otherObs as Phaser.Physics.Arcade.Sprite;
        if (other === sprite) continue;

        // Same lane check (x coordinates close)
        if (Math.abs(sprite.x - other.x) < 10) {
          const otherKind = other.getData('kind') as ObstacleKind;
          const spriteKind = sprite.getData('kind') as ObstacleKind;

          if (spriteKind === 'fast_car' || spriteKind === 'slow_car' || spriteKind === 'truck') {
            // Trailing physics: cars match leading obstacles ahead on the road (other.y < sprite.y)
            if (other.y < sprite.y) {
              const dist = sprite.y - other.y;
              if (dist > 0 && dist < closestDist) {
                closestDist = dist;
                leadingObstacle = other;
                leadingKind = otherKind;
              }
            }
          }
        }
      }

      // 2. Scan lane ending warning posts (non-physics sprites) for crashes ahead

      // Define follow/crashed overlap thresholds
      let threshold = 220; // Safe follow distance for trailing behind other cars (larger than 186 hitbox)
      if (leadingObstacle) {
        if (leadingKind === 'truck') {
           threshold = 340;
        } else if (leadingKind === 'pothole' || leadingKind === 'road_debris' || leadingKind === 'lane_ending' || leadingKind === 'warning_post') {
          threshold = 40; // Overlap significantly (looks like it crashed/stuck on it)
        }
      }

      // Set velocities
      if (leadingObstacle && closestDist < threshold) {
        // Trigger visual crash effects (wobble and particles) for stationary hazards
        if (leadingKind === 'pothole' || leadingKind === 'road_debris' || leadingKind === 'lane_ending' || leadingKind === 'warning_post') {
          if (!sprite.getData('collision_wobble')) {
            sprite.setData('collision_wobble', true);
            sprite.setData('crashed_time', this.time.now);
            sprite.setData('initial_velocity', sprite.body?.velocity.y ?? 0);
            
            // Physics wobble/shake animation
            this.tweens.add({
              targets: sprite,
              angle: { from: -12, to: 12 },
              y: '+=8',
              duration: 80,
              yoyo: true,
              repeat: 2,
              onComplete: () => {
                sprite.setAngle(0);
              }
            });

            // Spawn particles
            this.createDebrisParticles(sprite.x, sprite.y);
          }
        }

        if (leadingObstacle.body && leadingObstacle.body.velocity) {
          sprite.setVelocityY(leadingObstacle.body.velocity.y);
        } else {
          sprite.setVelocityY(this.currentSpeed * 120); // Match road speed
        }
      } else {
        // Reset wobble state if no longer colliding
        if (sprite.getData('collision_wobble')) {
          sprite.setData('collision_wobble', false);
        }

        const slowCarRoadSpeed = this.speedLimitInternal * 0.6; // Cruises at 60% limit
        const fastCarRoadSpeed = this.speedLimitInternal * 1.35; // Cruises at 135% limit

        if (kind === 'fast_car') {
          sprite.setVelocityY((this.currentSpeed - fastCarRoadSpeed) * 120); // Relative speed
        } else if (kind === 'slow_car' || kind === 'truck') {
          sprite.setVelocityY((this.currentSpeed - slowCarRoadSpeed) * 120);  // Relative speed
        } else {
          sprite.setVelocityY(this.currentSpeed * 120); // Stationary (road speed)
        }
      }

      // Override velocity if crashed to stationary
      if (sprite.getData('crashed_time')) {
         const elapsed = this.time.now - sprite.getData('crashed_time');
         const t = Math.min(elapsed / 1000, 1.0);
         const initialV = sprite.getData('initial_velocity') ?? 0;
         const targetV = this.currentSpeed * 120;
         sprite.setVelocityY(initialV + (targetV - initialV) * t);
      }

      // Update obstacle shadow position
      const shadow = sprite.getData('shadow') as Phaser.GameObjects.Sprite | undefined;
      if (shadow) {
        shadow.x = sprite.x + 2;
        shadow.y = sprite.y + 4;
      }

      // Apply gentle obstacle sway (origin offset) out of phase using loop index
      if (kind === 'slow_car' || kind === 'fast_car') {
        const obsSwayOriginX = Math.sin(timeMs * 0.0025 + index) * 0.08; // ±4 pixels sway (4 / 50 = 0.08)
        sprite.setOrigin(0.5 + obsSwayOriginX, 0.5);

        // Align obstacle shadow with the sway
        if (shadow) {
          shadow.x = sprite.x + 2 - (obsSwayOriginX * 50);
        }
      }


    }

    // ── Spawn obstacles ──
    this.updateEventDrivenSpawning();

    // ── Cleanup off-screen ──
    this.cleanupObstacles();

    // ── Update HUD ──
    this.updateHUD();
  }

  // ─── Road Geometry ────────────────────────────────────────────

  private computeRoadGeometry(width: number) {
    this.roadWidth = width;
    this.roadLeft = (width - this.roadWidth) / 2;
        this.laneWidth = this.roadWidth / LANE_COUNT;
    this.lanePositions = [];
    for (let i = 0; i < LANE_COUNT; i++) {
      this.lanePositions.push(this.roadLeft + this.laneWidth * i + this.laneWidth / 2);
    }
  }

  private createRoadBackground(width: number, height: number) {
    const bg = this.add.graphics();
    // Scenery background
    bg.fillStyle(0x0f0f23, 1);
    bg.fillRect(0, 0, width, height);
    bg.destroy();

    // Scrolling Road Texture
    this.roadTile = this.add.tileSprite(width / 2, height / 2, this.roadWidth, height, 'road_pot');
    this.roadTile.setTileScale(this.roadWidth / 1024, 1);
    this.roadTile.setDepth(1);
  }

  private scrollStripes(dt: number) {
    this.roadTile.tilePositionY -= this.currentSpeed * 120 * dt; // Double speed
  }

  // ─── Player Car ───────────────────────────────────────────────

  private createPlayerCar() {
    const { height } = this.scale;


    // Player Shadow
    this.playerShadow = this.add.sprite(
      this.lanePositions[this.currentLane] ?? 0,
      height * 0.5,
      'vehicle_shadows',
      'car_shadow'
    );
    this.playerShadow.setDepth(3);
    this.playerShadow.setDisplaySize(this.laneWidth * 0.8, this.laneWidth * 1.2);
    this.playerShadow.setAlpha(0.4);

    // Player Car
    if (this.isChallengeMode) {
      this.ghostSprite = this.add.sprite(
        this.lanePositions[this.ghostLane] ?? 0,
        this.gameHeight * 0.5,
        'game_elements',
        'playerCar'
      );
      this.ghostSprite.setDepth(4);
      this.ghostSprite.setDisplaySize(this.laneWidth * 0.7, this.laneWidth * 1.1);
      this.ghostSprite.setAlpha(0.3);
      this.ghostSprite.setTint(0x00ffff);
    }
    
    this.player = this.physics.add.sprite(
      this.lanePositions[this.currentLane] ?? 0,
      height * 0.5,
      'game_elements',
      'playerCar'
    );
    this.player.setDepth(5);
    this.player.setDisplaySize(this.laneWidth * 0.7, this.laneWidth * 1.1);
    this.player.setCollideWorldBounds(true);
    this.player.body!.setSize(103, 197);
  }

  // ─── Lane Switching ───────────────────────────────────────────

  private switchLane(targetLane: number) {
    if (this.gameState !== 'playing') return;
    if (targetLane < 0 || targetLane >= LANE_COUNT) return;

    if (this.isMovingLane) {
      // Queue at most one additional swipe
      this.pendingLaneSwitch = targetLane;
      return;
    }

    this.currentLane = targetLane;
    this.isMovingLane = true;

    this.tweens.add({
      targets: this.player,
      x: this.lanePositions[targetLane],
      duration: LANE_SWITCH_DURATION,
      ease: 'Power2',
      onComplete: () => {
        this.isMovingLane = false;
        if (this.pendingLaneSwitch !== null) {
          const pending = this.pendingLaneSwitch;
          this.pendingLaneSwitch = null;
          this.switchLane(pending);
        }
      },
    });
  }

  // ─── Speed Control ────────────────────────────────────────────

  private updateSpeed() {
    const maxSpeed = this.speedLimitInternal * (1 + ACCEL_EXTRA_FRACTION);

    if (this.holdRegion === 'brake') {
      // Brake: decelerate (scales with hold duration)
      const holdDuration = Date.now() - this.holdStartTime;
      const brakeFraction = Math.min(holdDuration / BRAKE_RAMP_TIME, 1);
      const brakeRate = BRAKE_MIN_RATE + (BRAKE_MAX_RATE - BRAKE_MIN_RATE) * brakeFraction;
      this.currentSpeed = Math.max(0.5, this.currentSpeed - brakeRate);

      // Brake sparks
      if (this.game.getFrame() % 4 === 0) {
        this.createBrakeSmoke();
      }
    } else if (this.holdRegion === 'accel') {
      // Accelerate: go up to 20% above limit
      this.currentSpeed = Math.min(maxSpeed, this.currentSpeed + AUTO_ACCEL_RATE * 1.5);

      // Speed up effects
      if (this.game.getFrame() % 3 === 0) {
        this.createSpeedUpEffects();
      }
    } else {
      // Auto-accelerate toward speed limit
      if (this.currentSpeed < this.speedLimitInternal) {
        this.currentSpeed = Math.min(this.speedLimitInternal, this.currentSpeed + AUTO_ACCEL_RATE);
      } else if (this.currentSpeed > this.speedLimitInternal) {
        // Slowly decelerate back to limit when not accelerating
        this.currentSpeed = Math.max(this.speedLimitInternal, this.currentSpeed - AUTO_ACCEL_RATE * 0.5);
      }
    }
  }

  private updateSpeedLimit() {
    const newLimitKmh = Math.min(
      MAX_SPEED_LIMIT_KMH,
      INITIAL_SPEED_LIMIT_KMH + Math.floor(this.distanceTraveled / SPEED_LIMIT_INCREMENT_DIST) * SPEED_LIMIT_INCREMENT_KMH
    );

    if (newLimitKmh > this.speedLimitKmh) {
      this.speedLimitKmh = newLimitKmh;
      this.speedLimitInternal = newLimitKmh / SPEED_UNIT_TO_KMH;
      this.showSpeedLimitNotification(newLimitKmh);
    }
  }

  private showSpeedLimitNotification(kmh: number) {
    if (this.limitNotification) this.limitNotification.destroy();

    const { width } = this.scale;
    this.limitNotification = this.add.text(width / 2, this.gameHeight * 0.25, `SPEED LIMIT: ${
      kmh} km/h`, {
      fontFamily: '"Press Start 2P", monospace',
      fontSize: '8px',
      color: '#fbbf24',
      stroke: '#000000',
      strokeThickness: 3,
      backgroundColor: '#1a1a2ecc',
      padding: { x: 16, y: 8 } as Phaser.Types.GameObjects.Text.TextPadding,
    }).setOrigin(0.5).setDepth(20);

    this.tweens.add({
      targets: this.limitNotification,
      alpha: 0,
      y: this.gameHeight * 0.22,
      duration: 2000,
      delay: 500,
      ease: 'Power2',
      onComplete: () => {
        this.limitNotification?.destroy();
        this.limitNotification = null;
      },
    });
  }

  // ─── Obstacle Spawning ────────────────────────────────────────

  private prepopulatePools() {
    const createObstacle = (kind: string, type: 'car' | 'stationary', texture: string, sizeX: number, sizeY: number, bodyX: number, bodyY: number, hasShadow: boolean) => {
      const c = this.obstacles.create(-1000, -1000, 'game_elements', texture) as Phaser.Physics.Arcade.Sprite;
      c.setActive(false); c.setVisible(false); c.body!.enable = false;
      c.setData('kind', kind);
      c.setData('type', type);
      c.setDisplaySize(this.laneWidth * sizeX, this.laneWidth * sizeY);
      c.body!.setSize(bodyX, bodyY);
      c.setDepth(type === 'car' ? 4 : 2);
      
      if (hasShadow) {
        const shadow = this.add.sprite(-1000, -1000, 'vehicle_shadows', 'car_shadow');
        shadow.setActive(false); shadow.setVisible(false);
        shadow.setDisplaySize(this.laneWidth * 0.8, this.laneWidth * 1.2);
        shadow.setDepth(3);
        shadow.setAlpha(0.4);
        c.setData('shadow', shadow);
      }
    };

    for(let i=0; i<15; i++) createObstacle('slow_car', 'car', 'obstacle_car_0', 0.7, 1.1, 101, 186, true);
    for(let i=0; i<10; i++) createObstacle('fast_car', 'car', 'obstacle_car_1', 0.7, 1.1, 101, 186, true);
    for(let i=0; i<5; i++) createObstacle('truck', 'car', 'truck_0', 0.9, 2.0, 110, 400, true);
    for(let i=0; i<10; i++) createObstacle('pothole', 'stationary', 'pothole', 0.6, 0.6, 96, 175, false);
    for(let i=0; i<10; i++) createObstacle('road_debris', 'stationary', 'debris', 0.6, 0.6, 96, 71, false);
    
    // Initial triggers
    this.triggerSpawnFill('car');
    this.triggerSpawnFill('stationary');
  }

  private triggerSpawnFill(type: 'car' | 'stationary') {
    if (this.gameState !== 'playing') return;
    const target = type === 'car' ? this.targetCarCount : this.targetStationaryCount;
    let activeCount = 0;
    
    // Count active items of this type
    for(const child of this.obstacles.getChildren()) { 
       if(!child.active) continue; 
       if (child.getData('type') === type) {
           if (type === 'car' && child.getData('partOfFormation')) {
              // counted elsewhere for cap
           } else {
              activeCount++;
           }
       }
    }
    if (type === 'car' && this.isFormationActive) activeCount++;

    if (activeCount < target) {
      if (type === 'car') {
         const r = Phaser.Math.RND.frac();
         if (r < 0.6) this.spawnFastCar(this.pickSafeLane());
         else if (r < 0.8) this.spawnTruck(this.pickSafeLane());
         else this.spawnSlowCar(this.pickSafeLane(), 0);
      } else {
         if (Phaser.Math.RND.frac() < 0.5) this.spawnPothole(this.pickSafeLane());
         else this.spawnRoadDebris(this.pickSafeLane());
      }
      
      // Chain with delay
      this.time.delayedCall(Phaser.Math.RND.between(300, 1000), () => this.triggerSpawnFill(type));
    }
  }

  private pickSafeLane(): number {
    return Phaser.Math.RND.between(0, LANE_COUNT - 1);
  }

  private updateEventDrivenSpawning() {
      // Monitor score to increase targets
      const desiredCars = Math.min(10, 5 + Math.floor(this.score / 500));
      const desiredStationary = Math.min(5, 1 + Math.floor(this.score / 500));
      
      if (desiredCars > this.targetCarCount) {
         this.targetCarCount = desiredCars;
         this.triggerSpawnFill('car');
      }
      if (desiredStationary > this.targetStationaryCount) {
         this.targetStationaryCount = desiredStationary;
         this.triggerSpawnFill('stationary');
      }

      // Occasional formation
      if (!this.isFormationActive && Phaser.Math.RND.frac() < 0.002) {
         this.spawnFormation();
      }
  }

  private getSpecificObstacle(kind: string): Phaser.Physics.Arcade.Sprite | null {
      const inactive = this.obstacles.getChildren().find(c => {
           return !c.active && c.getData('kind') === kind;
      }) as Phaser.Physics.Arcade.Sprite | undefined;
       
      if (inactive) {
           // Safely wipe physics states but keep inherent traits
           const shadow = inactive.getData('shadow');
           inactive.data?.reset();
           inactive.setData('kind', kind);
           inactive.setData('type', (kind === 'slow_car' || kind === 'fast_car' || kind === 'truck') ? 'car' : 'stationary');
           if (shadow) inactive.setData('shadow', shadow);
           
           inactive.setActive(true);
           inactive.setVisible(true);
           if (inactive.body) inactive.body.enable = true;
           inactive.setAngle(0);
           inactive.setAlpha(1);
           return inactive;
      }
      return null; 
  }

  private spawnFormation() {
    this.isFormationActive = true;
    const reactionDist = REACTION_TIME * this.currentSpeed * 60;
    this.safeLane = this.nextSafeLane;
    const shift = Phaser.Math.RND.between(-1, 1);
    this.nextSafeLane = Phaser.Math.Clamp(this.safeLane + shift, 0, LANE_COUNT - 1);

    const availableLanes: number[] = [];
    for (let i = 0; i < LANE_COUNT; i++) {
      if (i !== this.safeLane) {
        let isClear = true;
        for(const child of this.obstacles.getChildren()) { if(!child.active) continue; const obs = child as Phaser.Physics.Arcade.Sprite;
          if (Math.abs(obs.x - (this.lanePositions[i] ?? 0)) < 10) {
            if (obs.y > -this.gameHeight * 0.25 && obs.y < this.gameHeight * 0.2) isClear = false;
          }
        }
        if (isClear) availableLanes.push(i);
      }
    }

    if (availableLanes.length === 0) {
      this.isFormationActive = false;
      return;
    }
    Phaser.Math.RND.shuffle(availableLanes);

    const formatType = Phaser.Math.RND.between(0, 3);
    const count = Math.min(3, availableLanes.length);
    const spawnedThisFormation: Phaser.Physics.Arcade.Sprite[] = [];
    
    for (let i = 0; i < count; i++) {
        let obs;
        if (formatType === 1 && Phaser.Math.RND.frac() < 0.5) {
           obs = this.spawnRoadDebris(availableLanes[i] ?? 0);
        } else {
           obs = this.spawnSlowCar(availableLanes[i] ?? 0, reactionDist);
        }
        if (obs) {
           obs.setData('partOfFormation', true);
           spawnedThisFormation.push(obs);
        }
    }
    
    // Stagger logic
    if (formatType <= 1) {
        if (spawnedThisFormation.length >= 2) {
          const second = spawnedThisFormation[1];
          if (second) {
            second.y -= this.gameHeight * 0.2;
            const shadow2 = second.getData('shadow') as Phaser.GameObjects.Sprite | undefined;
            if (shadow2) shadow2.y -= this.gameHeight * 0.2;
          }
        }
        if (spawnedThisFormation.length >= 3) {
          const third = spawnedThisFormation[2];
          if (third) {
            third.y -= this.gameHeight * 0.4;
            const shadow3 = third.getData('shadow') as Phaser.GameObjects.Sprite | undefined;
            if (shadow3) shadow3.y -= this.gameHeight * 0.4;
          }
        }
    }
    this.time.delayedCall(4000, () => {
      this.isFormationActive = false;
      this.triggerSpawnFill('car'); // Fill back if needed
    });
  }

  private spawnTruck(lane: number): Phaser.Physics.Arcade.Sprite | undefined {
    const x = this.lanePositions[lane] ?? 0;
    const obstacle = this.getSpecificObstacle('truck');
    if (!obstacle) return;
    const spawnY = Math.min(-this.gameHeight * 0.15, -300);
    obstacle.setPosition(x, spawnY);
    obstacle.setData('cause', 'Hit a truck');
    obstacle.setData('partOfFormation', false);
    obstacle.setVelocityY(this.currentSpeed * 60);
    const shadow = obstacle.getData('shadow');
    if (shadow) {
       shadow.setActive(true); shadow.setVisible(true); shadow.setPosition(x, spawnY);
    }
    return obstacle;
  }

  private spawnSlowCar(lane: number, _reactionDist: number): Phaser.Physics.Arcade.Sprite | undefined {
    const x = this.lanePositions[lane] ?? 0;
    const obstacle = this.getSpecificObstacle('slow_car');
    if (!obstacle) return;
    
    const textureKey = Phaser.Math.RND.pick(this.obstacleTextureKeys);
    obstacle.setTexture('game_elements', textureKey);

    const spawnY = Math.min(-this.gameHeight * 0.1, -200);
    obstacle.setPosition(x, spawnY);
    obstacle.setData('cause', 'Hit a slow vehicle');
    obstacle.setVelocityY(this.currentSpeed * 60);
    const shadow = obstacle.getData('shadow');
    if (shadow) {
       shadow.setActive(true); shadow.setVisible(true); shadow.setPosition(x, spawnY);
    }
    return obstacle;
  }

  private spawnFastCar(lane: number): Phaser.Physics.Arcade.Sprite | undefined {
    const targetLanes = [0, 1, 2, 3];
    const completelyEmptyLanes = targetLanes.filter(l => {
        let hasObstacles = false;
        for(const child of this.obstacles.getChildren()) { 
          if(!child.active) continue; 
          const obs = child as Phaser.Physics.Arcade.Sprite;
          if (Math.abs(obs.x - (this.lanePositions[l] ?? 0)) < 10) {
             hasObstacles = true;
             break;
          }
        }
        return !hasObstacles;
    });

    if (completelyEmptyLanes.length > 0) {
       lane = Phaser.Math.RND.pick(completelyEmptyLanes);
    } else {
       lane = Phaser.Math.RND.pick([Math.max(0, this.currentLane - 1), Math.min(3, this.currentLane + 1)]);
    }

    const x = this.lanePositions[lane] ?? 0;
    const obstacle = this.getSpecificObstacle('fast_car');
    if (!obstacle) return;
    
    const textureKey = Phaser.Math.RND.pick(this.obstacleTextureKeys);
    obstacle.setTexture('game_elements', textureKey);

    const spawnY = Math.max(this.gameHeight * 1.15, this.gameHeight + 250);
    obstacle.setPosition(x, spawnY);
    obstacle.setData('cause', 'Rear-ended by a fast vehicle');
    obstacle.setVelocityY(-this.currentSpeed * 30);
    const shadow = obstacle.getData('shadow');
    if (shadow) {
       shadow.setActive(true); shadow.setVisible(true); shadow.setPosition(x, spawnY);
    }

    const warning = this.add.sprite(x, this.gameHeight * 0.95, 'warning_sign').setDepth(10);
    warning.setDisplaySize(this.laneWidth * 0.6, this.laneWidth * 0.6);
    this.tweens.add({
      targets: warning,
      alpha: 0,
      duration: 1500,
      onComplete: () => warning.destroy(),
    });
    return obstacle;
  }

  private spawnPothole(lane: number): Phaser.Physics.Arcade.Sprite | undefined {
    const x = this.lanePositions[lane] ?? 0;
    const obstacle = this.getSpecificObstacle('pothole');
    if (!obstacle) return;
    const spawnY = Math.min(-this.gameHeight * 0.05, -150);
    obstacle.setPosition(x, spawnY);
    obstacle.setData('cause', 'Hit a pothole');
    obstacle.setVelocityY(this.currentSpeed * 60);
    return obstacle;
  }

  private spawnRoadDebris(lane: number): Phaser.Physics.Arcade.Sprite | undefined {
    const x = this.lanePositions[lane] ?? 0;
    const obstacle = this.getSpecificObstacle('road_debris');
    if (!obstacle) return;
    const spawnY = Math.min(-this.gameHeight * 0.05, -150);
    obstacle.setPosition(x, spawnY);
    obstacle.setData('cause', 'Hit road debris');
    obstacle.setVelocityY(this.currentSpeed * 60);
    return obstacle;
  }

  private createDebrisParticles(x: number, y: number) {
    for (let i = 0; i < 6; i++) {
      const particle = this.add.circle(x, y, Phaser.Math.RND.between(2, 5), 0x7c2d12, 0.8);
      particle.setDepth(15);
      const angle = Phaser.Math.RND.realInRange(0, Math.PI * 2);
      const speed = Phaser.Math.RND.between(60, 180);
      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        scale: 0.1,
        duration: Phaser.Math.RND.between(300, 600),
        ease: 'Cubic.easeOut',
        onComplete: () => particle.destroy()
      });
    }
  }

  private cleanupObstacles() {
    const destroyObstacle = (s: Phaser.Physics.Arcade.Sprite) => {
        const shadow = s.getData('shadow') as Phaser.GameObjects.Sprite | undefined;
        if (shadow) { shadow.setActive(false); shadow.setVisible(false); }
        s.setActive(false); s.setVisible(false);
        if (s.body) s.body.enable = false;
        
        const type = s.getData('type');
        this.time.delayedCall(Phaser.Math.RND.between(500, 2000), () => {
             this.triggerSpawnFill(type);
        });
    };

    for(const child of this.obstacles.getChildren()) { if(!child.active) continue; const obs = child;
      const sprite = obs as Phaser.Physics.Arcade.Sprite;
      const kind = sprite.getData('kind') as string;
      if (kind === 'fast_car') {
        if (sprite.y < -200) destroyObstacle(sprite);
      } else {
        if (sprite.y > this.gameHeight + 100) destroyObstacle(sprite);
      }
    }
  }
  private handleObstacleCollision(obstacle: Phaser.Physics.Arcade.Sprite) {
    if (this.gameState !== 'playing') return;
    this.crashCause = (obstacle.getData('cause') as CrashCause) ?? 'Hit a slow vehicle';
    this.triggerCrash();
  }

  private triggerCrash() {
    if (this.gameState !== 'playing') return;
    this.gameState = 'crashed'; this.recordEvent('crash');
    if (this.playerShadow) this.playerShadow.destroy();

    // Stop movement
    this.currentSpeed = 0;
    for(const child of this.obstacles.getChildren()) { if(!child.active) continue; const obs = child;
      (obs as Phaser.Physics.Arcade.Sprite).setVelocityY(0);
    }

    // Camera shake
    this.cameras.main.shake(400, 0.03);

    // Flash player
    this.tweens.add({
      targets: this.player,
      alpha: 0.3,
      duration: 100,
      yoyo: true,
      repeat: 3,
    });

    // Crash particles
    this.createCrashParticles();

    // Transition to GameOver after animation
    this.time.delayedCall(1200, () => {
      this.scene.start('GameOver', {
          seed: this.seed,
          ghostEvents: this.ghostEvents,
        score: Math.floor(this.score),
        distance: Math.floor(this.distanceTraveled),
        crashCause: this.crashCause,
      });
    });
  }

  private createCrashParticles() {
    const colors = [0xef4444, 0xf97316, 0xfbbf24, 0xff6b6b, 0xffffff];
    const cx = this.player.x;
    const cy = this.player.y;

    for (let i = 0; i < 20; i++) {
      const color = Phaser.Math.RND.pick(colors);
      const size = Phaser.Math.RND.between(3, 8);
      const particle = this.add.rectangle(cx, cy, size, size, color, 1);
      particle.setDepth(25);

      const angle = Phaser.Math.RND.between(0, 360);
      const distance = Phaser.Math.RND.between(40, 120);
      const targetX = cx + Math.cos(Phaser.Math.DegToRad(angle)) * distance;
      const targetY = cy + Math.sin(Phaser.Math.DegToRad(angle)) * distance;

      this.tweens.add({
        targets: particle,
        x: targetX,
        y: targetY,
        alpha: 0,
        scale: 0.2,
        duration: Phaser.Math.RND.between(300, 800),
        ease: 'Power2',
        delay: Phaser.Math.RND.between(0, 100),
        onComplete: () => particle.destroy(),
      });
    }
  }

  private createBrakeSmoke() {
    const tires = [-16, 16];
    tires.forEach(offset => {
      const smoke = this.add.circle(
        this.player.x + offset + Phaser.Math.RND.between(-4, 4),
        this.player.y + 38,
        Phaser.Math.RND.between(4, 8),
        0xa1a1aa,
        0.4
      );
      smoke.setDepth(4); // Under car

      this.tweens.add({
        targets: smoke,
        alpha: 0,
        scale: 2.5,
        x: smoke.x + Phaser.Math.RND.between(-10, 10),
        y: smoke.y + Phaser.Math.RND.between(40, 80), // drifts back relative to moving player
        duration: Phaser.Math.RND.between(400, 800),
        onComplete: () => smoke.destroy(),
      });
    });
  }

  private createSpeedUpEffects() {
    const exhausts = [-12, 12];
    exhausts.forEach(offset => {
      // Bright cyan turbo puff
      const fire = this.add.circle(
        this.player.x + offset,
        this.player.y + 38,
        Phaser.Math.RND.between(3, 6),
        0x00d2ff,
        0.8
      );
      fire.setDepth(4); // Under car

      this.tweens.add({
        targets: fire,
        alpha: 0,
        scale: 0.2,
        y: fire.y + Phaser.Math.RND.between(15, 30),
        duration: Phaser.Math.RND.between(100, 250),
        onComplete: () => fire.destroy(),
      });
    });
  }

  // ─── HUD ──────────────────────────────────────────────────────

  private createHUD(width: number) {


    // Score (top left)
    this.add.dom(16, 16).createFromHTML('<div style="font-family: \'Press Start 2P\', monospace; font-size: 8px; color: #a1a1aa; text-align: left;">SCORE</div>').setOrigin(0, 0);
    const scoreDom = this.add.dom(16, 32).createFromHTML('<div id="scoreText" style="font-family: \'Press Start 2P\', monospace; font-size: 16px; color: #ffffff; text-align: left;">0</div>').setOrigin(0, 0);
    this.scoreEl = scoreDom.getChildByID('scoreText') as HTMLElement;

    // Speed (top right)
    this.add.dom(width - 16, 16).createFromHTML('<div style="font-family: \'Press Start 2P\', monospace; font-size: 8px; color: #a1a1aa; text-align: right;">SPEED</div>').setOrigin(1, 0);
    const speedDom = this.add.dom(width - 16, 32).createFromHTML('<div id="speedText" style="font-family: \'Press Start 2P\', monospace; font-size: 16px; color: #93c5fd; text-align: right;">60</div>').setOrigin(1, 0);
    this.speedEl = speedDom.getChildByID('speedText') as HTMLElement;

    // Speed limit (top center)
    this.add.dom(width / 2, 16).createFromHTML('<div style="font-family: \'Press Start 2P\', monospace; font-size: 8px; color: #a1a1aa; text-align: center;">LIMIT</div>').setOrigin(0.5, 0);
    const limitDom = this.add.dom(width / 2, 32).createFromHTML('<div id="limitText" style="font-family: \'Press Start 2P\', monospace; font-size: 16px; color: #ef4444; text-align: center;">60</div>').setOrigin(0.5, 0);
    this.limitEl = limitDom.getChildByID('limitText') as HTMLElement;


  }

  private updateHUD() {
    const displayScore = Math.floor(this.score);
    const displaySpeed = Math.round(this.currentSpeed * SPEED_UNIT_TO_KMH);
    if (this.scoreEl) this.scoreEl.innerText = displayScore.toLocaleString();
    if (this.speedEl) this.speedEl.innerText = `${displaySpeed}`;
    if (this.limitEl) this.limitEl.innerText = `${this.speedLimitKmh}`;

    // Color speed based on limit
    if (displaySpeed > this.speedLimitKmh) {
      if (this.speedEl) this.speedEl.style.color = '#ef4444'; // over limit — red
    } else if (displaySpeed < this.speedLimitKmh * 0.6) {
      if (this.speedEl) this.speedEl.style.color = '#f97316'; // dangerously slow — orange
    } else {
      if (this.speedEl) this.speedEl.style.color = '#93c5fd'; // normal — blue
    }
  }

  // ─── Input ────────────────────────────────────────────────────

  private recordEvent(action: string) {
    // Always record so player can share their new run after a challenge
    this.ghostEvents.push({ d: Math.floor(this.distanceTraveled), a: action });
  }

  private setupInput() {
    // Keyboard

    this.input.keyboard!.on('keydown-ESC', () => {
      this.togglePause();
    });

    this.input.keyboard!.on('keydown-LEFT', () => {
      if (this.gameState === 'playing') this.switchLane(this.currentLane - 1); this.recordEvent('lane_left');
    });
    this.input.keyboard!.on('keydown-RIGHT', () => {
      if (this.gameState === 'playing') this.switchLane(this.currentLane + 1); this.recordEvent('lane_right');
    });
    this.input.keyboard!.on('keydown-DOWN', () => {
      if (this.gameState === 'playing' && !this.holdRegion) {
        this.holdRegion = 'brake';
        this.holdStartTime = Date.now();
        this.recordEvent('brake_start');
      }
    });
    this.input.keyboard!.on('keyup-DOWN', () => {
      if (this.holdRegion === 'brake') { this.holdRegion = null; this.recordEvent('brake_end'); }
    });
    this.input.keyboard!.on('keydown-UP', () => {
      if (this.gameState === 'playing' && !this.holdRegion) {
        this.holdRegion = 'accel';
        this.holdStartTime = Date.now();
        this.recordEvent('accel_start');
      }
    });
    this.input.keyboard!.on('keyup-UP', () => {
      if (this.holdRegion === 'accel') { this.holdRegion = null; this.recordEvent('accel_end'); }
    });

    // Touch
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.holdPointerId !== null && this.holdPointerId !== pointer.id) return;
      this.touchStartX = pointer.x;
      this.touchStartY = pointer.y;
      this.touchStartTime = pointer.event.timeStamp;
            this.holdPointerId = pointer.id;

      // Determine hold region
      if (this.gameState === 'playing') {
        const yFrac = pointer.y / this.gameHeight;
        if (yFrac >= (1 - BRAKE_ZONE_FRACTION)) {
          this.holdRegion = 'brake';
        this.holdStartTime = Date.now();
        this.recordEvent('brake_start');
        } else {
          this.holdRegion = 'accel';
        this.holdStartTime = Date.now();
        this.recordEvent('accel_start');
        }
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.holdPointerId) return;
      const dx = pointer.x - this.touchStartX;
      const dy = pointer.y - this.touchStartY;
      const dt = pointer.event.timeStamp - this.touchStartTime;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Check for swipe first
      if (
        this.gameState === 'playing' &&
        distance > SWIPE_THRESHOLD &&
        Math.abs(dx) > Math.abs(dy) &&
        dt < SWIPE_MAX_TIME
      ) {
        if (dx < 0) { this.switchLane(this.currentLane - 1); this.recordEvent('lane_left'); }
        else { this.switchLane(this.currentLane + 1); this.recordEvent('lane_right'); }
      }

      // Release hold
            this.holdPointerId = null; if (this.holdRegion) this.recordEvent(this.holdRegion + '_end'); this.holdRegion = null;
    });

    this.input.on('pointerupoutside', () => {
            this.holdPointerId = null; if (this.holdRegion) this.recordEvent(this.holdRegion + '_end'); this.holdRegion = null;
    });
  }

  // ─── Countdown ────────────────────────────────────────────────

  private togglePause() {
    if (this.gameState === 'playing') {
      this.gameState = 'paused';
      this.physics.world.pause();
      this.tweens.pauseAll();

      const { width, height } = this.scale;
    

      this.pauseText = this.add.text(width / 2, height / 2, "PAUSED\n\n(Press ESC to resume)", {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: '8px',
        color: '#fbbf24',
        align: 'center',
        stroke: '#000000',
        strokeThickness: 4
      }).setOrigin(0.5).setDepth(100);
    } else if (this.gameState === 'paused') {
      this.gameState = 'playing';
      this.physics.world.resume();
      this.tweens.resumeAll();

      if (this.pauseText) {
        this.pauseText.destroy();
        this.pauseText = null;
      }
    }
  }

  private runCountdown() {
    const { width, height } = this.scale;
    


    const countdownText = this.add.text(width / 2, height * 0.35, '3', {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: '24px',
        color: '#ffffff',
        stroke: '#fbbf24',
        strokeThickness: 4,
      }).setOrigin(0.5).setDepth(30);

      const isDesktop = this.sys.game.device.os.desktop;
      const instrText = isDesktop 
        ? "USE ARROWS TO STEER\n\nHOLD ↑ TO ACCEL\n\nHOLD ↓ TO BRAKE"
        : "SWIPE TO STEER\n\nHOLD TOP TO ACCEL\n\nHOLD BOTTOM TO BRAKE";

      const controlsHint = this.add.text(width / 2, height * 0.65, instrText, {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: '8px',
        color: '#ffffff',
        stroke: '#d97706',
        strokeThickness: 3,
        align: 'center',
        lineSpacing: 8
      }).setOrigin(0.5).setDepth(30);

      const tickDown = (val: number) => {
      if (val > 0) {
        countdownText.setText(`${val}`);
        countdownText.setScale(1.3);
        this.tweens.add({
          targets: countdownText,
          scale: 1,
          duration: 400,
          ease: 'Bounce',
        });
        this.time.delayedCall(1000, () => tickDown(val - 1));
      } else {
        countdownText.setText('GO!');
        countdownText.setColor('#22c55e');
        countdownText.setScale(1.5);
        this.tweens.add({
            targets: [countdownText, controlsHint],
            alpha: 0,
            scale: 1.5,
            duration: 600,
            ease: 'Power2',
            onComplete: () => {
              countdownText.destroy();
              controlsHint.destroy();
              this.gameState = 'playing';
            },
          });
      }
    };

    tickDown(3);

    // Resize handler
    const resizeHandler = (gameSize: Phaser.Structs.Size) => {
      this.cameras.resize(gameSize.width, gameSize.height);
    };
    this.scale.on('resize', resizeHandler);
    this.events.once('shutdown', () => {
      this.scale.off('resize', resizeHandler);
    });
  }
}
