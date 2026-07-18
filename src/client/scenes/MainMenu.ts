import { Scene } from 'phaser';
import * as Phaser from 'phaser';
import type { PlayerData } from '../../shared/api';

export class MainMenu extends Scene {
  private roadTile!: Phaser.GameObjects.TileSprite;

  constructor() {
    super('MainMenu');
  }

  create() {
    const { width, height } = this.scale;


    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // Draw road background
    this.drawRoad(width, height);

    // Get player data
    const playerData = this.registry.get('playerData') as PlayerData | undefined;
    const personalBest = playerData?.personalBest ?? 0;
    const tier = playerData?.tier ?? 'unranked';
    const username = playerData?.username ?? 'Player';

    // Semi-transparent overlay so text is readable
    this.add.rectangle(width / 2, height / 2, width, height, 0x0a0a1a, 0.7).setDepth(1);

    // Title
    this.add.dom(width / 2, height * 0.12).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 20px; color: #fbbf24; text-align: center; line-height: 1.2; text-shadow: 2px 2px 0 #000;">DRIVE</div>`
    ).setOrigin(0.5);

    this.add.dom(width / 2, height * 0.18).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 20px; color: #ffffff; text-align: center; line-height: 1.2; text-shadow: 2px 2px 0 #000;">SAFE</div>`
    ).setOrigin(0.5);

    // Subtitle
    this.add.dom(width / 2, height * 0.23).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 7.5px; color: #a1a1aa; text-align: center; text-shadow: 1px 1px 0 #000;">How long can you survive?</div>`
    ).setOrigin(0.5);

    // Welcome
    this.add.dom(width / 2, height * 0.30).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #d1d5db; text-align: center; text-shadow: 1px 1px 0 #000;">Welcome, ${username}</div>`
    ).setOrigin(0.5);

    // Stats box
    const statsY = height * 0.36;
    const statsW = width * 0.7;
    const statsH = 60;
    this.add.rectangle(width / 2, statsY, statsW, statsH, 0x1a1a2e, 0.9)
      .setDepth(2); // no border!

    // Tier badge color
    const tierColors: Record<string, string> = {
      unranked: '#6b7280',
      bronze: '#cd7f32',
      silver: '#c0c0c0',
      gold: '#ffd700',
      platinum: '#00cec9',
      diamond: '#b9f2ff',
    };
    const tierColorHex = tierColors[tier] ?? '#6b7280';

    this.add.dom(width / 2 - statsW / 2 + 16, statsY - 12).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #a1a1aa; text-align: left;">BEST</div>`
    ).setOrigin(0, 0);

    this.add.dom(width / 2 - statsW / 2 + 16, statsY + 2).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 20px; color: #fbbf24; text-align: left;">${personalBest.toLocaleString()}</div>`
    ).setOrigin(0, 0);

    this.add.dom(width / 2 + statsW / 2 - 16, statsY - 12).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #a1a1aa; text-align: right;">TIER</div>`
    ).setOrigin(1, 0);

    this.add.dom(width / 2 + statsW / 2 - 16, statsY + 2).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: ${tierColorHex}; text-align: right;">${tier.toUpperCase()}</div>`
    ).setOrigin(1, 0);
    
    const postData = this.registry.get('postData');
    let isChallenge = false;
    let challengeAuthor = '';
    
    if (postData && postData.type === 'ghost_challenge' && postData.author !== username) {
      isChallenge = true;
      challengeAuthor = postData.author;
    }

    // PLAY button
    const playY = height * 0.50;
    const playW = isChallenge ? width * 0.85 : width * 0.55;
    const playH = isChallenge ? 80 : 56;
    const playBg = this.add.rectangle(width / 2, playY, playW, playH, isChallenge ? 0xef4444 : 0x6d28d9)
      .setDepth(2).setInteractive({ useHandCursor: true });
    
    const playText = isChallenge ? '⚔️ CHALLENGE ' + challengeAuthor.toUpperCase() : '▶  PLAY';
    const playFontSize = isChallenge ? '12px' : '20px';
    
    this.add.dom(width / 2, playY).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: ${playFontSize}; color: #ffffff; text-align: center; width: ${playW - 20}px; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word;">${playText}</div>`
    ).setOrigin(0.5);

    playBg.on('pointerover', () => { playBg.setFillStyle(isChallenge ? 0xdc2626 : 0x7c3aed); });
    playBg.on('pointerout', () => { playBg.setFillStyle(isChallenge ? 0xef4444 : 0x6d28d9); });
    playBg.on('pointerdown', async () => { 
       if (isChallenge) {
         try {
           const res = await fetch('/api/ghost/' + challengeAuthor);
           const ghostData = await res.json();
           this.scene.start('DrivingScene', { seed: ghostData.seed, events: ghostData.events });
         } catch (e) {
           console.error('Failed to load ghost', e);
           this.scene.start('DrivingScene'); // fallback to normal
         }
       } else {
         this.scene.start('DrivingScene'); 
       }
    });

    // LEADERBOARD button
    const lbY = height * 0.59;
    const lbBg = this.add.rectangle(width / 2, lbY, playW, 44, 0x1a1a2e)
      .setDepth(2).setInteractive({ useHandCursor: true });
    
    this.add.dom(width / 2, lbY).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 12px; color: #fbbf24; text-align: center; width: ${playW - 20}px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">🏆 LEADERBOARD</div>`
    ).setOrigin(0.5);

    lbBg.on('pointerover', () => { lbBg.setFillStyle(0x252545); });
    lbBg.on('pointerout', () => { lbBg.setFillStyle(0x1a1a2e); });
    lbBg.on('pointerdown', () => { this.scene.start('LeaderboardScene'); });

    // Instructions
    const instrY = height * 0.72;
    this.add.dom(width / 2, instrY - 24).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #ffffff; text-align: center; text-shadow: 1px 1px 0 #000;">HOW TO PLAY</div>`
    ).setOrigin(0.5);

    const isDesktop = this.sys.game.device.os.desktop;
    const instructions = isDesktop ? [
      '🚗  Use ← → to change lanes',
      '🛑  Hold ↓ to brake',
      '⚡  Hold ↑ to accelerate',
      '💀  Dodge traffic, potholes & debris',
      '🐌  Don\'t go too slow or you\'ll get rear-ended!'
    ] : [
      '🚗  Swipe left/right to change lanes',
      '🛑  Hold bottom of screen to brake',
      '⚡  Hold top of screen to accelerate',
      '💀  Dodge traffic, potholes & debris',
      '🐌  Don\'t go too slow or you\'ll get rear-ended!'
    ];
    instructions.forEach((text, i) => {
      this.add.dom(width / 2, instrY + 6 + i * 24).createFromHTML(
        `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #9ca3af; text-align: center; width: ${width - 40}px; text-shadow: 1px 1px 0 #000;">${text}</div>`
      ).setOrigin(0.5);
    });

    // Animate stripes
    this.time.addEvent({
      delay: 16,
      callback: () => this.scrollStripes(),
      loop: true,
    });
  }

  private drawRoad(width: number, height: number) {
    const roadWidth = width;

    // Scenery background
    const bg = this.add.graphics();
    bg.fillStyle(0x0f0f23, 1);
    bg.fillRect(0, 0, width, height);
    bg.destroy();

    // Scrolling Road Texture
    this.roadTile = this.add.tileSprite(width / 2, height / 2, roadWidth, height, 'road_pot');
    this.roadTile.setTileScale(roadWidth / 1024, 1);
    this.roadTile.setDepth(0);

    // Cruise Car in Background (Depth 0.5 is underneath overlay at Depth 1)
    const bgShadow = this.add.sprite(width / 2 + 2, height * 0.65 + 4, 'vehicle_shadows', 'car_shadow');
    bgShadow.setDisplaySize(56, 80);
    bgShadow.setAlpha(0.4);
    bgShadow.setDepth(0.2);

    const bgCar = this.add.sprite(width / 2, height * 0.65, 'game_elements', 'playerCar');
    bgCar.setDisplaySize(56, 80);
    bgCar.setDepth(0.5);

    // Sway car and shadow slightly to make them feel active
    this.tweens.add({
      targets: [bgCar, bgShadow],
      x: '+=8',
      duration: 2500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  private scrollStripes() {
    // Scroll at constant speed (2 pixels per frame equivalent)
    this.roadTile.tilePositionY -= 4; // Double speed
  }
}
