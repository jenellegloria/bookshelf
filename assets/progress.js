/* Reading Quest: shared progress (save/load, XP, levels, global badges, backup).
   Storage keys:
     rq:global          XP, combo, words looked up, sprints, global badges, settings
     rq:book:<book-id>  current chapter, per-chapter progress, that book's badges
   The prototype saved everything under "hwt-ch1-v1". That data is copied into the
   new keys once, on first load. The old key is left in place untouched, as a backup. */

const RQ = (() => {
  const GLOBAL_KEY = "rq:global";
  const BOOK_PREFIX = "rq:book:";
  const LEGACY_KEY = "hwt-ch1-v1";
  const LEGACY_BOOK = "dewey-how-we-think";
  const LEGACY_CH1_STEPS = 16; // Dewey Ch. 1 length, used only to read the oldest save format

  const LEVELS = [
    {min:0,    name:"Daydreamer",            d:"Thought in its loosest sense."},
    {min:50,   name:"Storyteller",           d:"Ideas that hang together on a continuous thread."},
    {min:130,  name:"Believer",              d:"Belief resting upon some basis."},
    {min:240,  name:"Questioner",            d:"Asking what the grounds for a belief are."},
    {min:380,  name:"Reflective thinker",    d:"Active, persistent, and careful consideration."},
    {min:540,  name:"Forked-road navigator", d:"At the fork, looking before choosing a road."},
    {min:720,  name:"Sign reader",           d:"One thing standing for another."},
    {min:920,  name:"Idol hunter",           d:"Bacon's idols: the sources of false belief."},
    {min:1150, name:"Inference tester",      d:"Every inference a tested inference."},
    {min:1400, name:"Trained mind",          d:"Tested beliefs over guesses."},
    {min:1700, name:"Wonder keeper",         d:"Curiosity kept, not blunted."},
    {min:2050, name:"Steady course",         d:"Many ideas, one direction."},
    {min:2450, name:"Slow but sure",         d:"Impressions that sink in and accumulate."},
    {min:2850, name:"Independent thinker",   d:"“Does it satisfy the inherent conditions of the problem?”"},
    {min:3300, name:"Process over product",  d:"The habit matters more than the answer."},
    {min:3800, name:"Disciplined mind",      d:"Power at command, not drill."},
    {min:4400, name:"Problem finder",        d:"Thinking begins in a felt difficulty."},
    {min:5000, name:"Hypothesis holder",     d:"A suggested meaning, held in suspense."},
    {min:5700, name:"Judge",                 d:"Weighing the claims and deciding the issue."},
    {min:6400, name:"Concept builder",       d:"Meanings made definite and stable."},
    {min:7200, name:"Working balance",       d:"Practical and theoretical, each in its place."},
    {min:8000, name:"Experimenter",          d:"Produce the cases; don't wait for them."},
    {min:8900, name:"Play into work",        d:"Meanings fitted to real materials."},
    {min:9800, name:"Exact speaker",         d:"Words used to fix a meaning precisely."},
    {min:10800, name:"Observer",             d:"Observation as active search."},
    {min:11900, name:"Playful and serious",  d:"The ideal mental condition."},
    // Added with Meditations, Talks to Teachers, Moby-Dick and Pride and Prejudice (Dec 2026).
    // The gaps grow on purpose: later levels take longer.
    {min:13100, name:"First impressions",    d:"Austen's first title: judgements formed too quickly."},
    {min:14500, name:"Loomings",             d:"The first sense of a voyage ahead."},
    {min:16100, name:"Beats of attention",   d:"Attention renewed again and again, never held still."},
    {min:17900, name:"Hooks to fish it up",  d:"Ideas tied to many others, so they can be recalled."},
    {min:19900, name:"Gam",                  d:"Two ships stopping at sea to trade news."},
    {min:22100, name:"Extensive reader",     d:"“The improvement of her mind by extensive reading.”"},
    {min:24600, name:"No exceptions",        d:"A new habit kept without a single lapse."},
    {min:27400, name:"Retreat within",       d:"The quietest place to withdraw to is one's own soul."},
    {min:30500, name:"Mast-head watcher",    d:"A long lookout kept without drifting off."},
    {min:34000, name:"Candid judge",         d:"Ready to think well of others, and to look again."},
    {min:37900, name:"Second wind",          d:"Effort carried past the first layer of fatigue."},
    {min:42200, name:"Keeps its colour",     d:"Like the emerald, good whatever anyone says."},
    {min:47000, name:"Slow-sinking line",    d:"Attention let out steadily, not all at once."},
    {min:52300, name:"Citadel keeper",       d:"A mind free from passions is a refuge."},
    {min:58200, name:"Till this moment",     d:"“Till this moment I never knew myself.”"},
    {min:64800, name:"Whole drama",          d:"Three acts can be the whole play."}
  ];

  const GLOBAL_BADGES = [
    {id:"first",   ic:"👣", name:"First step",     d:"Finish one step"},
    {id:"combo3",  ic:"🔥", name:"On a roll",      d:"3 first-try answers in a row"},
    {id:"combo5",  ic:"☄️", name:"Hot streak",     d:"5 first-try answers in a row"},
    {id:"words5",  ic:"🔎", name:"Word collector", d:"Look up 5 words"},
    {id:"words15", ic:"📚", name:"Lexicon",        d:"Look up 15 words"},
    {id:"sprint",  ic:"⏱",  name:"Locked in",      d:"Finish a focus sprint"}
  ];
  const GLOBAL_IDS = GLOBAL_BADGES.map(b => b.id);

  const freshProg = () => ({step:0, revealed:{}, read:{}, quiz:{}, wrong:{}, intro:true, chapterBonus:false});
  const defaultSettings = () => ({fs:19, bite:true, bionic:false, sound:false, theme:"auto", font:"serif"});
  const defaultGlobal = () => ({v:1, xp:0, combo:0, best:0, words:{}, sprints:0, sprintEnd:null, sprintMins:0, badges:{}, settings:defaultSettings()});
  const defaultBook = () => ({v:1, ch:0, prog:{}, badges:{}});

  function read(key){ try{ const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; }catch(e){ return null; } }
  function write(key, val){ try{ localStorage.setItem(key, JSON.stringify(val)); return true; }catch(e){ return false; } }

  function normGlobal(o){
    const g = Object.assign(defaultGlobal(), o || {});
    g.settings = Object.assign(defaultSettings(), (o && o.settings) || {});
    ["words","badges"].forEach(k => { if(!g[k] || typeof g[k] !== "object") g[k] = {}; });
    return g;
  }
  function normBook(o){
    const b = Object.assign(defaultBook(), o || {});
    ["prog","badges"].forEach(k => { if(!b[k] || typeof b[k] !== "object") b[k] = {}; });
    if(!(b.ch >= 0)) b.ch = 0;
    return b;
  }

  /* Old badge ids → new. Ch. 1 used "sec0".."sec3" and "chapter"; later chapters "c2s0", "chapter2". */
  function mapLegacyBadge(id){
    let m;
    if((m = id.match(/^sec(\d+)$/))) return "c1s" + m[1];
    if(id === "chapter") return "ch1";
    if((m = id.match(/^chapter(\d+)$/))) return "ch" + m[1];
    return id;
  }

  /* Copy the prototype's save into the new keys. Same logic as the prototype's merge(). */
  function migrateLegacy(){
    const o = read(LEGACY_KEY);
    if(!o || typeof o !== "object") return null;
    const g = normGlobal({xp:o.xp, combo:o.combo, best:o.best, words:o.words, sprints:o.sprints,
      sprintEnd:o.sprintEnd, sprintMins:o.sprintMins, settings:o.settings});
    g.badges = {};
    const b = defaultBook();
    b.ch = o.ch || 0;
    if(o.prog && typeof o.prog === "object"){
      Object.keys(o.prog).forEach(k => { b.prog[k] = Object.assign(freshProg(), o.prog[k]); });
    } else if(o.quiz){
      // Oldest format: Ch. 1 progress sat at the top level.
      b.prog[0] = {step:o.step||0, revealed:o.revealed||{}, read:o.read||{}, quiz:o.quiz||{}, wrong:o.wrong||{},
        intro:o.intro===undefined ? false : !!o.intro, chapterBonus:!!o.chapterBonus};
      if(Object.keys(o.quiz).length >= LEGACY_CH1_STEPS) b.ch = 1;
    }
    Object.keys(o.badges || {}).forEach(id => {
      const nid = mapLegacyBadge(id);
      if(GLOBAL_IDS.includes(nid)) g.badges[nid] = o.badges[id]; else b.badges[nid] = o.badges[id];
    });
    g.migratedFrom = LEGACY_KEY;
    write(BOOK_PREFIX + LEGACY_BOOK, b);
    write(GLOBAL_KEY, g);
    return g;
  }

  function loadGlobal(){
    const g = read(GLOBAL_KEY);
    if(g) return normGlobal(g);
    const m = migrateLegacy();
    return m ? normGlobal(m) : defaultGlobal();
  }
  const G = loadGlobal();

  const saveGlobal = () => write(GLOBAL_KEY, G);
  const loadBook = id => normBook(read(BOOK_PREFIX + id));
  const saveBook = (id, b) => write(BOOK_PREFIX + id, b);
  // Progress is kept by chapter position. If labelled units were added before Chapter 1 (book.lead) after a
  // reader started, move their saved chapters along so nothing is lost or misplaced. Runs once per change.
  function alignBook(id, b, book){
    const lead = book.lead || 0, had = b.lead || 0;
    if(lead === had) return b;
    if(Object.keys(b.prog).length){
      const d = lead - had, np = {};
      Object.keys(b.prog).forEach(k => { if(+k + d >= 0) np[+k + d] = b.prog[k]; });
      b.prog = np; b.ch = Math.max(0, (b.ch || 0) + d);
    }
    b.lead = lead; saveBook(id, b);
    return b;
  }

  const levelIdx = xp => { let i = 0; LEVELS.forEach((l,k) => { if(xp >= l.min) i = k; }); return i; };
  const mult = () => G.combo >= 5 ? 2 : G.combo >= 3 ? 1.5 : 1;

  /* Backup: every rq:* key, plus the legacy key if present. */
  function exportData(){
    const data = {};
    try{
      for(let i = 0; i < localStorage.length; i++){
        const k = localStorage.key(i);
        if(k && k.startsWith("rq:")) data[k] = read(k);
      }
    }catch(e){}
    return {app:"reading-quest", format:1, exported:new Date().toISOString(), data};
  }
  function importData(obj){
    if(!obj || obj.app !== "reading-quest" || !obj.data || typeof obj.data !== "object") throw new Error("This isn't a Reading Quest progress file.");
    const keys = Object.keys(obj.data).filter(k => k.startsWith("rq:"));
    if(!keys.includes(GLOBAL_KEY)) throw new Error("This file has no progress in it.");
    try{
      for(let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if(k && k.startsWith("rq:")) localStorage.removeItem(k); }
    }catch(e){}
    keys.forEach(k => write(k, obj.data[k]));
  }
  function resetAll(){
    const keep = G.settings;
    try{
      for(let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if(k && k.startsWith("rq:book:")) localStorage.removeItem(k); }
    }catch(e){}
    Object.keys(G).forEach(k => delete G[k]);
    Object.assign(G, defaultGlobal(), {settings:keep, migratedFrom:LEGACY_KEY});
    saveGlobal();
  }

  return {G, LEVELS, GLOBAL_BADGES, freshProg, saveGlobal, loadBook, saveBook, alignBook, levelIdx, mult, exportData, importData, resetAll};
})();
