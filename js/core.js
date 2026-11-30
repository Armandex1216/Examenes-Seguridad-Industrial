/* Núcleo compartido · Evaluación de Inducción Específica */
window.CFG = {
  url: "https://sivlsmvdmvrdmldfvqle.supabase.co",
  key: "sb_publishable_PSNPWJlTzF7kDVbE34tnyw_bY059IwG",
  minutos: 45, total: 20, aprobar: 15, versiones: 10, maxSalidas: 3
};
const BANCOS = { v1: window.BANCO_V1, v2: window.BANCO_V2 };
/* Puntaje de una pregunta (igual que el servidor): 1 si es exacta; en las de varias alternativas,
   fracción de correctas marcadas menos fracción de incorrectas marcadas (mínimo 0). */
const bits = x => { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };
function credito(k, n, r) {
  r = r || 0; if (r === k) return 1; const C = bits(k); if (!r || C <= 1) return 0;
  const malas = bits(r & ~k & ((1 << n) - 1));
  return Math.max(0, bits(r & k) / C - (n > C ? malas / (n - C) : 0));
}
const fmtPts = x => (Math.round(x * 100) / 100).toString().replace(".", ",");

const MSG = {
  EXAMEN_CERRADO: "El examen de hoy ya fue cerrado por el evaluador. Solo pueden ingresar quienes ya lo habían empezado.",
  EXAMEN_NO_DISPONIBLE: "El examen de hoy no está disponible o ya fue cerrado.",
  DNI_INVALIDO: "El DNI / CE debe tener entre 8 y 12 dígitos.",
  DATOS_INCOMPLETOS: "Completa tus apellidos y nombres y tu empresa.",
  DNI_INCORRECTO: "El DNI no coincide.",
  YA_FINALIZADO: "Este examen ya fue enviado.",
  YA_FIRMADO: "El examen ya fue firmado.",
  PIN_INCORRECTO: "Tu sesión expiró. Vuelve a ingresar.",
  CREDENCIALES_INCORRECTAS: "Correo o contraseña incorrectos.",
  CLAVE_ACTUAL_INCORRECTA: "La contraseña actual no es correcta.",
  NO_EN_CURSO: "Esa persona ya no está rindiendo; use «Desbloquear».",
  SIN_PREGUNTAS: "Esa persona aún no inicia su examen.",
  CLAVE_CORTA: "La nueva contraseña debe tener al menos 8 caracteres."
};
async function rpc(fn, args = {}) {
  let r;
  try { r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: CFG.key, "Content-Type": "application/json" }, body: JSON.stringify(args) }); }
  catch (e) { throw new Error("Sin conexión a internet. Revisa tu señal y vuelve a intentar."); }
  const txt = await r.text(); const data = txt ? JSON.parse(txt) : null;
  if (!r.ok) { const m = (data && (data.message || data.hint)) || "Error " + r.status; const code = Object.keys(MSG).find(k => m.includes(k)); const err = new Error(code ? MSG[code] : m); err.code = code; throw err; }
  return data;
}

/* ---------- aleatoriedad reproducible ---------- */
function hashStr(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^= h >>> 16) >>> 0; }; }
function rng(seed) { let a = hashStr(seed)(); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- las 10 versiones del examen de un día ----------
   Cada día tiene su propio sorteo (semilla = id del examen). Las 10 versiones reparten el banco por temas
   (2 conceptos, 2 documentos, 3 alto riesgo, 2 colores, 1 extintores, 1 EPP, 2 reglas de oro, 2 tolerancia cero,
   2 emergencias, 1 negativa/obligaciones, 2 cultura/ADN/reglas internas) y cambian el orden de preguntas y alternativas. */
function qidsVersion(examenId, banco, v) {
  const B = BANCOS[banco], rd = rng(examenId + "|dia");
  const porCat = {}; B.q.forEach(q => (porCat[q.c] = porCat[q.c] || []).push(q.id));
  const out = [];
  Object.keys(B.comp).forEach(c => { const l = shuffle(porCat[c], rd), n = B.comp[c]; for (let j = 0; j < n; j++) out.push(l[(v * n + j) % l.length]); });
  return shuffle(out, rng(examenId + "|v" + v));
}
function armarVersion(examenId, banco, v, qids) {
  const B = BANCOS[banco], map = Object.fromEntries(B.q.map(q => [q.id, q]));
  return (qids || qidsVersion(examenId, banco, v)).map(id => {
    const q = map[id], perm = shuffle(q.o.map((_, i) => i), rng(examenId + "|v" + v + "|" + id));
    return { id, c: q.c, t: q.t, m: q.m, perm, o: perm.map(i => q.o[i]) };
  });
}
// respuestas: arreglo de índices mostrados → máscara en índices originales
const mascara = (sel, perm) => (sel || []).reduce((a, d) => a | (1 << perm[d]), 0);
const desdeMascara = (k, perm) => perm.map((orig, d) => (k >> orig) & 1 ? d : -1).filter(d => d >= 0);

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => (s ?? "").toString().replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => (s || "").toString().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fFecha = d => d ? cap(new Date((d.length === 10 ? d + "T12:00:00" : d)).toLocaleDateString("es-PE", { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: "America/Lima" })) : "—";
const fCorta = d => d ? new Date((d.length === 10 ? d + "T12:00:00" : d)).toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Lima" }) : "—";
const fHora = d => d ? new Date(d).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "America/Lima" }) : "—";
const LETRA = "abcdefghij", VER = "ABCDEFGHIJ";
function hoyLima() { return new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" }); }
function baseURL() { return location.origin + location.pathname.replace(/[^/]*$/, ""); }
function qrSVG(texto, px = 240) {
  const q = qrcode(0, "M"); q.addData(texto); q.make();
  const n = q.getModuleCount(), m = 2, s = n + m * 2; let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + m},${y + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#1a1917"/></svg>`;
}
function qrPNG(texto, px = 600) {
  const q = qrcode(0, "M"); q.addData(texto); q.make();
  const n = q.getModuleCount(), m = 3, s = n + m * 2, k = Math.floor(px / s);
  const c = document.createElement("canvas"); c.width = c.height = s * k; const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#1a1917";
  for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) if (q.isDark(y, z)) x.fillRect((z + m) * k, (y + m) * k, k, k);
  return c.toDataURL("image/png");
}
function toast(msg, tipo = "") {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.className = "show " + tipo; t.textContent = msg; clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 3800);
}
