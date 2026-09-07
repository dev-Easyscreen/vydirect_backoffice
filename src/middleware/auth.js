// Middleware per verificare l'autenticazione degli utenti.
module.exports = (req, res, next) => {
  if (!req.session.user) {
    return res.redirect("/login");
  }
  next();
};