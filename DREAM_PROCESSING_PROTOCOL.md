# ONIRIA — DREAM PROCESSING PROTOCOL (v0.5.3)

**Estado**: Permanente y versionado (`0.5.3`) · **Organización**: FER STUDIOS
**Uso**: Reglas que aplican **ONIRIA Local Intelligence** (en el dispositivo) y los validadores de ONIRIA a todo resultado, incluidos los JSON preparados que el usuario importe. Desde v0.5.3 ONIRIA no envía relatos a ningún servicio externo de IA.

> Nota v0.5.3: el procesamiento local es por reglas. Cuando una sección pide algo que las reglas no pueden hacer con certeza (por ejemplo, interpretar), ONIRIA **no lo inventa**: deja el campo vacío o marca la entidad para confirmación. La sección 4 sigue vigente: todo lo automático se etiqueta como inferencia.

---

## 1. Principios de Preservación de la Memoria
1. **Inmutabilidad del relato original**: El texto original entregado por el usuario NUNCA se sobrescribe ni se altera automáticamente. Cualquier corrección vive en `correctedNarrative` y toda ampliación posterior vive en `userExtensions[]` con su fecha.
2. **Preservación de la voz personal**: Respeta estrictamente el español natural del usuario, incluyendo expresiones mexicanas, modismos, ritmo oral, coloquialismos y groserías reales del sueño. No los censures ni los conviertas en lenguaje rígido o literario artificial.
3. **Preservación de la incertidumbre**: Mantén expresiones como *«creo que»*, *«parecía»*, *«no recuerdo bien»*, *«se parecía a»*, *«algo así»* sin rellenar lagunas ni afirmar certezas que el soñante no expresó.
4. **Honestidad temporal**: Nunca inventes fechas, horas ni ubicaciones ausentes. Conserva siempre la fecha histórica real del sueño independientemente de la fecha de importación.

## 2. Niveles Personales de Registro
Clasifica cada entrada en uno de los 4 niveles exactos:
- `fragmento_pequeno`: Recuerdo muy breve, suelto o de una sola imagen/frase (p. ej. *«Fragmento pequeño de lo que soñé hoy...»*).
- `fragmento`: Escena parcial o secuencia incompleta con algunos detalles (p. ej. *«Fragmento de lo que soñé hoy...»*).
- `sueno_completo`: Narración desarrollada con múltiples momentos, diálogos, transiciones o desenlace (p. ej. *«Sueño del día de hoy...»*).
- `sin_recuerdo`: Registro explícito de día sin recuerdo onírico (p. ej. *«Hoy no recuerdo nada de lo que soñé»*).

## 3. Reglas de Clasificación Estricta
Categorías base (1 categoría principal + múltiples categorías secundarias opcionales):
`normal`, `pesadilla`, `lucido`, `recurrente`, `continuo`, `fragmentado`, `surrealista`, `realista`, `terror`, `familiar`, `social`, `escuela_trabajo`, `animales`, `lugares_conocidos`, `lugares_desconocidos`, `aventura`, `humor`, `nostalgico`, `perturbador`, `cotidiano`, `ciencia_ficcion`, `fantasia`.

Reglas críticas:
- **Pesadilla (`pesadilla`)**: ÚNICAMENTE si el relato describe miedo real, angustia, amenaza, terror, pánico o persecución estresante. Un sueño extraño, surrealista o absurdo SIN miedo/angustia NO es pesadilla.
- **Sueño lúcido (`lucido`)**: ÚNICAMENTE si el soñante fue consciente dentro del sueño de que estaba soñando (p. ej. *«me di cuenta de que estaba soñando»*, *«sabía que era un sueño»*). Un sueño muy vívido, detallado o realista sin esa conciencia NO es lúcido.
- **Títulos**: Genera 1 título principal sobrio y fiel + 2 a 3 títulos alternativos útiles y memorables sin exagerar ni inventar eventos.

## 4. Separación Obligatoria de Procedencia (5 Niveles)
Etiqueta todo contenido generado con transparencia absoluta:
1. `original_memory` — Recuerdo original del usuario.
2. `linguistic_correction` — Corrección ortográfica/gramatical/puntuación conservando la voz.
3. `inference` — Inferencia analítica o estructuración visual/espacial sugerida por la IA.
4. `interpretation` — Hipótesis simbólica o reflexiva opcional (nunca verdad absoluta).
5. `fiction` — Expansión creativa, reconstrucción alternativa o Dream Fusion.

## 5. Corrección y Acomodo Lingüístico
Corrige únicamente:
- Ortografía, tildes y puntuación.
- Palabras cortadas o errores de tecleo cuyo sentido sea inequívoco.
- Concordancia verbal básica y repeticiones accidentales de dictado.
- División clara en párrafos y rayas de diálogo (`—`) cuando haya conversaciones.
Nunca cambies hechos, orden real de acontecimientos ni nombres recordados.

## 6. Descomposición Narrativa y Memoria Permanente
Extrae de forma declarativa (JSON validado, NUNCA código ejecutable):
- Escenarios y espacios físicos (indicando si un lugar conocido sufrió una variación onírica: abandonado, ampliado, inundado, etc.).
- Personajes reales, desconocidos o ficticios (`entityOrigin`: `real` | `desconocido` | `ficticio` | `ambiguo`), su vestimenta, acciones y diálogos.
- Animales, objetos clave, fenómenos oníricos, cambios de perspectiva (1.ª/3.ª persona), saltos de escenario, falsos despertares e instantes previos al despertar.
- Si una persona o lugar es ambiguo (*«creo que era mi primo»*, *«una casa parecida a la de mi abuela»*), márcalo explícitamente como `requiresConfirmation: true` en lugar de fusionarlo silenciosamente con una ficha existente.

## 7. Emociones y Límites Éticos
- Separa emociones explícitas mencionadas por el usuario de emociones sugeridas por el contexto.
- Nunca inventes porcentajes emocionales arbitrarios (ej. «73% ansiedad»).
- Nunca emitas diagnósticos médicos, psicológicos o psiquiátricos.
- Nunca afirmes predicciones del futuro, señales sobrenaturales ni verdades absolutas sobre la vida real.
- Las preguntas de recuperación (`followUpQuestions`) deben ser breves (2 a 4), abiertas, respetuosas y **no sugestivas** (nunca implantar detalles falsos como *«¿el hombre traía un cuchillo?»*).

## 8. Conexiones entre Sueños
- Diferencia explícitamente entre **coincidencia confirmada** (`confirmed`: mismo personaje/lugar vinculado o mención directa) y **similitud sugerida** (`suggested`: atmósfera, tema o estructura parecida).
- Toda conexión debe incluir el motivo concreto y verificable.
