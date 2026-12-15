const clientDetailsController = require("./clientDetailsController");
const {
  addClientMember,
  removeClientMember,
} = require("../services/firebaseService");
const {
  createDeviceApiKey,
  revokeDeviceApiKey,
} = require("../services/deviceApiKeyService");

function text(value) {
  return String(value || "").trim();
}

exports.addMember = async (req, res) => {
  try {
    const uid = text(req.body.uid);
    const role = text(req.body.role) || "user";
    if (!uid) return clientDetailsController.renderPage(req, res, { error: "Seleziona un utente Firebase" });

    await addClientMember(req.params.clientId, uid, role);
    return clientDetailsController.renderPage(req, res, { success: "Utente assegnato al cliente" });
  } catch (error) {
    console.error("Errore assegnazione membro Firebase:", error.message);
    return clientDetailsController.renderPage(req, res, { error: "Impossibile assegnare l'utente al cliente" });
  }
};

exports.removeMember = async (req, res) => {
  try {
    await removeClientMember(req.params.clientId, req.params.uid);
    return clientDetailsController.renderPage(req, res, { success: "Utente rimosso dal cliente" });
  } catch (error) {
    console.error("Errore rimozione membro Firebase:", error.message);
    return clientDetailsController.renderPage(req, res, { error: "Impossibile rimuovere l'utente dal cliente" });
  }
};

exports.createApiKey = async (req, res) => {
  try {
    const deviceUid = text(req.body.deviceUid);
    if (!deviceUid) {
      return clientDetailsController.renderPage(req, res, { error: "Seleziona un device" });
    }

    const created = await createDeviceApiKey({
      clientUid: req.params.clientId,
      deviceUid,
      label: text(req.body.label),
      createdByUserId: req.session.user.id,
    });

    return clientDetailsController.renderPage(req, res, {
      generatedApiKey: created.key,
      success: "Chiave creata. Copiala ora: non verrà mostrata nuovamente.",
    });
  } catch (error) {
    console.error("Errore creazione API key device:", error.message);
    return clientDetailsController.renderPage(req, res, { error: "Impossibile creare la chiave API" });
  }
};

exports.revokeApiKey = async (req, res) => {
  try {
    const revoked = await revokeDeviceApiKey(req.params.clientId, req.params.keyId);
    return clientDetailsController.renderPage(req, res, {
      success: revoked ? "Chiave revocata" : "La chiave non era attiva",
    });
  } catch (error) {
    console.error("Errore revoca API key device:", error.message);
    return clientDetailsController.renderPage(req, res, { error: "Impossibile revocare la chiave API" });
  }
};
