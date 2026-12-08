/* Reading Quest: shared interface pieces (header, sheets, settings, badges, celebrations). */

const UI = (() => {
  const G = RQ.G;
  const $ = s => document.querySelector(s);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* A book can call its parts something other than chapters, e.g. {"unit":"Book","unitShort":"Book","numerals":"roman"}. */
  const toRoman = n => { let r = "", v = [[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]]; for(const [a,s] of v) while(n >= a){ r += s; n -= a; } return r; };
  // A unit with its own label in the source (e.g. Moby-Dick's "Etymology") shows that instead of a number.
  const chLabel = (book, c, short) => c.label ? c.label : `${short ? (book.unitShort || "Ch.") : (book.unit || "Chapter")} ${book.numerals === "roman" ? toRoman(c.n) : c.n}`;
  const escHTML = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

  let actx = null;
  function blip(kind){
    if(!G.settings.sound) return;
    try{
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = kind==="bad" ? [220,180] : kind==="lvl" ? [523,659,784,1047] : [660,880];
      notes.forEach((f,i) => {
        const o = actx.createOscillator(), g = actx.createGain(); o.type = "triangle"; o.frequency.value = f;
        const t = actx.currentTime + i*0.09; g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.15,t+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t+0.18);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t+0.2);
      });
    }catch(e){}
  }
  function floatXP(n, el){
    const r = el ? el.getBoundingClientRect() : {left:innerWidth/2, width:0, top:innerHeight/2};
    const f = document.createElement("div"); f.className = "float"; f.textContent = `+${n} XP`;
    f.style.left = (r.left + r.width/2) + "px"; f.style.top = (r.top - 6) + "px";
    document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
  }
  let toastT = null;
  function toast(msg){
    document.querySelectorAll(".toast").forEach(t => t.remove());
    const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role","status"); t.textContent = msg;
    document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2800);
  }

  /* Header: level, XP, badge count. Pages fill in the combo line's right side themselves. */
  let badgeTotal = () => Object.keys(G.badges).length;
  function setBadgeCounter(fn){ badgeTotal = fn; }
  function renderHUD(){
    const li = RQ.levelIdx(G.xp), L = RQ.LEVELS[li], N = RQ.LEVELS[li+1];
    $("#lvlNum").textContent = li + 1;
    $("#lvlName").textContent = L.name;
    const pct = N ? ((G.xp - L.min)/(N.min - L.min))*100 : 100;
    $("#xpfill").style.width = Math.min(100, pct) + "%";
    $("#xpbar").setAttribute("aria-valuenow", Math.round(pct));
    $("#xpTxt").textContent = N ? `${G.xp} / ${N.min} XP` : `${G.xp} XP, max level`;
    const m = RQ.mult();
    $("#comboTxt").innerHTML = `Combo <b>${G.combo}</b>${m>1 ? ` <span class="hot">×${m} XP</span>` : ""}`;
    $("#badgeCount").textContent = badgeTotal();
  }

  /* Add XP. `after` runs before saving (badge checks). Level-up shows an overlay. */
  function award(n, el, after){
    const before = RQ.levelIdx(G.xp);
    G.xp += n; floatXP(n, el); blip("good");
    if(after) after();
    RQ.saveGlobal(); renderHUD();
    const now = RQ.levelIdx(G.xp);
    if(now > before) setTimeout(() => levelUp(now), 650);
  }

  function sheet(html, cls=""){
    closeSheet();
    const s = document.createElement("div"); s.className = "scrim"; s.id = "scrim";
    s.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true">${html}<button class="btn ghost" data-close style="margin-top:16px">Close</button></div>`;
    s.addEventListener("click", e => { if(e.target===s || e.target.closest("[data-close]")) closeSheet(); });
    document.body.appendChild(s);
    const f = s.querySelector("button"); if(f) f.focus();
    return s;
  }
  function closeSheet(){ const s = $("#scrim"); if(s) s.remove(); }
  addEventListener("keydown", e => { if(e.key==="Escape"){ closeSheet(); const o = $("#overlay"); if(o) o.remove(); } });

  function applySettings(){
    const s = G.settings, r = document.documentElement;
    r.style.setProperty("--fs", s.fs + "px");
    if(s.theme==="auto") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", s.theme);
    document.body.classList.toggle("bionic", !!s.bionic);
    document.body.classList.toggle("clearfont", s.font==="clear");
  }

  /* Badges sheet. groups: [{title, badges:[...], have:{id:time}}] */
  function badgeSheet(groups){
    const all = groups.reduce((n,g) => n + g.badges.length, 0);
    const got = groups.reduce((n,g) => n + g.badges.filter(b => g.have[b.id]).length, 0);
    const body = groups.map(g => `${g.title ? `<p style="font:600 13px var(--ui);color:var(--muted);margin:20px 0 10px">${escHTML(g.title)}</p>` : ""}
      <div class="badges">${g.badges.map(b => `<div class="badge ${g.have[b.id] ? "" : "locked"}"><span class="ic">${b.ic}</span><b>${escHTML(b.name)}</b><span>${escHTML(b.d)}</span></div>`).join("")}</div>`).join("");
    sheet(`<h2>Badges (${got} of ${all})</h2>
      <p style="margin:-4px 0 14px;color:var(--muted)">Best combo: ${G.best}. Words looked up: ${Object.keys(G.words).length}. Sprints finished: ${G.sprints}.</p>${body}`);
  }

  function sw(id, on){ return `<button class="switch" role="switch" aria-checked="${on}" id="${id}"></button>`; }
  function today(){ const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }

  /* Settings sheet. onChange re-renders the page after a setting changes; onReset after a reset. */
  function settingsSheet(onChange, onReset){
    const s = G.settings;
    const sh = sheet(`<h2>Reading setup</h2>
      <div class="row"><label for="fs">Text size<small>Bigger can be easier to track</small></label>
        <input type="range" id="fs" min="16" max="26" step="1" value="${s.fs}" style="width:140px"></div>
      <div class="row"><label>Reading font<small>Serif is calmer; Clear is built for legibility</small></label><div class="seg">
        ${["serif","clear"].map(f => `<button data-font-set="${f}" aria-pressed="${s.font===f}">${f==="serif"?"Serif":"Clear"}</button>`).join("")}</div></div>
      <div class="row"><label>Bite mode<small>One paragraph at a time, earlier ones fade back</small></label>${sw("sBite",s.bite)}</div>
      <div class="row"><label>Bold word starts<small>Bolds the first part of each word to guide your eyes</small></label>${sw("sBionic",s.bionic)}</div>
      <div class="row"><label>Sounds<small>Little chimes for points</small></label>${sw("sSound",s.sound)}</div>
      <div class="row"><label>Theme</label><div class="seg">
        ${["auto","light","dark"].map(t => `<button data-theme-set="${t}" aria-pressed="${s.theme===t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join("")}</div></div>
      <div class="row"><label>Backup<small>Save your progress as a file, or load one from another device</small></label><div class="backup">
        <button class="chip" id="exportBtn">Save file</button><button class="chip" id="importBtn">Load file</button></div></div>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
      <div class="row" style="border:0"><label>Start over<small>Clears XP, badges and progress in every book</small></label><button class="chip" id="reset" style="color:var(--bad)">Reset</button></div>`);
    sh.querySelector("#fs").oninput = e => { s.fs = +e.target.value; applySettings(); RQ.saveGlobal(); };
    const tog = (id,key) => sh.querySelector("#"+id).onclick = e => { s[key] = !s[key]; e.currentTarget.setAttribute("aria-checked", s[key]); applySettings(); RQ.saveGlobal(); if(onChange) onChange(); if(key==="sound" && s.sound) blip("good"); };
    tog("sBite","bite"); tog("sBionic","bionic"); tog("sSound","sound");
    sh.querySelectorAll("[data-theme-set]").forEach(b => b.onclick = () => { s.theme = b.dataset.themeSet; sh.querySelectorAll("[data-theme-set]").forEach(x => x.setAttribute("aria-pressed", x===b)); applySettings(); RQ.saveGlobal(); });
    sh.querySelectorAll("[data-font-set]").forEach(b => b.onclick = () => { s.font = b.dataset.fontSet; sh.querySelectorAll("[data-font-set]").forEach(x => x.setAttribute("aria-pressed", x===b)); applySettings(); RQ.saveGlobal(); });

    sh.querySelector("#exportBtn").onclick = () => {
      const blob = new Blob([JSON.stringify(RQ.exportData(), null, 1)], {type:"application/json"});
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `reading-quest-progress-${today()}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast("Progress file saved.");
    };
    let pending = null;
    const ib = sh.querySelector("#importBtn"), fi = sh.querySelector("#importFile");
    ib.onclick = () => {
      if(pending){ try{ RQ.importData(pending); location.reload(); }catch(err){ toast(err.message); } return; }
      fi.click();
    };
    fi.onchange = () => {
      const f = fi.files && fi.files[0]; if(!f) return;
      f.text().then(txt => {
        let obj; try{ obj = JSON.parse(txt); }catch(e){ toast("That file couldn't be read."); return; }
        if(!obj || obj.app !== "reading-quest" || !obj.data || !obj.data["rq:global"]){ toast("This isn't a Reading Quest progress file."); return; }
        pending = obj;
        const xp = (obj.data["rq:global"].xp) || 0;
        ib.textContent = `Replace with file (${xp} XP)?`; ib.style.color = "var(--bad)";
      });
    };
    sh.querySelector("#reset").onclick = e => {
      const b = e.currentTarget;
      if(b.dataset.armed){ RQ.resetAll(); closeSheet(); if(onReset) onReset(); toast("Progress cleared."); }
      else { b.dataset.armed = "1"; b.textContent = "Tap again to confirm"; }
    };
  }

  function confetti(){
    if(reduced) return;
    const c = $("#confetti"); if(!c) return;
    const x = c.getContext("2d"); c.hidden = false;
    c.width = innerWidth*devicePixelRatio; c.height = innerHeight*devicePixelRatio; x.scale(devicePixelRatio, devicePixelRatio);
    const cs = getComputedStyle(document.documentElement);
    const cols = ["--gold","--forest","--plum","--sky"].map(v => cs.getPropertyValue(v).trim());
    const P = Array.from({length:60}, () => ({x:innerWidth/2, y:innerHeight*0.42, vx:(Math.random()-.5)*9, vy:-Math.random()*9-3, r:Math.random()*4+3, c:cols[Math.random()*4|0], a:Math.random()*6, va:(Math.random()-.5)*.4}));
    const t0 = performance.now();
    (function f(t){
      x.clearRect(0,0,innerWidth,innerHeight);
      P.forEach(p => { p.vy+=.16; p.vx*=.99; p.x+=p.vx; p.y+=p.vy; p.a+=p.va; x.save(); x.translate(p.x,p.y); x.rotate(p.a); x.fillStyle=p.c; x.globalAlpha=.75; x.beginPath(); x.ellipse(0,0,p.r,p.r/2,0,0,Math.PI*2); x.fill(); x.restore(); });
      if(t - t0 < 3200) requestAnimationFrame(f); else { x.clearRect(0,0,innerWidth,innerHeight); c.hidden = true; x.setTransform(1,0,0,1,0,0); }
    })(t0);
  }
  function overlay(html){
    const o = document.createElement("div"); o.className = "overlay"; o.id = "overlay"; o.setAttribute("role","dialog"); o.setAttribute("aria-modal","true");
    o.innerHTML = html; document.body.appendChild(o);
    o.querySelectorAll("[data-close]").forEach(b => b.onclick = () => o.remove());
    const f = o.querySelector("button"); if(f) f.focus();
    return o;
  }
  function levelUp(li){
    const L = RQ.LEVELS[li]; blip("lvl"); confetti();
    overlay(`<div class="lvlup"><div class="big">${li+1}</div><h2>Level up: ${L.name}</h2><p>${L.d}</p><button class="btn gold" data-close>Continue</button></div>`);
  }

  /* Focus sprints (shared so the timer keeps running on any page) */
  const SPRINTS = [{m:5,x:10},{m:10,x:20},{m:15,x:30},{m:25,x:50}];
  let afterSprint = null;
  function renderTimer(){
    const btn = $("#focusBtn"), txt = $("#focusTxt"); if(!btn) return;
    if(!G.sprintEnd){ txt.textContent = "Focus"; btn.classList.remove("on"); return; }
    const left = G.sprintEnd - Date.now();
    if(left <= 0){
      const p = SPRINTS.find(x => x.m===G.sprintMins) || {x:20};
      G.sprintEnd = null; G.sprints++; txt.textContent = "Focus"; btn.classList.remove("on");
      award(p.x, btn, afterSprint); toast(`Sprint finished. +${p.x} XP.`); blip("lvl");
      return;
    }
    const m = Math.floor(left/60000), s = Math.floor(left/1000)%60;
    txt.textContent = `${m}:${String(s).padStart(2,"0")}`; btn.classList.add("on");
  }
  function initSprints(check){
    afterSprint = check;
    $("#focusBtn").onclick = () => {
      if(G.sprintEnd){
        const sh = sheet(`<h2>Sprint in progress</h2><p>Stay with the text until the timer runs out.</p><button class="btn ghost" id="endSprint">Stop sprint (no XP)</button>`);
        sh.querySelector("#endSprint").onclick = () => { G.sprintEnd = null; RQ.saveGlobal(); closeSheet(); renderTimer(); };
        return;
      }
      const sh = sheet(`<h2>Focus sprint</h2><p style="margin:-4px 0 14px;color:var(--muted)">Pick a length and read until the timer ends.</p>
        <div class="sprints">${SPRINTS.map(p => `<button class="btn ghost" data-sp="${p.m}">${p.m} min <span class="pts">+${p.x}</span></button>`).join("")}</div>`);
      sh.querySelectorAll("[data-sp]").forEach(b => b.onclick = () => { G.sprintMins = +b.dataset.sp; G.sprintEnd = Date.now() + G.sprintMins*60000; RQ.saveGlobal(); closeSheet(); renderTimer(); toast(`Sprint started: ${G.sprintMins} minutes.`); });
    };
    renderTimer();
    setInterval(() => { if(G.sprintEnd) renderTimer(); }, 1000);
  }

  /* Global badge rules. anyStepDone: whether any step in any loaded book is finished. */
  function unlockGlobal(id){
    if(G.badges[id]) return;
    G.badges[id] = Date.now();
    const b = RQ.GLOBAL_BADGES.find(x => x.id===id);
    setTimeout(() => toast(`${b.ic} Badge unlocked: ${b.name}`), 400);
  }
  function checkGlobalBadges(anyStepDone){
    if(anyStepDone) unlockGlobal("first");
    if(G.best >= 3) unlockGlobal("combo3");
    if(G.best >= 5) unlockGlobal("combo5");
    const w = Object.keys(G.words).length;
    if(w >= 5) unlockGlobal("words5"); if(w >= 15) unlockGlobal("words15");
    if(G.sprints >= 1) unlockGlobal("sprint");
  }

  return {$, reduced, escHTML, chLabel, blip, floatXP, toast, renderHUD, setBadgeCounter, award, sheet, closeSheet, applySettings,
    badgeSheet, settingsSheet, confetti, overlay, levelUp, renderTimer, initSprints, checkGlobalBadges};
})();
