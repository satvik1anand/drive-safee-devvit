# Drive Safe — Requirements & Implementation

## Introduction

"Drive Safe" is an endless driving game built for Reddit's "Games with a Hook" Hackathon using Devvit Web and Phaser 4. The player navigates a multi-lane road, avoiding obstacles and managing speed in increasingly chaotic traffic. The twist: realistic traffic rules exist (speed limits, braking consequences), but the AI traffic around you is unpredictable. The game is mobile-first with tap/swipe controls, emphasizing retention through daily challenges, ghost races, leaderboards, and community contributions.

### Hackathon Details
- **Event**: [Reddit Games with a Hook Hackathon](https://redditgameswithahook.devpost.com/)
- **Prize Pool**: $40,000 USD + $5,000 Best Use of Phaser
- **Submissions Close**: July 15, 2026
- **Winners Announced**: July 29, 2026

### Implementation Phases

| Phase | Scope | Status |
|-------|-------|--------|
| **Phase 1** | Core gameplay, persistence, leaderboards, splash screen | ✅ **COMPLETE** |
| Phase 2 | Cosmetic unlocks, ghost races, daily challenges | 🚧 In Progress (Ghost Races ✅) |
| Phase 3 | Subreddit integration, community voting | 🔲 Not started |

---

## Architecture

### Tech Stack
| Layer | Technology | Version |
|-------|-----------|---------|
| Game Engine | Phaser | 4.2.0 |
| Frontend Build | Vite | 8.1.3 |
| Backend | Hono + Devvit Web Server | 4.12.28 / 0.13.7 |
| Persistence | Devvit Redis | via @devvit/web |
| Language | TypeScript | 6.0.3 |

### Project Structure
```
src/
├── client/                          # Frontend (iframe on reddit.com)
│   ├── game.html                    # Phaser entry point (expanded view)
│   ├── game.ts                      # Phaser Game config + scene list
│   ├── game.css                     # Full-viewport dark canvas styles
│   ├── splash.html                  # Inline view (shown in reddit feed)
│   ├── splash.ts                    # Splash logic + player data fetch
│   ├── splash.css                   # Road-themed splash styles
│   └── scenes/
│       ├── Boot.ts                  # Minimal bootstrap scene
│       ├── Preloader.ts             # Fetch player data + loading bar
│       ├── MainMenu.ts             # Branded menu with stats + buttons
│       ├── DrivingScene.ts         # ★ Core gameplay (ported from calm-franklin)
│       ├── GameOver.ts             # Score display + save + restart
│       └── LeaderboardScene.ts     # All-time + daily leaderboard tabs
├── server/                          # Backend (Devvit serverless)
│   ├── index.ts                     # Hono app + route mounting
│   ├── core/post.ts                 # Reddit custom post creation
│   └── routes/
│       ├── api.ts                   # Game API (player, score, leaderboard)
│       ├── menu.ts                  # Moderator menu actions
│       ├── forms.ts                 # Form handlers
│       └── triggers.ts              # App install trigger
└── shared/
    └── api.ts                       # Shared types (PlayerData, ScoreResponse, etc.)
```

### Redis Key Schema
| Key Pattern | Type | Description |
|------------|------|-------------|
| `player:{username}:score` | String | Personal best score |
| `player:{username}:totalDistance` | String | Cumulative distance |
| `player:{username}:gamesPlayed` | String | Total games played |
| `leaderboard:alltime` | Sorted Set | All-time leaderboard (score → username) |
| `leaderboard:daily:{YYYY-MM-DD}` | Sorted Set | Daily leaderboard (resets at 00:00 UTC) |

### API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/player` | Load player data + daily top 10 |
| POST | `/api/score` | Submit run score, update bests/tiers/leaderboards |
| GET | `/api/leaderboard/:type` | Get all-time or daily leaderboard (top 100 + rank) |

### Source: calm-franklin Endless Racer
The core game logic was ported from `d:\Projects\calm-franklin\src\games\endless-racer\RacingScene.js` (504 lines, Phaser 3, JavaScript) and converted to TypeScript + Phaser 4. The following features were carried over:
- 3-lane road system with procedural car textures
- Lane switching via tweens
- Obstacle spawning with safe-lane guarantee
- Touch input (swipe for lanes)
- Collision detection → game over
- Road stripe scrolling
- Crash camera shake + flash effects

---

## Glossary

- **Game_Engine**: The Phaser-based rendering system responsible for road simulation, vehicle physics, collision detection, and visual effects.
- **Player_Vehicle**: The vehicle controlled by the player during a game run.
- **Traffic_Vehicle**: An AI-controlled vehicle that moves on the road and acts as a dynamic obstacle.
- **Lane_System**: The multi-lane road structure that the Player_Vehicle and Traffic_Vehicles occupy.
- **Speed_Controller**: The subsystem managing Player_Vehicle acceleration, braking, and speed limit enforcement.
- **Obstacle_Manager**: The subsystem responsible for spawning and managing hazards on the road (potholes, road objects, lane endings).
- **Collision_Detector**: The subsystem that determines when the Player_Vehicle has collided with another entity.
- **Score_System**: The subsystem tracking distance traveled and computing the player's score for a run.
- **Progression_System**: The subsystem managing cosmetic unlocks and ranking tiers based on cumulative player performance.
- **Ghost_System**: The subsystem that records player runs and allows ghost replays to be shared and challenged.
- **Leaderboard_Service**: The subsystem storing and retrieving high scores for subreddit-wide and friend-based rankings.
- **Daily_Challenge_System**: The subsystem generating and tracking daily challenge objectives.
- **Community_System**: The subsystem enabling lightweight user contributions such as voting on obstacle types or submitting ideas.
- **Input_Handler**: The subsystem translating touch gestures (swipes, taps) into game actions.
- **UI_Layer**: The Phaser scene-based interface for menus, score displays, leaderboards, and settings.
- **Persistence_Layer**: The Devvit Redis-backed storage for scores, unlocks, ghost data, and challenge progress.
- **Subreddit_Integration**: The subsystem posting automated content (daily scores, challenges, highlights) to the subreddit feed.

---

## Requirements

### Requirement 1: Lane Navigation

**User Story:** As a player, I want to switch lanes by swiping, so that I can navigate through traffic and avoid obstacles.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — `switchLane()`, `setupInput()`

#### Acceptance Criteria

1. ✅ THE Lane_System SHALL provide exactly 3 parallel lanes for the Player_Vehicle to occupy.
2. ✅ WHEN the player performs a horizontal swipe of at least 30 pixels in the left direction, THE Input_Handler SHALL move the Player_Vehicle one lane to the left.
3. ✅ WHEN the player performs a horizontal swipe of at least 30 pixels in the right direction, THE Input_Handler SHALL move the Player_Vehicle one lane to the right.
4. ✅ WHILE the Player_Vehicle is in the leftmost lane, THE Input_Handler SHALL ignore left-swipe inputs.
5. ✅ WHILE the Player_Vehicle is in the rightmost lane, THE Input_Handler SHALL ignore right-swipe inputs.
6. ✅ WHEN a lane change is initiated, THE Game_Engine SHALL animate the Player_Vehicle transitioning between lanes within 300ms. *(Set to 200ms for snappier feel)*
7. ✅ WHILE a lane change animation is in progress, THE Input_Handler SHALL queue at most one additional swipe input and execute it after the current animation completes.
8. ✅ WHEN a new run begins, THE Lane_System SHALL place the Player_Vehicle in the center lane.

### Requirement 2: Speed Control

**User Story:** As a player, I want to control my vehicle's speed by braking and accelerating, so that I can react to traffic conditions.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — `updateSpeed()`, touch hold regions

#### Acceptance Criteria

1. ✅ WHILE no player input is active, THE Speed_Controller SHALL auto-accelerate the Player_Vehicle toward the current lane's speed limit at a rate of 5 speed units per second.
2. ✅ WHEN the player holds the brake control, THE Speed_Controller SHALL reduce the Player_Vehicle's speed at a rate between 10 and 30 speed units per second, scaling linearly with hold duration up to a maximum deceleration reached after 1 second of holding.
3. ✅ WHEN the player holds the accelerate control, THE Speed_Controller SHALL increase the Player_Vehicle's speed up to a maximum of 20% above the current lane's speed limit.
4. ✅ WHEN the player releases the brake or accelerate control, THE Speed_Controller SHALL resume auto-acceleration toward the current lane's speed limit.
5. ✅ IF the Player_Vehicle's speed drops below half the current speed limit, THEN THE Collision_Detector SHALL trigger a rear-end collision and end the run.
6. ✅ WHILE a run is in progress, THE UI_Layer SHALL display the current speed and current speed limit to the player.

### Requirement 3: Speed Limit Progression

**User Story:** As a player, I want the speed limit to increase over time, so that the game becomes progressively more challenging.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — `updateSpeedLimit()`, `showSpeedLimitNotification()`

#### Acceptance Criteria

1. ✅ THE Speed_Controller SHALL start each run at a base speed limit of 60 km/h.
2. ✅ WHILE a run is in progress, THE Speed_Controller SHALL increase the speed limit by 10 km/h for every 500 distance units traveled.
3. ✅ THE Speed_Controller SHALL cap the speed limit at a maximum of 200 km/h.
4. ✅ WHEN the speed limit increases, THE UI_Layer SHALL display an on-screen notification indicating the new speed limit for 2 seconds before auto-dismissing.
5. ✅ WHILE the speed limit is at the maximum of 200 km/h, THE Speed_Controller SHALL cease further speed limit increases for the remainder of the run.

### Requirement 4: Traffic Obstacles

**User Story:** As a player, I want to encounter various traffic hazards, so that I need to stay alert and make quick decisions.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — `spawnObstacle()`, `pickObstacleKind()`, spawn methods for each type

#### Acceptance Criteria

1. ✅ THE Obstacle_Manager SHALL spawn Traffic_Vehicles that decelerate in front of the Player_Vehicle (slow_car type).
2. ✅ THE Obstacle_Manager SHALL spawn Traffic_Vehicles that accelerate from behind the Player_Vehicle (fast_car type, with warning indicator).
3. ✅ THE Obstacle_Manager SHALL spawn potholes as static hazards on the road surface (pothole type).
4. ✅ THE Obstacle_Manager SHALL spawn lane-ending events with 🚧 warning indicators (lane_ending type).
5. ✅ THE Obstacle_Manager SHALL spawn road-blocking objects as static single-lane obstacles (road_debris type).
6. ✅ WHILE a run is in progress, THE Obstacle_Manager SHALL increase obstacle spawn frequency from every 3 seconds down to every 1 second as distance increases.
7. ✅ THE Obstacle_Manager SHALL ensure that at no point are all lanes simultaneously blocked (safe lane guarantee).
8. ✅ THE Obstacle_Manager SHALL limit simultaneous active obstacles on screen to a maximum of 5.

### Requirement 5: Collision and Game Over

**User Story:** As a player, I want clear feedback when I crash, so that I understand what ended my run.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — `handleObstacleCollision()`, `triggerCrash()`, `createCrashParticles()` | `GameOver.ts`

#### Acceptance Criteria

1. ✅ WHEN the Player_Vehicle hitbox overlaps a Traffic_Vehicle hitbox, THE Collision_Detector SHALL end the run.
2. ✅ WHEN the Player_Vehicle hitbox overlaps a pothole or road-blocking obstacle hitbox, THE Collision_Detector SHALL end the run.
3. ✅ WHEN a lane-ending event occurs and the Player_Vehicle hits the barrier, THE Collision_Detector SHALL end the run.
4. ✅ WHEN a collision ends the run, THE Game_Engine SHALL disable all player input and play a crash animation (particle effects + camera shake, ~1.2s).
5. ✅ WHEN the crash animation completes, THE UI_Layer SHALL display the final score, distance traveled, and the cause of the crash.
6. ✅ WHEN the UI_Layer displays the final score, THE UI_Layer SHALL present a "Play Again" option and a "Main Menu" option.

### Requirement 6: Scoring

**User Story:** As a player, I want to see my score increase as I drive further, so that I have a clear measure of my performance.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — score/distance tracking in `update()` | `GameOver.ts` — `POST /api/score` | `api.ts` — score persistence

#### Acceptance Criteria

1. ✅ WHILE a run is in progress, THE Score_System SHALL increment the score based on distance traveled.
2. ✅ WHEN the run ends, THE Score_System SHALL persist the final score to the Persistence_Layer.
3. ✅ IF the score persistence fails, THE Score_System SHALL display an error indication.
4. ✅ WHEN the run ends, THE Score_System SHALL compare the final score against the player's personal best and update if greater.
5. ✅ WHILE a run is in progress, THE UI_Layer SHALL display the current score, updated each frame via HUD.

### Requirement 7: Cosmetic Unlocks and Ranking Tiers

**User Story:** As a player, I want to unlock new vehicles and visual effects as I improve, so that I feel a sense of progression.

**Phase:** 2 | **Status:** 🔲 Not started

**Notes:** Tier calculation is implemented in the server (`getTier()`) and displayed on GameOver + MainMenu. Full cosmetic unlock system deferred to Phase 2.

#### Acceptance Criteria

1. 🔲 Cosmetic unlock thresholds (Phase 2)
2. ✅ Ranking tiers: bronze (0–999), silver (1,000–2,499), gold (2,500–4,999), platinum (5,000–9,999), diamond (10,000+) — implemented in server `getTier()` + displayed in MainMenu/GameOver
3. 🔲 Collection menu UI (Phase 2)
4. 🔲 Unlock celebration animation (Phase 2)
5. ✅ Tier data persisted per player via Redis
6. ✅ Tier promotion notification shown on GameOver when tier changes
7. 🔲 Retry logic for persistence failures (Phase 2)

### Requirement 8: Ghost Races

**User Story:** As a player, I want to record my runs and race against ghosts so I can compete with my friends or previous best runs.

**Phase:** 2 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — ghost data recording, `ghostSprite` update logic | `api.ts` — ghost data persistence

#### Acceptance Criteria

1. ✅ THE Ghost_System SHALL record a lightweight footprint of player input events during a run.
2. ✅ THE Game_Engine SHALL allow recreating a run visually using a ghost sprite.
3. ✅ WHEN playing in challenge mode, THE Game_Engine SHALL apply ghost events to simulate the recorded run alongside the player.

### Requirement 9: Leaderboards

**User Story:** As a player, I want to see how I rank against other players in the subreddit, so that I feel motivated to improve.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `LeaderboardScene.ts` | `api.ts` — `GET /api/leaderboard/:type`

#### Acceptance Criteria

1. ✅ THE Leaderboard_Service SHALL maintain a subreddit-wide leaderboard (top 100, sorted by highest score, ties broken by earliest submission).
2. ✅ THE Leaderboard_Service SHALL maintain a daily leaderboard that resets at 00:00 UTC.
3. ✅ WHEN the player opens the leaderboard, THE UI_Layer SHALL display the top 10 scores and the player's current rank.
4. ✅ IF the player has no recorded score, THE UI_Layer SHALL display an unranked state.
5. ✅ WHEN a run ends with a new best, THE Leaderboard_Service SHALL update both leaderboards.
6. ✅ THE Persistence_Layer SHALL store leaderboard data using Devvit Redis sorted sets.

### Requirement 10: Daily Challenges

**Phase:** 2 | **Status:** 🔲 Not started

### Requirement 11: Subreddit Integration

**Phase:** 3 | **Status:** 🔲 Not started

### Requirement 12: Community Contributions

**Phase:** 3 | **Status:** 🔲 Not started

### Requirement 13: Visual Style and Effects

**User Story:** As a player, I want smooth animations and clean visuals, so that the game feels polished and satisfying to play.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — procedural textures, particle systems | All scenes — dark road theme

#### Acceptance Criteria

1. ✅ THE Game_Engine SHALL render the game using a flat visual design style with solid-colored shapes — all textures are procedurally generated rectangles/shapes.
2. ✅ WHILE gameplay is active, THE Game_Engine SHALL target 30+ FPS (Phaser.Scale.RESIZE mode, arcade physics).
3. ✅ WHEN the player brakes, THE Game_Engine SHALL display braking spark particle effects (5-8 gold particles per burst).
4. ✅ WHEN a collision occurs, THE Game_Engine SHALL display crash particle effects (20 particles) and apply camera shake (400ms, 0.03 intensity).
5. ✅ THE Game_Engine SHALL complete lane transitions within 200ms, with Power2 easing.
6. 🔲 Adaptive particle reduction at low frame rates (deferred — requires FPS monitoring).

### Requirement 14: Mobile-First Input

**User Story:** As a mobile player, I want intuitive touch controls, so that I can play comfortably on my phone.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `DrivingScene.ts` — `setupInput()`, touch hold regions

#### Acceptance Criteria

1. ✅ WHEN the player performs a horizontal swipe ≥30px within 300ms, THE Input_Handler SHALL interpret it as a lane change.
2. ✅ WHEN the player taps and holds on the lower 40% of the screen for ≥150ms, THE Input_Handler SHALL interpret it as brake.
3. ✅ WHEN the player taps and holds on the upper 60% of the screen for ≥150ms, THE Input_Handler SHALL interpret it as accelerate.
4. ✅ IF a swipe and tap-hold occur simultaneously, THE Input_Handler SHALL process both (swipe triggers lane change, hold continues after).
5. ✅ THE Input_Handler SHALL support both portrait and landscape via Phaser.Scale.RESIZE mode.
6. ✅ THE UI_Layer SHALL scale elements to fit within the device viewport (RESIZE + responsive percentage-based layout).
7. ✅ THE Input_Handler responds within the same frame the gesture is recognized.

### Requirement 15: Persistence and Data Storage

**User Story:** As a player, I want my progress saved between sessions, so that I do not lose my scores, unlocks, or challenge progress.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `api.ts` — Redis-backed persistence | `Preloader.ts` — data load | `GameOver.ts` — score save

#### Acceptance Criteria

1. ✅ THE Persistence_Layer SHALL use Devvit Redis to store player scores, ranking tiers, and game stats.
2. ✅ WHEN the player completes a run, THE Persistence_Layer SHALL write the updated data to Devvit Redis.
3. ✅ WHEN the player opens the game, THE Persistence_Layer SHALL load saved data and restore state (via Preloader scene).
4. ✅ IF a data read from Devvit Redis fails, THE Persistence_Layer SHALL allow starting with default state and display an "(offline mode)" message.
5. 🔲 Write retry queue with 5 attempts (deferred — basic error display implemented).
6. 🔲 Exhausted retry notification (deferred).
7. ✅ IF data load fails, THE Persistence_Layer SHALL allow the player to start with default state.

### Requirement 16: Devvit Web Integration

**User Story:** As a Reddit user, I want to play the game directly within an interactive post, so that I do not need to leave Reddit.

**Phase:** 1 | **Status:** ✅ Implemented

**Implementation:** `splash.html/ts/css` (inline view) | `game.html/ts/css` (expanded view) | `devvit.json` (entrypoint config)

#### Acceptance Criteria

1. ✅ THE Game_Engine SHALL run within a Devvit Web interactive post, occupying 100% of available viewport (game.css: `width: 100%; height: 100%`).
2. ✅ THE UI_Layer SHALL render all game screens within the Devvit Web container without external navigation (all Phaser scenes).
3. ✅ WHEN the Devvit Web webview context becomes available, THE Game_Engine SHALL initialize a Phaser game instance targeting the webview's canvas.
4. ✅ WHEN the interactive post loads, THE UI_Layer SHALL display the splash screen with player stats and "PLAY NOW" button.
5. ✅ IF the Phaser game fails to initialize, the Preloader scene shows a fallback error state.
6. ✅ THE Game_Engine targets ≥30 FPS on mobile devices (Phaser.Scale.RESIZE, arcade physics, procedural textures — no heavy asset loading).

---

## Change Log

| Date | Change | Files Modified |
|------|--------|---------------|
| 2026-07-09 | Phase 1: Ported calm-franklin Endless Racer, built complete Drive Safe game | All src/ files |
| 2026-07-09 | Created DrivingScene with speed control, speed limits, diverse obstacles, crash particles | `DrivingScene.ts` |
| 2026-07-09 | Built server API: player data, score submission, leaderboards via Redis | `api.ts`, `shared/api.ts` |
| 2026-07-09 | Built all Phaser UI scenes: MainMenu, GameOver, LeaderboardScene, Preloader | `scenes/*.ts` |
| 2026-07-09 | Built splash screen with road animation, player stats, expandable to game | `splash.*` |
| 2026-07-10 | Fixed ESLint error in splash.ts, verified type-check + lint + build pass | `splash.ts` |
| 2026-07-10 | Merged implementation plan into requirements.md | `requirements.md` |
| 2026-07-15 | Implemented Ghost Races (recording, playback in DrivingScene) | `DrivingScene.ts`, `api.ts`, `ghost.test.ts`, `MainMenu.ts` |
| 2026-07-15 | Optimized Traffic Racer Obstacle Logic | `DrivingScene.ts` |
