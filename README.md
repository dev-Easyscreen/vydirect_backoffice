# EasyScreen Backoffice

Backoffice Node/Express per gestione release APK, check aggiornamenti, raccolta log dai dispositivi EasyScreen e amministrazione degli utenti tecnici.

La fonte di verita' per l'integrazione Android e':

```txt
API_REFERENCE.md
```

## Variabili Obbligatorie in Produzione

In produzione impostare tutte le variabili dal pannello Hostinger e assicurarsi
che `NODE_ENV` sia valorizzato a `production`. L'applicazione non carica alcun
file `.env` quando `NODE_ENV=production`.

```txt
PORT=3000
NODE_ENV=production
BASE_URL=https://darkslategrey-worm-650755.hostingersite.com
SESSION_SECRET=<secret-sessione-web>
API_TOKEN=<token-segreto-api>
DB_HOST=localhost
DB_PORT=3306
DB_USER=<utente-mysql-hostinger>
DB_PASSWORD=<password-mysql-hostinger>
DB_NAME=<database-mysql-hostinger>
FIREBASE_API_KEY=<firebase-web-api-key>
FIREBASE_AUTH_DOMAIN=<firebase-auth-domain>
FIREBASE_PROJECT_ID=<firebase-project-id>
FIREBASE_STORAGE_BUCKET=<firebase-storage-bucket>
FIREBASE_MESSAGING_SENDER_ID=<firebase-messaging-sender-id>
FIREBASE_APP_ID=<firebase-web-app-id>
FIREBASE_MEASUREMENT_ID=<firebase-measurement-id>
UPLOAD_PATH=../storage/uploads/apks
ADMIN_EMAIL=<email-admin>
ADMIN_PASSWORD=<password-admin>
ADMIN_FIRST_NAME=<nome-admin>
ADMIN_LAST_NAME=<cognome-admin>
ADMIN_PHONE=<telefono-admin>
```

Se il frontend Vercel consuma queste API, deve usare lo stesso token del backend:

```txt
NEXT_PUBLIC_TICKETS_API_BASE_URL=https://darkslategrey-worm-650755.hostingersite.com
NEXT_PUBLIC_TICKETS_API_TOKEN=<token-segreto-api>
```

Tutte le rotte `/api` richiedono:

```txt
Authorization: Bearer <API_TOKEN>
```

oppure:

```txt
X-API-Token: <API_TOKEN>
```

Per i ticket, il backend espone anche:

```txt
GET /api/tickets/clients
GET /api/tickets
GET /api/tickets?clientId=client_123
GET /api/tickets/clients/{clientId}/tickets
GET /api/tickets/{id}
POST /api/tickets
POST /api/tickets/{id}/status
```

Le chiamate dal frontend Vercel possono essere fatte direttamente al backend via HTTP: il backend espone CORS per le rotte `/api`.

## Comandi

```bash
npm install
npm start
npm run init-db
npm run seed-admin
npm run test:api
```

Per testare le API di produzione:

```bash
BASE_URL="https://darkslategrey-worm-650755.hostingersite.com" API_TOKEN="<API_TOKEN>" npm run test:api
```
