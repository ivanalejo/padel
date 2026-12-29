# Pádel de colegas

PWA sin build. Con `config.js` vacío funciona en modo prueba y guarda solo en ese navegador.

## Puesta en marcha
1. **GitHub:** repositorio público con estos archivos. Settings > Pages > rama `main`, carpeta raíz.
2. **Firebase** (console.firebase.google.com, plan Spark, gratis):
   - Crear proyecto y registrar una app web. Copiar sus datos en `config.js`.
   - Authentication: activar Google y añadir `ivanalejo.github.io` en dominios autorizados.
   - Firestore: crear la base en modo producción (región europea) y pegar `firestore.rules` en Reglas.
3. **Altas:** cada persona entra con Google y la app le enseña un código. En Firestore, colección `grupo`, documento `miembros`:
   - `uids` (matriz): los códigos, en el orden del turno. Máximo 4; con más, no entra nadie.
   - `nombres` (mapa): cada código con su nombre.

Los correos y teléfonos no van en el código. Quien no esté en `grupo/miembros` no puede leer ni escribir nada. Con menos de 4 altas la app funciona igual: "todos" son los que haya.

## Publicar un cambio
Si cambian las reglas, publicarlas en la consola **antes** de subir el código. Subir el número de `V` en `sw.js`. Sin eso, los móviles siguen con la versión anterior.

## Datos en Firestore
- `quedadas/{id}`: `huecos` (día y hora, y quién lo propuso), `votos.{uid}`, `luz`, `sin` (huecos descartados por falta de pista) y `cierre` (hora, pista, luz, a quién le toca y, si está reservada, quién y cuándo).
- `partidos/{id}`: `a` y `b` (dos jugadores por lado; `ext` es alguien de fuera), `sets`, `dia`, `pista`, `fuera`, `por`, `creada` y, si se corrige, `editada`. Si sale de una quedada, lleva su mismo id.
- `ajustes/pistas` y `ajustes/reserva`: precios, enlaces y apertura de reservas.
- El turno y el historial se calculan a partir de `quedadas`; no se guardan aparte.

## Qué garantizan las reglas
- Cada uno solo toca sus votos. Solo se elige una hora votada por todos y no jugada.
- Con la pista reservada no se cambia ni la hora ni la pista sin anular antes. Pasado el partido, no se toca nada.
- Pista, turno y reserva los puede marcar cualquiera del grupo, a propósito.
- Un partido lo apunta quien lo ha jugado, y solo esa persona lo corrige o borra, durante una semana.
- Un partido está terminado cuando alguien gana dos sets; si no, queda sin terminar y no cuenta para el ranking. Se deduce de `sets`, no se guarda aparte.
- Un partido no necesita quedada ni reserva en la app para contar.
- Las pistas válidas están en `pistas.js` y en `firestore.rules`: si se añade una, va en los dos.
