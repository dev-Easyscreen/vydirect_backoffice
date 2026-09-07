// Controller per la gestione degli utenti tecnici e del profilo corrente.
const bcrypt = require("bcryptjs");
const db = require("../config/db");

const ALLOWED_ROLES = ["admin", "operator"];
const MIN_PASSWORD_LENGTH = 8;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        reject(err);
        return;
      }

      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(rows || []);
    });
  });
}

function normalizeText(value) {
  return String(value ?? "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function parseBoolean(value) {
  return value === "on" || value === "1" || value === 1 || value === true;
}

function buildFullName(user) {
  return [user.first_name, user.last_name].filter(Boolean).join(" ").trim() || user.email;
}

function mapUser(user) {
  return {
    ...user,
    fullName: buildFullName(user),
    roleLabel: user.role === "admin" ? "Amministratore" : "Tecnico",
    statusLabel: user.is_active ? "Attivo" : "Disattivato",
  };
}

function canAccessUser(currentUser, targetUser) {
  if (!currentUser || !targetUser) {
    return false;
  }

  if (currentUser.role === "admin") {
    return true;
  }

  return Number(currentUser.id) === Number(targetUser.id);
}

function canManageRole(currentUser, targetUser) {
  return Boolean(
    currentUser?.role === "admin" && Number(currentUser.id) !== Number(targetUser.id)
  );
}

function canManageStatus(currentUser, targetUser) {
  return canManageRole(currentUser, targetUser);
}

function validateUserInput(body, { isEdit = false } = {}) {
  const firstName = normalizeText(body.firstName);
  const lastName = normalizeText(body.lastName);
  const email = normalizeEmail(body.email);
  const phoneNumber = normalizeText(body.phoneNumber);
  const role = normalizeText(body.role || "operator");
  const password = normalizeText(body.password);
  const isActive = parseBoolean(body.isActive);

  if (!firstName) {
    return { error: "Nome obbligatorio" };
  }

  if (!lastName) {
    return { error: "Cognome obbligatorio" };
  }

  if (!email || !email.includes("@")) {
    return { error: "Email non valida" };
  }

  if (!ALLOWED_ROLES.includes(role)) {
    return { error: "Ruolo non valido" };
  }

  if (!isEdit) {
    if (!password) {
      return { error: "Password obbligatoria" };
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return { error: `La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri` };
    }
  } else if (password && password.length < MIN_PASSWORD_LENGTH) {
    return { error: `La nuova password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri` };
  }

  return {
    error: null,
    data: {
      firstName,
      lastName,
      email,
      phoneNumber,
      role,
      password,
      isActive,
    },
  };
}

async function fetchUserById(id) {
  return get(
    `SELECT id, first_name, last_name, email, phone_number, role, is_active, created_at
     FROM users
     WHERE id = ?`,
    [id]
  );
}

async function refreshSessionUser(req, userId) {
  const user = await fetchUserById(userId);

  if (!user) {
    return;
  }

  req.session.user = {
    id: user.id,
    firstName: user.first_name || "",
    lastName: user.last_name || "",
    fullName: buildFullName(user),
    email: user.email,
    phoneNumber: user.phone_number || "",
    role: user.role,
    isActive: Boolean(user.is_active),
  };
}

function renderForm(res, options) {
  res.render("user-form", options);
}

exports.listPage = async (req, res) => {
  try {
    const rows = await all(
      `
      SELECT id, first_name, last_name, email, phone_number, role, is_active, created_at
      FROM users
      ORDER BY is_active DESC, role ASC, last_name ASC, first_name ASC, email ASC
      `
    );

    res.render("users", {
      user: req.session.user,
      users: rows.map(mapUser),
    });
  } catch (error) {
    console.error("Errore lista utenti:", error.message);
    res.status(500).send("Errore caricamento utenti");
  }
};

exports.newPage = (req, res) => {
  renderForm(res, {
    user: req.session.user,
    pageTitle: "Nuovo utente tecnico",
    formMode: "create",
    formAction: "/users/new",
    submitLabel: "Crea utente",
    error: null,
    formData: {
      firstName: "",
      lastName: "",
      email: "",
      phoneNumber: "",
      role: "operator",
      isActive: true,
    },
    canEditRole: true,
    canEditStatus: true,
  });
};

exports.createUser = async (req, res) => {
  try {
    const validation = validateUserInput(req.body, { isEdit: false });

    if (validation.error) {
      return renderForm(res, {
        user: req.session.user,
        pageTitle: "Nuovo utente tecnico",
        formMode: "create",
        formAction: "/users/new",
        submitLabel: "Crea utente",
        error: validation.error,
        formData: {
          firstName: normalizeText(req.body.firstName),
          lastName: normalizeText(req.body.lastName),
          email: normalizeEmail(req.body.email),
          phoneNumber: normalizeText(req.body.phoneNumber),
          role: normalizeText(req.body.role || "operator"),
          isActive: parseBoolean(req.body.isActive),
        },
        canEditRole: true,
        canEditStatus: true,
      });
    }

    const { firstName, lastName, email, phoneNumber, role, password } = validation.data;
    const duplicate = await get(`SELECT id FROM users WHERE email = ?`, [email]);

    if (duplicate) {
      return renderForm(res, {
        user: req.session.user,
        pageTitle: "Nuovo utente tecnico",
        formMode: "create",
        formAction: "/users/new",
        submitLabel: "Crea utente",
        error: "Esiste già un utente con questa email",
        formData: {
          firstName,
          lastName,
          email,
          phoneNumber,
          role,
          isActive: true,
        },
        canEditRole: true,
        canEditStatus: true,
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await run(
      `
      INSERT INTO users (
        first_name,
        last_name,
        email,
        phone_number,
        password_hash,
        role,
        is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [firstName, lastName, email, phoneNumber, passwordHash, role, 1]
    );

    return res.redirect("/users");
  } catch (error) {
    console.error("Errore creazione utente:", error.message);
    return res.status(500).render("user-form", {
      user: req.session.user,
      pageTitle: "Nuovo utente tecnico",
      formMode: "create",
      formAction: "/users/new",
      submitLabel: "Crea utente",
      error: "Errore salvataggio utente",
      formData: {
        firstName: normalizeText(req.body.firstName),
        lastName: normalizeText(req.body.lastName),
        email: normalizeEmail(req.body.email),
        phoneNumber: normalizeText(req.body.phoneNumber),
        role: normalizeText(req.body.role || "operator"),
        isActive: true,
      },
      canEditRole: true,
      canEditStatus: true,
    });
  }
};

exports.editPage = async (req, res) => {
  try {
    const targetUser = await fetchUserById(req.params.id);

    if (!targetUser) {
      return res.status(404).send("Utente non trovato");
    }

    if (!canAccessUser(req.session.user, targetUser)) {
      return res.status(403).send("Accesso negato");
    }

    const currentUser = req.session.user;
    const canEditRole = canManageRole(currentUser, targetUser);
    const canEditStatus = canManageStatus(currentUser, targetUser);
    const isSelfEdit = Number(currentUser.id) === Number(targetUser.id);

    renderForm(res, {
      user: currentUser,
      pageTitle: `Modifica ${buildFullName(targetUser)}`,
      formMode: "edit",
      formAction: `/users/${targetUser.id}/edit`,
      submitLabel: "Salva modifiche",
      error: null,
      formData: {
        firstName: targetUser.first_name || "",
        lastName: targetUser.last_name || "",
        email: targetUser.email || "",
        phoneNumber: targetUser.phone_number || "",
        role: targetUser.role || "operator",
        isActive: Boolean(targetUser.is_active),
      },
      targetUser: mapUser(targetUser),
      canEditRole,
      canEditStatus,
      isSelfEdit,
    });
  } catch (error) {
    console.error("Errore apertura modifica utente:", error.message);
    res.status(500).send("Errore caricamento utente");
  }
};

exports.updateUser = async (req, res) => {
  try {
    const targetUser = await fetchUserById(req.params.id);

    if (!targetUser) {
      return res.status(404).send("Utente non trovato");
    }

    if (!canAccessUser(req.session.user, targetUser)) {
      return res.status(403).send("Accesso negato");
    }

    const currentUser = req.session.user;
    const canEditRole = canManageRole(currentUser, targetUser);
    const canEditStatus = canManageStatus(currentUser, targetUser);
    const validation = validateUserInput(req.body, { isEdit: true });

    if (validation.error) {
      return renderForm(res, {
        user: currentUser,
        pageTitle: `Modifica ${buildFullName(targetUser)}`,
        formMode: "edit",
        formAction: `/users/${targetUser.id}/edit`,
        submitLabel: "Salva modifiche",
        error: validation.error,
        formData: {
          firstName: normalizeText(req.body.firstName),
          lastName: normalizeText(req.body.lastName),
          email: normalizeEmail(req.body.email),
          phoneNumber: normalizeText(req.body.phoneNumber),
          role: normalizeText(req.body.role || targetUser.role),
          isActive: canEditStatus ? parseBoolean(req.body.isActive) : Boolean(targetUser.is_active),
        },
        targetUser: mapUser(targetUser),
        canEditRole,
        canEditStatus,
        isSelfEdit: Number(currentUser.id) === Number(targetUser.id),
      });
    }

    const { firstName, lastName, email, phoneNumber, password } = validation.data;
    const nextRole = canEditRole ? validation.data.role : targetUser.role;
    const nextIsActive = canEditStatus ? (parseBoolean(req.body.isActive) ? 1 : 0) : targetUser.is_active;

    const duplicate = await get(`SELECT id FROM users WHERE email = ? AND id != ?`, [
      email,
      targetUser.id,
    ]);

    if (duplicate) {
      return renderForm(res, {
        user: currentUser,
        pageTitle: `Modifica ${buildFullName(targetUser)}`,
        formMode: "edit",
        formAction: `/users/${targetUser.id}/edit`,
        submitLabel: "Salva modifiche",
        error: "Esiste già un utente con questa email",
        formData: {
          firstName,
          lastName,
          email,
          phoneNumber,
          role: nextRole,
          isActive: Boolean(nextIsActive),
        },
        targetUser: mapUser(targetUser),
        canEditRole,
        canEditStatus,
        isSelfEdit: Number(currentUser.id) === Number(targetUser.id),
      });
    }

    if (targetUser.role === "admin" && nextIsActive === 0) {
      const activeAdmins = await get(
        `SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?`,
        [targetUser.id]
      );

      if (!activeAdmins || Number(activeAdmins.total) < 1) {
        return renderForm(res, {
          user: currentUser,
          pageTitle: `Modifica ${buildFullName(targetUser)}`,
          formMode: "edit",
          formAction: `/users/${targetUser.id}/edit`,
          submitLabel: "Salva modifiche",
          error: "Deve rimanere almeno un amministratore attivo",
          formData: {
            firstName,
            lastName,
            email,
            phoneNumber,
            role: nextRole,
            isActive: Boolean(nextIsActive),
          },
          targetUser: mapUser(targetUser),
          canEditRole,
          canEditStatus,
          isSelfEdit: Number(currentUser.id) === Number(targetUser.id),
        });
      }
    }

    const fields = [
      "first_name = ?",
      "last_name = ?",
      "email = ?",
      "phone_number = ?",
      "role = ?",
      "is_active = ?",
    ];
    const params = [firstName, lastName, email, phoneNumber, nextRole, nextIsActive];

    if (password) {
      const passwordHash = await bcrypt.hash(password, 10);
      fields.push("password_hash = ?");
      params.push(passwordHash);
    }

    params.push(targetUser.id);

    await run(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, params);

    if (Number(currentUser.id) === Number(targetUser.id)) {
      await refreshSessionUser(req, targetUser.id);
    }

    return res.redirect("/users");
  } catch (error) {
    console.error("Errore aggiornamento utente:", error.message);
    return res.status(500).send("Errore aggiornamento utente");
  }
};

exports.toggleStatus = async (req, res) => {
  try {
    const targetUser = await fetchUserById(req.params.id);

    if (!targetUser) {
      return res.status(404).send("Utente non trovato");
    }

    if (Number(req.session.user.id) === Number(targetUser.id)) {
      return res.status(400).send("Non puoi disattivare il tuo stesso account");
    }

    const nextStatus = targetUser.is_active ? 0 : 1;

    if (targetUser.role === "admin" && nextStatus === 0) {
      const activeAdmins = await get(
        `SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?`,
        [targetUser.id]
      );

      if (!activeAdmins || Number(activeAdmins.total) < 1) {
        return res.status(400).send("Deve rimanere almeno un amministratore attivo");
      }
    }

    await run(`UPDATE users SET is_active = ? WHERE id = ?`, [nextStatus, targetUser.id]);

    return res.redirect("/users");
  } catch (error) {
    console.error("Errore cambio stato utente:", error.message);
    return res.status(500).send("Errore cambio stato utente");
  }
};
