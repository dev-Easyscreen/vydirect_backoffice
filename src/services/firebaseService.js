// Accesso server-side a Firestore. Le credenziali restano solo nel backend.
const { getApps, getApp, initializeApp, cert } = require("firebase-admin/app");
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
let firebaseUsersCache = null;

function getFirebaseApp() {
  if (firebaseApp) return firebaseApp;
  if (!env.firebaseProjectId || !env.firebaseClientEmail || !env.firebasePrivateKey) {
    const error = new Error("Configurazione Firebase Admin mancante");
    error.code = "FIREBASE_NOT_CONFIGURED";
    throw error;
  }

  firebaseApp = getApps().length
    ? getApp()
    : initializeApp({
      credential: cert({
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

  const [snapshot, membersSnapshot] = await Promise.all([
    getFirestore().collection("clients").get(),
    getFirestore().collectionGroup("members").get(),
  ]);
  const memberCounts = new Map();
  membersSnapshot.docs.forEach((member) => {
    const clientRef = member.ref.parent.parent;
    if (!clientRef) return;
    memberCounts.set(clientRef.id, (memberCounts.get(clientRef.id) || 0) + 1);
  });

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
        memberCount: memberCounts.get(document.id) || 0,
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

function serializeMember(document) {
  const data = document.data();
  return {
    uid: document.id,
    role: data.role || "user",
    email: data.email || null,
    name: String(data.name || "").trim() || null,
    addedAt: serializeDeviceData(data.addedAt),
  };
}

async function listClientMembers(clientId) {
  const safeClientId = validateId(clientId, "clientId");
  const snapshot = await getFirestore()
    .collection("clients")
    .doc(safeClientId)
    .collection("members")
    .get();

  return snapshot.docs
    .map(serializeMember)
    .sort((left, right) => (left.name || left.email || left.uid).localeCompare(right.name || right.email || right.uid, "it"));
}

async function listFirebaseUsers() {
  getFirebaseApp();
  if (firebaseUsersCache && firebaseUsersCache.expiresAt > Date.now()) {
    return firebaseUsersCache.value;
  }

  const users = [];
  let pageToken;

  do {
    const result = await getAuth().listUsers(1000, pageToken);
    users.push(...result.users.map((user) => ({
      uid: user.uid,
      email: user.email || null,
      name: user.displayName || user.email || user.uid,
      disabled: Boolean(user.disabled),
      photoUrl: user.photoURL || null,
    })));
    pageToken = result.pageToken;
  } while (pageToken);

  users.sort((left, right) => left.name.localeCompare(right.name, "it"));
  firebaseUsersCache = { value: users, expiresAt: Date.now() + 60 * 1000 };
  return users;
}

async function addClientMember(clientId, uid, role = "user") {
  getFirebaseApp();
  const safeClientId = validateId(clientId, "clientId");
  const safeUid = validateId(uid, "uid");
  const safeRole = ["admin", "user"].includes(role) ? role : "user";
  const user = await getAuth().getUser(safeUid);

  await getFirestore()
    .collection("clients")
    .doc(safeClientId)
    .collection("members")
    .doc(safeUid)
    .set({
      role: safeRole,
      email: user.email || null,
      name: user.displayName || user.email || safeUid,
      updatedAt: FieldValue.serverTimestamp(),
      addedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

  clientDetailsCache.delete(safeClientId);
  firebaseUsersCache = null;
}

async function removeClientMember(clientId, uid) {
  const safeClientId = validateId(clientId, "clientId");
  const safeUid = validateId(uid, "uid");

  await getFirestore()
    .collection("clients")
    .doc(safeClientId)
    .collection("members")
    .doc(safeUid)
    .delete();

  clientDetailsCache.delete(safeClientId);
}

async function listFirebaseUsersWithClients() {
  const [users, membersSnapshot, clientsSnapshot] = await Promise.all([
    listFirebaseUsers(),
    getFirestore().collectionGroup("members").get(),
    getFirestore().collection("clients").get(),
  ]);
  const clientNames = new Map(
    clientsSnapshot.docs.map((document) => [document.id, document.data().name || document.id])
  );
  const assignments = new Map();

  membersSnapshot.docs.forEach((member) => {
    const clientRef = member.ref.parent.parent;
    if (!clientRef) return;
    const data = member.data();
    const current = assignments.get(member.id) || [];
    current.push({
      clientId: clientRef.id,
      clientName: clientNames.get(clientRef.id) || clientRef.id,
      role: data.role || "user",
    });
    assignments.set(member.id, current);
  });

  return users.map((user) => ({
    ...user,
    assignments: (assignments.get(user.uid) || []).sort((left, right) => left.clientName.localeCompare(right.clientName, "it")),
  }));
}

async function getClientDetails(clientId) {
  const safeClientId = validateId(clientId, "clientId");
  const cached = clientDetailsCache.get(safeClientId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const clientRef = getFirestore().collection("clients").doc(safeClientId);
  const [clientSnapshot, devicesSnapshot, members] = await Promise.all([
    clientRef.get(),
    clientRef.collection("devices").get(),
    listClientMembers(safeClientId),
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
    members,
    memberCount: members.length,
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
  const update = {
    name: data.name,
    VatNumber: data.vatNumber,
    Address: data.address,
    phone: data.phone,
    active: data.active,
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (data.billing?.planId) {
    update["billing.planId"] = data.billing.planId;
  }

  update["billing.maxStorageBytes"] = data.billing?.maxStorageBytes
    ? Number(data.billing.maxStorageBytes)
    : FieldValue.delete();
  update["billing.maxUploadBytesPerFile"] = data.billing?.maxUploadBytesPerFile
    ? Number(data.billing.maxUploadBytesPerFile)
    : FieldValue.delete();

  await clientRef.update(update);
  clientDetailsCache.delete(safeClientId);
  clientsCache = null;
}

module.exports = {
  getDeviceOwner,
  listClients,
  listPlans,
  getClientDetails,
  updateClient,
  listClientMembers,
  listFirebaseUsers,
  addClientMember,
  removeClientMember,
  listFirebaseUsersWithClients,
  verifyFirebaseIdToken,
};
