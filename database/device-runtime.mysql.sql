-- Registro device e stato runtime.
-- Eseguire sul database MySQL selezionato in phpMyAdmin.
-- Non contiene playlist, media o configurazioni Firebase.

SET NAMES utf8mb4;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Il registro devices deve essere popolato prima di accettare heartbeat.
-- Esempio:
-- INSERT INTO clients (client_uid, name) VALUES ('client_123', 'Azienda Demo');
-- INSERT INTO devices (device_uid, client_uid, firebase_uid, name)
-- VALUES ('device_456', 'client_123', 'firebase-auth-uid', 'Device Demo');

SHOW TABLES;
