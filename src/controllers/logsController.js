// Controller per visualizzazione e consultazione dei log.
const db = require("../config/db");
const { getDeviceOwner } = require("../services/firebaseService");

const ALLOWED_LEVELS = ["INFO", "WARN", "ERROR", "CRITICAL"];
const MAX_BATCH_SIZE = 50;

function normalizeLevel(level) {
  return String(level || "").toUpperCase().trim();
}

function safeString(value) {
  if (value === undefined || value === null) return null;
  return String(value).trim();
}

function safeMeta(meta) {
  if (meta === undefined || meta === null) return null;
  try {
    return JSON.stringify(meta);
  } catch (error) {
    return null;
  }
}

function validateSingleLog(log) {
  if (!log || typeof log !== "object") {
    return "Log non valido";
  }

  if (!safeString(log.id)) {
    return "Ogni log deve avere un id";
  }

  const level = normalizeLevel(log.level);
  if (!ALLOWED_LEVELS.includes(level)) {
    return "Livello log non valido";
  }

  if (!safeString(log.ts)) {
    return "Ogni log deve avere un timestamp";
  }

  if (!safeString(log.message)) {
    return "Ogni log deve avere un message";
  }

  return null;
}

exports.ingestLogs = (req, res) => {
  const { clientId, deviceId, logs } = req.body;

  if (!safeString(deviceId)) {
    return res.status(400).json({
      ok: false,
      error: "deviceId obbligatorio",
    });
  }

  if (!Array.isArray(logs) || logs.length === 0) {
    return res.status(400).json({
      ok: false,
      error: "logs deve essere un array non vuoto",
    });
  }

  if (logs.length > MAX_BATCH_SIZE) {
    return res.status(400).json({
      ok: false,
      error: `Batch troppo grande. Massimo ${MAX_BATCH_SIZE} log`,
    });
  }

  for (const log of logs) {
    const validationError = validateSingleLog(log);
    if (validationError) {
      return res.status(400).json({
        ok: false,
        error: validationError,
      });
    }
  }

  let accepted = 0;
  let duplicates = 0;
  let processed = 0;
  let hasErrored = false;

  const sql = `
    INSERT INTO device_logs (
      client_id,
      device_id,
      log_uid,
      level,
      tag,
      event_name,
      message,
      meta_json,
      ts
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  logs.forEach((log) => {
    const params = [
      safeString(clientId),
      safeString(deviceId),
      safeString(log.id),
      normalizeLevel(log.level),
      safeString(log.tag),
      safeString(log.event),
      safeString(log.message),
      safeMeta(log.meta),
      safeString(log.ts),
    ];

    db.run(sql, params, function (err) {
      if (hasErrored) return;

      if (err) {
        if (err.message.includes("UNIQUE")) {
          duplicates += 1;
        } else {
          hasErrored = true;
          console.error("❌ Errore insert log:", err.message);
          return res.status(500).json({
            ok: false,
            error: "Errore salvataggio log",
          });
        }
      } else {
        accepted += 1;
      }

      processed += 1;

      if (processed === logs.length && !hasErrored) {
        return res.json({
          ok: true,
          accepted,
          duplicates,
        });
      }
    });
  });
};

exports.listPage = (req, res) => {
  const { deviceId = "", clientId = "", level = "" } = req.query;

  let sql = `
    SELECT *
    FROM device_logs
    WHERE 1 = 1
  `;

  const params = [];

  if (safeString(deviceId)) {
    sql += ` AND device_id = ?`;
    params.push(safeString(deviceId));
  }

  if (safeString(clientId)) {
    sql += ` AND client_id = ?`;
    params.push(safeString(clientId));
  }

  if (safeString(level) && ALLOWED_LEVELS.includes(normalizeLevel(level))) {
    sql += ` AND level = ?`;
    params.push(normalizeLevel(level));
  }

  sql += ` ORDER BY ts DESC, id DESC LIMIT 200`;

  db.all(sql, params, (err, rows) => {
    if (err) {
      console.error("❌ Errore lista logs:", err.message);
      return res.status(500).send("Errore caricamento logs");
    }

    const parsedRows = (rows || []).map((row) => {
      let meta = null;
      try {
        meta = row.meta_json ? JSON.parse(row.meta_json) : null;
      } catch (_) {
        meta = row.meta_json;
      }

      return {
        ...row,
        meta,
      };
    });

    res.render("logs", {
      user: req.session.user,
      logs: parsedRows,
      filters: {
        deviceId,
        clientId,
        level,
      },
    });
  });
};

exports.listApi = (req, res) => {
  const { deviceId = "", clientId = "", level = "" } = req.query;

  let sql = `
    SELECT *
    FROM device_logs
    WHERE 1 = 1
  `;

  const params = [];

  if (safeString(deviceId)) {
    sql += ` AND device_id = ?`;
    params.push(safeString(deviceId));
  }

  if (safeString(clientId)) {
    sql += ` AND client_id = ?`;
    params.push(safeString(clientId));
  }

  if (safeString(level) && ALLOWED_LEVELS.includes(normalizeLevel(level))) {
    sql += ` AND level = ?`;
    params.push(normalizeLevel(level));
  }

  sql += ` ORDER BY ts DESC, id DESC LIMIT 200`;

  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({
        ok: false,
        error: "Errore lettura logs",
      });
    }

    return res.json({
      ok: true,
      logs: rows || [],
    });
  });
};

exports.latestCriticalErrors = (req, res) => {
  db.all(
    `
    SELECT *
    FROM device_logs
    WHERE level IN ('ERROR', 'CRITICAL')
    ORDER BY ts DESC, id DESC
    LIMIT 50
    `,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          ok: false,
          error: "Errore lettura errori",
        });
      }

      return res.json({
        ok: true,
        logs: rows || [],
      });
    }
  );
};

exports.deviceOwner = async (req, res) => {
  try {
    const owner = await getDeviceOwner({
      clientId: req.query.clientId,
      deviceId: req.query.deviceId,
    });

    return res.json({ ok: true, owner });
  } catch (error) {
    console.error("Errore lettura proprietario device da Firebase:", error.message);

    if (["FIREBASE_NOT_CONFIGURED", "INVALID_ID"].includes(error.code)) {
      return res.status(503).json({ ok: false, error: error.message });
    }

    return res.status(502).json({
      ok: false,
      error: "Impossibile leggere i dati del device da Firebase",
    });
  }
};
