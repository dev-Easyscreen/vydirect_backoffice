const {
  getClientDetails,
  listPlans,
  listFirebaseUsers,
} = require("../services/firebaseService");
const { listClientApiKeys } = require("../services/deviceApiKeyService");

async function buildViewModel(clientId, user, extras = {}) {
  const client = await getClientDetails(clientId);
  if (!client) return null;

  const plans = await listPlans();
  const currentPlan = plans.find((plan) => plan.id === client.billing?.planId) || null;
  const customStorage = Number(client.billing?.maxStorageBytes || 0);
  const customUpload = Number(client.billing?.maxUploadBytesPerFile || 0);

  client.quota = {
    planStorageBytes: currentPlan?.maxStorageBytes || 0,
    planUploadBytes: currentPlan?.maxUploadBytesPerFile || 0,
    maxStorageBytes: customStorage || currentPlan?.maxStorageBytes || 0,
    maxUploadBytesPerFile: customUpload || currentPlan?.maxUploadBytesPerFile || 0,
    hasCustomStorage: customStorage > 0,
    hasCustomUpload: customUpload > 0,
  };

  const [firebaseUsers, apiKeys] = await Promise.all([
    user?.role === "admin" ? listFirebaseUsers() : Promise.resolve([]),
    user?.role === "admin" ? listClientApiKeys(client.id) : Promise.resolve([]),
  ]);

  return {
    user,
    client,
    plans,
    firebaseUsers,
    apiKeys,
    generatedApiKey: extras.generatedApiKey || null,
    success: extras.success || null,
    error: extras.error || null,
  };
}

exports.renderPage = async (req, res, extras = {}) => {
  try {
    const viewModel = await buildViewModel(req.params.clientId, req.session.user, extras);
    if (!viewModel) return res.status(404).send("Cliente non trovato");
    return res.render("client-detail", viewModel);
  } catch (error) {
    console.error("Errore dettaglio cliente Firebase:", error.message);
    return res.status(502).render("client-detail", {
      user: req.session.user,
      client: null,
      plans: [],
      firebaseUsers: [],
      apiKeys: [],
      generatedApiKey: null,
      success: null,
      error: "Impossibile caricare il dettaglio cliente",
    });
  }
};

exports.page = async (req, res) => {
  return exports.renderPage(req, res);
};
