# Piano di rilascio StregaControl

Verifica in sola lettura del 15 dicembre 2026. Nessuna modifica applicata al database o al deployment di produzione.

## Stato osservato

Il progetto Supabase Notte Delle Streghe ha il riferimento ppfwesltxfeblmolsydt, corrispondente al dominio configurato in vercel.json. Il database contiene 2 basi cartografiche, 1 edizione, 3 zone, 8 POI, 0 elementi e 0 righe di storico. Esiste 1 amministratore confermato. I conteggi fotografano il momento della verifica.

La cronologia Supabase delle migrazioni risulta vuota. Lo schema applicativo e gia presente e le parti principali della 0005 sono state configurate manualmente. Sono presenti members, has_role, RLS e i vincoli non convalidati sulle coordinate e quantita. Non sono presenti le funzioni amministrative nuove, lo storico tramite trigger o i campi organizzativi.

I controlli sulle coordinate, quantita, riferimenti alle zone e lunghezza dei testi non hanno rilevato violazioni nei dati attuali. I ruoli anon non hanno privilegi sulle sei tabelle applicative. Gli utenti autenticati non hanno accesso diretto alla tabella privata dei membri. I collaboratori possono ancora modificare elementi senza assegnazione secondo la policy attuale. Lo storico e leggibile da tutti i membri e non ha ancora i trigger previsti dalla nuova versione.

## Ordine proposto

1. Eseguire un backup logico protetto e verificarne la leggibilita e il ripristino in un ambiente isolato. Includere schema e dati applicativi, stregacontrol_private, Auth e informazioni necessarie al ripristino. Il dump predefinito della CLI non include tutti gli schemi. Conservare il backup fuori da Git. Verificare anche la strategia di ripristino Auth e gli eventuali oggetti Storage.
2. Riprodurre lo schema effettivo in un database locale con dati sintetici e provare il percorso di aggiornamento. Il workflow attuale verifica una installazione nuova, non questa specifica situazione di produzione.
3. Preparare una riconciliazione verificata della 0005. Non rieseguire la 0005 originale, che richiede il bootstrap e ricrea vincoli e policy gia presenti. Confrontare definizioni e privilegi prima di registrare lo stato equivalente nella cronologia. Non segnare migrazioni come applicate senza verifica.
4. Non rieseguire 0001-0004. In particolare 0002-0004 contengono dati iniziali e modifiche alla cartografia. Conservare gli identificativi e le coordinate esistenti.
5. Dopo backup verificato e autorizzazione esplicita, applicare in ordine 0006, 0007, 0008, 0009, 0010, 0011, 0012, 0013 una volta sola. Verificare prima le eventuali differenze di schema e la cronologia. Le modifiche ai vincoli richiedono lock. Concordare una finestra di manutenzione e un piano di recupero per ogni transazione.
6. Verificare i vincoli NOT VALID su dati esistenti prima della loro eventuale convalida separata. Provare RLS, revoca, ultimo amministratore, storico e conflitti con account di test nell'ambiente isolato.
7. Configurare Vercel per la sola produzione con APP_URL e SUPABASE_SERVICE_ROLE_KEY esclusivamente lato server. L'endpoint usa come fallback le variabili VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY gia presenti. Verificare il dominio esatto e i redirect Auth. Non esporre la chiave privilegiata e non inserirla nel repository.
8. Verificare configurazione Auth, registrazione pubblica, conferma email, limiti e invio SMTP. La protezione integrata contro password compromesse richiede un piano compatibile. MFA amministrativa non e imposta dal codice attuale.
9. Dopo autorizzazione separata al rilascio, integrare il ramo su main e verificare il deployment Vercel. Testare login, accesso admin, mappa, salvataggi, inviti e recupero password. Tenere pronto il rollback del frontend e un piano di recupero database compatibile con le migrazioni gia applicate.

## Limiti da risolvere

- La duplicazione delle edizioni nella 0009 copia i campi originari, ma non include i campi aggiunti successivamente come stato, responsabile e orari POI. Definire la semantica desiderata e testarla prima del rilascio.
- Le variabili server per gli inviti non risultano configurate su Vercel. Non sono stati verificati invii reali o impostazioni Auth.
- Il controllo security segnala protezione password compromesse disattivata. Il piano Free non include questa funzione.
- Non e stato acquisito o verificato un backup di produzione durante questa analisi.

## Backup locale preparato

Lo script scripts/backup-production.ps1 richiede i client PostgreSQL 17 o successivi (pg_dump e pg_restore). Eseguire come utente Windows che custodira il backup. Recuperare host, porta e utente dalla sezione Connect / Session pooler del progetto corretto. Digitare la password del database solo nel prompt nascosto dello script.

Lo script legge gli schemi public e stregacontrol_private e i dati dello schema auth. Gli archivi cifrati con Windows DPAPI vengono salvati in LOCALAPPDATA\StregaControlBackups. Non inserirli in Git. La cifratura e legata all'utente Windows e al dispositivo, quindi predisporre anche una copia recuperabile indipendentemente dal profilo Windows. La verifica con pg_restore --list controlla il catalogo degli archivi, il ripristino in un ambiente isolato resta da eseguire. Configurazioni Auth, eventuali file Storage e altri schemi richiedono un piano di backup separato.

Comando da PowerShell nella cartella del repository

    .\scripts\backup-production.ps1

Se i client si trovano altrove, passare -PgBin con la cartella bin corretta. Nessuna migrazione viene eseguita dallo script.

## Esito aggiornato del rilascio database

Il 15 dicembre 2026 la 0005 è stata riconciliata e le migrazioni 0006–0013 sono state applicate alla produzione dopo prova locale sul backup. Supabase ha assegnato versioni temporali proprie. Una correzione successiva ha ripristinato il carattere accentato nelle notifiche. Le query di verifica hanno confermato 2 mappe, 1 edizione, 3 zone, 8 POI e 1 admin. Le tabelle pubbliche hanno RLS attiva e nessun accesso diretto anonimo.

Il ripristino locale ha usato riferimenti Auth di supporto e privilegi ricostruiti. Restano da verificare il ripristino completo Auth, la configurazione server Vercel, gli inviti e il frontend in produzione. Le sezioni precedenti descrivono la situazione prima del rilascio database.
