if (process.env.NODE_ENV !== "production") {
  require("dotenv").config({ quiet: true });
}

const mysql = require("mysql2/promise");

const config = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectTimeout: 10000,
};

const required = ["host", "user", "password", "database"];
const missing = required.filter((key) => !config[key]);

if (missing.length > 0) {
  console.error(`Variabili mancanti: ${missing.join(", ")}`);
  process.exit(1);
}

async function main() {
  let connection;

  try {
    connection = await mysql.createConnection(config);
    const [result] = await connection.query("SELECT 1 AS connected");
    const [tables] = await connection.query("SHOW TABLES");

    console.log(`Connessione MySQL riuscita: ${config.user}@${config.host}:${config.port}/${config.database}`);
    console.log(`SELECT 1: ${result[0].connected === 1 ? "OK" : "ERRORE"}`);
    console.log("Tabelle:", tables.map((row) => Object.values(row)[0]).join(", ") || "nessuna");
  } catch (error) {
    console.error("Connessione MySQL fallita:", error.code || error.message);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

main();
