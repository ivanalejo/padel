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

/* ---------- Cuentas ---------- Todo en céntimos enteros. Los saldos se calculan siempre; no se guardan */
export const euros = c => (c / 100).toFixed(2).replace('.', ',').replace(',00', '') + '\u00a0€';
/* '26', '6,5' o '6.50' a céntimos; null si no es un importe */
export function centimos(t) {
  const m = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(String(t ?? '').trim());
  return m ? +m[1] * 100 + +(m[2] || '').padEnd(2, '0') : null;
}
/* Quién asume un gasto. Si se jugaron la pista, la pareja que pierde. Sin resultado queda en juego;
   si no se termina, o pasa una semana sin apuntarlo, se reparte como un gasto normal */
export function asumen(g, partidos, ahora) {
  const p = g.apuesta && partidos.find(x => x.id === g.id);
  if (p && cuenta(p)) return { quien: marcador(p.sets).gana > 0 ? p.b : p.a, perdida: true };
  if (g.apuesta && !p && g.id[0] === 'q' && +ahora < +fecha(g.dia) + 8 * 864e5) return { quien: g.entre, juego: true };
  return { quien: g.entre };
}
/* Cada uno debe la parte redondeada hacia abajo; los céntimos sueltos los pone quien pagó */
export const parte = (cents, quien) => Math.floor(cents / quien.length);
function mover(s, de, a, c) { s[de] = (s[de] || 0) - c; s[a] = (s[a] || 0) + c; }
function cargar(s, g, partidos, ahora) {
  const { quien, juego } = asumen(g, partidos, ahora);
  if (!juego) quien.forEach(u => { if (u !== g.paga) mover(s, u, g.paga, parte(g.cents, quien)); });
}
/* Positivo: le deben */
export function saldos(miembros, gastos, pagos, partidos, ahora) {
  const s = Object.fromEntries(miembros.map(m => [m.id, 0]));
  gastos.forEach(g => cargar(s, g, partidos, ahora));
  pagos.forEach(p => { if (!p.deshecho) mover(s, p.a, p.de, p.cents); });
  return s;
}
/* Mínimos pagos: primero los saldos opuestos exactos; después, quien más debe paga a quien más tiene que cobrar.
   Entre cuatro personas da siempre el mínimo */
export function liquidar(saldo) {
  const s = { ...saldo }, r = [], pagar = (de, a, cents) => { r.push({ de, a, cents }); s[de] += cents; s[a] -= cents; };
  const ids = Object.keys(s), extremo = g => ids.reduce((x, y) => g * s[y] > g * s[x] ? y : x, ids[0]);
  for (const d of ids) { const a = s[d] < 0 && ids.find(x => s[x] === -s[d]); if (a) pagar(d, a, s[a]); }
  while (ids.some(x => s[x])) { const d = extremo(-1), a = extremo(1); pagar(d, a, Math.min(-s[d], s[a])); }
  return r;
}
/* Gastos ya liquidados: después de ellos, todos estuvieron a cero a la vez */
export function liquidados(gastos, pagos, partidos, ahora) {
  const s = {}, hechos = new Set(); let abiertos = [];
  const pasos = [...gastos.map(g => ({ t: g.creada, g })), ...pagos.filter(p => !p.deshecho).map(p => ({ t: p.creada, p }))].sort((a, b) => a.t - b.t);
  for (const { g, p } of pasos) {
    if (p) mover(s, p.a, p.de, p.cents);
    else if (!asumen(g, partidos, ahora).juego) { cargar(s, g, partidos, ahora); abiertos.push(g.id); }
    if (Object.values(s).every(v => !v)) { abiertos.forEach(i => hechos.add(i)); abiertos = []; }
  }
  return hechos;
}
export const repetido = (g, x) => g.dia === x.dia && g.tipo === x.tipo && (g.tipo === 'pista' || g.cents === x.cents);
/* Un partido suelto entre los cuatro, el mismo día que una quedada ya empezada y sin resultado, es el de esa quedada */
export const suQuedada = (p, quedadas, partidos, ahora) => deFuera(p) ? undefined
  : quedadas.find(q => q.cierre?.k.slice(0, 10) === p.dia && fecha(q.cierre.k) <= ahora && !partidos.some(x => x.id === q.id));
/* Un gasto se corrige hasta una semana después de jugar o de apuntarlo, lo que sea más tarde */
export const corregible = (g, ahora) => +ahora < Math.max(g.creada + 7 * 864e5, +fecha(g.dia) + 8 * 864e5);
/* Pistas de las dos últimas semanas sin gasto apuntado: quedadas reservadas y partidos, la última primero */
export function sinGasto(quedadas, partidos, gastos, ahora) {
  const r = new Map();
  partidos.forEach(p => r.set(p.id, { id: p.id, dia: p.dia, p }));
  quedadas.forEach(q => { if (q.cierre?.reservada || q.cierre && r.has(q.id)) r.set(q.id, { ...r.get(q.id), id: q.id, dia: q.cierre.k.slice(0, 10), q }); });
  gastos.forEach(g => r.delete(g.id));
  return [...r.values()].filter(x => +ahora - fecha(x.dia) < 15 * 864e5).sort((a, b) => a.dia < b.dia ? 1 : -1);
}

/* ---------- Ranking ---------- Se calcula entero desde los partidos: corregir uno antiguo rehace todo lo que viene después */
const INICIO = 1000, K = 32, DESEQUILIBRIO = 150;
export const MINIMOS = { pareja: 4, bestia: 6, racha: 3, grafica: 3 };
/* Por día; el mismo día, por orden de alta (no cambia al corregir). Nunca por el orden en que llegan de Firestore */
const orden = ps => [...ps].sort((x, y) => x.dia < y.dia ? -1 : x.dia > y.dia ? 1 : x.creada - y.creada || (x.id < y.id ? -1 : 1));
const entre = (miembros, partidos) => orden(partidos.filter(p => [...p.a, ...p.b].every(j => miembros.some(m => m.id === j))));
export const media = (elo, par) => (elo[par[0]] + elo[par[1]]) / 2;
/* Un paso por partido que cuenta: cuánto cambian los que ganan (los otros pierden lo mismo) y cómo queda cada uno */
export function ranking(miembros, partidos) {
  let elo = Object.fromEntries(miembros.map(m => [m.id, INICIO]));
  const pasos = entre(miembros, partidos).filter(cuenta).map(p => {
    const [g, x] = marcador(p.sets).gana > 0 ? [p.a, p.b] : [p.b, p.a];
    const puntos = Math.round(K * (1 - 1 / (1 + 10 ** ((media(elo, x) - media(elo, g)) / 400))));
    elo = { ...elo }; g.forEach(j => { elo[j] += puntos; }); x.forEach(j => { elo[j] -= puntos; });
    return { p, ganan: g, pierden: x, puntos, elo };
  });
  return { elo, pasos };
}
/* Con pocos partidos, un pleno no vale más que una buena marca larga */
const nota = r => (r.g + 1) / (r.j + 2);
export function ficha(id, miembros, partidos, pasos) {
  const cero = () => Object.fromEntries(miembros.filter(m => m.id !== id).map(m => [m.id, { j: 0, g: 0 }]));
  const con = cero(), contra = cero(); let g = 0, racha = 0, mejor = 0;
  for (const s of pasos) {
    const gano = s.ganan.includes(id), mios = gano ? s.ganan : s.pierden, otros = gano ? s.pierden : s.ganan, suma = r => { r.j++; r.g += +gano; };
    mios.forEach(j => j !== id && suma(con[j])); otros.forEach(j => suma(contra[j]));
    g += +gano; racha = gano ? Math.max(racha, 0) + 1 : Math.min(racha, 0) - 1; mejor = Math.max(mejor, racha);
  }
  const fuera = partidos.filter(p => deFuera(p) && marcador(p.sets).gana && [...p.a, ...p.b].includes(id));
  const malos = Object.entries(contra).filter(([, r]) => r.j >= MINIMOS.bestia && r.g * 2 < r.j).sort(([, x], [, y]) => nota(x) - nota(y) || y.j - x.j);
  return { j: pasos.length, g, racha, mejor, con, contra, bestia: malos[0]?.[0], hayBestia: Object.values(contra).some(r => r.j >= MINIMOS.bestia),
    faltan: MINIMOS.bestia - Math.max(...Object.values(contra).map(r => r.j)), fuera: { j: fuera.length, g: fuera.filter(p => (marcador(p.sets).gana > 0 ? p.a : p.b).includes(id)).length } };
}
/* Las mejores parejas del grupo: más de una si empatan, ninguna si no llegan al mínimo o nadie destaca */
export function mejorPareja(miembros, pasos) {
  const r = miembros.flatMap((m, i) => miembros.slice(i + 1).map(n => {
    const juntos = pasos.filter(s => [s.ganan, s.pierden].some(l => l.includes(m.id) && l.includes(n.id)));
    return { par: [m.id, n.id], j: juntos.length, g: juntos.filter(s => s.ganan.includes(m.id) && s.ganan.includes(n.id)).length };
  }));
  const bien = r.filter(x => x.j >= MINIMOS.pareja && x.g * 2 > x.j), mejor = (x, y) => nota(y) - nota(x) || y.j - x.j; bien.sort(mejor);
  return { mejores: bien.filter(x => !mejor(x, bien[0])), faltan: MINIMOS.pareja - Math.max(...r.map(x => x.j)) };
}
/* Con cuatro solo hay tres formas de hacer las parejas. Sin azar: mismo historial, misma propuesta */
export function parejas(miembros, partidos, elo) {
  const [m, ...o] = miembros.map(x => x.id), ps = entre(miembros, partidos), junto = (l, a, b) => l.includes(a) && l.includes(b);
  const ops = o.map((c, i) => {
    const a = [m, c], b = o.filter(x => x !== c), ult = ps.findLastIndex(p => junto(p.a, ...a) || junto(p.b, ...a));
    return { a, b, i, ult, hace: ult < 0 ? null : ps.length - ult, dif: Math.abs(media(elo, a) - media(elo, b)) };
  });
  const cabe = ops.filter(x => x.dif <= DESEQUILIBRIO);
  return { igualada: [...ops].sort((x, y) => x.dif - y.dif || x.ult - y.ult || x.i - y.i)[0],
    rotar: (cabe.length ? cabe : ops).sort((x, y) => x.ult - y.ult || x.dif - y.dif || x.i - y.i)[0] };
}
