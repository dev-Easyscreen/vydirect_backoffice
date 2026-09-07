const { getClientDetails } = require("../services/firebaseService");

exports.page = async (req, res) => {
  try {
    const client = await getClientDetails(req.params.clientId);
    if (!client) return res.status(404).send("Cliente non trovato");

    return res.render("client-detail", { user: req.session.user, client, error: null });
  } catch (error) {
    console.error("Errore dettaglio cliente Firebase:", error.message);
    return res.status(502).render("client-detail", {
      user: req.session.user,
      client: null,
      error: "Impossibile caricare il dettaglio cliente da Firebase",
    });
  }
};
