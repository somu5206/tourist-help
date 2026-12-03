# CareVoyage demo

This repository is a small Node.js/Express app. Render must run it as a **Web Service**, not as a Static Site. The previous “Not Found” page is what Render shows when it is serving a static site or when no `/` route is configured; `server.js` now serves `idext.html` at `/` and provides the app's API.

## Deploy on Render

1. Push this repository, including `render.yaml`, to GitHub.
2. In Render, choose **New → Blueprint**, select the repository, and apply the Blueprint. Do not create a Static Site. This creates a new Web Service with its own URL; the old Static Site URL will continue showing its old deployment until you replace or remove that service.
3. The Blueprint creates a Node web service and PostgreSQL database. The service runs `npm install` and `npm start`; database tables and sample clinicians/demo account are initialized on startup.
4. Open the Render service's `onrender.com` URL. Check `/api/health`; it should return `{"status":"ok"}`. If it does not, inspect the service logs for database startup errors.

The free web service can spin down while idle, so its first request may take about a minute. Render's free PostgreSQL databases expire after 30 days; change the database `plan` in `render.yaml` to a paid plan for data that must persist. This app stores only demo appointments; do not use it for patient records or real care.

## Demo account

- Email: `demo.patient@carevoyage.test`
- Password: `CareVoyageDemo2026!`

The demo password is deliberately public and is for the sample patient account only. The seeded account must never be given access to real patient, provider, payment, or administrative data. Change `DEMO_ACCOUNT_PASSWORD` in `render.yaml` before deploying if you want a different demo password; the server hashes it before storing it.

The sign-in dialog also lets you create a patient demo account. Passwords are hashed with bcrypt; the session is an HTTP-only cookie. Account email addresses and sample bookings are stored in PostgreSQL and can be viewed only by that signed-in account. Use fictional details only. Clinician listings and hospital information remain sample data.

## Run locally

Requirements: Node.js 20+ and a reachable PostgreSQL database.

```powershell
npm install
Copy-Item .env.example .env
```

Edit `.env` and set `DATABASE_URL` to your PostgreSQL connection string and `JWT_SECRET` to a random value of at least 32 characters. Then run:

```powershell
npm start
```

Open `http://localhost:3000`. To verify the server syntax, run `npm run check`.

## API included

- `GET /api/health` — checks the server and database.
- `GET /api/doctors` — reads seeded sample clinicians from PostgreSQL.
- `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `POST /api/auth/logout` — patient accounts and HTTP-only cookie sessions.
- `GET /api/appointments`, `POST /api/appointments` — authenticated patient's demo booking history and booking creation.

Payment collection, live video, medical-record storage, clinician credential verification, and real provider/hospital data are not implemented. Do not enter real health information or use this demo to make medical decisions.
