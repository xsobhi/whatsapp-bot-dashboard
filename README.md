# WhatsApp Bot

A self-hosted WhatsApp bot with a web dashboard. NestJS on the backend, Next.js
and shadcn/ui on the front, MongoDB for storage.

## What it does

- Runs one or more WhatsApp bot sessions and keeps them authenticated
- A dashboard for managing sessions, messages and bot configuration
- JWT-protected admin login

## Stack

| Part | Built with |
|---|---|
| API / bot runtime | NestJS 11, TypeScript |
| Dashboard | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui |
| Storage | MongoDB |
| Process management | PM2 |

## Running it

```bash
# 1. Install dependencies (root = bot/API, web = dashboard)
npm install
cd web && npm install && cd ..

# 2. Configure
cp .env.example .env
#    Generate a JWT secret:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
#    Put it in .env as JWT_SECRET, and set MONGO_URI.

# 3. Run
npm run dev          # bot + API
cd web && npm run dev  # dashboard
```

On first boot, if no admin password is configured, one is generated, logged
once, and written to `admin_password.txt` — which is gitignored.

Pairing a WhatsApp account writes session credentials under `bots_auth*/`.
**Those are gitignored and must stay that way**: they grant full access to the
linked WhatsApp account, exactly like a logged-in phone.

## Configuration

See `.env.example` for every supported variable. Nothing in this repository
contains real credentials — `.env` is ignored, and the file that previously
carried one has been purged from the history.

## Licence

No licence has been chosen yet, so default copyright applies: the code is
readable here, but not licensed for reuse. Open an issue if you'd like that
changed.
