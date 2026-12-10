# Boss meeting — dummy auth (local only)

## Enable (already set for this machine)

| App | Flag |
| --- | --- |
| API | `HMORE_DEMO_AUTH=true` + `ENVIRONMENT=development` in `apps/api/.env` |
| Web | `NEXT_PUBLIC_DEMO_AUTH=1` in `apps/web-vite/.env` |
| Mobile | `EXPO_PUBLIC_DEMO_AUTH=1` in `room-ready/.env` |

**Never set these in production.**

## Web (best for boss)

1. API running on port 8000, web started with `npm run web:dev` (React + Vite + Tailwind, `apps/web-vite`)  
2. Open **http://localhost:5173/demo-login**  
3. Tap each role: Super Admin, Org Admin, Landlord, Tenant, Support Worker, Contractor  

## Seed realistic demo data (safe to re-run)

```text
python scripts/seed_demo_data.py
```

## Check every page for every role

```text
npm run web:smoke
```

## Mobile

1. Restart Expo: `npx expo start --lan --clear`  
2. Sign in → **six role buttons** (dummy auth)  
3. Pick a role — talks to FastAPI with a demo token  

## API check

```text
POST http://127.0.0.1:8000/api/v1/auth/demo/login
{"role":"super_admin"}
```

## Turn off later

Remove/set false: `HMORE_DEMO_AUTH`, `NEXT_PUBLIC_DEMO_AUTH`, `EXPO_PUBLIC_DEMO_AUTH`.
