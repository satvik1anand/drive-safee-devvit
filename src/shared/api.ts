export type JsonValue = string | number | boolean | null | { [key: string]: JsonValue } | JsonValue[];
export type JSONObject = { [key: string]: JsonValue };

export type PlayerData = {
  username: string;
  personalBest: number;
  totalDistance: number;
  tier: RankingTier;
  gamesPlayed: number;
};

export type RankingTier = 'unranked' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export type ScoreSubmission = {
  score: number;
  distance: number;
  crashCause: string;
};

export type ScoreResponse = {
  score: number;
  isNewPersonalBest: boolean;
  personalBest: number;
  tier: RankingTier;
  previousTier: RankingTier;
  tierChanged: boolean;
};

export type LeaderboardEntry = {
  username: string;
  score: number;
  rank: number;
  tier: RankingTier;
};

export type LeaderboardResponse = {
  type: 'alltime' | 'daily';
  entries: LeaderboardEntry[];
  playerRank: number | null;
  playerScore: number | null;
};

export type PlayerInitResponse = {
  player: PlayerData;
  dailyLeaderboard: LeaderboardEntry[];
  postData?: JSONObject;
};
