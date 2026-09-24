// Sincronizzazione manuale del registro Firebase clients/devices in MySQL.
// Eseguire solo quando cambiano associazioni o nuovi device, non a ogni heartbeat.
const db = require("../src/config/db");
const { listClients, getClientDetails } = require("../src/services/firebaseService");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onResult(error) {
      if (error) return reject(error);
      return resolve(this);
    });
  });
}

async function syncRegistry() {
  const clients = await listClients();
  let deviceCount = 0;

  for (const client of clients) {
    const details = await getClientDetails(client.id);

    await run(
      `INSERT INTO clients (client_uid, name, active, external_source)
       VALUES (?, ?, ?, 'firebase')
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         active = VALUES(active),
         external_source = VALUES(external_source),
         updated_at = UTC_TIMESTAMP(3)`,
      [details.id, details.name || details.id, details.active === false ? 0 : 1]
    );

    for (const device of details.devices || []) {
      await run(
        `INSERT INTO devices (device_uid, client_uid, name, active)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           client_uid = VALUES(client_uid),
           name = VALUES(name),
           active = VALUES(active),
           updated_at = UTC_TIMESTAMP(3)`,
        [device.id, details.id, device.name || device.id, details.active === false ? 0 : 1]
      );
      deviceCount += 1;
    }
  }

  console.log(`Registry sincronizzato: ${clients.length} clienti, ${deviceCount} device.`);
}

syncRegistry()
  .catch((error) => {
    console.error("Errore sincronizzazione registry:", error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close((error) => {
      if (error) console.error("Errore chiusura DB:", error.message);
    });
  });
