OBIETTIVO

  L’app Android AgentService oggi aggiorna Firestore nel documento:

  clients/{clientId}/devices/{deviceId}

  con questi campi:

  - status
  - lastSeen
  - updatedAt

  Vogliamo spostare esclusivamente lo stato runtime del device su MySQL.

  Firestore deve continuare a gestire:

  - configurazione device;
  - pairing;
  - playlist;
  - zone;
  - wake schedule;
  - dati necessari al player realtime;
  - transazioni e operazioni di sicurezza.

  MySQL deve gestire:

  - stato online/offline/sleeping;
  - ultimo contatto;
  - stato heartbeat/player;
  - versione AgentService;
  - versione player;
  - tipo di rete;
  - dati runtime del dispositivo.

  Non spostare playlist, media o configurazioni player su MySQL.

  ==================================================
  1. ENDPOINT ANDROID PER L’AGGIORNAMENTO RUNTIME
  ==================================================

  Creare l’endpoint:

  POST https://backoffice.vydirect.eu/api/devices/runtime-status

  L’endpoint deve ricevere JSON.

  Payload minimo:

  {
    "deviceId": "string",
    "clientId": "string",
    "status": "online | offline | sleeping",
    "reportedAt": 1727170000000,
    "sequence": 123
  }

  Payload completo consigliato:

  {
    "deviceId": "device-123",
    "clientId": "client-456",
    "status": "online",
    "playerState": "PLAYING",
    "reportedAt": 1727170000000,
    "sequence": 123,
    "agentVersion": "1.4.0",
    "appVersion": "2.5.4",
    "networkTransport": "WIFI",
    "networkOnline": true,
    "heartbeatAgeMs": 3200,
    "watchdogAction": "DO_NOTHING",
    "wakeMode": "ACTIVE"
  }

  Campi obbligatori:

  - deviceId;
  - status;
  - reportedAt;
  - sequence.

  Il clientId può essere ricevuto per compatibilità, ma deve essere verificato
  server-side tramite il dispositivo autenticato. Non fidarsi del clientId
  inviato dal client.

  Valori ammessi per status:

  - online
  - offline
  - sleeping

  Valori ammessi per playerState:

  - BOOTING
  - PAIRING
  - PLAYING
  - SLEEPING
  - ERROR

  Valori ammessi per networkTransport:

  - WIFI
  - ETHERNET
  - CELLULAR
  - OTHER
  - NONE

  Valori ammessi per watchdogAction:

  - DO_NOTHING
  - RESTART_PLAYER
  - ENTER_SAFE_MODE

  Valori ammessi per wakeMode:

  - ACTIVE
  - STANDBY

  I campi opzionali non devono causare errore se assenti. L’endpoint deve
  rimanere compatibile anche con una prima versione del client Android che invia
  soltanto deviceId, clientId, status, reportedAt e sequence.

  Non accettare dal client come valore autorevole:

  - lastSeen;
  - updatedAt;
  - createdAt;
  - statusChangedAt;
  - serverTime.

  Questi valori devono essere generati dal server.

  ==================================================
  2. AUTENTICAZIONE
  ==================================================

  Non usare clientId e deviceId come autenticazione.

  Non inserire una API key globale statica dentro l’APK.

  Per la prima fase utilizzare questa strategia:

  1. AgentService invia un Firebase ID token nell’header:

     Authorization: Bearer <firebase-id-token>

  2. Node.js verifica il token tramite Firebase Admin SDK.

  3. Il backend verifica:

     - token valido;
     - token non scaduto;
     - uid coerente con deviceId;
     - device registrato;
     - device appartenente al clientId corretto;
     - dispositivo autorizzato a inviare lo stato runtime.

  4. Se una verifica fallisce, rispondere con 401 o 403.

  L’autenticazione Firebase deve essere utilizzata soltanto per validare
  l’identità del device. Lo stato runtime non deve più essere scritto in
  Firestore.

  Prevedere in futuro una migrazione verso un token device emesso dal
  backoffice, con claim:

  {
    "sub": "deviceId",
    "clientId": "clientId",
    "scope": "device:runtime:write",
    "iat": 1727170000,
    "exp": 1727173600
  }

  Non implementare ancora una API key condivisa da tutti i dispositivi.

  ==================================================
  3. TABELLA MYSQL
  ==================================================

  Creare una tabella denominata:

  device_runtime_status

  Schema consigliato:

  - id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
  - client_id VARCHAR(128) NOT NULL
  - device_id VARCHAR(128) NOT NULL
  - status VARCHAR(16) NOT NULL
  - player_state VARCHAR(32) NULL
  - agent_version VARCHAR(64) NULL
  - app_version VARCHAR(64) NULL
  - network_transport VARCHAR(16) NULL
  - network_online BOOLEAN NULL
  - heartbeat_age_ms BIGINT NULL
  - watchdog_action VARCHAR(32) NULL
  - wake_mode VARCHAR(16) NULL
  - last_reported_at BIGINT NULL
  - last_sequence BIGINT NULL
  - last_event_id VARCHAR(128) NULL
  - last_seen_at DATETIME(3) NOT NULL
  - status_changed_at DATETIME(3) NULL
  - created_at DATETIME(3) NOT NULL
  - updated_at DATETIME(3) NOT NULL

  Usare UTC per tutte le date.

  Creare gli indici:

  - UNIQUE(client_id, device_id)
  - INDEX(device_id)
  - INDEX(client_id)
  - INDEX(status)
  - INDEX(last_seen_at)

  Il record deve rappresentare soltanto l’ultimo stato conosciuto del device.

  Non creare una nuova riga per ogni heartbeat.

  ==================================================
  4. UPSERT E ORDINE DEGLI EVENTI
  ==================================================

  Usare INSERT ... ON DUPLICATE KEY UPDATE.

  Il backend deve impedire che un evento vecchio sovrascriva uno più recente.

  Regole:

  - se sequence è maggiore dell’ultima memorizzata, accettare l’evento;
  - se sequence è uguale, trattarlo come duplicato idempotente;
  - se sequence è minore, non sovrascrivere lo stato;
  - se sequence non è presente, usare reportedAt come fallback;
  - non aggiornare statusChangedAt se lo status non cambia;
  - aggiornare lastSeenAt soltanto per un evento accettato;
  - updatedAt deve essere sempre il timestamp server.

  Se un evento è vecchio ma già elaborato, rispondere comunque con successo
  idempotente e non generare errore applicativo.

  Il client Android deve poter ripetere la stessa richiesta senza creare dati
  duplicati.

  ==================================================
  5. RISPOSTA DELL’ENDPOINT POST
  ==================================================

  Risposta HTTP 200 per evento accettato:

  {
    "ok": true,
    "accepted": true,
    "duplicate": false,
    "stale": false,
    "deviceId": "device-123",
    "clientId": "client-456",
    "status": "online",
    "serverTime": "2026-09-24T10:30:00.123Z",
    "lastSeenAt": "2026-09-24T10:30:00.123Z"
  }

  Risposta per duplicato idempotente:

  HTTP 200

  {
    "ok": true,
    "accepted": false,
    "duplicate": true,
    "stale": false,
    "deviceId": "device-123",
    "serverTime": "2026-09-24T10:30:00.123Z"
  }

  Risposta per evento vecchio:

  HTTP 200

  {
    "ok": true,
    "accepted": false,
    "duplicate": false,
    "stale": true,
    "deviceId": "device-123",
    "serverTime": "2026-09-24T10:30:00.123Z"
  }

  Risposta di errore validazione:

  HTTP 400

  {
    "ok": false,
    "error": "VALIDATION_ERROR",
    "message": "Payload non valido",
    "fields": {
      "status": "Valore non ammesso"
    }
  }

  Risposte previste:

  - 400: payload non valido;
  - 401: token mancante, invalido o scaduto;
  - 403: device non autorizzato;
  - 404: device non registrato;
  - 409: conflitto di associazione client/device;
  - 429: rate limit superato;
  - 500: errore interno;
  - 503: database temporaneamente non disponibile.

  In caso di 429 aggiungere:

  Retry-After: 60

  ==================================================
  6. RATE LIMIT E PROTEZIONE
  ==================================================

  Applicare rate limit per device autenticato.

  Limiti consigliati:

  - massimo 2 richieste al minuto durante funzionamento normale;
  - massimo 6 richieste al minuto durante recovery;
  - massimo 20 richieste al minuto come limite assoluto di sicurezza.

  Il rate limit server è una protezione aggiuntiva. Il throttling principale
  deve comunque rimanere nell’AgentService.

  Non memorizzare una cronologia completa di tutti gli heartbeat.

  Se serve una cronologia diagnostica, creare una tabella separata e registrare
  soltanto:

  - cambio di stato;
  - ingresso in recovery;
  - uscita da recovery;
  - errore di autenticazione;
  - errore di rete;
  - riavvio del player.

  ==================================================
  7. ENDPOINT PER LA WEBAPP NEXT.JS
  ==================================================

  Creare un endpoint per il singolo device:

  GET /api/devices/:deviceId/runtime-status

  Risposta:

  {
    "ok": true,
    "device": {
      "deviceId": "device-123",
      "clientId": "client-456",
      "status": "online",
      "playerState": "PLAYING",
      "agentVersion": "1.4.0",
      "appVersion": "2.5.4",
      "networkTransport": "WIFI",
      "networkOnline": true,
      "lastSeenAt": "2026-09-24T10:30:00.123Z",
      "statusChangedAt": "2026-09-24T09:00:00.123Z",
      "updatedAt": "2026-09-24T10:30:00.123Z"
    }
  }

  Creare anche un endpoint aggregato per la dashboard:

  GET /api/clients/:clientId/devices/runtime-status

  Risposta:

  {
    "ok": true,
    "devices": [
      {
        "deviceId": "device-123",
        "status": "online",
        "playerState": "PLAYING",
        "lastSeenAt": "2026-09-24T10:30:00.123Z"
      }
    ],
    "summary": {
      "total": 10,
      "online": 7,
      "offline": 2,
      "sleeping": 1
    }
  }

  Il browser non deve collegarsi direttamente a MySQL.

  La sequenza deve essere:

  Browser Next.js
      -> API Next.js/backoffice
          -> MySQL

  L’autorizzazione degli utenti web deve verificare che l’utente possa
  visualizzare il clientId richiesto.

  ==================================================
  8. REALTIME DELLA DASHBOARD
  ==================================================

  Per la prima implementazione è sufficiente un polling della dashboard ogni
  20-30 secondi utilizzando l’endpoint aggregato.

  Non creare una query MySQL per ogni device se la dashboard può recuperare tutti
  gli stati del client con una sola richiesta.

  In futuro è possibile aggiungere:

  - WebSocket;
  - Server-Sent Events;
  - cache server-side;
  - Redis pub/sub.

  Quando arriva un nuovo aggiornamento runtime, il backoffice potrà pubblicare un
  evento WebSocket:

  device.runtime.updated

  Payload evento:

  {
    "deviceId": "device-123",
    "clientId": "client-456",
    "status": "online",
    "playerState": "PLAYING",
    "lastSeenAt": "2026-09-24T10:30:00.123Z"
  }

  Il WebSocket non deve essere obbligatorio per la prima release.

  ==================================================
  9. DATI DA NON SPOSTARE SU MYSQL
  ==================================================

  Non spostare in MySQL:

  - playlist;
  - media;
  - template;
  - zone;
  - configurazione player;
  - pairing;
  - token player;
  - wake schedule, salvo una successiva migrazione separata;
  - dati necessari al listener realtime del player.

  Il player Android/WebView deve continuare a ricevere configurazione e playlist
  dal sistema attuale.

  ==================================================
  10. MIGRAZIONE DA FIRESTORE
  ==================================================

  Implementare una migrazione progressiva.

  Fase 1:

  - creare tabella MySQL;
  - creare endpoint POST;
  - creare endpoint GET;
  - implementare autenticazione;
  - aggiungere log e metriche;
  - non modificare ancora Firestore.

  Fase 2:

  - modificare AgentService con trasporto configurabile;
  - testare alcuni device;
  - inviare lo stato a MySQL;
  - mantenere temporaneamente un fallback Firestore solo per emergenza.

  Fase 3:

  - modificare Next.js per leggere MySQL;
  - usare Firestore come fallback temporaneo solo se MySQL non risponde;
  - verificare che dashboard, conteggi e dettaglio device siano corretti.

  Fase 4:

  - disabilitare completamente la scrittura di status su Firestore;
  - verificare che Firestore non riceva più aggiornamenti heartbeat;
  - rimuovere il vecchio codice RemoteDeviceStatusReporter Firebase;
  - mantenere Firestore solo per configurazione e realtime funzionale.

  Non mantenere il doppio write in produzione in modo permanente.

  ==================================================
  11. LOG E MONITORAGGIO
  ==================================================

  Registrare nel backoffice:

  - deviceId;
  - clientId;
  - status ricevuto;
  - risultato validazione;
  - evento accettato/duplicato/stale;
  - durata query MySQL;
  - codice risposta;
  - motivo di eventuale rifiuto;
  - timestamp server;
  - identificativo richiesta/correlationId.

  Non registrare token Firebase o credenziali nei log.

  Aggiungere metriche:

  - runtime_status_requests_total;
  - runtime_status_accepted_total;
  - runtime_status_duplicate_total;
  - runtime_status_stale_total;
  - runtime_status_auth_failed_total;
  - runtime_status_db_error_total;
  - runtime_status_latency_ms.

  ==================================================
  12. CRITERI DI ACCETTAZIONE
  ==================================================

  La modifica è accettata solo se:

  1. Il device può aggiornare il proprio stato tramite HTTPS.
  2. Un device non può aggiornare lo stato di un altro device.
  3. Lo stesso heartbeat ripetuto non crea righe duplicate.
  4. Un evento vecchio non sovrascrive uno più recente.
  5. Il server usa il proprio timestamp per lastSeenAt.
  6. La dashboard visualizza online, offline e sleeping correttamente.
  7. Il player continua a ricevere playlist e configurazione realtime.
  8. Wake schedule e standby continuano a funzionare.
  9. Pairing e autenticazione player non cambiano.
  10. Un errore MySQL non blocca AgentService.
  11. Un errore temporaneo di rete viene gestito con retry.
  12. Le richieste Firebase Firestore di heartbeat vengono eliminate.
  13. Non vengono aggiunte chiamate Firebase Storage.
  14. Il database mantiene una sola riga per ogni coppia clientId/deviceId.
  15. I token non vengono mai scritti nei log.
  16. Gli endpoint hanno test automatici di autenticazione, validazione,
      idempotenza, evento stale, rate limit e autorizzazione tenant.

  ==================================================
  13. RISULTATO ATTESO
  ==================================================

  Il flusso finale deve essere:

  AgentService Android
      -> POST runtime-status
          -> Node.js/Express
              -> autenticazione device
              -> validazione tenant
              -> UPSERT MySQL

  Next.js Dashboard
      -> GET runtime-status
          -> Node.js/Express
              -> MySQL

  Firestore resta utilizzato soltanto per i dati funzionali al player e al
  sistema di pairing/configurazione.

  La decisione più importante è questa: lastSeenAt deve essere generato dal server, mentre reportedAt e sequence arrivano dal device solo per gestire l’ordine degli eventi.

  Inoltre, nella prima fase manterrei Firebase soltanto per autenticare il device, eliminando però completamente la scrittura Firestore dello stato runtime. Questo riduce subito le letture/scritture senza introdurre una
  API key statica dentro gli APK.
