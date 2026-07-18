import { Scene } from 'phaser';
import * as Phaser from 'phaser';

import type { LeaderboardResponse } from '../../shared/api';
import { showToast, navigateTo } from '@devvit/web/client';

export class LeaderboardScene extends Scene {
  private activeTab: 'alltime' | 'daily' = 'alltime';
  private loadingText!: Phaser.GameObjects.DOMElement;
  private entriesContainer!: Phaser.GameObjects.Container;

  constructor() {
    super('LeaderboardScene');
  }

  create() {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(0x0a0a16);

    // Subtle background particles
    for (let i = 0; i < 20; i++) {
      const p = this.add.circle(Phaser.Math.Between(0, width), Phaser.Math.Between(0, height), Phaser.Math.Between(1, 3), 0x6d28d9, Phaser.Math.FloatBetween(0.1, 0.4));
      this.tweens.add({
        targets: p,
        y: '-=50',
        alpha: 0,
        duration: Phaser.Math.Between(3000, 6000),
        repeat: -1,
        yoyo: true,
      });
    }

    this.entriesContainer = this.add.container(0, 0);

    // Title
    this.add.dom(width / 2, height * 0.08).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 26px; color: #ffffff; text-align: center;">🏆 LEADERBOARD</div>`
    ).setOrigin(0.5);

    // Tab buttons
    this.createTabs();

    // Loading text
    this.loadingText = this.add.dom(width / 2, height * 0.45).createFromHTML(
      `<div id="loadingText" style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #9ca3af; text-align: center;">Loading...</div>`
    ).setOrigin(0.5);

    this.activeTab = 'alltime';
    this.fetchLeaderboard();

    // SHARE BUTTON
    this.createShareButton();

    // Back button
    const backBtnY = height * 0.94;
    const backBtn = this.add.rectangle(width / 2, backBtnY, 150, 40, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    
    const backBtnDom = this.add.dom(width / 2, backBtnY).createFromHTML(
      `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #9ca3af; text-align: center; pointer-events: none;">⬅ BACK</div>`
    ).setOrigin(0.5);
    
    backBtn.on('pointerover', () => { (backBtnDom.node as HTMLElement).style.color = '#ffffff'; });
    backBtn.on('pointerout', () => { (backBtnDom.node as HTMLElement).style.color = '#9ca3af'; });
    backBtn.on('pointerdown', () => this.scene.start('MainMenu'));
  }

  private createTabs() {
    const { width, height } = this.scale;
    const tabY = height * 0.15;
    const tabW = width * 0.4;
    
    const renderTab = (x: number, label: string, type: 'alltime' | 'daily') => {
      const isActive = this.activeTab === type;
      const bg = this.add.rectangle(x, tabY, tabW, 36, isActive ? 0x6d28d9 : 0xffffff, isActive ? 0.8 : 0.05)
        .setInteractive({ useHandCursor: true });
      
      const color = isActive ? '#ffffff' : '#9ca3af';
      const weight = isActive ? 'bold' : 'normal';
      
      const txt = this.add.dom(x, tabY).createFromHTML(
        `<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: ${color}; font-weight: ${weight}; text-align: center; pointer-events: none;">${label}</div>`
      ).setOrigin(0.5);
      
      bg.on('pointerdown', () => {
        if (this.activeTab !== type) {
          this.activeTab = type;
          this.scene.restart(); // Easy way to refresh UI state
        }
      });
      return { bg, txt };
    };

    renderTab(width * 0.28, 'ALL TIME', 'alltime');
    renderTab(width * 0.72, 'DAILY', 'daily');
  }

  private createShareButton() {
    const { width, height } = this.scale;
    const btnY = height * 0.86;
    const btnW = width * 0.85;
    const btnH = 46;

    const bg = this.add.rectangle(width / 2, btnY, btnW, btnH, 0xfbbf24)
      .setInteractive({ useHandCursor: true });
      
    const txtDom = this.add.dom(width / 2, btnY).createFromHTML(
      `<div id="shareTxt" style="font-family: 'Press Start 2P', monospace; font-size: 10px; color: #4c1d95; text-align: center; pointer-events: none;">SHARE SCORE TO REDDIT</div>`
    ).setOrigin(0.5);

    this.tweens.add({
      targets: [bg, txtDom],
      scale: 1.05,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    let isSharing = false;
    bg.on('pointerdown', async () => {
      if (isSharing) return;
      isSharing = true;
      const el = txtDom.getChildByID('shareTxt') as HTMLElement;
      if (el) el.innerText = 'Sharing...';
      
      try {
        const response = await fetch('/api/share', { method: 'POST' });
        if (response.ok) {
          const res = await response.json();
          if (el) el.innerText = 'Shared!';
          showToast('Successfully posted to Reddit! 🏆');
          if (res.postUrl) {
            setTimeout(() => navigateTo(res.postUrl), 1500);
          }
        } else {
          throw new Error('Failed');
        }
      } catch (err) {
        if (el) el.innerText = 'Error Sharing';
        setTimeout(() => {
          isSharing = false;
          if (el) el.innerText = 'SHARE SCORE TO REDDIT';
        }, 2000);
      }
    });
  }

  private fetchLeaderboard() {
    void (async () => {
      try {
        const response = await fetch(`/api/leaderboard/${this.activeTab}`);
        if (!response.ok) throw new Error('Failed to load');
        const data = await response.json() as LeaderboardResponse;
        if (this.scene.isActive()) {
            this.loadingText.destroy();
            this.renderEntries(data);
        }
      } catch {
        if (this.scene.isActive()) {
            const el = this.loadingText.getChildByID('loadingText') as HTMLElement;
            if (el) { el.innerText = 'Failed to load leaderboard'; el.style.color = '#ef4444'; }
        }
      }
    })();
  }

  private renderEntries(data: LeaderboardResponse) {
    const { width, height } = this.scale;
    const startY = height * 0.22;
    const rowH = 44;
    const entryW = width * 0.88;

    // Header
    this.entriesContainer.add(this.add.dom(width * 0.1, startY).createFromHTML(`<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #6b7280; text-align: left;">#</div>`).setOrigin(0, 0));
    this.entriesContainer.add(this.add.dom(width * 0.22, startY).createFromHTML(`<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #6b7280; text-align: left;">PLAYER</div>`).setOrigin(0, 0));
    this.entriesContainer.add(this.add.dom(width * 0.9, startY).createFromHTML(`<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #6b7280; text-align: right;">SCORE</div>`).setOrigin(1, 0));

    const entries = data.entries.slice(0, 100);

    let html = `
    <style>
      @keyframes slideIn { from { transform: translateX(50px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      .lb-row { display: flex; align-items: center; justify-content: space-between; height: 38px; margin-bottom: 6px; padding: 0 10px; background: rgba(255,255,255,0.03); border-radius: 4px; opacity: 0; animation: slideIn 0.4s ease forwards; }
      .lb-row.top3 { background: rgba(255,255,255,0.1); }
      .lb-rank { font-family: 'Press Start 2P', monospace; color: #ffffff; width: 15%; text-align: left; }
      .lb-name { font-family: 'Press Start 2P', monospace; font-size: 8px; width: 50%; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .lb-score { font-family: 'Press Start 2P', monospace; font-size: 8px; font-weight: bold; width: 35%; text-align: right; }
      ::-webkit-scrollbar { width: 4px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: #6d28d9; border-radius: 2px; }
    </style>
    <div style="width: ${entryW}px; height: ${7 * rowH}px; overflow-y: auto; overflow-x: hidden; padding-right: 4px; margin-top: 14px;">
    `;

    if (entries.length === 0) {
      html += `<div style="font-family: 'Press Start 2P', monospace; font-size: 15px; color: #6b7280; text-align: center; margin-top: 40px;">No scores yet.</div>`;
    }

    entries.forEach((entry, i) => {
      const isTop3 = i < 3;
      const medals = ['🥇', '🥈', '🥉'];
      const colors = ['#fbbf24', '#94a3b8', '#b45309'];
      const rankHtml = isTop3 ? (medals[i] ?? '') : `${entry.rank}`;
      const rankSize = isTop3 ? '16px' : '14px';
      const nameColor = isTop3 ? colors[i] : '#e2e8f0';
      const nameWeight = isTop3 ? 'bold' : 'normal';
      const scoreColor = isTop3 ? colors[i] : '#ffffff';
      const delay = Math.min(i * 0.07, 1.5);
      
      html += `
        <div class="lb-row ${isTop3 ? 'top3' : ''}" style="animation-delay: ${delay}s;">
          <div class="lb-rank" style="font-size: ${rankSize};">${rankHtml}</div>
          <div class="lb-name" style="color: ${nameColor}; font-weight: ${nameWeight};">${entry.username ?? 'Unknown'}</div>
          <div class="lb-score" style="color: ${scoreColor};">${entry.score.toLocaleString()}</div>
        </div>
      `;
    });
    html += `</div>`;

    const scrollDom = this.add.dom(width / 2, startY + 8).createFromHTML(html).setOrigin(0.5, 0);
    this.entriesContainer.add(scrollDom);

    // Player's own rank at bottom
    if (data.playerRank !== null && data.playerScore !== null) {
      const yourY = startY + 8 + (7 * rowH) + 16;
      
      const row = this.add.rectangle(width / 2, yourY + 14, entryW, rowH, 0x6d28d9, 0.4);
      
      const rank = this.add.dom(width * 0.1, yourY + 6).createFromHTML(`<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; color: #d8b4fe; text-align: left;">#${data.playerRank}</div>`).setOrigin(0, 0);
      const name = this.add.dom(width * 0.22, yourY + 6).createFromHTML(`<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; font-weight: bold; color: #ffffff; text-align: left;">You</div>`).setOrigin(0, 0);
      const score = this.add.dom(width * 0.9, yourY + 6).createFromHTML(`<div style="font-family: 'Press Start 2P', monospace; font-size: 8px; font-weight: bold; color: #fca5a5; text-align: right;">${data.playerScore.toLocaleString()}</div>`).setOrigin(1, 0);

      const elements = [row, rank, name, score];
      elements.forEach(el => {
        el.alpha = 0;
        this.entriesContainer.add(el);
        this.tweens.add({ targets: el, alpha: 1, duration: 500, delay: 800 });
      });
    }
  }
}
