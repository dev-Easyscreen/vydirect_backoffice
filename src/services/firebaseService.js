// Accesso server-side a Firestore. Le credenziali restano solo nel backend.
const admin = require("firebase-admin");
const { getFirestore: getAdminFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const env = require("../config/env");

let firestore = null;
let firebaseApp = null;
const ownerCache = new Map();
const OWNER_CACHE_TTL_MS = 5 * 60 * 1000;
let clientsCache = null;
let clientDetailsCache = new Map();
let plansCache = null;

function getFirebaseApp() {
  if (firebaseApp) return firebaseApp;
  if (!env.firebaseProjectId || !env.firebaseClientEmail || !env.firebasePrivateKey) {
    const error = new Error("Configurazione Firebase Admin mancante");
    error.code = "FIREBASE_NOT_CONFIGURED";
    throw error;
  }

  firebaseApp = admin.getApps().length
    ? admin.getApp()
    : admin.initializeApp({
      credential: admin.cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey,
      }),
    });
  return firebaseApp;
}

function getFirestore() {
  if (firestore) return firestore;
  getFirebaseApp();

  firestore = getAdminFirestore();
  return firestore;
}

async function verifyFirebaseIdToken(token) {
  getFirebaseApp();
  // La verifica standard usa la firma e la scadenza del token senza una
  // richiesta di rete aggiuntiva per controllare la revoca a ogni heartbeat.
  return getAuth().verifyIdToken(token);
}

function validateId(value, fieldName) {
  const id = String(value || "").trim();
  if (!id || id.includes("/")) {
    const error = new Error(`${fieldName} non valido`);
    error.code = "INVALID_ID";
    throw error;
  }
  return id;
}

function firstValue(data, keys, fallback = null) {
  for (const key of keys) {
    if (data?.[key] !== undefined && data[key] !== null && String(data[key]).trim()) {
      return data[key];
    }
  }
  return fallback;
}

async function getDeviceOwner({ clientId, deviceId }) {
  const safeClientId = validateId(clientId, "clientId");
  const safeDeviceId = validateId(deviceId, "deviceId");
  const cacheKey = `${safeClientId}/${safeDeviceId}`;
  const cached = ownerCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const db = getFirestore();
  const clientRef = db.collection("clients").doc(safeClientId);
  const deviceRef = clientRef.collection("devices").doc(safeDeviceId);
  const [clientSnapshot, deviceSnapshot] = await Promise.all([
    clientRef.get(),
    deviceRef.get(),
  ]);

  const client = clientSnapshot.exists ? clientSnapshot.data() : {};
  const device = deviceSnapshot.exists ? deviceSnapshot.data() : {};
  const value = {
    clientId: safeClientId,
    deviceId: safeDeviceId,
    clientFound: clientSnapshot.exists,
    deviceFound: deviceSnapshot.exists,
    companyName: firstValue(client, ["companyName", "businessName", "ragioneSociale", "name", "displayName"], safeClientId),
    deviceName: firstValue(device, ["name", "label"], safeDeviceId),
    status: device.status || null,
    lastSeen: device.lastSeen || null,
    hardware: device.hardware || null,
  };

  ownerCache.set(cacheKey, { value, expiresAt: Date.now() + OWNER_CACHE_TTL_MS });
  return value;
}

function serializeValue(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  return value;
}

async function listClients() {
  if (clientsCache && clientsCache.expiresAt > Date.now()) return clientsCache.value;

  const snapshot = await getFirestore().collection("clients").get();
  const clients = snapshot.docs
    .map((document) => {
      const data = document.data();
      return {
        id: document.id,
        name: data.name || document.id,
        vatNumber: data.VatNumber || data.vatNumber || null,
        active: data.active !== false,
        city: data.Address?.citta || data.address?.city || null,
        province: data.Address?.provincia || data.address?.province || null,
        region: data.Address?.Regione || data.address?.region || null,
        planId: data.billing?.planId || null,
        storageUsedBytes: Number(data.billing?.storageUsedBytes || 0),
        createdAt: serializeValue(data.createdAt),
        updatedAt: serializeValue(data.updatedAt),
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name, "it"));

  clientsCache = { value: clients, expiresAt: Date.now() + 60 * 1000 };
  return clients;
}

async function listPlans() {
  if (plansCache && plansCache.expiresAt > Date.now()) return plansCache.value;

  const snapshot = await getFirestore().collection("plans").get();
  const plans = snapshot.docs
    .map((document) => {
      const data = document.data();
      return {
        id: data.id || document.id,
        label: data.label || data.id || document.id,
        maxStorageBytes: Number(data.maxStorageBytes || 0),
        maxUploadBytesPerFile: Number(data.maxUploadBytesPerFile || 0),
      };
    })
    .sort((left, right) => left.label.localeCompare(right.label, "it"));

  plansCache = { value: plans, expiresAt: Date.now() + 60 * 1000 };
  return plans;
}

function serializeDeviceData(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  return value;
}

async function getClientDetails(clientId) {
  const safeClientId = validateId(clientId, "clientId");
  const cached = clientDetailsCache.get(safeClientId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const clientRef = getFirestore().collection("clients").doc(safeClientId);
  const [clientSnapshot, devicesSnapshot] = await Promise.all([
    clientRef.get(),
    clientRef.collection("devices").get(),
  ]);

  if (!clientSnapshot.exists) return null;

  const data = clientSnapshot.data();
  const devices = devicesSnapshot.docs.map((document) => {
    const device = document.data();
    return {
      id: document.id,
      name: device.name || document.id,
      label: device.label || null,
      status: device.status || "unknown",
      lastSeen: serializeDeviceData(device.lastSeen),
      pairedAt: serializeDeviceData(device.pairedAt),
      updatedAt: serializeDeviceData(device.updatedAt),
      currentPlaylistId: device.currentPlaylistId || null,
      currentPlaylistName: device.currentPlaylistName || null,
      hardware: device.hardware || {},
      screenConfig: device.screenConfig || {},
    };
  }).sort((left, right) => left.name.localeCompare(right.name, "it"));

  const value = {
    id: safeClientId,
    name: data.name || safeClientId,
    vatNumber: data.VatNumber || data.vatNumber || null,
    active: data.active !== false,
    address: data.Address || data.address || {},
    phone: data.phone || {},
    ownerId: data.ownerId || null,
    billing: data.billing || {},
    createdAt: serializeDeviceData(data.createdAt),
    updatedAt: serializeDeviceData(data.updatedAt),
    devices,
  };

  clientDetailsCache.set(safeClientId, { value, expiresAt: Date.now() + 60 * 1000 });
  return value;
}

async function updateClient(clientId, data) {
  const safeClientId = validateId(clientId, "clientId");
  const clientRef = getFirestore().collection("clients").doc(safeClientId);
  await clientRef.update({
    name: data.name,
    VatNumber: data.vatNumber,
    Address: data.address,
    phone: data.phone,
    active: data.active,
    updatedAt: FieldValue.serverTimestamp(),
  });
  clientDetailsCache.delete(safeClientId);
  clientsCache = null;
}

module.exports = {
  getDeviceOwner,
  listClients,
  listPlans,
  getClientDetails,
  updateClient,
  verifyFirebaseIdToken,
};
