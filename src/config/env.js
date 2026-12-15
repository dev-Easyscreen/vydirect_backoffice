// Configurazione e lettura delle variabili d'ambiente.
// In locale usiamo .env.local; in produzione usiamo .env. Le variabili già
// presenti nell'ambiente di Hostinger hanno precedenza sui valori del file.
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const requestedEnvironment = String(process.env.NODE_ENV || "")
  .trim()
  .toLowerCase();
const isProduction = requestedEnvironment === "production";
const localEnvPath = path.resolve(process.cwd(), ".env.local");
const productionEnvPath = path.resolve(process.cwd(), ".env");

const envPath = isProduction
  ? productionEnvPath
  : fs.existsSync(localEnvPath)
    ? localEnvPath
    : productionEnvPath;

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, quiet: true });
}

function normalizeFirebasePrivateKey(value) {
  if (!value) return undefined;

  return String(value)
    // Gestisce anche il caso in cui sia stato incollato il valore JSON
    // completo, lasciando accidentalmente il finale `",`.
    .replace(/["']\s*,?\s*$/, "")
    .replace(/^["']\s*/, "")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .trim();
}

const sessionSecret =
  process.env.SESSION_SECRET || "dev_session_secret_change_me";

if (!process.env.SESSION_SECRET) {
  console.warn("SESSION_SECRET is missing. Set it in production environment variables.");
}

module.exports = {
  port: Number(process.env.PORT || 3000),
  sessionSecret,
  dbHost: process.env.DB_HOST || "localhost",
  dbPort: Number(process.env.DB_PORT || 3306),
  dbUser: process.env.DB_USER,
  dbPassword: process.env.DB_PASSWORD,
  dbName: process.env.DB_NAME,
  firebaseConfig: {
    apiKey: process.env.FIREBASE_API_KEY,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN,
    projectId: process.env.FIREBASE_PROJECT_ID,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.FIREBASE_APP_ID,
    measurementId: process.env.FIREBASE_MEASUREMENT_ID,
  },
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID,
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  firebasePrivateKey: normalizeFirebasePrivateKey(process.env.FIREBASE_PRIVATE_KEY),
  uploadPath: process.env.UPLOAD_PATH || "storage/uploads/apks",
  apiToken: process.env.API_TOKEN,
  apiAuthHeader: process.env.API_AUTH_HEADER || "x-api-token",
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  adminFirstName: process.env.ADMIN_FIRST_NAME,
  adminLastName: process.env.ADMIN_LAST_NAME,
  adminPhone: process.env.ADMIN_PHONE,
};
