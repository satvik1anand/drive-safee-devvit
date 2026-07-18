import { requestExpandedMode, context } from '@devvit/web/client';
import type { PlayerInitResponse } from '../shared/api';

const startButton = document.getElementById('start-button') as HTMLButtonElement;
const greetingEl = document.getElementById('greeting') as HTMLParagraphElement;
const bestScoreEl = document.getElementById('best-score') as HTMLSpanElement;
const tierEl = document.getElementById('tier') as HTMLSpanElement;
const titleEl = document.querySelector('.title') as HTMLHeadingElement;

startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

const getTier = (score: number) => {
  if (score >= 10000) return 'diamond';
  if (score >= 5000) return 'platinum';
  if (score >= 2500) return 'gold';
  if (score >= 1000) return 'silver';
  if (score > 0) return 'bronze';
  return 'unranked';
};

async function init() {
  const username = context.username ?? 'racer';
  const initialData = (context as unknown as Record<string, unknown>).postData as { type?: string, author?: string, score?: number } | undefined;
  
  if (initialData && initialData.type === 'ghost_challenge' && initialData.author && initialData.score && initialData.author !== username) {
    const author = initialData.author.toUpperCase();
    titleEl.innerHTML = `CHALLENGE <span class="title-accent">${author}</span>`;
    titleEl.style.fontSize = '24px'; // make it fit
    greetingEl.textContent = `Can you beat ${author}?`;
    bestScoreEl.textContent = initialData.score.toLocaleString();
    tierEl.textContent = getTier(initialData.score).toUpperCase();
    startButton.textContent = '⚔️ ACCEPT CHALLENGE';
    document.querySelector('.subtitle')!.textContent = "Ghost Challenge";
    
    // Also change the stat labels
    (document.querySelectorAll('.stat-label')[0] as HTMLElement).textContent = 'SCORE';
    (document.querySelectorAll('.stat-label')[1] as HTMLElement).textContent = 'TIER';
    return;
  }

  greetingEl.textContent = `Welcome, ${username}`;

  try {
    const response = await fetch('/api/player');
    if (response.ok) {
      const data = await response.json() as PlayerInitResponse;
      bestScoreEl.textContent = data.player.personalBest.toLocaleString();
      tierEl.textContent = data.player.tier.toUpperCase();
    }
  } catch {
    // Silently fail — default values stay
  }
}

void init();