// Route API per la gestione dei log.
const express = require("express");
const router = express.Router();

const logsController = require("../controllers/logsController");

router.post("/ingest", logsController.ingestLogs);
router.get("/", logsController.listApi);
router.get("/errors/latest", logsController.latestCriticalErrors);
router.get("/device-owner", logsController.deviceOwner);

module.exports = router;
