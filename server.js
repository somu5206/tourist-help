"use strict";

require("dotenv").config();

const bcrypt = require("bcryptjs");
const cookieParser = require("cookie-parser");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");
const path = require("path");

const app = express();
const port = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";
const jwtSecret = process.env.JWT_SECRET;
const frontendOrigins = new Set(
  (process.env.FRONTEND_URL || "").split(",").map(origin => origin.trim()).filter(Boolean)
);
const cookieName = "carevoyage_session";
const tokenLifetimeMs = 8 * 60 * 60 * 1000;
let server;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required. Set it in Render or your local .env file.");
}
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("Set JWT_SECRET to a random secret with at least 32 characters.");
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? {} : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

const sampleDoctors = [
  { id: "ananya-rao", name: "Dr. Ananya Rao", specialty: "Dermatologist", degree: "MBBS, MD · Sample credentials", years: 12, hospital: "Greenview Medical Centre", fee: 800, rating: 4.9, reviews: 124, languages: "English, Kannada", city: "Bengaluru", image: "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=240&q=80", keywords: "skin hair rash infection dermatology" },
  { id: "rohan-mehta", name: "Dr. Rohan Mehta", specialty: "Cardiologist", degree: "MBBS, DM · Sample credentials", years: 15, hospital: "Harbor City Health Institute", fee: 1200, rating: 4.8, reviews: 98, languages: "English, Hindi", city: "Chennai", image: "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=240&q=80", keywords: "heart cardiac circulation chest" },
  { id: "maya-iyer", name: "Dr. Maya Iyer", specialty: "Ophthalmologist", degree: "MBBS, MS · Sample credentials", years: 9, hospital: "Greenview Medical Centre", fee: 700, rating: 4.9, reviews: 76, languages: "English, Tamil", city: "Bengaluru", image: "https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=240&q=80", keywords: "eye vision ophthalmology infection" },
  { id: "kabir-khan", name: "Dr. Kabir Khan", specialty: "Orthopedic specialist", degree: "MBBS, MS · Sample credentials", years: 11, hospital: "Himalayan Care & Recovery", fee: 900, rating: 4.7, reviews: 85, languages: "English, Hindi, Urdu", city: "Dehradun", image: "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=240&q=80", keywords: "bone joint orthopedic injury back" },
  { id: "nisha-pillai", name: "Dr. Nisha Pillai", specialty: "ENT specialist", degree: "MBBS, DLO · Sample credentials", years: 8, hospital: "Harbor City Health Institute", fee: 650, rating: 4.8, reviews: 63, languages: "English, Malayalam", city: "Chennai", image: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=240&q=80", keywords: "ear nose throat ent infection" },
  { id: "arjun-desai", name: "Dr. Arjun Desai", specialty: "Dentist", degree: "BDS, MDS · Sample credentials", years: 10, hospital: "Greenview Medical Centre", fee: 500, rating: 4.9, reviews: 109, languages: "English, Gujarati", city: "Bengaluru", image: "https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=240&q=80", keywords: "dental teeth tooth dentist gums" }
];

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((req, res, next) => {
  const origin = req.get("Origin");
  if (!origin || !frontendOrigins.has(origin)) return next();

  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.vary("Origin");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'", "data:", "https://images.unsplash.com"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"]
    }
  }
}));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please try again later." }
});

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isDemo: user.is_demo
  };
}

function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: String(user.id) }, jwtSecret, {
    expiresIn: "8h",
    issuer: "carevoyage"
  });
  res.cookie(cookieName, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: tokenLifetimeMs
  });
}

const requireAuth = asyncRoute(async (req, res, next) => {
  const token = req.cookies[cookieName];
  if (!token) return res.status(401).json({ error: "Sign in to continue." });

  let claims;
  try {
    claims = jwt.verify(token, jwtSecret, { issuer: "carevoyage" });
  } catch {
    return res.status(401).json({ error: "Your session has expired. Please sign in again." });
  }

  const result = await pool.query(
    "SELECT id, name, email, role, is_demo FROM users WHERE id = $1",
    [claims.sub]
  );
  if (!result.rows[0]) return res.status(401).json({ error: "This account is no longer available." });
  req.user = result.rows[0];
  next();
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(60) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role VARCHAR(16) NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor', 'admin')),
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS clinicians (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      degree TEXT NOT NULL,
      years INTEGER NOT NULL,
      hospital TEXT NOT NULL,
      fee INTEGER NOT NULL,
      rating NUMERIC(2, 1) NOT NULL,
      reviews INTEGER NOT NULL,
      languages TEXT NOT NULL,
      city TEXT NOT NULL,
      image TEXT NOT NULL,
      keywords TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id BIGSERIAL PRIMARY KEY,
      patient_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES clinicians(id),
      appointment_date DATE NOT NULL,
      appointment_time VARCHAR(5) NOT NULL,
      visit_type VARCHAR(32) NOT NULL CHECK (visit_type IN ('Video consultation', 'In-person visit')),
      status VARCHAR(16) NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS appointments_patient_date_idx
      ON appointments (patient_id, appointment_date DESC, appointment_time);
  `);

  for (const doctor of sampleDoctors) {
    await pool.query(
      `INSERT INTO clinicians
        (id, name, specialty, degree, years, hospital, fee, rating, reviews, languages, city, image, keywords)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name, specialty = EXCLUDED.specialty, degree = EXCLUDED.degree,
        years = EXCLUDED.years, hospital = EXCLUDED.hospital, fee = EXCLUDED.fee,
        rating = EXCLUDED.rating, reviews = EXCLUDED.reviews, languages = EXCLUDED.languages,
        city = EXCLUDED.city, image = EXCLUDED.image, keywords = EXCLUDED.keywords`,
      [doctor.id, doctor.name, doctor.specialty, doctor.degree, doctor.years, doctor.hospital,
        doctor.fee, doctor.rating, doctor.reviews, doctor.languages, doctor.city, doctor.image, doctor.keywords]
    );
  }

  const demoEmail = "demo.patient@carevoyage.test";
  const demoPassword = process.env.DEMO_ACCOUNT_PASSWORD || "CareVoyageDemo2026!";
  const demoHash = await bcrypt.hash(demoPassword, 12);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, is_demo)
     VALUES ('CareVoyage Demo Patient', $1, $2, 'patient', TRUE)
     ON CONFLICT (email) DO UPDATE SET
       name = EXCLUDED.name,
       password_hash = EXCLUDED.password_hash,
       role = 'patient',
       is_demo = TRUE`,
    [demoEmail, demoHash]
  );
}

app.get("/api/health", asyncRoute(async (req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok" });
}));

app.get("/api/doctors", asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, name, specialty, degree, years, hospital, fee, rating, reviews,
            languages, city, image, keywords
     FROM clinicians ORDER BY name`
  );
  res.json({ doctors: rows });
}));

app.post("/api/auth/login", authLimiter, asyncRoute(async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return res.status(400).json({ error: "Enter your email and password." });

  const { rows } = await pool.query(
    "SELECT id, name, email, password_hash, role, is_demo FROM users WHERE email = $1",
    [email]
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "Email or password is incorrect." });
  }

  setSessionCookie(res, user);
  res.json({ user: publicUser(user) });
}));

app.post("/api/auth/register", authLimiter, asyncRoute(async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (name.length < 2 || name.length > 60) {
    return res.status(400).json({ error: "Name must be between 2 and 60 characters." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ error: "Choose a password with at least 12 characters and no more than 72 UTF-8 bytes." });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'patient')
       RETURNING id, name, email, role, is_demo`,
      [name, email, passwordHash]
    );
    user = result.rows[0];
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "An account with this email already exists." });
    throw error;
  }

  setSessionCookie(res, user);
  res.status(201).json({ user: publicUser(user) });
}));

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie(cookieName, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/"
  });
  res.status(204).end();
});

app.get("/api/appointments", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "patient") return res.status(403).json({ error: "Patient access is required." });
  const { rows } = await pool.query(
    `SELECT a.id, c.name AS doctor, c.specialty, a.appointment_date AS date,
            a.appointment_time AS time, a.visit_type AS "visitType",
            a.status, a.created_at AS "createdAt"
     FROM appointments a
     JOIN clinicians c ON c.id = a.doctor_id
     WHERE a.patient_id = $1
     ORDER BY a.appointment_date DESC, a.appointment_time`,
    [req.user.id]
  );
  res.json({ appointments: rows });
}));

app.post("/api/appointments", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "patient") return res.status(403).json({ error: "Patient access is required." });

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const { doctorId, date, time, visitType } = body;
  const validTimes = new Set(["09:00", "10:30", "12:00", "14:30", "16:00"]);
  const validVisitTypes = new Set(["Video consultation", "In-person visit"]);
  if (typeof doctorId !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
    return res.status(400).json({ error: "Choose a clinician and a valid appointment date." });
  }
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return res.status(400).json({ error: "Choose a real calendar date." });
  }
  if (date <= new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: "Choose a date in the future." });
  }
  if (!validTimes.has(time) || !validVisitTypes.has(visitType)) {
    return res.status(400).json({ error: "Choose an available demo time and visit type." });
  }

  const doctor = await pool.query("SELECT 1 FROM clinicians WHERE id = $1", [doctorId]);
  if (!doctor.rowCount) return res.status(400).json({ error: "That clinician is not available in the demo directory." });

  const result = await pool.query(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, visit_type)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, doctor_id, appointment_date AS date, appointment_time AS time,
               visit_type AS "visitType", status, created_at AS "createdAt"`,
    [req.user.id, doctorId, date, time, visitType]
  );

  res.status(201).json({ appointment: result.rows[0] });
}));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "idext.html"));
});

app.use((req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "API route not found." });
  res.status(404).type("text").send("Not Found");
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }
  console.error("Request failed:", error);
  res.status(500).json({ error: "The server could not complete this request. Please try again." });
});

async function start() {
  await initializeDatabase();
  server = app.listen(port, "0.0.0.0", () => {
    console.log(`CareVoyage listening on port ${port}`);
  });
}

start().catch(error => {
  console.error("CareVoyage startup failed. Check DATABASE_URL and database availability.", error);
  process.exitCode = 1;
});

function shutdown() {
  if (!server) {
    pool.end().catch(error => console.error("Database shutdown failed:", error));
    return;
  }
  server.close(error => {
    if (error) console.error("HTTP server shutdown failed:", error);
    pool.end().catch(poolError => console.error("Database shutdown failed:", poolError));
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
