-- EasyScreen / Vydirect Backoffice
-- Schema iniziale per MySQL/MariaDB su Hostinger.
-- Eseguire dopo aver selezionato il database corretto in phpMyAdmin.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS device_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  client_id VARCHAR(255) NULL,
  device_id VARCHAR(255) NOT NULL,
  log_uid VARCHAR(255) NOT NULL,
  level ENUM('INFO', 'WARN', 'ERROR', 'CRITICAL') NOT NULL,
  tag VARCHAR(255) NULL,
  event_name VARCHAR(255) NULL,
  message TEXT NULL,
  meta_json LONGTEXT NULL,
  ts DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_device_logs_device_uid (device_id, log_uid),
  KEY idx_device_logs_client (client_id),
  KEY idx_device_logs_device_ts (device_id, ts),
  KEY idx_device_logs_level_ts (level, ts)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS apk_releases (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  package_type ENUM('launcher', 'agent', 'app') NOT NULL,
  release_name VARCHAR(255) NOT NULL,
  version_code INT UNSIGNED NOT NULL,
  version_name VARCHAR(100) NOT NULL,
  description TEXT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(1000) NOT NULL,
  file_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
  target_scope ENUM('global', 'client', 'device') NOT NULL,
  target_client_id VARCHAR(255) NULL,
  target_device_id VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_apk_releases_type_version (package_type, version_code),
  KEY idx_apk_releases_lookup (package_type, is_active, target_scope)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- Verifica finale compatibile con i permessi Hostinger
SHOW TABLES;
