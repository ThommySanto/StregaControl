# StregaControl — Piano del catalogo materiali

Ultimo aggiornamento 15 dicembre 2026

Documento di riferimento per il prossimo ciclo di sviluppo. Le decisioni concordate descrivono il comportamento desiderato. Le caselle indicano lavoro ancora da verificare o realizzare, anche quando esistono funzioni simili nel progetto.

## Obiettivi e vincoli

- Mantenere la mappa leggibile anche con molti elementi e su smartphone.
- Conservare cartografia, identificativi, coordinate e storico esistenti.
- Il service gestisce il materiale tecnico di audio ed elettrico. Il catalogo serve a indicare cosa occorre e dove.
- Evitare modifiche in produzione senza autorizzazione esplicita e verifiche su ambiente isolato.
- Conservare compatibilità con inventario, esportazioni, permessi e storico.

## Catalogo concordato

| Categoria | Materiale | Indicazioni |
|---|---|---|
| Audio | Cassa | Un solo tipo. Nessun campo per dimensione, marca, modello o potenza. |
| Luci | Faretto piccolo | Tipo distinto. |
| Luci | Faretto grande | Tipo distinto. |
| Luci | Barra LED | Tipo distinto. |
| Luci | Smart Bat | Faretto a batteria, tipo distinto. |
| Luci | Macchina del fumo | Tipo distinto. |
| Luci | Testa mobile piccola | Tipo distinto. |
| Elettrico | Passacavi | Rappresentazione proposta con segmento sulla mappa. |
| Allestimento | Gazebo, tavoli, sedie, transenne, palchi o pedane, banchetti, segnaletica | Elenco proposto da confermare nel dettaglio. |

## Posizioni e quantità

- Una cassa in ciascuna di quattro posizioni corrisponde a quattro elementi indipendenti.
- Più pezzi identici nello stesso punto possono essere salvati con quantità maggiore di uno. Il marker mostra un badge ×N.
- Il raggruppamento visivo di posizioni vicine dipende dallo zoom. Deve avere un simbolo diverso dal badge ×N e non deve cambiare le coordinate.
- Toccando un gruppo si apre un elenco selezionabile. Gli elementi sovrapposti restano accessibili anche al massimo zoom.
- Dividi gruppo permette di spostare parte della quantità in una nuova posizione. Il totale deve rimanere invariato.
- Unisci elementi compatibili richiede la scelta della posizione finale e conserva la quantità totale.

## Interfaccia e passacavi

- Icone vettoriali coerenti, nomi visibili alla selezione o al passaggio del puntatore.
- Proposta di stile da validare con una prova visiva. Marker scuri con accento del colore di categoria.
- Proposta per l'inserimento rapido. Scheda compatta con quantità e Salva, con dettagli facoltativi per stato, responsabile e note.
- Per i passacavi scegliere inizio e fine sulla mappa, mostrare l'anteprima e chiedere conferma. Usare una linea discreta e riconoscibile.
- Lunghezza dichiarata facoltativa. Non ricavare metri dalle coordinate senza una scala verificata.
- Per l'allestimento prevedere un livello filtrabile. Valutare sia marker separati sia tavoli e sedie associati a una postazione, con conteggi visibili in inventario.

## Piano di lavoro

- [x] Verificare catalogo, vincoli SQL, icone, filtri e tipi già presenti.
- [x] Definire la compatibilità dei tipi precedenti senza cancellare o reinterpretare elementi esistenti.
- [x] Preparare il catalogo aggiornato e le icone vettoriali.
- [x] Implementare badge di quantità e raggruppamento visivo distinti.
- [x] Implementare inserimento compatto e salvataggio ripetuto.
- [x] Implementare divisione e unione atomiche con controllo dei permessi, dei conflitti e del totale.
- [x] Implementare i passacavi come segmenti con modifica della posizione.
- [ ] Confermare il trattamento delle postazioni di allestimento e dei conteggi associati.
- [x] Aggiornare inventario, ricerca, filtri, storico ed esportazioni.
- [x] Verificare migrazioni, permessi e operazioni sulle quantità su dati sintetici in CI.
- [ ] Completare il test di concorrenza con due sessioni simultanee.
- [x] Verificare la navigazione a più risoluzioni in browser automatizzato.
- [ ] Verificare leggibilità e selezione dei marker su iPhone reale.
- [ ] Verificare backup, documentare i risultati e ottenere autorizzazione prima del rilascio.

## Criteri di accettazione

1. Posizioni distinte rimangono distinte dopo zoom, salvataggio e ricarica.
2. Il badge della quantità è distinguibile dal gruppo di posizioni.
3. Dividere o unire conserva il totale anche in presenza di errori o modifiche concorrenti.
4. I passacavi sono selezionabili e leggibili senza coprire la mappa.
5. Esportazione e inventario riportano quantità coerenti e rispettano i permessi.
6. I dati precedenti rimangono consultabili e la mappa originale resta integra.

## Decisioni aperte

- Elenco definitivo dell'allestimento e modalità di associazione alle postazioni.
- Prova visiva delle icone e verifica della leggibilità dei gruppi.
- Conferma del dettaglio della scheda compatta e dell'eventuale comando Salva e aggiungi un altro.
- Gestione dei passacavi già registrati come punti, se presenti.

## Registro

- 15 dicembre 2026 — Raccolte le decisioni del brainstorming. Per Audio resta solo Cassa senza dimensione. Smart Bat indica i faretti a batteria. Previsti gruppi di quantità, raggruppamento visivo e divisione/unione.
- 15 dicembre 2026 - Implementati localmente catalogo, icone, quantità, gruppi selezionabili, divisione e unione tramite RPC e passacavi a segmenti. L'allestimento è filtrabile e nascosto inizialmente sulla mappa. I tipi precedenti restano leggibili. La migrazione 0015 è da verificare su Supabase isolato prima di qualsiasi rilascio.
- Verificare ancora il collegamento di tavoli e sedie a una postazione. Per ora sono elementi separati con quantità. Nessuna modifica applicata alla produzione in questo ciclo.
