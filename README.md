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
- `gastos/{id}`: `tipo` (pista o cerves), `cents` (céntimos enteros), `paga`, `entre`, `dia`, `nota`, `apuesta`, `por`, `creada` y, si se corrige, `editada`. La pista de una quedada o de un partido lleva su mismo id.
- `pagos/{de_a_n}`: `de`, `a`, `n`, `cents`, `creada`, `por` y, si se deshace, `deshecho` y `deshizo`. Cuenta al momento; deshecho, deja de contar pero no se borra.
- El ranking y las estadísticas se calculan en `logica.js` desde `partidos`, por fecha y orden de alta; no se guardan. Solo cuentan los terminados entre los cuatro. Un 1-1 no cuenta. Mínimos en `MINIMOS`.
- Los saldos, los pagos que faltan y lo liquidado se calculan en `logica.js`; no se guardan.
- `ajustes/pistas` y `ajustes/reserva`: precios, enlaces y apertura de reservas.
- El turno y el historial se calculan a partir de `quedadas`; no se guardan aparte.

## Qué garantizan las reglas
- Cada uno solo toca sus votos. Solo se elige una hora votada por todos y no jugada.
- Con la pista reservada no se cambia ni la hora ni la pista sin anular antes. Pasado el partido, no se toca nada.
- Pista, turno y reserva los puede marcar cualquiera del grupo, a propósito.
- Un partido lo apunta quien lo ha jugado, y solo esa persona lo corrige o borra, durante una semana.
- Un partido está terminado cuando alguien gana dos sets; si no, queda sin terminar y no cuenta para el ranking. Se deduce de `sets`, no se guarda aparte.
- Un partido no necesita quedada ni reserva en la app para contar.
- La pista de una quedada o de un partido solo se apunta una vez. Un gasto lo corrige o borra quien lo apuntó, hasta una semana después de jugar o de apuntarlo.
- Un partido suelto entre los cuatro, el mismo día que una quedada sin resultado, se guarda como el de esa quedada.
- Un pago lo marca quien paga o quien cobra, sin confirmación. No se cambia ni se borra; cualquiera de los dos puede deshacerlo durante una semana y queda tachado.
- Las reglas no pueden sumar gastos, así que no comprueban que un pago sea igual a la deuda. El grupo se fía.
- Si se juegan la pista (opcional), la asume la pareja que pierde. Sin resultado no cuenta; a la semana, o si no se termina, se reparte entre todos.
- Las pistas válidas están en `pistas.js` y en `firestore.rules`: si se añade una, va en los dos.
