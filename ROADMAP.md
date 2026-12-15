# StregaControl — stato di sviluppo

Revisione locale del 15 dicembre 2026. Le voci «implementato» indicano codice preparato. L'accettazione richiede i test indicati in SECURITY.md su un ambiente isolato. Nessuna migrazione o pubblicazione è stata eseguita durante questa sessione.

## Fasi

| Fase | Stato locale | Verifiche ancora necessarie |
| --- | --- | --- |
| A · Sicurezza | Revisione, controllo ruolo, recupero password e vincoli predisposti | RLS effettiva, Auth, CSP, audit npm |
| B · Utenti | RPC, pagina admin, inviti server e storico predisposti | Inviti reali di prova, concorrenza, revoca e MFA |
| C · Affidabilità | Aggiornamenti condizionati, audit DB e duplicazione predisposti | Migrazioni, conflitti tra due sessioni e ripristino |
| D · Interfaccia | Tema, navigazione, login e dashboard predisposti | Browser desktop e iPhone |
| E · Inventario ed edizioni | Tabelle, filtri, CSV e duplicazione atomica predisposti | Dati reali di prova, confronti e copia |
| F · Organizzazione | Stati, responsabili, checklist e POI predisposti | Permessi e salvataggi su database |
| G · Esportazioni e collaborazione | Stampa PDF dal browser, CSV, commenti, notifiche e controllo periodico modifiche predisposti | Stampa, aggiornamenti tra sessioni e notifiche |
| H · Rifinitura | Focus, movimento ridotto, marker e controlli mappa predisposti | Accessibilità, touch, fullscreen e raggruppamento su dispositivi |

## Checklist di accettazione

- [ ] Anonimo e account senza ruolo non leggono dati.
- [ ] Viewer legge senza modificare.
- [ ] Collaboratore modifica solo elementi assegnati e completa solo le proprie attività.
- [ ] Organizzatore gestisce edizioni e risorse organizzative.
- [ ] Admin gestisce membri, non-admin respinto dalle RPC.
- [ ] Ultimo admin protetto e modifiche concorrenti serializzate.
- [ ] Revoca efficace alle richieste successive.
- [ ] Conflitti rilevati con due sessioni.
- [ ] Coordinate, quantità e riferimenti tra edizioni validati.
- [ ] Mappa invariata, pan, zoom, gruppi e navigazione funzionanti.
- [ ] SVG non consentiti filtrati.
- [ ] Esportazioni e storico accessibili ai ruoli previsti.
- [ ] Operazioni amministrative e modifiche registrate.
- [ ] Login, recupero, inviti e navigazione desktop/mobile verificati.
- [ ] Build TypeScript/Vite, test SQL e audit dipendenze completati.

## Limiti aperti

- Build completa bloccata dall'installazione locale incompleta di node_modules e dall'assenza di accesso alla registry. Eseguire npm ci in un ambiente con rete, poi npm run build e npm test.
- Nessun PostgreSQL/Supabase di test disponibile in questa sessione. Le migrazioni e i test SQL sono da eseguire su un ambiente isolato.
- Gli inviti richiedono configurazione server Vercel, redirect autorizzati e invio email funzionante. L'accesso viene attivato dall'admin dopo la conferma dell'account.
- Gli inviti scaduti possono essere revocati nella pagina membri. La gestione del collegamento scaduto e l'eventuale reinvito dell'account Auth già esistente richiedono verifica nel dashboard Supabase.
- MFA amministrativa valutata ma non imposta. Mancano ancora verifica delle impostazioni Auth e una procedura TOTP con enforcement lato database.
- Gli aggiornamenti della mappa sono segnalati tramite controllo periodico ogni 30 secondi e ricarica esplicita. Commenti e notifiche usano lo stesso intervallo. Non è configurata una sottoscrizione Realtime.
- I modelli riutilizzabili sono disponibili tramite duplicazione di edizioni ed elementi. Il confronto con un piano iniziale è predisposto. Una libreria separata di modelli resta da realizzare.
- La stampa PDF usa la finestra di stampa del browser. Verificare qualità e impaginazione su iPhone e desktop.
- Ripristino automatico dallo storico e conservazione automatica dei log restano da definire.

## Fuori ambito

Calendario organizzativo, allegati e funzionalità AI.

## Verifiche locali del 15 dicembre 2026

- npm test: 3 test CSV superati con Node 24.
- Analisi sintattica TypeScript: 41 file, nessun errore sintattico.
- node --check api/invite.js e git diff --check riusciti.
- npm run build e npm run lint non riusciti per moduli mancanti.
- npm ci --offline non riuscito per pacchetti assenti dalla cache. npm audit non riuscito per DNS della registry.
- Test SQL e verifiche browser non eseguiti.

## GitHub Actions — preparazione del 15 dicembre 2026

- [x] Preparato workflow per build, lint, test, audit e verifica SQL su Supabase locale al runner.
- [x] TypeScript, lint e tre test CSV verificati su Windows.
- [ ] Eseguire il workflow sul ramo ci/stregacontrol-check e verificare gli esiti.
- [ ] Verificare su ambiente isolato login, inviti, autorizzazioni e concorrenza prima della pubblicazione.
- [ ] Ottenere autorizzazione esplicita per il rilascio in produzione.

## Aggiornamento database del 15 dicembre 2026

- [x] Backup cifrato locale e prova di ripristino applicativo con riferimenti Auth di supporto.
- [x] Prova locale 0006–0013 sul backup, verifica cartografia e ruoli.
- [x] Riconciliazione 0005 e applicazione autorizzata 0006–0013 in produzione.
- [x] Verifica RLS, privilegi anon e conteggi dopo le migrazioni.
- [ ] Configurazione Vercel, pubblicazione frontend e collaudo con sessioni reali.

Le note precedenti sono storiche. Il ripristino Auth completo e il collaudo degli inviti restano da verificare.

## Aggiornamento interfaccia e gestione

- Implementati selezione POI su mappa, esportazione numerata, storico leggibile e catalogo di inserimento ricercabile.
- Implementati nickname, attivazione inviti confermati e archivio reversibile delle edizioni.
- Le basi storiche restano disponibili. Le nuove edizioni utilizzano la base Polverigi corrente.
- Revisione delle tipologie del catalogo rinviata alla definizione con l'organizzazione.

## Catalogo materiali

Piano e checklist in [Catalogo materiali](CATALOGO_MATERIALI_PIANO.md). Implementazione in collaudo su ramo isolato. Migrazione 0015 da verificare prima del rilascio.

## Edizioni e password

[Correzioni edizioni e password](CORREZIONI_EDIZIONI_PASSWORD.md) raccoglie la procedura e lo stato del collaudo.

## Collaudo di usabilità senza GPS

- [x] Percorsi principali verificati nel browser integrato con account amministratore e edizione di collaudo.
- [x] Evidenziata la vista selezionata sulla mappa e resa più ampia l'area dei comandi su mobile.
- [x] Inventario adattato a schede su schermi stretti, con conteggio dei risultati e azzeramento filtri.
- [x] Build TypeScript/Vite, lint e test automatici eseguiti.
- [ ] Verificare visivamente le correzioni su dispositivi mobili reali.
- [ ] Collaudare con sessioni di tutti i ruoli e con un salvataggio nell'edizione di prova.
- [ ] Calibrazione GPS sul posto a Polverigi, fuori da questo collaudo.

## Modalità sopralluogo

- [x] Vista dedicata con selezione zona, elenco filtrabile, avanzamento e scheda rapida.
- [x] Inserimento tramite catalogo e aggiornamento dello stato con i permessi esistenti.
- [x] Banco UI locale con dati sintetici e simulazione di ruoli ed errori.
- [ ] Verifica con sessioni reali di prova, conflitti e rete sul posto.
- [ ] Verifica su iPhone fisico.
- [ ] Pubblicazione in produzione previa autorizzazione.

Dettagli in [SOPRALLUOGO.md](SOPRALLUOGO.md).
