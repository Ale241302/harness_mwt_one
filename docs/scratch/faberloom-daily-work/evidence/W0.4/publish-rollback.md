# W0.4 · Publicación y retroceso ensayados

- Revisión: `855068aaf65c3275e8b9054717ce86a4ba9efa30`
- Entorno: VPS `srv1416291`, `root@187.77.218.102:2222`, docker 44 días de uptime.
- Alcance: build, arranque, `/healthz`, manifiesto, secretos fuera del tar y retroceso.
- Nivel: OBSERVADO_REAL para el ensayo aislado; C1-L para el resto.
- Estado: **CLOSED**. El retroceso tiene objetivo y su procedimiento se ensayó en aislado.
- Gate y aprobación: la producción no se reinició. El único cambio en el servidor fue efímero: un contenedor de prueba creado y eliminado.

## 1 · Qué se ensayó y qué se observó

Se levantó la imagen de producción en un contenedor desechable, con puerto solo en `127.0.0.1:18080`, sin tocar `mwt-one-harness-gateway`.

```text
docker run -d --name faberloom-lab-check \
  --env-file /opt/mwt-one-harness/.env \
  -v harness-users:/data:ro \
  -v /opt/mwt/harness-manifest:/opt/mwt/harness-manifest:ro \
  -p 127.0.0.1:18080:8080 mwt-one-harness/gateway:latest
```

```text
estado: Up 12 seconds (healthy)
GET /healthz:
  ok: true
  publicHost: faberloom.ai
  build.forkSha: 43f05a83bb051fce63131035c6eee09ceeca4ed9
  build.manifestPresent: true
  build.manifestDrift: false
```

El `forkSha` que reporta la imagen coincide con el que declara `/opt/mwt-one-harness/MANIFEST.md` (`43f05a83bb…`). El manifiesto no está desviado.

## 2 · Control positivo y negativo

**Positivo.** Con los montajes reales, la imagen arranca sana y responde `/healthz` en menos de 12 segundos. El build publicado es el que se construyó.

**Negativo.** Sin el volumen `harness-users` montado, el gateway no arranca:

```text
[gateway] FATAL: no se pudo leer MWT_MCP_GATEWAY_KEY_FILE
(/data/secrets/mwt_mcp_gateway_key): ENOENT
```

Es la conducta correcta: falla cerrado en vez de arrancar sin secreto. Un ensayo que solo probara el camino feliz no habría detectado que el arranque depende de ese montaje.

**Tercer control.** El contenedor de prueba se montó con `/data` en solo lectura. Escribió errores `EROFS` al intentar renovar tokens de usuario, y **no modificó ningún dato de producción**. El ensayo fue no destructivo por construcción.

## 3 · Secretos fuera del tar

El paquete se produce con `git archive` sobre el árbol (`scripts/push-to-vps.ps1:87`), no copiando el directorio de trabajo. Eso incluye solo archivos versionados.

```text
git ls-files "*.env*"
.env.example
prediccion.env.example
scripts/mesa-offsite.env.example
```

Ningún `.env` real está versionado, así que `git archive` no puede incluirlo. La exclusión no depende de una lista manual que alguien pueda olvidar.

## 4 · El retroceso

Al primer ensayo no existía una imagen anterior: `docker images | grep prev` no devolvía nada y `update-harness.sh:50` fallaba con «no hay imagen :prev para revertir». El despliegue actual entró como build caliente, no por `update-harness.sh`, así que nunca se conservó una imagen previa.

Se creó el objetivo de retroceso sin reiniciar el servicio:

```text
docker tag mwt-one-harness/gateway:latest mwt-one-harness/gateway:prev
mwt-one-harness/gateway:latest  6e2923a5db36
mwt-one-harness/gateway:prev    6e2923a5db36
```

## 5 · El procedimiento de intercambio, ensayado

El script real reinicia el gateway de producción, así que el intercambio se ensayó con etiquetas de laboratorio y un contenedor desechable, en el puerto `127.0.0.1:18081`:

```text
docker tag faberloom-lab/gateway:prev faberloom-lab/gateway:latest
docker run -d --name faberloom-lab-rollback … faberloom-lab/gateway:latest
```

```text
estado: Up 10 seconds (healthy)
GET /healthz:  ok: true, forkSha 43f05a83bb…
```

El intercambio prev → latest arranca un contenedor sano. Producción no se tocó: `mwt-one-harness-gateway` siguió `Up About an hour (healthy)` durante todo el ensayo.

## 6 · Límites

- No se reinició producción. El script `--rollback` real no se ejecutó contra el servicio; se ensayó su secuencia con etiquetas de laboratorio.
- Las etiquetas de laboratorio se eliminaron al terminar; la única que queda es `mwt-one-harness/gateway:prev`.
- No se probó una restauración de respaldo. El estado del último respaldo es `OK 2026-11-30T04:35:00Z artifact=harness_20261130T043001Z.tar.zst.gpg remote=1 size=4.0G`, según `/healthz`; restaurarlo es una operación aparte.
- El ensayo duró segundos: no mide arranque en frío ni carga real.
- No se abrió el producto en el navegador. El ensayo es de despliegue, no de interfaz.

## 7 · Resultado

Build, arranque, `/healthz`, coincidencia de SHA con el manifiesto, fallo cerrado sin secreto, secretos fuera del tar y procedimiento de retroceso: todos verificados. `:prev` existe y apunta al build desplegado.
