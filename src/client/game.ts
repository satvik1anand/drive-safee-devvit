import { Boot } from './scenes/Boot';
import { GameOver } from './scenes/GameOver';
import { DrivingScene } from './scenes/DrivingScene';
import { MainMenu } from './scenes/MainMenu';
import { LeaderboardScene } from './scenes/LeaderboardScene';
import * as Phaser from 'phaser';
import { Game } from 'phaser';
import { Preloader } from './scenes/Preloader';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#0a0a1a',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    width: 360,
    height: 640,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  // @ts-expect-error: Phaser GameConfig types are missing resolution
  resolution: Math.max(1, window.devicePixelRatio),
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scene: [Boot, Preloader, MainMenu, DrivingScene, GameOver, LeaderboardScene],
  dom: {
    createContainer: true,
  },
  disableContextMenu: true,
  audio: {
    noAudio: true,
  },
};


document.addEventListener('DOMContentLoaded', () => {
  new Game({ ...config, parent: 'game-container' });
});
