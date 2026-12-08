/* Reading Quest: the reader. Loads books/<id>.json from ?book=<id>. */

(async () => {
  const G = RQ.G, {$, reduced} = UI;
  const main = $("#main");
  const bookId = new URLSearchParams(location.search).get("book") || "";

  UI.applySettings();

  function fail(msg){
    $("#chapters").innerHTML = `<a class="chtab home" href="index.html">← Library</a>`;
    main.innerHTML = `<p class="notice">${msg} <a href="index.html">Back to the library</a>.</p>`;
    UI.renderHUD();
  }
  if(!/^[a-z0-9-]+$/.test(bookId)) return fail("No book chosen.");

  let BOOK;
  try{
    const r = await fetch(`books/${bookId}.json`, {cache: "no-cache"});
    if(!r.ok) throw new Error(r.status);
    BOOK = await r.json();
  }catch(e){ return fail("That book couldn't be loaded."); }

  const CHAPTERS = BOOK.chapters;
  const L = (c, short) => UI.chLabel(BOOK, c, short);
  const BITE = BOOK.bite || "paragraph";
  const B = RQ.alignBook(bookId, RQ.loadBook(bookId), BOOK);
  if(!(B.ch < CHAPTERS.length)) B.ch = 0;
  document.title = `${BOOK.title}: Reading Quest`;

  let STEPS, SECTIONS, P;
  function setChapter(c){ B.ch = c; if(!B.prog[c]) B.prog[c] = RQ.freshProg(); P = B.prog[c]; STEPS = CHAPTERS[c].steps; SECTIONS = CHAPTERS[c].sections; }
  const save = () => { RQ.saveBook(bookId, B); RQ.saveGlobal(); };
  const chDone = c => !!B.prog[c] && CHAPTERS[c].steps.every((_,i) => B.prog[c].quiz[i]);
  const doneCount = () => STEPS.filter((_,i) => P.quiz[i]).length;
  const anyDone = () => Object.values(B.prog).some(p => Object.keys(p.quiz || {}).length);
  const secId = si => `c${CHAPTERS[B.ch].n}s${si}`;
  const chapId = () => CHAPTERS[B.ch].id || `ch${CHAPTERS[B.ch].n}`;
  const bookBadgeCount = () => (BOOK.badges || []).filter(b => B.badges[b.id]).length;
  UI.setBadgeCounter(() => Object.keys(G.badges).length + bookBadgeCount());

  function unlockBook(id){
    if(B.badges[id]) return;
    const b = (BOOK.badges || []).find(x => x.id===id); if(!b) return;
    B.badges[id] = Date.now();
    setTimeout(() => UI.toast(`${b.ic} Badge unlocked: ${b.name}`), 400);
  }
  function checkBadges(){
    UI.checkGlobalBadges(anyDone());
    SECTIONS.forEach((_,si) => { if(STEPS.some(st => st.sec===si) && STEPS.every((st,i) => st.sec!==si || P.quiz[i])) unlockBook(secId(si)); });
    if(doneCount()===STEPS.length) unlockBook(chapId());
  }
  const award = (n, el) => { UI.award(n, el, checkBadges); RQ.saveBook(bookId, B); };

  /* ---------- Text processing ---------- */
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function bionic(html){
    return html.split(/(<[^>]+>)/).map(seg => seg.startsWith("<") ? seg :
      seg.replace(/[A-Za-z’'-]+/g, w => { const n = Math.max(1, Math.ceil(w.length*0.45)); return `<b class="bio">${w.slice(0,n)}</b>${w.slice(n)}`; })
    ).join("");
  }
  function paraHTML(p, st, used, isNew){
    // A bite can be a group of short paragraphs (dialogue), shown together.
    if(Array.isArray(p)) return `<div class="bite${isNew ? " new" : ""}">${p.map(q => paraHTML(q, st, used, false)).join("")}</div>`;
    let t = typeof p==="string" ? p : p.t;
    const cls = [typeof p==="string" ? "" : p.cls, isNew ? "new" : ""].join(" ").trim();
    Object.keys(st.words || {}).forEach(w => {
      if(used.has(w)) return;
      const re = new RegExp(`(?<!\\p{L})(${esc(w)})(?!\\p{L})`, "iu");
      const parts = t.split(/(<[^>]+>)/);
      for(let k = 0; k < parts.length; k++){
        if(parts[k].startsWith("<")) continue;
        if(re.test(parts[k])){
          parts[k] = parts[k].replace(re, `<button class="gl${G.words[w] ? " seen" : ""}" data-w="${UI.escHTML(w)}">$1</button>`);
          used.add(w); break;
        }
      }
      t = parts.join("");
    });
    if(G.settings.bionic) t = bionic(t);
    return `<p class="${cls}">${t}</p>`;
  }

  /* ---------- Rendering ---------- */
  function renderHUD(){
    UI.renderHUD();
    $("#stepsTxt").textContent = `${L(CHAPTERS[B.ch], true)}: ${doneCount()} of ${STEPS.length} steps`;
  }
  function renderTrail(){
    $("#chapters").innerHTML = `<a class="chtab home" href="index.html" aria-label="Back to library">← Library</a>` +
      CHAPTERS.map((c,k) => `<button class="chtab" data-ch="${k}" aria-current="${k===B.ch}">${L(c, true)}${chDone(k) ? " ✓" : ""}${k===B.ch && c.title ? ": " + c.title : ""}</button>`).join("");
    const ct = $("#chapters [aria-current=true]"); if(ct) ct.scrollIntoView({inline:"nearest", block:"nearest"});
    let h = "";
    STEPS.forEach((st,i) => {
      if(i > 0){
        if(st.sec !== STEPS[i-1].sec) h += `<div class="secbreak" aria-hidden="true"><i></i><span>§${st.sec+1}</span></div>`;
        else h += `<div class="link ${P.quiz[i-1] && P.quiz[i] ? "done" : ""}"></div>`;
      } else h += `<div class="secbreak" aria-hidden="true"><i></i><span>§1</span></div>`;
      const cls = ["dot", P.quiz[i] ? "done" : "", i===P.step ? "cur" : ""].join(" ");
      h += `<button class="${cls}" data-go="${i}" aria-label="Step ${i+1}${P.quiz[i] ? ", done" : ""}" ${i===P.step ? 'aria-current="step"' : ""}>${P.quiz[i] ? "✓" : i+1}</button>`;
    });
    $("#trail").innerHTML = h;
    const cur = $("#trail .cur"); if(cur) cur.scrollIntoView({inline:"center", block:"nearest", behavior: reduced ? "auto" : "smooth"});
  }
  function renderStep(newPara){
    const i = P.step, st = STEPS[i], total = st.paras.length;
    const read = !!P.read[i], done = !!P.quiz[i];
    // A rewritten question has q.rev > 1. Wrong answers saved against an older version point at
    // different options, so they're cleared. Whether the step was completed is kept.
    // Some steps have no question: there, "I've read this" completes the step.
    if(st.q){ const qrev = st.q.rev || 1; P.qrev = P.qrev || {};
      if((P.qrev[i] || 1) !== qrev){ P.wrong[i] = []; P.qrev[i] = qrev; save(); } }
    const rev = (G.settings.bite && !read && !done) ? Math.min(total, P.revealed[i] || 1) : total;
    let h = "";
    if(P.intro && i===0){
      h += `<section class="intro">
        <h2>${L(CHAPTERS[B.ch])}${CHAPTERS[B.ch].title ? ": " + CHAPTERS[B.ch].title : ""}</h2>
        <ul>
          <li>${STEPS.length} short steps, about 2 minutes each.</li>${B.ch>0 ? "<li>Your XP, level, combo, and badges carry over.</li>" : ""}
          <li>${STEPS.some(s => s.q) ? "Read a bite, answer one question, earn XP and level up." : "Read each step, earn XP and level up."}</li>
          <li>Underlined words are tappable definitions (+2 XP each).</li>
        </ul>
        <button class="btn gold" id="introGo">Start reading <span class="pts">+5 XP</span></button>
      </section>`;
    }
    // Some books have no step headings or section titles (only the author's text is shown).
    const secT = SECTIONS[st.sec].title;
    h += `<article class="card" aria-labelledby="${st.note ? "noteH" : "whereH"}">
      <p class="where" id="whereH">Step ${i+1} of ${STEPS.length}${secT ? `, section ${st.sec+1}: ${secT}` : ""}</p>
      ${st.note ? `<h2 class="note" id="noteH">${st.note}</h2>` : ""}
      <div class="text${rev<total ? " biting" : ""}">`;
    const used = new Set();
    st.paras.slice(0, rev).forEach((p,k) => { h += paraHTML(p, st, used, newPara && k===rev-1); });
    h += `</div>`;
    if(!read && !done){
      if(rev < total) h += `<button class="btn ghost" id="more">Next ${BITE} <span class="pts">+1</span></button><p class="progress-mini">${BITE[0].toUpperCase() + BITE.slice(1)} ${rev} of ${total}</p>`;
      else h += `<button class="btn" id="readDone">I've read this <span class="pts">+10 XP</span></button>`;
    }
    if((read || done) && st.q) h += quizHTML(i);
    h += `</article>
    <div class="nav">
      <button class="btn ghost" id="prev" ${i===0 ? "disabled style='opacity:.4'" : ""}>Back</button>
      ${(i===STEPS.length-1 && CHAPTERS[B.ch+1])
        ? `<button class="btn ${done ? "" : "ghost"}" id="nextChNav">${L(CHAPTERS[B.ch+1])}</button>`
        : `<button class="btn ${done ? "" : "ghost"}" id="next" ${i===STEPS.length-1 ? "disabled style='opacity:.4'" : ""}>${done ? "Next step" : "Skip ahead"}</button>`}
    </div>
    <p class="credit">Text: ${BOOK.author}, <em>${BOOK.title}</em>${BOOK.translator ? `, translated by ${BOOK.translator}` : ""} (${BOOK.yearLabel || BOOK.year}), public domain, via <a href="${BOOK.source}" target="_blank" rel="noopener">${BOOK.sourceName || "Project Gutenberg"}</a>. ${BOOK.creditNote || "Long paragraphs are split into bites; the words are the author's."}</p>`;
    main.innerHTML = h;
    if(newPara){ const n = main.querySelector(".new"); if(n) n.scrollIntoView({block:"nearest", behavior: reduced ? "auto" : "smooth"}); }
  }
  // Same shuffle as the prototype, so answer order doesn't change for existing readers.
  function optOrder(n, seed){
    const a = [...Array(n).keys()]; let s = seed*9301 + 49297;
    for(let k = n-1; k > 0; k--){ s = (s*233280 + 12345) % 2147483647; const j = s % (k+1); [a[k],a[j]] = [a[j],a[k]]; }
    return a;
  }
  function quizHTML(i){
    const st = STEPS[i], q = st.q, done = P.quiz[i], wrong = P.wrong[i] || [];
    let h = `<section class="quiz" id="quiz"><h3>Quick check ${done ? "" : `<span style="font-weight:500;color:var(--muted)">(+${Math.round(15*RQ.mult())} XP first try)</span>`}</h3><p class="q">${q.q}</p>`;
    optOrder(q.o.length, (B.ch+1)*131 + i*17 + 7).forEach(k => { const o = q.o[k];
      const c = done && k===q.a ? "right" : wrong.includes(k) ? "wrong" : "";
      h += `<button class="opt ${c}" data-opt="${k}" ${done || wrong.includes(k) ? "disabled" : ""}>${o}</button>`;
    });
    if(!done && wrong.length) h += `<p class="hint">Not quite. Try again.</p>`;
    if(done) h += `<div class="why">${q.why}</div>`;
    return h + `</section>`;
  }
  function renderAll(){ renderHUD(); renderTrail(); renderStep(); }

  /* ---------- Actions ---------- */
  function go(i){ P.step = Math.max(0, Math.min(STEPS.length-1, i)); save(); renderTrail(); renderStep(); scrollTo({top:0, behavior: reduced ? "auto" : "smooth"}); }
  function toChapter(c){ setChapter(c); save(); renderAll(); scrollTo({top:0, behavior: reduced ? "auto" : "smooth"}); }

  main.addEventListener("click", e => {
    const t = e.target.closest("button"); if(!t) return;
    const i = P.step;
    if(t.id==="introGo"){ P.intro = false; award(5, t); renderStep(); return; }
    if(t.id==="more"){ P.revealed[i] = (P.revealed[i] || 1) + 1; G.xp += 1; UI.floatXP(1, t); UI.blip("good"); save(); renderHUD(); renderStep(true); return; }
    if(t.id==="readDone" && !STEPS[i].q){ P.read[i] = true; P.quiz[i] = "read"; award(10, t); stepDone(i); return; }
    if(t.id==="readDone"){ P.read[i] = true; award(10, t); renderStep(); const q = $("#quiz"); if(q) q.scrollIntoView({block:"start", behavior: reduced ? "auto" : "smooth"}); return; }
    if(t.id==="nextChNav") return toChapter(B.ch+1);
    if(t.id==="prev") return go(i-1);
    if(t.id==="next") return go(i+1);
    if(t.classList.contains("gl")) return openGloss(t.dataset.w, t);
    if(t.dataset.opt !== undefined){
      const k = +t.dataset.opt, q = STEPS[i].q;
      if(k===q.a){
        const first = !(P.wrong[i] || []).length;
        if(first){ G.combo++; G.best = Math.max(G.best, G.combo); }
        const pts = first ? Math.round(15*RQ.mult()) : 5;
        P.quiz[i] = first ? "first" : "second";
        P.read[i] = true;
        award(pts, t);
        stepDone(i);
        const w = main.querySelector(".why"); if(w) w.scrollIntoView({block:"nearest", behavior: reduced ? "auto" : "smooth"});
      } else {
        P.wrong[i] = [...(P.wrong[i] || []), k]; G.combo = 0; UI.blip("bad"); save(); renderHUD();
        renderStep(); const opt = main.querySelector(`[data-opt="${k}"]`); if(opt) opt.classList.add("shake");
      }
    }
  });
  function stepDone(i){
    renderTrail(); renderStep(); renderHUD();
    if(doneCount()===STEPS.length && !P.chapterBonus){ P.chapterBonus = true; save(); setTimeout(() => { award(50, null); setTimeout(finale, 900); }, 900); }
    else { const si = STEPS[i].sec; if(STEPS.every((st,j) => st.sec!==si || P.quiz[j])) setTimeout(() => UI.toast(`Section ${si+1} done. Good moment to stand up and stretch.`), 1600); }
  }
  $("#chapters").addEventListener("click", e => { const b = e.target.closest("[data-ch]"); if(b) toChapter(+b.dataset.ch); });
  $("#trail").addEventListener("click", e => { const d = e.target.closest("[data-go]"); if(d) go(+d.dataset.go); });

  function openGloss(w, el){
    const def = STEPS[P.step].words[w];
    const fresh = !G.words[w];
    UI.sheet(`<div class="glossbox"><h2>${UI.escHTML(w)}</h2><p>${def}</p>${fresh ? `<p style="color:var(--gold);font-weight:700">+2 XP</p>` : ""}</div>`);
    if(fresh){ G.words[w] = true; el.classList.add("seen"); award(2, el); }
  }
  $("#badgeBtn").onclick = () => UI.badgeSheet([
    {title:"", badges:RQ.GLOBAL_BADGES, have:G.badges},
    {title:BOOK.title, badges:BOOK.badges || [], have:B.badges}
  ]);
  $("#setBtn").onclick = () => UI.settingsSheet(() => renderStep(), () => { location.reload(); });

  function finale(){
    UI.confetti(); UI.blip("lvl");
    const c = CHAPTERS[B.ch], nx = CHAPTERS[B.ch+1];
    const o = UI.overlay(`<div class="lvlup"><div class="big">🏆</div><h2>${L(c)} cleared</h2>
      <div class="stats"><div><b>${G.xp}</b><span>XP</span></div><div><b>${G.best}</b><span>Best combo</span></div><div><b>${Object.keys(G.words).length}</b><span>Words</span></div></div>
      ${nx ? `<button class="btn gold" id="nextCh" style="margin-bottom:10px">Start ${L(nx)}</button>`
           : (c.next ? `<p style="font-size:15px">${L({n: c.n+1})}, “${c.next},” isn't in the app yet.</p>` : `<p style="font-size:15px">That's the end of the book.</p>`)}
      ${nx ? `<button class="btn ghost" data-close>Done</button>` : `<a class="btn gold" href="index.html" style="text-decoration:none">Back to library</a>`}</div>`);
    const nb = o.querySelector("#nextCh"); if(nb) nb.onclick = () => { o.remove(); toChapter(B.ch+1); };
  }

  /* ---------- Boot ---------- */
  setChapter(B.ch);
  UI.initSprints(checkBadges);
  renderAll();
  save();
})();
