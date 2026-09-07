// Pool MySQL condiviso dall'applicazione.
const mysql = require("mysql2");
const env = require("./env");

const required = [
  ["DB_HOST", env.dbHost],
  ["DB_USER", env.dbUser],
  ["DB_PASSWORD", env.dbPassword],
  ["DB_NAME", env.dbName],
];

const missing = required.filter(([, value]) => !value).map(([name]) => name);
if (missing.length > 0) {
  console.warn(`Database MySQL non configurato. Variabili mancanti: ${missing.join(", ")}`);
}

const pool = mysql.createPool({
  host: env.dbHost,
  port: env.dbPort,
  user: env.dbUser,
  password: env.dbPassword,
  database: env.dbName,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 5),
  queueLimit: 0,
  connectTimeout: 10000,
  charset: "utf8mb4",
});

console.log(`MySQL pool configurato: ${env.dbUser || "<user>"}@${env.dbHost}:${env.dbPort}/${env.dbName || "<database>"}`);

function normalizeArgs(params, callback) {
  if (typeof params === "function") return { params: [], callback: params };
  return { params: params || [], callback };
}

function report(callback, context, error, result) {
  if (typeof callback !== "function") {
    if (error) throw error;
    return;
  }
  callback.call(context, error, result);
}

const db = {
  run(sql, params, callback) {
    const args = normalizeArgs(params, callback);
    pool.query(sql, args.params, (error, result) => {
      const context = {
        lastID: Number(result?.insertId || 0),
        changes: Number(result?.affectedRows || 0),
      };
      report(args.callback, context, error);
    });
    return this;
  },

  get(sql, params, callback) {
    const args = normalizeArgs(params, callback);
    pool.query(sql, args.params, (error, rows) => {
      report(args.callback, null, error, rows?.[0]);
    });
    return this;
  },

  all(sql, params, callback) {
    const args = normalizeArgs(params, callback);
    pool.query(sql, args.params, (error, rows) => {
      report(args.callback, null, error, rows);
    });
    return this;
  },

  close(callback) {
    pool.end((error) => report(callback, null, error));
  },
};

module.exports = db;
