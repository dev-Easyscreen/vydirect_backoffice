const { listFirebaseUsersWithClients } = require("../services/firebaseService");

exports.page = async (req, res) => {
  try {
    const users = await listFirebaseUsersWithClients();
    return res.render("firebase-users", { user: req.session.user, users, error: null });
  } catch (error) {
    console.error("Errore lettura utenti Firebase:", error.message);
    return res.status(502).render("firebase-users", {
      user: req.session.user,
      users: [],
      error: "Impossibile caricare gli utenti Firebase",
    });
  }
};
