/* Lettore dei documenti pubblici dentro la pagina (PDF.js), senza pulsante per scaricare.
   Ogni pulsante con data-pdf apre il documento indicato. */
(function () {
  const EN = document.documentElement.lang === "en";
  const T = EN ? { attesa: "Opening the document…", errore: "The document can’t be shown right now. Please try again later.", chiudi: "Close", intero: "Full screen", riduci: "Exit full screen", meno: "Zoom out", piu: "Zoom in", pagina: "Page" }
               : { attesa: "Apro il documento…", errore: "In questo momento non riesco a mostrare il documento. Riprova più tardi.", chiudi: "Chiudi", intero: "Tutto schermo", riduci: "Riduci la finestra", meno: "Riduci", piu: "Ingrandisci", pagina: "Pagina" };
  let pronto = null, L = null;
  function pdfjs() {
    if (!pronto) pronto = new Promise((ok, ko) => {
      const s = document.createElement("script"); s.src = "/lib/pdfjs/pdf.min.js?v=3.11.174";
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/lib/pdfjs/pdf.worker.min.js?v=3.11.174"; ok(window.pdfjsLib); };
      s.onerror = () => { pronto = null; ko(new Error("pdfjs")); };
      document.head.appendChild(s);
    });
    return pronto;
  }
  async function apri(b) {
    chiudi();
    const box = document.createElement("div");
    box.id = "lettore"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", b.dataset.nome);
    box.innerHTML = `<div class="le-finestra"><div class="le-barra"><p class="le-nome"></p><div class="le-pulsanti">
        <button type="button" class="le-zoom" data-z="-1" aria-label="${T.meno}">−</button>
        <button type="button" class="le-zoom" data-z="1" aria-label="${T.piu}">+</button>
        <button type="button" class="le-zoom" data-intero aria-label="${T.intero}" title="${T.intero}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg></button>
        <button type="button" class="bottone" data-chiudi>${T.chiudi}</button></div></div>
      <div class="le-pagine" tabindex="0"><p class="le-attesa">${T.attesa}</p></div></div>`;
    box.querySelector(".le-nome").textContent = b.dataset.nome;
    document.body.appendChild(box); document.body.classList.add("con-lettore");
    const io = L = { box, da: b, zoom: 1, doc: null, oss: null, cont: box.querySelector(".le-pagine") };
    box.addEventListener("contextmenu", e => e.preventDefault());
    const fine = box.querySelector("[data-chiudi]"); fine.addEventListener("click", chiudi); fine.focus();
    box.querySelectorAll("[data-z]").forEach(z => z.addEventListener("click", () => {
      if (!io.doc) return;
      io.zoom = Math.min(3, Math.max(0.6, io.zoom + Number(z.dataset.z) * 0.25)); disegna(io);
    }));
    box.addEventListener("click", e => { if (e.target === box) chiudi(); });
    const intero = box.querySelector("[data-intero]");
    intero.addEventListener("click", () => {
      const si = box.classList.toggle("intero"), t = si ? T.riduci : T.intero;
      intero.setAttribute("aria-label", t); intero.title = t;
      if (io.doc) disegna(io);
    });
    try {
      const lib = await pdfjs();
      const doc = await lib.getDocument({ url: b.dataset.pdf, standardFontDataUrl: "/lib/pdfjs/standard_fonts/" }).promise;
      if (L !== io) { doc.destroy(); return; }
      io.doc = doc; await disegna(io);
    } catch (e) { if (L === io) io.cont.innerHTML = `<p class="le-attesa">${T.errore}</p>`; }
  }
  async function disegna(io) {
    if (io.oss) io.oss.disconnect();
    const punto = io.cont.scrollHeight ? io.cont.scrollTop / io.cont.scrollHeight : 0;
    const v1 = (await io.doc.getPage(1)).getViewport({ scale: 1 });
    if (L !== io) return;
    const scala = Math.min(io.cont.clientWidth - 24, 900) / v1.width * io.zoom;
    io.cont.innerHTML = "";
    for (let n = 1; n <= io.doc.numPages; n++) {
      const d = document.createElement("div"); d.className = "le-pagina"; d.dataset.n = n;
      d.style.width = Math.round(v1.width * scala) + "px"; d.style.height = Math.round(v1.height * scala) + "px";
      io.cont.appendChild(d);
    }
    io.cont.scrollTop = punto * io.cont.scrollHeight;
    io.oss = new IntersectionObserver(voci => voci.forEach(async v => {
      const d = v.target; if (!v.isIntersecting || d.dataset.fatta) return;
      d.dataset.fatta = "1";
      try {
        const pag = await io.doc.getPage(Number(d.dataset.n)), vp = pag.getViewport({ scale: scala });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5), c = document.createElement("canvas");
        c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
        c.style.width = vp.width + "px"; c.style.height = vp.height + "px"; c.setAttribute("aria-hidden", "true");
        d.appendChild(c);
        await pag.render({ canvasContext: c.getContext("2d"), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
        /* testo della pagina per chi usa un lettore di schermo */
        const t = document.createElement("div"); t.className = "le-testo";
        t.textContent = T.pagina + " " + d.dataset.n + ". " + (await pag.getTextContent()).items.map(x => x.str + (x.hasEOL ? " " : "")).join("");
        d.appendChild(t);
      } catch (e) { delete d.dataset.fatta; }
    }), { root: io.cont, rootMargin: "800px 0px" });
    io.cont.querySelectorAll(".le-pagina").forEach(d => io.oss.observe(d));
  }
  function chiudi() {
    if (!L) return;
    if (L.oss) L.oss.disconnect();
    if (L.doc) L.doc.destroy();
    const da = L.da; L.box.remove(); L = null; document.body.classList.remove("con-lettore"); da.focus();
  }
  document.addEventListener("keydown", e => {
    if (!L) return;
    if (e.key === "Escape") chiudi();
    else if (e.key === "Tab") {
      const f = [...L.box.querySelectorAll("button, .le-pagine")], i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  document.querySelectorAll("button[data-pdf]").forEach(b => b.addEventListener("click", () => apri(b)));
})();
