# CareVoyage demo

This project can be deployed as a Render **Static Site** without a paid backend service. The static deployment is a browse-only demo: doctor search and sample previews work, while sign-in and appointment booking are unavailable. The Express backend source remains in `server.js`, but the Render Blueprint does not deploy it.

## Deploy on Render

1. Push this repository, including `render.yaml`, to GitHub.
2. In Render, choose **New → Blueprint**, select the repository, and apply the Blueprint. It creates only the static frontend; the build command is `npm run build:static` and the publish directory is `dist`.
3. Open the Static Site URL. No backend URL, database, or API environment variables are needed.

The backend source is retained for local development or a future backend host. Running it locally requires Node.js 20+ and a reachable PostgreSQL database; the public static site will not connect to a locally running backend.

## Backend demo account

- Email: `demo.patient@carevoyage.test`
- Password: `CareVoyageDemo2026!`

These credentials apply only when running the backend. The public static deployment has no sign-in feature.

When the backend is running, the sign-in dialog lets you create a patient demo account. Passwords are hashed with bcrypt and sessions use an HTTP-only cookie. Use fictional details only; clinician listings and hospital information remain sample data.

## Run locally

Requirements: Node.js 20+ and a reachable PostgreSQL database.

```powershell
npm.cmd install
```

Create a `.env` file with `DATABASE_URL` set to your PostgreSQL connection string and `JWT_SECRET` set to a random value of at least 32 characters. Then run:

```powershell
npm.cmd start
```

Open `http://localhost:3000`. To verify the server syntax, run `npm.cmd run check`.

## API included

- `GET /api/health` — checks the server and database.
- `GET /api/doctors` — reads seeded sample clinicians from PostgreSQL.
- `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `POST /api/auth/logout` — patient accounts and HTTP-only cookie sessions.
- `GET /api/appointments`, `POST /api/appointments` — authenticated patient's demo booking history and booking creation.

These routes are available only when `server.js` is running; Render's static deployment does not host them.

Payment collection, live video, medical-record storage, clinician credential verification, and real provider/hospital data are not implemented. Do not enter real health information or use this demo to make medical decisions.
