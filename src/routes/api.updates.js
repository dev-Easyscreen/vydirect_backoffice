// Route API per la gestione degli aggiornamenti.
const express = require("express");
const router = express.Router();

const updatesController = require("../controllers/updatesController");

router.get("/check", updatesController.checkUpdates);

module.exports = router;