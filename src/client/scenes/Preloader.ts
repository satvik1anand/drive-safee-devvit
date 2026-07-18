import { Scene } from 'phaser';
import type { PlayerInitResponse } from '../../shared/api';

export class Preloader extends Scene {
  constructor() {
    super('Preloader');
  }

    preload() {
    this.load.image('road', 'assets/road.png');
    this.load.image('game_elements', 'assets/game elements.png');
    this.load.image('vehicle_shadows', 'assets/vehicleShadows.png');
  }

  create() {

    const { width, height } = this.scale;

    // Dark background
    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // Title
    this.add.text(width / 2, height * 0.35, 'DRIVE SAFE', {
      fontFamily: '"Press Start 2P", monospace',
      fontSize: '28px',
      color: '#fbbf24',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5);

    // Loading text
    const loadingText = this.add.text(width / 2, height * 0.45, 'Loading...', {
      fontFamily: '"Press Start 2P", monospace',
      fontSize: '8px',
      color: '#a1a1aa',
    }).setOrigin(0.5);

    // Progress bar
    const barWidth = width * 0.6;
    const barHeight = 6;
    const barX = (width - barWidth) / 2;
    const barY = height * 0.52;

    this.add.rectangle(barX + barWidth / 2, barY, barWidth, barHeight)
      .setStrokeStyle(1, 0x444444);

    const progressBar = this.add.rectangle(barX, barY, 0, barHeight - 2, 0xfbbf24)
      .setOrigin(0, 0.5);

    // Create a power-of-two canvas for the road to allow WebGL wrapping/scrolling
    if (!this.textures.exists('road_pot')) {
      const img = this.textures.get('road').getSourceImage();
      if (img instanceof HTMLImageElement || img instanceof HTMLCanvasElement) {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, 1024, 512);
        }
        this.textures.addCanvas('road_pot', canvas);
      }
    }

    // Slice elements from game_elements spritesheet
    const ge = this.textures.get('game_elements');
    ge.add('playerCar', 0, 240, 448, 108, 202);
    // Left-aligned trucks as requested
    ge.add('truck_0', 0, 764, 0, 119, 419);
    ge.add('truck_1', 0, 905, 0, 119, 419);
    // All available cars
    ge.add('obstacle_car_0', 0, 0, 0, 108, 206);
    ge.add('obstacle_car_1', 0, 120, 0, 108, 206);
    ge.add('obstacle_car_2', 0, 240, 0, 108, 206);
    ge.add('obstacle_car_3', 0, 358, 0, 108, 206);
    ge.add('obstacle_car_4', 0, 0, 228, 108, 206);
    ge.add('obstacle_car_5', 0, 120, 228, 108, 206);
    ge.add('obstacle_car_6', 0, 240, 228, 108, 206);
    ge.add('obstacle_car_7', 0, 358, 228, 108, 206);
    ge.add('obstacle_car_8', 0, 480, 261, 108, 206); // police car
    ge.add('pothole', 0, 483, 486, 125, 124);
    ge.add('debris', 0, 626, 553, 113, 106);
    ge.add('warning_post', 0, 595, 265, 52, 206);

    // Slice shadow from vehicle_shadows
    const vs = this.textures.get('vehicle_shadows');
    vs.add('car_shadow', 0, 10, 10, 116, 206);

    // Keep vector textures for UI warning_sign and barrier
    if (!this.textures.exists('warning_sign')) {
      const gfx = this.add.graphics();
      gfx.fillStyle(0xf59e0b, 1);
      gfx.fillTriangle(20, 5, 5, 35, 35, 35);
      gfx.fillStyle(0x000000, 1);
      gfx.fillRect(18, 14, 4, 12);
      gfx.fillRect(18, 29, 4, 4);
      gfx.generateTexture('warning_sign', 40, 40);
      gfx.destroy();
    }

    if (!this.textures.exists('barrier')) {
      const gfx = this.add.graphics();
      gfx.fillStyle(0xef4444, 1);
      gfx.fillRect(0, 0, 120, 16);
      gfx.fillStyle(0xfbbf24, 1);
      for (let s = 0; s < 6; s++) {
        gfx.fillRect(s * 20, 0, 10, 16);
      }
      gfx.generateTexture('barrier', 120, 16);
      gfx.destroy();
    }

    // Fetch player data
    void (async () => {
      try {
        progressBar.width = barWidth * 0.3;
        loadingText.setText('Connecting...');

        const response = await fetch('/api/player');
        progressBar.width = barWidth * 0.7;
        loadingText.setText('Loading profile...');

        if (response.ok) {
          const data = await response.json() as PlayerInitResponse;
          this.registry.set('playerData', data.player);
          this.registry.set('dailyLeaderboard', data.dailyLeaderboard);
          this.registry.set('postData', data.postData);
        } else {
          // Default player data if API fails
          this.registry.set('playerData', {
            username: 'Player',
            personalBest: 0,
            totalDistance: 0,
            tier: 'unranked',
            gamesPlayed: 0,
          });
        }

        progressBar.width = barWidth;
        loadingText.setText('Ready!');

        this.time.delayedCall(300, () => {
          this.scene.start('MainMenu');
        });
      } catch (error) {
        console.error('Failed to load player data:', error);
        this.registry.set('playerData', {
          username: 'Player',
          personalBest: 0,
          totalDistance: 0,
          tier: 'unranked',
          gamesPlayed: 0,
        });
        progressBar.width = barWidth;
        loadingText.setText('Ready! (offline mode)');
        this.time.delayedCall(500, () => {
          this.scene.start('MainMenu');
        });
      }
    })();

    // Handle resize
    
  }
}
