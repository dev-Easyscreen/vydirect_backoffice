const db = require("../config/db");
const { verifyFirebaseIdToken } = require("../services/firebaseService");

const rateWindow = new Map();
const MAX_REQUESTS_PER_MINUTE = 20;

function bearerToken(req) {
  const header = req.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : null;
}

function getDevice(dbQuery, params) {
  return new Promise((resolve, reject) => {
    db.get(dbQuery, params, (error, row) => (error ? reject(error) : resolve(row || null)));
  });
}

module.exports = async function deviceAuth(req, res, next) {
  try {
    const token = bearerToken(req);
    if (!token) return res.status(401).json({ ok: false, error: "DEVICE_TOKEN_MISSING" });

    const decoded = await verifyFirebaseIdToken(token);
    const deviceUid = String(req.body?.deviceUid || req.body?.deviceId || "").trim();
    if (!deviceUid) return res.status(400).json({ ok: false, error: "deviceUid obbligatorio" });

    const device = await getDevice(
      `SELECT device_uid, client_uid, firebase_uid, active
       FROM devices WHERE device_uid = ? LIMIT 1`,
      [deviceUid]
    );

    if (!device) return res.status(404).json({ ok: false, error: "DEVICE_NOT_REGISTERED" });
    if (!device.active) return res.status(403).json({ ok: false, error: "DEVICE_DISABLED" });

    const tokenMatchesDevice = decoded.uid === deviceUid || decoded.uid === device.firebase_uid;
    if (!tokenMatchesDevice) return res.status(403).json({ ok: false, error: "DEVICE_NOT_AUTHORIZED" });

    const requestedClientUid = String(req.body?.clientUid || req.body?.clientId || "").trim();
    if (requestedClientUid && requestedClientUid !== device.client_uid) {
      return res.status(409).json({ ok: false, error: "CLIENT_DEVICE_MISMATCH" });
    }

    const now = Date.now();
    const previous = rateWindow.get(device.device_uid);
    const current = previous && now - previous.startedAt < 60000
      ? previous
      : { startedAt: now, count: 0 };

    current.count += 1;
    rateWindow.set(device.device_uid, current);
    if (current.count > MAX_REQUESTS_PER_MINUTE) {
      res.set("Retry-After", "60");
      return res.status(429).json({ ok: false, error: "RATE_LIMIT_EXCEEDED" });
    }

    req.deviceAuth = { uid: decoded.uid, deviceUid: device.device_uid, clientUid: device.client_uid };
    return next();
  } catch (error) {
    console.error("Device authentication failed:", error.code || error.message);
    return res.status(401).json({ ok: false, error: "DEVICE_TOKEN_INVALID" });
  }
};
