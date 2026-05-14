import { useState, useEffect, useRef, useCallback } from "react";
import { Shuffle, Users, CheckCircle2, RotateCcw, Upload, X, ChevronRight, Zap, UserCheck } from "lucide-react";

// ─── Student color palette ────────────────────────────────────────────────────
const PALETTE = [
  { bg: "#FF6B6B", text: "#fff" },
  { bg: "#4ECDC4", text: "#fff" },
  { bg: "#45B7D1", text: "#fff" },
  { bg: "#A29BFE", text: "#fff" },
  { bg: "#FD79A8", text: "#fff" },
  { bg: "#00B894", text: "#fff" },
  { bg: "#FDCB6E", text: "#1a1a2e" },
  { bg: "#6C5CE7", text: "#fff" },
  { bg: "#00CEC9", text: "#fff" },
  { bg: "#E17055", text: "#fff" },
  { bg: "#74B9FF", text: "#1a1a2e" },
  { bg: "#55EFC4", text: "#1a1a2e" },
];

const SPIN_DURATION = 2800;

// ─── Web Audio engine ─────────────────────────────────────────────────────────
function createAudio() {
  let ctx = null;
  const ac = () => {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  };
  return {
    tick() {
      try {
        const c = ac();
        const o = c.createOscillator(), g = c.createGain();
        o.connect(g); g.connect(c.destination);
        o.type = "sine"; o.frequency.value = 280 + Math.random() * 520;
        g.gain.setValueAtTime(0.06, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.055);
        o.start(); o.stop(c.currentTime + 0.055);
      } catch (_) { }
    },
    fanfare() {
      try {
        const c = ac();
        [523, 659, 784, 1047].forEach((f, i) => {
          const o = c.createOscillator(), g = c.createGain();
          o.connect(g); g.connect(c.destination);
          o.type = "triangle"; o.frequency.value = f;
          const t = c.currentTime + i * 0.11;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.18, t + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
          o.start(t); o.stop(t + 0.4);
        });
      } catch (_) { }
    },
  };
}

// ─── Storage helpers (window.storage API — falls back gracefully) ─────────────
async function saveStudents(students) {
  try {
    await window.storage.set("participapp_students", JSON.stringify(students));
  } catch (_) { }
}
async function loadStudents() {
  try {
    const r = await window.storage.get("participapp_students");
    return r ? JSON.parse(r.value) : [];
  } catch (_) {
    return [];
  }
}

// ─── Injected CSS for animations ─────────────────────────────────────────────
const CSS = `
  @keyframes pa-shake {
    0%,100%{transform:translate(0,0) rotate(0deg)}
    20%{transform:translate(-3px,1px) rotate(-1deg)}
    40%{transform:translate(3px,-1px) rotate(1deg)}
    60%{transform:translate(-2px,0) rotate(-0.5deg)}
    80%{transform:translate(2px,0) rotate(0.5deg)}
  }
  @keyframes pa-pop {
    0%{transform:scale(0.82);opacity:0}
    65%{transform:scale(1.06)}
    100%{transform:scale(1);opacity:1}
  }
  @keyframes pa-slide {
    from{transform:translateX(18px);opacity:0}
    to{transform:translateX(0);opacity:1}
  }
  @keyframes pa-fade {
    from{opacity:0;transform:translateY(6px)}
    to{opacity:1;transform:translateY(0)}
  }
  .pa-shake{animation:pa-shake 0.13s ease-in-out infinite}
  .pa-pop{animation:pa-pop 0.42s cubic-bezier(0.34,1.56,0.64,1) forwards}
  .pa-slide{animation:pa-slide 0.22s ease-out}
  .pa-fade{animation:pa-fade 0.3s ease-out}
  .pa-btn{transition:transform 0.12s,opacity 0.12s}
  .pa-btn:hover{transform:scale(1.03)}
  .pa-btn:active{transform:scale(0.97)}
  .pa-student:hover .pa-student-arrow{opacity:1!important}
  .pa-student-arrow{opacity:0;transition:opacity 0.15s}
  *{box-sizing:border-box}
  ::-webkit-scrollbar{width:4px}
  ::-webkit-scrollbar-track{background:transparent}
  ::-webkit-scrollbar-thumb{background:#30363d;border-radius:2px}
`;

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [students, setStudents] = useState([]);
  const [phase, setPhase] = useState("idle"); // idle | spinning | selected
  const [displayStudent, setDisplayStudent] = useState(null);
  const [winner, setWinner] = useState(null);
  const [nominationMode, setNominationMode] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [inputText, setInputText] = useState("");
  const [loaded, setLoaded] = useState(false);

  const rafRef = useRef(null);
  const audio = useRef(null);

  // Init
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    audio.current = createAudio();
    loadStudents().then((s) => {
      if (s.length) setStudents(s);
      setLoaded(true);
    });
    return () => document.head.removeChild(style);
  }, []);

  // Persist on change
  useEffect(() => {
    if (loaded && students.length) saveStudents(students);
  }, [students, loaded]);

  const pending = students.filter((s) => !s.participated);
  const done = students.filter((s) => s.participated);
  const allDone = students.length > 0 && pending.length === 0;

  // ─── Spin engine ─────────────────────────────────────────────────────────
  const runSpin = useCallback((pool, finalStudent) => {
    cancelAnimationFrame(rafRef.current);
    setPhase("spinning");
    setWinner(null);
    setNominationMode(false);

    let elapsed = 0;
    let lastFrame = null;
    let delay = 55;

    const step = (ts) => {
      if (!lastFrame) lastFrame = ts;
      const dt = ts - lastFrame;
      const progress = Math.min(elapsed / SPIN_DURATION, 1);

      if (progress < 0.35) delay = 55;
      else delay = 55 + Math.pow((progress - 0.35) / 0.65, 2.8) * 480;

      if (dt >= delay) {
        const r = pool[Math.floor(Math.random() * pool.length)];
        setDisplayStudent(r);
        if (progress < 0.65) audio.current?.tick();
        lastFrame = ts;
        elapsed += Math.max(dt, 16);
      }

      if (elapsed < SPIN_DURATION) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setDisplayStudent(finalStudent);
        setWinner(finalStudent);
        setPhase("selected");
        audio.current?.fanfare();
        setStudents((prev) =>
          prev.map((s) => (s.id === finalStudent.id ? { ...s, participated: true } : s))
        );
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, []);

  const handleRandomSpin = () => {
    if (!pending.length || phase === "spinning") return;
    const chosen = pending[Math.floor(Math.random() * pending.length)];
    runSpin(pending, chosen);
  };

  const handleNominate = (target) => {
    if (phase === "spinning") return;
    const pool = pending.length > 1 ? pending : [target];
    runSpin(pool, target);
  };

  const handleNewRound = () => {
    cancelAnimationFrame(rafRef.current);
    setStudents((prev) => prev.map((s) => ({ ...s, participated: false })));
    setPhase("idle");
    setWinner(null);
    setDisplayStudent(null);
    setNominationMode(false);
  };

  const handleLoadStudents = () => {
    const names = inputText.split("\n").map((n) => n.trim()).filter(Boolean);
    if (!names.length) return;
    cancelAnimationFrame(rafRef.current);
    const newStudents = names.map((name, i) => ({
      id: Date.now() + i,
      name,
      participated: false,
      ...PALETTE[i % PALETTE.length],
    }));
    setStudents(newStudents);
    saveStudents(newStudents);
    setPhase("idle");
    setWinner(null);
    setDisplayStudent(null);
    setNominationMode(false);
    setShowModal(false);
    setInputText("");
  };

  const handleRevert = (id) => {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, participated: false } : s)));
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setInputText(ev.target.result || "");
    reader.readAsText(file);
    e.target.value = "";
  };

  const nameCount = inputText.split("\n").filter((n) => n.trim()).length;

  // ─── Layout ────────────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: "100vh", background: "#0D1117", color: "#e6edf3", display: "flex", flexDirection: "column", fontFamily: "system-ui, -apple-system, sans-serif" }}>

      {/* ── Header ── */}
      <header style={{ padding: "14px 22px", borderBottom: "1px solid #21262d", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <Zap size={18} color="#F0A500" fill="#F0A500" />
          <span style={{ fontWeight: 800, fontSize: 17, letterSpacing: "-0.5px", color: "#F0A500" }}>ParticiApp</span>
          {students.length > 0 && (
            <span style={{ fontSize: 12, color: "#8b949e", marginLeft: 2 }}>
              {done.length}/{students.length} participantes
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {allDone && (
            <button className="pa-btn" onClick={handleNewRound} style={hdrBtn("#238636", "#fff")}>
              <RotateCcw size={13} /> Nueva ronda
            </button>
          )}
          <button className="pa-btn" onClick={() => setShowModal(true)} style={hdrBtn("#21262d", "#c9d1d9")}>
            <Upload size={13} /> Cargar lista
          </button>
        </div>
      </header>

      {/* ── Body ── */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden", minHeight: 0 }}>

        {/* Center stage */}
        <main style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28, padding: "32px 24px", overflow: "auto" }}>

          {students.length === 0 ? (
            <EmptyState onLoad={() => setShowModal(true)} />
          ) : allDone ? (
            <AllDone count={students.length} onNewRound={handleNewRound} />
          ) : (
            <>
              {/* Card */}
              <SelectionCard phase={phase} student={displayStudent} />

              {/* Controls */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                <button
                  className="pa-btn"
                  onClick={handleRandomSpin}
                  disabled={phase === "spinning"}
                  style={{
                    padding: "13px 34px",
                    borderRadius: 12,
                    border: "none",
                    background: phase === "spinning" ? "#21262d" : "#F0A500",
                    color: phase === "spinning" ? "#484f58" : "#0D1117",
                    fontWeight: 800,
                    fontSize: 15,
                    cursor: phase === "spinning" ? "not-allowed" : "pointer",
                    display: "flex", alignItems: "center", gap: 8,
                    letterSpacing: "-0.2px",
                  }}
                >
                  <Shuffle size={16} />
                  {phase === "spinning" ? "Seleccionando…" : "Selección aleatoria"}
                </button>

                {phase === "selected" && pending.length > 0 && winner && (
                  <button
                    className="pa-btn pa-fade"
                    onClick={() => setNominationMode((m) => !m)}
                    style={{
                      padding: "9px 22px",
                      borderRadius: 10,
                      border: `1px solid ${nominationMode ? "#F0A500" : "#30363d"}`,
                      background: nominationMode ? "rgba(240,165,0,0.1)" : "transparent",
                      color: nominationMode ? "#F0A500" : "#8b949e",
                      fontWeight: 600, fontSize: 13, cursor: "pointer",
                      display: "flex", alignItems: "center", gap: 6,
                    }}
                  >
                    <UserCheck size={14} />
                    {nominationMode
                      ? "Cancelar nominación"
                      : `${winner.name.split(" ")[0]} elige al siguiente`}
                  </button>
                )}

                {nominationMode && (
                  <p className="pa-fade" style={{ fontSize: 13, color: "#8b949e", margin: 0, textAlign: "center" }}>
                    Selecciona un estudiante de la lista →
                  </p>
                )}
              </div>

              {/* Progress bar */}
              <div style={{ width: 320 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#484f58", marginBottom: 5 }}>
                  <span>PARTICIPARON: {done.length}</span>
                  <span>PENDIENTES: {pending.length}</span>
                </div>
                <div style={{ height: 3, borderRadius: 2, background: "#21262d", overflow: "hidden" }}>
                  <div style={{
                    height: "100%",
                    width: `${students.length ? (done.length / students.length) * 100 : 0}%`,
                    background: "#F0A500",
                    borderRadius: 2,
                    transition: "width 0.5s ease",
                  }} />
                </div>
              </div>
            </>
          )}
        </main>

        {/* Sidebar */}
        {students.length > 0 && (
          <aside style={{ width: 252, borderLeft: "1px solid #21262d", display: "flex", flexDirection: "column", overflow: "hidden", flexShrink: 0 }}>

            {/* Pending */}
            <div style={{ flex: pending.length > 0 ? 1 : "0 0 auto", overflow: "auto", padding: "14px 12px 8px" }}>
              <p style={sideLabel}>Pendientes ({pending.length})</p>
              {pending.map((s) => (
                <StudentRow
                  key={s.id}
                  student={s}
                  clickable={nominationMode}
                  onClick={() => nominationMode && handleNominate(s)}
                />
              ))}
              {pending.length === 0 && (
                <p style={{ fontSize: 12, color: "#484f58", textAlign: "center", padding: "8px 0" }}>—</p>
              )}
            </div>

            {done.length > 0 && <div style={{ height: 1, background: "#21262d", margin: "0 12px" }} />}

            {/* Done */}
            {done.length > 0 && (
              <div style={{ flex: 1, overflow: "auto", padding: "10px 12px 14px" }}>
                <p style={sideLabel}>Participaron ({done.length})</p>
                {[...done].reverse().map((s) => (
                  <StudentRow
                    key={s.id}
                    student={s}
                    participated
                    onRevert={() => handleRevert(s.id)}
                  />
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <LoadModal
          inputText={inputText}
          nameCount={nameCount}
          onChange={setInputText}
          onUpload={handleFileUpload}
          onLoad={handleLoadStudents}
          onClose={() => { setShowModal(false); setInputText(""); }}
        />
      )}
    </div>
  );
}

// ─── SelectionCard ─────────────────────────────────────────────────────────────
function SelectionCard({ phase, student }) {
  const idle = !student;
  const borderColor = student?.bg ?? "#21262d";
  const bgColor = student ? `${student.bg}15` : "#161b22";

  return (
    <div
      className={phase === "spinning" ? "pa-shake" : phase === "selected" ? "pa-pop" : ""}
      style={{
        width: 310, height: 190, borderRadius: 20,
        border: `2.5px solid ${borderColor}`,
        background: bgColor,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        transition: phase !== "spinning" ? "border-color 0.28s, background 0.28s" : "border-color 0.08s",
        position: "relative", overflow: "hidden",
      }}
    >
      {/* Subtle shimmer ring when selected */}
      {phase === "selected" && student && (
        <div style={{
          position: "absolute", inset: -1, borderRadius: 20,
          boxShadow: `0 0 0 2px ${student.bg}40, 0 0 28px ${student.bg}25`,
          pointerEvents: "none",
        }} />
      )}

      {idle ? (
        <span style={{ color: "#484f58", fontSize: 14 }}>Presiona para comenzar</span>
      ) : (
        <>
          <Avatar student={student} size={54} fontSize={22} />
          <span style={{ fontSize: 22, fontWeight: 800, color: "#e6edf3", marginTop: 12, textAlign: "center", padding: "0 16px", letterSpacing: "-0.5px", lineHeight: 1.2 }}>
            {student.name}
          </span>
          {phase === "selected" && (
            <span className="pa-fade" style={{ fontSize: 11, color: student.bg, marginTop: 8, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase" }}>
              ¡Seleccionado!
            </span>
          )}
        </>
      )}
    </div>
  );
}

// ─── StudentRow ────────────────────────────────────────────────────────────────
function StudentRow({ student, participated, clickable, onClick, onRevert }) {
  return (
    <div
      className={"pa-slide pa-student"}
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "6px 8px", borderRadius: 8, marginBottom: 3,
        cursor: clickable ? "pointer" : "default",
        opacity: participated ? 0.45 : 1,
        border: "1px solid transparent",
        transition: "all 0.15s",
      }}
      onMouseEnter={(e) => {
        if (clickable) {
          e.currentTarget.style.background = `${student.bg}1a`;
          e.currentTarget.style.borderColor = `${student.bg}60`;
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "transparent";
        e.currentTarget.style.borderColor = "transparent";
      }}
    >
      <Avatar student={student} size={26} fontSize={11} dimmed={participated} />
      <span style={{ fontSize: 13, fontWeight: 500, flex: 1, color: participated ? "#484f58" : "#c9d1d9", textDecoration: participated ? "line-through" : "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {student.name}
      </span>
      {participated && onRevert && (
        <button
          onClick={(e) => { e.stopPropagation(); onRevert(); }}
          title="Devolver a pendientes"
          style={{ background: "none", border: "none", cursor: "pointer", color: "#484f58", padding: 2, borderRadius: 4, display: "flex", alignItems: "center", flexShrink: 0 }}
        >
          <RotateCcw size={11} />
        </button>
      )}
      {clickable && (
        <ChevronRight size={13} color={student.bg} className="pa-student-arrow" style={{ flexShrink: 0 }} />
      )}
    </div>
  );
}

// ─── Avatar ────────────────────────────────────────────────────────────────────
function Avatar({ student, size, fontSize, dimmed }) {
  const initials = student.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: student.bg, color: student.text,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize, fontWeight: 800, flexShrink: 0,
      opacity: dimmed ? 0.5 : 1, letterSpacing: "-0.5px",
    }}>
      {initials || "?"}
    </div>
  );
}

// ─── LoadModal ─────────────────────────────────────────────────────────────────
function LoadModal({ inputText, nameCount, onChange, onUpload, onLoad, onClose }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
      <div style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 16, padding: "24px 26px", width: 440, maxWidth: "92vw", position: "relative" }}>
        <button onClick={onClose} style={{ position: "absolute", top: 14, right: 14, background: "none", border: "none", cursor: "pointer", color: "#8b949e", padding: 4, borderRadius: 6, display: "flex" }}>
          <X size={17} />
        </button>

        <h2 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 800, letterSpacing: "-0.4px" }}>Cargar lista de estudiantes</h2>
        <p style={{ margin: "0 0 16px", color: "#8b949e", fontSize: 13 }}>
          Un nombre por línea. Puedes pegar o subir un archivo .txt / .csv
        </p>

        <textarea
          value={inputText}
          onChange={(e) => onChange(e.target.value)}
          placeholder={"Ana García\nBruno López\nCarla Martínez\n..."}
          style={{
            width: "100%", height: 190,
            background: "#0D1117", border: "1px solid #30363d", borderRadius: 8,
            color: "#e6edf3", fontFamily: "ui-monospace, monospace", fontSize: 13,
            padding: "10px 12px", resize: "none", outline: "none", lineHeight: 1.6,
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
          <label className="pa-btn" style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #30363d", color: "#8b949e", fontSize: 12, cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
            <Upload size={13} /> Subir archivo
            <input type="file" accept=".txt,.csv" onChange={onUpload} style={{ display: "none" }} />
          </label>
          <div style={{ flex: 1 }} />
          <button onClick={onClose} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #30363d", background: "transparent", color: "#8b949e", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
            Cancelar
          </button>
          <button
            className="pa-btn"
            onClick={onLoad}
            disabled={!nameCount}
            style={{
              padding: "8px 20px", borderRadius: 8, border: "none",
              background: nameCount ? "#F0A500" : "#21262d",
              color: nameCount ? "#0D1117" : "#484f58",
              fontWeight: 800, fontSize: 13, cursor: nameCount ? "pointer" : "not-allowed",
            }}
          >
            Cargar {nameCount > 0 ? `(${nameCount})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Empty / AllDone states ───────────────────────────────────────────────────
function EmptyState({ onLoad }) {
  return (
    <div style={{ textAlign: "center", color: "#8b949e" }}>
      <Users size={46} style={{ opacity: 0.2, marginBottom: 14 }} />
      <p style={{ fontSize: 17, fontWeight: 700, color: "#c9d1d9", margin: "0 0 6px", letterSpacing: "-0.3px" }}>Sin estudiantes cargados</p>
      <p style={{ fontSize: 13, margin: "0 0 22px" }}>Carga la nómina de tu curso para comenzar</p>
      <button className="pa-btn" onClick={onLoad} style={{ padding: "12px 28px", borderRadius: 10, border: "none", background: "#F0A500", color: "#0D1117", fontWeight: 800, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
        <Upload size={15} /> Cargar lista
      </button>
    </div>
  );
}

function AllDone({ count, onNewRound }) {
  return (
    <div style={{ textAlign: "center" }}>
      <CheckCircle2 size={50} color="#2ea043" style={{ marginBottom: 14 }} />
      <p style={{ fontSize: 19, fontWeight: 800, color: "#e6edf3", margin: "0 0 6px", letterSpacing: "-0.4px" }}>¡Ronda completa!</p>
      <p style={{ fontSize: 13, color: "#8b949e", margin: "0 0 22px" }}>
        Los {count} estudiantes participaron en esta ronda.
      </p>
      <button className="pa-btn" onClick={onNewRound} style={{ padding: "12px 28px", borderRadius: 10, border: "none", background: "#2ea043", color: "#fff", fontWeight: 800, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
        <RotateCcw size={15} /> Nueva ronda
      </button>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const hdrBtn = (bg, color) => ({
  padding: "7px 13px", borderRadius: 8, border: "none",
  background: bg, color, fontWeight: 700, fontSize: 12,
  cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5,
});

const sideLabel = {
  fontSize: 10, fontWeight: 700, textTransform: "uppercase",
  letterSpacing: "0.9px", color: "#484f58", margin: "0 0 8px 2px",
};