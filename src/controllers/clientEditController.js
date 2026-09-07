const { getClientDetails, updateClient } = require("../services/firebaseService");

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
  };
}

function render(res, req, client, formData, error = null) {
  return res.render("client-edit", {
    user: req.session.user,
    client,
    formData,
    error,
  });
}

exports.page = async (req, res) => {
  try {
    const client = await getClientDetails(req.params.clientId);
    if (!client) return res.status(404).send("Cliente non trovato");
    return render(res, req, client, formDataFromClient(client));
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
    return render(res, req, client, formData, "Il nome azienda è obbligatorio");
  }

  try {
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
    });

    return res.redirect(`/clients/${encodeURIComponent(clientId)}`);
  } catch (error) {
    console.error("Errore salvataggio cliente:", error.message);
    const client = await getClientDetails(clientId);
    return render(res, req, client, formData, "Impossibile salvare le modifiche");
  }
};
