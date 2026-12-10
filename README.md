# HMore

Housing and support platform. Source of truth: `docs/HMore-Proposal-Exact-Implementation-Plan-v1.0.md`.

Start here: `docs/development/LOCAL_SETUP.md`.

## Apps

| Folder | What it is | Run |
| --- | --- | --- |
| `apps/web-vite` | Web app: React 19 + Vite + Tailwind CSS (default frontend) | `npm run web:dev` -> http://localhost:5173 |
| `apps/api` | FastAPI + PostgreSQL backend | `uvicorn app.main:app --port 8000` |
| `room-ready` | Mobile app: React Native (Expo), also runs in the browser | `npx expo start` |
| `apps/web` | Legacy Next.js app, kept for reference only | `npm run web-next:dev` |

Demo data: `python scripts/seed_demo_data.py`. Check every page as every role: `npm run web:smoke`.
