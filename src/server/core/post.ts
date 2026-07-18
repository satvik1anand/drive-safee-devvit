import type { JSONObject } from '@devvit/public-api';
import { reddit } from '@devvit/web/server';

export const createPost = async (score?: number, rank?: number, postData?: JSONObject) => {
  const title = (score !== undefined && rank !== undefined)
    ? `I just scored ${score.toLocaleString()} and hit rank #${rank} in Drive Safe! Can you beat me? 🏎️💨`
    : 'Drive Safe 🏎️';
  return await reddit.submitCustomPost({
    title,
    postData
  });
};
