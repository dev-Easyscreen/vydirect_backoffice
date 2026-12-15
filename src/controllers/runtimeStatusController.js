const db = require("../config/db");

const ALLOWED_STATUS = ["online", "offline", "sleeping"];
const ALLOWED_PLAYER_STATES = ["BOOTING", "PAIRING", "PLAYING", "SLEEPING", "ERROR"];
const ALLOWED_NETWORKS = ["WIFI", "ETHERNET", "CELLULAR", "OTHER", "NONE"];
const ALLOWED_WATCHDOG = ["DO_NOTHING", "RESTART_PLAYER", "ENTER_SAFE_MODE"];
const ALLOWED_WAKE_MODES = ["ACTIVE", "STANDBY"];

function run(sql, params = []) {
  return new Promise((resolve, reject) => db.run(sql, params, function (error) {
    if (error) reject(error);
    else resolve(this);
  }));
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => db.get(sql, params, (error, row) => {
    if (error) reject(error);
    else resolve(row || null);
  }));
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => db.all(sql, params, (error, rows) => {
    if (error) reject(error);
    else resolve(rows || []);
  }));
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function validatePayload(body) {
  const errors = {};
  const status = String(body.status || "").toLowerCase();
  const reportedAt = numberOrNull(body.reportedAt);
  const sequence = numberOrNull(body.sequence) ?? reportedAt;

  if (!ALLOWED_STATUS.includes(status)) errors.status = "Valore non ammesso";
  if (reportedAt === null) errors.reportedAt = "Timestamp epoch in millisecondi obbligatorio";
  if (sequence === null) errors.sequence = "Sequence numerica o reportedAt obbligatorio";
  if (body.playerState && !ALLOWED_PLAYER_STATES.includes(body.playerState)) errors.playerState = "Valore non ammesso";
  if (body.networkTransport && !ALLOWED_NETWORKS.includes(body.networkTransport)) errors.networkTransport = "Valore non ammesso";
  if (body.watchdogAction && !ALLOWED_WATCHDOG.includes(body.watchdogAction)) errors.watchdogAction = "Valore non ammesso";
  if (body.wakeMode && !ALLOWED_WAKE_MODES.includes(body.wakeMode)) errors.wakeMode = "Valore non ammesso";

  return { errors, status, reportedAt, sequence };
}

function serializeRow(row) {
  if (!row) return null;
  return {
    deviceId: row.device_uid,
    clientId: row.client_uid,
    deviceUid: row.device_uid,
    clientUid: row.client_uid,
    name: row.name || null,
    status: row.status || "unknown",
    playerState: row.player_state || null,
    agentVersion: row.agent_version || null,
    appVersion: row.app_version || null,
    networkTransport: row.network_transport || null,
    networkOnline: row.network_online === null ? null : Boolean(row.network_online),
    heartbeatAgeMs: row.heartbeat_age_ms === null ? null : Number(row.heartbeat_age_ms),
    lastReportedAt: row.last_reported_at === null ? null : Number(row.last_reported_at),
    lastSequence: row.last_sequence === null ? null : Number(row.last_sequence),
    lastSeenAt: row.last_seen_at || null,
    statusChangedAt: row.status_changed_at || null,
    updatedAt: row.updated_at || null,
  };
}

exports.ingest = async (req, res) => {
  const { errors, status, reportedAt, sequence } = validatePayload(req.body || {});
  if (Object.keys(errors).length) {
    return res.status(400).json({ ok: false, error: "VALIDATION_ERROR", message: "Payload non valido", fields: errors });
  }

  const { deviceUid, clientUid } = req.deviceAuth;
  const existing = await get(`SELECT status, last_sequence, last_reported_at FROM device_runtime_status WHERE device_uid = ?`, [deviceUid]);
  const currentSequence = existing?.last_sequence === null || existing?.last_sequence === undefined ? null : Number(existing.last_sequence);

  if (currentSequence !== null && sequence === currentSequence) {
    return res.json({ ok: true, accepted: false, duplicate: true, stale: false, deviceId: deviceUid, clientId: clientUid, deviceUid, clientUid, status: existing.status, serverTime: new Date().toISOString() });
  }

  if (currentSequence !== null && sequence < currentSequence) {
    return res.json({ ok: true, accepted: false, duplicate: false, stale: true, deviceId: deviceUid, clientId: clientUid, deviceUid, clientUid, serverTime: new Date().toISOString() });
  }

  const body = req.body || {};
  await run(`
    INSERT INTO device_runtime_status (
      device_uid, client_uid, status, player_state, agent_version, app_version,
      network_transport, network_online, heartbeat_age_ms, watchdog_action, wake_mode,
      last_reported_at, last_sequence, last_event_id, last_seen_at, status_changed_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))
    ON DUPLICATE KEY UPDATE
      client_uid = VALUES(client_uid),
      status_changed_at = CASE WHEN status <> VALUES(status) THEN UTC_TIMESTAMP(3) ELSE status_changed_at END,
      status = VALUES(status),
      player_state = VALUES(player_state),
      agent_version = VALUES(agent_version),
      app_version = VALUES(app_version),
      network_transport = VALUES(network_transport),
      network_online = VALUES(network_online),
      heartbeat_age_ms = VALUES(heartbeat_age_ms),
      watchdog_action = VALUES(watchdog_action),
      wake_mode = VALUES(wake_mode),
      last_reported_at = VALUES(last_reported_at),
      last_sequence = VALUES(last_sequence),
      last_event_id = VALUES(last_event_id),
      last_seen_at = UTC_TIMESTAMP(3),
      updated_at = UTC_TIMESTAMP(3)
  `, [
    deviceUid, clientUid, status,
    body.playerState || null,
    body.agentVersion || null,
    body.appVersion || null,
    body.networkTransport || null,
    body.networkOnline === undefined ? null : Boolean(body.networkOnline),
    numberOrNull(body.heartbeatAgeMs),
    body.watchdogAction || null,
    body.wakeMode || null,
    reportedAt,
    sequence,
    body.eventId || `${deviceUid}:${sequence}`,
  ]);

  const row = await get(`SELECT * FROM device_runtime_status WHERE device_uid = ?`, [deviceUid]);
  return res.json({
    ok: true,
    accepted: true,
    duplicate: false,
    stale: false,
    deviceId: deviceUid,
    clientId: clientUid,
    deviceUid,
    clientUid,
    status,
    serverTime: new Date().toISOString(),
    lastSeenAt: row?.last_seen_at || null,
  });
};

exports.getOne = async (req, res) => {
  const row = await get(`
    SELECT d.device_uid, d.client_uid, d.name, r.*
    FROM devices d
    LEFT JOIN device_runtime_status r ON r.device_uid = d.device_uid
    WHERE d.device_uid = ? AND d.active = 1
  `, [req.params.deviceId]);

  if (!row) return res.status(404).json({ ok: false, error: "DEVICE_NOT_FOUND" });
  return res.json({ ok: true, device: serializeRow(row) });
};

exports.getByClient = async (req, res) => {
  const rows = await all(`
    SELECT d.device_uid, d.client_uid, d.name, r.*
    FROM devices d
    LEFT JOIN device_runtime_status r ON r.device_uid = d.device_uid
    WHERE d.client_uid = ? AND d.active = 1
    ORDER BY d.name ASC, d.device_uid ASC
  `, [req.params.clientId]);

  const devices = rows.map(serializeRow);
  const summary = devices.reduce((result, device) => {
    result.total += 1;
    if (result[device.status] !== undefined) result[device.status] += 1;
    return result;
  }, { total: 0, online: 0, offline: 0, sleeping: 0 });

  return res.json({ ok: true, devices, summary });
};
