// Portale per i condòmini sul sito: accesso con Google o Microsoft,
// collegamento con l'invito dello studio, informativa, situazione decifrata.
// Le chiavi restano nel browser: al server vanno solo il codice d'invito e
// le richieste di dati cifrati (docs/PORTALE_CONDOMINI.md nel programma).
'use strict';

(() => {
  // Progetto Supabase (chiave pubblica: non è un segreto). In locale si può
  // provare con il server finto: …/portale/?supabase=http://127.0.0.1:54322
  let SUPABASE = 'https://hgjkoupuoymmfllaqheb.supabase.co';
  let CHIAVE = 'sb_publishable_7U_Ml9TO1EVQ29-hkypq6A_PtwwvhnZ';
  const locale = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const prova = new URLSearchParams(location.search).get('supabase');
  if (locale && prova) {
    sessionStorage.setItem('portale-supabase', prova);
  }
  if (locale && sessionStorage.getItem('portale-supabase')) {
    SUPABASE = sessionStorage.getItem('portale-supabase');
    CHIAVE = 'finta';
  }

  const VERSIONE_INFORMATIVA = '1 del 12/12/2026';
  const INDIRIZZO = location.origin + location.pathname;
  const dove = () => document.getElementById('portale');
  // Riempie la pagina, saltando i pezzi vuoti (replaceChildren scriverebbe «null»).
  const metti = (...figli) => dove().replaceChildren(...figli.filter(f => f !== null && f !== undefined && f !== false));

  // ---- memoria del browser ----------------------------------------------
  // «Non ricordare su questo dispositivo»: tutto in sessionStorage, che si
  // svuota chiudendo la scheda.
  const ricorda = () => localStorage.getItem('portale-non-ricordare') !== '1';
  const memoria = () => (ricorda() ? localStorage : sessionStorage);
  const leggi = (k, def) => {
    try { return JSON.parse(memoria().getItem(k)) ?? def; } catch { return def; }
  };
  const scrivi = (k, v) => memoria().setItem(k, JSON.stringify(v));
  const chiavi = () => leggi('portale-chiavi', {});
  function salvaChiave(unita, k) {
    const c = chiavi();
    c[unita] = k;
    scrivi('portale-chiavi', c);
  }

  const b64url = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  // ---- dialogo con Supabase ---------------------------------------------
  async function chiama(metodo, percorso, corpo, sessione) {
    const h = { apikey: CHIAVE, 'Content-Type': 'application/json' };
    if (sessione) h.Authorization = 'Bearer ' + sessione.access_token;
    if (percorso.startsWith('/rest/')) {
      h['Accept-Profile'] = 'leancondominio';
      h['Content-Profile'] = 'leancondominio';
    }
    let r;
    try {
      r = await fetch(SUPABASE + percorso, { method: metodo, headers: h, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    } catch {
      throw new Error('Il server non risponde: controlla la connessione e riprova.');
    }
    const testo = await r.text();
    let dati = null;
    try { dati = testo ? JSON.parse(testo) : null; } catch { dati = null; }
    if (!r.ok) {
      const msg = dati && (dati.message || dati.error_description || dati.msg);
      const e = new Error(msg || 'Errore del server (' + r.status + ').');
      e.stato = r.status;
      throw e;
    }
    return dati;
  }

  async function entra(fornitore) {
    const verificatore = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const sfida = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificatore))));
    sessionStorage.setItem('portale-verificatore', verificatore);
    const q = new URLSearchParams({ provider: fornitore, redirect_to: INDIRIZZO, code_challenge: sfida, code_challenge_method: 's256' });
    if (fornitore === 'azure') q.set('scopes', 'email');
    location.assign(SUPABASE + '/auth/v1/authorize?' + q);
  }

  function salvaSessione(s) {
    scrivi('portale-sessione', { access_token: s.access_token, refresh_token: s.refresh_token,
      scade: Date.now() + (s.expires_in || 3600) * 1000, email: s.user && s.user.email });
  }

  async function sessione() {
    const s = leggi('portale-sessione', null);
    if (!s) return null;
    if (Date.now() < s.scade - 60000) return s;
    try {
      salvaSessione(await chiama('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token }));
      return leggi('portale-sessione', null);
    } catch {
      memoria().removeItem('portale-sessione');
      return null;
    }
  }

  // ---- disegno --------------------------------------------------------------
  const el = (tag, attr, ...figli) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attr || {})) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
    }
    for (const f of figli) if (f !== null && f !== undefined && f !== false) e.append(f);
    return e;
  };
  const pulsante = (testo, azione, classe) => el('button', { type: 'button', class: classe || '', onclick: azione }, testo);
  const errore = testo => el('p', { class: 'errore', role: 'alert' }, testo);

  async function benvenuto(messaggio) {
    let attivi = { google: true, azure: true };
    try {
      const st = await chiama('GET', '/auth/v1/settings');
      attivi = { google: !!st.external.google, azure: !!st.external.azure };
    } catch { /* si mostrano tutti e due */ }
    const casella = el('input', { type: 'checkbox', id: 'non-ricordare' });
    casella.checked = !ricorda();
    casella.addEventListener('change', () => localStorage.setItem('portale-non-ricordare', casella.checked ? '1' : '0'));
    const invito = sessionStorage.getItem('portale-invito');
    metti(
      el('h1', {}, 'Il portale del tuo condominio'),
      invito ? el('p', { class: 'riquadro ok' }, 'Hai aperto l\'invito dello studio. Entra con il tuo account per collegare la tua unità.') : null,
      messaggio ? errore(messaggio) : null,
      el('p', {}, 'Qui vedi le rate, i versamenti registrati e come pagare. I dati sono cifrati: solo tu, con la chiave del tuo invito, li puoi leggere.'),
      el('div', { class: 'azioni' },
        attivi.google ? pulsante('Entra con Google', () => entra('google'), 'primario') : null,
        attivi.azure ? pulsante('Entra con Microsoft', () => entra('azure'), 'primario') : null),
      el('p', {}, el('label', { class: 'scelta' }, casella, ' Non ricordare su questo dispositivo (computer condiviso)')),
      el('h2', {}, 'Non hai un account Google o Microsoft?'),
      el('p', {}, 'Puoi crearne uno gratis anche con la tua email di sempre: ',
        el('a', { href: 'https://accounts.google.com/signup', rel: 'noopener' }, 'Google'), ' («usa il tuo indirizzo email attuale») oppure ',
        el('a', { href: 'https://signup.live.com/', rel: 'noopener' }, 'Microsoft'), '. Se preferisci, lo studio continua a darti l\'estratto conto come sempre.'),
      el('h2', {}, 'Non hai ancora l\'invito?'),
      el('p', {}, 'L\'invito te lo manda lo studio che amministra il condominio, per email o sulla lettera delle rate. Il portale va attivato dallo studio per il tuo condominio.'),
      el('p', { class: 'nota' }, el('a', { href: '../privacy.html' }, 'Privacy')));
  }

  // Modulo di adesione: informativa con i dati del condominio (presi dalla
  // fotografia appena decifrata, senza mostrarla ancora).
  function adesione(f, unita, s, dopo) {
    const letta = el('input', { type: 'checkbox', id: 'letta' });
    const bottone = pulsante('Confermo ed entro', async () => {
      if (!letta.checked) { esito.replaceChildren(errore('Per entrare serve la presa visione dell\'informativa.')); return; }
      bottone.disabled = true;
      try {
        await chiama('POST', '/rest/v1/rpc/portale_consenso', { unita, versione: VERSIONE_INFORMATIVA, avvisi: false, cassaforte: false }, s);
        dopo();
      } catch (e) { bottone.disabled = false; esito.replaceChildren(errore(e.message)); }
    }, 'primario');
    const esito = el('div');
    const recapiti = [f.studio.email, f.studio.telefono].filter(Boolean).join(', ');
    metti(
      el('h1', {}, 'Adesione al portale', el('br'), el('small', {}, f.condominio.nome)),
      el('p', {}, 'Unità ', el('strong', {}, f.unita), ', intestata a ', el('strong', {}, f.nominativo), '. Account ', el('strong', {}, s.email || ''), '.'),
      el('div', { class: 'riquadro informativa' },
        el('h2', {}, 'Informativa sul portale del condominio ' + f.condominio.nome),
        el('p', { class: 'tenue' }, '(art. 13 del Regolamento UE 2016/679)'),
        el('p', {}, el('strong', {}, 'Chi tratta i dati. '), 'Il titolare è il condominio ' + f.condominio.nome + (f.condominio.indirizzo ? ', ' + f.condominio.indirizzo : '') +
          ', rappresentato dall\'amministratore ' + f.studio.nome + (recapiti ? ' (' + recapiti + ')' : '') +
          ', che tratta i dati per suo conto. Per il portale lo studio si avvale di LeanCondominio (condominio.chiaritu.it) come sub-responsabile.'),
        el('p', {}, el('strong', {}, 'Quali dati e perché. '), 'Nel portale vedi la posizione delle tue unità: descrizione, nominativo, quota dell\'anno, rate, versamenti registrati, saldo, IBAN e causale per i pagamenti. Servono all\'amministrazione del condominio (artt. 1129, 1130 c.c. e 71-ter disp. att. c.c.; art. 6, par. 1, lett. b e c del Regolamento). Non serve il tuo consenso.'),
        el('p', {}, el('strong', {}, 'Come sono protetti. '), 'I dati sono cifrati sul computer dello studio e solo tu puoi leggerli, con la chiave che ti ha dato lo studio. Chi gestisce il server non può leggerli. Il server è nell\'Unione europea.'),
        el('p', {}, el('strong', {}, 'Accesso. '), 'Entri con il tuo account Google o Microsoft. Google e Microsoft trattano i dati del tuo account come titolari autonomi, secondo le loro informative; non ricevono i dati del condominio.'),
        el('p', {}, el('strong', {}, 'Memoria del browser. '), 'Il portale usa solo memoria tecnica (accesso e chiave). Nessuna statistica, nessuna pubblicità.'),
        el('p', {}, el('strong', {}, 'Quanto tempo. '), 'I dati restano online finché il portale è attivo per il condominio e per te; quando non sei più condòmino il tuo accesso si chiude.'),
        el('p', {}, el('strong', {}, 'Attenzione. '), 'Il portale non sostituisce le comunicazioni previste dalla legge, come la convocazione dell\'assemblea. I dati sono quelli registrati dallo studio alla data indicata.'),
        el('p', {}, el('strong', {}, 'I tuoi diritti. '), 'Puoi chiedere all\'amministratore accesso, rettifica, cancellazione, limitazione e opposizione (artt. 15-22 del Regolamento), e puoi rivolgerti al Garante per la protezione dei dati personali (www.garanteprivacy.it).'),
        el('p', { class: 'tenue' }, 'Versione ' + VERSIONE_INFORMATIVA + ' (bozza).')),
      el('p', {}, el('label', { class: 'scelta' }, letta, ' Ho letto l\'informativa sul portale (versione ' + VERSIONE_INFORMATIVA + ') e so che il portale non sostituisce le comunicazioni previste dalla legge.')),
      el('div', { class: 'azioni' }, bottone, pulsante('Esci', esci)),
      esito);
  }

  async function esci() {
    memoria().removeItem('portale-sessione');
    await benvenuto();
  }

  function dimentica() {
    if (!confirm('Togliere da questo dispositivo l\'accesso e le chiavi? Per rivedere i dati qui servirà di nuovo l\'invito.')) return;
    for (const m of [localStorage, sessionStorage]) {
      m.removeItem('portale-sessione');
      m.removeItem('portale-chiavi');
    }
    benvenuto();
  }

  async function scollega(s) {
    if (!confirm('Scollegare il tuo account da tutte le unità? Per rientrare servirà un nuovo invito dello studio.')) return;
    try {
      await chiama('POST', '/rest/v1/rpc/portale_scollega', {}, s);
    } catch (e) { alert(e.message); return; }
    for (const m of [localStorage, sessionStorage]) {
      m.removeItem('portale-sessione');
      m.removeItem('portale-chiavi');
    }
    benvenuto('Account scollegato. I tuoi dati non sono più visibili da qui.');
  }

  async function chiediChiave(unita, s, dove) {
    try {
      const r = await chiama('POST', '/rest/v1/rpc/portale_chiedi_chiave', { unita }, s);
      dove.replaceChildren(el('p', { class: 'riquadro ok' }, r && r.esito === 'GIA_RICHIESTA'
        ? 'La richiesta è già partita negli ultimi 7 giorni: riceverai l\'email appena lo studio apre il programma.'
        : 'Richiesta inviata: riceverai l\'email con un nuovo invito appena lo studio apre il programma, di solito entro un giorno lavorativo.'));
    } catch (e) { dove.replaceChildren(errore(e.message)); }
  }

  // ---- giro principale -------------------------------------------------------
  async function avvia() {
    // 1. Invito nel frammento: lo si sposta subito fuori dall'indirizzo
    //    (e dalla cronologia), in attesa dell'accesso.
    const fr = Portale.frammento();
    if (fr.invito && fr.chiave) {
      sessionStorage.setItem('portale-invito', JSON.stringify({ invito: fr.invito, chiave: fr.chiave }));
    }
    const q = new URLSearchParams(location.search);
    if (location.hash || q.has('code') || q.has('error')) history.replaceState(null, '', INDIRIZZO);

    // 2. Ritorno da Google/Microsoft.
    if (q.has('error')) {
      const d = q.get('error_description') || q.get('error');
      return benvenuto(/signup/i.test(d) ? 'Le iscrizioni dei condòmini non sono ancora aperte su questo server.' : 'Accesso non riuscito: ' + d);
    }
    if (q.has('code')) {
      const v = sessionStorage.getItem('portale-verificatore');
      sessionStorage.removeItem('portale-verificatore');
      try {
        salvaSessione(await chiama('POST', '/auth/v1/token?grant_type=pkce', { auth_code: q.get('code'), code_verifier: v }));
      } catch (e) {
        return benvenuto('Accesso non riuscito: ' + e.message);
      }
    }

    const s = await sessione();
    if (!s) return benvenuto();

    // 3. Collegamento dell'invito in attesa.
    let avviso = null, chiaveInvito = null;
    const inv = sessionStorage.getItem('portale-invito');
    if (inv) {
      sessionStorage.removeItem('portale-invito');
      const { invito, chiave } = JSON.parse(inv);
      chiaveInvito = chiave;
      try {
        const r = await chiama('POST', '/rest/v1/rpc/portale_collega', { codice: invito }, s);
        if (r && r.esito === 'OK') salvaChiave(r.unita_id, chiave);
        else avviso = 'Questo invito non è più valido (già usato, scaduto o sostituito da uno nuovo). Se non vedi la tua unità, chiedi allo studio un nuovo invito.';
      } catch (e) {
        if (e.stato === 401) { memoria().removeItem('portale-sessione'); return benvenuto('L\'accesso è scaduto: entra di nuovo.'); }
        avviso = e.message;
      }
    }

    // 4. Unità collegate, dati cifrati e consensi.
    let accessi, unita, consensi;
    try {
      accessi = await chiama('GET', '/rest/v1/portale_accessi?select=unita_id,collegato_il', undefined, s);
      const ids = accessi.map(a => a.unita_id);
      unita = ids.length ? await chiama('GET', '/rest/v1/portale_unita?select=id,busta,versione_chiave,pubblicato_il&id=in.(' + ids.map(encodeURIComponent).join(',') + ')', undefined, s) : [];
      consensi = await chiama('GET', '/rest/v1/portale_consensi?select=unita_id,versione_testo', undefined, s);
    } catch (e) {
      if (e.stato === 401) { memoria().removeItem('portale-sessione'); return benvenuto('L\'accesso è scaduto: entra di nuovo.'); }
      metti(errore(e.message), el('div', { class: 'azioni' }, pulsante('Riprova', avvia), pulsante('Esci', esci)));
      return;
    }

    const k = chiavi();
    const schede = [];
    for (const u of unita) {
      // Invito già usato da questo account: la sua chiave vale ancora per
      // l'unità giusta (la decifratura autenticata la riconosce).
      if (!k[u.id] && chiaveInvito) {
        try {
          const f = await Portale.decifra(u.busta, chiaveInvito, u.id);
          salvaChiave(u.id, chiaveInvito);
          k[u.id] = chiaveInvito;
          chiaveInvito = null;
          avviso = null;
          schede.push({ id: u.id, f });
          continue;
        } catch { /* non è la chiave di questa unità */ }
      }
      if (!k[u.id]) { schede.push({ id: u.id, senzaChiave: true }); continue; }
      try {
        schede.push({ id: u.id, f: await Portale.decifra(u.busta, k[u.id], u.id) });
      } catch (e) {
        schede.push({ id: u.id, senzaChiave: true, motivo: e.message });
      }
    }
    const accettate = new Set(consensi.filter(c => c.versione_testo === VERSIONE_INFORMATIVA).map(c => c.unita_id));
    const daAccettare = schede.find(x => x.f && !accettate.has(x.id));
    if (daAccettare) return adesione(daAccettare.f, daAccettare.id, s, avvia);

    mostraUnita(schede, s, avviso);
  }

  function mostraUnita(schede, s, avviso) {
    const corpo = el('div');
    const piede = el('div', { class: 'piede' },
      el('p', { class: 'tenue' }, 'Sei entrato come ', el('strong', {}, s.email || ''), '.'),
      el('div', { class: 'azioni' }, pulsante('Esci', esci), pulsante('Dimentica questo dispositivo', dimentica),
        pulsante('Scollega il mio account', () => scollega(s), 'pericolo')));
    const scegli = i => {
      const x = schede[i];
      if (elenco) [...elenco.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      if (x.f) { Portale.mostra(x.f, corpo); return; }
      const esito = el('div');
      corpo.replaceChildren(
        el('h1', {}, 'La chiave non è su questo dispositivo'),
        el('p', {}, x.motivo || 'Sei collegato a questa unità, ma la chiave per leggere i dati è rimasta sul dispositivo dove hai aperto l\'invito.'),
        el('p', {}, 'Se hai ancora l\'email o la lettera con l\'invito, apri di nuovo quel link: se è già stato usato, chiedi allo studio un nuovo invito.'),
        el('div', { class: 'azioni' }, pulsante('Ho perso la chiave: chiedi un nuovo invito', () => chiediChiave(x.id, s, esito), 'primario')),
        esito);
    };
    const elenco = schede.length > 1 ? el('nav', { class: 'unita', 'aria-label': 'Le tue unità' },
      ...schede.map((x, i) => pulsante(x.f ? x.f.unita + ' · ' + x.f.condominio.nome : 'Unità ' + (i + 1) + ' (manca la chiave)', () => scegli(i)))) : null;
    if (!schede.length) {
      metti(
        avviso ? errore(avviso) : null,
        el('h1', {}, 'Nessuna unità collegata'),
        el('p', {}, 'Per collegare la tua unità apri il link dell\'invito che ti ha mandato lo studio, da questo dispositivo.'),
        piede);
      return;
    }
    metti(avviso ? errore(avviso) : null, elenco, corpo, piede);
    scegli(0);
  }

  const parti = () => avvia().catch(e => metti(errore(e.message)));
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('busta-anteprima')) return;
    // GitHub Pages non permette l'intestazione frame-ancestors: niente
    // portale dentro la pagina di un altro sito.
    if (window.top !== window.self) { metti(errore('Apri il portale nella sua pagina: ' + INDIRIZZO)); return; }
    parti();
    // Un invito aperto con la pagina già aperta cambia solo il frammento.
    window.addEventListener('hashchange', () => { if (Portale.frammento().invito) parti(); });
  });
})();
