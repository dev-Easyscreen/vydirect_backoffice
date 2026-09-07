const db = require("../src/config/db");
const { initializeDatabase } = require("../src/config/db-init");

(async () => {
  try {
    console.log("Initializing DB...");
    await initializeDatabase();
    console.log("DB initialized");
  } catch (error) {
    console.error("DB init error:", error.message);
    process.exitCode = 1;
  } finally {
    db.close((closeErr) => {
      if (closeErr) {
        console.error("Error closing DB:", closeErr.message);
      } else {
        console.log("DB connection closed");
      }
    });
  }
})();
