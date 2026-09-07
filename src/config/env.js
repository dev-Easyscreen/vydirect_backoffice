// Configurazione e lettura delle variabili d'ambiente.
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const hasLocalEnv = fs.existsSync(path.resolve(".env.local"));
const environment = process.env.NODE_ENV || (hasLocalEnv ? "development" : "production");
const envFileName = environment === "production" ? ".env" : ".env.local";
const envFilePath = path.resolve(envFileName);

if (fs.existsSync(envFilePath)) {
  dotenv.config({ path: envFilePath, quiet: true });
} else {
  console.warn(`File ambiente non trovato: ${envFileName}`);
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
  firebasePrivateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  uploadPath: process.env.UPLOAD_PATH || "storage/uploads/apks",
  apiToken: process.env.API_TOKEN,
  apiAuthHeader: process.env.API_AUTH_HEADER || "x-api-token",
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  adminFirstName: process.env.ADMIN_FIRST_NAME,
  adminLastName: process.env.ADMIN_LAST_NAME,
  adminPhone: process.env.ADMIN_PHONE,
};
