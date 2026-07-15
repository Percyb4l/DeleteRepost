# TikTok Unrepost

Extensión de Chrome para **detectar y eliminar reposts de TikTok de forma masiva**, similar a Unrepostify.

Funciona 100% en tu navegador usando tu sesión de TikTok. **No pide contraseña** ni envía datos a servidores externos.

## Características

- Detecta cuántos reposts tiene tu cuenta
- Elimina todos los reposts automáticamente
- Panel flotante en TikTok con progreso en tiempo real
- Pausar / continuar durante la eliminación
- Retrasos configurables entre acciones (para evitar límites de TikTok)

## Cómo funciona

La extensión usa las mismas APIs internas que TikTok Web:

1. Lista tus reposts con `/api/repost/item_list/`
2. Elimina cada repost con `/tiktok/v1/upvote/delete`

Es equivalente a abrir cada video, pulsar Compartir → Quitar repost, pero mucho más rápido.

## Instalación (modo desarrollador)

1. Clona o descarga esta carpeta
2. Abre Chrome y ve a `chrome://extensions/`
3. Activa **Modo de desarrollador**
4. Clic en **Cargar descomprimida**
5. Selecciona la carpeta `tiktok-unrepost`
6. (Opcional) Fija la extensión en la barra de herramientas

## Uso

1. Inicia sesión en [tiktok.com](https://www.tiktok.com)
2. Haz clic en el icono de **TikTok Unrepost**
3. Pulsa **Detectar reposts** para ver cuántos tienes
4. Pulsa **Eliminar todos** para iniciar la limpieza masiva
5. Sigue el progreso en el panel flotante dentro de TikTok

## Configuración

- **Retraso mínimo / máximo**: tiempo aleatorio entre cada eliminación (recomendado: 1–3 segundos)
- Si tienes muchos reposts, usa retrasos más altos (2–5 s) para reducir riesgo de bloqueos temporales

## Privacidad

- Solo se ejecuta en `tiktok.com`
- No recopila ni transmite datos personales
- Usa únicamente la sesión ya iniciada en tu navegador

## Aviso

Esta herramienta automatiza acciones en tu cuenta de TikTok. Úsala bajo tu responsabilidad y respeta los [Términos de servicio de TikTok](https://www.tiktok.com/legal/terms-of-service).

## Estructura del proyecto

```
tiktok-unrepost/
├── manifest.json    # Configuración de la extensión (Manifest V3)
├── background.js    # Service worker (secUid, apertura de pestañas)
├── content.js       # Lógica principal en TikTok (contar/eliminar)
├── popup.html       # Interfaz del popup
├── popup.js         # Lógica del popup
├── popup.css        # Estilos del popup
└── icons/           # Iconos de la extensión
```

## Licencia

MIT
