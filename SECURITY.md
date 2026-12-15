# Sicurezza StregaControl

## Stato e confini

Le modifiche sono preparate nel repository locale. Lo stato effettivo del database remoto, dei redirect Auth, delle impostazioni Vercel e delle policy in produzione non è stato verificato in questa sessione. Nessuna pubblicazione o migrazione remota è stata eseguita.

## Modello di accesso

| Ruolo | Accesso previsto |
| --- | --- |
| viewer | Lettura di edizioni, mappa, inventario, POI, checklist e commenti |
| collaborator | Lettura, creazione di elementi assegnati a sé, modifica/eliminazione dei propri elementi, completamento delle proprie attività, commenti |
| organizer | Gestione delle risorse organizzative, edizioni, assegnazioni, storico ed esportazioni |
| admin | Permessi organizer e gestione dei membri |

I ruoli provengono da stregacontrol_private.members. Le RPC amministrative verificano il ruolo corrente sul database e serializzano le modifiche con un advisory lock. Le policy RLS controllano l'appartenenza a ogni richiesta. La rimozione dell'ultimo admin tramite RPC è vietata. Un operatore con privilegi diretti sul database o su Supabase Auth può comunque alterare lo stato e deve seguire una procedura di recupero.

Le funzioni SECURITY DEFINER hanno search_path vuoto e privilegi di esecuzione limitati. L'elenco completo di auth.users non è esposto. Le email dei membri sono disponibili agli admin nella gestione utenti e agli organizer/admin per le assegnazioni.

## Inviti e sessioni

L'endpoint /api/invite verifica il token con Supabase Auth e il ruolo admin tramite RPC prima di usare l'API amministrativa. Il database ricontrolla il ruolo quando registra l'invito. L'invito non concede accesso fino all'attivazione esplicita da parte dell'admin dopo la conferma dell'email. Un invio riuscito con registrazione fallita viene segnalato all'operatore.

Variabili pubbliche del frontend

- VITE_SUPABASE_URL
- VITE_SUPABASE_ANON_KEY

Variabili esclusivamente server per Vercel

- SUPABASE_URL
- SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY
- APP_URL, origine HTTPS attendibile dell'applicazione

La chiave privilegiata non deve avere prefisso VITE_. Configurare separatamente sviluppo, anteprima e produzione. Vite da solo non esegue le funzioni Vercel. Configurare in Supabase i redirect esatti dell'ambiente per /reset-password e l'URL del sito. Le email dipendono dalla configurazione Auth/SMTP.

La sessione Supabase è persistita dal browser. Su dispositivi condivisi usare Esci e bloccare il dispositivo. Verificare le impostazioni di registrazione pubblica, conferma email, password compromesse e rate limiting nel dashboard Auth. Disabilitare la registrazione pubblica se gli account vengono invitati dall'organizzazione.

MFA per gli admin è raccomandata. L'enforcement applicativo e RLS di aal2 richiede un flusso di enrollment e verifica ancora da implementare. Abilitare MFA sugli account amministrativi di Supabase, Vercel e GitHub.

## Integrità e storico

Le migrazioni aggiungono vincoli senza cancellare dati. I vincoli NOT VALID proteggono le nuove scritture e richiedono la verifica dei dati preesistenti prima della convalida. Gli aggiornamenti e le eliminazioni dal client confrontano updated_at e verificano la riga restituita. Le richieste dirette che omettono il confronto non ricevono automaticamente la stessa protezione.

Lo storico è generato da trigger, con snapshot prima/dopo. Le scritture dirette da client sullo storico sono vietate. Gli snapshot possono contenere note, quindi la lettura è riservata ad admin e organizer. Le operazioni privilegiate fuori dalle RPC possono modificare lo storico e devono essere controllate separatamente.

## Privacy e conservazione

Raccogliere solo dati necessari. Evitare informazioni sensibili nelle note e nei commenti. Le esportazioni sono mostrate ad admin e organizer. Gli utenti che leggono dati possono comunque copiarli dalla propria sessione. Concordare con l'organizzazione tempi di conservazione per account, commenti, notifiche, esportazioni e snapshot. Non è attiva una cancellazione automatica. Definire informativa e responsabilità di accesso prima dell'uso operativo.

## Procedura per ambiente di test

1. Creare un progetto Supabase isolato con dati sintetici. Verificare lo stato delle migrazioni già applicate e fare un backup prima di interventi su dati esistenti.
2. Applicare le migrazioni mancanti in ordine. La 0005 richiede, nella stessa transazione, un UUID di un account admin confermato. Subito dopo il suo BEGIN impostare stregacontrol.admin_user_id con set_config e valore verificato. Non riapplicare migrazioni già eseguite.
3. Controllare i vincoli NOT VALID e i riferimenti tra zone ed edizioni. Correggere eventuali anomalie con una migrazione separata e convalidare i vincoli dopo la verifica.
4. Eseguire npm ci, npm test, npm run build e npm audit con accesso alla registry. Esaminare i risultati prima del deployment.
5. Sul solo database di test, impostare esplicitamente stregacontrol.allow_test_fixtures a yes nella sessione SQL ed eseguire supabase/tests/access.sql. Lo script usa fixture sintetiche in una transazione con rollback. Verificare anche organizer, inviti, duplicazione e concorrenza con due sessioni di prova.
6. Verificare login, recupero, inviti scaduti/duplicati, logout e revoca. Controllare header CSP e redirect in anteprima Vercel. Il dominio Supabase autorizzato nel CSP va adattato all'ambiente di test.
7. Provare pan, zoom, salvataggi, esportazioni, tastiera e iPhone. Solo dopo l'accettazione richiedere autorizzazione esplicita per la produzione.

## Backup e ripristino

Verificare le opzioni di backup disponibili nel piano Supabase e predisporre un backup prima delle migrazioni. Provare il ripristino in un progetto separato, includendo schema, dati e procedure Auth compatibili con il backup disponibile. Conservare il backup con accesso limitato. Le migrazioni aggiungono dati e vincoli, ma alcune modifiche ai privilegi e ai trigger richiedono un piano di rollback specifico. Non eseguire rollback distruttivi senza verifica.

## Verifica isolata con GitHub Actions

Il workflow StregaControl CI usa un database Supabase locale sul runner Linux effimero. Non richiede chiavi o collegamenti al progetto di produzione. Lo script crea un amministratore sintetico per la migrazione 0005 e lo rimuove prima dei test RLS. Le fixture dei test vengono eseguite in una transazione con rollback. Le migrazioni iniziali includono la cartografia gia presente nel repository.

Il ramo ci/stregacontrol-check e escluso dai deployment automatici Vercel tramite vercel.json. Verificare che non sia configurato come ramo di produzione e che non esistano automazioni esterne che forzino deployment. Il workflow non e ancora stato eseguito. I test SQL coprono solo una parte degli scenari di accettazione.

## Verifica produzione del 15 dicembre 2026

Le migrazioni 0006–0013 sono state applicate dopo prova locale su una copia del backup e riconciliazione della 0005. I conteggi dopo l'intervento erano 2 mappe, 1 edizione, 3 zone, 8 POI e 0 elementi. L'admin esistente è rimasto presente. Le tabelle pubbliche avevano RLS attiva e nessun privilegio diretto per anon. La tabella privata dei membri non era accessibile direttamente ad authenticated.

Il controllo Supabase segnala le RPC SECURITY DEFINER invocabili da authenticated. Sono intenzionalmente protette da controlli del ruolo nel database o restituiscono il ruolo del solo chiamante. La protezione password compromesse risulta disattivata. MFA amministrativa non è imposta. Il collaudo completo Auth, inviti e privilegi tramite sessioni reali resta da svolgere.

## Profili e inviti

La migrazione 0014 conserva le basi e le edizioni esistenti. I nickname sono gestiti tramite RPC per il solo utente corrente e sono univoci senza distinzione di maiuscole. Gli inviti vengono attivati solo dal destinatario autenticato con email confermata e ruolo registrato dall'amministratore, entro sette giorni. Le modifiche dei permessi restano serializzate e registrate. L'archivio delle edizioni richiede admin o organizer ed è reversibile. Il test CI usa solo utenti sintetici.

## Catalogo materiali e operazioni sulle quantità

La migrazione 0015 aggiunge la geometria dei passacavi senza modificare le coordinate esistenti. Le RPC di divisione e unione operano con i privilegi del chiamante e rispettano RLS. I record vengono bloccati durante l'operazione e il timestamp atteso protegge dai conflitti. L'unione richiede metadati compatibili e rifiuta l'eliminazione di gruppi con commenti. I test su database isolato e una verifica del backup sono necessari prima del rilascio.

## Ripristino amministrativo delle password

La migrazione 0016 blocca l'accesso applicativo durante il ripristino e verifica l'istante di creazione della sessione. Le API server generano credenziali casuali temporanee e usano RPC riservate a service_role. Il cambio è obbligatorio per accedere ai dati. Le password non vengono registrate nello storico. Verificare su ambiente isolato prima del rilascio.

## Collaudo di usabilità

Il collaudo nel browser ha utilizzato la sessione amministrativa esistente e l'edizione di prova. Non sono stati modificati ruoli, credenziali, policy o dati della manifestazione. I controlli di autorizzazione per tutti i ruoli richiedono sessioni di prova dedicate. Le modifiche di presentazione non sostituiscono le verifiche RLS.

## Sopralluogo

La vista dedicata riutilizza le operazioni esistenti sugli elementi e i controlli RLS. L'azione rapida rispetta i permessi mostrati dalla UI e usa l'aggiornamento condizionato dal timestamp. Il banco locale simula i ruoli e non verifica l'autorizzazione sul database. Nessun dato di posizione del dispositivo viene richiesto dalla vista sopralluogo. Non è prevista la sincronizzazione offline.
