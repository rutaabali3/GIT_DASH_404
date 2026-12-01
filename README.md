# ⚡ GIT-DASH

A GitHub repository and pull request dashboard built with **Next.js 16**, **React 19**, **Material UI (MUI)**, and **Octokit**.

---

## ✨ Features

- **Overview Dashboard**: Parallelized loading of repositories, open PR counts, and stale item callouts with `localStorage` snapshot hydration.
- **Repository Explorer**: Filter by language, forks, or archived status, and sort by recent activity, stars, issues, or name.
- **Stale PR & Issue Detection**: Surfaces open PRs and issues lingering for 30, 60, or 90+ days across all repositories.
- **Repository Detail Views**: Progressive streaming of repository metadata, pull requests, issues, and recent commits.
- **Server-Side Caching & Rate-Limit Handling**: Bounded in-memory LRU cache with in-flight request deduplication, `Cache-Control` headers, and explicit GitHub rate-limit error messages.
- **Theme Support**: Light, Dark, and System theme modes persisted in `localStorage`.

---

## 📋 Prerequisites

- [Node.js](https://nodejs.org/) v18 or newer
- A GitHub **Personal Access Token (PAT)**

---

## 🛠️ Setup

### 1. Clone the Repository
```bash
git clone https://github.com/rutaabali3/GIT_DASH_404.git
cd GIT_DASH_404
```

### 2. Install Dependencies
```bash
npm install
```
*(On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd install`.)*

### 3. Create a GitHub Personal Access Token (Classic)
1. Go to **[GitHub Settings → Personal Access Tokens (classic)](https://github.com/settings/tokens)**.
2. Click **Generate new token** → **Generate new token (classic)**.
3. Give it a descriptive note (e.g. `GIT-DASH`).
4. Select the **`repo`** scope (and optionally **`read:user`**).
5. Generate and copy the token (`ghp_...`).

### 4. Configure Environment Variables
Create `.env.local` in the project root:

```env
GITHUB_TOKEN=your_token_here
```

### 5. Run the App

**Development:**
```bash
npm run dev
```

**Production (recommended for fastest route rendering):**
```bash
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📜 Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server (Turbopack) |
| `npm run build` | Build production bundle and run TypeScript check |
| `npm start` | Start production server |
| `npm run lint` | Run ESLint |
