// Middleware per gestire upload di file, inclusi APK.
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const env = require("../config/env");

const uploadDir = path.resolve(env.uploadPath || "storage/uploads/apks");
const maxUploadSizeMb = Number(process.env.MAX_UPLOAD_SIZE_MB || 250);

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const safeBase = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9-_]/g, "_");

    const timestamp = Date.now();
    cb(null, `${timestamp}_${safeBase}.apk`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext !== ".apk") {
    return cb(new Error("Sono consentiti solo file .apk"));
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxUploadSizeMb * 1024 * 1024,
  },
});

module.exports = upload;
