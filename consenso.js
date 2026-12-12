/* LeanCondominio — consenso ai cookie e monitoraggio delle conversioni Google Ads.
 *
 * Come consenso.js di LeanSolo, stesso account Google Ads.
 * - Finché CONV è vuoto (azione di conversione non ancora creata in Google Ads)
 *   non compare nessun riquadro e non si carica niente: il sito resta senza cookie.
 * - Con CONV impostato, il tag Google si carica SOLO dopo "Accetta" nel riquadro.
 * - Conversione inviata quando si scarica il programma (installer o zip) o quando
 *   la registrazione dello studio va a buon fine (registrati.html chiama
 *   window.lcConversione()).
 * - In fondo alla pagina aggiunge il link "Preferenze cookie" per cambiare scelta.
 */
(function () {
  var ADS_ID = "AW-18448274554";
  var CONV = "";                 // es. ADS_ID + "/xxxxxxxxxxxxxxxx": etichetta della conversione «LeanCondominio»
  var CHIAVE = "lc_cookie";

  window.lcConversione = function (dopo) { if (dopo) dopo(); };
  if (!CONV) return;

  var T = {
    msg: "Usiamo i cookie di Google Ads solo per sapere se i nostri annunci portano a provare LeanCondominio. Nessun cookie finché non accetti.",
    dett: "Dettagli", si: "Accetta", no: "Rifiuta", pref: "Preferenze cookie"
  };

  function leggi() { try { return localStorage.getItem(CHIAVE); } catch (e) { return null; } }
  function salva(v) { try { localStorage.setItem(CHIAVE, v); } catch (e) {} }

  var caricato = false;
  function caricaTag() {
    if (caricato) return;
    caricato = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    gtag("consent", "default", { ad_storage: "granted", ad_user_data: "granted", ad_personalization: "denied", analytics_storage: "denied" });
    gtag("js", new Date());
    gtag("config", ADS_ID);
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + ADS_ID;
    document.head.appendChild(s);
  }

  // Conversione: con consenso la invia, altrimenti non fa nulla. dopo() parte comunque.
  window.lcConversione = function (dopo) {
    if (!caricato || typeof window.gtag !== "function") { if (dopo) dopo(); return; }
    var fatto = false;
    var avanti = function () { if (!fatto) { fatto = true; if (dopo) dopo(); } };
    gtag("event", "conversion", { send_to: CONV, event_callback: avanti });
    setTimeout(avanti, 1200);
  };

  // Riquadro
  var b = document.createElement("div");
  b.className = "cookie";
  b.setAttribute("role", "dialog");
  b.setAttribute("aria-label", T.pref);
  b.innerHTML = '<p></p><div class="cookie-pulsanti"><button type="button" class="no"></button><button type="button" class="si pulsante"></button></div>';
  b.querySelector("p").textContent = T.msg + " ";
  var a = document.createElement("a");
  a.href = "privacy.html#cookie";
  a.textContent = T.dett;
  b.querySelector("p").appendChild(a);
  b.querySelector(".si").textContent = T.si;
  b.querySelector(".no").textContent = T.no;
  b.querySelector(".si").onclick = function () { salva("si"); b.hidden = true; caricaTag(); };
  b.querySelector(".no").onclick = function () { salva("no"); b.hidden = true; };
  var scelta = leggi();
  b.hidden = scelta === "si" || scelta === "no";
  document.body.appendChild(b);
  if (scelta === "si") caricaTag();

  // "Preferenze cookie" nel piè di pagina
  var spazio = document.querySelector("footer .contenitore span:last-child");
  if (spazio) {
    var p = document.createElement("a");
    p.href = "#";
    p.textContent = T.pref;
    p.onclick = function (e) { e.preventDefault(); b.hidden = false; };
    spazio.appendChild(document.createTextNode(" · "));
    spazio.appendChild(p);
  }

  // Download: installer e zip
  document.querySelectorAll('a[href*="releases/download/leancondominio"]').forEach(function (l) {
    l.addEventListener("click", function (e) {
      if (!caricato) return;            // senza consenso: link normale
      e.preventDefault();
      var dove = l.href;
      window.lcConversione(function () { location.href = dove; });
    });
  });
})();
