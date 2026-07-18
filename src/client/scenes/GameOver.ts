import { showToast, navigateTo } from '@devvit/web/client';
import { Scene } from 'phaser';
import type { PlayerData, ScoreResponse } from '../../shared/api';

export class GameOver extends Scene {
  constructor() {
    super('GameOver');
  }

  create(data: { score: number; distance: number; crashCause: string; seed?: number; ghostEvents?: Array<{ d: number, a: string }> }) {
    const { width, height } = this.scale;

    const score = data?.score ?? 0;
    const distance = data?.distance ?? 0;
    const crashCause = data?.crashCause ?? 'Unknown';

    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // Red flash overlay
    const flash = this.add.rectangle(width / 2, height / 2, width, height, 0xff0000, 0.3);
    this.tweens.add({ targets: flash, alpha: 0, duration: 800, ease: 'Power2' });

    // CRASHED! title
    this.add.dom(width / 2, height * 0.15).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 42px; color: #ef4444; text-align: center; text-shadow: 4px 4px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000;">CRASHED!</div>`
    ).setOrigin(0.5);

    // Crash cause
    this.add.dom(width / 2, height * 0.22).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #f87171; text-align: center;">${crashCause}</div>`
    ).setOrigin(0.5);

    // Score panel
    const panelY = height * 0.38;
    const panelW = width * 0.75;
    const panelH = 120;
    this.add.rectangle(width / 2, panelY, panelW, panelH, 0x1a1a2e, 0.9).setDepth(2);

    this.add.dom(width / 2, panelY - 36).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 10px; color: #a1a1aa; text-align: center;">FINAL SCORE</div>`
    ).setOrigin(0.5);

    this.add.dom(width / 2, panelY - 10).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 20px; color: #fbbf24; text-align: center;">${score.toLocaleString()}</div>`
    ).setOrigin(0.5);

    this.add.dom(width / 2, panelY + 28).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 12px; color: #9ca3af; text-align: center;">Distance: ${Math.floor(distance).toLocaleString()}m</div>`
    ).setOrigin(0.5);

    // Save score and show result
    const statusDom = this.add.dom(width / 2, height * 0.52).createFromHTML(
      `<div id="statusText" style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #6b7280; text-align: center; width: 300px;">Saving...</div>`
    ).setOrigin(0.5);

    void (async () => {
      try {
        const response = await fetch('/api/score', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ score, distance, crashCause }),
        });
        if (response.ok) {
          const result = await response.json() as ScoreResponse;
          
          const el = statusDom.getChildByID('statusText') as HTMLElement;
          if (result.isNewPersonalBest) {
            if (el) { el.innerText = '🏆 NEW PERSONAL BEST!'; el.style.color = '#fbbf24'; }
          } else {
            if (el) { el.innerText = `Personal Best: ${result.personalBest.toLocaleString()}`; el.style.color = '#9ca3af'; }
          }
          
          if (result.tierChanged) {
            const tierUpText = this.add.dom(width / 2, height * 0.57).createFromHTML(
              `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #22c55e; text-align: center; width: 300px;">🚀 TIER UP: ${result.previousTier.toUpperCase()} ➔ ${result.tier.toUpperCase()}</div>`
            ).setOrigin(0.5);
            // We can't tween standard DOM element scale easily in Phaser without wrappers, but we can animate alpha or scale via css
            (tierUpText.node as HTMLElement).style.animation = 'pulse 0.5s 2';
          }
          // Update registry
          const playerData = this.registry.get('playerData') as PlayerData | undefined;
          if (playerData) {
            playerData.personalBest = result.personalBest;
            playerData.tier = result.tier;
            playerData.gamesPlayed = (playerData.gamesPlayed ?? 0) + 1;
            playerData.totalDistance = (playerData.totalDistance ?? 0) + Math.floor(distance);
            this.registry.set('playerData', playerData);
          }
        } else {
          const el = statusDom.getChildByID('statusText') as HTMLElement;
          if (el) { el.innerText = 'Could not save score'; el.style.color = '#ef4444'; }
        }
      } catch {
        const el = statusDom.getChildByID('statusText') as HTMLElement;
        if (el) { el.innerText = 'Could not save score (offline)'; el.style.color = '#ef4444'; }
      }
    })();

    // HOME button
    const shareY = height * 0.73;
    const btnW = width * 0.65;
    const inputElement = this.add.dom(width / 2, shareY - 35).createFromHTML(
      `<input type="text" name="friends" placeholder="Tag friends (comma separated)" style="width: 240px; padding: 12px; font-size: 10px; font-family: 'Press Start 2P', monospace; text-align: center; border-radius: 0px; border: 3px solid #6d28d9; background: #0a0a1a; color: white;">`
    );
    
    const shareBtn = this.add.rectangle(width / 2, shareY, btnW, 40, 0xfbbf24)
      .setDepth(2).setInteractive({ useHandCursor: true });
      
    this.add.dom(width / 2, shareY).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #4c1d95; text-align: center; width: ${btnW - 10}px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none;">SHARE GHOST CHALLENGE 🏎️</div>`
    ).setOrigin(0.5);
    
    shareBtn.on('pointerdown', async () => {
      shareBtn.disableInteractive();
      shareBtn.setFillStyle(0x9ca3af);
      const input = inputElement.getChildByName('friends') as HTMLInputElement;
      const usernames = input ? input.value : '';
      
      try {
        const response = await fetch('/api/share-challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
             score,
             rank: 0,
             usernames,
             seed: data.seed,
             ghostEvents: data.ghostEvents
          })
        });
        if (response.ok) {
           const res = await response.json() as { postUrl?: string };
           showToast('Challenge created successfully! 🏎️');
           if (res.postUrl) {
             navigateTo(res.postUrl);
           }
        } else {
           showToast('Failed to create challenge.');
           shareBtn.setInteractive();
           shareBtn.setFillStyle(0xfbbf24);
        }
      } catch (e) {
         showToast('Error connecting to server.');
         shareBtn.setInteractive();
         shareBtn.setFillStyle(0xfbbf24);
      }
    });

    const homeY = height * 0.88;
    const homeBtnW = width * 0.55;
    const homeBtn = this.add.rectangle(width / 2, homeY, homeBtnW, 50, 0x6d28d9)
      .setDepth(2).setInteractive({ useHandCursor: true });
      
    this.add.dom(width / 2, homeY).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 16px; color: #ffffff; text-align: center; pointer-events: none;">HOME</div>`
    ).setOrigin(0.5);

    homeBtn.on('pointerover', () => homeBtn.setFillStyle(0x7c3aed));
    homeBtn.on('pointerout', () => homeBtn.setFillStyle(0x6d28d9));
    homeBtn.on('pointerdown', () => this.scene.start('MainMenu'));
  }
}
