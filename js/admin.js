/* Panel de administración · Inducción Específica */
(function () {
  let PIN = "", CORREO = "", EXS = [], EACT = null, ROWS = [], refT = null, CLAVES = {};
  try { const g = JSON.parse(localStorage.getItem("evses") || "null"); if (g && new Date(g.expira) > new Date()) { PIN = g.token; CORREO = g.email; } } catch (e) {}
  const B = BANCO_V2, CAT = B.cat;   // banco vigente para exámenes nuevos
  const A = async (fn, args = {}) => { try { return await rpc(fn, { p_pin: PIN, ...args }); } catch (e) { if (e.code === "PIN_INCORRECTO") { salir(); } throw e; } };
  function salir() { try { localStorage.removeItem("evses"); } catch (e) {} PIN = ""; $("#app").classList.add("hide"); $("#login").classList.remove("hide"); }

  /* ---------- sesión ---------- */
  $("#fLogin").onsubmit = async ev => {
    ev.preventDefault(); const b = $("#bLogin"); b.disabled = true; b.innerHTML = `<span class="spin"></span>`;
    try { const r = await rpc("eval_admin_login", { p_email: $("#mail").value.trim(), p_password: $("#pin").value }); PIN = r.token; CORREO = r.email; try { localStorage.setItem("evses", JSON.stringify(r)); } catch (e) {} $("#pin").value = ""; entrar(); }
    catch (e) { toast(e.message, "err"); }
    b.disabled = false; b.textContent = "Ingresar";
  };
  $("#bSalir").onclick = async () => { try { await rpc("eval_admin_salir", { p_pin: PIN }); } catch (e) {} salir(); };
  if (PIN) entrar(); else $("#login").classList.remove("hide");
  function entrar() { $("#login").classList.add("hide"); $("#app").classList.remove("hide"); $("#miCorreo").textContent = CORREO; $("#nFecha").value = hoyLima(); tab("examenes"); }

  function tab(t) {
    $$(".tab").forEach(x => x.classList.toggle("hide", x.id !== "t-" + t));
    $$(".side nav button").forEach(b => b.classList.toggle("on", b.dataset.t === t || (t === "detalle" && b.dataset.t === "examenes")));
    clearInterval(refT);
    if (t === "examenes") cargarExamenes();
    if (t === "banco") pintarBanco();
    if (t === "buscar") setTimeout(() => $("#gq").focus(), 100);
    window.scrollTo(0, 0);
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-t],[data-go]"); if (b && !b.closest(".tbl")) tab(b.dataset.t || b.dataset.go); });
  const etiqueta = e => e.estado !== "abierto" ? `<span class="tag tag-n">Cerrado</span>` : e.fecha === hoyLima() ? `<span class="tag tag-ok">● Hoy · activo</span>` : e.fecha > hoyLima() ? `<span class="tag tag-mid">Programado</span>` : `<span class="tag tag-n">Pasado</span>`;
  const urlExamen = e => baseURL() + "?e=" + e.codigo;

  /* ---------- exámenes por día ---------- */
  async function cargarExamenes() {
    $("#listaE").innerHTML = `<span class="spin"></span>`;
    try { EXS = await A("ind_admin_examenes"); } catch (e) { return toast(e.message, "err"); }
    const t = EXS.reduce((a, x) => (a.n += x.n, a.f += x.fin, a.a += x.aprob, a), { n: 0, f: 0, a: 0 });
    $("#kpis").innerHTML = `<div class="kpi"><small>Exámenes</small><b>${EXS.length}</b></div><div class="kpi"><small>Evaluados</small><b>${t.f}</b></div><div class="kpi g"><small>Aprobados</small><b>${t.a}</b></div><div class="kpi r"><small>Desaprobados</small><b>${t.f - t.a}</b></div><div class="kpi y"><small>% aprobación</small><b>${t.f ? Math.round(t.a * 100 / t.f) : 0}%</b></div>`;
    const hoy = EXS.find(x => x.fecha === hoyLima());
    $("#bGenerar").textContent = hoy ? "＋ Generar para otra fecha" : "＋ Generar examen de hoy";
    if (!EXS.length) { $("#listaE").innerHTML = `<div class="card center" style="grid-column:1/-1"><div style="font-size:40px">📅</div><h3>Aún no hay exámenes</h3><p class="muted">Presione «Generar examen de hoy» para crear el examen y su código QR.</p></div>`; return; }
    $("#listaE").innerHTML = EXS.map(x => { const pa = x.fin ? x.aprob * 100 / x.fin : 0; return `<button class="jc" data-e="${x.id}"><div class="row"><span class="d grow">${fFecha(x.fecha).replace(/ de \d{4}$/, "")}</span>${etiqueta(x)}</div>
      <div class="muted small">Código ${esc(x.codigo)}</div><div class="meter"><i style="width:${pa}%;background:var(--ok)"></i><i style="width:${x.fin ? 100 - pa : 0}%;background:var(--bad)"></i></div>
      <div class="row small"><span class="grow"><b>${x.fin}</b> evaluados${x.n - x.fin ? ` · ${x.n - x.fin} en curso` : ""} · <b style="color:var(--ok)">${x.aprob}</b> aprob.</span><span>Prom. <b>${x.prom ?? "—"}</b>/20</span></div></button>`; }).join("");
    $$(".jc").forEach(b => b.onclick = () => abrir(b.dataset.e));
  }
  $("#bGenerar").onclick = async () => {
    const f = $("#nFecha").value || hoyLima();
    try { const e = await A("ind_admin_crear", { p_fecha: f, p_titulo: "" }); toast(`Examen del ${fCorta(f)} listo · código ${e.codigo}`, "ok"); await cargarExamenes(); abrir(e.id, true); }
    catch (e) { toast(e.message, "err"); }
  };

  async function abrir(id, qr) {
    if (!EXS.length || !EXS.find(x => x.id === id)) EXS = await A("ind_admin_examenes");
    EACT = EXS.find(x => x.id === id); if (!EACT) return tab("examenes");
    tab("detalle"); $("#fq").value = "";
    $("#dTit").textContent = fFecha(EACT.fecha);
    $("#dSub").innerHTML = `${esc(EACT.titulo)} · Código <b>${esc(EACT.codigo)}</b> · ${etiqueta(EACT)}`;
    $("#bEstado").textContent = EACT.estado === "abierto" ? "🔒 Cerrar" : "🔓 Reabrir";
    $("#dQR").innerHTML = `<div class="row" style="gap:18px;flex-wrap:wrap"><div style="background:#fff;padding:6px;border-radius:10px;border:1px solid var(--line)">${qrSVG(urlExamen(EACT), 150)}</div>
      <div class="grow"><b style="font-size:16px">QR del examen de este día</b><div class="small muted" style="margin:4px 0 10px">Los trabajadores lo escanean y entran directo al examen del ${fCorta(EACT.fecha)}. Solo funciona ese día.${EACT.fecha !== hoyLima() ? " <b>Hoy no está activo.</b>" : ""}</div>
      <div class="small" style="word-break:break-all;margin-bottom:10px">${esc(urlExamen(EACT))}</div>
      <div class="row wrapr"><button class="btn btn-gold" data-q="full">Pantalla completa</button><button class="btn btn-line" data-q="png">⬇ Descargar QR</button><button class="btn btn-line" data-q="cp">Copiar enlace</button><button class="btn btn-line" data-q="fijo" title="Un solo QR para pegar en la sala: siempre abre el examen del día">⬇ QR fijo (todos los días)</button></div></div></div>`;
    $$("[data-q]", $("#dQR")).forEach(b => b.onclick = () => ({ full: () => mostrarQR(), png: () => descargarQR(), fijo: () => descargarQR(true), cp: () => copiar(urlExamen(EACT)) })[b.dataset.q]());
    await cargarRend();
    let vuelta = 0;   // cada 10 s si alguien está rindiendo; si no, cada 60 s (ahorra datos del plan gratuito)
    refT = setInterval(() => { vuelta++; const vivos = ROWS.some(r => r.estado === "en_curso");
      if ($("#autoRef").checked && !document.hidden && (vivos || vuelta % 6 === 0)) cargarRend(true); }, 10000);
    if (qr) mostrarQR();
  }
  async function cargarRend(silencio) {
    if (!silencio) $("#tblR").innerHTML = `<tr><td><span class="spin"></span></td></tr>`;
    try { ROWS = await A("ind_admin_lista", { p_examen: EACT.id, p_q: "" }); } catch (e) { return toast(e.message, "err"); }
    const f = ROWS.filter(r => r.estado === "finalizado"), ap = f.filter(r => r.aprobado);
    const bl = ROWS.filter(r => vivo(r).bloq).length;
    $("#dKpis").innerHTML = `<div class="kpi y"><small>Rindiendo ahora</small><b>${ROWS.length - f.length}</b></div><div class="kpi r"><small>Bloqueados / vencidos</small><b>${bl}</b></div><div class="kpi"><small>Finalizados</small><b>${f.length}</b></div><div class="kpi g"><small>Aprobados</small><b>${ap.length}</b></div><div class="kpi r"><small>Desaprobados</small><b>${f.length - ap.length}</b></div><div class="kpi"><small>Nota promedio</small><b>${f.length ? (f.reduce((a, r) => a + r.correctas, 0) / f.length).toFixed(1) : "—"}</b></div>`;
    pintarTabla($("#tblR"), filtrar(ROWS, $("#fq").value), false);
  }
  const filtrar = (l, q) => { q = norm(q).trim(); return !q ? l : l.filter(r => norm(r.nombres + " " + r.dni + " " + r.empresa).includes(q)); };
  $("#fq").oninput = () => pintarTabla($("#tblR"), filtrar(ROWS, $("#fq").value), false);
  /* estado en vivo de cada persona */
  function vivo(r) {
    const ahora = new Date(r.ahora || Date.now()).getTime();
    if (r.estado === "finalizado") {
      const bloq = r.motivo === "salidas" || r.motivo === "tiempo";
      return { fin: true, bloq, html: r.motivo === "salidas" ? `<span class="tag tag-bad">⛔ Bloqueado</span><div class="small muted">por 3 salidas</div>` : r.motivo === "tiempo" ? `<span class="tag tag-mid">⏱ Tiempo agotado</span><div class="small muted">se envió solo</div>` : r.motivo === "cerrado" ? `<span class="tag tag-mid">🔒 Enviado al cerrar</span><div class="small muted">por el evaluador</div>` : r.motivo === "evaluador" ? `<span class="tag tag-mid">⏹ Cerrado por evaluador</span><div class="small muted">solo a esta persona</div>` : `<span class="tag tag-ok">✔ Terminó</span>` };
    }
    if (r.qn === 0) return { html: `<span class="tag tag-mid">Habilitado · por iniciar</span>` };
    if (r.pendiente) return { html: `<span class="tag tag-mid">📝 Recuperación habilitada</span><div class="small muted">aún no ingresa · ${r.duracion || CFG.minutos} min</div>` };
    const resta = ((r.duracion || CFG.minutos) + (r.extra_min || 0)) * 60000 - (ahora - new Date(r.inicio).getTime());
    const on = r.ping && ahora - new Date(r.ping).getTime() < 45000;
    if (resta <= 0) return { bloq: true, vencido: true, html: `<span class="tag tag-bad">⏱ Tiempo vencido</span><div class="small muted">no llegó a enviar</div>` };
    const mm = Math.floor(resta / 60000), ss = Math.floor(resta % 60000 / 1000);
    return { curso: true, html: `<span class="vivo ${on ? "on" : ""}"><i></i>${on ? "Rindiendo" : "Sin señal / fuera"}</span><div class="small muted" style="white-space:nowrap">Quedan ${mm}:${String(ss).padStart(2, "0")}${r.extra_min ? ` (+${r.extra_min} min)` : ""}</div>` };
  }
  function pintarTabla(tb, l, conFecha) {
    tb.innerHTML = `<tr><th>#</th>${conFecha ? "<th>Fecha</th>" : ""}<th>Apellidos y nombres</th><th>DNI</th><th>Estado</th><th>Avance</th><th>Inicio – fin</th><th>Nota</th><th>Salidas</th><th>Acciones</th></tr>` +
      (l.length ? l.map((r, i) => {
        const fin = r.estado === "finalizado", v = vivo(r), resp = r.respondidas || 0;
        const av = r.pendiente ? `<span class="muted small">—</span>` : fin ? `<span class="small">${resp}/20 respondidas</span>` : `<div class="avance"><b>Pregunta ${r.pregunta || 1}/20</b><div class="small muted">${resp}/20 respondidas</div><div class="bar"><i style="width:${resp * 5}%"></i></div></div>`;
        const sal = r.salidas || 0;
        return `<tr class="${v.bloq ? "bloq" : ""}"><td>${i + 1}</td>${conFecha ? `<td>${fCorta(r.fecha)}</td>` : ""}<td><b>${esc(r.nombres)}</b>${r.intento > 1 ? ` <span class="tag tag-mid">Intento ${r.intento}</span>` : ""}${r.desbloqueos ? ` <span class="tag tag-n" title="Veces desbloqueado">🔓${r.desbloqueos}</span>` : ""}<div class="small muted">${esc(r.empresa)}${r.cargo ? " · " + esc(r.cargo) : ""}</div></td><td>${esc(r.dni)}<div class="small muted">Versión ${VER[r.version] || "—"}</div></td>
          <td>${v.html}</td><td>${av}</td>          <td class="small">${r.pendiente ? "—" : fHora(r.inicio).slice(0, 5)} – ${fin ? fHora(r.fin).slice(0, 5) : "…"}</td><td>${fin ? `<b>${r.correctas}/20</b>${r.puntaje != null && +r.puntaje !== r.correctas ? `<div class="small muted" title="Puntaje exacto con puntos parciales">pts ${fmtPts(+r.puntaje)}</div>` : "<br>"}${r.aprobado ? `<span class="tag tag-ok">Aprobado</span>` : `<span class="tag tag-bad">Desaprob.</span>`}<div class="small ${r.firmado ? "" : "muted"}">${r.firmado ? "✔ Firmado" : "Sin firma"}</div>` : ""}</td><td><span class="sal s${Math.min(3, sal)}" title="Veces que salió de la pantalla del examen">${sal}/3</span></td>
          <td class="acts">${v.curso ? `<button class="tmp" data-a="t5" data-id="${r.id}" title="Darle 5 minutos más">+5′</button><button class="tmp" data-a="t10" data-id="${r.id}" title="Darle 10 minutos más">+10′</button>` : ""}${(v.curso || v.vencido) && !r.pendiente ? `<button class="fin1" data-a="fin1" data-id="${r.id}" title="Cerrar el examen solo a esta persona: se envía con lo que marcó">⏹ Cerrar</button>` : ""}${fin || v.vencido ? `<button class="${v.bloq ? "unl" : ""}" data-a="unl" data-id="${r.id}" title="Desbloquear: reabrir el mismo examen con sus respuestas">${v.bloq ? "🔓 Desbloquear" : "🔓"}</button>` : ""}${fin ? `<button data-a="pdf" data-id="${r.id}" title="Descargar PDF">⬇ PDF</button><button data-a="ver" data-id="${r.id}" title="Ver respuestas">👁</button>` : ""}${fin ? `<button data-a="reini" data-id="${r.id}" title="Recuperación: el mismo examen otra vez, en blanco y con el tiempo que usted elija">↺ Recuperación</button>` : ""}<button data-a="del" data-id="${r.id}" title="Eliminar">🗑</button></td></tr>`;
      }).join("") : `<tr><td colspan="10" class="muted center" style="padding:20px">Aún nadie ha ingresado. Cuando escaneen el QR aparecerán aquí en vivo.</td></tr>`);
    $$("[data-a]", tb).forEach(b => b.onclick = () => accion(b.dataset.a, b.dataset.id, l.find(x => x.id === b.dataset.id)));
  }
  function minutos(r, recu) {
    return new Promise(ok => {
      const m = document.createElement("div"); m.className = "modal";
      const ops = recu ? [20, 30, 45] : [10, 15, 25], def = recu ? 45 : 15;
      m.innerHTML = `<div class="box"><div class="big">${recu ? "📝" : "🔓"}</div><h3>${recu ? "Examen de recuperación" : "Desbloquear examen"}</h3>
        <p class="muted">${recu ? `<b>${esc(r.nombres)}</b> rendirá <b>el mismo examen</b> que ya dio (mismas preguntas), con las respuestas en blanco. Su intento anterior (nota ${r.correctas ?? "—"}/20) queda guardado en el historial.` : `Se reabrirá el examen de <b>${esc(r.nombres)}</b> con las respuestas que ya marcó y sus salidas vuelven a 0. Su nota y firma anteriores se anulan hasta que lo envíe de nuevo.`}</p>
        <p class="small"><b>${recu ? "¿Cuánto tiempo tendrá?" : "¿Cuánto tiempo mínimo le deja para terminar?"}</b>${recu ? " El tiempo empieza a correr cuando la persona ingresa." : " (si aún le quedaba más, lo conserva)"}</p>
        <div class="minsel">${ops.map(n => `<button class="btn ${n === def ? "btn-gold" : "btn-line"}" data-m="${n}">${n} min</button>`).join("")}</div>
        <div class="row" style="justify-content:center;gap:8px;align-items:center"><span class="small muted">Otro:</span><input id="mOtro" class="inp" type="number" min="5" max="120" placeholder="min" style="width:90px"><button class="btn btn-line" data-o>Usar</button></div>
        <p class="small muted">Luego dígale que vuelva a escanear el QR (el de hoy o el QR fijo) e ingrese el mismo DNI. Le aparecerá su recuperación aunque sea otro día.</p><div class="acts"><button class="btn btn-line" data-n>Cancelar</button></div></div>`;
      document.body.appendChild(m); $("[data-n]", m).onclick = () => { m.remove(); ok(0); };
      $$("[data-m]", m).forEach(b => b.onclick = () => { m.remove(); ok(+b.dataset.m); });
      $("[data-o]", m).onclick = () => { const v = Math.round(+$("#mOtro", m).value); if (!(v >= 5 && v <= 120)) return toast("Ingrese entre 5 y 120 minutos", "err"); m.remove(); ok(v); };
    });
  }
  async function accion(a, id, r) {
    try {
      if (a === "pdf") return descargar([id], `Examen_${r.nombres.replace(/\s+/g, "_")}_${r.fecha}.pdf`);
      if (a === "ver") return verExamen(id);
      if (a === "t5" || a === "t10") { const n = a === "t5" ? 5 : 10; await A("ind_admin_control", { p_accion: "tiempo", p_id: id, p_valor: n }); toast(`+${n} min para ${r.nombres}. Le aparecerá en su celular en unos segundos.`, "ok"); return refrescar(); }
      if (a === "unl") { const n = await minutos(r); if (!n) return; await A("ind_admin_control", { p_accion: "desbloquear", p_id: id, p_valor: n }); toast(`Examen desbloqueado. Que vuelva a escanear el QR con el DNI ${r.dni}.`, "ok"); return refrescar(); }
      if (a === "fin1") { if (!await pregunta("Cerrar examen de esta persona", `Se cerrará el examen de ${r.nombres} y se enviará con las respuestas que marcó hasta ahora (${r.respondidas || 0}/20 respondidas). Los demás siguen rindiendo normalmente. Si fue un error, puede usar «Desbloquear».`, true)) return; await A("ind_admin_control", { p_accion: "finalizar", p_id: id, p_valor: null }); toast(`Examen de ${r.nombres} cerrado y enviado`, "ok"); return refrescar(); }
      if (a === "reini") { const n = await minutos(r, true); if (!n) return; await A("ind_admin_control", { p_accion: "recuperar", p_id: id, p_valor: n }); toast(`Recuperación habilitada (${n} min). Que vuelva a escanear el QR con el DNI ${r.dni}.`, "ok"); return refrescar(); }
      if (a === "del" && await pregunta("Eliminar examen", `Se eliminará el examen de ${r.nombres} con su firma. No se puede deshacer.`, true)) { await A("ind_admin_accion", { p_accion: "borrar", p_id: id }); refrescar(); }
    } catch (e) { toast(e.message, "err"); }
  }
  const refrescar = () => $("#t-detalle").classList.contains("hide") ? buscar() : cargarRend();

  async function descargar(ids, nombre) {
    toast(`Generando ${ids.length} examen(es) en PDF…`);
    try {
      const l = []; for (const id of ids) { const d = await A("ind_admin_detalle", { p_id: id }); if (d.r.estado === "finalizado") l.push(datosPDF(d)); }
      if (!l.length) return toast("No hay exámenes finalizados", "err");
      await pdfExamenes(l, nombre); toast("PDF descargado", "ok");
    } catch (e) { toast(e.message, "err"); }
  }
  $("#bTodos").onclick = () => { const l = filtrar(ROWS, $("#fq").value).filter(r => r.estado === "finalizado"); if (!l.length) return toast("Aún no hay exámenes finalizados", "err"); descargar(l.map(r => r.id), `Examenes_Induccion_${EACT.fecha}.pdf`); };

  async function verExamen(id) {
    const d = datosPDF(await A("ind_admin_detalle", { p_id: id }));
    const s = sheet(`<div class="row"><div class="grow"><h2 style="font-size:24px">${esc(d.nombres)}</h2><div class="muted small">DNI ${esc(d.dni)} · ${esc(d.empresa)}${d.cargo ? " · " + esc(d.cargo) : ""} · ${fCorta(d.fecha)} · Versión ${VER[d.version]}</div></div><button class="btn btn-dark" data-pdf>⬇ PDF</button><button class="btn btn-line" data-x>✕</button></div>
      <div class="kpis" style="margin-top:12px"><div class="kpi ${d.aprobado ? "g" : "r"}"><small>Resultado</small><b>${d.aprobado ? "APROBADO" : "DESAPROB."}</b></div><div class="kpi"><small>Nota</small><b>${d.correctas}/20</b>${d.puntaje != null && +d.puntaje !== d.correctas ? `<small>puntaje ${fmtPts(+d.puntaje)}</small>` : ""}</div><div class="kpi"><small>Duración</small><b>${Math.round((new Date(d.fin) - new Date(d.inicio)) / 60000)} min</b></div><div class="kpi"><small>Salidas</small><b>${d.salidas}</b></div><div class="kpi"><small>Envío</small><b style="font-size:18px">${({ manual: "Manual", tiempo: "Por tiempo", salidas: "Por salidas", cerrado: "Al cerrar", evaluador: "Evaluador" })[d.motivo] || "—"}</b></div></div>
      ${d.firma ? `<div class="card small">Firma: <img src="${d.firma}" style="height:54px;vertical-align:middle"> · ${fCorta(d.firmado)} ${fHora(d.firmado)}</div>` : ""}
      ${d.preg.map((q, i) => `<div class="qprev"><b>${i + 1}. ${esc(q.t)}</b> <span class="tag ${q.bien ? "tag-ok" : q.pts > 0 ? "tag-mid" : "tag-bad"}">${q.bien ? "Correcta" : q.pts > 0 ? `Parcial ${fmtPts(q.pts)} pto` : q.sel.length ? "Incorrecta" : "Sin responder"}</span><ol type="a">${q.o.map((o, k) => `<li class="${q.ok.includes(k) ? "c" : q.sel.includes(k) ? "x" : ""}">${esc(o)}${q.sel.includes(k) ? " ← marcó" : ""}</li>`).join("")}</ol></div>`).join("")}`);
    $("[data-pdf]", s).onclick = () => descargar([id], `Examen_${d.nombres.replace(/\s+/g, "_")}_${d.fecha}.pdf`);
  }

  $("#bExcel").onclick = async () => {
    await cargarJS("lib/xlsx.full.min.js");
    const rows = ROWS.map((r, i) => ({ "N°": i + 1, "FECHA": fCorta(r.fecha), "APELLIDOS Y NOMBRES": r.nombres, "DNI": r.dni, "EMPRESA": r.empresa, "CARGO": r.cargo || "", "VERSIÓN": VER[r.version], "INICIO": fHora(r.inicio), "FIN": r.fin ? fHora(r.fin) : "", "ESTADO": r.estado, "PUNTAJE": r.puntaje != null ? +r.puntaje : (r.correctas ?? ""), "NOTA (/20)": r.correctas ?? "", "RESULTADO": r.estado === "finalizado" ? (r.aprobado ? "APROBADO" : "DESAPROBADO") : "", "SALIDAS": r.salidas ?? "", "FIRMADO": r.firmado ? "SÍ" : "NO", "CÓDIGO CONSTANCIA": r.codigo || "", "INTENTO": r.intento }));
    const ws = XLSX.utils.json_to_sheet(rows); ws["!cols"] = [{ wch: 5 }, { wch: 11 }, { wch: 36 }, { wch: 11 }, { wch: 30 }, { wch: 20 }, { wch: 8 }, { wch: 9 }, { wch: 9 }, { wch: 11 }, { wch: 9 }, { wch: 10 }, { wch: 13 }, { wch: 8 }, { wch: 8 }, { wch: 14 }, { wch: 8 }];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "RESULTADOS"); XLSX.writeFile(wb, `Resultados_Induccion_${EACT.fecha}.xlsx`);
  };
  $("#bEstado").onclick = async () => { const nv = EACT.estado === "abierto" ? "cerrar" : "abrir"; const enCurso = (ROWS || []).filter(r => r.estado === "en_curso" && !r.pendiente && r.qn === 20).length;
    if (nv === "cerrar" && !await pregunta("Cerrar examen", `Nadie más podrá rendir este examen.${enCurso ? ` Las ${enCurso} persona(s) que están rindiendo ahora serán ENVIADAS automáticamente con las respuestas que marcaron hasta este momento.` : ""} Podrán seguir entrando con su DNI solo para ver su nota y firmar.`, true)) return; const rs = await A("ind_admin_accion", { p_accion: nv, p_id: EACT.id }); if (rs && rs.enviados) toast(`Se enviaron ${rs.enviados} examen(es) en curso`, "ok"); EACT.estado = nv === "cerrar" ? "cerrado" : "abierto"; abrir(EACT.id); if (!(rs && rs.enviados)) toast("Examen " + EACT.estado, "ok"); };
  $("#bBorrarE").onclick = async () => { if (await pregunta("Eliminar examen del día", `Se eliminará el examen del ${fCorta(EACT.fecha)} con TODOS los exámenes rendidos y sus firmas. No se puede deshacer.`, true)) { await A("ind_admin_accion", { p_accion: "borrar_examen", p_id: EACT.id }); EXS = []; tab("examenes"); } };
  $("#bQR").onclick = () => mostrarQR();
  function mostrarQR() {
    const d = document.createElement("div"); d.className = "qrfull";
    d.innerHTML = `<img src="assets/img/logo-hochschild-blanco.png" style="height:60px"><h1>Evaluación de <span>Inducción</span> Específica</h1><div style="color:#d8d2c4">${fFecha(EACT.fecha)} · Código ${esc(EACT.codigo)}</div>
      <div class="qbox">${qrSVG(urlExamen(EACT), Math.min(420, innerHeight - 300))}</div><div style="font-size:18px">Escanee con la cámara de su celular</div><div class="small" style="color:#8d8a83;margin-top:6px">${esc(urlExamen(EACT))}</div>
      <div class="row noprint" style="margin-top:18px"><button class="btn btn-gold" data-p>🖨 Imprimir</button><button class="btn btn-line" data-d>⬇ Descargar QR</button><button class="btn btn-line" data-x>Cerrar</button></div>`;
    document.body.appendChild(d);
    $("[data-x]", d).onclick = () => d.remove(); $("[data-d]", d).onclick = () => descargarQR();
    $("[data-p]", d).onclick = () => { document.body.classList.add("qrp"); window.print(); setTimeout(() => document.body.classList.remove("qrp"), 500); };
  }
  function copiar(t) {
    const ok = () => toast("Enlace copiado", "ok");
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(ok).catch(() => prompt("Copie el enlace:", t));
    prompt("Copie el enlace:", t);
  }
  async function descargarQR(fijo) {
    const url = fijo ? baseURL() : urlExamen(EACT);
    const W = 1240, H = 1754, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
    x.fillStyle = "#1a1917"; x.fillRect(0, 0, W, H);
    const logo = new Image(); logo.src = "assets/img/logo-hochschild-blanco.png"; await logo.decode().catch(() => {});
    if (logo.width) x.drawImage(logo, (W - 300) / 2, 70, 300, 300 * logo.height / logo.width);
    x.textAlign = "center"; x.fillStyle = "#fff"; x.font = "bold 76px Arial"; x.fillText("EVALUACIÓN DE", W / 2, 350); x.fillStyle = "#c39531"; x.fillText("INDUCCIÓN ESPECÍFICA", W / 2, 440);
    x.fillStyle = "#d8d2c4"; x.font = "36px Arial"; x.fillText(fijo ? "Abre siempre el examen del día" : `${fFecha(EACT.fecha)} · ${EACT.codigo}`, W / 2, 510);
    const q = new Image(); q.src = qrPNG(url, 860); await q.decode(); x.drawImage(q, (W - 860) / 2, 570, 860, 860);
    x.fillStyle = "#fff"; x.font = "36px Arial"; x.fillText("Escanee con la cámara de su celular", W / 2, 1510);
    x.fillStyle = "#c39531"; x.fillText("20 preguntas · 45 minutos · aprueba con 15", W / 2, 1570);
    x.fillStyle = "#8d8a83"; x.font = "28px Arial"; x.fillText(url.replace(/^https?:\/\//, ""), W / 2, 1650);
    const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = fijo ? "QR_Examen_FIJO.png" : `QR_Examen_${EACT.fecha}.png`; a.click();
  }
  $("#bVers").onclick = () => {
    const vs = Array.from({ length: CFG.versiones }, (_, v) => armarVersion(EACT.id, EACT.banco, v));
    const s = sheet(`<div class="row"><div class="grow"><h2 style="font-size:22px">Versiones del ${fCorta(EACT.fecha)}</h2><div class="muted small">10 versiones de 20 preguntas · el orden de alternativas también cambia en cada una</div></div><button class="btn btn-line" data-x>✕</button></div>
      <div class="row wrapr" style="margin:12px 0">${vs.map((_, v) => `<button class="btn btn-line" data-v="${v}">Versión ${VER[v]}</button>`).join("")}</div><div id="vOut"></div>`);
    const pint = async v => { const CL = await clave(EACT.banco), CT = BANCOS[EACT.banco].cat; $$("[data-v]", s).forEach(b => b.classList.toggle("btn-dark", +b.dataset.v === v));
      $("#vOut", s).innerHTML = vs[v].map((q, i) => { const ok = desdeMascara(CL[q.id], q.perm); return `<div class="qprev"><b>${i + 1}. ${esc(q.t)}</b> <span class="tag tag-n">${esc(CT[q.c])}</span><ol type="a">${q.o.map((o, k) => `<li class="${ok.includes(k) ? "c" : ""}">${esc(o)}</li>`).join("")}</ol></div>`; }).join(""); };
    $$("[data-v]", s).forEach(b => b.onclick = () => pint(+b.dataset.v)); pint(0);
  };

  /* ---------- buscar en todos ---------- */
  let tg;
  $("#gq").oninput = () => { clearTimeout(tg); tg = setTimeout(buscar, 350); };
  async function buscar() {
    const q = $("#gq").value.trim();
    if (q.length < 3) { $("#tblG").innerHTML = `<tr><td class="muted" style="padding:16px">Escriba al menos 3 caracteres.</td></tr>`; return; }
    $("#tblG").innerHTML = `<tr><td><span class="spin"></span></td></tr>`;
    try { const l = await A("ind_admin_lista", { p_examen: null, p_q: q }); pintarTabla($("#tblG"), l, true); } catch (e) { toast(e.message, "err"); }
  }

  /* ---------- banco ---------- */
  async function clave(b = B.v) { if (!CLAVES[b]) CLAVES[b] = await A("ind_admin_clave", { p_banco: b }); return CLAVES[b]; }
  $("#bc").innerHTML += Object.entries(CAT).map(([k, v]) => `<option value="${k}">${v} (${B.q.filter(q => q.c === k).length})</option>`).join("");
  $("#bq").oninput = $("#bc").onchange = () => pintarBanco();
  async function pintarBanco() {
    $("#bInfo").textContent = `${B.q.length} preguntas sobre la Inducción Específica · ${B.q.filter(q => q.m).length} de respuesta múltiple · clave guardada en el servidor`;
    let CLAVE; try { CLAVE = await clave(); } catch (e) { return toast(e.message, "err"); }
    const q = norm($("#bq").value), c = $("#bc").value;
    $("#listaB").innerHTML = B.q.filter(x => (!c || x.c === c) && (!q || norm(x.t + " " + x.o.join(" ")).includes(q))).map(x => {
      const k = CLAVE[x.id]; return `<div class="qprev"><b>${esc(x.id)} · ${esc(x.t)}</b> <span class="tag tag-n">${esc(CAT[x.c])}</span>${x.m ? ` <span class="tag tag-mid">Múltiple</span>` : ""}<ol type="a">${x.o.map((o, i) => `<li class="${(k >> i) & 1 ? "c" : ""}">${esc(o)}</li>`).join("")}</ol></div>`;
    }).join("");
  }

  /* ---------- ajustes ---------- */
  $("#bCuenta").onclick = async () => {
    const m = $("#cuNuevoMail").value.trim(), n = $("#cuNueva").value, a = $("#cuActual").value;
    if (!a) return toast("Escriba su contraseña actual", "err"); if (!m && !n) return toast("No hay cambios", "err");
    try { await A("eval_admin_cuenta", { p_actual: a, p_email: m, p_password: n }); if (m) CORREO = m.toLowerCase(); $("#miCorreo").textContent = CORREO; ["#cuNuevoMail", "#cuNueva", "#cuActual"].forEach(x => $(x).value = ""); toast("Cuenta actualizada", "ok"); }
    catch (e) { toast(e.message, "err"); }
  };

  /* ---------- utilidades ---------- */
  const cargarJS = src => new Promise((ok, no) => { if ($(`script[src="${src}"]`)) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  function sheet(html) { const d = document.createElement("div"); d.className = "sheet"; d.innerHTML = `<div class="pan">${html}</div>`; document.body.appendChild(d); d.onclick = e => { if (e.target === d) d.remove(); }; $$("[data-x]", d).forEach(b => b.onclick = () => d.remove()); return d; }
  function pregunta(t, msg, peligro) { return new Promise(ok => { const m = document.createElement("div"); m.className = "modal"; m.innerHTML = `<div class="box"><h3>${esc(t)}</h3><p class="muted">${esc(msg)}</p><div class="acts"><button class="btn btn-line" data-n>Cancelar</button><button class="btn ${peligro ? "btn-red" : "btn-gold"}" data-s>Confirmar</button></div></div>`; document.body.appendChild(m); $("[data-n]", m).onclick = () => { m.remove(); ok(false); }; $("[data-s]", m).onclick = () => { m.remove(); ok(true); }; }); }
  const stP = document.createElement("style"); stP.textContent = `@media print{body.qrp>*:not(.qrfull){display:none!important}body.qrp .qrfull{position:static;background:#fff;color:#111;height:100vh}}`; document.head.appendChild(stP);
  window.addEventListener("unhandledrejection", e => toast(e.reason && e.reason.message || "Error", "err"));
})();
