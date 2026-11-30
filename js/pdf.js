/* Constancia PDF del examen (formato del examen de Inducción Específica de CIA Minera Ares).
   El PDF NO se guarda en la nube: se arma en el navegador a partir de los datos guardados (pocos KB por examen). */
let _logo = null;
async function logoAres() {
  if (_logo) return _logo;
  const b = await fetch("assets/img/logo-ares.jpg").then(r => r.blob());
  _logo = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
  return _logo;
}
const latin = s => (s || "").toString().replace(/→/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x00-\xFF–—•…«»€]/g, "");

/* det = respuesta de ind_admin_detalle: { r, examen, clave } */
function datosPDF(det) {
  const r = det.r, e = det.examen;
  const preg = armarVersion(e.id, e.banco, r.version, r.qids).map((q, i) => {
    const k = det.clave ? det.clave[i] : null, resp = r.resp ? r.resp[i] : 0;
    const parcial = r.puntaje != null;   // exámenes calificados con puntaje parcial (desde v2 de calificación)
    const pts = k == null ? 0 : parcial ? credito(k, q.o.length, resp || 0) : ((resp || 0) === k ? 1 : 0);
    return { ...q, sel: desdeMascara(resp || 0, q.perm), ok: k == null ? [] : desdeMascara(k, q.perm), bien: k != null && (resp || 0) === k, pts };
  });
  return { ...r, fecha: e.fecha, examen_codigo: e.codigo, preg };
}

async function pdfExamenes(lista, nombreArchivo) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const logo = await logoAres();
  lista.forEach((d, i) => { if (i) doc.addPage(); dibujarExamen(doc, d, logo); });
  doc.save(nombreArchivo);
}

function dibujarExamen(doc, d, logo) {
  const W = 210, H = 297, X1 = 18, X2 = 110, CW = 84, TOP2 = 50, BOT = 280;
  const pag0 = doc.getNumberOfPages();
  const enc = () => {
    doc.setFillColor(178, 178, 178); doc.rect(14, 7, W - 28, 7, "F");
    doc.setFillColor(240, 168, 0); doc.rect(14, 15, W - 28, 0.9, "F");
    doc.addImage(logo, "JPEG", 28, 19, 40, 22);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(20);
    ["EVALUACIÓN", "INDUCCIÓN ESPECÍFICA", "CIA MINERA ARES S.A.C.", "U.M. PALLANCATA - SELENE"].forEach((t, i) => doc.text(t, 140, 25 + i * 4.6, { align: "center" }));
  };
  enc();
  // ----- datos del evaluado -----
  const nota = `${d.correctas ?? "—"} / 20`;
  const filas = [
    ["APELLIDOS Y NOMBRES:", d.nombres, `VERSIÓN: ${VER[d.version]}`],
    ["DNI:", d.dni, `INTENTO: ${d.intento || 1}`],
    ["EMPRESA:", d.empresa, `CARGO: ${d.cargo || "—"}`],
    ["FECHA:", `${fCorta(d.fecha)}   (${fHora(d.inicio).slice(0, 5)} - ${fHora(d.fin).slice(0, 5)})`, `NOTA: ${nota}`]
  ];
  let y = 46; doc.setDrawColor(40); doc.setLineWidth(0.25);
  filas.forEach(([a, b, c], i) => {
    doc.rect(X1, y, 44, 6.4); doc.rect(X1 + 44, y, 82, 6.4); doc.rect(X1 + 126, y, 48, 6.4);
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.setTextColor(20); doc.text(a, X1 + 1.5, y + 4.3);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.text(doc.splitTextToSize(latin(b), 80)[0] || "", X1 + 45.5, y + 4.3);
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6);
    if (i === 3) { doc.setTextColor(d.aprobado ? 30 : 176, d.aprobado ? 130 : 42, d.aprobado ? 70 : 42); doc.text(`${c}  ${d.aprobado ? "APROBADO" : "DESAPROBADO"}`, X1 + 127.5, y + 4.3); doc.setTextColor(20); }
    else doc.text(doc.splitTextToSize(latin(c), 46)[0], X1 + 127.5, y + 4.3);
    y += 6.4;
  });
  doc.setFont("helvetica", "italic"); doc.setFontSize(6.6); doc.setTextColor(90);
  doc.text("Leyenda:  [X] alternativa marcada por el evaluado  ·  texto en verde = respuesta correcta  ·  texto en rojo = marcada incorrecta", X1, y + 4);
  // ----- preguntas en dos columnas -----
  let col = 0, cy = y + 9;
  const cx = () => col === 0 ? X1 : X2;
  const nueva = () => { if (col === 0) { col = 1; cy = pagIni; } else { doc.addPage(); enc(); col = 0; cy = TOP2; pagIni = TOP2; } };
  let pagIni = cy;
  d.preg.forEach((q, i) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    const tl = doc.splitTextToSize(latin(`${i + 1}.- ${q.t}`), CW);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.6);
    const ol = q.o.map(o => doc.splitTextToSize(latin(o), CW - 12));
    const alto = tl.length * 3.4 + ol.reduce((a, l) => a + l.length * 3.2 + 0.6, 0) + 5;
    if (cy + alto > BOT) nueva();
    const x = cx();
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(20); doc.text(tl, x, cy); cy += tl.length * 3.4 + 0.8;
    q.o.forEach((o, k) => {
      const sel = q.sel.includes(k), ok = q.ok.includes(k);
      doc.setDrawColor(60); doc.setLineWidth(0.2); doc.rect(x + 3, cy - 2.4, 2.6, 2.6);
      if (sel) { doc.setLineWidth(0.45); doc.line(x + 3.3, cy - 2.1, x + 5.3, cy - 0.1); doc.line(x + 5.3, cy - 2.1, x + 3.3, cy - 0.1); }
      doc.setFont("helvetica", ok ? "bold" : "normal"); doc.setFontSize(7.6);
      if (ok) doc.setTextColor(25, 125, 65); else if (sel) doc.setTextColor(176, 42, 42); else doc.setTextColor(40);
      doc.text(ol[k].map((l, j) => (j ? "    " : `${LETRA[k]}. `) + l), x + 7, cy);
      cy += ol[k].length * 3.2 + 0.6;
    });
    doc.setFont("helvetica", "bold"); doc.setFontSize(6.6);
    if (q.bien) { doc.setTextColor(25, 125, 65); doc.text("CORRECTA (1 pto)", x + CW, cy, { align: "right" }); }
    else if (q.pts > 0) { doc.setTextColor(190, 120, 0); doc.text(`PARCIAL (${fmtPts(q.pts)} pto)`, x + CW, cy, { align: "right" }); }
    else { doc.setTextColor(176, 42, 42); doc.text(q.sel.length ? "INCORRECTA (0 ptos)" : "SIN RESPONDER (0 ptos)", x + CW, cy, { align: "right" }); }
    doc.setTextColor(20); cy += 4.4;
  });
  // ----- cierre: resultado, declaración y firma -----
  const altoCierre = 70;
  if (col === 0 && cy + altoCierre > BOT) { col = 1; cy = pagIni; }
  if (cy + altoCierre > BOT || col === 1) { doc.addPage(); enc(); cy = TOP2; }
  let z = cy + 2;
  doc.setFillColor(d.aprobado ? 229 : 251, d.aprobado ? 244 : 233, d.aprobado ? 234 : 231); doc.setDrawColor(d.aprobado ? 30 : 176, d.aprobado ? 130 : 42, d.aprobado ? 70 : 42);
  doc.setLineWidth(0.5); doc.rect(X1, z, 174, 12, "FD");
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(d.aprobado ? 30 : 176, d.aprobado ? 130 : 42, d.aprobado ? 70 : 42);
  doc.text(`${d.aprobado ? "APROBADO" : "DESAPROBADO"}  ·  ${d.puntaje != null ? `Puntaje ${fmtPts(+d.puntaje)}` : `${d.correctas} de 20 correctas`}  ·  Nota ${d.correctas}/20`, X1 + 87, z + 7.8, { align: "center" });
  z += 17; doc.setTextColor(40); doc.setFont("helvetica", "normal"); doc.setFontSize(7.4);
  const decl = doc.splitTextToSize(latin(`Declaro que rendí personalmente esta evaluación de Inducción Específica, sin ayuda de terceros ni material de consulta, en un tiempo máximo de ${(d.duracion || CFG.minutos) + (d.extra_min || 0)} minutos, y que los datos consignados son correctos. Nota mínima aprobatoria: 15 de 20.${d.puntaje != null ? " En las preguntas de varias alternativas se otorga puntaje parcial; la nota es el puntaje redondeado." : ""} Evaluación registrada electrónicamente con fecha y hora del servidor (inicio ${fHora(d.inicio)}, fin ${fHora(d.fin)}). Salidas de la página registradas: ${d.salidas || 0}. Envío: ${d.motivo === "tiempo" ? "por término del tiempo" : d.motivo === "salidas" ? "automático por salidas de la página" : d.motivo === "cerrado" || d.motivo === "evaluador" ? "cerrado por el evaluador" : "manual"}.`), 174);
  doc.text(decl, X1, z); z += decl.length * 3.2 + 6;
  if (d.firma) { try { doc.addImage(d.firma, d.firma.startsWith("data:image/jpeg") ? "JPEG" : "PNG", X1 + 8, z, 56, 19); } catch (e) {} }
  doc.setDrawColor(40); doc.setLineWidth(0.3); doc.line(X1, z + 21, X1 + 72, z + 21);
  doc.setFontSize(7.4); doc.setFont("helvetica", "bold"); doc.text("Firma del evaluado", X1 + 36, z + 24.5, { align: "center" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(6.8);
  doc.text(latin(d.nombres), X1 + 36, z + 28, { align: "center" }); doc.text(d.firmado ? `Firmado: ${fCorta(d.firmado)} ${fHora(d.firmado)}` : "Pendiente de firma", X1 + 36, z + 31.2, { align: "center" });
  if (d.codigo) { try { doc.addImage(qrPNG(baseURL() + "?c=" + d.codigo, 240), "PNG", X1 + 152, z - 2, 22, 22); } catch (e) {} doc.setFontSize(6.4); doc.text("Verificar: " + d.codigo, X1 + 163, z + 23.5, { align: "center" }); }
  // ----- pie de página -----
  const n = doc.getNumberOfPages();
  for (let p = pag0; p <= n; p++) {
    doc.setPage(p); doc.setFont("helvetica", "normal"); doc.setFontSize(6.6); doc.setTextColor(120);
    doc.text(latin(`Constancia ${d.codigo || "—"} · ${d.nombres} · DNI ${d.dni} · Examen ${d.examen_codigo || ""} versión ${VER[d.version]} · Página ${p - pag0 + 1} de ${n - pag0 + 1}`), W / 2, 290, { align: "center" });
  }
}
