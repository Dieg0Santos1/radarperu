# Activar la revisión automática de audios en Radar Perú

1. En phpMyAdmin, selecciona la base de datos de Radar Perú e importa `database/voice_automatic_review.sql` desde el ZIP.
2. Extrae el ZIP en la raíz del subdominio. Permite que se reemplacen los archivos con el mismo nombre, incluido `.htaccess`.
3. En `backend/.env` del hosting, agrega `OPENAI_API_KEY=` con una clave de API del proyecto. El servidor enviará el archivo de voz a OpenAI para transcribirlo y usará OpenStreetMap para resolver la vía. La transcripción usa la facturación de la API.
4. En cPanel → **Trabajos cron**, configura una ejecución cada minuto. Usa el ejecutable PHP de línea de comandos del hosting y la ruta absoluta a `backend/review_voice_reports.php`. Ejemplo para una instalación bajo `public_html`:

   ```cron
   * * * * * /usr/local/bin/php /home/TU_USUARIO/public_html/backend/review_voice_reports.php
   ```

5. Envía un reporte nuevo con GPS activo. Para probar un cierre o desvío indica el nombre completo de la calle, por ejemplo «Calle Los Pinos cerrada». Para corregir un límite, indica una sola velocidad, por ejemplo «El límite de velocidad es de 50 kilómetros por hora».

El proceso publica únicamente cuando reconoce un tipo de reporte y una vía de forma clara. Para un cierre o desvío busca la calle mencionada dentro de 300 m. Las correcciones de velocidad se publican para el tramo identificado. Los clips sin audio legible, GPS adecuado o una vía clara quedan pendientes en el panel. Los reportes antiguos siguen disponibles para revisión manual.

Si el panel sigue mostrando reportes pendientes, ejecuta el mismo comando del cron desde la Terminal de cPanel con `--diagnostico` al final. Este modo indica si la clave está configurada, si faltan tablas y qué reportes pueden revisarse. No transcribe audios ni modifica reportes.
