// Inizializzazione dello schema MySQL e seed dell'utente amministratore.
const bcrypt = require("bcryptjs");
const db = require("./db");
const env = require("./env");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

async function initializeDatabase() {
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      first_name VARCHAR(120) NOT NULL DEFAULT '',
      last_name VARCHAR(120) NOT NULL DEFAULT '',
      email VARCHAR(255) NOT NULL,
      phone_number VARCHAR(50) NOT NULL DEFAULT '',
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('admin', 'operator') NOT NULL DEFAULT 'operator',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_users_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS device_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      client_id VARCHAR(255),
      device_id VARCHAR(255) NOT NULL,
      log_uid VARCHAR(255) NOT NULL,
      level ENUM('INFO', 'WARN', 'ERROR', 'CRITICAL') NOT NULL,
      tag VARCHAR(255),
      event_name VARCHAR(255),
      message TEXT,
      meta_json LONGTEXT,
      ts DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_device_logs_device_uid (device_id, log_uid),
      KEY idx_device_logs_client (client_id),
      KEY idx_device_logs_device_ts (device_id, ts),
      KEY idx_device_logs_level_ts (level, ts)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS apk_releases (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      package_type ENUM('launcher', 'agent', 'app') NOT NULL,
      release_name VARCHAR(255) NOT NULL,
      version_code INT UNSIGNED NOT NULL,
      version_name VARCHAR(100) NOT NULL,
      description TEXT,
      file_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(1000) NOT NULL,
      file_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
      target_scope ENUM('global', 'client', 'device') NOT NULL,
      target_client_id VARCHAR(255),
      target_device_id VARCHAR(255),
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_apk_releases_type_version (package_type, version_code),
      KEY idx_apk_releases_lookup (package_type, is_active, target_scope)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS tickets (
      id VARCHAR(100) NOT NULL,
      client_id VARCHAR(255) NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT NOT NULL,
      category ENUM('tecnico', 'contenuti', 'fatturazione', 'altro') NOT NULL,
      status ENUM('open', 'closed') NOT NULL,
      created_by_user_id VARCHAR(100) NOT NULL,
      created_by_name VARCHAR(255) NOT NULL,
      created_by_email VARCHAR(255) NOT NULL,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      KEY idx_tickets_client_status_created (client_id, status, created_at),
      KEY idx_tickets_status_created (status, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS clients (
      client_uid VARCHAR(128) NOT NULL,
      name VARCHAR(255) NOT NULL DEFAULT '',
      active TINYINT(1) NOT NULL DEFAULT 1,
      external_source VARCHAR(32) NOT NULL DEFAULT 'firebase',
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (client_uid),
      KEY idx_clients_active (active),
      KEY idx_clients_name (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS devices (
      device_uid VARCHAR(128) NOT NULL,
      client_uid VARCHAR(128) NOT NULL,
      firebase_uid VARCHAR(128) NULL,
      name VARCHAR(255) NULL,
      active TINYINT(1) NOT NULL DEFAULT 1,
      first_seen_at DATETIME(3) NULL,
      last_seen_at DATETIME(3) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (device_uid),
      UNIQUE KEY uq_devices_firebase_uid (firebase_uid),
      KEY idx_devices_client_uid (client_uid),
      KEY idx_devices_active (active),
      CONSTRAINT fk_devices_client
        FOREIGN KEY (client_uid) REFERENCES clients (client_uid)
        ON UPDATE CASCADE ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS device_runtime_status (
      device_uid VARCHAR(128) NOT NULL,
      client_uid VARCHAR(128) NOT NULL,
      status ENUM('online', 'offline', 'sleeping') NOT NULL,
      player_state VARCHAR(32) NULL,
      agent_version VARCHAR(64) NULL,
      app_version VARCHAR(64) NULL,
      network_transport VARCHAR(16) NULL,
      network_online TINYINT(1) NULL,
      heartbeat_age_ms BIGINT UNSIGNED NULL,
      watchdog_action VARCHAR(32) NULL,
      wake_mode VARCHAR(16) NULL,
      last_reported_at BIGINT UNSIGNED NULL,
      last_sequence BIGINT UNSIGNED NULL,
      last_event_id VARCHAR(128) NULL,
      last_seen_at DATETIME(3) NOT NULL,
      status_changed_at DATETIME(3) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (device_uid),
      KEY idx_runtime_client_uid (client_uid),
      KEY idx_runtime_status (status),
      KEY idx_runtime_last_seen_at (last_seen_at),
      CONSTRAINT fk_runtime_device
        FOREIGN KEY (device_uid) REFERENCES devices (device_uid)
        ON UPDATE CASCADE ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS device_api_keys (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      client_uid VARCHAR(128) NOT NULL,
      device_uid VARCHAR(128) NOT NULL,
      key_prefix VARCHAR(24) NOT NULL,
      key_hash CHAR(64) NOT NULL,
      label VARCHAR(120) NOT NULL DEFAULT '',
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_by_user_id INT UNSIGNED NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      revoked_at DATETIME(3) NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_device_api_keys_hash (key_hash),
      KEY idx_device_api_keys_client (client_uid, active),
      KEY idx_device_api_keys_device (device_uid, active),
      CONSTRAINT fk_device_api_keys_client
        FOREIGN KEY (client_uid) REFERENCES clients (client_uid)
        ON UPDATE CASCADE ON DELETE RESTRICT,
      CONSTRAINT fk_device_api_keys_device
        FOREIGN KEY (device_uid) REFERENCES devices (device_uid)
        ON UPDATE CASCADE ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function seedAdminUser() {
  if (!env.adminEmail || !env.adminPassword) {
    console.warn("Admin seed skipped: ADMIN_EMAIL or ADMIN_PASSWORD missing.");
    return;
  }

  const hash = await bcrypt.hash(env.adminPassword, 10);
  const firstName = (env.adminFirstName || "Main").trim();
  const lastName = (env.adminLastName || "Admin").trim();
  const phoneNumber = (env.adminPhone || "").trim();

  await run(
    `INSERT IGNORE INTO users (first_name, last_name, email, phone_number, password_hash, role)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [firstName, lastName, env.adminEmail, phoneNumber, hash, "admin"]
  );

  await run(
    `UPDATE users
     SET first_name = CASE WHEN first_name = '' THEN ? ELSE first_name END,
         last_name = CASE WHEN last_name = '' THEN ? ELSE last_name END,
         phone_number = CASE WHEN phone_number = '' THEN ? ELSE phone_number END
     WHERE email = ?`,
    [firstName, lastName, phoneNumber, env.adminEmail]
  );
}

module.exports = { initializeDatabase, seedAdminUser };
