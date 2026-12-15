# Edizioni e ripristino amministrativo

## Edizioni

La creazione mostra l'esito accanto al modulo, controlla il nome e l'anno e seleziona l'edizione creata. Un anno già presente, anche in archivio, richiede il ripristino dell'edizione esistente. La causa esatta dell'errore segnalato in produzione resta da confermare con un account autorizzato.

## Password temporanee

Il comando amministrativo genera una password casuale di 12 caratteri, composta da lettere maiuscole e numeri non ambigui e la mostra una sola volta all'amministratore. Va comunicata al destinatario tramite un canale privato. Il valore fisso "Admin" è stato escluso per evitare credenziali prevedibili condivise.

La migrazione 0016 blocca l'accesso applicativo delle sessioni precedenti e delle sessioni temporanee. Il destinatario deve cambiare password entro 24 ore e accedere nuovamente. Le operazioni sono registrate senza password. Un'interruzione durante il ripristino può lasciare l'account bloccato. Dopo due minuti un amministratore può ripetere la procedura.

## Verifiche e rilascio

- [x] Implementazione locale della gestione degli errori di creazione.
- [x] Implementazione del ripristino tramite API server e controlli nel database.
- [x] Verifica automatica di migrazioni, permessi e navigazione su ambiente isolato tramite GitHub Actions.
- [ ] Collaudo Auth con account sintetici e verifica del recapito privato.
- [ ] Backup aggiornato e autorizzazione esplicita prima del rilascio.

La migrazione 0016 deve essere applicata dopo la 0015 e prima del frontend aggiornato. L'API richiede la chiave service_role già configurata sul server Vercel. Nessuna modifica alla produzione è stata applicata in questo ciclo.
