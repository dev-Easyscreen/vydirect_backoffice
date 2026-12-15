// Server principale dell'applicazione Express, configurazione middleware, rotte e avvio del server.
const express = require("express");
const path = require("path");
const session = require("express-session");
const env = require("./config/env");
const packageInfo = require("../package.json");

const app = express();
app.locals.appVersion = process.env.APP_VERSION || packageInfo.version;

const bootState = {
  ready: false,
  db: "starting",
  error: null,
  startedAt: new Date().toISOString(),
};

// route health: deve funzionare anche se DB o rotte applicative hanno problemi.
app.get("/health", (req, res) => {
  res.status(200).json({
    ok: bootState.ready,
    app: "EasyScreen Backoffice",
    env: process.env.NODE_ENV || "unknown",
    port: process.env.PORT || String(env.port),
    db: bootState.db,
    error: bootState.error,
    startedAt: bootState.startedAt,
  });
});

// middleware base
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use("/api", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Authorization, Content-Type, Accept, X-API-Token, X-Device-API-Key"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

app.use(
  session({
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
  })
);

// view engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// static
app.use("/public", express.static(path.join(__dirname, "public")));

function registerRoutes() {
  // controllers / middleware
  const authController = require("./controllers/authController");
  const authMiddleware = require("./middleware/auth");
  const requireRole = require("./middleware/requireRole");
  const apiAuth = require("./middleware/apiAuth");
  const upload = require("./middleware/upload");
  const releasesController = require("./controllers/releasesController");
  const logsController = require("./controllers/logsController");
  const usersController = require("./controllers/usersController");
  const ticketsController = require("./controllers/ticketsController");
  const apiDocsController = require("./controllers/apiDocsController");
  const clientsController = require("./controllers/clientsController");
  const clientDetailsController = require("./controllers/clientDetailsController");
  const clientManagementController = require("./controllers/clientManagementController");
  const clientEditController = require("./controllers/clientEditController");
  const plansController = require("./controllers/plansController");
  const firebaseUsersController = require("./controllers/firebaseUsersController");

  // api routes
  const apiReleasesRoutes = require("./routes/api.releases");
  const apiUpdatesRoutes = require("./routes/api.updates");
  const apiLogsRoutes = require("./routes/api.logs");
  const apiTicketsRoutes = require("./routes/api.tickets");
  const apiDevicesRoutes = require("./routes/api.devices");
  const runtimeStatusController = require("./controllers/runtimeStatusController");

  // root
  app.get("/", (req, res) => {
    if (req.session.user) {
      return res.redirect("/dashboard");
    }

    return res.redirect("/login");
  });

  // auth
  app.get("/login", authController.loginPage);
  app.post("/login", authController.login);
  app.get("/logout", authController.logout);

  // dashboard
  app.get("/dashboard", authMiddleware, (req, res) => {
    res.render("dashboard", { user: req.session.user });
  });

  // documentazione API interna, disponibile agli utenti autenticati
  app.get("/api-docs", authMiddleware, requireRole("admin", "operator"), apiDocsController.page);

  // sezioni clienti e piani, disponibili agli utenti autenticati
  app.get("/clients", authMiddleware, requireRole("admin", "operator"), clientsController.listPage);
  app.get("/clients/:clientId", authMiddleware, requireRole("admin", "operator"), clientDetailsController.page);
  app.get("/clients/:clientId/edit", authMiddleware, requireRole("admin"), clientEditController.page);
  app.post("/clients/:clientId/edit", authMiddleware, requireRole("admin"), clientEditController.update);
  app.post("/clients/:clientId/members", authMiddleware, requireRole("admin"), clientManagementController.addMember);
  app.post("/clients/:clientId/members/:uid/remove", authMiddleware, requireRole("admin"), clientManagementController.removeMember);
  app.post("/clients/:clientId/api-keys", authMiddleware, requireRole("admin"), clientManagementController.createApiKey);
  app.post("/clients/:clientId/api-keys/:keyId/revoke", authMiddleware, requireRole("admin"), clientManagementController.revokeApiKey);
  app.get("/plans", authMiddleware, requireRole("admin", "operator"), plansController.listPage);
  app.get("/firebase-users", authMiddleware, requireRole("admin"), firebaseUsersController.page);

  // setup
  app.get("/setup", (req, res) => {
    res.render("setup");
  });

  // releases pages
  app.get("/releases", authMiddleware, releasesController.listPage);
  app.get("/releases/new", authMiddleware, releasesController.uploadPage);
  app.post(
    "/releases/new",
    authMiddleware,
    upload.single("apkFile"),
    releasesController.uploadRelease
  );

  // logs page
  app.get("/logs", authMiddleware, logsController.listPage);
  app.get("/logs/device-owner", authMiddleware, requireRole("admin", "operator"), logsController.deviceOwner);

  // ticket
  app.get("/tickets", authMiddleware, ticketsController.listPage);
  app.get("/tickets/clients/:clientId", authMiddleware, ticketsController.clientPage);
  app.get(
    "/tickets/clients/:clientId/:ticketId",
    authMiddleware,
    ticketsController.detailPage
  );

  // tecnici
  app.get("/users", authMiddleware, requireRole("admin"), usersController.listPage);
  app.get("/users/new", authMiddleware, requireRole("admin"), usersController.newPage);
  app.post("/users/new", authMiddleware, requireRole("admin"), usersController.createUser);
  app.get("/users/:id/edit", authMiddleware, usersController.editPage);
  app.post("/users/:id/edit", authMiddleware, usersController.updateUser);
  app.post("/users/:id/toggle", authMiddleware, requireRole("admin"), usersController.toggleStatus);

  // api
  app.use("/api/devices", apiDevicesRoutes);
  app.get("/api/clients/:clientId/devices/runtime-status", apiAuth, runtimeStatusController.getByClient);
  app.use("/api", apiAuth);
  app.use("/api/releases", apiReleasesRoutes);
  app.use("/api/updates", apiUpdatesRoutes);
  app.use("/api/logs", apiLogsRoutes);
  app.use("/api/tickets", apiTicketsRoutes);

  // upload error handler
  app.use((err, req, res, next) => {
    if (err) {
      console.error("Middleware error:", err.message);

      if (req.path === "/releases/new") {
        return res.status(400).render("release-upload", {
          user: req.session?.user || null,
          error: err.message,
          formData: req.body || {},
        });
      }

      return res.status(400).json({ ok: false, error: err.message });
    }

    next();
  });
}

async function initializeApplication() {
  try {
    const { initializeDatabase, seedAdminUser } = require("./config/db-init");

    await initializeDatabase();
    await seedAdminUser();
    registerRoutes();

    bootState.ready = true;
    bootState.db = "ready";
    console.log("Application initialized");
  } catch (error) {
    bootState.ready = false;
    bootState.db = "failed";
    bootState.error = error.stack || error.message;
    console.error("Application initialization failed:", bootState.error);
  }
}

app.listen(env.port, "0.0.0.0", () => {
  console.log(`Server running on port ${env.port}`);
  initializeApplication();
});
