# Modalità sopralluogo

## Scopo

La modalità è pensata per chi si trova sul posto e deve consultare materiali, controllare quantità e note, aggiornare lo stato e registrare nuove posizioni. Si apre dalla dashboard, dalla mappa o dal menu principale. Usa l'edizione selezionata nell'applicazione.

## Percorso operativo

1. Scegli una zona oppure lascia Tutta la festa. La mappa si inquadra sulla zona scelta e mostra i relativi materiali.
2. Tocca un simbolo o apri Materiali. Nell'elenco puoi cercare per nome o tipo e filtrare per categoria e stato. Il contatore di avanzamento considera le schede della zona, escludendo quelle annullate.
3. La scheda rapida mostra zona, quantità, stato e note. Chi può modificare la scheda può segnare come pronto. Apri la scheda completa per gli altri campi e le operazioni disponibili al tuo ruolo.
4. Per inserire un materiale scegli Aggiungi, seleziona il tipo, tocca la mappa e conferma zona e quantità. Per i passacavi scegli inizio e fine.
5. Leggi l'esito del salvataggio. Se fallisce, verifica la connessione e ricarica i materiali per controllare eventuali modifiche concorrenti.
6. Esci dal sopralluogo per tornare alla mappa ordinaria.

## Scelte tecniche

- Mappa, catalogo, geometrie, aggiornamenti condizionati da updated_at e storico sono condivisi con la vista ordinaria.
- Gli amministratori e gli organizzatori possono modificare secondo le policy esistenti. I collaboratori possono aggiornare le proprie schede assegnate. I viewer hanno accesso in lettura. Le policy RLS restano il controllo autorevole.
- La vista rapida disabilita lo spostamento tramite trascinamento per ridurre modifiche involontarie. Per riposizionare usa la mappa ordinaria.
- Il sopralluogo non avvia la geolocalizzazione. La calibrazione GPS resta separata e richiede una verifica sul posto.
- Il browser segnala quando rileva l'assenza di connessione. Non è prevista una coda di salvataggio offline. La disponibilità indicata dal browser non garantisce che il server sia raggiungibile.
- Nessuna migrazione o modifica alle coordinate esistenti è necessaria.

## Verifiche

I test automatici coprono filtri, conteggi e disponibilità dell'azione rapida. Il banco UI usa soltanto dati sintetici in memoria e un database simulato. Avviarlo dalla radice con `node node_modules/vite/bin/vite.js --config tests/ui/vite.config.ts` e aprire `http://127.0.0.1:5174/tests/ui/survey.html`.

Il banco permette di scegliere un ruolo e simulare un errore al salvataggio. Non verifica le policy RLS o il comportamento del server reale. Prima dell'uso operativo restano da collaudare salvataggi e conflitti con sessioni di prova autorizzate e da verificare la resa su iPhone fisico con la connessione disponibile sul posto.
