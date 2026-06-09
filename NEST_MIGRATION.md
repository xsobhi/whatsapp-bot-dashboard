# Express → NestJS migration

This repo runs two backends in parallel during the migration:

| Stack | Entry | Port | Status |
| --- | --- | --- | --- |
| Express (incumbent) | `index.ts` → `src/server/` | 3021 | Serves all live traffic. |
| NestJS (in progress) | `src/nest/main.ts` → `src/nest/` | 3023 | Mounted under `/nest/*` prefix so it never collides. |

The Nest entry is **not** started by PM2 yet. Run it locally with `npm run nest:dev` or build + run with `npm run nest:build && npm run nest:start`.

## Why parallel

A big-bang rewrite of ~30 route files + the Baileys runtime + cron schedulers + Socket.IO is days of work and high-risk. Running Nest beside Express lets us migrate one feature at a time, prove it against real traffic with a dev cookie, and only flip Caddy over once parity is reached.

The Telegram app (separate repo) is the reference shape — NestJS 11, Mongoose, JWT via passport-jwt cookie, Socket.IO gateway. The patterns used there map 1:1 here.

## What's wired today

- `GET /nest/healthz` — liveness
- `GET /nest/readyz` — Mongo readiness
- `GET /nest/version`
- `POST /nest/api/login` — sets the same `auth_token` cookie shape the Express server uses (same JWT_SECRET, same claims) so a session minted by either stack works on both during the migration
- `GET /nest/api/me` — JWT-guarded, returns the user payload
- `GET /nest/api/bots` — JWT-guarded, lists the caller's bots by reading the `bots` collection directly

## Tsconfig & build

- `tsconfig.json` (existing, for Express side) **excludes** `src/nest/` so its decorator-metadata requirement doesn't leak.
- `tsconfig.nest.json` extends the base and turns on `experimentalDecorators` + `emitDecoratorMetadata` + the `src/nest/` rootDir.
- `nest-cli.json` points the CLI at the nest tsconfig.
- Output goes to `dist-nest/` (separate from Express's `dist/`).
- `tsx` cannot run the Nest entry — esbuild does NOT emit decorator metadata. Always build then run `node dist-nest/main.js`. The Telegram repo's deployment uses the same pattern.

## Migration order (proposed)

1. ✅ Bootstrap + health + auth (login/me) + read-only bot list.
2. Bots write surface — POST/DELETE/restart/logout — backed by a NestJS port of `BotsService` that calls into the existing `BotManager` singleton via DI shim. This is the hard one because BotManager owns mutable in-memory state.
3. Schedules + Excluded members + Exclusion keywords — mirror Telegram repo modules.
4. Settings + Refresh services + Migration history.
5. Socket.IO gateway for status/QR/log streams.
6. Frontend swap — point Caddy `/api/*` at port 3023; remove `/nest/` prefix from controllers; retire the Express entry.

After step 6, `index.ts` and `src/server/` can be deleted.

## Cross-stack auth detail

The Express server signs JWT with `{ userId, username, role }` and no `sub` field. The Nest `JwtStrategy` accepts either `userId` or `sub` so a cookie issued by Express works on `/nest/*` and vice versa. Same `JWT_SECRET` in `.env`.

## Local dev

```bash
# Terminal 1 — Express
npm run dev

# Terminal 2 — Nest
npm run nest:dev
```

Hit both with the same browser cookie. Watch `/healthz` (Express) and `/nest/healthz` (Nest) both return 200.
