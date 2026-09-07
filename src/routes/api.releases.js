const express = require("express");
const router = express.Router();

const releasesController = require("../controllers/releasesController");

router.get("/", releasesController.listApi);
router.get("/:id/download", releasesController.downloadRelease);

module.exports = router;