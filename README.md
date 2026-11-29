# Evaluación de Inducción Específica · U.M. Pallancata – Selene

Examen por QR que reemplaza la entrevista de ingreso: **20 preguntas para marcar, 45 minutos, aprueba con 15/20**, tomadas de un banco de **100 preguntas** sobre la Inducción Específica HOC (conceptos e IPERC, PETS/PETAR, estándares de alto riesgo, colores, extintores, EPP, reglas de oro, tolerancia cero, emergencias Z1, negativa al trabajo, cultura HOC, ADN de la seguridad y reglas internas).

## Cómo se usa
1. `admin` (cuenta de Seguridad Industrial) → **Generar examen de hoy**: crea el código y el **QR del día**.
2. Los trabajadores escanean el QR, llenan **apellidos y nombres, DNI, empresa (y cargo)**, rinden el examen y firman.
3. A cada uno le toca al azar una de las **10 versiones (A–J)** del día; cambian preguntas y orden de alternativas. Cada día tiene versiones nuevas.
4. En el panel: lista del día con filtro por nombre, **PDF de cada examen** (formato del examen de CIA Minera Ares, con preguntas, respuestas, datos y firma), PDF de todos, Excel, y **búsqueda en todos los días**.
5. **Seguimiento en vivo** (se actualiza cada 10 s): quién está rindiendo, en qué pregunta va, cuántas respondió, tiempo restante y salidas. Botones **+5′/+10′** (más tiempo), **🔓 Desbloquear** (reabre el mismo examen con sus respuestas y salidas en 0) y **↺ Recuperación** (el mismo examen que ya rindió, en blanco, con el tiempo que elija el evaluador; el intento anterior queda en el historial).
6. **QR fijo**: un solo QR para imprimir que siempre abre el examen del día.

## Datos y almacenamiento
- Proyecto Supabase **OPT control**, tablas `eval_examenes`, `eval_rendiciones`, `eval_clave` (no toca las tablas `diapo_`).
- La **clave de respuestas solo está en la base de datos**; el servidor califica. El banco publicado (`js/banco_v1.js`) no tiene respuestas.
- No se guardan PDFs: cada examen guarda sus datos (≈1 KB) y la firma en JPEG (≈5 KB). El PDF se genera igual cada vez al descargarlo. 500 MB alcanzan para decenas de miles de exámenes.
- `banco_v1.js` no se modifica nunca (los exámenes guardados lo usan para rearmar su PDF). Para cambiar preguntas se crea `banco_v2.js` y su clave.
