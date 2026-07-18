# 🚗 Drive Safe - Devvit Platform Game

![Drive Safe Banner](./drive_safe_banner.png)

> **Award-Winning Submission** - Built for the *Reddit "Games with a Hook" Hackathon (July 2026)*. 

**Drive Safe** is an endless, high-speed retro-arcade driving game custom-built for Reddit's Developer Platform (Devvit). The game challenges players to navigate chaotic, procedurally generated traffic while managing their speed and avoiding dynamic hazards. It features daily challenges, global leaderboards, and an innovative "Ghost Racing" system where players can challenge friends to beat their exact run footprint.

## 🌟 Key Features

*   **Endless Procedural Gameplay**: Dodge dynamically spawning obstacles including slow traffic, speeding cars, potholes, and road debris. The difficulty scales aggressively as you progress.
*   **Deterministic Ghost Racing**: Challenge other Reddit users! When you crash, share your run to a subreddit. The game records a highly-optimized JSON footprint of your inputs, allowing others to flawlessly recreate and race against your "Ghost".
*   **Global & Daily Leaderboards**: Compete for the top spot! Built on top of Devvit's Redis storage using Sorted Sets for high-performance ranking.
*   **Mobile-First Optimization**: Designed for Reddit's mobile app with responsive tap/swipe controls. Achieves buttery-smooth 60FPS through aggressive memory pooling, object recycling, and DOM reflow caching.

## 🛠️ Architecture & Tech Stack

The project relies on a modern, robust web stack deployed in a serverless environment:

*   **Platform**: [Devvit (Reddit Developer Platform)](https://developers.reddit.com/)
*   **Frontend Game Engine**: [Phaser 4](https://phaser.io/) (Canvas/WebGL) optimized for mobile webviews.
*   **Backend Server**: [Hono](https://hono.dev/) handling API routing and state management.
*   **Data Persistence**: Devvit Redis (KV Store & Sorted Sets).
*   **Language & Tooling**: Strictly-typed TypeScript, Vite for bundling, Vitest for headless physics testing.

*For a deep dive into the engineering, physics determinism, and Redis scaling strategies, see the [Architecture & Requirements Document](./requirements.md).*

## 🚀 Running the Project

If you'd like to explore the codebase or run the game on your own test subreddit, follow these steps:

### Prerequisites
*   Node.js (v22.2.0 or higher)
*   Devvit CLI installed globally (`npm install -g devvit`)

### 1. Local Development (No Reddit Login)
To test the core game loop in your browser outside of Reddit:
```bash
npm install
npm run dev:local
```

### 2. Deploying to Devvit (Playtest)
To deploy the app to your own test subreddit and play it directly within the Reddit.com UI:

1. Update `devvit.json` and replace `"your_test_subreddit"` with the name of your test subreddit.
2. Login to Devvit and run the playtest environment:
```bash
devvit login
npm run dev
```

### 3. Testing & Linting
The project enforces strict TypeScript rules to ensure reliability in the production webview:
```bash
npm run type-check
npm run lint
npm run test
```

## 🤝 Let's Connect!

I built this project to push the boundaries of what's possible within embedded social platforms like Reddit's Devvit. 

If you're interested in the technical implementation of deterministic physics in JS, building games for embedded webviews, or want to chat about web engineering, feel free to reach out to me on LinkedIn or explore my other projects!

---
*MIT License. Feel free to fork and learn from the code!*
