const crypto = require("crypto");
const db = require("../config/db");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onResult(error) {
      if (error) return reject(error);
      return resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) return reject(error);
      return resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) return reject(error);
      return resolve(rows || []);
    });
  });
}

function hashKey(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function createRawKey() {
  return `vyd_hb_${crypto.randomBytes(32).toString("base64url")}`;
}

async function listClientApiKeys(clientUid) {
  return all(
    `SELECT id, client_uid, device_uid, key_prefix, label, active, created_by_user_id, created_at, revoked_at
     FROM device_api_keys
     WHERE client_uid = ?
     ORDER BY active DESC, created_at DESC, id DESC`,
    [clientUid]
  );
}

async function createDeviceApiKey({ clientUid, deviceUid, label, createdByUserId }) {
  const device = await get(
    `SELECT d.device_uid, d.client_uid, d.active AS device_active, c.active AS client_active
     FROM devices d
     INNER JOIN clients c ON c.client_uid = d.client_uid
     WHERE d.device_uid = ? AND d.client_uid = ?
     LIMIT 1`,
    [deviceUid, clientUid]
  );

  if (!device) {
    const error = new Error("Device non associato al cliente");
    error.code = "DEVICE_NOT_FOUND";
    throw error;
  }

  if (!device.device_active || !device.client_active) {
    const error = new Error("Il cliente o il device è disabilitato");
    error.code = "DEVICE_DISABLED";
    throw error;
  }

  const rawKey = createRawKey();
  const result = await run(
    `INSERT INTO device_api_keys
      (client_uid, device_uid, key_prefix, key_hash, label, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      clientUid,
      deviceUid,
      rawKey.slice(0, 16),
      hashKey(rawKey),
      String(label || "Heartbeat device").trim().slice(0, 120),
      createdByUserId || null,
    ]
  );

  return {
    id: Number(result.lastID),
    clientUid,
    deviceUid,
    keyPrefix: rawKey.slice(0, 16),
    key: rawKey,
  };
}

async function findActiveDeviceApiKey(rawKey, deviceUid) {
  const keyHash = hashKey(rawKey);
  return get(
    `SELECT k.id, k.client_uid, k.device_uid, k.active AS key_active,
            d.active AS device_active, c.active AS client_active
     FROM device_api_keys k
     INNER JOIN devices d ON d.device_uid = k.device_uid
     INNER JOIN clients c ON c.client_uid = k.client_uid
     WHERE k.key_hash = ? AND k.device_uid = ?
     LIMIT 1`,
    [keyHash, deviceUid]
  );
}

async function revokeDeviceApiKey(clientUid, keyId) {
  const result = await run(
    `UPDATE device_api_keys
     SET active = 0, revoked_at = UTC_TIMESTAMP(3)
     WHERE id = ? AND client_uid = ? AND active = 1`,
    [keyId, clientUid]
  );
  return Number(result.changes) > 0;
}

module.exports = {
  listClientApiKeys,
  createDeviceApiKey,
  findActiveDeviceApiKey,
  revokeDeviceApiKey,
};
