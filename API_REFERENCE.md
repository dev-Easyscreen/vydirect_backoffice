# EasyScreen Backoffice API Reference

Questo file e' la fonte di verita' per l'integrazione Android con il backoffice EasyScreen.

## Base URL

Produzione:

```txt
https://darkslategrey-worm-650755.hostingersite.com
```

Locale:

```txt
http://127.0.0.1:3000
```

## Autenticazione API

Le rotte `/api` richiedono autenticazione. Le API di log, ticket, release,
aggiornamenti e consultazione runtime usano `API_TOKEN`; l'endpoint di
heartbeat usato dal device usa invece il `FIREBASE_ID_TOKEN` del device.

Header consigliato:

```txt
Authorization: Bearer <API_TOKEN>
```

Header alternativo, utile anche in Postman:

```txt
X-API-Token: <API_TOKEN>
```

Il valore del token e' configurato lato server con la variabile d'ambiente:

```txt
API_TOKEN=<token-segreto>
```

Se il token manca o non e' valido, la risposta e':

```json
{
  "ok": false,
  "error": "Token API non valido o mancante"
}
```

Status HTTP: `401`.

`/health` e' pubblico e non richiede token.

## Tabella Endpoint

| Funzione Android | Metodo | Endpoint | Auth | Quando chiamarla | Risposta attesa |
| --- | --- | --- | --- | --- | --- |
| Health check server | `GET` | `/health` | No | Diagnostica o verifica connettivita' | Stato app e DB |
| Lista client ticket | `GET` | `/api/tickets/clients` | Si | Vista a cascata nel frontend Vercel | Client con conteggi ticket |
| Lista ticket | `GET` | `/api/tickets` | Si | Quando il frontend Vercel deve leggere i ticket | Lista ticket filtrabile |
| Ticket per client | `GET` | `/api/tickets/clients/{clientId}/tickets` | Si | Vista client-specifica in Vercel o backoffice | Ticket di un cliente |
| Dettaglio ticket | `GET` | `/api/tickets/{id}` | Si | Apertura dettaglio ticket | Ticket singolo |
| Crea ticket | `POST` | `/api/tickets` | Si | Quando il frontend Vercel invia un nuovo ticket | Ticket creato |
| Aggiorna stato ticket | `POST` | `/api/tickets/{id}/status` | Si | Quando il ticket viene chiuso o riaperto | Ticket aggiornato |
| Invio log dispositivo | `POST` | `/api/logs/ingest` | Si | Flush periodico o immediato dei log locali | Conteggio log accettati e duplicati |
| Lista log | `GET` | `/api/logs` | Si | Debug/backoffice, non necessario nel launcher | Lista log filtrabile |
| Ultimi errori critici | `GET` | `/api/logs/errors/latest` | Si | Debug/backoffice, non necessario nel launcher | Ultimi log `ERROR` e `CRITICAL` |
| Lista release | `GET` | `/api/releases` | Si | Debug o diagnostica update | Release APK disponibili |
| Download release | `GET` | `/api/releases/{id}/download` | Si | Quando `/api/updates/check` ritorna `update: true` | File APK |
| Check aggiornamenti | `GET` | `/api/updates/check` | Si | All'avvio, periodicamente, o su comando manuale | Stato update per launcher, agent e app |
| Heartbeat device | `POST` | `/api/devices/runtime-status` | Firebase ID token o Device API key | Invio periodico dello stato | Stato accettato, duplicato o obsoleto |
| Stato device | `GET` | `/api/devices/{deviceUid}/runtime-status` | API token | Dashboard o diagnostica | Ultimo stato MySQL |
| Stato device per cliente | `GET` | `/api/clients/{clientUid}/devices/runtime-status` | API token | Dashboard cliente | Stati e riepilogo devices |

## Header Standard Android

Ogni chiamata `/api` dovrebbe includere:

```txt
Authorization: Bearer <API_TOKEN>
Accept: application/json
```

Per le `POST` JSON aggiungere:

```txt
Content-Type: application/json
```

Eccezione heartbeat: `POST /api/devices/runtime-status` può inviare
`Authorization: Bearer <FIREBASE_ID_TOKEN>` ottenuto dal device oppure
`X-Device-API-Key: <DEVICE_API_KEY>`. Non deve usare `API_TOKEN` incorporato
nell'applicazione Android.

## GET /health

URL:

```txt
GET /health
```

Esempio risposta:

```json
{
  "ok": true,
  "app": "EasyScreen Backoffice",
  "env": "production",
  "port": "3000",
  "db": "ready",
  "error": null,
  "startedAt": "2026-04-17T13:16:59.832Z"
}
```

## POST /api/logs/ingest

Invia un batch di log dal dispositivo.

URL:

```txt
POST /api/logs/ingest
```

Body:

```json
{
  "clientId": "client001",
  "deviceId": "device001",
  "logs": [
    {
      "id": "test-log-001",
      "level": "INFO",
      "tag": "manual-test",
      "event": "api_test",
      "message": "Test invio log API",
      "meta": {
        "source": "android"
      },
      "ts": "2026-04-17T15:00:00.000Z"
    }
  ]
}
```

Campi log:

| Campo | Tipo | Obbligatorio | Note |
| --- | --- | --- | --- |
| `id` | string | Si | ID univoco del log sul device. Usato per deduplicare. |
| `level` | string | Si | Valori: `INFO`, `WARN`, `ERROR`, `CRITICAL`. |
| `tag` | string | No | Modulo o classe Android. |
| `event` | string | No | Nome evento applicativo. |
| `message` | string | Si | Messaggio leggibile. |
| `meta` | object | No | JSON libero per dati aggiuntivi. |
| `ts` | string ISO-8601 | Si | Timestamp generato dal device. |

Risposta:

```json
{
  "ok": true,
  "accepted": 1,
  "duplicates": 0
}
```

Se lo stesso `id` viene inviato di nuovo per lo stesso `deviceId`, il log e' contato come duplicato:

```json
{
  "ok": true,
  "accepted": 0,
  "duplicates": 1
}
```

Limite batch: 50 log per richiesta.

## GET /api/logs

Lista log, con filtri opzionali.

URL base:

```txt
GET /api/logs
```

Query param opzionali:

| Parametro | Esempio | Note |
| --- | --- | --- |
| `clientId` | `client001` | Filtra per cliente. |
| `deviceId` | `device001` | Filtra per device. |
| `level` | `ERROR` | Valori: `INFO`, `WARN`, `ERROR`, `CRITICAL`. |

Esempio:

```txt
GET /api/logs?clientId=client001&deviceId=device001&level=ERROR
```

Risposta:

```json
{
  "ok": true,
  "logs": [
    {
      "id": 1,
      "client_id": "client001",
      "device_id": "device001",
      "log_uid": "test-log-001",
      "level": "ERROR",
      "tag": "manual-test",
      "event_name": "api_error_test",
      "message": "Test errore API",
      "meta_json": "{\"code\":123}",
      "ts": "2026-04-17T15:01:00.000Z",
      "created_at": "2026-04-17 15:01:05"
    }
  ]
}
```

## GET /api/logs/errors/latest

Ritorna gli ultimi 50 log con livello `ERROR` o `CRITICAL`.

URL:

```txt
GET /api/logs/errors/latest
```

Risposta:

```json
{
  "ok": true,
  "logs": []
}
```

## GET /api/updates/check

Controlla se esistono update per `launcher`, `agent` e `app`.

URL:

```txt
GET /api/updates/check?clientId=client001&deviceId=device001&launcherVersionCode=0&agentVersionCode=0&appVersionCode=0
```

Query param:

| Parametro | Obbligatorio | Note |
| --- | --- | --- |
| `deviceId` | Si | ID univoco del device. |
| `clientId` | No | ID cliente. Serve per release con target `client`. |
| `launcherVersionCode` | No | Version code launcher installato. Default logico: `0`. |
| `agentVersionCode` | No | Version code agent installato. Default logico: `0`. |
| `appVersionCode` | No | Version code app installata. Default logico: `0`. |

Risposta senza update:

```json
{
  "ok": true,
  "launcher": {
    "update": false
  },
  "agent": {
    "update": false
  },
  "app": {
    "update": false
  }
}
```

Risposta con update:

```json
{
  "ok": true,
  "launcher": {
    "update": true,
    "id": 1,
    "packageType": "launcher",
    "releaseName": "Launcher 1.0.10",
    "versionCode": 10,
    "versionName": "1.0.10",
    "description": "Fix e miglioramenti",
    "downloadUrl": "/api/releases/1/download"
  },
  "agent": {
    "update": false
  },
  "app": {
    "update": false
  }
}
```

Regole di matching:

| Target release | Quando matcha |
| --- | --- |
| `global` | Tutti i device. |
| `client` | Solo se `target_client_id` uguale a `clientId`. |
| `device` | Solo se `target_device_id` uguale a `deviceId`. |

Un update e' disponibile solo se `release.version_code > currentVersionCode`.

## GET /api/tickets

Ritorna la lista dei ticket salvati nel backend Node.

Query param opzionali:

| Parametro | Esempio | Note |
| --- | --- | --- |
| `clientId` | `client_123` | Filtra per cliente. |
| `status` | `open` | Valori: `open`, `closed`. |
| `category` | `tecnico` | Valori: `tecnico`, `contenuti`, `fatturazione`, `altro`. |

## GET /api/tickets/clients

Ritorna l'elenco dei client che hanno ticket nel database, con i conteggi utili alla vista a cascata.

Risposta:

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
      "lastCreatedAt": "2026-04-17T15:00:00.000Z",
      "lastUpdatedAt": "2026-04-17T15:10:00.000Z"
    }
  ]
}
```

## GET /api/tickets/clients/{clientId}/tickets

Ritorna i ticket di uno specifico client.

## GET /api/tickets/{id}

Ritorna il dettaglio di un ticket.

## POST /api/tickets

Crea un nuovo ticket.

Body:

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

Il ticket viene creato sempre con `status: "open"`.

## POST /api/tickets/{id}/status

Aggiorna lo stato di un ticket.

Body:

```json
{
  "status": "closed"
}
```

## GET /api/releases

Lista release disponibili.

URL:

```txt
GET /api/releases
```

Risposta:

```json
{
  "ok": true,
  "releases": [
    {
      "id": 1,
      "package_type": "launcher",
      "release_name": "Launcher 1.0.10",
      "version_code": 10,
      "version_name": "1.0.10",
      "description": "Fix e miglioramenti",
      "file_name": "launcher.apk",
      "file_path": "storage/uploads/apks/launcher.apk",
      "file_size": 123456,
      "target_scope": "global",
      "target_client_id": null,
      "target_device_id": null,
      "is_active": 1,
      "created_at": "2026-04-17 15:00:00"
    }
  ]
}
```

## GET /api/releases/{id}/download

Scarica il file APK di una release.

URL:

```txt
GET /api/releases/1/download
```

Risposta:

```txt
200 OK
Content-Type: application/vnd.android.package-archive
```

Il body e' il file APK.

Anche questa chiamata richiede token API.

## Esempio Kotlin/OkHttp

```kotlin
val baseUrl = "https://darkslategrey-worm-650755.hostingersite.com"
val apiToken = BuildConfig.EASYSCREEN_API_TOKEN

val request = Request.Builder()
    .url("$baseUrl/api/updates/check?clientId=client001&deviceId=device001&launcherVersionCode=0&agentVersionCode=0&appVersionCode=0")
    .header("Authorization", "Bearer $apiToken")
    .header("Accept", "application/json")
    .get()
    .build()
```

Per inviare log:

```kotlin
val json = """
{
  "clientId": "client001",
  "deviceId": "device001",
  "logs": [
    {
      "id": "log-unique-id",
      "level": "INFO",
      "tag": "Launcher",
      "event": "boot",
      "message": "Launcher avviato",
      "meta": { "versionCode": 10 },
      "ts": "2026-04-17T15:00:00.000Z"
    }
  ]
}
""".trimIndent()

val body = json.toRequestBody("application/json".toMediaType())

val request = Request.Builder()
    .url("$baseUrl/api/logs/ingest")
    .header("Authorization", "Bearer $apiToken")
    .header("Accept", "application/json")
    .post(body)
    .build()
```

## Test Manuale Postman

Per ogni rotta `/api` aggiungere header:

```txt
Authorization: Bearer <API_TOKEN>
```

Oppure:

```txt
X-API-Token: <API_TOKEN>
```

Smoke test automatico:

```bash
BASE_URL="https://darkslategrey-worm-650755.hostingersite.com" API_TOKEN="<API_TOKEN>" npm run test:api
```

## Runtime status device

Lo stato runtime e l'heartbeat vengono salvati in MySQL, non in Firestore.
L'endpoint del device supporta il Firebase ID token oppure una chiave API
dedicata al device:

```txt
POST /api/devices/runtime-status
Authorization: Bearer <FIREBASE_ID_TOKEN>
```

Alternativa senza verifica Firebase a ogni richiesta:

```txt
POST /api/devices/runtime-status
X-Device-API-Key: <DEVICE_API_KEY>
```

Payload minimo:

```json
{
  "deviceUid": "device_456",
  "clientUid": "client_123",
  "status": "online",
  "reportedAt": 1727170000000,
  "sequence": 123
}
```

Campi opzionali: `playerState`, `agentVersion`, `appVersion`,
`networkTransport`, `networkOnline`, `heartbeatAgeMs`, `watchdogAction`,
`wakeMode` ed `eventId`.

Endpoint per la web app Vydirect:

```txt
GET /api/devices/{deviceUid}/runtime-status
GET /api/clients/{clientUid}/devices/runtime-status
Authorization: Bearer <API_TOKEN>
```

Il registro `devices` MySQL deve contenere il device prima dell'invio del
primo heartbeat. La chiave API è associata a un singolo device e cliente; il
`clientUid` inviato nel body viene verificato contro il registro locale e non
può cambiare l'associazione.

## Inizializzazione del registro

La sincronizzazione Firebase -> MySQL e' manuale e va eseguita solo quando
vengono aggiunti o modificati clienti e device:

```bash
npm run sync:registry
```

Il comando legge la collection `clients` e le subcollection `devices`, poi
aggiorna le tabelle locali `clients` e `devices`. Il heartbeat successivo usa
solo MySQL e non legge Firestore.
