const { getClientDetails, listPlans, updateClient } = require("../services/firebaseService");
const db = require("../config/db");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onResult(error) {
      if (error) return reject(error);
      return resolve(this);
    });
  });
}

function text(value) {
  return String(value ?? "").trim();
}

function formDataFromClient(client) {
  return {
    name: client?.name || "",
    vatNumber: client?.vatNumber || "",
    via: client?.address?.via || "",
    cap: client?.address?.cap || "",
    citta: client?.address?.citta || "",
    provincia: client?.address?.provincia || "",
    regione: client?.address?.Regione || client?.address?.regione || "",
    prefisso: client?.phone?.prefisso || "",
    numero: client?.phone?.numero || "",
    active: client?.active !== false,
    planId: client?.billing?.planId || "",
    customStorageGb: client?.billing?.maxStorageBytes
      ? Number(client.billing.maxStorageBytes) / (1024 ** 3)
      : "",
    customUploadMb: client?.billing?.maxUploadBytesPerFile
      ? Number(client.billing.maxUploadBytesPerFile) / (1024 ** 2)
      : "",
  };
}

function formDataFromRequest(body) {
  return {
    name: text(body.name),
    vatNumber: text(body.vatNumber),
    via: text(body.via),
    cap: text(body.cap),
    citta: text(body.citta),
    provincia: text(body.provincia),
    regione: text(body.regione),
    prefisso: text(body.prefisso),
    numero: text(body.numero),
    active: body.active === "on",
    planId: text(body.planId),
    customStorageGb: text(body.customStorageGb),
    customUploadMb: text(body.customUploadMb),
  };
}

function render(res, req, client, plans, formData, error = null) {
  return res.render("client-edit", {
    user: req.session.user,
    client,
    plans,
    formData,
    error,
  });
}

function positiveNumberOrNull(value, fieldName) {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    const error = new Error(`${fieldName} non valido`);
    error.code = "INVALID_QUOTA";
    throw error;
  }
  return parsed;
}

exports.page = async (req, res) => {
  try {
    const client = await getClientDetails(req.params.clientId);
    if (!client) return res.status(404).send("Cliente non trovato");
    const plans = await listPlans();
    return render(res, req, client, plans, formDataFromClient(client));
  } catch (error) {
    console.error("Errore apertura modifica cliente:", error.message);
    return res.status(502).send("Impossibile caricare il cliente");
  }
};

exports.update = async (req, res) => {
  const clientId = req.params.clientId;
  const formData = formDataFromRequest(req.body);

  if (!formData.name) {
    const client = await getClientDetails(clientId);
    const plans = await listPlans();
    return render(res, req, client, plans, formData, "Il nome azienda è obbligatorio");
  }

  try {
    const plans = await listPlans();
    if (!plans.some((plan) => plan.id === formData.planId)) {
      return render(res, req, await getClientDetails(clientId), plans, formData, "Piano non valido");
    }

    const storageGb = positiveNumberOrNull(formData.customStorageGb, "Limite storage");
    const uploadMb = positiveNumberOrNull(formData.customUploadMb, "Limite upload");

    await updateClient(clientId, {
      name: formData.name,
      vatNumber: formData.vatNumber || null,
      address: {
        via: formData.via,
        cap: formData.cap,
        citta: formData.citta,
        provincia: formData.provincia,
        Regione: formData.regione,
      },
      phone: {
        prefisso: formData.prefisso,
        numero: formData.numero,
      },
      active: formData.active,
      billing: {
        planId: formData.planId,
        maxStorageBytes: storageGb === null ? null : Math.round(storageGb * (1024 ** 3)),
        maxUploadBytesPerFile: uploadMb === null ? null : Math.round(uploadMb * (1024 ** 2)),
      },
    });

    await run(
      `UPDATE clients
       SET name = ?, active = ?, updated_at = UTC_TIMESTAMP(3)
       WHERE client_uid = ?`,
      [formData.name, formData.active ? 1 : 0, clientId]
    );

    return res.redirect(`/clients/${encodeURIComponent(clientId)}`);
  } catch (error) {
    console.error("Errore salvataggio cliente:", error.message);
    const client = await getClientDetails(clientId);
    const plans = await listPlans();
    const message = error.code === "INVALID_QUOTA" ? error.message : "Impossibile salvare le modifiche";
    return render(res, req, client, plans, formData, message);
  }
};
