const crypto = require("crypto");
const env = require("../config/env");

function safeEqual(value, expected) {
  const valueBuffer = Buffer.from(String(value || ""), "utf8");
  const expectedBuffer = Buffer.from(String(expected || ""), "utf8");

  if (valueBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(valueBuffer, expectedBuffer);
}

function readBearerToken(req) {
  const authorization = req.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

module.exports = (req, res, next) => {
  if (!env.apiToken) {
    console.error("API_TOKEN is missing. API requests are blocked.");
    return res.status(503).json({
      ok: false,
      error: "API token non configurato",
    });
  }

  const token =
    readBearerToken(req) ||
    req.get(env.apiAuthHeader) ||
    req.get("x-api-token");

  if (!safeEqual(token, env.apiToken)) {
    return res.status(401).json({
      ok: false,
      error: "Token API non valido o mancante",
    });
  }

  next();
};
