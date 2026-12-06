# Traductor Godín — Chat Legal y Financiero de México

Aplicación web con inteligencia artificial (Google Gemini) diseñada para traducir jerga legal, fiscal, laboral y financiera de **México** a lenguaje cotidiano y fácil de entender.

## Características principales

- **100% basado en leyes de México**: SAT / Código Fiscal de la Federación, Ley Federal del Trabajo (LFT), IMSS, INFONAVIT, CONDUSEF, PROFECO, Código Civil y reglamentos municipales.
- **Lenguaje claro y cotidiano**: Respuestas sin jerga legal complicada.
- **Filtro estricto de dominio**: Solo atiende dudas legales, fiscales, laborales, trámites gubernamentales y financieros.
- **Modo Trámite ("¿Qué me piden y para qué?")**: Permite escribir, pegar o subir una notificación (PDF, foto JPG/PNG/WEBP, Word `.docx` o texto `.txt`) y devuelve un resumen estructurado con:
  1. **¿Qué es?**
  2. **¿Qué pasa si lo ignoras?**
  3. **¿Qué documentos necesitas?** (con lista interactiva para marcar los que ya tienes)
  4. **¿A qué ventanilla ir?**
- **Tecnicismos resaltados con tarjeta interactiva**: Al pasar el mouse (o tocar en móvil) sobre cualquier tecnicismo resaltado, se muestra una tarjeta flotante con su significado en términos simples.
- **Ejemplo cotidiano obligatorio**: Cada respuesta legal o financiera cierra con un ejemplo sencillo ambientado en México.

## Cómo ejecutarlo

1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Verifica que tu archivo `.env` tenga tu clave de API de Gemini (`GEMINI_API_KEY`).
3. Inicia el servidor:
   ```bash
   npm start
   ```
4. Abre en tu navegador: `http://localhost:3000`
