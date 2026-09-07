// Controller per gestione release e upload APK.
const path = require("path");
const fs = require("fs");
const db = require("../config/db");
const env = require("../config/env");

const uploadDir = path.resolve(env.uploadPath || "storage/uploads/apks");

function validateReleasePayload(body) {
  const {
    packageType,
    releaseName,
    versionCode,
    versionName,
    description,
    targetScope,
    targetClientId,
    targetDeviceId,
  } = body;

  if (!packageType || !["launcher", "agent", "app"].includes(packageType)) {
    return "packageType non valido";
  }

  if (!releaseName || !releaseName.trim()) {
    return "releaseName obbligatorio";
  }

  if (!versionCode || Number.isNaN(Number(versionCode))) {
    return "versionCode obbligatorio e numerico";
  }

  if (!versionName || !versionName.trim()) {
    return "versionName obbligatorio";
  }

  if (!targetScope || !["global", "client", "device"].includes(targetScope)) {
    return "targetScope non valido";
  }

  if (targetScope === "client" && !targetClientId?.trim()) {
    return "targetClientId obbligatorio per scope client";
  }

  if (targetScope === "device" && !targetDeviceId?.trim()) {
    return "targetDeviceId obbligatorio per scope device";
  }

  return null;
}

exports.listPage = (req, res) => {
  db.all(
    `
    SELECT *
    FROM apk_releases
    ORDER BY created_at DESC, id DESC
    `,
    [],
    (err, rows) => {
      if (err) {
        console.error("❌ Errore lista releases:", err.message);
        return res.status(500).send("Errore caricamento releases");
      }

      res.render("releases", {
        user: req.session.user,
        releases: rows || [],
      });
    }
  );
};

exports.uploadPage = (req, res) => {
  res.render("release-upload", {
    user: req.session.user,
    error: null,
    formData: {},
  });
};

exports.uploadRelease = (req, res) => {
  const validationError = validateReleasePayload(req.body);

  if (validationError) {
    return res.status(400).render("release-upload", {
      user: req.session.user,
      error: validationError,
      formData: req.body,
    });
  }

  if (!req.file) {
    return res.status(400).render("release-upload", {
      user: req.session.user,
      error: "apkFile obbligatorio",
      formData: req.body,
    });
  }

  const {
    packageType,
    releaseName,
    versionCode,
    versionName,
    description,
    targetScope,
    targetClientId,
    targetDeviceId,
  } = req.body;

  const sql = `
    INSERT INTO apk_releases (
      package_type,
      release_name,
      version_code,
      version_name,
      description,
      file_name,
      file_path,
      file_size,
      target_scope,
      target_client_id,
      target_device_id,
      is_active
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `;

  const params = [
    packageType,
    releaseName.trim(),
    Number(versionCode),
    versionName.trim(),
    description?.trim() || null,
    req.file.originalname,
    req.file.filename,
    req.file.size,
    targetScope,
    targetClientId?.trim() || null,
    targetDeviceId?.trim() || null,
  ];

  db.run(sql, params, function (err) {
    if (err) {
      console.error("❌ Errore insert release:", err.message);

      let userMessage = "Errore salvataggio release";
      if (err.message.includes("UNIQUE")) {
        userMessage = "Esiste già una release con stesso packageType e versionCode";
      }

      return res.status(400).render("release-upload", {
        user: req.session.user,
        error: userMessage,
        formData: req.body,
      });
    }

    return res.redirect("/releases");
  });
};

exports.listApi = (req, res) => {
  db.all(
    `
    SELECT *
    FROM apk_releases
    ORDER BY created_at DESC, id DESC
    `,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ ok: false, error: "Errore lettura releases" });
      }

      res.json({ ok: true, releases: rows || [] });
    }
  );
};

exports.downloadRelease = (req, res) => {
  const { id } = req.params;

  db.get(
    `SELECT * FROM apk_releases WHERE id = ? AND is_active = 1`,
    [id],
    (err, row) => {
      if (err || !row) {
        return res.status(404).send("Release non trovata");
      }

      const storedFileName = path.basename(row.file_path || row.file_name);
      const persistentPath = path.resolve(uploadDir, storedFileName);
      const legacyPath = row.file_path && path.isAbsolute(row.file_path)
        ? path.resolve(row.file_path)
        : null;
      const downloadPath = legacyPath && fs.existsSync(legacyPath)
        ? legacyPath
        : persistentPath;

      return res.download(downloadPath, row.file_name);
    }
  );
};
