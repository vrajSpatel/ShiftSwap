# ShiftSwap

Trade work shifts with your coworkers from your phone, with a manager's approval and no scheduling mistakes.

[![CI](https://github.com/vrajSpatel/ShiftSwap/actions/workflows/ci.yml/badge.svg)](https://github.com/vrajSpatel/ShiftSwap/actions/workflows/ci.yml)

![A worker's week, the list of open shifts, and a manager's approvals](docs/screenshot.png)

## Why I built it

I work shifts at a retail store and a hotel. When someone can't make a shift, they ask in a group chat, send screenshots around and wait for a manager to reply. Two people say yes to the same shift, or someone closes at 11 PM and opens at 7 AM because nobody checked.

ShiftSwap puts that in one place.

## How it works

Say Maya can't work on Thursday.

1. Maya opens her schedule, taps the shift and gives it away. She can add a note.
2. Her coworkers see it right away. Liam claims it.
3. Their manager, Grace, approves it.
4. The shift moves from Maya's schedule to Liam's. Nobody has to refresh.

If two people tap "Claim" at the same moment, only the first one gets the shift. The other is told it's already taken.

The app won't let someone take a shift if:

- they already work at that time
- it puts them over the weekly hour limit (40 to start with)
- it leaves too little rest between two shifts (8 hours to start with)
- they aren't trained for that job

Managers can change the hour and rest limits, let the app approve trades that pass every check, and see a history of who changed what. Workers can also download their shifts into their phone's calendar.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer and [Docker](https://www.docker.com/products/docker-desktop/). Both are free. In the project folder:

```bash
npm install
cp server/.env.example server/.env
docker compose up -d --wait
npm run setup
npm run dev
```

Open the address Vite prints, usually http://localhost:5173. `npm run setup` fills the database with made-up people and two weeks of shifts. Running it again resets everything.

The password for every account is `password`.

| Sign in as | Who they are |
| --- | --- |
| `maya@shiftswap.test` | Cashier at the store |
| `liam@shiftswap.test` | Cashier at the store |
| `noah@shiftswap.test` | Works at both the store and the hotel |
| `grace@shiftswap.test` | Store manager |
| `omar@shiftswap.test` | Hotel manager |

To see live updates, sign in as Maya in one browser and Liam in a private window.

To install it like an app, run `npm run build` and `npm start`, then open http://localhost:3000 and choose "Install" in the browser menu.

## How it's built

```mermaid
flowchart LR
  A[React app] -->|requests| B[Express API]
  B --> C[Trades]
  C --> D[Scheduling rules]
  C -->|locks the shift, then saves| E[(PostgreSQL)]
  C -->|something changed| F[Socket.io]
  F -->|live update| A
```

- **Frontend:** React, Vite, Tailwind CSS, installable as a PWA
- **Backend:** Node.js, Express, Socket.io
- **Database:** PostgreSQL with Prisma
- **Tests:** Vitest, Playwright, GitHub Actions
- TypeScript throughout

The main logic is in [server/src/trades.ts](server/src/trades.ts), and each scheduling rule has its own file in [server/src/rules](server/src/rules). [INTERVIEW_NOTES.md](INTERVIEW_NOTES.md) explains the design choices.

## Tests

With the database running:

```bash
npm test
npx playwright install chromium
npm run test:e2e
```

They use a separate database, so your demo data stays as it is.

| Result | |
| --- | --- |
| 25 people claim one shift at once | 1 gets it, 24 are told it's taken |
| Unit and integration tests | 43 passing |
| End-to-end tests | 3 passing |
| Coworker's screen is told about a new shift | 22 ms (median, on my laptop) |

[METRICS.md](METRICS.md) has the commands behind these numbers.

## What's next

- Let managers add staff and create shifts. For now these come from the demo data.
- Suggest the coworkers most likely to take a shift
- Let two people swap shifts with each other
- Phone notifications when the app is closed
- Limit repeated login attempts
