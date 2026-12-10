# HMore web (React + Vite + Tailwind)

The same blue-white HMore web app as `apps/web`, running as a plain React single-page app instead of Next.js.
`apps/web` is left untouched.

```powershell
cd apps/web-vite
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production bundle in dist/
```

The FastAPI backend must be running on port 8000 (override with `HMORE_API_PROXY`). The dev and preview
servers proxy `/api` and `/health` to it, so there is no CORS setup. Local demo sign-in is at `/demo-login`
(needs `NEXT_PUBLIC_DEMO_AUTH=1`, copy `.env.example` to `.env`, and `HMORE_DEMO_AUTH=true` on the API).

## How it maps from Next.js

| Next.js | Here |
|---|---|
| `src/app/**/page.tsx`, `layout.tsx`, `(group)`, `[param]` | Same files. `src/router/routes.tsx` builds React Router routes from them with `import.meta.glob`. |
| async server components (pages, layouts, `RoleHome`) | Unchanged. `src/async-jsx` is a custom JSX runtime that runs any `async function` component with React 19 `use()`. |
| `next/link`, `next/navigation`, `next/headers`, `next/cache` | `src/compat/*` (browser equivalents; `redirect()` throws a signal caught by `RouteBoundary`). |
| `"use server"` form actions | Run in the browser as React form actions. |
| HttpOnly cookies | Plain cookies (`hmore_spa_*`); the API still validates every request. |
| `middleware.ts`, `/api/health`, `/auth/logout` route handler | Removed / replaced by the dev proxy and `src/auth/LogoutPage.tsx`. |
