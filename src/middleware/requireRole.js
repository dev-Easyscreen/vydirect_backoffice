// Middleware per limitare l'accesso in base al ruolo utente.
module.exports = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.session?.user) {
      return res.redirect("/login");
    }

    if (allowedRoles.length === 0) {
      return next();
    }

    if (!allowedRoles.includes(req.session.user.role)) {
      return res.status(403).send("Accesso negato");
    }

    return next();
  };
};
