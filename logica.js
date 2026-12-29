// Cálculos sin pantalla. Un hueco es 'AAAA-MM-DDTHH:MM' en hora local.
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dos = n => String(n).padStart(2, '0');
export const fecha = k => { const [a, m, d, h = 0, n = 0] = k.split(/[-T:]/).map(Number); return new Date(a, m - 1, d, h, n); };
export const clave = f => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;
export const dia = k => { const f = fecha(k); return `${DIAS[f.getDay()]} ${f.getDate()}`; };
export const hora = k => k.slice(11);
export const cuando = k => `${dia(k)} a las ${hora(k)}`;
export const lista = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs.at(-1);
export const mayus = s => s[0].toUpperCase() + s.slice(1);

/* Momento en que abre la reserva de un hueco */
export function apertura(k, aj = {}) {
  const f = fecha(k.slice(0, 10)); f.setDate(f.getDate() - (aj.dias ?? 7));
  const [h, m] = (aj.hora || '00:00').split(':').map(Number); f.setHours(h, m); return f;
}
export const voto = (q, id, k) => !!q.votos?.[id]?.[k];
/* Huecos futuros con sus votos, por orden */
export function huecos(q, miembros, ahora) {
  return Object.keys(q.huecos || {}).filter(k => fecha(k) > ahora && !q.sin?.[k]).sort().map(k => {
    const van = miembros.filter(m => voto(q, m.id, k));
    return { k, van, luz: conLuz(k, q), faltan: miembros.filter(m => !van.includes(m)) };
  });
}
/* Quedada en marcha: la más reciente que no se haya jugado ni quedado sin huecos */
export function activa(quedadas, ahora) {
  const q = [...quedadas].sort((a, b) => b.creada - a.creada)[0];
  if (!q) return null;
  const ks = q.cierre ? [q.cierre.k] : Object.keys(q.huecos || {});
  return ks.some(k => fin(k) > +ahora) ? q : null;
}
/* Reservas hechas, la última primero */
export const historial = quedadas => quedadas.filter(q => q.cierre?.reservada).sort((a, b) => a.cierre.k < b.cierre.k ? 1 : -1);
/* A quién le toca: quien lleva más tiempo sin reservar. Sin reservas previas, por orden */
export function turno(quedadas, miembros) {
  const h = historial(quedadas), hace = m => { const i = h.findIndex(q => q.cierre.reservada.por === m.id); return i < 0 ? Infinity : i; };
  return miembros.reduce((a, m) => hace(m) > hace(a) ? m : a, miembros[0])?.id;
}
/* Puesta de sol aproximada en Madrid, por mes. Solo sirve para proponer: se cambia con un toque */
const OCASO = [18.2, 18.8, 19.4, 20.9, 21.4, 21.8, 21.7, 21.2, 20.3, 19.6, 18, 17.8];
export function conLuz(k, q) {
  const f = fecha(k); return q.luz?.[k] ?? f.getHours() + f.getMinutes() / 60 + 1.5 > OCASO[f.getMonth()];
}
export const luz = si => si ? 'con luz' : 'sin luz';
export const fin = k => +fecha(k) + 5400e3;

/* ---------- Partidos ---------- */
export const deFuera = p => [...p.a, ...p.b].includes('ext');
const cifras = s => s.split('-').map(Number);
const entero = ([x, y]) => Math.max(x, y) >= 6 && (Math.abs(x - y) >= 2 || Math.max(x, y) === 7);
/* Sets completos de cada lado y quién gana: 1 lado a, -1 lado b, 0 sin terminar.
   Solo hay ganador con dos sets completos: un partido a medias no se decide solo */
export function marcador(sets) {
  const c = sets.map(cifras).filter(entero), a = c.filter(([x, y]) => x > y).length, b = c.length - a;
  return { a, b, gana: a > 1 ? 1 : b > 1 ? -1 : 0 };
}
/* Ya no caben más sets: hay ganador, van tres o el último se quedó a medias */
export const acabado = sets => !!marcador(sets).gana || sets.length > 2 || (sets.length > 0 && !entero(cifras(sets.at(-1))));
/* Para el ranking: terminado y sin gente de fuera */
export const cuenta = p => !deFuera(p) && !!marcador(p.sets).gana;
export const mismos = (p, r) => p.dia === r.dia && [...p.a, ...p.b].sort().join() === [...r.a, ...r.b].sort().join();
export const porFecha = ps => [...ps].sort((x, y) => x.dia === y.dia ? y.creada - x.creada : x.dia < y.dia ? 1 : -1);
/* Última quedada con hora elegida que ya ha empezado y sigue sin resultado (durante tres días). Da igual si se marcó la reserva */
export const sinResultado = (quedadas, partidos, ahora) => quedadas.filter(q => q.cierre).sort((a, b) => a.cierre.k < b.cierre.k ? 1 : -1).find(q =>
  fecha(q.cierre.k) <= ahora && +ahora - q.cierre.fin < 3 * 864e5 && !partidos.some(p => p.id === q.id));
