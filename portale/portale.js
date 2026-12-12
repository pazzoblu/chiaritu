// Portale per i condòmini: decifra nel browser la fotografia dell'unità e
// la mostra. La chiave non lascia mai il browser (docs/PORTALE_CONDOMINI.md).
// Lo stesso file serve all'anteprima nel programma e alla pagina sul sito.
'use strict';

const Portale = (() => {
  const daB64 = s => {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Uint8Array.from(atob(s), c => c.charCodeAt(0));
  };

  // Legge invito e chiave dal frammento dell'indirizzo (dopo «#»).
  function frammento() {
    const p = new URLSearchParams(location.hash.slice(1));
    return { invito: p.get('invito') || '', chiave: p.get('k') || '' };
  }

  // Decifra la busta {v, iv, dati} dell'unità idUnita con AES-256-GCM.
  async function decifra(busta, chiave, idUnita) {
    if (!busta || busta.v !== 1) throw new Error('Formato dei dati sconosciuto.');
    const k = await crypto.subtle.importKey('raw', daB64(chiave), 'AES-GCM', false, ['decrypt']);
    let testo;
    try {
      testo = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: daB64(busta.iv), additionalData: new TextEncoder().encode('leancondominio-portale-v1|' + idUnita) },
        k, daB64(busta.dati));
    } catch (e) {
      throw new Error('La chiave non apre questi dati: forse è cambiata. Usa l\'ultimo invito ricevuto dallo studio.');
    }
    return JSON.parse(new TextDecoder().decode(testo));
  }

  const euro = c => (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
  const data = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
  const oggi = () => new Date().toISOString().slice(0, 10);

  function el(tag, attr, ...figli) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attr || {})) e.setAttribute(k, v);
    for (const f of figli) if (f !== null && f !== undefined) e.append(f);
    return e;
  }

  // Mostra la fotografia nel contenitore. Tutto il testo passa da
  // textContent/append: niente HTML dai dati.
  function mostra(f, dove) {
    const g = oggi();
    let scaduto = 0, daPagare = 0;
    for (const r of f.rate) {
      const resto = Math.max(r.importo - r.pagato, 0);
      daPagare += resto;
      if (r.scadenza < g) scaduto += resto;
    }
    const prossima = f.rate.find(r => r.importo > r.pagato && r.scadenza >= g);
    // La causale indica la prima rata ancora da pagare (anche se scaduta).
    const daSaldare = f.rate.find(r => r.importo > r.pagato);
    dove.replaceChildren(
      el('p', { class: 'condominio' }, f.condominio.nome, el('br'), el('small', {}, f.condominio.indirizzo)),
      el('h1', {}, f.unita, ' ', el('small', {}, f.nominativo)),
      el('p', { class: 'aggiornato' }, 'Situazione registrata dallo studio al ' + data(f.aggiornato) +
        '. I pagamenti fatti dopo questa data compariranno quando lo studio li registra.'),
      el('div', { class: 'cifre' },
        cifra('Da pagare adesso', euro(scaduto), scaduto > 0 ? 'rate già scadute' : 'nessuna rata scaduta', scaduto > 0),
        cifra('Prossima rata', prossima ? euro(prossima.importo - prossima.pagato) : '—', prossima ? 'entro il ' + data(prossima.scadenza) : 'nessuna'),
        cifra('Quota ' + f.esercizio.nome, euro(f.quota), f.saldo_inizio ? 'più ' + euro(f.saldo_inizio) + ' dall\'anno prima' : ''),
        cifra('Versato', euro(f.versato), 'resta ' + euro(daPagare))),
      el('h2', {}, 'Rate'),
      tabellaRate(f.rate, g),
      el('h2', {}, 'Come pagare'),
      el('p', {}, 'Bonifico sul conto del condominio:'),
      el('p', { class: 'bonifico' }, 'IBAN ', el('strong', {}, f.condominio.iban || 'chiedi allo studio'), el('br'),
        'Causale ', el('strong', {}, f.causale + (daSaldare ? ' - rata ' + daSaldare.n : ''))),
      el('h2', {}, 'Lo studio'),
      el('p', {}, f.studio.nome, f.studio.email ? el('br') : null, f.studio.email ? el('a', { href: 'mailto:' + f.studio.email }, f.studio.email) : null,
        f.studio.telefono ? el('br') : null, f.studio.telefono || null),
      el('p', { class: 'nota' }, 'Il portale non sostituisce le comunicazioni previste dalla legge, come la convocazione dell\'assemblea.'));
  }

  function cifra(etichetta, valore, sotto, evidenzia) {
    return el('div', { class: 'cifra' + (evidenzia ? ' attenzione' : '') },
      el('p', { class: 'etichetta' }, etichetta), el('p', { class: 'valore' }, valore), sotto ? el('p', { class: 'sotto' }, sotto) : null);
  }

  function tabellaRate(rate, g) {
    const corpo = el('tbody');
    for (const r of rate) {
      let stato = 'da pagare', cl = '';
      if (r.importo <= 0) stato = '—';
      else if (r.pagato >= r.importo) { stato = 'pagata'; cl = 'ok'; }
      else if (r.scadenza < g) { stato = r.pagato > 0 ? 'scaduta, pagata in parte' : 'scaduta'; cl = 'err'; }
      else if (r.pagato > 0) stato = 'pagata in parte';
      corpo.append(el('tr', {}, el('td', {}, String(r.n)), el('td', {}, data(r.scadenza)),
        el('td', { class: 'num' }, euro(r.importo)), el('td', { class: 'num' }, euro(r.pagato)),
        el('td', {}, el('span', { class: 'stato ' + cl }, stato))));
    }
    return el('div', { class: 'scorre' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'N.'), el('th', {}, 'Scadenza'), el('th', { class: 'num' }, 'Importo'),
        el('th', { class: 'num' }, 'Pagato'), el('th', {}, 'Stato'))), corpo));
  }

  function errore(testo, dove) {
    dove.replaceChildren(el('p', { class: 'errore', role: 'alert' }, testo));
  }

  return { frammento, decifra, mostra, errore };
})();

// Anteprima nel programma: la busta è nella pagina, la chiave nel frammento.
document.addEventListener('DOMContentLoaded', async () => {
  const dati = document.getElementById('busta-anteprima');
  const dove = document.getElementById('portale');
  if (!dati || !dove) return;
  try {
    const { busta, unita } = JSON.parse(dati.textContent);
    const { chiave } = Portale.frammento();
    if (!chiave) throw new Error('Manca la chiave nell\'indirizzo della pagina.');
    Portale.mostra(await Portale.decifra(busta, chiave, unita), dove);
  } catch (e) {
    Portale.errore(e.message, dove);
  }
});
