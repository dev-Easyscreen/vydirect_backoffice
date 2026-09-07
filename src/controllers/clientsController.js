const { listClients } = require("../services/firebaseService");

exports.listPage = async (req, res) => {
  try {
    const clients = await listClients();
    return res.render("clients", {
      user: req.session.user,
      clients,
      error: null,
    });
  } catch (error) {
    console.error("Errore lettura clienti Firebase:", error.message);
    return res.status(502).render("clients", {
      user: req.session.user,
      clients: [],
      error: "Impossibile caricare i clienti da Firebase",
    });
  }
};
