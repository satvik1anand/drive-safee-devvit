import { Hono } from 'hono';
import { redis, reddit, context } from '@devvit/web/server';
import { createPost } from '../core/post';
import type {
  PlayerData,
  RankingTier,
  ScoreSubmission,
  ScoreResponse,
  LeaderboardEntry,
  LeaderboardResponse,
  PlayerInitResponse,
} from '../../shared/api';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

// Helper: calculate tier from score
const getTier = (score: number): RankingTier => {
  if (score >= 10000) return 'diamond';
  if (score >= 5000) return 'platinum';
  if (score >= 2500) return 'gold';
  if (score >= 1000) return 'silver';
  if (score > 0) return 'bronze';
  return 'unranked';
};

// Helper: get player data from redis
const getPlayerData = async (username: string): Promise<PlayerData> => {
  const [score, totalDistance, gamesPlayed] = await Promise.all([
    redis.get(`player:${username}:score`),
    redis.get(`player:${username}:totalDistance`),
    redis.get(`player:${username}:gamesPlayed`),
  ]);
  const personalBest = score ? parseInt(score) : 0;
  return {
    username,
    personalBest,
    totalDistance: totalDistance ? parseInt(totalDistance) : 0,
    tier: getTier(personalBest),
    gamesPlayed: gamesPlayed ? parseInt(gamesPlayed) : 0,
  };
};

// Helper: get daily leaderboard key
const getDailyKey = (): string => {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  return `leaderboard:daily:${dateStr}`;
};

// GET /api/player — load player data + daily leaderboard top 10
api.get('/player', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Not authenticated' }, 401);
    }
    const player = await getPlayerData(username);

    // Get daily top 10
    const dailyKey = getDailyKey();
    const dailyEntries = await redis.zRange(dailyKey, 0, 9, { by: 'rank', reverse: true });
    const dailyLeaderboard: LeaderboardEntry[] = dailyEntries.map((entry, index) => ({
      username: entry.member,
      score: entry.score,
      rank: index + 1,
      tier: getTier(entry.score),
    }));

    return c.json<PlayerInitResponse>({ player, dailyLeaderboard, postData: context.postData });
  } catch (error) {
    console.error('Player load error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load player data' }, 500);
  }
});

// POST /api/score — save a run score
api.post('/score', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Not authenticated' }, 401);
    }
    const body = await c.req.json<ScoreSubmission>();
    const { score, distance } = body;

    // Get current data
    const currentBestStr = await redis.get(`player:${username}:score`);
    const currentBest = currentBestStr ? parseInt(currentBestStr) : 0;
    const previousTier = getTier(currentBest);
    const isNewPersonalBest = score > currentBest;

    // Update player stats
    await redis.incrBy(`player:${username}:gamesPlayed`, 1);
    await redis.incrBy(`player:${username}:totalDistance`, Math.floor(distance));

    if (isNewPersonalBest) {
      await redis.set(`player:${username}:score`, score.toString());
      // Update leaderboards
      await redis.zAdd('leaderboard:alltime', { member: username, score });
      const dailyKey = getDailyKey();
      await redis.zAdd(dailyKey, { member: username, score });
    } else {
      // Still update daily if this is better than today's best
      const dailyKey = getDailyKey();
      const dailyScoreEntry = await redis.zScore(dailyKey, username);
      if (!dailyScoreEntry || score > dailyScoreEntry) {
        await redis.zAdd(dailyKey, { member: username, score });
      }
    }

    const newBest = isNewPersonalBest ? score : currentBest;
    const newTier = getTier(newBest);

    return c.json<ScoreResponse>({
      score,
      isNewPersonalBest,
      personalBest: newBest,
      tier: newTier,
      previousTier,
      tierChanged: newTier !== previousTier,
    });
  } catch (error) {
    console.error('Score save error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to save score' }, 500);
  }
});

// GET /api/leaderboard/:type — get leaderboard
api.get('/leaderboard/:type', async (c) => {
  try {
    const type = c.req.param('type') as 'alltime' | 'daily';
    const username = await reddit.getCurrentUsername();

    let key: string;
    if (type === 'daily') {
      key = getDailyKey();
    } else {
      key = 'leaderboard:alltime';
    }

    // Get top 100
    const entries = await redis.zRange(key, 0, 99, { by: 'rank', reverse: true });
    const leaderboard: LeaderboardEntry[] = entries.map((entry, index) => ({
      username: entry.member,
      score: entry.score,
      rank: index + 1,
      tier: getTier(entry.score),
    }));

    // Get player rank
    let playerRank: number | null = null;
    let playerScore: number | null = null;
    if (username) {
      const rank = await redis.zRank(key, username);
      if (rank !== undefined && rank !== null) {
        const totalMembers = await redis.zCard(key);
        playerRank = totalMembers - rank; // zRank is 0-indexed, ascending
        const scoreVal = await redis.zScore(key, username);
        playerScore = scoreVal ?? null;
      }
    }

    return c.json<LeaderboardResponse>({
      type,
      entries: leaderboard,
      playerRank,
      playerScore,
    });
  } catch (error) {
    console.error('Leaderboard error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load leaderboard' }, 500);
  }
});

// POST /api/share — share score to reddit
api.post('/share', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Not authenticated' }, 401);
    }
    
    // Get stats for title
    const scoreStr = await redis.get(`player:${username}:score`);
    const score = scoreStr ? parseInt(scoreStr) : 0;
    
    // Get rank from daily or alltime (assume alltime for best brag)
    const rankNum = await redis.zRank('leaderboard:alltime', username);
    let rank = 0;
    if (rankNum !== undefined && rankNum !== null) {
      const total = await redis.zCard('leaderboard:alltime');
      rank = total - rankNum;
    }
    
    const post = await createPost(score, rank);
    return c.json({ status: 'ok', postUrl: post.url });
  } catch (error) {
    console.error('Share error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to share to Reddit' }, 500);
  }
});

// POST /api/share-challenge
api.post('/share-challenge', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) return c.json<ErrorResponse>({ status: 'error', message: 'Not authenticated' }, 401);
    
    const body = await c.req.json();
    const { score, usernames, seed, ghostEvents } = body;
    
    // Get rank from alltime
    const rankNum = await redis.zRank('leaderboard:alltime', username);
    let rank = 0;
    if (rankNum !== undefined && rankNum !== null) {
      const total = await redis.zCard('leaderboard:alltime');
      rank = total - rankNum;
    }
    
    // Save Ghost
    await redis.set('ghost:user:' + username, JSON.stringify({ seed, events: ghostEvents }));
    
    // Create Post
    const postData = { type: 'ghost_challenge', author: username, score };
    const post = await createPost(score, rank, postData);
    
    // Ping friends (quiet skip for invalid)
    if (usernames) {
      const names = usernames.split(',').map((n: string) => n.trim().replace(/^u\//, ''));
      const validNames = [];
      const regex = /^[A-Za-z0-9_-]{3,20}$/;
      for (const n of names) {
         if (regex.test(n)) validNames.push(n);
      }
      const toPing = validNames.slice(0, 3);
      if (toPing.length > 0) {
         const pings = toPing.map((n: string) => 'u/' + n).join(', ');
         await reddit.submitComment({
           id: post.id,
           text: `I challenge ${pings} to beat my score! 🏎️💨`
         });
      }
    }
    
    return c.json({ status: 'ok', postUrl: post.url });
  } catch (error) {
    console.error('Share challenge error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to share challenge' }, 500);
  }
});

// GET /api/ghost/:username
api.get('/ghost/:username', async (c) => {
  try {
    const author = c.req.param('username');
    const data = await redis.get('ghost:user:' + author);
    if (!data) return c.json<ErrorResponse>({ status: 'error', message: 'Ghost not found' }, 404);
    
    return c.json(JSON.parse(data));
  } catch (error) {
    console.error('Ghost fetch error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to fetch ghost' }, 500);
  }
});
