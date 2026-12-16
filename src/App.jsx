import React, { useState, useMemo } from "react";

/* ============================================================
   RANCHING IN A NEW CLIMATE
   Weaning & Feeding Decision Tool — Texas A&M AgriLife Extension
   ============================================================ */

// ---- Texas A&M maroon palette ----
const C = {
  maroon: "#500000", maroon2: "#6B1A1A", gold: "#E8C9A0", goldInk: "#8A5D25",
  ink: "#2E2422", paper: "#F7F3F1", paperWarm: "#F3E9E6", line: "#E3D7D2",
  green: "#6B7A4F", greenInk: "#4A5A34", coral: "#A52A2A", teal: "#7C2929",
  slate: "#6E5A55", mute: "#8A7D77",
};

const fmt = (n) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString();
const fmtNum = (n) => Math.round(n).toLocaleString();

// ============================================================
// ECONOMIC ENGINE  (from the Extension publications, corrected)
// ============================================================
// effective $/lb after a price slide: heavier calves bring less per pound
function slidePrice(price, wt, baseWt, slide, useSlide) {
  if (!useSlide) return price;
  return Math.max(0.5, price - slide * (wt - baseWt) / 100);
}
function weaningStrategies(s) {
  // s: calfWt, price, adgFed, adgCow, feedDays, calfFeedPerDay, cowSuppPerDay, slide, useSlide
  const px = (wt) => slidePrice(s.price, wt, s.calfWt, s.slide, s.useSlide);
  const A = { key: "sell", label: "Wean & sell now", weight: s.calfWt, cost: 0 };
  A.price = px(A.weight); A.revenue = A.weight * A.price; A.net = A.revenue - A.cost;

  const wtB = s.calfWt + s.adgFed * s.feedDays;
  const costB = s.calfFeedPerDay * s.feedDays;
  const B = { key: "feed", label: "Wean, retain & feed", weight: wtB, cost: costB, price: px(wtB) };
  B.revenue = wtB * B.price; B.net = B.revenue - B.cost;

  const wtC = s.calfWt + s.adgCow * s.feedDays;
  const costC = s.cowSuppPerDay * s.feedDays;
  const C2 = { key: "cow", label: "Leave calf on cow", weight: wtC, cost: costC, price: px(wtC) };
  C2.revenue = wtC * C2.price; C2.net = C2.revenue - C2.cost;

  return [A, B, C2];
}
// break-even sale price ($/lb) that makes retaining & feeding equal to selling now
function retainBreakeven(s) {
  return (s.calfWt * s.price + s.calfFeedPerDay * s.feedDays) / (s.calfWt + s.adgFed * s.feedDays);
}
function feedingScenarios(s) {
  // s: fullHerd, reducedHerd, fullFeedPerDay, calvingRate, calfValue, cowCost, feedDays
  const defs = [
    { key: "destock", label: "Reduce herd, no feeding", cows: s.reducedHerd, feedShare: 0, note: "Graze standing forage only" },
    { key: "f25", label: "Keep herd, feed 25%", cows: s.fullHerd, feedShare: 0.25, note: "Some grazing; pasture pressure building" },
    { key: "f50", label: "Keep herd, feed 50%", cows: s.fullHerd, feedShare: 0.50, note: "Overusing better grasses" },
    { key: "f100", label: "Keep herd, feed 100%", cows: s.fullHerd, feedShare: 1.00, note: "Sacrifice pasture; topsoil at risk" },
  ];
  return defs.map((d) => {
    const feedCost = d.cows * s.fullFeedPerDay * d.feedShare * s.feedDays;
    const calfInc = d.cows * s.calvingRate * s.calfValue;
    const cowCostTot = d.cows * s.cowCost;
    // range-damage cost: only the heaviest-feed paths bare the ground; amortized restoration
    let rangeCost = 0;
    if (s.useRange) {
      if (d.feedShare >= 1.0) rangeCost = s.rangeDamage;       // sacrifice pasture
      else if (d.feedShare >= 0.5) rangeCost = s.rangeDamage * 0.4; // heavy but not total
      else if (d.feedShare >= 0.25) rangeCost = s.rangeDamage * 0.15;
    }
    return { ...d, feedCost, calfInc, cowCostTot, rangeCost, profit: calfInc - cowCostTot - feedCost - rangeCost };
  });
}
// break-even feeding duration: how long a bigger herd (fed 25%) beats a reduced herd
function feedingBreakevenDays(s) {
  const extraCows = s.fullHerd - s.reducedHerd;
  const extraCalves = extraCows * s.calvingRate;
  const extraRev = extraCalves * s.calfValue;
  const extraCowCost = extraCows * s.cowCost;
  const dailyFeed = s.fullHerd * s.fullFeedPerDay * 0.25;
  return dailyFeed > 0 ? (extraRev - extraCowCost) / dailyFeed : 0;
}

export default function App() {
  const [tab, setTab] = useState(0);
  // ---- producer inputs (defaults = publication's representative ranch, 2026) ----
  const [inp, setInp] = useState({
    // shared
    priceYear: 2026,
    calfPrice: 4.50,        // $/lb
    calvingRate: 86,        // %
    // weaning block
    calfWt: 425,            // lb at early wean
    feedDays: 45,
    adgFed: 1.75,           // lb/day weaned & fed
    adgCow: 2.22,           // lb/day left on cow
    calfFeedPerDay: 3.50,   // $/day (hay .68 + feed 2.82)
    cowSuppPerDay: 2.15,    // $/day to hold cow BCS
    // BCS block
    // feeding block
    fullHerd: 50, reducedHerd: 37,
    fullFeedPerDay: 4.30,   // $/cow/day full ration
    cowCost: 174.40,        // $/cow/yr non-feed
    feedDaysYr: 365,
    // refinements (on by default)
    useSlide: true, slide: 0.10,       // $/lb drop per 100 lb heavier
    acres: 400, acresPerCow: 10.8,     // forage: sets destocked herd
    useForage: true,
    useRange: true, rangeDamage: 20000, // $ restoration on sacrifice pasture
  });
  const set = (k) => (v) => setInp((p) => ({ ...p, [k]: v }));

  return (
    <div style={{ fontFamily: "'Source Sans 3', system-ui, sans-serif", background: C.paper, minHeight: "100vh", color: C.ink }}>
      <Fonts />
      <Header tab={tab} setTab={setTab} />
      <main style={{ maxWidth: 1180, margin: "0 auto", padding: "0 22px 60px" }}>
        {tab === 0 && <QuestionnaireTab inp={inp} set={set} goResults={() => setTab(1)} />}
        {tab === 1 && <ResultsTab inp={inp} set={set} />}
        {tab === 2 && <InsightsTab inp={inp} set={set} />}
        {tab === 3 && <DocTab />}
        {tab === 4 && <AboutTab />}
      </main>
      <Footer />
    </div>
  );
}

function Fonts() {
  return (<style>{`
    @import url('https://fonts.googleapis.com/css2?family=Bitter:wght@600;700;800&family=Source+Sans+3:wght@400;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap');
    * { box-sizing: border-box; } body { margin: 0; }
    input[type=range]{ -webkit-appearance:none; appearance:none; height:6px; border-radius:3px; background:${C.line}; outline:none; }
    input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; border-radius: 50%; background: #fff; border: 3px solid currentColor; cursor: pointer; box-shadow: 0 1px 4px rgba(0,0,0,0.25); }
    input[type=range]::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: #fff; border: 3px solid currentColor; cursor: pointer; }
    input[type=number]::-webkit-outer-spin-button, input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    @media (max-width: 860px){ .two-col{ grid-template-columns:1fr !important; } .scen-grid{ grid-template-columns:1fr 1fr !important; } }
    @media print {
      header nav, .no-print { display: none !important; }
      header { background: #500000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { background: #fff !important; }
      .two-col { grid-template-columns: 1fr !important; }
      section { break-inside: avoid; box-shadow: none !important; }
    }
  `}</style>);
}

// ============================================================
// SHARED UI
// ============================================================
function Header({ tab, setTab }) {
  const tabs = ["Answer a few questions", "Results", "Break-even & insights", "Documentation", "About"];
  return (
    <header style={{ background: `linear-gradient(135deg, ${C.maroon}, ${C.maroon2})`, color: "#fff", marginBottom: 26 }}>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "26px 22px 0" }}>
        <div style={{ fontSize: 13, letterSpacing: 3, color: C.gold, fontWeight: 700 }}>TEXAS A&amp;M AGRILIFE EXTENSION</div>
        <h1 style={{ fontFamily: "'Bitter', serif", fontSize: 30, margin: "6px 0 2px", fontWeight: 800 }}>
          Ranching in a <span style={{ color: C.gold }}>New Climate</span>
        </h1>
        <div style={{ fontSize: 19, color: "#fff", fontWeight: 700, fontFamily: "'Bitter', serif", marginTop: 2 }}>Weaning &amp; Feeding Decisions</div>
        <div style={{ fontSize: 15, color: "#F0DADA", marginBottom: 18, marginTop: 2 }}>What pays, and what protects your pastures. A companion to the Drought Stocking Strategy tool.</div>
        <nav style={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
          {tabs.map((t, i) => (
            <button key={t} onClick={() => setTab(i)} style={{
              background: tab === i ? C.paper : "transparent", color: tab === i ? C.maroon : "#F0DADA",
              border: "none", borderRadius: "10px 10px 0 0", padding: "11px 18px", fontSize: 14.5,
              fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
            }}>{t}</button>
          ))}
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer style={{ borderTop: `1px solid ${C.line}`, background: "#fff" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "16px 22px", fontSize: 12, color: C.mute, lineHeight: 1.5 }}>
        Texas A&amp;M AgriLife Extension Service. Educational use only; not investment, financial, tax, or animal-science advice. Figures reflect a representative South Texas operation and will vary by ranch, prices, and conditions.
      </div>
    </footer>
  );
}

function Panel({ title, subtitle, accent = C.maroon, children, right }) {
  return (
    <section style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "18px 20px", marginBottom: 18, boxShadow: "0 2px 8px rgba(63,63,63,0.04)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: title ? 14 : 0 }}>
        <div>
          {title && <h3 style={{ margin: 0, fontFamily: "'Bitter', serif", fontSize: 17, color: C.ink, display: "flex", alignItems: "center", gap: 9 }}>
            <span style={{ width: 8, height: 18, borderRadius: 3, background: accent }} />{title}</h3>}
          {subtitle && <p style={{ margin: "5px 0 0 17px", color: C.mute, fontSize: 12.5, lineHeight: 1.45 }}>{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

function Slider({ label, value, min, max, step, onChange, accent = C.maroon, prefix = "", suffix = "", help, fmtVal }) {
  return (
    <div style={{ marginBottom: 15 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 5 }}>
        <label style={{ fontSize: 13.5, fontWeight: 600, color: C.ink }}>{label}</label>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13.5, fontWeight: 700, color: accent }}>
          {fmtVal ? fmtVal(value) : `${prefix}${value}${suffix}`}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} style={{ width: "100%", color: accent }} />
      {help && <div style={{ fontSize: 11.5, color: C.mute, marginTop: 3, lineHeight: 1.4 }}>{help}</div>}
    </div>
  );
}

function Toggle({ label, on, onToggle, help }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer" }}>
        <span onClick={onToggle} style={{ width: 38, height: 22, borderRadius: 11, background: on ? C.green : C.line, position: "relative", flexShrink: 0, transition: "background .2s" }}>
          <span style={{ position: "absolute", top: 2, left: on ? 18 : 2, width: 18, height: 18, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.3)", transition: "left .2s" }} />
        </span>
        <span style={{ fontSize: 13.5, fontWeight: 600, color: C.ink }}>{label}</span>
      </label>
      {help && <div style={{ fontSize: 11, color: C.mute, marginTop: 3, marginLeft: 47, lineHeight: 1.4 }}>{help}</div>}
    </div>
  );
}
function BarRow({ label, value, max, color, sub, highlight }) {
  const pct = max > 0 ? Math.max(2, (Math.abs(value) / max) * 100) : 2;
  const neg = value < 0;
  return (
    <div style={{ marginBottom: 11 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 3 }}>
        <span style={{ fontSize: 13, fontWeight: highlight ? 800 : 600, color: highlight ? C.maroon : C.ink }}>
          {highlight ? "★ " : ""}{label}</span>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13.5, fontWeight: 700, color: neg ? C.coral : C.ink }}>{fmt(value)}</span>
      </div>
      <div style={{ background: C.paperWarm, borderRadius: 5, height: 16, overflow: "hidden" }}>
        <div style={{ width: pct + "%", height: "100%", background: neg ? C.coral : color, borderRadius: 5, transition: "width .3s" }} />
      </div>
      {sub && <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

// ============================================================
// TAB 0 — GUIDED QUESTIONNAIRE (one question at a time)
// ============================================================
function QuestionnaireTab({ inp, set, goResults }) {
  const [step, setStep] = useState(0);

  const Q = [
    {
      q: "What are calves bringing right now?",
      why: "Calf price per pound drives almost everything that follows. The 2026 market has been strong.",
      field: "calfPrice", min: 2.0, max: 6.0, step: 0.05, accent: C.coral,
      fmt: (v) => "$" + v.toFixed(2) + "/lb",
      helper: "Slide to your local sale-barn price for a 4- to 5-weight calf.",
    },
    {
      q: "How heavy is a calf at the point you'd decide to wean early?",
      why: "This is the starting weight for comparing selling now against adding more pounds.",
      field: "calfWt", min: 300, max: 650, step: 1, accent: C.maroon,
      fmt: (v) => fmtNum(v) + " lb",
      helper: "A typical early-wean weight is around 425 lb.",
    },
    {
      q: "If you kept the calf longer, how many extra days?",
      why: "The longer you hold, the more weight you add, but the more feed or cow condition it costs.",
      field: "feedDays", min: 15, max: 90, step: 1, accent: C.teal,
      fmt: (v) => fmtNum(v) + " days",
      helper: "Weaning a month or two early vs. a conventional 7- to 8-month wean.",
    },
    {
      q: "What does it cost per day to feed a weaned calf?",
      why: "Hay plus supplement. This is the cost of the 'wean and feed the calf' path.",
      field: "calfFeedPerDay", min: 1.5, max: 6.0, step: 0.05, accent: C.green,
      fmt: (v) => "$" + v.toFixed(2) + "/day",
      helper: "The publication used about $3.50/day (hay $0.68 + supplement $2.82).",
    },
    {
      q: "How many cows do you run in a normal year?",
      why: "Your full herd size. We'll compare keeping it against running lighter.",
      field: "fullHerd", min: 10, max: 300, step: 1, accent: C.maroon,
      fmt: (v) => fmtNum(v) + " cows",
      helper: "The representative ranch runs 50 cows on 400 acres.",
    },
    {
      q: "If you destocked to what the grass alone can carry, how many cows?",
      why: "The herd size that lives on standing forage with no purchased feed. This is the destock option.",
      field: "reducedHerd", min: 5, max: 300, step: 1, accent: C.green,
      fmt: (v) => fmtNum(v) + " cows",
      helper: "The publication used 37 cows (about 75% of the 50-cow herd).",
    },
    {
      q: "What does a full ration cost per cow per day in a drought?",
      why: "Hay and cubes to fully feed a dry cow. This is what feeding through a drought really costs.",
      field: "fullFeedPerDay", min: 2.0, max: 8.0, step: 0.10, accent: C.coral,
      fmt: (v) => "$" + v.toFixed(2) + "/cow/day",
      helper: "About $4.30/day (8 lb cubes + 18.5 lb hay) in the publication.",
    },
    {
      q: "What is your calving (weaning) rate?",
      why: "The share of cows that wean a calf. Cow body condition at weaning drives this more than almost anything.",
      field: "calvingRate", min: 50, max: 100, step: 1, accent: C.maroon,
      fmt: (v) => v + "%",
      helper: "Representative rate is 86%.",
    },
  ];

  const cur = Q[step];
  const pct = Math.round(((step + 1) / Q.length) * 100);
  const last = step === Q.length - 1;

  return (
    <div style={{ paddingTop: 8 }}>
      <Panel accent={C.gold}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: C.mute, marginBottom: 6 }}>
          <span>Question {step + 1} of {Q.length}</span><span>{pct}% complete</span>
        </div>
        <div style={{ background: C.paperWarm, borderRadius: 6, height: 8, overflow: "hidden", marginBottom: 22 }}>
          <div style={{ width: pct + "%", height: "100%", background: C.maroon, borderRadius: 6, transition: "width .3s" }} />
        </div>

        <h2 style={{ fontFamily: "'Bitter', serif", fontSize: 23, color: C.ink, margin: "0 0 8px", lineHeight: 1.25 }}>{cur.q}</h2>
        <p style={{ color: C.slate, fontSize: 14, lineHeight: 1.6, margin: "0 0 26px", maxWidth: 680 }}>{cur.why}</p>

        <div style={{ maxWidth: 560 }}>
          <div style={{ textAlign: "center", marginBottom: 10 }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 34, fontWeight: 700, color: cur.accent }}>{cur.fmt(inp[cur.field])}</span>
          </div>
          <input type="range" min={cur.min} max={cur.max} step={cur.step} value={inp[cur.field]}
            onChange={(e) => set(cur.field)(parseFloat(e.target.value))} style={{ width: "100%", color: cur.accent }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.mute, marginTop: 4 }}>
            <span>{cur.fmt(cur.min)}</span><span>{cur.fmt(cur.max)}</span>
          </div>
          <div style={{ fontSize: 12.5, color: C.mute, marginTop: 14, textAlign: "center", lineHeight: 1.5 }}>{cur.helper}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 32 }}>
          <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}
            style={{ background: "#fff", color: step === 0 ? C.line : C.maroon, border: `1.5px solid ${step === 0 ? C.line : C.maroon}`, borderRadius: 9, padding: "10px 20px", fontSize: 14, fontWeight: 700, cursor: step === 0 ? "default" : "pointer", fontFamily: "inherit" }}>
            &larr; Back</button>
          {last ? (
            <button onClick={goResults} style={{ background: C.green, color: "#fff", border: "none", borderRadius: 9, padding: "10px 26px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
              See my results &rarr;</button>
          ) : (
            <button onClick={() => setStep((s) => Math.min(Q.length - 1, s + 1))} style={{ background: C.maroon, color: "#fff", border: "none", borderRadius: 9, padding: "10px 26px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
              Next &rarr;</button>
          )}
        </div>
      </Panel>

      <div style={{ textAlign: "center" }}>
        <button onClick={goResults} style={{ background: "none", border: "none", color: C.mute, fontSize: 13, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>
          Skip ahead to results and adjust everything there
        </button>
      </div>
    </div>
  );
}

// ============================================================
// TAB 1 — RESULTS (side-by-side comparison + live sliders)
// ============================================================
function ResultsTab({ inp, set }) {
  const [sub, setSub] = useState("wean"); // wean | feed

  // forage sets the destocked herd when enabled
  const reducedHerd = inp.useForage ? Math.max(1, Math.floor(inp.acres / inp.acresPerCow)) : inp.reducedHerd;

  const wean = useMemo(() => weaningStrategies({
    calfWt: inp.calfWt, price: inp.calfPrice, adgFed: inp.adgFed, adgCow: inp.adgCow,
    feedDays: inp.feedDays, calfFeedPerDay: inp.calfFeedPerDay, cowSuppPerDay: inp.cowSuppPerDay,
    slide: inp.slide, useSlide: inp.useSlide,
  }), [inp]);
  const weanBE = useMemo(() => retainBreakeven({ calfWt: inp.calfWt, price: inp.calfPrice, adgFed: inp.adgFed, feedDays: inp.feedDays, calfFeedPerDay: inp.calfFeedPerDay }), [inp]);
  const weanBest = wean.reduce((a, b) => (b.net > a.net ? b : a));
  const weanMax = Math.max(...wean.map((w) => w.net));

  const feed = useMemo(() => feedingScenarios({
    fullHerd: inp.fullHerd, reducedHerd, fullFeedPerDay: inp.fullFeedPerDay,
    calvingRate: inp.calvingRate / 100, calfValue: inp.calfWt * inp.calfPrice, cowCost: inp.cowCost, feedDays: inp.feedDaysYr,
    useRange: inp.useRange, rangeDamage: inp.rangeDamage,
  }), [inp, reducedHerd]);
  const feedBest = feed.reduce((a, b) => (b.profit > a.profit ? b : a));
  const feedMax = Math.max(...feed.map((f) => Math.abs(f.profit)));
  const feedBEdays = useMemo(() => feedingBreakevenDays({ fullHerd: inp.fullHerd, reducedHerd, calvingRate: inp.calvingRate / 100, calfValue: inp.calfWt * inp.calfPrice, cowCost: inp.cowCost, fullFeedPerDay: inp.fullFeedPerDay }), [inp, reducedHerd]);


  const subTabs = [["wean", "Weaning: sell, feed, or leave on cow"], ["feed", "Feeding vs. destocking"]];

  return (
    <div style={{ paddingTop: 8 }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap", alignItems: "center" }}>
        {subTabs.map(([k, lbl]) => (
          <button key={k} onClick={() => setSub(k)} style={{
            background: sub === k ? C.maroon : "#fff", color: sub === k ? "#fff" : C.maroon,
            border: `1.5px solid ${C.maroon}`, borderRadius: 9, padding: "8px 15px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
          }}>{lbl}</button>
        ))}
        <button className="no-print" onClick={() => window.print()} style={{
          marginLeft: "auto", background: "#fff", color: C.green, border: `1.5px solid ${C.green}`,
          borderRadius: 9, padding: "8px 15px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
        }}>⎙ Print / save my results</button>
      </div>

      <div className="two-col" style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 18, alignItems: "start" }}>
        {/* LEFT: results */}
        <div>
          {sub === "wean" && (<>
            <div style={{ background: `linear-gradient(120deg, ${C.maroon}, ${C.maroon2})`, color: "#fff", borderRadius: 14, padding: "18px 22px", marginBottom: 16 }}>
              <div style={{ fontSize: 12.5, color: C.gold, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>Your best weaning option</div>
              <div style={{ fontFamily: "'Bitter', serif", fontSize: 24, fontWeight: 800, margin: "4px 0" }}>{weanBest.label}</div>
              <div style={{ fontSize: 14, color: "#F0DADA" }}>Net return of <strong style={{ color: "#fff" }}>{fmt(weanBest.net)}</strong> per calf, at a {weanBest.weight.toFixed(0)}-lb sale weight.</div>
            </div>
            <Panel title="Side by side: return per calf" subtitle="Sale revenue minus the feed or cow-supplement cost of each path. Winner starred." accent={C.coral}>
              {wean.map((w) => <BarRow key={w.key} label={w.label} value={w.net} max={weanMax} color={C.coral} highlight={w.key === weanBest.key}
                sub={`${w.weight.toFixed(0)} lb × $${inp.calfPrice.toFixed(2)} = ${fmt(w.revenue)} revenue, minus ${fmt(w.cost)} cost`} />)}
            </Panel>
            <Panel title="The number that flips the decision" accent={C.teal}>
              <p style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.6, margin: 0 }}>
                Retaining and feeding the calf pays off only if the sale price holds at or above <strong style={{ color: C.teal }}>${weanBE.toFixed(2)}/lb</strong>. Below that, you are feeding at a loss and would be better off selling at weaning. You are currently assuming <strong>${inp.calfPrice.toFixed(2)}/lb</strong>, which is {inp.calfPrice >= weanBE ? "above" : "below"} the break-even.
              </p>
            </Panel>
            <div style={{ background: C.paperWarm, border: `1px solid ${C.line}`, borderLeft: `4px solid ${C.green}`, borderRadius: 10, padding: "12px 16px", fontSize: 13, color: C.ink, lineHeight: 1.6 }}>
              <strong style={{ color: C.greenInk }}>Don't forget the cow.</strong> The few extra pounds above are worth far less than the calf she weans next year. Each weaned calf is worth about <strong>{fmt(inp.calfWt * inp.calfPrice)}</strong>, so weaning early to keep her at a body condition score of 5 or better, and rebreeding on time, usually matters more than squeezing weight onto this year's calf.
            </div>
          </>)}

          {sub === "feed" && (<>
            <div style={{ background: `linear-gradient(120deg, ${C.maroon}, ${C.maroon2})`, color: "#fff", borderRadius: 14, padding: "18px 22px", marginBottom: 16 }}>
              <div style={{ fontSize: 12.5, color: C.gold, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>Your most profitable stocking choice</div>
              <div style={{ fontFamily: "'Bitter', serif", fontSize: 24, fontWeight: 800, margin: "4px 0" }}>{feedBest.label}</div>
              <div style={{ fontSize: 14, color: "#F0DADA" }}>Return above listed costs of <strong style={{ color: "#fff" }}>{fmt(feedBest.profit)}</strong> over the year.</div>
            </div>
            <Panel title="Side by side: return above listed costs" subtitle="Calf income minus cow costs and purchased feed, over a full year. Winner starred." accent={C.coral}>
              {feed.map((f) => <BarRow key={f.key} label={f.label} value={f.profit} max={feedMax} color={f.key === "destock" ? C.green : C.coral} highlight={f.key === feedBest.key}
                sub={`${f.cows} cows · feed ${fmt(f.feedCost)}${f.rangeCost ? " · range " + fmt(f.rangeCost) : ""} · ${f.note}`} />)}
            </Panel>
            <Panel title="How long can you afford to feed?" accent={C.teal}>
              <p style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.6, margin: 0 }}>
                Keeping the extra {inp.fullHerd - inp.reducedHerd} cows and feeding them 25% of their ration pays off only up to about <strong style={{ color: C.teal }}>{feedBEdays > 0 ? Math.round(feedBEdays) : 0} days</strong>. Feed past that point and you would have done better to destock. The longer the drought runs, the more destocking wins, because feed cost is charged every day for every head.
              </p>
            </Panel>
          </>)}

        </div>

        {/* RIGHT: live inputs */}
        <div style={{ position: "sticky", top: 16 }}>
          <Panel title="Adjust your numbers" subtitle="Everything updates live." accent={C.gold}>
            <Slider label="Calf price" value={inp.calfPrice} min={2} max={6} step={0.05} accent={C.coral} onChange={set("calfPrice")} fmtVal={(v) => "$" + v.toFixed(2) + "/lb"} />
            {sub === "wean" && (<>
              <Slider label="Early-wean weight" value={inp.calfWt} min={300} max={650} step={5} accent={C.maroon} onChange={set("calfWt")} suffix=" lb" />
              <Slider label="Extra days held" value={inp.feedDays} min={15} max={90} step={5} accent={C.teal} onChange={set("feedDays")} suffix=" days" />
              <Slider label="Calf feed cost" value={inp.calfFeedPerDay} min={1.5} max={6} step={0.05} accent={C.green} onChange={set("calfFeedPerDay")} fmtVal={(v) => "$" + v.toFixed(2) + "/day"} />
              <Slider label="Cow supplement" value={inp.cowSuppPerDay} min={0.5} max={6} step={0.05} accent={C.slate} onChange={set("cowSuppPerDay")} fmtVal={(v) => "$" + v.toFixed(2) + "/day"} />
              <Slider label="Gain, fed calf" value={inp.adgFed} min={0.5} max={3.5} step={0.05} accent={C.green} onChange={set("adgFed")} fmtVal={(v) => v.toFixed(2) + " lb/d"} />
              <Slider label="Gain, on cow" value={inp.adgCow} min={0.5} max={3.5} step={0.05} accent={C.green} onChange={set("adgCow")} fmtVal={(v) => v.toFixed(2) + " lb/d"} />
            </>)}
            {sub === "feed" && (<>
              <Slider label="Early-wean weight" value={inp.calfWt} min={300} max={650} step={5} accent={C.maroon} onChange={set("calfWt")} suffix=" lb" help="Sets calf value (weight × price)." />
              <Slider label="Full herd size" value={inp.fullHerd} min={10} max={300} step={1} accent={C.maroon} onChange={set("fullHerd")} suffix=" cows" />
              {inp.useForage
                ? <><Slider label="Ranch size" value={inp.acres} min={40} max={5000} step={10} accent={C.green} onChange={set("acres")} suffix=" ac" />
                    <Slider label="Grass carries 1 cow per" value={inp.acresPerCow} min={4} max={40} step={0.2} accent={C.green} onChange={set("acresPerCow")} fmtVal={(v) => v.toFixed(1) + " ac"} help={`Destocked herd → ${Math.max(1, Math.floor(inp.acres / inp.acresPerCow))} cows on forage alone.`} /></>
                : <Slider label="Destocked herd" value={inp.reducedHerd} min={5} max={300} step={1} accent={C.green} onChange={set("reducedHerd")} suffix=" cows" />}
              <Slider label="Full ration cost" value={inp.fullFeedPerDay} min={2} max={8} step={0.1} accent={C.coral} onChange={set("fullFeedPerDay")} fmtVal={(v) => "$" + v.toFixed(2) + "/d"} />
              <Slider label="Cow cost (non-feed)" value={inp.cowCost} min={80} max={400} step={5} accent={C.slate} onChange={set("cowCost")} fmtVal={(v) => "$" + fmtNum(v)} />
              <Slider label="Calving rate" value={inp.calvingRate} min={50} max={100} step={1} accent={C.maroon} onChange={set("calvingRate")} suffix="%" />
            </>)}
          </Panel>
          <Panel title="Refine the model" subtitle="On by default for a truer picture; switch off to simplify." accent={C.green}>
            <Toggle label="Let the grass set the herd" on={inp.useForage} onToggle={() => set("useForage")(!inp.useForage)} help="Use acres per cow to size the destocked herd, instead of a fixed number." />
            {sub === "wean" && <Toggle label="Price slide on weight" on={inp.useSlide} onToggle={() => set("useSlide")(!inp.useSlide)} help="Heavier calves bring a little less per pound, as the market really pays." />}
            {sub === "wean" && inp.useSlide && <Slider label="Slide" value={inp.slide} min={0} max={0.3} step={0.01} accent={C.coral} onChange={set("slide")} fmtVal={(v) => "$" + v.toFixed(2) + "/cwt"} help="Price drop per 100 lb heavier." />}
            {sub === "feed" && <Toggle label="Count rangeland damage" on={inp.useRange} onToggle={() => set("useRange")(!inp.useRange)} help="Add restoration cost to heavy-feeding paths that bare the ground." />}
            {sub === "feed" && inp.useRange && <Slider label="Restoration cost" value={inp.rangeDamage} min={0} max={60000} step={1000} accent={C.coral} onChange={set("rangeDamage")} fmtVal={(v) => "$" + fmtNum(v)} help="Full cost if a sacrifice pasture must be replanted." />}
          </Panel>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// TAB 2 — BREAK-EVEN & INSIGHTS  (two live figures + optimal hold)
// ============================================================
function LineChart({ width = 560, height = 230, xLabel, yLabel, series, xMin, xMax, zeroLine = true, markerX, markerLabel, fmtX, fmtY }) {
  const padL = 60, padR = 18, padT = 16, padB = 42;
  const W = width, H = height;
  const allY = series.flatMap((s) => s.pts.map((p) => p.y));
  let yMin = Math.min(...allY, 0), yMax = Math.max(...allY, 0);
  const yPad = (yMax - yMin) * 0.08 || 1; yMin -= yPad; yMax += yPad;
  const X = (x) => padL + ((x - xMin) / (xMax - xMin)) * (W - padL - padR);
  const Y = (y) => padT + (1 - (y - yMin) / (yMax - yMin)) * (H - padT - padB);
  const xticks = 5, yticks = 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {/* y grid + labels */}
      {Array.from({ length: yticks + 1 }).map((_, i) => {
        const yv = yMin + (i / yticks) * (yMax - yMin); const yy = Y(yv);
        return (<g key={"y" + i}>
          <line x1={padL} y1={yy} x2={W - padR} y2={yy} stroke="#Eee5e1" strokeWidth={1} />
          <text x={padL - 6} y={yy + 3} textAnchor="end" fontSize={9.5} fill="#8A7D77" fontFamily="'IBM Plex Mono',monospace">{fmtY ? fmtY(yv) : Math.round(yv)}</text>
        </g>);
      })}
      {/* x ticks */}
      {Array.from({ length: xticks + 1 }).map((_, i) => {
        const xv = xMin + (i / xticks) * (xMax - xMin); const xx = X(xv);
        return (<text key={"x" + i} x={xx} y={H - padB + 15} textAnchor="middle" fontSize={9.5} fill="#8A7D77" fontFamily="'IBM Plex Mono',monospace">{fmtX ? fmtX(xv) : Math.round(xv)}</text>);
      })}
      {/* zero line */}
      {zeroLine && yMin < 0 && yMax > 0 && <line x1={padL} y1={Y(0)} x2={W - padR} y2={Y(0)} stroke="#B8A8A2" strokeWidth={1.3} strokeDasharray="4 3" />}
      {/* series */}
      {series.map((s, si) => (
        <polyline key={si} fill="none" stroke={s.color} strokeWidth={2.6} strokeLinejoin="round"
          points={s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />
      ))}
      {/* break-even marker */}
      {markerX != null && markerX >= xMin && markerX <= xMax && (<g>
        <line x1={X(markerX)} y1={padT} x2={X(markerX)} y2={H - padB} stroke="#500000" strokeWidth={1.4} strokeDasharray="3 3" />
        <circle cx={X(markerX)} cy={padT} r={3.5} fill="#500000" />
        <text x={X(markerX)} y={padT - 4} textAnchor="middle" fontSize={10} fontWeight="700" fill="#500000" fontFamily="'IBM Plex Mono',monospace">{markerLabel}</text>
      </g>)}
      {/* axis labels */}
      <text x={(W) / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="#5A4F4A" fontWeight="700">{xLabel}</text>
      <text x={14} y={H / 2} textAnchor="middle" fontSize={11} fill="#5A4F4A" fontWeight="700" transform={`rotate(-90 14 ${H / 2})`}>{yLabel}</text>
    </svg>
  );
}

function InsightsTab({ inp, set }) {
  // forage-derived destocked herd
  const reducedHerd = inp.useForage ? Math.max(1, Math.floor(inp.acres / inp.acresPerCow)) : inp.reducedHerd;
  // ---- Figure 1: retain-vs-sell net advantage across sale price ----
  const wtFed = inp.calfWt + inp.adgFed * inp.feedDays;
  const feedCost = inp.calfFeedPerDay * inp.feedDays;
  const pxSlide = (base, wt) => inp.useSlide ? Math.max(0.5, base - inp.slide * (wt - inp.calfWt) / 100) : base;
  const sellNow = inp.calfWt * inp.calfPrice;
  const retainBE = (inp.calfWt * inp.calfPrice + feedCost) / wtFed;
  const pMin = Math.max(1.5, inp.calfPrice - 1.5), pMax = inp.calfPrice + 1.5;
  const f1 = [{
    color: C.coral, pts: Array.from({ length: 61 }, (_, i) => {
      const p = pMin + (i / 60) * (pMax - pMin);
      return { x: p, y: (wtFed * pxSlide(p, wtFed) - feedCost) - inp.calfWt * p };
    }),
  }];

  // ---- Figure 2: keep-and-feed vs destock profit across feeding days ----
  const calfValue = inp.calfWt * inp.calfPrice;
  const cr = inp.calvingRate / 100;
  const extraCows = inp.fullHerd - reducedHerd;
  const dailyFeed = inp.fullHerd * inp.fullFeedPerDay * 0.25;
  const beDays = dailyFeed > 0 ? (extraCows * cr * calfValue - extraCows * inp.cowCost) / dailyFeed : 0;
  const dMax = Math.max(120, Math.ceil((beDays * 1.6) / 30) * 30);
  // profit advantage of keeping full herd (fed 25%) over destocked herd, as function of feed days
  const f2 = [{
    color: C.teal, pts: Array.from({ length: 61 }, (_, i) => {
      const d = (i / 60) * dMax;
      const adv = (extraCows * cr * calfValue - extraCows * inp.cowCost) - dailyFeed * d;
      return { x: d, y: adv };
    }),
  }];

  // ---- Optimal / maximum profitable hold ----
  const mrPerDay = inp.adgFed * inp.calfPrice;   // $ added per day of gain
  const holdPays = mrPerDay > inp.calfFeedPerDay;
  const marginPerDay = mrPerDay - inp.calfFeedPerDay;

  return (
    <div style={{ paddingTop: 8 }}>
      <Panel accent={C.gold}>
        <p style={{ fontSize: 14, color: C.ink, lineHeight: 1.6, margin: 0 }}>
          The two break-even points are the numbers worth carrying to the sale barn: the price below which you should sell rather than feed, and the number of drought-feeding days beyond which you should destock. Watch the lines cross zero as you change your assumptions on the right.
        </p>
      </Panel>

      <div className="two-col" style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 18, alignItems: "start" }}>
        <div>
          <Panel title="Break-even sale price: feed the calf, or sell now?" accent={C.coral}
            subtitle="Net advantage of retaining & feeding the calf vs. selling at weaning, across sale price. Above the line's zero crossing, holding pays.">
            <LineChart xLabel="Sale price ($/lb)" yLabel="Advantage of holding ($/calf)" series={f1} xMin={pMin} xMax={pMax}
              markerX={retainBE} markerLabel={"$" + retainBE.toFixed(2)} fmtX={(v) => "$" + v.toFixed(2)} fmtY={(v) => (v < 0 ? "-$" : "$") + Math.abs(Math.round(v))} />
            <p style={{ fontSize: 13, color: C.ink, lineHeight: 1.6, margin: "10px 0 0" }}>
              Your break-even is <strong style={{ color: C.coral }}>${retainBE.toFixed(2)}/lb</strong>. At today's assumed <strong>${inp.calfPrice.toFixed(2)}/lb</strong>, retaining and feeding the calf {inp.calfPrice >= retainBE ? "pays" : "loses money"} — about <strong>{fmt(wtFed * inp.calfPrice - feedCost - sellNow)}</strong> per calf versus selling now.
            </p>
          </Panel>

          <Panel title="Break-even feeding days: keep the herd, or destock?" accent={C.teal}
            subtitle="Advantage of keeping the full herd (fed 25% of ration) over running a lighter herd, as the drought drags on. Where it crosses zero, destocking takes the lead.">
            <LineChart xLabel="Days of drought feeding" yLabel="Advantage of keeping herd ($)" series={f2} xMin={0} xMax={dMax}
              markerX={beDays > 0 && beDays < dMax ? beDays : null} markerLabel={Math.round(beDays) + " d"}
              fmtX={(v) => Math.round(v)} fmtY={(v) => (v < 0 ? "-$" : "$") + Math.abs(Math.round(v / 1000)) + "k"} />
            <p style={{ fontSize: 13, color: C.ink, lineHeight: 1.6, margin: "10px 0 0" }}>
              You can profitably feed the extra {extraCows} cows for about <strong style={{ color: C.teal }}>{beDays > 0 ? Math.round(beDays) : 0} days</strong>. Feed longer than that and a lighter herd would have come out ahead. A stronger calf market pushes this threshold out; cheaper destocking pulls it in.
            </p>
          </Panel>

          <Panel title="How long should you hold a weaned calf?" accent={C.green}>
            <p style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.65, margin: 0 }}>
              Holding and feeding a calf adds about <strong>{(inp.adgFed).toFixed(2)} lb/day</strong>, worth <strong>${mrPerDay.toFixed(2)}/day</strong> at ${inp.calfPrice.toFixed(2)}/lb, while feed runs <strong>${inp.calfFeedPerDay.toFixed(2)}/day</strong>.{" "}
              {holdPays
                ? <>Each extra day therefore nets about <strong style={{ color: C.greenInk }}>${marginPerDay.toFixed(2)}</strong>, so holding pays as long as the calf keeps gaining at this rate and the market holds. The practical limit is the point where daily gain slows or the market softens, not a fixed number of days.</>
                : <>Each extra day <strong style={{ color: C.coral }}>loses about ${Math.abs(marginPerDay).toFixed(2)}</strong>, so at these numbers you should sell at weaning rather than hold.</>}
            </p>
            <p style={{ fontSize: 12, color: C.mute, lineHeight: 1.55, margin: "8px 0 0" }}>
              This assumes a steady daily gain, as the publications do. In reality, gain slows as the calf gets heavier, which sets the true stopping point. The break-even price above is the more robust guide.
            </p>
          </Panel>
        </div>

        <div style={{ position: "sticky", top: 16 }}>
          <Panel title="Adjust your numbers" subtitle="Both figures update live." accent={C.gold}>
            <Slider label="Calf price" value={inp.calfPrice} min={2} max={6} step={0.05} accent={C.coral} onChange={set("calfPrice")} fmtVal={(v) => "$" + v.toFixed(2) + "/lb"} />
            <Slider label="Early-wean weight" value={inp.calfWt} min={300} max={650} step={5} accent={C.maroon} onChange={set("calfWt")} suffix=" lb" />
            <Slider label="Days held / fed" value={inp.feedDays} min={15} max={90} step={5} accent={C.teal} onChange={set("feedDays")} suffix=" days" />
            <Slider label="Calf feed cost" value={inp.calfFeedPerDay} min={1.5} max={6} step={0.05} accent={C.green} onChange={set("calfFeedPerDay")} fmtVal={(v) => "$" + v.toFixed(2) + "/day"} />
            <Slider label="Gain, fed calf" value={inp.adgFed} min={0.5} max={3.5} step={0.05} accent={C.green} onChange={set("adgFed")} fmtVal={(v) => v.toFixed(2) + " lb/d"} />
            <div style={{ height: 1, background: C.line, margin: "6px 0 12px" }} />
            <Slider label="Full herd size" value={inp.fullHerd} min={10} max={300} step={1} accent={C.maroon} onChange={set("fullHerd")} suffix=" cows" />
            <Slider label="Destocked herd" value={inp.reducedHerd} min={5} max={300} step={1} accent={C.green} onChange={set("reducedHerd")} suffix=" cows" />
            <Slider label="Full ration cost" value={inp.fullFeedPerDay} min={2} max={8} step={0.1} accent={C.coral} onChange={set("fullFeedPerDay")} fmtVal={(v) => "$" + v.toFixed(2) + "/d"} />
            <Slider label="Cow cost (non-feed)" value={inp.cowCost} min={80} max={400} step={5} accent={C.slate} onChange={set("cowCost")} fmtVal={(v) => "$" + fmtNum(v)} />
            <Slider label="Calving rate" value={inp.calvingRate} min={50} max={100} step={1} accent={C.maroon} onChange={set("calvingRate")} suffix="%" />
          </Panel>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// TAB 2 — DOCUMENTATION
// ============================================================
function DocSection({ title, children }) {
  return (<div style={{ marginBottom: 20 }}>
    <h3 style={{ fontFamily: "'Bitter', serif", fontSize: 17, color: C.maroon, margin: "0 0 7px" }}>{title}</h3>
    <div style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.65 }}>{children}</div>
  </div>);
}
function Formula({ children }) {
  return <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12.5, background: C.paperWarm, border: `1px solid ${C.line}`, borderRadius: 8, padding: "10px 13px", margin: "8px 0", color: C.maroon2, lineHeight: 1.7 }}>{children}</div>;
}
function DocTab() {
  return (
    <div style={{ paddingTop: 8 }}>
      <Panel accent={C.gold}>
        <p style={{ fontSize: 14, color: C.ink, lineHeight: 1.65, margin: 0 }}>
          A reference for the specialist or agent presenting the tool: where the numbers come from, how each figure is calculated, and what it means. The aim is a transparent, defensible illustration of weaning and feeding economics. All figures are returns above the listed costs, not whole-ranch profit.
        </p>
      </Panel>
      <Panel title="What the tool compares" accent={C.maroon}>
        <DocSection title="Two decisions, three views">
          The tool covers the two decisions in the companion Extension publications. The <strong>weaning</strong> view compares selling a calf at early weaning, weaning and feeding it for a set period, or leaving it on the cow. The <strong>feeding vs. destocking</strong> view compares keeping a full herd and buying feed against running a lighter herd on forage alone. The <strong>cow-condition</strong> view shows what a higher rebreeding rate, driven by body condition at weaning, is worth over time.
        </DocSection>
      </Panel>
      <Panel title="The equations" accent={C.teal}>
        <DocSection title="Weaning returns (per calf)">
          Each option is sale weight times price, minus the cost of that path.
          <Formula>
            Sell now:&nbsp; return = weight &times; price<br />
            Wean &amp; feed:&nbsp; return = (weight + gain &times; days) &times; price &minus; (feed/day &times; days)<br />
            Leave on cow:&nbsp; return = (weight + gain &times; days) &times; price &minus; (cow supplement/day &times; days)
          </Formula>
        </DocSection>
        <DocSection title="Break-even price to retain a calf">
          The sale price at which weaning and feeding just equals selling now:
          <Formula>break-even $/lb = (current calf value + added feed cost) &divide; final weight</Formula>
          Above this price, the added pounds more than pay for the feed; below it, sell at weaning.
        </DocSection>
        <DocSection title="Feeding vs. destocking (per year)">
          For each stocking choice, return above listed costs is:
          <Formula>
            profit = calf income &minus; cow costs &minus; purchased feed<br />
            calf income = cows &times; calving rate &times; calf value<br />
            feed cost = cows &times; full ration $/day &times; feed share &times; days
          </Formula>
          Calf value is the early-wean weight times price. A reduced herd carries zero feed cost but fewer calves; a full herd carries more calves but a feed bill that grows every day of drought.
        </DocSection>
        <DocSection title="Break-even feeding duration">
          How long keeping the extra cows (fed 25% of ration) beats destocking:
          <Formula>break-even days = (extra calf revenue &minus; extra cow cost) &divide; (extra herd feed cost per day)</Formula>
        </DocSection>
        <DocSection title="Cow condition and rebreeding">
          Over the planning horizon, the revenue gap between a thin herd and a herd in good condition is:
          <Formula>gap = cows &times; (high rate &minus; low rate) &times; years &times; calf value</Formula>
          Research links a body condition score of 5 to 6 at calving with faster, more reliable rebreeding (Sprott, 1985; Herd &amp; Sprott, 1986).
        </DocSection>
      </Panel>
      <Panel title="Assumptions and limitations" accent={C.coral}>
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13.5, lineHeight: 1.7, color: C.ink }}>
          <li>All results are <strong>returns above the listed costs</strong>, not total enterprise profit. Labor, land, equipment, breeding-herd depreciation, and opportunity cost are not included.</li>
          <li>The default full ration is about $4.30 per cow per day (8 lb of 20% cubes at $500/ton plus 18.5 lb of hay at $250/ton); maintenance and non-feed cow costs are entered separately.</li>
          <li>Prices are nominal and undiscounted. Calf value is treated as weight times a single price per pound, regardless of weight class; in a real market, heavier calves often bring a lower price per pound (price slide).</li>
          <li>The feeding comparison is not fully apples-to-apples: the reduced-herd option carries fewer cows and therefore fewer total costs. Read it as the return each strategy produces, not as proof that a smaller herd is always more profitable.</li>
          <li>The tool does not price rangeland damage from overgrazing. Lost topsoil and shifts to less desirable plants carry long-term costs that these figures understate; restoration alone can run $150 to $400+ per acre.</li>
          <li>Figures reflect a representative South Texas operation and will vary by ranch, market, and drought severity.</li>
        </ul>
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}`, fontSize: 13, color: C.ink, lineHeight: 1.65 }}>
          <strong style={{ color: C.maroon }}>Three refinements, on by default:</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>
            <li><strong>Price slide.</strong> Heavier calves bring less per pound. Effective price = base price &minus; slide &times; (weight &minus; base weight) &divide; 100. This keeps the tool from overstating the payoff of adding weight. Turn it off to assume a flat price.</li>
            <li><strong>Forage sets the herd.</strong> The destocked herd is the ranch acreage divided by the acres each cow needs on forage alone, rather than a number picked by hand. This grounds the stocking decision in the grass, which is where it should start.</li>
            <li><strong>Rangeland damage.</strong> Heavy-feeding paths that bare the ground carry a restoration cost (full cost on a sacrifice pasture, less on lighter overuse). Without it, the feeding scenarios look better than they are.</li>
          </ul>
        </div>
      </Panel>
      <Panel title="Sources" accent={C.slate}>
        <div style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.7 }}>
          <p style={{ margin: "0 0 7px" }}>Sprott, L. R. (1985). <em>Body condition and reproductive performance of beef cows.</em> Texas Agricultural Extension Service.</p>
          <p style={{ margin: "0 0 7px" }}>Herd, D. B., &amp; Sprott, L. R. (1986). <em>Body condition, nutrition and reproduction of beef cows</em> (B-1526). Texas Agricultural Extension Service.</p>
          <p style={{ margin: "0 0 7px" }}>Young, A. M., Clayton, M. K., Paschal, J. C., &amp; Klose, S. L. (2018). Economic impact of beef cattle best management practices in South Texas: Stocking strategies during drought. <em>Journal of Applied Farm Economics, 2</em>(1).</p>
          <p style={{ margin: 0 }}>White, L. D., &amp; McGinty, A. (1992). <em>Stocking rate decisions: Key to successful ranch management</em> (E-152). Texas Agricultural Extension Service.</p>
        </div>
      </Panel>
    </div>
  );
}

// ============================================================
// TAB 3 — ABOUT
// ============================================================
function AboutPoint({ n, title, children }) {
  return (<div style={{ display: "flex", gap: 14, marginBottom: 16 }}>
    <div style={{ flexShrink: 0, width: 34, height: 34, borderRadius: "50%", background: C.maroon, color: C.gold, display: "grid", placeItems: "center", fontFamily: "'Bitter', serif", fontWeight: 800, fontSize: 16 }}>{n}</div>
    <div><h4 style={{ margin: "4px 0 4px", fontFamily: "'Bitter', serif", fontSize: 16, color: C.maroon }}>{title}</h4>
      <p style={{ margin: 0, fontSize: 13.5, color: C.ink, lineHeight: 1.6 }}>{children}</p></div>
  </div>);
}
function TeamCard({ name, role, dept }) {
  return (<div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "15px 17px" }}>
    <div style={{ fontFamily: "'Bitter', serif", fontSize: 16, fontWeight: 700, color: C.maroon }}>{name}</div>
    <div style={{ fontSize: 13, color: C.ink, marginTop: 3 }}>{role}</div>
    <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>{dept}</div>
  </div>);
}
function AboutTab() {
  return (
    <div style={{ paddingTop: 8 }}>
      <Panel accent={C.gold}>
        <h2 style={{ fontFamily: "'Bitter', serif", fontSize: 22, color: C.ink, margin: "0 0 2px" }}>Ranching in a New Climate</h2>
        <div style={{ fontSize: 15, color: C.maroon, fontWeight: 700, marginBottom: 8 }}>Weaning &amp; Feeding Decisions</div>
        <p style={{ fontSize: 14, color: C.slate, lineHeight: 1.65, margin: 0 }}>
          Helping Texas cow-calf producers make weaning and feeding decisions that protect both profitability and the land, as drought and markets keep shifting.
        </p>
      </Panel>
      <Panel title="About this tool" accent={C.maroon}>
        <AboutPoint n={1} title="Why it matters">
          Hot, dry years and high calf prices pull producers in opposite directions: feed more to sell more calves, or protect the forage base and the cows. The wrong call in a drought can cost calves, condition, and pasture for years.
        </AboutPoint>
        <AboutPoint n={2} title="Who it serves">
          Texas cow-calf producers, the county agents who advise them, and Extension specialists who teach drought and herd-management economics.
        </AboutPoint>
        <AboutPoint n={3} title="What it does">
          It asks a producer a short set of plain questions, then lays the weaning and feeding options side by side under their own numbers, with break-even points and the cost of letting cows lose condition. It turns the companion Extension publications into a hands-on calculator.
        </AboutPoint>
        <AboutPoint n={4} title="Expected outcome">
          Producers leave with a clear, defensible read on when to wean, when to feed, and when to destock, and a sharper sense that healthy rangeland is the asset that carries the operation through the next dry year.
        </AboutPoint>
      </Panel>
      <Panel title="The team" accent={C.teal}>
        <div className="scen-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <TeamCard name="Megan Clayton" role="Associate Professor & Extension Range Specialist" dept="Rangeland, Wildlife & Fisheries Management" />
          <TeamCard name="Samuel Womble" role="County Extension Agent, Agriculture and Natural Resources" dept="Texas A&M AgriLife Extension Service" />
          <TeamCard name="Gregory Kaase" role="Program Specialist" dept="Agricultural Economics" />
          <TeamCard name="Karl Harborth" role="Associate Professor & Extension Beef Cattle Specialist" dept="Animal Science" />
          <TeamCard name="Yuri Calil" role="Assistant Professor & Extension Economist" dept="Agricultural Economics" />
        </div>
      </Panel>
    </div>
  );
}
