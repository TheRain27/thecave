import { useState, useRef, useCallback, useEffect } from "react";

// ─── Constantes ────────────────────────────────────────────────────────────────
const EXPIRY_DAYS = 5;
const EXPIRY_MS = EXPIRY_DAYS * 24 * 60 * 60 * 1000;
const LS_THREADS = "thecave_threads";
const LS_USERS   = "thecave_users";
const LS_SESSION = "thecave_session";

// ─── Hash SHA-256 (suficiente para localStorage; usar bcrypt en backend real) ──
async function hashPassword(password) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ─── Persistencia localStorage ────────────────────────────────────────────────
function loadThreads()  { try { const r = localStorage.getItem(LS_THREADS); return r ? JSON.parse(r) : getInitialThreads(); } catch { return getInitialThreads(); } }
function saveThreads(t) { localStorage.setItem(LS_THREADS, JSON.stringify(t)); }
function loadUsers()    { try { const r = localStorage.getItem(LS_USERS);   return r ? JSON.parse(r) : {}; } catch { return {}; } }
function saveUsers(u)   { localStorage.setItem(LS_USERS, JSON.stringify(u)); }
function loadSession()  { try { const r = localStorage.getItem(LS_SESSION); return r ? JSON.parse(r) : null; } catch { return null; } }
function saveSession(s) { s ? localStorage.setItem(LS_SESSION, JSON.stringify(s)) : localStorage.removeItem(LS_SESSION); }

// ─── Utilidades ───────────────────────────────────────────────────────────────
let _no = 1010;
const nextNo = () => ++_no;

function formatDate(ts) {
  const d = ts ? new Date(ts) : new Date();
  const p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth()+1)}/${String(d.getFullYear()).slice(2)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function timeUntilExpiry(lastActivity) {
  const rem = EXPIRY_MS - (Date.now() - lastActivity);
  if (rem <= 0) return "expirado";
  const d = Math.floor(rem / 86400000);
  const h = Math.floor((rem % 86400000) / 3600000);
  const m = Math.floor((rem % 3600000) / 60000);
  if (d > 0) return `expira en ${d}d ${h}h`;
  return `expira en ${h}h ${m}m`;
}

function pruneExpired(threads) {
  return threads.filter(t => (Date.now() - t.lastActivity) < EXPIRY_MS);
}

function fileToDataURL(file) {
  return new Promise(res => { const r = new FileReader(); r.onload = e => res(e.target.result); r.readAsDataURL(file); });
}

function getInitialThreads() {
  const now = Date.now();
  return [
    {
      id: 1, no: 1001, name: "Anónimo", isRegistered: false,
      date: formatDate(now - 1800000), subject: "Bienvenidos al board",
      comment: "Este es el primer hilo.\nLos hilos sin actividad durante 5 días se borran automáticamente.\nRegistra un nick para que nadie más pueda usarlo.",
      image: null, createdAt: now - 1800000, lastActivity: now - 300000,
      replies: [
        { id: 101, no: 1002, name: "Anónimo", isRegistered: false, date: formatDate(now - 600000), comment: "Primer reply de prueba.", image: null, createdAt: now - 600000 },
      ],
    },
    {
      id: 2, no: 1004, name: "Anónimo", isRegistered: false,
      date: formatDate(now - 7200000), subject: "Segundo hilo",
      comment: "¿Alguien más por aquí?\nRegistraos con un nick para identificaros.",
      image: null, createdAt: now - 7200000, lastActivity: now - 7200000,
      replies: [],
    },
  ];
}

// ─── Estilos globales ──────────────────────────────────────────────────────────
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=VT323&family=IBM+Plex+Mono:wght@400;500;700&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg:#0d0d0d; --bg2:#111; --bg3:#161616;
    --border:#232323; --border-hi:#3a3a3a;
    --green:#39ff14; --green-dim:#1c6e00; --green-glow:rgba(57,255,20,0.12);
    --amber:#ffb000; --amber-dim:rgba(255,176,0,0.13);
    --red:#ff3131; --red-dim:rgba(255,49,49,0.13);
    --blue:#00cfff;
    --text:#b8b8b8; --text-dim:#555; --text-bright:#e8e8e8;
    --post-bg:#0f0f0f; --form-bg:#090909;
    --nick:#ffb000; --anon:#39ff14;
    --scan:rgba(0,0,0,0.10);
  }
  html { font-size:14px; }
  body {
    background:var(--bg); color:var(--text);
    font-family:'IBM Plex Mono',monospace;
    min-height:100vh; cursor:crosshair;
  }
  body::before {
    content:''; position:fixed; inset:0;
    background:repeating-linear-gradient(0deg,transparent,transparent 2px,var(--scan) 2px,var(--scan) 4px);
    pointer-events:none; z-index:9999;
  }
  body::after {
    content:''; position:fixed; inset:0;
    background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,0.6) 100%);
    pointer-events:none; z-index:9998;
  }
  @keyframes flicker { 0%,100%{opacity:1} 92%{opacity:.97} 93%{opacity:1} }
  body { animation:flicker 9s infinite; }
  @keyframes fadeIn   { from{opacity:0;transform:translateY(6px)}  to{opacity:1;transform:translateY(0)} }
  @keyframes slideDown{ from{opacity:0;transform:translateY(-8px)} to{opacity:1;transform:translateY(0)} }
  @keyframes pulse    { 0%,100%{text-shadow:0 0 4px var(--green)} 50%{text-shadow:0 0 20px var(--green),0 0 40px var(--green-dim)} }
  @keyframes shake    { 0%,100%{transform:translateX(0)} 20%{transform:translateX(-4px)} 40%{transform:translateX(4px)} 60%{transform:translateX(-3px)} 80%{transform:translateX(3px)} }
  a { color:var(--green); text-decoration:none; cursor:pointer; }
  a:hover { color:#80ff50; text-decoration:underline; }
  input, textarea {
    background:var(--form-bg); border:1px solid var(--border-hi);
    color:var(--text-bright); font-family:'IBM Plex Mono',monospace;
    font-size:13px; padding:7px 10px; outline:none; width:100%;
    transition:border-color .15s,box-shadow .15s;
  }
  input:focus, textarea:focus { border-color:var(--green); box-shadow:0 0 8px var(--green-glow); }
  input.err { border-color:var(--red)!important; animation:shake .4s ease; }
  button { font-family:'IBM Plex Mono',monospace; cursor:pointer; transition:all .12s; }
  ::-webkit-scrollbar { width:5px; }
  ::-webkit-scrollbar-track { background:var(--bg); }
  ::-webkit-scrollbar-thumb { background:var(--border-hi); }
  ::-webkit-scrollbar-thumb:hover { background:var(--green-dim); }
  .modal-overlay {
    position:fixed; inset:0; background:rgba(0,0,0,.87);
    z-index:1000; display:flex; align-items:center; justify-content:center;
    animation:fadeIn .2s ease;
  }
  .modal-box {
    background:var(--bg2); border:1px solid var(--green);
    box-shadow:0 0 50px var(--green-glow);
    padding:28px; width:min(420px,95vw);
    animation:slideDown .25s ease;
  }
`;

// ─── Botón reutilizable ────────────────────────────────────────────────────────
function Btn({ children, onClick, variant = "default", small, disabled, style: sx }) {
  const variants = {
    default: { borderColor:"var(--border-hi)", color:"var(--text-dim)", bg:"transparent" },
    green:   { borderColor:"var(--green)",     color:"var(--green)",     bg:"transparent" },
    solid:   { borderColor:"var(--green)",     color:"#000",             bg:"var(--green)", fontWeight:700 },
    amber:   { borderColor:"var(--amber)",     color:"var(--amber)",     bg:"transparent" },
    red:     { borderColor:"var(--red)",       color:"var(--red)",       bg:"transparent" },
  };
  const v = variants[variant] || variants.default;
  return (
    <button
      onClick={disabled ? undefined : onClick}
      style={{
        border:`1px solid ${v.borderColor}`, color:v.color,
        background:v.bg || "transparent",
        padding: small ? "4px 12px" : "7px 18px",
        fontSize: small ? 11 : 12, letterSpacing:1,
        opacity: disabled ? 0.4 : 1,
        cursor: disabled ? "not-allowed" : "pointer",
        fontWeight: v.fontWeight || 400,
        ...sx
      }}
    >{children}</button>
  );
}

// ─── Modal de autenticación ────────────────────────────────────────────────────
function AuthModal({ onClose, onLogin }) {
  const [mode,  setMode]  = useState("login");
  const [nick,  setNick]  = useState("");
  const [pass,  setPass]  = useState("");
  const [pass2, setPass2] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [ne, setNe] = useState(false);
  const [pe, setPe] = useState(false);

  const reset = () => { setError(""); setNe(false); setPe(false); };

  const submit = async () => {
    reset();
    const n = nick.trim().toLowerCase();
    if (n.length < 3)                  { setError("Nick: mínimo 3 caracteres"); setNe(true); return; }
    if (!/^[a-z0-9_\-]+$/.test(n))    { setError("Nick: solo letras, números, _ y -"); setNe(true); return; }
    if (pass.length < 4)               { setError("Contraseña: mínimo 4 caracteres"); setPe(true); return; }
    if (mode === "register" && pass !== pass2) { setError("Las contraseñas no coinciden"); setPe(true); return; }

    setLoading(true);
    const users = loadUsers();
    const hash  = await hashPassword(pass);

    if (mode === "register") {
      if (users[n]) { setError("Ese nick ya está registrado"); setNe(true); setLoading(false); return; }
      users[n] = { hash, createdAt: Date.now() };
      saveUsers(users);
    } else {
      if (!users[n])              { setError("Nick no encontrado"); setNe(true); setLoading(false); return; }
      if (users[n].hash !== hash) { setError("Contraseña incorrecta"); setPe(true); setLoading(false); return; }
    }

    const sess = { nick: n };
    saveSession(sess);
    onLogin(sess);
    setLoading(false);
  };

  const lbl = { fontSize:10, color:"var(--text-dim)", letterSpacing:2, display:"block", marginBottom:4 };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:20 }}>
          <span style={{ fontFamily:"'VT323'", fontSize:22, color:"var(--green)", letterSpacing:2 }}>
            {mode === "login" ? "// IDENTIFICARSE" : "// REGISTRAR NICK"}
          </span>
          <span onClick={onClose} style={{ color:"var(--text-dim)", cursor:"pointer", fontSize:20, lineHeight:1 }}>×</span>
        </div>

        {/* Tabs */}
        <div style={{ display:"flex", borderBottom:"1px solid var(--border)", marginBottom:20 }}>
          {[["login","ENTRAR"],["register","REGISTRO"]].map(([m,l]) => (
            <button key={m} onClick={() => { setMode(m); reset(); }}
              style={{
                flex:1, padding:"7px 0", fontSize:11, letterSpacing:2,
                background:"transparent", border:"none",
                borderBottom: mode===m ? "2px solid var(--green)" : "2px solid transparent",
                color: mode===m ? "var(--green)" : "var(--text-dim)", cursor:"pointer",
              }}>{l}</button>
          ))}
        </div>

        <div style={{ display:"grid", gap:14 }}>
          <div>
            <label style={lbl}>NICK</label>
            <input value={nick} onChange={e=>setNick(e.target.value)} className={ne?"err":""} placeholder="tu_nick" autoFocus
              onKeyDown={e=>e.key==="Enter"&&submit()} />
          </div>
          <div>
            <label style={lbl}>CONTRASEÑA</label>
            <input type="password" value={pass} onChange={e=>setPass(e.target.value)} className={pe?"err":""} placeholder="••••••••"
              onKeyDown={e=>e.key==="Enter"&&submit()} />
          </div>
          {mode==="register" && (
            <div style={{ animation:"slideDown .2s ease" }}>
              <label style={lbl}>REPETIR CONTRASEÑA</label>
              <input type="password" value={pass2} onChange={e=>setPass2(e.target.value)} className={pe?"err":""} placeholder="••••••••"
                onKeyDown={e=>e.key==="Enter"&&submit()} />
            </div>
          )}

          {error && (
            <div style={{
              fontSize:11, color:"var(--red)", background:"var(--red-dim)",
              border:"1px solid var(--red)", padding:"6px 10px", animation:"slideDown .2s ease"
            }}>⚠ {error}</div>
          )}

          <div style={{ display:"flex", gap:8, justifyContent:"flex-end", marginTop:4 }}>
            <Btn onClick={onClose}>cancelar</Btn>
            <Btn variant="solid" onClick={submit} disabled={loading}>
              {loading ? "…" : mode==="login" ? "ENTRAR" : "REGISTRAR"}
            </Btn>
          </div>
        </div>

        {mode==="register" && (
          <div style={{ marginTop:16, fontSize:10, color:"var(--text-dim)", lineHeight:1.8, borderTop:"1px solid var(--border)", paddingTop:12 }}>
            El nick queda vinculado a tu contraseña. Solo tú podrás usarlo.<br/>
            Los posts con nick aparecen marcados con <span style={{ color:"var(--nick)" }}>★</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────
function Header({ view, session, onHome, onAuthOpen, onLogout, threadCount, totalPosts }) {
  return (
    <header style={{
      borderBottom:"1px solid var(--green)",
      position:"sticky", top:0, background:"var(--bg)", zIndex:100,
      boxShadow:"0 2px 28px var(--green-glow)"
    }}>
      <div style={{ maxWidth:900, margin:"0 auto", padding:"9px 16px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:12 }}>
        <div style={{ display:"flex", alignItems:"baseline", gap:14 }}>
          <span onClick={onHome} style={{
            fontFamily:"'VT323'", fontSize:34, color:"var(--green)",
            animation:"pulse 4s ease-in-out infinite", cursor:"pointer", letterSpacing:2
          }}>◈TheCave</span>
          <span style={{ color:"var(--text-dim)", fontSize:10, letterSpacing:1 }}>/b/ — random</span>
        </div>

        <div style={{ display:"flex", alignItems:"center", gap:16, fontSize:11 }}>
          <span style={{ color:"var(--text-dim)" }}>
            <span style={{ color:"var(--amber)" }}>{threadCount}</span> hilos ·{" "}
            <span style={{ color:"var(--amber)" }}>{totalPosts}</span> posts
          </span>
          {view==="thread" && (
            <span onClick={onHome} style={{ color:"var(--green)", cursor:"pointer" }}>← índice</span>
          )}
          {session ? (
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <span style={{
                color:"var(--nick)", fontSize:12,
                border:"1px solid var(--amber)", padding:"2px 9px",
                background:"var(--amber-dim)",
              }}>★ {session.nick}</span>
              <span onClick={onLogout} style={{ color:"var(--text-dim)", cursor:"pointer", fontSize:10 }}>[salir]</span>
            </div>
          ) : (
            <Btn small variant="green" onClick={onAuthOpen}>identificarse</Btn>
          )}
        </div>
      </div>
    </header>
  );
}

// ─── Formulario de post ───────────────────────────────────────────────────────
function PostForm({ onSubmit, isReply=false, threadNo=null, session, onAuthNeeded }) {
  const [subject,  setSubject]  = useState("");
  const [comment,  setComment]  = useState("");
  const [imgFile,  setImgFile]  = useState(null);
  const [imgPrev,  setImgPrev]  = useState(null);
  const [open,     setOpen]     = useState(isReply);
  const [posting,  setPosting]  = useState(false);
  const fileRef = useRef();

  const handleFile = async e => {
    const f = e.target.files[0]; if (!f) return;
    setImgFile(f); setImgPrev(await fileToDataURL(f));
  };

  const submit = async () => {
    if (!comment.trim() && !imgFile) return;
    setPosting(true);
    await onSubmit({
      name: session ? session.nick : "Anónimo",
      isRegistered: !!session,
      subject: subject.trim(),
      comment: comment.trim(),
      image: imgFile ? await fileToDataURL(imgFile) : null,
    });
    setSubject(""); setComment(""); setImgFile(null); setImgPrev(null);
    if (!isReply) setOpen(false);
    setPosting(false);
  };

  if (!isReply && !open) {
    return (
      <div style={{ marginBottom:22 }}>
        <Btn variant="green" onClick={() => setOpen(true)} style={{ fontSize:13, padding:"8px 22px" }}>
          + NUEVO HILO
        </Btn>
      </div>
    );
  }

  return (
    <div style={{
      background:"var(--form-bg)",
      border:`1px solid ${isReply ? "var(--border-hi)" : "var(--green)"}`,
      padding:"14px 16px", marginBottom:20,
      animation:"slideDown .2s ease",
    }}>
      <div style={{ fontSize:10, color:"var(--text-dim)", marginBottom:10, letterSpacing:2 }}>
        {isReply ? `// RESPONDER AL HILO #${threadNo}` : "// CREAR NUEVO HILO"}
      </div>

      {/* Identidad */}
      <div style={{ fontSize:11, marginBottom:10, color: session ? "var(--nick)" : "var(--text-dim)", display:"flex", alignItems:"center", gap:6 }}>
        {session
          ? <><span style={{ color:"var(--amber)" }}>★</span> posteando como <b>{session.nick}</b></>
          : <>posteando como <b>Anónimo</b> ·{" "}
              <span onClick={onAuthNeeded} style={{ color:"var(--green)", cursor:"pointer" }}>usar nick →</span>
            </>
        }
      </div>

      <div style={{ display:"grid", gap:8 }}>
        {!isReply && (
          <input placeholder="Asunto (opcional)" value={subject} onChange={e=>setSubject(e.target.value)} />
        )}
        <textarea placeholder={isReply?"Escribe tu respuesta...":"Escribe el mensaje del hilo..."} value={comment}
          onChange={e=>setComment(e.target.value)} rows={4} style={{ resize:"vertical" }} />

        <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          <Btn small variant={imgFile?"amber":"default"} onClick={() => fileRef.current.click()}>
            {imgFile ? `📎 ${imgFile.name.slice(0,18)}…` : "📎 imagen"}
          </Btn>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} style={{ display:"none", width:"auto" }} />

          {imgPrev && (
            <div style={{ position:"relative" }}>
              <img src={imgPrev} style={{ height:52, width:52, objectFit:"cover", border:"1px solid var(--amber)" }} alt="prev" />
              <button onClick={() => { setImgFile(null); setImgPrev(null); }}
                style={{ position:"absolute", top:-6, right:-6, background:"var(--red)", border:"none", color:"#fff", width:15, height:15, fontSize:10, padding:0, cursor:"pointer" }}>×</button>
            </div>
          )}

          <div style={{ marginLeft:"auto", display:"flex", gap:8 }}>
            {!isReply && <Btn onClick={() => setOpen(false)}>cancelar</Btn>}
            <Btn variant="solid" onClick={submit} disabled={posting}>
              {posting ? "…" : "POSTEAR"}
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Imagen expandible ─────────────────────────────────────────────────────────
function PostImage({ src }) {
  const [exp, setExp] = useState(false);
  return (
    <div style={{ marginBottom:10, cursor: exp?"zoom-out":"zoom-in" }} onClick={() => setExp(!exp)}>
      <img src={src} alt="img" style={{
        maxWidth: exp?"100%":180, maxHeight: exp?"none":180,
        objectFit: exp?"contain":"cover",
        border:"1px solid var(--border-hi)",
        transition:"all .2s ease",
      }} />
    </div>
  );
}

// ─── Post ──────────────────────────────────────────────────────────────────────
function Post({ post, isOP=false, replyCount=0, onOpenThread, onReplyClick, expiry }) {
  return (
    <div style={{
      borderLeft:`3px solid ${isOP?"var(--green)":"var(--border)"}`,
      background:"var(--post-bg)", padding:"10px 14px",
      marginBottom: isOP ? 0 : 10,
      animation:"fadeIn .25s ease",
    }}>
      {/* Header */}
      <div style={{ display:"flex", flexWrap:"wrap", alignItems:"center", gap:8, marginBottom:7, fontSize:12 }}>
        {isOP && post.subject && (
          <span style={{ color:"var(--amber)", fontWeight:700, fontSize:13 }}>{post.subject}</span>
        )}
        <span style={{ color: post.isRegistered ? "var(--nick)" : "var(--anon)" }}>
          {post.isRegistered && <span style={{ fontSize:10, marginRight:3 }}>★</span>}
          {post.name}
        </span>
        <span style={{ color:"var(--text-dim)", fontSize:11 }}>{post.date}</span>
        <span style={{ color:"var(--text-dim)", fontSize:10, fontStyle:"italic" }}>No.{post.no}</span>
        {isOP && expiry && (
          <span style={{
            marginLeft:"auto", fontSize:10,
            color: expiry.urgent ? "var(--red)" : "var(--text-dim)",
            border:`1px solid ${expiry.urgent?"var(--red)":"var(--border)"}`,
            padding:"1px 6px",
          }}>⏱ {expiry.label}</span>
        )}
      </div>

      {post.image && <PostImage src={post.image} />}

      <div style={{ color:"var(--text-bright)", lineHeight:1.75, fontSize:13, whiteSpace:"pre-wrap", wordBreak:"break-word" }}>
        {post.comment}
      </div>

      {isOP && (
        <div style={{ marginTop:10, paddingTop:8, borderTop:"1px solid var(--border)", display:"flex", gap:14, fontSize:11, color:"var(--text-dim)", flexWrap:"wrap" }}>
          <span onClick={onOpenThread} style={{ cursor:"pointer", color:"var(--green)" }}>
            [{replyCount} {replyCount===1?"respuesta":"respuestas"}]
          </span>
          <span onClick={onReplyClick} style={{ cursor:"pointer" }}
            onMouseEnter={e=>e.target.style.color="var(--green)"}
            onMouseLeave={e=>e.target.style.color="var(--text-dim)"}>[responder]</span>
          <span onClick={onOpenThread} style={{ cursor:"pointer" }}
            onMouseEnter={e=>e.target.style.color="var(--green)"}
            onMouseLeave={e=>e.target.style.color="var(--text-dim)"}>[ver hilo →]</span>
        </div>
      )}
    </div>
  );
}

// ─── Tarjeta de hilo (índice) ─────────────────────────────────────────────────
function ThreadCard({ thread, onClick, onReply }) {
  const rem = EXPIRY_MS - (Date.now() - thread.lastActivity);
  const expiry = { label: timeUntilExpiry(thread.lastActivity), urgent: rem < 86400000 };

  return (
    <div style={{
      border:"1px solid var(--border)", marginBottom:18,
      animation:"fadeIn .3s ease", transition:"border-color .15s",
    }}
      onMouseEnter={e=>e.currentTarget.style.borderColor="var(--green-dim)"}
      onMouseLeave={e=>e.currentTarget.style.borderColor="var(--border)"}
    >
      <Post post={thread} isOP replyCount={thread.replies.length}
        onOpenThread={onClick} onReplyClick={onReply} expiry={expiry} />

      {thread.replies.length > 0 && (
        <div style={{ borderTop:"1px solid var(--border)", padding:"8px 14px", background:"var(--bg2)" }}>
          {thread.replies.slice(-2).map(r => (
            <div key={r.id} style={{
              borderLeft:"2px solid var(--border-hi)", paddingLeft:10,
              marginBottom:6, fontSize:12, color:"var(--text-dim)",
              display:"flex", gap:8, overflow:"hidden"
            }}>
              <span style={{ color: r.isRegistered?"var(--nick)":"var(--anon)", flexShrink:0 }}>
                {r.isRegistered&&"★"}{r.name}
              </span>
              <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                {r.comment.slice(0,100)}{r.comment.length>100?"…":""}
              </span>
            </div>
          ))}
          {thread.replies.length > 2 && (
            <span onClick={onClick} style={{ fontSize:10, color:"var(--text-dim)", cursor:"pointer" }}>
              … y {thread.replies.length-2} más →
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Vista de hilo abierto ─────────────────────────────────────────────────────
function ThreadView({ thread, session, onReply, onAuthNeeded }) {
  const rem = EXPIRY_MS - (Date.now() - thread.lastActivity);
  const expiry = { label: timeUntilExpiry(thread.lastActivity), urgent: rem < 86400000 };

  return (
    <div style={{ animation:"fadeIn .3s ease" }}>
      <div style={{ fontSize:10, color:"var(--text-dim)", marginBottom:14, letterSpacing:2 }}>
        HILO No.{thread.no} — {thread.replies.length} {thread.replies.length===1?"respuesta":"respuestas"}
      </div>

      <Post post={thread} isOP replyCount={thread.replies.length}
        onOpenThread={()=>{}} onReplyClick={()=>{}} expiry={expiry} />

      <div style={{ height:1, background:"var(--border)", margin:"18px 0" }} />

      <PostForm isReply threadNo={thread.no} session={session} onSubmit={onReply} onAuthNeeded={onAuthNeeded} />

      {thread.replies.length === 0 && (
        <div style={{ textAlign:"center", color:"var(--text-dim)", padding:"50px 0", fontSize:11, letterSpacing:3 }}>
          — SIN RESPUESTAS AÚN —
        </div>
      )}

      {thread.replies.map(r => <Post key={r.id} post={r} />)}
    </div>
  );
}

// ─── APP PRINCIPAL ─────────────────────────────────────────────────────────────
export default function App() {
  const [threads,   setThreads]   = useState(() => pruneExpired(loadThreads()));
  const [view,      setView]      = useState("index");
  const [activeId,  setActiveId]  = useState(null);
  const [qReplyId,  setQReplyId]  = useState(null);
  const [session,   setSession]   = useState(() => loadSession());
  const [showAuth,  setShowAuth]  = useState(false);

  useEffect(() => { saveThreads(threads); }, [threads]);

  // Purgar expirados cada minuto
  useEffect(() => {
    const id = setInterval(() => {
      setThreads(prev => {
        const pruned = pruneExpired(prev);
        return pruned.length !== prev.length ? pruned : prev;
      });
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  const openThread = useCallback(id => {
    setActiveId(id); setView("thread"); setQReplyId(null);
    window.scrollTo({ top:0, behavior:"smooth" });
  }, []);

  const goHome = useCallback(() => {
    setView("index"); setActiveId(null); setQReplyId(null);
  }, []);

  const handleLogin  = useCallback(sess => { setSession(sess); setShowAuth(false); }, []);
  const handleLogout = useCallback(() => { saveSession(null); setSession(null); }, []);

  const handleNewThread = useCallback(async data => {
    if (!data.comment && !data.image) return;
    const now = Date.now();
    setThreads(prev => [{
      id: now, no: nextNo(),
      name: data.name, isRegistered: data.isRegistered,
      date: formatDate(now), subject: data.subject,
      comment: data.comment, image: data.image,
      createdAt: now, lastActivity: now, replies: [],
    }, ...prev]);
  }, []);

  const handleReply = useCallback(async (threadId, data) => {
    if (!data.comment && !data.image) return;
    const now = Date.now();
    setThreads(prev => prev.map(t =>
      t.id === threadId ? {
        ...t, lastActivity: now,
        replies: [...t.replies, {
          id: now, no: nextNo(),
          name: data.name, isRegistered: data.isRegistered,
          date: formatDate(now), comment: data.comment,
          image: data.image, createdAt: now,
        }]
      } : t
    ));
  }, []);

  const activeThread = threads.find(t => t.id === activeId);
  const totalPosts   = threads.reduce((a, t) => a + t.replies.length, 0);

  return (
    <>
      <style>{STYLES}</style>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onLogin={handleLogin} />}

      <Header
        view={view} session={session}
        onHome={goHome} onAuthOpen={() => setShowAuth(true)} onLogout={handleLogout}
        threadCount={threads.length} totalPosts={totalPosts}
      />

      <main style={{ maxWidth:900, margin:"0 auto", padding:"22px 16px", minHeight:"calc(100vh - 58px)" }}>

        {view === "index" && (
          <>
            <PostForm onSubmit={handleNewThread} session={session} onAuthNeeded={() => setShowAuth(true)} />

            <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12, fontSize:10, color:"var(--text-dim)", letterSpacing:3 }}>
              <div style={{ flex:1, height:1, background:"var(--border)" }} />
              ÍNDICE · {threads.length} HILOS ACTIVOS
              <div style={{ flex:1, height:1, background:"var(--border)" }} />
            </div>

            <div style={{ fontSize:10, color:"var(--text-dim)", marginBottom:18, display:"flex", gap:20, flexWrap:"wrap" }}>
              <span><span style={{ color:"var(--anon)" }}>■</span> anónimo</span>
              <span><span style={{ color:"var(--nick)" }}>★</span> nick registrado</span>
              <span><span style={{ color:"var(--red)" }}>⏱</span> expira en &lt;1 día</span>
              <span style={{ marginLeft:"auto" }}>hilos sin actividad {EXPIRY_DAYS} días → se eliminan</span>
            </div>

            {threads.length === 0 && (
              <div style={{ textAlign:"center", color:"var(--text-dim)", padding:"80px 0", fontSize:11, letterSpacing:3 }}>
                — NO HAY HILOS. SÉ EL PRIMERO. —
              </div>
            )}

            {threads.map(thread => (
              <div key={thread.id}>
                <ThreadCard
                  thread={thread}
                  onClick={() => openThread(thread.id)}
                  onReply={() => setQReplyId(qReplyId === thread.id ? null : thread.id)}
                />
                {qReplyId === thread.id && (
                  <div style={{ marginTop:-12, marginBottom:18, paddingLeft:12, animation:"slideDown .2s ease" }}>
                    <PostForm
                      isReply threadNo={thread.no}
                      session={session} onAuthNeeded={() => setShowAuth(true)}
                      onSubmit={data => { handleReply(thread.id, data); setQReplyId(null); }}
                    />
                  </div>
                )}
              </div>
            ))}
          </>
        )}

        {view === "thread" && activeThread && (
          <ThreadView
            thread={activeThread} session={session}
            onReply={data => handleReply(activeThread.id, data)}
            onAuthNeeded={() => setShowAuth(true)}
          />
        )}

        {view === "thread" && !activeThread && (
          <div style={{ textAlign:"center", padding:"80px 0", color:"var(--text-dim)" }}>
            <div style={{ fontSize:11, letterSpacing:2, marginBottom:14 }}>— HILO NO ENCONTRADO O EXPIRADO —</div>
            <Btn variant="green" onClick={goHome}>← volver al índice</Btn>
          </div>
        )}
      </main>

      <footer style={{
        borderTop:"1px solid var(--border)",
        padding:"10px 16px", textAlign:"center",
        fontSize:10, color:"var(--text-dim)", letterSpacing:2,
      }}>
        ◈TheCave — /b/ — hilos eliminados tras {EXPIRY_DAYS} días sin actividad
      </footer>
    </>
  );
}
