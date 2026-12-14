# VOICE_TRAINING_GUIDE — Tu propia voz neuronal para ONIRIA

Guía para convertir **tu propia voz** (o la de alguien que te dio permiso por escrito) en un paquete `.ferVoice` que ONIRIA pueda usar sin conexión.

> **Lo que ONIRIA no hace**: no entrena redes neuronales dentro de Safari ni del iPhone. Un entrenamiento VITS necesita una GPU durante horas. ONIRIA te ayuda a **grabar y preparar** el material; el entrenamiento se hace en una computadora con GPU (propia o rentada) y el resultado vuelve a ONIRIA como paquete.
>
> **Consentimiento**: no se clonan voces de personas reales sin autorización. FER Voice Studio exige confirmar que la voz es tuya o que tienes permiso, y guarda esa declaración dentro del dataset (`dataset.json`).

---

## 1. Grabar en FER Voice Studio (iPhone o computadora)

FER Voice Studio → pestaña **«Voz propia»**:

1. Llena el **consentimiento**: nombre del hablante, «la voz es mía o tengo autorización», «entiendo que se creará una voz sintética» y, si es de otra persona, una nota de cómo se dio el permiso.
2. Lee las **frases guía** (30 frases originales en español con preguntas, exclamaciones, números, nombres purépechas y diálogo) o escribe las tuyas.
3. Cada toma se convierte en el dispositivo a **WAV mono 22 050 Hz PCM 16 bits**, se recortan los silencios de los extremos y se normaliza el pico.
4. Escucha cada clip y borra los que tengan ruido, tos o errores.
5. **Exportar ZIP**: descarga un dataset estilo LJSpeech:

```
wavs/fer_0001.wav …
metadata.csv        fer_0001|texto|texto
dataset.json        manifiesto + consentimiento
README.txt
```

### Cuánto grabar

| Minutos limpios | Resultado esperable |
| --- | --- |
| < 30 | No recomendable: voz inestable |
| **30** (mínimo) | Afinado (*fine-tuning*) usable desde un modelo base en español |
| **120** (recomendado) | Mejor naturalidad y menos errores |

Consejos: siempre el mismo micrófono y la misma habitación, sin eco ni música, 15–20 cm del micrófono, voz natural (no actuada), varias sesiones cortas. El acento se conserva: si eres de Michoacán, lee como hablas.

## 2. Entrenar (computadora con GPU)

Se usa **Piper** (VITS), el mismo tipo de modelo que ya ejecuta ONIRIA. Resumen del flujo de Piper (consulta su documentación vigente, los comandos pueden cambiar):

1. Instala Piper en modo entrenamiento (Python, PyTorch con CUDA).
2. **Preprocesa** el dataset con idioma español y formato LJSpeech (`metadata.csv`, carpeta `wavs`, 22 050 Hz, un solo hablante).
3. **Afina desde un punto de control en español** de calidad `medium` (por ejemplo, el de `es_MX-ald-medium`, licencia MIT). Entrenar desde cero requiere muchas más horas de audio.
4. Entrena hasta que el audio de validación suene limpio (en una GPU moderna suelen bastar algunas horas para un afinado; depende del dataset).
5. **Exporta a ONNX** (`model.onnx` + `config.json` de Piper).

Notas importantes:
- Usa una configuración de **calidad `medium`** (≈ 60 MB). Los modelos `high` grandes pueden ser varias veces más lentos en un iPhone.
- El G2P de ONIRIA produce IPA estilo eSpeak `es-419`. Para que tu modelo pronuncie igual dentro de ONIRIA, preprocesa con el fonemizador eSpeak `es-419` (el mismo inventario de fonemas que usan los modelos Piper en español).

## 3. Empaquetar como `.ferVoice`

Crea un `spec.json` (ver `voice-packs/specs/` como ejemplo):

```json
{
  "model": "ruta/model.onnx",
  "config": "ruta/model.onnx.json",
  "manifest": {
    "id": "fer.es-mx.mi-voz.medium",
    "version": "1.0.0",
    "name": "MI VOZ · es_MX (medium)",
    "description": "Mi propia voz, entrenada con 90 minutos grabados en FER Voice Studio.",
    "language": "es", "dialect": "es_MX_michoacan", "accentLabel": "Español de Michoacán",
    "gender": "masculine", "architecture": "piper-vits", "phonemizer": "fer-es-g2p-1",
    "sampleRate": 22050, "quality": "medium",
    "defaults": { "lengthScale": 1, "noiseScale": 0.667, "noiseW": 0.8 },
    "supportedControls": ["speed", "expressiveness", "rhythmVariation", "sentenceSilence"],
    "license": {
      "model": "Uso personal",
      "dataset": "Grabaciones propias con consentimiento (dataset.json)",
      "attribution": "Voz de <tu nombre>. Afinada desde Piper es_MX-ald-medium (MIT).",
      "urls": []
    },
    "provenance": {
      "sourceModel": "Piper es_MX-ald-medium", "trainedBy": "<tu nombre>",
      "finetunedFrom": "Piper es_MX-ald-medium",
      "obtainedFrom": "Entrenamiento propio", "packagedBy": "<tu nombre>"
    }
  }
}
```

```bash
npm run voices:build -- spec.json voice-packs/fer.es-mx.mi-voz.medium.ferVoice
```

Luego: FER Voice Studio → Voces → **Instalar desde archivo** (o copia el `.ferVoice` a `voice-packs/` del servidor).

## 4. Usarla

- Prueba y compárala A/B con MATEO o ELENA en FER Voice Studio.
- Guarda un perfil (estilo, velocidad, tono) y asígnalo a un personaje en la Biblioteca de Recuerdos.
- Las identidades pendientes del catálogo (VICENTE, LUCÍA, EFRAÍN, ONIRIA, SANTIAGO) solo se activarán cuando exista un modelo real con licencia y consentimiento; esta guía es el camino para crearlas.

## 5. Ética

- Solo tu voz o voces con permiso explícito y documentado.
- No uses la voz sintética para hacerte pasar por otra persona ni para engañar.
- ONIRIA etiqueta siempre el audio generado como voz sintética.
