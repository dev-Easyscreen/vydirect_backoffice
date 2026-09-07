// Controller per login, logout e gestione sessione.
const db = require("../config/db");
const bcrypt = require("bcryptjs");

function buildSessionUser(user) {
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();

  return {
    id: user.id,
    firstName: user.first_name || "",
    lastName: user.last_name || "",
    fullName: fullName || user.email,
    email: user.email,
    phoneNumber: user.phone_number || "",
    role: user.role,
    isActive: Boolean(user.is_active),
  };
}

exports.loginPage = (req, res) => {
  res.render("login");
};

exports.login = (req, res) => {
  const { email, password } = req.body;

  db.get(
    `SELECT * FROM users WHERE email = ? AND is_active = 1`,
    [email],
    async (err, user) => {
      if (err || !user) {
        return res.render("login", { error: "Utente non trovato", email });
      }

      const match = await bcrypt.compare(password, user.password_hash);

      if (!match) {
        return res.render("login", { error: "Password errata", email });
      }

      req.session.user = buildSessionUser(user);

      res.redirect("/dashboard");
    }
  );
};

exports.logout = (req, res) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
};
