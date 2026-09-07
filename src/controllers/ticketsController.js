// Controller per ticket salvati nel backend Node.
const crypto = require("crypto");
const db = require("../config/db");

const ALLOWED_CATEGORIES = ["tecnico", "contenuti", "fatturazione", "altro"];
const ALLOWED_STATUSES = ["open", "closed"];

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

function normalizeCategory(value) {
  const category = normalizeText(value).toLowerCase();
  return ALLOWED_CATEGORIES.includes(category) ? category : "";
}

function normalizeStatus(value) {
  const status = normalizeText(value).toLowerCase();
  return ALLOWED_STATUSES.includes(status) ? status : "";
}

function toLabel(value) {
  return value
    ? new Intl.DateTimeFormat("it-IT", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "-";
}

function mapTicket(row) {
  const status = normalizeStatus(row.status) || "open";
  const category = normalizeCategory(row.category) || "altro";

  return {
    ...row,
    status,
    category,
    statusLabel: status === "closed" ? "Chiuso" : "Aperto",
    categoryLabel:
      category === "tecnico"
        ? "Tecnico"
        : category === "contenuti"
          ? "Contenuti"
          : category === "fatturazione"
            ? "Fatturazione"
            : "Altro",
    statusPillClass: status === "closed" ? "pill-muted" : "pill-success",
    createdAtLabel: toLabel(row.created_at),
    updatedAtLabel: toLabel(row.updated_at),
  };
}

function buildWhere(filters) {
  const clauses = [];
  const params = [];

  if (filters.clientId) {
    clauses.push("client_id = ?");
    params.push(filters.clientId);
  }

  if (filters.status && ALLOWED_STATUSES.includes(filters.status)) {
    clauses.push("status = ?");
    params.push(filters.status);
  }

  if (filters.category && ALLOWED_CATEGORIES.includes(filters.category)) {
    clauses.push("category = ?");
    params.push(filters.category);
  }

  return {
    clause: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

async function listTickets(filters = {}) {
  const { clause, params } = buildWhere({
    clientId: normalizeText(filters.clientId),
    status: normalizeStatus(filters.status),
    category: normalizeCategory(filters.category),
  });

  const rows = await all(
    `
    SELECT *
    FROM tickets
    ${clause}
    ORDER BY updated_at DESC, created_at DESC, id DESC
    LIMIT 250
    `,
    params
  );

  return rows.map(mapTicket);
}

async function listClients() {
  const rows = await all(
    `
    SELECT
      client_id AS clientId,
      COUNT(*) AS ticketCount,
      SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openCount,
      SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closedCount,
      MAX(created_at) AS lastCreatedAt,
      MAX(updated_at) AS lastUpdatedAt
    FROM tickets
    GROUP BY client_id
    ORDER BY lastUpdatedAt DESC, lastCreatedAt DESC, clientId ASC
    `
  );

  return rows.map((row) => ({
    clientId: row.clientId,
    displayName: row.clientId,
    ticketCount: Number(row.ticketCount || 0),
    openCount: Number(row.openCount || 0),
    closedCount: Number(row.closedCount || 0),
    lastCreatedAt: row.lastCreatedAt || null,
    lastUpdatedAt: row.lastUpdatedAt || null,
    lastCreatedAtLabel: toLabel(row.lastCreatedAt),
    lastUpdatedAtLabel: toLabel(row.lastUpdatedAt),
  }));
}

async function getTicketById(id) {
  const row = await get(`SELECT * FROM tickets WHERE id = ?`, [id]);
  return row ? mapTicket(row) : null;
}

async function saveTicket(ticket) {
  await run(
    `
    INSERT INTO tickets (
      id,
      client_id,
      title,
      description,
      category,
      status,
      created_by_user_id,
      created_by_name,
      created_by_email,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      ticket.id,
      ticket.clientId,
      ticket.title,
      ticket.description,
      ticket.category,
      ticket.status,
      ticket.createdByUserId,
      ticket.createdByName,
      ticket.createdByEmail,
      ticket.createdAt,
      ticket.updatedAt,
    ]
  );
}

async function updateTicketStatus(id, status) {
  await run(
    `
    UPDATE tickets
    SET status = ?, updated_at = ?
    WHERE id = ?
    `,
    [status, new Date().toISOString(), id]
  );
}

function validateTicketInput(body, { requireCreator = false } = {}) {
  const title = normalizeText(body.title);
  const description = normalizeText(body.description);
  const clientId = normalizeText(body.clientId);
  const category = normalizeCategory(body.category);
  const createdByUserId = normalizeText(body.createdByUserId);
  const createdByName = normalizeText(body.createdByName);
  const createdByEmail = normalizeText(body.createdByEmail);

  if (title.length < 4 || title.length > 120) {
    return { error: "Il titolo deve avere tra 4 e 120 caratteri" };
  }

  if (description.length < 10 || description.length > 2000) {
    return { error: "La descrizione deve avere tra 10 e 2000 caratteri" };
  }

  if (!clientId) {
    return { error: "Client ID obbligatorio" };
  }

  if (!category) {
    return { error: "Categoria non valida" };
  }

  if (requireCreator && (!createdByName || !createdByEmail)) {
    return { error: "Dati autore obbligatori" };
  }

  return {
    error: null,
    data: {
      title,
      description,
      clientId,
      category,
      createdByUserId,
      createdByName,
      createdByEmail,
    },
  };
}

function ticketCreatorFromSession(req) {
  return {
    createdByUserId: String(req.session.user.id),
    createdByName: req.session.user.fullName || req.session.user.email,
    createdByEmail: req.session.user.email,
  };
}

function renderList(res, view, user, tickets, extra = {}) {
  return res.render(view, {
    user,
    tickets,
    ...extra,
  });
}

exports.listPage = async (req, res) => {
  try {
    const filters = {
      clientId: normalizeText(req.query.clientId),
      status: normalizeStatus(req.query.status),
      category: normalizeCategory(req.query.category),
    };

    const tickets = await listTickets(filters);
    return renderList(res, "tickets", req.session.user, tickets, { filters, error: null });
  } catch (error) {
    console.error("Errore lista ticket:", error.message);
    return res.status(500).render("tickets", {
      user: req.session.user,
      tickets: [],
      filters: {
        clientId: normalizeText(req.query.clientId),
        status: normalizeStatus(req.query.status),
        category: normalizeCategory(req.query.category),
      },
      error: "Errore caricamento tickets",
    });
  }
};

exports.clientPage = async (req, res) => {
  try {
    const clientId = normalizeText(req.params.clientId);
    const tickets = await listTickets({ clientId });
    const client = {
      clientId,
      displayName: clientId,
      ticketCount: tickets.length,
      openCount: tickets.filter((ticket) => ticket.status === "open").length,
      closedCount: tickets.filter((ticket) => ticket.status === "closed").length,
      tickets,
    };

    return res.render("ticket-client", {
      user: req.session.user,
      client,
      error: null,
    });
  } catch (error) {
    console.error("Errore client ticket:", error.message);
    return res.status(500).render("ticket-client", {
      user: req.session.user,
      client: {
        clientId: normalizeText(req.params.clientId),
        displayName: normalizeText(req.params.clientId),
        ticketCount: 0,
        openCount: 0,
        closedCount: 0,
        tickets: [],
      },
      error: "Errore caricamento tickets",
    });
  }
};

exports.newPage = (req, res) => {
  res.render("ticket-form", {
    user: req.session.user,
    pageTitle: "Nuovo ticket",
    formAction: "/tickets/new",
    submitLabel: "Crea ticket",
    error: null,
    formData: {
      title: "",
      description: "",
      clientId: "",
      category: "tecnico",
    },
  });
};

exports.createTicket = async (req, res) => {
  try {
    const validation = validateTicketInput(req.body, { requireCreator: false });

    if (validation.error) {
      return res.status(400).render("ticket-form", {
        user: req.session.user,
        pageTitle: "Nuovo ticket",
        formAction: "/tickets/new",
        submitLabel: "Crea ticket",
        error: validation.error,
        formData: {
          title: normalizeText(req.body.title),
          description: normalizeText(req.body.description),
          clientId: normalizeText(req.body.clientId),
          category: normalizeCategory(req.body.category) || "tecnico",
        },
      });
    }

    const ticket = {
      id: crypto.randomUUID(),
      ...validation.data,
      status: "open",
      ...ticketCreatorFromSession(req),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await saveTicket(ticket);
    return res.redirect("/tickets");
  } catch (error) {
    console.error("Errore creazione ticket:", error.message);
    return res.status(500).render("ticket-form", {
      user: req.session.user,
      pageTitle: "Nuovo ticket",
      formAction: "/tickets/new",
      submitLabel: "Crea ticket",
      error: "Errore salvataggio ticket",
      formData: {
        title: normalizeText(req.body.title),
        description: normalizeText(req.body.description),
        clientId: normalizeText(req.body.clientId),
        category: normalizeCategory(req.body.category) || "tecnico",
      },
    });
  }
};

exports.detailPage = async (req, res) => {
  try {
    const ticket = await getTicketById(req.params.ticketId || req.params.id);
    const clientId = normalizeText(req.params.clientId || ticket?.client_id || "");

    if (!ticket) {
      return res.status(404).render("ticket-detail", {
        user: req.session.user,
        ticket: null,
        clientId,
        error: "Ticket non trovato",
      });
    }

    if (clientId && ticket.client_id !== clientId) {
      return res.status(404).render("ticket-detail", {
        user: req.session.user,
        ticket: null,
        clientId,
        error: "Ticket non trovato",
      });
    }

    return res.render("ticket-detail", {
      user: req.session.user,
      ticket,
      clientId: ticket.client_id,
      error: null,
    });
  } catch (error) {
    console.error("Errore dettaglio ticket:", error.message);
    return res.status(500).render("ticket-detail", {
      user: req.session.user,
      ticket: null,
      clientId: normalizeText(req.params.clientId || ""),
      error: "Errore caricamento ticket",
    });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const ticket = await getTicketById(req.params.ticketId || req.params.id);

    if (!ticket) {
      return res.status(404).send("Ticket non trovato");
    }

    const nextStatus = normalizeStatus(req.body.status);

    if (!nextStatus) {
      return res.status(400).send("Stato ticket non valido");
    }

    if (nextStatus === ticket.status) {
      return res.redirect(`/tickets/clients/${ticket.client_id}/${ticket.id}`);
    }

    await updateTicketStatus(ticket.id, nextStatus);
    return res.redirect(`/tickets/clients/${ticket.client_id}/${ticket.id}`);
  } catch (error) {
    console.error("Errore aggiornamento ticket:", error.message);
    return res.status(500).send("Errore aggiornamento ticket");
  }
};

exports.listApi = async (req, res) => {
  try {
    const tickets = await listTickets({
      clientId: req.query.clientId,
      status: req.query.status,
      category: req.query.category,
    });

    return res.json({ ok: true, tickets });
  } catch (error) {
    console.error("Errore lista API ticket:", error.message);
    return res.status(500).json({ ok: false, error: "Errore lettura tickets" });
  }
};

exports.clientsApi = async (req, res) => {
  try {
    const clients = await listClients();

    return res.json({ ok: true, clients });
  } catch (error) {
    console.error("Errore lista client ticket:", error.message);
    return res.status(500).json({ ok: false, error: "Errore lettura client tickets" });
  }
};

exports.clientApi = async (req, res) => {
  try {
    const clientId = normalizeText(req.params.clientId);
    const tickets = await listTickets({ clientId });

    return res.json({
      ok: true,
      clientId,
      tickets,
    });
  } catch (error) {
    console.error("Errore client API ticket:", error.message);
    return res.status(500).json({ ok: false, error: "Errore lettura tickets client" });
  }
};

exports.detailApi = async (req, res) => {
  try {
    const ticket = await getTicketById(req.params.id);

    if (!ticket) {
      return res.status(404).json({ ok: false, error: "Ticket non trovato" });
    }

    return res.json({ ok: true, ticket });
  } catch (error) {
    console.error("Errore dettaglio API ticket:", error.message);
    return res.status(500).json({ ok: false, error: "Errore lettura ticket" });
  }
};

exports.createApi = async (req, res) => {
  try {
    const validation = validateTicketInput(req.body, { requireCreator: true });

    if (validation.error) {
      return res.status(400).json({ ok: false, error: validation.error });
    }

    const now = new Date().toISOString();
    const ticket = {
      id: crypto.randomUUID(),
      ...validation.data,
      status: "open",
      createdAt: now,
      updatedAt: now,
    };

    await saveTicket(ticket);

    return res.status(201).json({
      ok: true,
      ticket: await getTicketById(ticket.id),
    });
  } catch (error) {
    console.error("Errore creazione API ticket:", error.message);
    return res.status(500).json({ ok: false, error: "Errore salvataggio ticket" });
  }
};

exports.updateStatusApi = async (req, res) => {
  try {
    const ticket = await getTicketById(req.params.id);

    if (!ticket) {
      return res.status(404).json({ ok: false, error: "Ticket non trovato" });
    }

    const nextStatus = normalizeStatus(req.body.status);

    if (!nextStatus) {
      return res.status(400).json({ ok: false, error: "Stato ticket non valido" });
    }

    if (nextStatus !== ticket.status) {
      await updateTicketStatus(ticket.id, nextStatus);
    }

    return res.json({
      ok: true,
      ticket: await getTicketById(ticket.id),
    });
  } catch (error) {
    console.error("Errore update API ticket:", error.message);
    return res.status(500).json({ ok: false, error: "Errore aggiornamento ticket" });
  }
};
