# KrishiHaat API

Server-side REST API for **KrishiHaat** ? a farm-to-home harvest pre-order platform (Assignment-10, Category 0008).

## Project Purpose

Provides secure APIs for authentication verification, crop/batch management, pre-orders, Stripe payment verification/webhooks, dashboard stats, and the AI Harvest Assistant.

## Live URL

- **API (Live):** https://krishihat-server-nine.vercel.app/
- **Client Repo:** https://github.com/coderrabiul26/krishihaat-client
- **Server Repo:** https://github.com/coderrabiul26/krishihaat-server

## Admin Credentials

- **Email:** `admin@email.com`
- **Password:** `Aasdf1234`

> Default local seed credentials (from `src/scripts/seed.ts`). For a deployed demo, use the configured admin credentials.

## Key Features

- JWT verification via Better Auth JWKS (`jose`)
- Role-based authorization (User / Operator / Admin)
- Crop and harvest batch APIs (public + protected)
- Pre-order APIs with server-side total calculation
- Stripe Checkout session creation + server-side payment verification
- Stripe webhook handling (signature verified, idempotent processing)
- Atomic stock reservation to prevent overselling
- Admin/operator dashboard stats and management endpoints
- AI Harvest Assistant endpoint (`POST /api/ai/assist`, Gemini server-side)

## NPM Packages Used

- **Core:** express, cors, dotenv, typescript
- **Database:** mongoose, mongodb
- **Auth/Validation:** jose, zod
- **Payments:** stripe
- **Dev:** tsx, @types/node, @types/express, @types/cors

## Run Locally

```bash
npm install
cp .env.example .env
npm run dev
```

> Configure `.env` from `.env.example` (do not commit secrets). Gemini key (`GEMINI_API_KEY`) is server-only.

---
**Assignment:** Assignment-10 (Category 0008) ? KrishiHaat
