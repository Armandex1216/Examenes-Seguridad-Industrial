/* Flujo del trabajador: datos → examen (versión aleatoria A–J) → nota → firma */
(function () {
  const V = ["inicio", "examen", "resultado", "verif"];
  const ver = v => { V.forEach(x => $("#v-" + x).classList.toggle("hide", x !== v)); window.scrollTo(0, 0); document.body.classList.toggle("exam", v === "examen"); };
  const qs = new URLSearchParams(location.search);
  let EXA = null, R = null, P = null, st = null, offset = 0, tick = null, enviando = false, activo = false, dni = "";
  const KEY = () => `evi_${R.id}_${R.intento}`;
  const guardar = () => { try { localStorage.setItem(KEY(), JSON.stringify(st)); } catch (e) {} };

  /* ---------- verificación pública de constancia ---------- */
  if (qs.get("c")) {
    ver("verif"); const box = $("#v-verif");
    box.innerHTML = `<div class="wrap center"><span class="spin"></span></div>`;
    rpc("ind_verificar", { p_codigo: qs.get("c") }).then(d => {
      box.innerHTML = !d ? `<div class="wrap"><div class="card center"><h3>Constancia no encontrada</h3></div></div>` :
        `<header class="hero" style="padding-bottom:70px"><div class="top"><img class="logo" src="assets/img/logo-hochschild-blanco.png" alt=""><span class="chip">Verificación</span></div><h1 style="font-size:28px">Constancia <span>${esc(d.codigo)}</span></h1></header>
        <div class="wrap lift"><div class="card"><div class="center" style="margin-bottom:12px"><span class="tag tag-ok">✔ Examen registrado en el sistema</span></div>
        <dl class="dl"><dt>Evaluado</dt><dd>${esc(d.nombres)}</dd><dt>DNI</dt><dd>${esc(d.dni)}</dd><dt>Empresa</dt><dd>${esc(d.empresa)}</dd><dt>Fecha</dt><dd>${fFecha(d.fecha)}</dd>
        <dt>Resultado</dt><dd><span class="tag ${d.aprobado ? "tag-ok" : "tag-bad"}">${d.aprobado ? "Aprobado" : "Desaprobado"}</span> ${d.correctas}/20</dd><dt>Firmado</dt><dd>${d.firmado ? fCorta(d.firmado) + " " + fHora(d.firmado) : "Pendiente"}</dd></dl></div></div>`;
    }).catch(e => box.innerHTML = `<div class="wrap"><div class="card center">${esc(e.message)}</div></div>`);
    return;
  }

  /* ---------- examen de hoy ---------- */
  $("#chipFecha").textContent = new Date().toLocaleDateString("es-PE", { weekday: "long", day: "2-digit", month: "short", timeZone: "America/Lima" });
  (async function cargar() {
    const box = $("#cardEx");
    // ¿quedó un examen a medias en este celular? (se recargó la página, se fue la señal, se cerró el navegador)
    const ses = sesionPendiente();
    if (ses) {
      box.innerHTML = `<div class="center" style="padding:6px"><div style="font-size:34px">📝</div><h3 style="font-size:20px;margin:4px 0">Tiene un examen en curso</h3>
        <p class="muted small">${esc(ses.r.nombres || "")} · DNI ${esc(ses.dni)}<br>Sus respuestas están guardadas en este celular.</p>
        <button class="btn btn-gold btn-block" id="bCont" style="margin-top:10px">▶ Continuar mi examen</button></div>`;
      $("#bCont").onclick = () => reanudarSesion(ses, $("#bCont"));
      return;
    }
    try {
      EXA = await rpc("ind_examen", { p_codigo: qs.get("e") || null });
      if (!EXA && qs.get("e")) EXA = await rpc("ind_examen", { p_codigo: null });
      if (!EXA) {
        // sin examen hoy: igual se muestra el formulario por si el evaluador le habilitó una recuperación
        box.innerHTML = `<div class="center" style="padding:6px"><div style="font-size:34px">📅</div><h3 style="font-size:20px;margin:4px 0">No hay examen programado para hoy</h3><p class="muted small">Si el evaluador le habilitó una <b>recuperación</b>, ingrese sus datos con su mismo DNI y presione Iniciar.</p></div>`;
        $("#fFecha").textContent = "Recuperación"; $("#fDatos").classList.remove("hide"); prellenar(null); return;
      }
      box.innerHTML = `<span class="lbl">Examen de hoy</span><b style="font-size:17px">${esc(EXA.titulo)}</b><div class="muted small">${fFecha(EXA.fecha)} · Código ${esc(EXA.codigo)}</div>${EXA.estado === "cerrado" ? `<div class="small" style="margin-top:8px;color:#b23b12"><b>🔒 Examen cerrado.</b> Solo pueden continuar quienes ya lo empezaron hoy (ingrese con su mismo DNI).</div>` : ""}`;
      $("#fFecha").textContent = fFecha(EXA.fecha);
      $("#fDatos").classList.remove("hide");
      prellenar(EXA.fecha);
    } catch (e) { box.innerHTML = `<div class="center"><p>${esc(e.message)}</p><button class="btn btn-gold" onclick="location.reload()">Reintentar</button></div>`; }
  })();

  function prellenar(fecha) {
    try { const g = JSON.parse(localStorage.getItem("evi_datos") || "null"); if (g && (!fecha || g.f === fecha)) { $("#fNom").value = g.n; $("#fDni").value = g.d; $("#fEmp").value = g.e; $("#fCar").value = g.c || ""; } } catch (e) {}
  }
  const val = () => {
    $("#fDni").value = $("#fDni").value.replace(/\D/g, "");
    const ok = $("#fNom").value.trim().length >= 5 && $("#fDni").value.length >= 8 && $("#fEmp").value.trim().length >= 2 && $("#acepto").checked;
    $("#btnIniciar").disabled = !ok; return ok;
  };
  ["#fNom", "#fDni", "#fEmp", "#fCar"].forEach(s => $(s).addEventListener("input", val));
  $("#acepto").onchange = val;

  $("#fDatos").onsubmit = async ev => {
    ev.preventDefault(); if (!val()) return;
    const b = $("#btnIniciar"); b.disabled = true; b.innerHTML = `<span class="spin"></span>`; $("#fMsg").textContent = "";
    try { await document.documentElement.requestFullscreen?.({ navigationUI: "hide" }); } catch (e) {}
    try {
      dni = $("#fDni").value;
      let d;
      // 1) ¿tiene una recuperación habilitada de otro día? tiene prioridad
      const pen = await rpc("ind_pendiente", { p_dni: dni });
      if (pen && pen.examen) { EXA = pen.examen; d = pen.r; }
      else {
        if (!EXA) throw new Error("No hay examen hoy y no tiene una recuperación habilitada con ese DNI. Consulte con el evaluador.");
        const v = Math.floor(Math.random() * CFG.versiones);
        d = await rpc("ind_iniciar", { p_examen: EXA.id, p_dni: dni, p_nombres: $("#fNom").value, p_empresa: $("#fEmp").value, p_cargo: $("#fCar").value, p_version: v, p_qids: qidsVersion(EXA.id, EXA.banco, v) });
      }
      continuar(d);
    } catch (er) { $("#fMsg").textContent = er.message; b.disabled = false; b.textContent = "▶ Iniciar examen"; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  };

  function continuar(d) {
      try { if ($("#fNom").value) localStorage.setItem("evi_datos", JSON.stringify({ f: EXA.fecha, n: $("#fNom").value, d: dni, e: $("#fEmp").value, c: $("#fCar").value })); } catch (e) {}
      R = d; offset = Date.now() - new Date(d.ahora).getTime();
      if (d.estado === "finalizado") { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); return irResultado(d); }
      P = armarVersion(EXA.id, EXA.banco, d.version, d.qids);
      let prev = null; try { prev = JSON.parse(localStorage.getItem(KEY())); } catch (e) {}
      const desb = d.desbloqueos || 0;
      if (prev && prev.r && prev.r.length === P.length) st = prev;
      else {
        // otro celular o sin datos locales: se recuperan las respuestas guardadas en el servidor
        const b = Array.isArray(d.borrador) && d.borrador.length === P.length ? d.borrador : null;
        st = { r: P.map((q, i) => b ? desdeMascara(b[i] || 0, q.perm) : []), f: P.map(() => false), i: Math.max(0, Math.min(P.length - 1, (d.pregunta || 1) - 1)), salidas: d.salidas || 0, d: desb > 0 ? -1 : 0 };
      }
      const habilitado = (st.d || 0) !== desb;            // el evaluador lo desbloqueó
      if (habilitado) { st.salidas = d.salidas || 0; st.d = desb; }
      else st.salidas = Math.max(st.salidas || 0, d.salidas || 0);
      const reanuda = !habilitado && prev && new Date(d.inicio).getTime() < Date.now() - offset - 15000;
      let fuera = 0; try { fuera = Date.now() - (+localStorage.getItem("evi_cierre") || Date.now()); localStorage.removeItem("evi_cierre"); } catch (e) {}
      const salioLargo = reanuda && fuera > 20000;
      if (salioLargo) st.salidas++;
      guardar(); guardarSesion(); empezar();
      if (habilitado) alerta("✅", "Examen habilitado", `El evaluador habilitó su examen. Continúe donde se quedó; sus respuestas se conservaron.`);
      else if (!prev && d.intento > 1) alerta("📝", "Examen de recuperación", `Es el <b>mismo examen</b> que rindió el ${fFecha(EXA.fecha)}, con las respuestas en blanco. Tiene <b>${d.duracion || CFG.minutos} minutos</b>. Lea con calma cada pregunta.`);
      else if (reanuda) { reportar(true); if (st.salidas >= CFG.maxSalidas) return enviar("salidas");
        if (salioLargo) alerta("⚠️", "Salió del examen", `Cerró o salió de la página por ${Math.round(fuera / 1000)} segundos. Se registró una salida (<b>${st.salidas} de ${CFG.maxSalidas}</b>).`, true);
        else toast(`Examen reanudado. Sus respuestas se conservaron.`, "ok"); }
  }
  /* sesión guardada en el celular: permite reabrir el examen aunque se vaya la señal o se recargue la página */
  function guardarSesion() { try { localStorage.setItem("evi_sesion", JSON.stringify({ exa: EXA, r: { ...R, borrador: null }, dni, off: offset })); } catch (e) {} }
  function borrarSesion() { try { localStorage.removeItem("evi_sesion"); } catch (e) {} }
  function sesionPendiente() {
    try {
      const x = JSON.parse(localStorage.getItem("evi_sesion") || "null"); if (!x || !x.r || x.r.estado !== "en_curso") return null;
      const fin = new Date(x.r.inicio).getTime() + ((x.r.duracion || CFG.minutos) + (x.r.extra_min || 0) + 15) * 60000;
      return Date.now() - (x.off || 0) < fin ? x : (borrarSesion(), null);
    } catch (e) { return null; }
  }
  async function reanudarSesion(x, btn) {
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spin"></span>`; }
    try { await document.documentElement.requestFullscreen?.({ navigationUI: "hide" }); } catch (e) {}
    EXA = x.exa; dni = x.dni;
    try {
      const d = await rpc("ind_iniciar", { p_examen: EXA.id, p_dni: dni, p_nombres: "", p_empresa: "", p_cargo: "", p_version: 0, p_qids: [] });
      continuar(d);
    } catch (er) {
      if (er.code) { borrarSesion(); toast(er.message, "err"); if (btn) location.reload(); return; }
      // sin señal: se continúa con lo guardado en el celular y se sincroniza cuando vuelva la conexión
      const d = { ...x.r, ahora: new Date(Date.now() - (x.off || 0)).toISOString() };
      continuar(d); toast("Sin señal: continúa con lo guardado en su celular. Se enviará cuando vuelva la conexión.", "err");
    }
  }

  /* ---------- examen ---------- */
  function empezar() {
    ver("examen"); activo = true;
    $("#xNombre").textContent = R.nombres;
    $("#xInfo").textContent = `DNI ${R.dni} · Versión ${VER[R.version]}`;
    $("#wm").innerHTML = Array(40).fill(`${esc(R.nombres)} · ${esc(R.dni)} · ${fCorta(EXA.fecha)} &nbsp;&nbsp;&nbsp; `.repeat(6)).join("<br>");
    history.pushState({ ex: 1 }, ""); history.pushState({ ex: 1 }, "");
    pintar(); tick = setInterval(reloj, 500); reloj(); pantallaEncendida();
    clearInterval(latido); latido = setInterval(() => reportar(true), 20000); reportar(true);
  }
  const restante = () => ((R.duracion || CFG.minutos) + (R.extra_min || 0)) * 60000 - (Date.now() - offset - new Date(R.inicio).getTime());
  /* progreso en vivo para el panel del evaluador */
  let latido = null, repT = null, repEnCurso = false;
  function reportar(ya) {
    clearTimeout(repT);
    if (!ya) { repT = setTimeout(() => reportar(true), 1500); return; }
    if (!activo || enviando || repEnCurso) return; repEnCurso = true;
    rpc("ind_progreso", { p_id: R.id, p_dni: dni, p_pregunta: st.i + 1, p_borrador: P.map((q, i) => mascara(st.r[i], q.perm)), p_salidas: st.salidas })
      .then(x => {
        if (!x || !activo) return;
        if ((x.extra_min || 0) > (R.extra_min || 0)) toast(`El evaluador le dio ${x.extra_min - (R.extra_min || 0)} min adicionales`, "ok");
        R.extra_min = x.extra_min || 0;
        offset = Date.now() - new Date(x.ahora).getTime();
        if (x.estado === "finalizado") { activo = false; clearInterval(tick); clearInterval(latido); try { localStorage.removeItem(KEY()); } catch (e) {}
          rpc("ind_iniciar", { p_examen: EXA.id, p_dni: dni, p_nombres: R.nombres, p_empresa: R.empresa, p_cargo: R.cargo || "", p_version: 0, p_qids: [] }).then(d => { irResultado(d); if (d.motivo === "cerrado" || d.motivo === "evaluador") alerta("🔒", "Examen cerrado", "El evaluador cerró su examen. Se envió con las respuestas que marcó hasta ese momento. Firme su examen."); }); }
      }).catch(() => {}).finally(() => repEnCurso = false);
  }
  function reloj() {
    const ms = restante(), t = $("#timer");
    if (ms <= 0) { t.textContent = "00:00"; if (!enviando) enviar("tiempo"); return; }
    const m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000);
    t.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`; t.classList.toggle("low", ms < 5 * 60000);
  }
  function pintar() {
    const i = st.i, q = P[i];
    $("#qSec").textContent = BANCOS[EXA.banco].cat[q.c];
    $("#qNum").textContent = `Pregunta ${i + 1} de ${P.length}`;
    $("#qTxt").textContent = q.t.replace(" (Marque todas las correctas)", "");
    $("#qMulti").classList.toggle("hide", !q.m);
    $("#qOpts").innerHTML = q.o.map((o, k) => `<button class="opt ${st.r[i].includes(k) ? "sel" : ""} ${q.m ? "chk" : ""}" data-k="${k}"><span class="lt">${q.m ? (st.r[i].includes(k) ? "✓" : "") : LETRA[k]}</span><span>${q.m ? `<b>${LETRA[k]}.</b> ` : ""}${esc(o)}</span></button>`).join("");
    $$(".opt").forEach(b => b.onclick = () => { const k = +b.dataset.k; if (q.m) { const a = st.r[i]; st.r[i] = a.includes(k) ? a.filter(x => x !== k) : [...a, k].sort(); } else st.r[i] = [k]; guardar(); pintar(); reportar(); });
    const n = st.r.filter(x => x.length).length;
    $("#qCont").textContent = `${n}/${P.length} respondidas`;
    $("#progBar").style.width = (n * 100 / P.length) + "%";
    $("#bFlag").classList.toggle("on", st.f[i]);
    $("#bPrev").disabled = i === 0;
    const ult = i === P.length - 1;
    $("#bNext").textContent = ult ? "Finalizar ✓" : "Siguiente ›"; $("#bNext").className = "btn grow " + (ult ? "btn-ok" : "btn-gold");
    const c = $("#qCard"); c.style.animation = "none"; c.offsetHeight; c.style.animation = "";
  }
  const ir = i => { st.i = Math.max(0, Math.min(P.length - 1, i)); guardar(); pintar(); reportar(); window.scrollTo(0, 0); };
  $("#bPrev").onclick = () => ir(st.i - 1);
  $("#bNext").onclick = () => st.i === P.length - 1 ? panel(true) : ir(st.i + 1);
  $("#bFlag").onclick = () => { st.f[st.i] = !st.f[st.i]; guardar(); pintar(); };
  $("#bGrid").onclick = () => panel(false);
  function panel(fin) {
    const sin = st.r.filter(x => !x.length).length, fl = st.f.filter(Boolean).length;
    const d = document.createElement("div"); d.className = "drawer";
    d.innerHTML = `<div class="pan"><div class="row"><h3 class="grow" style="font-size:22px">${fin ? "¿Finalizar el examen?" : "Sus preguntas"}</h3><button class="btn btn-line" data-x>✕</button></div>
      <div class="legend" style="margin-top:8px"><span><i style="background:var(--ink)"></i>Respondida</span><span><i style="background:#fff;border:2px solid var(--line)"></i>Sin responder</span><span><i style="background:var(--warn);border-radius:50%"></i>Para revisar</span></div>
      <div class="nums">${P.map((q, k) => `<button data-k="${k}" class="${st.r[k].length ? "ans" : ""} ${st.f[k] ? "fl" : ""} ${k === st.i ? "cur" : ""}">${k + 1}</button>`).join("")}</div>
      <div class="card" style="box-shadow:none;background:${sin ? "#fff2dc" : "var(--ok2)"};padding:14px">${sin ? `Le faltan <b>${sin}</b> pregunta(s) por responder.` : "Respondió todas las preguntas."} ${fl ? `Tiene <b>${fl}</b> marcada(s) para revisar.` : ""}</div>
      <button class="btn btn-ok btn-block" data-fin style="margin-top:12px">✓ Enviar examen y ver mi nota</button></div>`;
    document.body.appendChild(d);
    const cerrar = () => d.remove();
    d.onclick = e => { if (e.target === d) cerrar(); }; $("[data-x]", d).onclick = cerrar;
    $$("[data-k]", d).forEach(b => b.onclick = () => { cerrar(); ir(+b.dataset.k); });
    $("[data-fin]", d).onclick = () => { cerrar(); confirmar(sin); };
  }
  function confirmar(sin) {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class="box"><div class="big">📝</div><h3>¿Enviar el examen?</h3><p class="muted">${sin ? `Aún tiene <b>${sin}</b> sin responder; contarán como incorrectas. ` : ""}Una vez enviado no podrá cambiar sus respuestas.</p><div class="acts"><button class="btn btn-line" data-n>Seguir revisando</button><button class="btn btn-ok" data-s>Sí, enviar</button></div></div>`;
    document.body.appendChild(m); $("[data-n]", m).onclick = () => m.remove(); $("[data-s]", m).onclick = () => { m.remove(); enviar("manual"); };
  }
  async function enviar(motivo) {
    if (enviando) return; enviando = true; activo = false; clearInterval(tick); clearInterval(latido); clearTimeout(repT);
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class="box"><span class="spin" style="width:44px;height:44px;border-width:5px"></span><h3>${motivo === "tiempo" ? "Se acabó el tiempo" : motivo === "salidas" ? "Examen enviado por salidas" : "Enviando examen…"}</h3><p class="muted">Calificando, no cierre la página.</p></div>`;
    document.body.appendChild(m);
    const resp = P.map((q, i) => mascara(st.r[i], q.perm));
    soltarPantalla();
    for (let k = 1; ; k++) {
      try {
        const r = await rpc("ind_enviar", { p_id: R.id, p_dni: dni, p_resp: resp, p_salidas: st.salidas, p_motivo: motivo });
        m.remove(); try { localStorage.removeItem(KEY()); } catch (e) {} borrarSesion();
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        return irResultado(r);
      } catch (er) {
        if (er.code === "YA_FINALIZADO") { m.remove(); borrarSesion(); return irResultado(await rpc("ind_iniciar", { p_examen: EXA.id, p_dni: dni, p_nombres: R.nombres, p_empresa: R.empresa, p_cargo: R.cargo || "", p_version: 0, p_qids: [] })); }
        if (er.code) { $("p", m).innerHTML = esc(er.message); return; }
        $("p", m).innerHTML = `📶 Sin señal. Se enviará solo apenas vuelva la conexión (intento ${k}).<br><small>Sus respuestas están guardadas en este celular. No cierre esta página.</small>`;
        await new Promise(ok => { const t = setTimeout(fin, Math.min(15000, 2000 * k)); function fin() { clearTimeout(t); removeEventListener("online", fin); ok(); } addEventListener("online", fin); });
      }
    }
  }

  /* ---------- antiplagio ---------- */
  // Cuenta como salida: cambiar de app o pestaña, ir al inicio, o abrir otra ventana encima por más de 3 s.
  // NO cuenta: que la pantalla se apague sola por estar pensando, salir de pantalla completa, ni recargar la página.
  let ult = 0, ultToque = Date.now(), wlOk = false, wl = null, ocultoPorPantalla = false, descargando = false;
  ["pointerdown", "touchstart", "keydown", "scroll", "wheel"].forEach(ev => addEventListener(ev, () => ultToque = Date.now(), { passive: true, capture: true }));
  async function pantallaEncendida() {
    if (!activo || document.hidden) return;
    try { if ("wakeLock" in navigator) { wl = await navigator.wakeLock.request("screen"); wlOk = true; } } catch (e) { wlOk = false; }
  }
  function soltarPantalla() { try { wl && wl.release(); } catch (e) {} wl = null; wlOk = false; }
  function salida() {
    if (!activo || enviando) return; const now = Date.now(); if (now - ult < 2500) return; ult = now;
    st.salidas++; guardar();
    if (st.salidas >= CFG.maxSalidas) return enviar("salidas");
    reportar(true);
    alerta("⚠️", "Salió del examen", `Se registró una salida (<b>${st.salidas} de ${CFG.maxSalidas}</b>). Si llega a ${CFG.maxSalidas}, su examen se enviará automáticamente.`, true);
  }
  document.addEventListener("visibilitychange", () => {
    if (!activo || enviando) return;
    if (document.hidden) {
      // si la pantalla no se mantuvo encendida y la persona llevaba 20 s sin tocar nada, se apagó sola: no se cuenta
      // (con la pantalla bloqueada encendida casi nunca se apaga sola, por eso el margen es mayor)
      if (descargando) return;
      ocultoPorPantalla = Date.now() - ultToque >= (wlOk ? 25000 : 12000);
      if (!ocultoPorPantalla) salida();
    } else {
      if (ocultoPorPantalla) toast("La pantalla se apagó. No cuenta como salida.", "ok");
      ocultoPorPantalla = false; ultToque = Date.now(); pantallaEncendida(); reportar(true);
    }
  });
  window.addEventListener("blur", () => setTimeout(() => { if (activo && !document.hidden && !document.hasFocus()) salida(); }, 3000));
  document.addEventListener("fullscreenchange", () => {
    if (!activo || document.fullscreenElement) return;
    addEventListener("pointerdown", () => { if (activo && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, { once: true });
  });
  window.addEventListener("popstate", () => { if (activo) { history.pushState({ ex: 1 }, ""); toast("No puede salir del examen. Use los botones de abajo.", "err"); } });
  window.addEventListener("beforeunload", e => { if (activo) { e.preventDefault(); e.returnValue = ""; } });
  // recargar o cerrar la página: no se cuenta al instante; al volver, si estuvo fuera más de 20 s, cuenta 1 salida
  addEventListener("pagehide", () => { if (activo && !enviando) { descargando = true; try { localStorage.setItem("evi_cierre", Date.now()); } catch (e) {} } });
  addEventListener("pageshow", () => { descargando = false; });
  ["copy", "cut", "paste", "contextmenu", "selectstart", "dragstart"].forEach(ev => document.addEventListener(ev, e => { if (activo) e.preventDefault(); }));
  document.addEventListener("keydown", e => {
    if (!activo) return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && ["c", "x", "v", "p", "s", "u", "a", "f"].includes(k) || k === "f12" || k === "printscreen") { e.preventDefault(); toast("Acción bloqueada durante el examen", "err"); }
    if (k === "arrowright") ir(st.i + 1); if (k === "arrowleft") ir(st.i - 1);
  });
  function alerta(ic, t, msg, pantalla) {
    $$(".modal.alarm").forEach(x => x.remove());
    const m = document.createElement("div"); m.className = "modal alarm";
    m.innerHTML = `<div class="box"><div class="big">${ic}</div><h3>${t}</h3><p class="muted">${msg}</p><button class="btn btn-gold btn-block">Volver al examen</button></div>`;
    document.body.appendChild(m);
    $("button", m).onclick = async () => { m.remove(); if (pantalla && document.documentElement.requestFullscreen && !document.fullscreenElement) { try { await document.documentElement.requestFullscreen(); } catch (e) {} } };
  }

  /* ---------- resultado y firma ---------- */
  function irResultado(d) {
    borrarSesion(); soltarPantalla();
    ver("resultado"); activo = false; R = { ...(R || {}), ...d };
    const pct = Math.round(d.correctas * 100 / CFG.total);
    $("#rNombre").textContent = d.nombres; $("#rSub").textContent = `${d.empresa}${d.cargo ? " · " + d.cargo : ""} · Versión ${VER[d.version]}`;
    const Rr = 80, C = 2 * Math.PI * Rr, col = d.aprobado ? "var(--ok)" : "var(--bad)";
    $("#rRing").innerHTML = `<svg width="190" height="190" viewBox="0 0 190 190"><circle cx="95" cy="95" r="${Rr}" stroke="#eee6d6" stroke-width="14" fill="none"/><circle id="arc" cx="95" cy="95" r="${Rr}" stroke="${col}" stroke-width="14" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" style="transition:stroke-dashoffset 1.2s ease"/></svg><div class="val"><div><b>${d.correctas}/20</b><small>${pct} % correctas</small></div></div>`;
    requestAnimationFrame(() => setTimeout(() => $("#arc").style.strokeDashoffset = C * (1 - pct / 100), 60));
    $("#rVer").className = "verdict " + (d.aprobado ? "ok" : "bad"); $("#rVer").textContent = d.aprobado ? "¡APROBADO!" : "DESAPROBADO";
    $("#rDet").textContent = d.aprobado ? "Superó la nota mínima de 15 de 20. Firme su examen." : "No alcanzó la nota mínima de 15. Firme su examen y comuníquese con el evaluador.";
    if (d.puntaje != null && +d.puntaje !== d.correctas) $("#rDet").textContent = `Puntaje ${fmtPts(+d.puntaje)} (incluye puntos parciales en preguntas de varias alternativas) → nota ${d.correctas}. ` + $("#rDet").textContent;
    if (d.motivo === "cerrado" || d.motivo === "evaluador") $("#rDet").textContent = "El evaluador cerró su examen y se envió con las respuestas que marcó hasta ese momento. " + $("#rDet").textContent;
    if (d.firmado) okFirma(d.codigo); else { $("#firmaCard").classList.remove("hide"); $("#firmadoCard").classList.add("hide"); setTimeout(initFirma, 60); }
  }
  function okFirma(cod) { $("#firmaCard").classList.add("hide"); $("#firmadoCard").classList.remove("hide"); $("#rCod").textContent = cod; }
  let trazos = 0, sigX = null;
  function initFirma() {
    const cv = $("#sig"), box = cv.parentElement;
    const medir = () => {
      const dpr = Math.max(1, window.devicePixelRatio || 1), w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return false; if (cv.width === Math.round(w * dpr) && sigX) return true;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); sigX = cv.getContext("2d"); sigX.setTransform(dpr, 0, 0, dpr, 0, 0);
      sigX.lineWidth = 2.6; sigX.lineCap = "round"; sigX.lineJoin = "round"; sigX.strokeStyle = "#0b2a6b"; trazos = 0; $("#sigPh").style.display = ""; return true;
    };
    if (!medir()) { let n = 0; const t = setInterval(() => { if (medir() || ++n > 50) clearInterval(t); }, 150); }
    let dib = false, lp = null; const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.onpointerdown = e => { if (!medir()) return; dib = true; lp = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (er) {} $("#sigPh").style.display = "none"; e.preventDefault(); };
    cv.onpointermove = e => { if (!dib || !sigX) return; const p = pos(e); sigX.beginPath(); sigX.moveTo(...lp); sigX.lineTo(...p); sigX.stroke(); lp = p; trazos++; e.preventDefault(); };
    cv.onpointerup = cv.onpointercancel = cv.onpointerleave = () => dib = false;
    $("#sigClear").onclick = () => { if (sigX) sigX.clearRect(0, 0, cv.width, cv.height); trazos = 0; $("#sigPh").style.display = ""; };
  }
  $("#sigOk").onclick = async () => {
    if (trazos < 15) return toast("Dibuje su firma en el recuadro", "err");
    // Firma comprimida: 300 px de ancho, JPEG (≈ 3–5 KB)
    const cv = $("#sig"), o = document.createElement("canvas"); o.width = 300; o.height = Math.round(300 * cv.height / cv.width);
    const ox = o.getContext("2d"); ox.fillStyle = "#fff"; ox.fillRect(0, 0, o.width, o.height); ox.drawImage(cv, 0, 0, o.width, o.height);
    const b = $("#sigOk"); b.disabled = true; b.innerHTML = `<span class="spin"></span>`;
    try { const r = await rpc("ind_firmar", { p_id: R.id, p_dni: dni || R.dni, p_firma: o.toDataURL("image/jpeg", 0.6) }); okFirma(r.codigo); toast("Examen firmado", "ok"); }
    catch (er) { toast(er.message, "err"); b.disabled = false; b.textContent = "✍ Firmar mi examen"; }
  };
})();
