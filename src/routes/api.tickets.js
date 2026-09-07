// Route API per i ticket del backoffice.
const express = require("express");
const router = express.Router();

const ticketsController = require("../controllers/ticketsController");

router.get("/", ticketsController.listApi);
router.post("/", ticketsController.createApi);
router.get("/clients", ticketsController.clientsApi);
router.get("/clients/:clientId/tickets", ticketsController.clientApi);
router.get("/:id", ticketsController.detailApi);
router.post("/:id/status", ticketsController.updateStatusApi);

module.exports = router;
