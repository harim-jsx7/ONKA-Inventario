# ONKA Inventario

[Probar el simulador](https://harim-jsx7.github.io/ONKA-Inventario/) · [Ver pruebas en GitHub Actions](https://github.com/harim-jsx7/ONKA-Inventario/actions)

**Dos modos.** GitHub Pages ejecuta React y un simulador en memoria (demo.js y sample.json). Los cambios se pierden al recargar. No se envían registros al servidor. En modo completo, el mismo panel usa FastAPI y PostgreSQL. Para reproducir la vista pública ejecuta `npm ci`, `npm run demo` y `npx vite preview --outDir demo-dist`.

Demostración de análisis para una distribuidora ficticia en Lima. Incluye 24 productos y movimientos de los últimos 90 días al crear la base. El historial es sintético, con saldo inicial implícito. No introducir datos reales. Sin autenticación, solo para uso local.

![Resumen](resumen.png)

## Inicio con Docker Compose

Desde esta carpeta, crea un archivo .env con una línea POSTGRES_PASSWORD= seguida de una clave aleatoria alfanumérica de 32 caracteres o más. No compartas el archivo. En PowerShell puedes generarlo una sola vez con:

    if (!(Test-Path .env)) { "POSTGRES_PASSWORD=$([guid]::NewGuid().ToString('N'))" | Set-Content -Encoding ascii .env }
    docker compose up --build -d

Abre http://127.0.0.1:8137/ y http://127.0.0.1:8137/docs. Para detener conservando datos usa docker compose down. No cambies la clave de un volumen ya inicializado. Si la demo portátil ocupa el puerto 8137, detén primero esa instancia o cambia el puerto del host en compose.yaml.

## Validación

    docker compose exec -u 0 app pip install httpx==0.28.1
    docker compose exec app python -m unittest -v

Las pruebas crean y eliminan esquemas aislados. Verifican la suma diaria, los intervalos, el stock insuficiente, la reposición, las cantidades y los reintentos. La variante probada localmente usa Python 3.12, PostgreSQL 19 y Node 25. El contenedor se preparó para PostgreSQL 17 y Node 22. Verifica el flujo de Docker en un equipo con Docker antes de presentarlo como probado.

## Desarrollo sin Docker

Con Node 22.12+, Python 3.12 y una base PostgreSQL vacía para pruebas, define DATABASE_URL en tu entorno (postgresql://usuario:clave@localhost:5432/inventario). No uses bases de producción.

    npm ci
    npx vite build
    python -m pip install -r requirements.txt httpx==0.28.1
    python -m unittest -v
    python -m uvicorn main:app --port 8137

## Decisiones técnicas

React y Vite construyen el panel. FastAPI sirve los archivos y expone GET /api/report?days=30 y POST /api/movements. El reporte usa una instantánea consistente de PostgreSQL en hora de Lima. Los períodos 7, 30 y 90 afectan al gráfico y al historial. Las tarjetas usan saldos actuales. El valor suma unidades por costo unitario en soles. Los estados son agotado (0), bajo (positivo hasta el mínimo incluido) y óptimo (por encima del mínimo). La sugerencia para un producto bajo o agotado es dos veces el mínimo menos el saldo. Es una regla de demostración, no un pronóstico de demanda.

Cada movimiento bloquea la fila del producto dentro de una transacción. Un identificador único evita aplicar dos veces el mismo envío. Ante errores de stock se revierte la transacción completa. Para producción harían falta autenticación, permisos por empresa, auditoría de usuarios, copias de seguridad y controles de exposición.

## Guion de 45 segundos

1. Abre el resumen y pregunta qué comprarían hoy para evitar un despacho incompleto.
2. En la carga inicial, muestra Burbuja protectora, código EMB-104. Hay cero unidades, el mínimo es 80 y se sugieren 160.
3. Registra una entrada de 160. Comprueba que el producto sale de la lista de reposición y aparece en el historial. Prueba una salida de 161 para mostrar la protección contra saldo negativo.
4. Exporta el historial a CSV. Pregunta cómo fijan sus mínimos y cuánto tarda el proveedor en reponer. Para repetir el ejemplo, registra una salida de 160 si ese sigue siendo el saldo.

