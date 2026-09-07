exports.page = (req, res) => {
  const protocol = req.headers["x-forwarded-proto"] || req.protocol;
  const host = req.get("host");

  res.render("api-docs", {
    user: req.session.user,
    apiBaseUrl: `${protocol}://${host}`,
  });
};
