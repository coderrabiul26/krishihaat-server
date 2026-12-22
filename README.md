# KrishiHaat API (Server)

Express + TypeScript REST API for **KrishiHaat** — a farm-to-home harvest pre-order platform (Assignment-10, Category 0008).

This repository contains the **server** only. The Next.js client lives in a separate repository (`krishihaat-client`).

## Tech Stack

- Node.js + Express (TypeScript)
- MongoDB + Mongoose
- Zod (request validation)
- JWT/JWKS verification via `jose` (Better Auth-issued tokens)
- Stripe Checkout payment integration

## Prerequisites

- Node.js 18+ (LTS recommended)
- npm
- A MongoDB database (local or Atlas)
- The KrishiHaat web app (Better Auth issuer) running for authenticated endpoints

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your environment file:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Fill in `.env` values (see **Environment Variables** below).

4. Start the development server:

   ```bash
   npm run dev
   ```

   The API listens on `http://localhost:5000` by default (configurable via `PORT`).

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server with hot reload (`tsx watch`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled server (`node dist/server.js`) |
| `npm run typecheck` | Type-check without emitting |

## Environment Variables

See [`.env.example`](./.env.example) for the full list. Key variables:

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | API port (default `5000`) |
| `NODE_ENV` | No | `development` / `production` |
| `MONGODB_URI` | Yes | MongoDB connection string (server-only) |
| `BETTER_AUTH_URL` | Yes | Web app base URL; JWKS fetched from `${BETTER_AUTH_URL}/api/auth/jwks` |
| `CLIENT_URL` | Yes | Allowed CORS origin (web app URL) |
| `SERVER_URL` | No | Public base URL of this API (used for payment callbacks) |
| `STRIPE_SECRET_KEY` | For payments | Stripe secret key (server-only) |
| `STRIPE_WEBHOOK_SECRET` | For payments | Stripe webhook signing secret (server-only) |
| `GEMINI_API_KEY` | For AI feature | Google Gemini API key (server-only) |
| `GEMINI_MODEL` | No | Gemini model name |

> **Security:** Never commit `.env` or real credentials. All variables in this service are server-only.


## AI Environment Setup (Harvest Assistant)

The Harvest Assistant uses the Google Gemini API on this Express server. Gemini is called server-side only; the browser never calls Gemini directly.

1. Add your Gemini API key to `api/.env`:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   ```
2. Optional: set `GEMINI_MODEL` in `api/.env` (a default is configured).
3. Keep the Gemini API key server-side only. **Never** put this key in `web/.env.local` and **never** expose it through a `NEXT_PUBLIC_` variable.
4. Restart the API server after updating `.env`.

## API

- Base URL: `http://localhost:5000/api`
- Health check: `GET /api/health`

Main route groups:

- `/api/users` — user/profile & admin user management
- `/api/crops` — crop master data (admin-managed)
- `/api/batches` — harvest batch listings
- `/api/orders` — pre-orders
- `/api/payments` — payment initiation/history
- `/api/payment` ? Stripe payment/browser return endpoints (and webhook)
- `/api/ai` ? buyer Harvest Assistant (Gemini, server-side; accessed in the web app at `/ai-assistant`)
  - `POST /api/ai/assist` ? generate a Harvest Assistant reply. **Authentication required:** buyer account with a valid JWT (Bearer token). Request body: `{ "message": string }`.

## Project Structure

```text
src/
  app.ts                 # Express app, middleware, routes
  server.ts              # Bootstrap / listen
  config/                # env, db connection
  middlewares/           # auth, role guard, error handler
  modules/               # feature modules (batch, crop, order, payment, user)
  utils/                 # shared helpers
  types/                 # shared types
```

## Notes

- Authentication is handled by Better Auth in the web app; this API verifies JWTs via the web app's JWKS endpoint (`BETTER_AUTH_URL`).
- Admin accounts are not publicly registerable; admin bootstrap is handled separately.

## License

Academic project (Assignment-10, Category 0008).
