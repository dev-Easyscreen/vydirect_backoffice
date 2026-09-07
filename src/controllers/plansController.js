const { listPlans } = require("../services/firebaseService");

exports.listPage = async (req, res) => {
  try {
    const plans = await listPlans();
    return res.render("plans", {
      user: req.session.user,
      plans,
      error: null,
    });
  } catch (error) {
    console.error("Errore lettura piani Firebase:", error.message);
    return res.status(502).render("plans", {
      user: req.session.user,
      plans: [],
      error: "Impossibile caricare i piani da Firebase",
    });
  }
};
