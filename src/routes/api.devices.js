// Route API per la gestione dei dispositivi.
const express = require("express");
const router = express.Router();
const apiAuth = require("../middleware/apiAuth");
const deviceAuth = require("../middleware/deviceAuth");
const runtimeController = require("../controllers/runtimeStatusController");

router.post("/runtime-status", deviceAuth, runtimeController.ingest);
router.get("/:deviceId/runtime-status", apiAuth, runtimeController.getOne);
router.get("/client/:clientId/runtime-status", apiAuth, runtimeController.getByClient);

module.exports = router;
