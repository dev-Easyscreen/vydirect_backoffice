const db = require("../src/config/db");
const { initializeDatabase, seedAdminUser } = require("../src/config/db-init");

(async () => {
  try {
    await initializeDatabase();
    await seedAdminUser();
    console.log("Admin user seeded");
  } catch (error) {
    console.error("Seed error:", error.message);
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
