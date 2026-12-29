# Pádel de colegas

PWA sin build. Con `config.js` vacío funciona en modo prueba y guarda solo en ese navegador.

## Puesta en marcha
1. **GitHub:** repositorio público con estos archivos. Settings > Pages > rama `main`, carpeta raíz.
2. **Firebase** (console.firebase.google.com, plan Spark, gratis):
   - Crear proyecto y registrar una app web. Copiar sus datos en `config.js`.
   - Authentication: activar Google y añadir `ivanalejo.github.io` en dominios autorizados.
   - Firestore: crear la base en modo producción (región europea) y pegar `firestore.rules` en Reglas.
3. **Los 4:** cada uno entra con Google y la app le enseña un código. En Firestore, colección `miembros`, se crea un documento con ese código como ID y los campos `nombre` (texto) y `orden` (número: 0, 1, 2, 3).

Los correos y teléfonos no van en el código. Quien no tenga ficha en `miembros` no puede leer ni escribir nada.

## Datos en Firestore
- `quedadas/{id}`: `huecos.{día y hora}` con `v.{usuario}: true` (votos) y `luz`; `cierre` con hora, pista, luz y a quién le toca; `cierre.reservada` con quién reservó y cuándo.
- `ajustes/pistas` y `ajustes/reserva`: precios, enlaces y apertura de reservas.
- El turno y el historial se calculan a partir de `quedadas`; no se guardan aparte.
- Cada voto escribe solo su campo. Los cambios de estado van en transacción. Una reserva ya jugada no se puede modificar.
