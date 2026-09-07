# Ticket API

Documentazione delle API usate dal frontend Vercel per leggere, creare e aggiornare i ticket gestiti dal backend Node.

## Base URL

Produzione:

```txt
https://<tuo-dominio-backend>
```

Nel frontend Vercel conviene configurare:

```txt
NEXT_PUBLIC_TICKETS_API_BASE_URL=https://<tuo-dominio-backend>
NEXT_PUBLIC_TICKETS_API_TOKEN=<API_TOKEN>
```

Locale:

```txt
http://127.0.0.1:3000
```

## Autenticazione

Tutte le rotte sotto `/api` richiedono il token configurato lato backend.

Header supportati:

```txt
Authorization: Bearer <API_TOKEN>
```

oppure

```txt
X-API-Token: <API_TOKEN>
```

Se il token manca o non e' valido, la risposta e':

```json
{
  "ok": false,
  "error": "Token API non valido o mancante"
}
```

Status HTTP: `401`

---

## Modello Ticket

Ogni ticket ha questa struttura:

```json
{
  "id": "uuid",
  "clientId": "client_123",
  "title": "Problema tecnico",
  "description": "Il display non aggiorna la playlist.",
  "category": "tecnico",
  "status": "open",
  "createdByUserId": "uid_abc",
  "createdByName": "Mario Rossi",
  "createdByEmail": "mario@azienda.it",
  "createdAt": "2026-04-21T10:00:00.000Z",
  "updatedAt": "2026-04-21T10:00:00.000Z"
}
```

### Valori consentiti

`category`
- `tecnico`
- `contenuti`
- `fatturazione`
- `altro`

`status`
- `open`
- `closed`

---

## Endpoint

### 1. Lista client con ticket

`GET /api/tickets/clients`

Restituisce l'elenco dei client che hanno ticket nel database, con i conteggi utili alla vista a cascata.

#### Esempio

```txt
GET /api/tickets/clients
```

#### Response

```json
{
  "ok": true,
  "clients": [
    {
      "clientId": "client_123",
      "displayName": "client_123",
      "ticketCount": 4,
      "openCount": 2,
      "closedCount": 2,
      "lastCreatedAt": "2026-04-21T10:00:00.000Z",
      "lastUpdatedAt": "2026-04-21T10:10:00.000Z",
      "lastCreatedAtLabel": "21 apr 2026, 12:00",
      "lastUpdatedAtLabel": "21 apr 2026, 12:10"
    }
  ]
}
```

---

### 2. Lista ticket

`GET /api/tickets`

Restituisce la lista dei ticket salvati nel backend Node.

#### Query param opzionali

| Parametro | Esempio | Note |
| --- | --- | --- |
| `clientId` | `client_123` | Filtra per cliente |
| `status` | `open` | Valori: `open`, `closed` |
| `category` | `tecnico` | Valori: `tecnico`, `contenuti`, `fatturazione`, `altro` |

#### Esempio

```txt
GET /api/tickets?clientId=client_123&status=open
```

#### Response

```json
{
  "ok": true,
  "tickets": [
    {
      "id": "uuid",
      "client_id": "client_123",
      "title": "Problema tecnico",
      "description": "Il display non aggiorna la playlist.",
      "category": "tecnico",
      "status": "open",
      "created_by_user_id": "uid_abc",
      "created_by_name": "Mario Rossi",
      "created_by_email": "mario@azienda.it",
      "created_at": "2026-04-21T10:00:00.000Z",
      "updated_at": "2026-04-21T10:00:00.000Z",
      "statusLabel": "Aperto",
      "categoryLabel": "Tecnico",
      "createdAtLabel": "21 apr 2026, 12:00",
      "updatedAtLabel": "21 apr 2026, 12:00"
    }
  ]
}
```

---

### 3. Ticket per client

`GET /api/tickets/clients/:clientId/tickets`

Restituisce tutti i ticket di uno specifico client.

#### Esempio

```txt
GET /api/tickets/clients/client_123/tickets
```

#### Response

```json
{
  "ok": true,
  "clientId": "client_123",
  "tickets": []
}
```

---

### 4. Dettaglio ticket

`GET /api/tickets/:id`

Restituisce il dettaglio di un ticket singolo.

#### Esempio

```txt
GET /api/tickets/7d3f0c3c-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

#### Response

```json
{
  "ok": true,
  "ticket": {
    "id": "uuid",
    "client_id": "client_123",
    "title": "Problema tecnico",
    "description": "Il display non aggiorna la playlist.",
    "category": "tecnico",
    "status": "open",
    "created_by_user_id": "uid_abc",
    "created_by_name": "Mario Rossi",
    "created_by_email": "mario@azienda.it",
    "created_at": "2026-04-21T10:00:00.000Z",
    "updated_at": "2026-04-21T10:00:00.000Z"
  }
}
```

---

### 5. Creazione ticket

`POST /api/tickets`

Crea un nuovo ticket.

#### Body

```json
{
  "title": "Problema tecnico",
  "description": "Il display non aggiorna la playlist.",
  "category": "tecnico",
  "clientId": "client_123",
  "createdByUserId": "uid_abc",
  "createdByName": "Mario Rossi",
  "createdByEmail": "mario@azienda.it"
}
```

#### Regole

- `title` deve essere tra 4 e 120 caratteri
- `description` deve essere tra 10 e 2000 caratteri
- `category` deve essere valida
- `status` viene impostato automaticamente a `open`
- `createdAt` e `updatedAt` vengono generati dal backend

#### Response

```json
{
  "ok": true,
  "ticket": {
    "id": "uuid",
    "client_id": "client_123",
    "title": "Problema tecnico",
    "description": "Il display non aggiorna la playlist.",
    "category": "tecnico",
    "status": "open",
    "created_by_user_id": "uid_abc",
    "created_by_name": "Mario Rossi",
    "created_by_email": "mario@azienda.it",
    "created_at": "2026-04-21T10:00:00.000Z",
    "updated_at": "2026-04-21T10:00:00.000Z"
  }
}
```

---

### 6. Update stato ticket

`POST /api/tickets/:id/status`

Aggiorna lo stato del ticket tra `open` e `closed`.

#### Body

```json
{
  "status": "closed"
}
```

#### Response

```json
{
  "ok": true,
  "ticket": {
    "id": "uuid",
    "status": "closed"
  }
}
```

---

## Errori comuni

### 400 Bad Request

Dati non validi.

```json
{
  "ok": false,
  "error": "Categoria non valida"
}
```

### 401 Unauthorized

Token assente o errato.

### 404 Not Found

Ticket non trovato.

```json
{
  "ok": false,
  "error": "Ticket non trovato"
}
```

### 500 Internal Server Error

Errore del backend.

```json
{
  "ok": false,
  "error": "Errore lettura tickets"
}
```

---

## Note di integrazione

- Il frontend Vercel puo' consumare queste API direttamente.
- Se la chiamata parte dal browser, il backend espone CORS sulle rotte `/api`.
- I ticket vengono salvati nel database SQLite del backend, nel file definito da `DB_PATH`.
