# QuotaLab — note di progetto (per Claude)

Diario/analisi scommesse personale (tipo "bet tracker"): registri le giocate, l'app calcola statistiche, grafici e calendario dei profitti, offre calcolatori e mostra partite reali con risultati per collegare le giocate ed esitarle in automatico.
Ispirata al *funzionamento* dei bet tracker sul mercato (es. BetAnalytix), **senza** nome, testi, grafica o asset altrui, **senza community**, con tutte le funzioni avanzate sbloccate (nessun abbonamento, nessun pagamento).
Sito: https://avode05.github.io/betanalytics-app/ — repo pubblico `Avode05/betanalytics-app` (GitHub Pages da `main`, root, `.nojekyll`).

## Preferenze dell'utente
- Risposte brevissime, in italiano (circa −80% token). Solo strumenti gratuiti.
- Sport: **Basket (NBA, EuroLeague) e Tennis (ATP, WTA)**. Niente calcio.
- "Premium" = tutto sbloccato per uso personale (deciso il 6/12/2026). Nessun login/abbonamento.
- Chiavi e token li inserisce SOLO l'utente (`gh secret set …`), mai Claude.

## File
- `index.html` — tutta l'app (JS/CSS vanilla, mobile-first, PWA). Schede in basso: Home (saldo, grafico, in attesa, ultime giocate, link Partite), Giocate, Statistiche, Strumenti; ⚙️ in alto = Altro; pulsante giallo ＋ = nuova giocata. Partite si apre dalla Home.
  - Interfaccia semplificata il 6/12/2026 su richiesta ("troppo confusionaria"): modulo giocata a 5 campi (Evento, Pronostico, Quota, Puntata con 1/2/3/5%, Esito a pulsanti), il resto in «Altre opzioni»; Statistiche mostrano 8 numeri, il resto in «Tutte le statistiche». Non copiare grafica/testi di BetAnalytix: solo struttura.
  - Dati utente solo nel browser: `localStorage` chiave `ql-v1` = `{bks:[{id,name,start,pct,base,auto}], cur, mov:[{id,bk,d,amt,note}], bets:[…], set:{kf,unit,comm}}`.
  - Giocata: `{id, bk, d, kind:'back'|'lay', type:'single'|'multi'|'system', sk, legs:[{ev, evId?, sport, lg, mk:'ML'|'OU'|'HC'|'ALT', sel:'h'|'a'|'o'|'u', line, pick, odd, res:'p'|'w'|'l'|'v'|'hw'|'hl'}], stake, book, tag, close, prob, comm, st:''|'co', co, note, auto}`.
  - Calcolo: `payout()`/`profit()`/`bStat()` (singole, multiple, sistemi k/n, banca con responsabilità, mezze vinte/perse, cash-out, commissione).
  - Esito automatico `autoLeg()`: gambe collegate a una partita (`evId`) con mercato Testa a testa, Over/Under o Handicap (tennis: game totali) quando la partita è finita in `data.json`.
  - Statistiche (`calcStats`): ~55 indicatori (profitto, ROI, % vincita, quote medie, serie, drawdown, giorni/mesi migliori, profit factor, indice t, vittorie attese vs reali, CLV, EV…), filtri periodo/sport/bankroll, grafico profitto cumulato, tabella "Dettaglio per" (sport, campionato, mercato, bookmaker, tag, tipo, fascia quota, giorno, mese, fascia puntata), calendario profitti mensile.
  - Partite: per giorno e campionato, forma ultime 10, punti fatti/subiti, casa/fuori, precedenti, quote per bookmaker, quota equa senza margine, valore (💎 se EV > 2%), surebet (⚖️). Pulsante «＋» crea la giocata collegata.
  - Strumenti: surebet, dutching, Kelly, margine/quote eque, convertitore quote, sistemi, copertura/cash-out, punta-banca, EV, Monte Carlo del bankroll, probabilità di serie di sconfitte.
  - Puntata automatica (dal 6/12/2026, richiesta utente): ogni bankroll ha `pct` (default 3%), `base` (`cur` = bankroll attuale, `start` = iniziale fisso) e `auto` (on/off). Impostabile in cima a Giocate; nel modulo giocata la puntata parte da `autoStake()` con pulsanti 1/2/3/5%.
  - Altro: più bankroll, depositi/prelievi, impostazioni (frazione Kelly, unità %, commissione), backup JSON, export/import CSV.
- `scripts/update-data.mjs` — Node senza dipendenze → `data.json` (`{updated, events, odds, oddsInfo}`).
  - NBA: ESPN scoreboard un giorno per volta (−3…+7 giorni; al primo avvio −75). WNBA esclusa.
  - EuroLeague: ESPN non la copre → API pubblica `api-live.euroleague.net/v2/competitions/E/seasons/E{anno}/games` (stagione intera in 1 chiamata).
  - ATP/WTA: ESPN, un evento per torneo con partite in `groupings` (solo singolari). Tra fine novembre e fine dicembre non ci sono tornei.
  - Storico tenuto 75 giorni. Scrive `data.json` solo se cambia qualcosa (niente commit inutili).
  - Quote (opzionali): The Odds API solo se esiste il secret `ODDS_API_KEY` **in questo repo**. Una volta al giorno, budget `ODDS_MAX_CREDITS` (variabile del repo, default 6): NBA e EuroLeague `h2h,totals` (2 crediti ciascuno) + tornei tennis attivi `h2h` (1). Lista sport gratis.
- `.github/workflows/update-data.yml` — cron ogni ora (minuto 23) + `workflow_dispatch` (opzione "force_odds").
- `sw.js` (offline, rete prima), `manifest.json`, `icon.svg`, `serve.js` (server locale, porta 8090 o env `PORT`).

## Quote: attenzione ai crediti
- Il piano gratuito The Odds API è 500 crediti/mese **per chiave**. Se l'utente usa la stessa chiave di MyNbaPrediction, i crediti si dividono tra le due app. Meglio una chiave separata.
- Senza chiave l'app funziona lo stesso (manca solo la parte quote/valore/surebet).
- Attivazione (la fa l'utente): `gh secret set ODDS_API_KEY --repo Avode05/betanalytics-app`.

## Avvio esterno (i cron di GitHub saltano spesso)
Con cron-job.org (gratis), creato dall'utente:
1. GitHub → Settings → Developer settings → Fine-grained token: solo repo `betanalytics-app`, permesso **Actions: Read and write**.
2. cron-job.org → nuovo job: URL `https://api.github.com/repos/Avode05/betanalytics-app/actions/workflows/update-data.yml/dispatches`, metodo POST, ogni ora;
   header `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`; corpo `{"ref":"main"}`.
3. Il workflow ha `concurrency`, quindi cron di GitHub + avvio esterno non si sovrappongono. Le quote restano una volta al giorno.

## Note tecniche ambiente (Windows)
- git: `C:\Program Files\Git\cmd`, gh: `C:\Program Files\GitHub CLI\gh.exe`.
- Identità commit: `Avode05 <203412118+Avode05@users.noreply.github.com>` (config locale del repo). Mai l'email personale.
- Commit con firma: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Possibili sviluppi
- Altri campionati basket (EuroCup: stessa API EuroLeague con codice `U`), tennis Challenger.
- Statistiche giocatori NBA (box score ESPN) per mercati props.

## Collegamento con MyNbaPrediction (dal 6/12/2026)
- Le due app sono sullo stesso sito (avode05.github.io), quindi condividono il localStorage: MyNbaPrediction legge e scrive `ql-v1`.
- Nelle card dei Consigli AI (e dell'esperimento) di MyNbaPrediction c'è la sezione «💰 Puntata X% di Y € = Z €» presa dal bankroll attivo di QuotaLab (`pct`, `base`), con il pulsante «Aggiungi a QuotaLab».
- Giocate importate: `legs[0].mnp = {day,name,team,opp,s,X,value?}`, tag «Consigli AI». Esito automatico dai box score `../mynbaprediction/defense-cache.json` (in entrambe le app: `mnpSettle` / `bkSettle`).
- Tolta da MyNbaPrediction la vecchia sezione «Il mio bankroll»; i suoi dati (`mnp-bankroll`) vengono spostati una volta in QuotaLab (flag `migrated`).
- Bot Telegram di MyNbaPrediction (dal 6/12/2026): `botImport()` all'avvio (dentro `loadData`) legge `../mynbaprediction/bankroll.json` e sincronizza le giocate confermate sul bot nel bankroll attivo (tag «Bot Telegram», `legs[0].mnp.bot = id del bot`). Il bot è la fonte per le sue giocate: aggiunge, aggiorna quota/puntata/esito, toglie quelle eliminate con /elimina. Una giocata già aggiunta dall'app con la stessa chiave (giorno|giocatore|stat|linea) viene collegata, non duplicata.
- La puntata del bot si imposta sul bot (/bankroll, /unita): conviene usare gli stessi valori del bankroll di QuotaLab.

## Consigli AI automatici (dal 12/12/2026)
- `aiImport()` (dentro `loadData`, dopo `botImport`) legge `../mynbaprediction/consigli-ai.json` e si sincronizza a ogni nuova passata (10, 16, 21; `S.aiAt` = `aggiornato` già visto) per la giornata USA: aggiunge i nuovi consigli, toglie quelli usciti se ancora in attesa e importati in automatico (`mnp.ai`), aggiorna la quota. Le chiavi già importate (`S.aiSeen`) non rientrano: un consiglio cancellato a mano non torna. Puntata = `sugStake`; senza budget non importa.
- Stake: ogni consiglio ha `pct` (2-10%) da MyNbaPrediction; puntata = `pct` % della base del bankroll attivo (`bkBase`). Ricalcolata se cambia la quota.
- `aiStorico()`: importa una volta (`S.aiStorico`) `../mynbaprediction/storico-ai.json` nel bankroll nuovo «Storico Consigli AI» (consigli passati ricostruiti, con esito).
- Ricalcolo puntate (12/12/2026): `aiRestake()` (chiamata da `renderAll`) per le giocate con tag «Consigli AI» e `mnp.pct`: puntata = pct % del SALDO del bankroll la mattina di quel giorno (budget iniziale + movimenti con data precedente + esiti dei giorni prima, in ordine di data), anche per le chiuse: cambia il budget o un esito → si ricalcolano tutte le successive. Senza `pct` la ricava da `prob` × quota. Una puntata cambiata a mano su queste giocate viene riscritta. Bot e giocate senza pct non si toccano. Bankroll con budget 0: niente ricalcolo.
- `mnpSettle`: aggiunti `ftm`/`fta` (prima una giocata sui tiri liberi in attesa bloccava tutti gli esiti automatici).
- Fix 12/12/2026: le giocate aggiunte col pulsante prima che esistesse `mnp.pct` prendono la % del consiglio da `consigli-ai.json` (in `aiImport`, a ogni apertura). `aiRestake` rispetta `bk.base==='start'` (puntata sul budget iniziale).
