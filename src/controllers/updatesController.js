// Controller per gestione aggiornamenti app.
const db = require("../config/db");

function findLatestMatchingRelease(packageType, clientId, deviceId, callback) {
  const sql = `
    SELECT *
    FROM apk_releases
    WHERE package_type = ?
      AND is_active = 1
      AND (
        target_scope = 'global'
        OR (target_scope = 'client' AND target_client_id = ?)
        OR (target_scope = 'device' AND target_device_id = ?)
      )
    ORDER BY version_code DESC, id DESC
    LIMIT 1
  `;

  db.get(sql, [packageType, clientId || null, deviceId || null], callback);
}

function buildUpdateBlock(currentVersionCode, release) {
  if (!release) {
    return { update: false };
  }

  const current = Number(currentVersionCode || 0);
  const available = Number(release.version_code || 0);

  if (available > current) {
    return {
      update: true,
      id: release.id,
      packageType: release.package_type,
      releaseName: release.release_name,
      versionCode: release.version_code,
      versionName: release.version_name,
      description: release.description,
      downloadUrl: `/api/releases/${release.id}/download`,
    };
  }

  return { update: false };
}

exports.checkUpdates = (req, res) => {
  const {
    clientId,
    deviceId,
    launcherVersionCode,
    agentVersionCode,
    appVersionCode,
  } = req.query;

  if (!deviceId) {
    return res.status(400).json({
      ok: false,
      error: "deviceId obbligatorio",
    });
  }

  findLatestMatchingRelease("launcher", clientId, deviceId, (err1, launcherRelease) => {
    if (err1) {
      return res.status(500).json({ ok: false, error: "Errore check launcher" });
    }

    findLatestMatchingRelease("agent", clientId, deviceId, (err2, agentRelease) => {
      if (err2) {
        return res.status(500).json({ ok: false, error: "Errore check agent" });
      }

      findLatestMatchingRelease("app", clientId, deviceId, (err3, appRelease) => {
        if (err3) {
          return res.status(500).json({ ok: false, error: "Errore check app" });
        }

        return res.json({
          ok: true,
          launcher: buildUpdateBlock(launcherVersionCode, launcherRelease),
          agent: buildUpdateBlock(agentVersionCode, agentRelease),
          app: buildUpdateBlock(appVersionCode, appRelease),
        });
      });
    });
  });
};