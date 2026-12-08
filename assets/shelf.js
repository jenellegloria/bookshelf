/* Reading Quest: the library shelf. */

(async () => {
  const G = RQ.G, {$, escHTML} = UI;
  UI.applySettings();
  $("#stepsTxt").textContent = "";

  let books = [];
  try{
    const idx = await (await fetch("books/index.json", {cache: "no-cache"})).json();
    books = await Promise.all(idx.books.map(async e => {
      try{ const b = await (await fetch(`books/${e.file}`, {cache: "no-cache"})).json(); return b; }catch(err){ return null; }
    }));
    books = books.filter(Boolean);
  }catch(e){
    $("#shelf").innerHTML = `<p class="notice">The library couldn't be loaded.</p>`;
  }

  const stores = Object.fromEntries(books.map(b => [b.id, RQ.alignBook(b.id, RQ.loadBook(b.id), b)]));
  const bookBadges = () => books.reduce((n,b) => n + (b.badges || []).filter(x => stores[b.id].badges[x.id]).length, 0);
  UI.setBadgeCounter(() => Object.keys(G.badges).length + bookBadges());
  const anyDone = () => books.some(b => Object.values(stores[b.id].prog).some(p => Object.keys(p.quiz || {}).length));

  function render(){
    UI.renderHUD();
    $("#shelf").innerHTML = books.map(b => {
      const s = stores[b.id];
      const total = b.chapters.reduce((n,c) => n + c.steps.length, 0);
      const done = b.chapters.reduce((n,c,k) => n + c.steps.filter((_,i) => s.prog[k] && s.prog[k].quiz[i]).length, 0);
      const started = done > 0 || Object.keys(s.prog).length > 0;
      const ch = b.chapters[s.ch] || b.chapters[0];
      const pct = total ? Math.round(done/total*100) : 0;
      return `<a class="book" href="reader.html?book=${encodeURIComponent(b.id)}">
        <h2>${escHTML(b.title)}</h2>
        <p class="by">${escHTML(b.byline || `${b.author}, ${b.year}`)} · ${b.chapters.length - (b.lead || 0)} ${b.chapters.length - (b.lead || 0) === 1 ? (b.unit || "Chapter").toLowerCase() : (b.unitPlural || "chapters")}</p>
        <div class="meta"><span>${started ? `${UI.chLabel(b, ch, true)}${ch.title ? ": " + escHTML(ch.title) : ""}` : "Not started"}</span><span><b>${done}</b> of ${total} steps</span></div>
        <div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
        <span class="btn ${started ? "gold" : "ghost"}">${started ? "Continue" : "Start"}</span>
      </a>`;
    }).join("");
  }

  $("#badgeBtn").onclick = () => UI.badgeSheet([
    {title:"", badges:RQ.GLOBAL_BADGES, have:G.badges},
    ...books.map(b => ({title:b.title, badges:b.badges || [], have:stores[b.id].badges}))
  ]);
  $("#setBtn").onclick = () => UI.settingsSheet(null, () => location.reload());
  UI.initSprints(() => UI.checkGlobalBadges(anyDone()));
  render();
})();
