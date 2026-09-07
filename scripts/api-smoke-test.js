const baseUrl = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const apiToken = process.env.API_TOKEN || "change_this_api_token_before_production";
const apiAuthHeader = process.env.API_AUTH_HEADER || "x-api-token";
const runId = Date.now();

const checks = [];

function record(name, passed, status, details = "") {
  checks.push({ name, passed, status, details });
}

async function request(name, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let body = null;

  try {
    body = text ? JSON.parse(text) : null;
  } catch (_) {
    body = text;
  }

  return { name, response, body, text };
}

function authHeaders() {
  return {
    authorization: `Bearer ${apiToken}`,
    [apiAuthHeader]: apiToken,
  };
}

function ensureJsonOk(name, result) {
  const passed = result.response.ok && result.body?.ok === true;
  record(name, passed, result.response.status, passed ? "ok" : JSON.stringify(result.body));
  return passed;
}

async function main() {
  console.log(`API smoke test: ${baseUrl}`);

  const health = await request("health", "/health");
  const healthPassed = health.response.status === 200 && health.body?.ok === true;
  record("health", healthPassed, health.response.status, JSON.stringify(health.body));

  const releases = await request("releases-list", "/api/releases");
  record(
    "api-requires-token",
    releases.response.status === 401 && releases.body?.ok === false,
    releases.response.status,
    JSON.stringify(releases.body)
  );

  const authorizedReleases = await request("releases-list-authorized", "/api/releases", {
    headers: authHeaders(),
  });
  ensureJsonOk("releases-list-authorized", authorizedReleases);

  const releasesForDownload = authorizedReleases;

  const missingDevice = await request("updates-missing-device", "/api/updates/check");
  record(
    "updates-missing-device",
    missingDevice.response.status === 401 && missingDevice.body?.ok === false,
    missingDevice.response.status,
    JSON.stringify(missingDevice.body)
  );

  const authorizedMissingDevice = await request("updates-missing-device-authorized", "/api/updates/check", {
    headers: authHeaders(),
  });
  record(
    "updates-missing-device-authorized",
    authorizedMissingDevice.response.status === 400 && authorizedMissingDevice.body?.ok === false,
    authorizedMissingDevice.response.status,
    JSON.stringify(authorizedMissingDevice.body)
  );

  const noUpdate = await request(
    "updates-high-current-version",
    "/api/updates/check?clientId=client001&deviceId=device001&launcherVersionCode=999999&agentVersionCode=999999&appVersionCode=999999",
    {
      headers: authHeaders(),
    }
  );
  const noUpdatePassed =
    noUpdate.response.ok &&
    noUpdate.body?.ok === true &&
    noUpdate.body?.launcher?.update === false &&
    noUpdate.body?.agent?.update === false &&
    noUpdate.body?.app?.update === false;
  record("updates-high-current-version", noUpdatePassed, noUpdate.response.status, JSON.stringify(noUpdate.body));

  const logPayload = {
    clientId: "client001",
    deviceId: "device001",
    logs: [
      {
        id: `api-smoke-info-${runId}`,
        level: "INFO",
        tag: "api-smoke",
        event: "boot",
        message: "API smoke info",
        meta: { runId },
        ts: new Date().toISOString(),
      },
      {
        id: `api-smoke-error-${runId}`,
        level: "ERROR",
        tag: "api-smoke",
        event: "error",
        message: "API smoke error",
        meta: { runId },
        ts: new Date().toISOString(),
      },
    ],
  };

  const ingest = await request("logs-ingest", "/api/logs/ingest", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(logPayload),
  });
  const ingestPassed =
    ingest.response.ok && ingest.body?.ok === true && ingest.body?.accepted === 2 && ingest.body?.duplicates === 0;
  record("logs-ingest", ingestPassed, ingest.response.status, JSON.stringify(ingest.body));

  const duplicate = await request("logs-duplicate", "/api/logs/ingest", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(logPayload),
  });
  const duplicatePassed =
    duplicate.response.ok &&
    duplicate.body?.ok === true &&
    duplicate.body?.accepted === 0 &&
    duplicate.body?.duplicates === 2;
  record("logs-duplicate", duplicatePassed, duplicate.response.status, JSON.stringify(duplicate.body));

  const logsList = await request("logs-list-filtered", "/api/logs?clientId=client001&deviceId=device001", {
    headers: authHeaders(),
  });
  const logIds = Array.isArray(logsList.body?.logs) ? logsList.body.logs.map((log) => log.log_uid) : [];
  const logsListPassed =
    logsList.response.ok &&
    logIds.includes(`api-smoke-info-${runId}`) &&
    logIds.includes(`api-smoke-error-${runId}`);
  record("logs-list-filtered", logsListPassed, logsList.response.status, `${logIds.length} logs returned`);

  const errorsLatest = await request("logs-errors-latest", "/api/logs/errors/latest", {
    headers: authHeaders(),
  });
  const errorIds = Array.isArray(errorsLatest.body?.logs)
    ? errorsLatest.body.logs.map((log) => log.log_uid)
    : [];
  const errorsLatestPassed = errorsLatest.response.ok && errorIds.includes(`api-smoke-error-${runId}`);
  record("logs-errors-latest", errorsLatestPassed, errorsLatest.response.status, `${errorIds.length} errors returned`);

  if (Array.isArray(releasesForDownload.body?.releases) && releasesForDownload.body.releases.length > 0) {
    const releaseId = releasesForDownload.body.releases[0].id;
    const download = await request("release-download", `/api/releases/${releaseId}/download`, {
      headers: authHeaders(),
    });
    record(
      "release-download",
      download.response.status === 200,
      download.response.status,
      `release id ${releaseId}`
    );
  } else {
    record("release-download", true, "SKIP", "no releases available");
  }

  const failed = checks.filter((check) => !check.passed);

  for (const check of checks) {
    const marker = check.passed ? "PASS" : "FAIL";
    console.log(`${marker} ${check.name} [${check.status}] ${check.details}`);
  }

  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("API smoke test failed:", error.message);
  process.exitCode = 1;
});
