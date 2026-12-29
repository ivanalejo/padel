import { abrir } from './datos.js';
import { PISTAS } from './pistas.js';
import * as L from './logica.js';

const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
let E = { fase: 'cargando' }, bd, tab = 'quedada', q = null;
const nombre = id => E.miembros.find(m => m.id === id)?.nombre || '¿?';
const pistas = () => Object.entries(PISTAS).map(([id, p]) => ({ id, ...p, ...E.ajustes.pistas?.[id] }));
const reserva = () => E.ajustes.reserva || {};
const wa = t => 'https://wa.me/?text=' + encodeURIComponent(t + (E.prueba ? '' : '\n' + location.origin + location.pathname));
const url = u => /^https?:\/\//.test(u || '') ? u : '';
const mismoDia = (a, b) => L.clave(a) === L.clave(b);

/* Con una hoja abierta el aviso va dentro de ella: si no, quedaría tapado */
const cartel = $('aviso');
function aviso(t) { ($('hoja').open ? $('hoja') : document.body).append(cartel); cartel.textContent = t; cartel.className = 'ver'; clearTimeout(aviso.t); aviso.t = setTimeout(() => cartel.className = '', 3500); }
/* No se espera a la red: Firestore pinta al momento y sincroniza al volver la cobertura */
const guardar = (p, no = 'Ya no se puede cambiar.') => p?.catch?.(e => aviso({ 'permission-denied': no, cambiado: 'Alguien lo acaba de cambiar. Míralo otra vez.', unavailable: 'Para esto necesitas cobertura.' }[e.code] || 'No se ha guardado. Prueba otra vez.'));
const cierre = (k, pista, toca, luz) => ({ k, fin: L.fin(k), pista, toca, luz });
/* Condiciones para cambiar de estado, comprobadas contra el servidor */
const sinReservar = k => d => d.cierre?.k === k && !d.cierre.reservada;
const reservado = k => d => d.cierre?.k === k && !!d.cierre.reservada;
const votado = (d, k) => E.miembros.every(m => L.voto(d, m.id, k));
const bombilla = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M5.5 11.5c0-1.6-2-2.4-2-5a4.5 4.5 0 0 1 9 0c0 2.6-2 3.4-2 5zM6 13.5h4M6.8 15.2h2.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

function cuandoAbre(k) {
  const a = L.apertura(k, reserva()), ya = new Date(), h = reserva().hora ? ` a las ${reserva().hora}` : '';
  if (a <= ya) return { ya: true, cerca: true, txt: 'La reserva ya está abierta' };
  const man = new Date(ya); man.setDate(man.getDate() + 1);
  const d = mismoDia(a, ya) ? 'hoy' : mismoDia(a, man) ? 'mañana' : 'el ' + L.dia(L.clave(a));
  return { ya: false, cerca: a - ya < 2 * 864e5, txt: `La reserva abre ${d}${h}`, d };
}

/* Mientras falte gente por dar de alta, se cuenta con los que hay, pero sin decir que están los cuatro */
const porEntrar = () => 4 - E.miembros.length;
const huecosLibres = () => '<div class="pl no"><span>?</span>Por entrar</div>'.repeat(porEntrar());

/* ---------- Votación ---------- */
function vVotar() {
  const H = L.huecos(q, E.miembros, new Date()), T = E.miembros.length;
  const llenos = H.filter(h => h.van.length === T), casi = T > 1 ? H.filter(h => h.van.length === T - 1) : [];
  const mudos = E.miembros.filter(m => !H.some(h => h.van.includes(m)));
  const ref = llenos[0] || casi[0] || H[0], ab = cuandoAbre(ref.k);
  const prisa = ab.ya ? `La reserva del ${L.dia(ref.k)} ya está abierta: corred.` : `${ab.d === 'hoy' ? 'Hoy' : L.mayus(ab.d)} abre la reserva del ${L.dia(ref.k)}: votad antes.`;
  const linea = h => `${L.mayus(L.cuando(h.k))}, ${L.luz(h.luz)}`;
  let st, msg;
  if (llenos[0]) {
    st = porEntrar() ? '' : 'Ya hay hora para los cuatro. Ahora falta la pista.';
    msg = `Pádel: ${porEntrar() ? `de momento ${T > 1 ? 'podemos' : 'puede'} ${L.lista(E.miembros.map(m => m.nombre))}` : 'podemos los cuatro'}.\n${llenos.map(h => '- ' + linea(h)).join('\n')}\nPista SIN RESERVAR. ${ab.txt}.`;
  } else if (casi[0]) {
    st = porEntrar() ? '' : 'Estáis a un voto.';
    msg = `Pádel. ${porEntrar() ? 'Lo más cerca' : 'A un voto'}:\n${casi.map(h => `- ${linea(h)} (falta ${h.faltan[0].nombre})`).join('\n')}\n${prisa}`;
  } else { st = 'Todavía no cuadra ninguna hora.'; msg = `Pádel: ¿qué días caéis? Marcad todas las horas que os van bien. ${prisa}`; }
  const foco = llenos.length ? llenos : casi.slice(0, 2);
  if (mudos.length && !llenos[0]) msg += ` ${mudos.length > 1 ? 'Faltan' : 'Falta'} por votar: ${L.lista(mudos.map(m => m.nombre))}.`;
  if (porEntrar()) st = `${T > 1 ? `De momento sois ${T}` : 'De momento solo estás tú'}. ${porEntrar() > 1 ? 'Faltan' : 'Falta'} ${porEntrar()} por entrar. ${st}`.trim();
  const orden = [0, 2, 1, 3], dias = [...new Set(H.map(h => h.k.slice(0, 10)))];
  return `<header><h1>¿Qué día caéis?</h1><p>${esc(st)}</p>${foco.length ? '' : `<p class="s">${prisa}</p>`}</header>
  ${foco.length ? `<section class="foco"><h2>${llenos[0] ? 'Lo que interesa reservar' : 'Lo más cerca'}</h2>${foco.map(h => `<p><b>${linea(h)}</b><span>${llenos[0] ? (!porEntrar() ? 'Los cuatro podéis' : T > 1 ? `Podéis los ${T}` : 'Puedes tú') : 'Falta ' + esc(h.faltan[0].nombre)}. ${cuandoAbre(h.k).txt}.</span></p>`).join('')}</section>` : ''}
  ${dias.map(d => `<section class="dia"><div class="hd"><h2>${L.mayus(L.dia(d))}<small class="${cuandoAbre(d).cerca ? 'cerca' : ''}">${cuandoAbre(d).txt}</small></h2><button class="mas" id="mas-${d}" data-a="proponer" data-d="${d}">+ Hora</button></div><div class="sl">
    ${H.filter(h => h.k.startsWith(d)).map(h => {
      const n = h.van.length, yo = h.van.some(m => m.id === E.yo);
      return `<div><button class="t ${n === T ? 'full' : n === T - 1 && T > 1 ? 'near' : ''}" id="t-${h.k}" data-a="votar" data-k="${h.k}" aria-pressed="${yo}" aria-label="${L.cuando(h.k)}, van ${n}">
        <strong>${L.hora(h.k)}</strong><span class="ct">${orden.map(i => E.miembros[i]).filter(Boolean).map(m => `<span class="${h.van.includes(m) ? 'y' : ''} ${m.id === E.yo ? 'me' : ''}">${esc(m.nombre.slice(0, 2))}</span>`).join('')}</span>
        <small>${n === 4 ? '¡Todos!' : n === T ? `Van ${n} de 4` : n === T - 1 && T > 1 ? 'Falta ' + esc(h.faltan[0].nombre) : 'Van ' + n}</small></button>
        <button class="luz ${h.luz ? 'si' : ''}" id="l-${h.k}" data-a="luz" data-k="${h.k}" data-v="${h.luz ? '' : 1}" aria-label="${L.cuando(h.k)}, ${L.luz(h.luz)}. Cambiar">${bombilla}${L.mayus(L.luz(h.luz))}</button>
        ${n ? '' : `<button class="quitar" data-a="quitar" data-k="${h.k}">Quitar</button>`}</div>`;
    }).join('')}</div></section>`).join('')}
  <div class="more"><button class="mas" id="otro" data-a="proponer">+ Proponer otro día</button></div>
  <div class="pie">${llenos[0] ? `<button class="go" id="cerrar" data-a="cerrar">Elegir hora y pista</button><a class="sec" href="${wa(msg)}" target="_blank" rel="noopener">Avisar por WhatsApp</a>`
    : `<a class="go" id="prisa" href="${wa(msg)}" target="_blank" rel="noopener">Meter prisa por WhatsApp</a>`}</div>`;
}

/* ---------- Día cerrado ---------- */
function vCerrada() {
  const c = q.cierre, p = pistas().find(x => x.id === c.pista) || {}, ab = cuandoAbre(c.k), res = c.reservada, resp = nombre(res ? res.por : c.toca);
  const va = m => L.voto(q, m.id, c.k), bajas = E.miembros.filter(m => !va(m)).map(m => m.nombre), precio = c.luz && p.precioLuz || p.precio;
  const st = res ? `${res.por === E.yo ? 'Reservaste tú' : 'Reservó ' + resp}.` : `${ab.txt}. ${c.toca === E.yo ? 'Te toca reservar a ti' : 'Le toca reservar a ' + resp}.`;
  const msg = [`Pádel: ${L.cuando(c.k)}, ${L.luz(c.luz)}`, `Pista: ${p.nombre}`, `Juegan: ${L.lista(E.miembros.filter(va).map(m => m.nombre))}`,
    bajas.length && `Se cae: ${L.lista(bajas)}`, res ? `RESERVADO por ${resp}` : `SIN RESERVAR. ${ab.txt} y le toca a ${resp}.`].filter(Boolean).join('\n');
  const enlace = url(p.enlace), w = `href="${wa(msg)}" target="_blank" rel="noopener"`;
  return `<div class="noche"><header><p class="estado ${res ? 'ok' : ''}">${res ? 'Reservado' : 'Pista sin reservar'}</p><h1>${L.mayus(L.dia(c.k))}, ${L.hora(c.k)}</h1>
    <p>${esc(p.nombre)}, ${L.luz(c.luz)}${precio ? `, ${esc(precio)} €` : ''}. ${esc(st)}</p>${bajas.length ? `<p><b>Se cae ${esc(L.lista(bajas))}.${res ? ' La pista sigue reservada.' : ''}</b></p>` : ''}</header>
  <div class="pista"><i class="n"></i><i class="s1"></i><i class="s2"></i><i class="c"></i>${E.miembros.map(m => `<div class="pl ${m.id === E.yo ? 'me' : ''} ${va(m) ? '' : 'no'}"><span>${va(m) ? esc(m.nombre[0]) : '?'}</span>${esc(m.nombre)}</div>`).join('')}${huecosLibres()}</div>
  <div class="pie">${L.sinResultado([q], E.partidos, new Date()) ? `<button class="go" id="resultado" data-a="apuntar" data-q="${q.id}">Apuntar resultado</button>${res ? '' : '<button class="sec" data-a="reservada">Ya está reservada</button>'}`
    : res ? `<a class="go" ${w}>Avisar por WhatsApp</a>`
    : `${enlace ? `<a class="go" href="${esc(enlace)}" target="_blank" rel="noopener">Ir a reservar</a>` : ''}<button class="${enlace ? 'sec' : 'go'}" data-a="reservada">Ya está reservada</button>`}
    <div class="dos">${res ? '' : `<a class="sec" ${w}>WhatsApp</a>`}<button class="sec" data-a="opciones">Cambiar algo</button></div></div></div>`;
}
const vVacia = () => `${pendiente()}<div class="noche"><header><h1>No hay partido a la vista</h1><p>Alguien tendrá que dar el primer paso.</p></header>
  <div class="pista"><i class="n"></i><i class="s1"></i><i class="s2"></i><i class="c"></i>${E.miembros.map(m => `<div class="pl no"><span>?</span>${esc(m.nombre)}</div>`).join('')}${huecosLibres()}</div>
  <div class="pie"><button class="go" data-a="proponer">Proponer días y horas</button></div></div>`;

/* ---------- Partidos ---------- */
const gente = ids => { const g = ids.filter(i => i !== 'ext').map(nombre), n = 2 - g.length; return n === 2 ? 'Dos de fuera' : g.join(' y ') + (n ? ' y otro' : ''); };
const nomPista = id => id === 'otra' ? 'Otra pista' : pistas().find(p => p.id === id)?.nombre || '';
const editable = p => p.por === E.yo && Date.now() - p.creada < 7 * 864e5;
const fechaCorta = d => `${L.dia(d)}/${+d.slice(5, 7)}`;
function titular(p, m) {
  if (!m.gana) return 'Se quedó a medias';
  const g = m.gana > 0 ? p.a : p.b, casa = g.filter(i => i !== 'ext');
  if (!L.deFuera(p)) return `${gente(g)} mandan`;
  return casa.length ? `${L.lista(casa.map(nombre))} ${casa.length > 1 ? 'ganan' : 'gana'} fuera` : 'Palo fuera de casa';
}
const notas = p => [L.marcador(p.sets).gana ? '' : 'Sin terminar', L.cuenta(p) ? '' : 'No cuenta para el ranking', p.editada ? `Corregido el ${fechaCorta(L.clave(new Date(p.editada)))}` : ''].filter(Boolean).map(t => '. ' + t).join('');
const pendiente = () => { const v = L.sinResultado(E.quedadas, E.partidos, new Date()); return v ? `<section class="foco"><h2>¿Cómo quedó lo del ${L.dia(v.cierre.k)}?</h2><p>${esc(nomPista(v.cierre.pista))}, a las ${L.hora(v.cierre.k)}</p><button class="go" id="resultado" data-a="apuntar" data-q="${v.id}">Apuntar resultado</button></section>` : ''; };
function vPartidos() {
  const [u, ...resto] = L.porFecha(E.partidos), falta = pendiente();
  const fila = p => { const m = L.marcador(p.sets), t = (ids, g) => `<span class="${g ? 'gana' : ''}">${esc(gente(ids))}</span>`;
    return `<button class="part" data-a="partido" data-id="${p.id}"><span class="quien">${t(p.a, m.gana > 0)}${t(p.b, m.gana < 0)}</span><span class="tantos">${p.sets.map(s => `<i>${s.replace('-', '<br>')}</i>`).join('')}</span><small>${fechaCorta(p.dia)}, ${esc(nomPista(p.pista))}${notas(p)}</small></button>`; };
  let cab = `<div class="noche ultimo"><header><h1>Ni un partido apuntado</h1><p>${E.sin?.partidos ? 'Falta publicar las reglas nuevas en Firebase.' : 'Aquí es donde se guarda quién manda.'}</p></header></div>`;
  if (u) {
    const m = L.marcador(u.sets), lado = (ids, n, g) => `<div class="lado ${g ? 'gana' : ''}"><b>${n}</b>${ids.map(i => `<span>${i === 'ext' ? 'De fuera' : esc(nombre(i))}</span>`).join('')}</div>`;
    cab = `<button class="noche ultimo" data-a="partido" data-id="${u.id}"><h1>${esc(titular(u, m))}</h1><p>${L.mayus(fechaCorta(u.dia))}, ${esc(nomPista(u.pista))}${notas(u)}</p>
      <div class="larga"><i class="n"></i><i class="s1"></i><i class="s2"></i>${lado(u.a, m.a, m.gana > 0)}${lado(u.b, m.b, m.gana < 0)}</div><div class="sets">${u.sets.map(s => `<span>${s}</span>`).join('')}</div></button>`;
  }
  return `${falta}${cab}${resto.length ? `<h2 class="tit ant">Anteriores</h2>${resto.map(fila).join('')}` : ''}<div class="pie"><button class="${falta ? 'sec' : 'go'}" id="apuntar" data-a="apuntar">${falta ? 'Apuntar otro partido' : 'Apuntar partido'}</button></div>`;
}

/* ---------- Cuentas ---------- */
const huecoGasto = v => `${L.dia(v.dia)}, ${nomPista(v.q ? v.q.cierre.pista : v.p.pista)}`;
const nomGasto = g => g.nota || (g.tipo === 'pista' ? 'Pista' : 'Cerves');
let todo = false;
function vCuentas() {
  if (E.sin?.gastos || E.sin?.pagos) return '<div class="noche ultimo"><header><h1>Cuentas sin abrir</h1><p>Falta publicar las reglas nuevas en Firebase.</p></header></div>';
  const ya = new Date(), s = L.saldos(E.miembros, E.gastos, E.pagos, E.partidos, ya), faltan = L.liquidar(s);
  const debo = faltan.filter(p => p.de === E.yo), cobro = faltan.filter(p => p.a === E.yo);
  const suma = ps => ps.reduce((n, p) => n + p.cents, 0), hechos = L.liquidados(E.gastos, E.pagos, E.partidos, ya);
  const frase = debo.length ? `${debo.length > 1 ? 'Debes' : 'Le debes'} ${L.euros(suma(debo))}${debo.length > 1 ? '' : ' a ' + nombre(debo[0].a)}` : cobro.length ? `${cobro.length > 1 ? 'Te deben' : nombre(cobro[0].de) + ' te debe'} ${L.euros(suma(cobro))}` : 'Estás en paz';
  const nota = E.gastos.some(g => L.asumen(g, E.partidos, ya).juego) ? 'Hay una pista en juego: falta el resultado.' : debo.length || cobro.length ? '' : faltan.length ? 'Los demás aún tienen cosas pendientes.' : 'Nadie debe nada a nadie.';
  const v = L.sinGasto(E.quedadas, E.partidos, E.gastos, ya).find(x => !E.gastos.some(g => g.tipo === 'pista' && g.dia === x.dia));
  const movs = [...E.gastos.map(g => ({ t: g.creada, d: g.dia, g })), ...E.pagos.map(p => ({ t: p.creada, d: L.clave(new Date(p.creada)), p }))].sort((a, b) => a.d === b.d ? b.t - a.t : a.d < b.d ? 1 : -1);
  const fila = ({ g, p, d }) => {
    if (p) return `<button class="mov ${p.deshecho ? 'nulo' : ''}" data-a="pago" data-id="${p.id}"><b>${esc(nombre(p.de))} pagó a ${esc(nombre(p.a))}</b><b>${L.euros(p.cents)}</b><small>${L.mayus(fechaCorta(d))}${p.deshecho ? `. Deshecho por ${esc(nombre(p.deshizo))}` : ''}</small></button>`;
    const x = L.asumen(g, E.partidos, ya);
    return `<button class="mov" data-a="gasto" data-id="${g.id}"><b>${esc(nomGasto(g))}</b><b>${L.euros(g.cents)}</b><small>${L.mayus(fechaCorta(d))}. Pagó ${esc(nombre(g.paga))}. ${x.juego ? '<em>En juego</em>' : x.perdida ? `Os la jugasteis: la asumen ${esc(L.lista(x.quien.map(nombre)))}` : hechos.has(g.id) ? 'Liquidado' : `Entre ${x.quien.length}`}${x.perdida && hechos.has(g.id) ? '. Liquidado' : ''}</small></button>`;
  };
  return `<div class="noche ultimo"><header><h1>${esc(frase)}</h1>${nota ? `<p>${nota}</p>` : ''}</header>
    <div class="larga caja"><i class="n"></i><i class="s1"></i><i class="s2"></i>${E.miembros.map(m => `<div class="${s[m.id] > 0 ? 'cobra' : ''}"><span>${esc(m.nombre)}</span><b>${s[m.id] > 0 ? '+' : s[m.id] < 0 ? '−' : ''}${L.euros(Math.abs(s[m.id]))}</b></div>`).join('')}</div></div>
  ${v ? `<button class="mov falta" data-a="apuntarGasto" data-id="${v.id}"><b>Falta apuntar la pista</b><b>Apuntar</b><small>${L.mayus(esc(huecoGasto(v)))}</small></button>` : ''}
  ${faltan.length ? `<h2 class="tit ant">Pagos que faltan</h2>${faltan.map(p => `<div class="mov"><b>${esc(nombre(p.de))} a ${esc(nombre(p.a))}</b><b>${L.euros(p.cents)}</b>${[p.de, p.a].includes(E.yo) ? `<button class="mas" data-a="pagar" data-de="${p.de}" data-p="${p.a}" data-c="${p.cents}">${p.de === E.yo ? 'Ya se lo he pagado' : 'Ya me ha llegado'}</button>` : ''}</div>`).join('')}` : ''}
  ${movs.length ? `<h2 class="tit ant">Movimientos</h2>${(todo ? movs : movs.slice(0, 20)).map(fila).join('')}${!todo && movs.length > 20 ? '<div class="more"><button class="sec" data-a="verTodo">Ver los anteriores</button></div>' : ''}` : ''}
  <div class="pie"><button class="go" id="gasto" data-a="apuntarGasto">Apuntar gasto</button></div>`;
}

/* ---------- Ranking ---------- */
let modo = 'igualada', punto = null;
const signo = n => n > 0 ? '+' + n : n < 0 ? '−' + -n : '0';
const veces = (n, t) => `${n} ${t}${n === 1 ? '' : 's'}`;
const vRacha = n => n > 1 ? `${n} ganados seguidos` : n < -1 ? `${-n} perdidos seguidos` : '';
const balance = r => `${veces(r.g, 'ganado')}, ${veces(r.j - r.g, 'perdido')}`;
function vRanking() {
  const M = E.miembros;
  if (M.length < 4) return `<div class="noche ultimo"><header><h1>El ranking os espera</h1><p>${porEntrar() > 1 ? `Faltan ${porEntrar()} por entrar` : 'Falta uno por entrar'}. Empieza cuando estéis los cuatro.</p></header></div>`;
  const R = L.ranking(M, E.partidos), n = R.pasos.length, u = R.pasos.at(-1), tabla = [...M].sort((a, b) => R.elo[b.id] - R.elo[a.id]), top = tabla.filter(m => R.elo[m.id] === R.elo[tabla[0].id]);
  const puesto = m => tabla.findIndex(x => R.elo[x.id] === R.elo[m.id]) + 1;
  const h = !n ? 'Todos a mil' : top.length === 4 ? 'Empate total' : `${L.lista(top.map(m => m.nombre))} ${top.length > 1 ? 'mandan' : 'manda'}`;
  const x = L.parejas(M, E.partidos, R.elo)[modo], dif = Math.round(x.dif), P = L.mejorPareja(M, R.pasos), pronto = n < 10 ? ' de momento' : '';
  const lado = par => `<div class="lado"><span>${par.map(i => esc(nombre(i))).join('<br>')}</span><b>${Math.round(L.media(R.elo, par))}</b></div>`;
  const porque = modo === 'rotar' ? (x.hace === null ? 'Así no habéis jugado nunca.' : x.hace === 1 ? 'Repetís las del último partido: las otras quedan muy descompensadas.' : `Lleváis ${veces(x.hace - 1, 'partido')} sin jugar así.`) + ` ${dif} de diferencia de Elo.`
    : dif ? `Es lo más igualado: solo ${dif} de diferencia de Elo.` : 'Clavadas: el mismo Elo medio.';
  return `<div class="noche ultimo"><header><h1>${esc(h)}</h1><p>${n ? `${veces(n, 'partido')} entre los cuatro` : 'Cuenta desde el primer partido terminado entre los cuatro.'}</p></header>
    <div class="tabla">${tabla.map(m => { const f = L.ficha(m.id, M, E.partidos, R.pasos), d = !u ? 0 : u.ganan.includes(m.id) ? u.puntos : -u.puntos;
      return `<button data-a="jugador" data-id="${m.id}" class="${n && puesto(m) === 1 ? 'lider' : ''}"><i>${puesto(m)}</i><span>${esc(m.nombre)}<small>${vRacha(f.racha) || (n ? balance(f) : 'Sin partidos')}</small></span><b>${R.elo[m.id]}</b><em>${u ? signo(d) : ''}</em></button>`; }).join('')}</div>${u ? '<p class="pieT">A la derecha, el último partido. Toca un nombre para ver su ficha.</p>' : ''}</div>
  <h2 class="tit ant">Próximas parejas</h2><div class="dos modo">${[['igualada', 'La más igualada'], ['rotar', 'Rotar']].map(([v, t]) => `<button class="tecla" id="modo-${v}" data-a="modo" data-m="${v}" aria-pressed="${modo === v}">${t}</button>`).join('')}</div>
  <div class="larga duelo"><i class="n"></i><i class="s1"></i><i class="s2"></i>${lado(x.a)}${lado(x.b)}</div><p class="nota">${porque}</p>
  ${n >= L.MINIMOS.grafica ? grafica(R.pasos) : ''}
  <h2 class="tit ant">Mejor pareja</h2>${P.mejores.length ? P.mejores.map(y => `<div class="mov"><b>${esc(L.lista(y.par.map(nombre)))}</b><b>${Math.round(100 * y.g / y.j)} %</b><small>${balance(y)}${pronto}</small></div>`).join('')
    : `<p class="nota">${P.faltan > 0 ? `${P.faltan === 1 ? 'Falta 1 partido' : `Faltan ${P.faltan} partidos`} para que alguna pareja llegue a ${L.MINIMOS.pareja} juntos.` : 'Ninguna gana más de lo que pierde.'}</p>`}`;
}
/* Últimos 20 partidos. Cada uno conserva su color por orden en el grupo, no por puesto */
function grafica(pasos) {
  const M = E.miembros, ult = pasos.slice(-20), ini = pasos.length > 20 ? pasos.at(-21).elo : Object.fromEntries(M.map(m => [m.id, 1000])), s = [ini, ...ult.map(x => x.elo)];
  const v = s.flatMap(e => Object.values(e)), min = Math.min(...v), max = Math.max(...v), W = 340, H = 190, x = i => 34 + i * (W - 102) / (s.length - 1), y = e => 12 + (max - e) * (H - 24) / (max - min);
  const i = Math.min(punto ?? s.length - 1, s.length - 1), marcas = [...new Set([max, 1000, min])].filter(e => e >= min && e <= max && (e !== 1000 || Math.min(y(e) - y(max), y(min) - y(e)) > 14));
  /* Los nombres al final de cada línea, separados para que no se pisen */
  const fin = M.map((m, k) => ({ m, k, y: y(s.at(-1)[m.id]) })).sort((a, b) => a.y - b.y);
  fin.forEach((f, k) => { if (k) f.y = Math.max(f.y, fin[k - 1].y + 16); });
  fin.reverse().forEach((f, k) => { f.y = Math.min(f.y, k ? fin[k - 1].y - 16 : H - 6); });
  const que = i ? `Tras el ${fechaCorta(ult[i - 1].p.dia)}` : pasos.length > 20 ? 'Antes de estos 20' : 'Al empezar';
  return `<h2 class="tit ant">Evolución</h2><svg class="graf" id="graf" viewBox="0 0 ${W} ${H}" data-n="${s.length}" role="img" aria-label="Elo de cada uno en los últimos ${ult.length} partidos. Los valores están debajo.">
    ${marcas.map(e => `<line class="guia" x1="34" x2="${W - 68}" y1="${y(e)}" y2="${y(e)}"/><text x="28" y="${y(e) + 4}" text-anchor="end">${e}</text>`).join('')}<line class="guia fija" x1="${x(i)}" x2="${x(i)}" y1="6" y2="${H - 6}"/>
    ${M.map((m, k) => `<polyline class="c${k}" points="${s.map((e, j) => `${x(j).toFixed(1)},${y(e[m.id]).toFixed(1)}`).join(' ')}"/>`).join('')}${M.map((m, k) => `<circle class="c${k}" cx="${x(i)}" cy="${y(s[i][m.id])}" r="5"/>`).join('')}
    ${fin.map(f => `<circle class="c${f.k}" cx="${W - 58}" cy="${f.y}" r="4"/><text class="nom" x="${W - 50}" y="${f.y + 4}">${esc(f.m.nombre.slice(0, 7))}</text>`).join('')}</svg>
    <p class="nota" id="lee" aria-live="polite">${que}: ${esc(L.lista([...M].sort((a, b) => s[i][b.id] - s[i][a.id]).map(m => `${m.nombre} ${s[i][m.id]}`)))}.</p>`;
}
function hJugador(id) {
  const M = E.miembros, R = L.ranking(M, E.partidos), f = L.ficha(id, M, E.partidos, R.pasos), yo = id === E.yo;
  const fila = (t, r, min) => `<div class="mov"><b>${t}</b><b>${r.j >= min ? Math.round(100 * r.g / r.j) + ' %' : ''}</b><small>${r.j ? balance(r) : 'Sin partidos'}</small></div>`;
  const otros = M.filter(m => m.id !== id), ult = R.pasos.slice(-5).reverse();
  hoja(`<h2>${esc(nombre(id))}, ${R.elo[id]}</h2><p>${f.j ? `${balance(f)}: ${Math.round(100 * f.g / f.j)} %.` : 'Aún no ha jugado ningún partido que cuente.'}${f.mejor >= L.MINIMOS.racha ? ` Mejor racha: ${f.mejor} ganados.` : ''}</p>
    <p>Bestia negra: ${f.bestia ? `${esc(nombre(f.bestia))}. ${yo ? 'Le has ganado' : 'Le ha ganado'} ${f.contra[f.bestia].g} de ${f.contra[f.bestia].j}${f.j < 10 ? ', de momento' : ''}.` : f.hayBestia ? 'nadie.' : `aún no se sabe. ${f.faltan === 1 ? 'Falta 1 partido' : `Faltan al menos ${f.faltan} partidos`}.`}</p>
    <div class="sinPad"><h2 class="tit ant">De pareja con</h2>${otros.map(m => fila(esc(m.nombre), f.con[m.id], L.MINIMOS.pareja)).join('')}<h2 class="tit ant">En contra de</h2>${otros.map(m => fila(esc(m.nombre), f.contra[m.id], L.MINIMOS.bestia)).join('')}
    ${ult.length ? `<h2 class="tit ant">Últimos partidos</h2>${ult.map(s => `<div class="mov"><b>${s.ganan.includes(id) ? 'Ganado' : 'Perdido'}, ${s.p.sets.map(t => s.p.b.includes(id) ? t.split('-').reverse().join('-') : t).join(' ')}</b><b>${signo(s.ganan.includes(id) ? s.puntos : -s.puntos)}</b><small>${L.mayus(fechaCorta(s.p.dia))}. Se quedó en ${s.elo[id]}</small></div>`).join('')}` : ''}
    ${f.fuera.j ? `<h2 class="tit ant">Con gente de fuera</h2><div class="mov"><b>${balance(f.fuera)}</b><small>Aparte: no cuenta para nada de lo anterior</small></div>` : ''}</div>`);
  $('hoja').querySelector('[data-a=fuera]').textContent = 'Cerrar';
}

/* ---------- Pistas ---------- */
const vPistas = () => `<header><h1>Reservas</h1><p>Siguiente turno: <b>${esc(nombre(L.turno(E.quedadas, E.miembros)))}</b></p></header>
  <section class="hist"><h2>Quién reservó</h2>${L.historial(E.quedadas).slice(0, 6).map(({ cierre: c }) => `<p><b>${esc(nombre(c.reservada.por))}</b><span>${L.dia(c.k)}/${+c.k.slice(5, 7)}, ${esc(pistas().find(p => p.id === c.pista)?.nombre)}</span></p>`).join('') || '<p><span>Aún no hay ninguna. Se apunta sola al marcar la pista como reservada.</span></p>'}</section>
  <h2 class="tit">Pistas</h2>
  ${pistas().map(p => `<button class="fila" data-a="pista" data-id="${p.id}"><b>${esc(p.nombre)}</b><span>${[p.techada ? 'Techada' : '', p.precio ? `${esc(p.precio)} €${p.precioLuz ? ` (${esc(p.precioLuz)} € con luz)` : ''}` : 'Precio sin apuntar', p.distancia ? esc(p.distancia) : '', esc(p.nota)].filter(Boolean).join(' · ')}</span></button>`).join('')}
  <button class="fila" data-a="apertura"><b>Apertura de reservas</b><span>${reserva().dias ?? 7} días antes${reserva().hora ? ' a las ' + esc(reserva().hora) : ', hora sin confirmar'}</span></button>
  ${E.prueba ? '' : '<div class="more"><button class="sec" data-a="salir">Cerrar sesión</button></div>'}`;

/* ---------- Pintar ---------- */
function pintar() {
  const foco = document.activeElement?.id, dentro = E.fase === 'dentro';
  $('nav').hidden = !dentro; $('prueba').hidden = !E.prueba;
  if (!dentro) {
    $('app').innerHTML = `<div class="noche puerta">${{
      cargando: '<p>Cargando…</p>',
      fuera: '<h1>Pádel de colegas</h1><p>Entra con tu cuenta de Google.</p><button class="go" data-a="entrar">Entrar con Google</button>',
      sinpermiso: `<h1>Aún no estás en el grupo</h1><p>Pásale este código a quien lleva la app:</p><p><code>${esc(E.yo)}</code></p><button class="go" data-a="copiar">Copiar código</button><button class="sec" data-a="reintentar">Ya me han dado de alta</button><button class="sec" data-a="salir">Usar otra cuenta</button>`,
      error: `<h1>No carga</h1><p>Revisa la conexión y vuelve a abrir. (${esc(E.error)})</p><button class="go" data-a="reintentar">Reintentar</button>`
    }[E.fase]}</div>`;
    return;
  }
  q = L.activa(E.quedadas, new Date());
  $('app').innerHTML = tab === 'pistas' ? vPistas() : tab === 'partidos' ? vPartidos() : tab === 'cuentas' ? vCuentas() : tab === 'ranking' ? vRanking() : !q ? vVacia() : q.cierre ? vCerrada() : vVotar();
  $('nav').innerHTML = [['quedada', 'Quedada'], ['partidos', 'Partidos'], ['ranking', 'Ranking'], ['cuentas', 'Cuentas'], ['pistas', 'Reservas']].map(([t, n]) => `<button id="nav-${t}" data-a="tab" data-t="${t}" ${t === tab ? 'aria-current="page"' : ''}>${n}</button>`).join('');
  if (E.prueba) $('prueba').innerHTML = `<label>Prueba: eres <select id="ser">${E.miembros.map(m => `<option value="${m.id}" ${m.id === E.yo ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></label><button data-a="vaciar">Empezar de cero</button>`;
  if (foco) $(foco)?.focus({ preventScroll: true });
}

/* ---------- Hojas ---------- */
function hoja(html, alEnviar) {
  $('hoja').innerHTML = `<form method="dialog">${html}<button type="button" class="sec" data-a="fuera">Cancelar</button></form>`;
  $('hoja').querySelector('form').onsubmit = e => { e.preventDefault(); if (alEnviar?.(new FormData(e.target)) !== false) $('hoja').close(); };
  $('hoja').showModal(); $('hoja').scrollTop = 0;
}
function hProponer(d0) {
  const hoy = new Date(), dias = Array.from({ length: 21 }, (_, i) => { const f = new Date(hoy); f.setDate(f.getDate() + i); return L.clave(f); });
  const horas = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const chip = (n, v, t, on) => `<label class="chip"><input type="checkbox" name="${n}" value="${v}" ${on ? 'checked' : ''}><span>${t}</span></label>`;
  hoja(`<h2>¿Cuándo puedes?</h2><p>Días</p><div class="tira">${dias.map(d => chip('d', d, L.dia(d).replace(/^(...)\S*/, '$1'), d === d0)).join('')}</div>
    <p>Horas</p><div class="horas">${horas.map(h => chip('h', String(h).padStart(2, '0'), h)).join('')}</div>
    <div class="dos">${[['00', 'En punto'], ['30', 'Y media']].map(([v, t], i) => `<label class="chip"><input type="radio" name="m" value="${v}" ${i ? '' : 'checked'}><span>${t}</span></label>`).join('')}</div>
    <button class="go">Proponer y votar</button>`, f => {
    const ks = f.getAll('d').flatMap(d => f.getAll('h').map(h => `${d}T${h}:${f.get('m')}`)).filter(k => L.fecha(k) > new Date());
    if (!ks.length) { aviso('Elige al menos un día y una hora que no haya pasado.'); return false; }
    const vivo = L.activa(E.quedadas, new Date());
    if (vivo?.cierre) { aviso('Ya hay un partido elegido.'); return; }
    if (vivo) guardar(bd.cambiar(vivo.id, ks.flatMap(k => [...(vivo.huecos[k] ? [] : [[['huecos', k], E.yo]]), ...(vivo.sin?.[k] ? [[['sin', k], undefined]] : []), [['votos', E.yo, k], true]])));
    else { const n = Math.max(0, ...E.quedadas.map(x => x.n || 0)) + 1; guardar(bd.crear('q' + String(n).padStart(4, '0'), { n, creada: Date.now(), por: E.yo, huecos: Object.fromEntries(ks.map(k => [k, E.yo])), votos: { [E.yo]: Object.fromEntries(ks.map(k => [k, true])) } })); }
    tab = 'quedada'; pintar();
  });
  $('hoja').querySelector('.tira input:checked')?.parentElement.scrollIntoView({ inline: 'center', block: 'nearest' });
}
const radio = (n, v, t, sel) => `<label class="chip"><input type="radio" name="${n}" value="${v}" ${v === sel ? 'checked' : ''}><span>${t}</span></label>`;
const radios = (n, ops, sel) => `<div class="ops">${ops.map(([v, t, s]) => `<label class="chip ancha"><input type="radio" name="${n}" value="${esc(v)}" ${v === sel ? 'checked' : ''}><span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span></label>`).join('')}</div>`;
const opPistas = () => pistas().map(p => [p.id, p.nombre, [p.techada ? 'Techada' : '', p.precio ? p.precio + ' €' : '', p.distancia].filter(Boolean).join(' · ')]);
const opGente = () => E.miembros.map(m => [m.id, m.nombre]);
const llenas = () => L.huecos(q, E.miembros, new Date()).filter(h => h.van.length === E.miembros.length);
function hCerrar() {
  const ll = llenas(), id = q.id;
  hoja(`<h2>Elegir hora y pista</h2><p class="s">Esto no reserva nada: solo decide qué hay que pedir.</p>${ll.length > 1 ? '<p>Cuándo</p>' + radios('k', ll.map(h => [h.k, L.mayus(L.cuando(h.k)), L.luz(h.luz)]), ll[0].k) : `<p>${L.mayus(L.cuando(ll[0].k))}, ${L.luz(ll[0].luz)}</p>`}
    <p>Dónde</p>${radios('pista', opPistas(), 'palomeras')}<p>Le toca reservar a</p>${radios('toca', opGente(), L.turno(E.quedadas, E.miembros))}<button class="go">Listo</button>`,
    f => { const h = ll.find(x => x.k === f.get('k')) || ll[0]; guardar(bd.paso(id, d => !d.cierre && votado(d, h.k), [[['cierre'], cierre(h.k, f.get('pista'), f.get('toca'), h.luz)]])); });
}
function hOpciones() {
  const c = q.cierre, id = q.id, otra = llenas().find(h => h.k !== c.k), voy = L.voto(q, E.yo, c.k);
  const voto = `<button type="button" class="sec ${voy ? 'mal' : ''}" data-a="${voy ? 'caigo' : 'vuelvo'}">${voy ? 'Al final no puedo ir' : 'Al final sí puedo ir'}</button>`;
  if (c.reservada) return hoja(`<h2>Pista reservada</h2><p>La reservó</p>${radios('por', opGente(), c.reservada.por)}<button class="go">Guardar</button>
    <button type="button" class="sec" data-a="anular">Se ha anulado la reserva</button>${voto}`,
    f => { guardar(bd.paso(id, reservado(c.k), [[['cierre', 'reservada', 'por'], f.get('por')]])); });
  hoja(`<h2>Cambiar algo</h2><p>Pista</p>${radios('pista', opPistas(), c.pista)}<div class="dos">${radio('luz', '', 'Sin luz', c.luz ? 'x' : '')}${radio('luz', '1', 'Con luz', c.luz ? '1' : 'x')}</div><p>Reserva</p>${radios('toca', opGente(), c.toca)}<button class="go">Guardar</button>
    ${otra ? `<button type="button" class="sec" data-a="planb" data-k="${otra.k}">No hay pista: pasar al ${L.cuando(otra.k)}</button>` : ''}
    <button type="button" class="sec" data-a="reabrir">${otra ? 'Volver a votar' : 'No hay pista: volver a votar'}</button>${voto}`,
    f => { guardar(bd.paso(id, sinReservar(c.k), [[['cierre'], cierre(c.k, f.get('pista'), f.get('toca'), !!f.get('luz'))]])); });
}
function hQuien() {
  const id = q.id, k = q.cierre.k;
  hoja(`<h2>¿Quién la ha reservado?</h2><p class="s">Cuenta para el turno.</p>${radios('por', opGente(), E.yo)}<button class="go">Marcar como reservada</button>`, f => { marcar(id, k, f.get('por')); });
}
const marcar = (id, k, por) => guardar(bd.paso(id, sinReservar(k), [[['cierre', 'reservada'], { por, el: Date.now() }]]));
/* Quien apunta va siempre en el lado a. Con los cuatro basta con elegir pareja: la otra sale sola */
function hPartido({ id, dia, pista, a = [], b = [], sets = [], creada }) {
  const otros = E.miembros.filter(m => m.id !== E.yo), solos = E.miembros.length < 4, s = [...sets]; let avisado = false;
  const fuera0 = solos || [...a, ...b].includes('ext'), con0 = a.find(i => i !== E.yo);
  const G = ['6-0', '6-1', '6-2', '6-3', '6-4', '7-5', '7-6'], juegos = n => `<select name="${n}" id="m-${n}">${[0, 1, 2, 3, 4, 5, 6].map(x => `<option>${x}</option>`).join('')}</select>`;
  hoja(`<h2>${creada ? 'Corregir partido' : 'Apuntar partido'}</h2>
    ${solos ? '<p class="s">Mientras no estéis los cuatro de alta, los demás van como gente de fuera y no cuenta para el ranking.</p>' : `<label class="chip ancha"><input type="checkbox" name="fuera" ${fuera0 ? 'checked' : ''}><span>Con gente de fuera (Playtomic)</span></label>`}
    ${otros.length ? '<p>Tu pareja</p>' : ''}<div class="ops tres" id="con">${[...otros, { id: 'ext', nombre: 'De fuera' }].map(m => `<label class="chip"><input type="radio" name="con" value="${m.id}" ${m.id === con0 ? 'checked' : ''}><span>${esc(m.nombre)}</span></label>`).join('')}</div>
    <div id="contra"><p>¿Alguno del grupo en contra?</p><div class="ops tres">${otros.map(m => `<label class="chip"><input type="checkbox" name="contra" value="${m.id}" ${b.includes(m.id) ? 'checked' : ''}><span>${esc(m.nombre)}</span></label>`).join('')}</div></div>
    <div class="tanteo" id="tanteo"></div>
    <p>Set ganado</p><div class="horas">${G.map(g => `<button type="button" class="tecla" data-s="${g}">${g}</button>`).join('')}</div>
    <p>Set perdido</p><div class="horas">${G.map(g => { const p = g.split('-').reverse().join('-'); return `<button type="button" class="tecla" data-s="${p}">${p}</button>`; }).join('')}</div>
    <details><summary>Un set se quedó a medias</summary><div class="medias"><label>Vosotros ${juegos('mi')}</label><label>Ellos ${juegos('su')}</label><button type="button" class="tecla" data-s="medias">Añadir</button></div></details>
    <div class="dos"><label class="campo">Pista<select name="pista" id="p-pista">${[...pistas(), { id: 'otra', nombre: 'Otra' }].map(p => `<option value="${p.id}" ${p.id === pista ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select></label>
      <label class="campo">Día<input type="date" name="dia" id="p-dia" required max="${L.clave(new Date())}" value="${dia}"></label></div>
    <button class="go">Guardar</button>${creada ? '<button type="button" class="sec mal" id="borrar">Borrar partido</button>' : ''}`, () => {
    const p = leer(), f = new FormData(form);
    if (!p.con) { aviso('¿Con quién jugaste?'); return false; }
    if (!s.length) { aviso('Falta el resultado.'); return false; }
    const nuevo = { creada: creada || Date.now(), por: E.yo, dia: f.get('dia'), pista: f.get('pista'), a: p.a, b: p.b, sets: s, fuera: L.deFuera(p), ...(creada ? { editada: Date.now() } : {}) };
    if (!avisado && E.partidos.some(x => x.id !== id && L.mismos(x, nuevo))) { avisado = true; aviso('Ese día ya hay un partido con la misma gente. Si es otro, toca Guardar otra vez.'); return false; }
    guardar(bd.poner('partidos', !creada && L.suQuedada(nuevo, E.quedadas, E.partidos, new Date())?.id || id, nuevo));
    tab = 'partidos'; pintar();
  });
  const form = $('hoja').querySelector('form');
  function leer() {
    const f = new FormData(form), fuera = solos || f.has('fuera'), con = otros.length ? f.get('con') : 'ext';
    const enContra = f.getAll('contra').filter(i => i !== con).slice(0, 2);
    return { fuera, con, a: [E.yo, con || 'ext'], b: fuera ? [...enContra, 'ext', 'ext'].slice(0, 2) : otros.map(m => m.id).filter(i => i !== con) };
  }
  function ver() {
    const p = leer();
    $('con').hidden = !otros.length; $('contra').hidden = !p.fuera || !otros.length;
    form.querySelector('[name=con][value=ext]').parentElement.hidden = !p.fuera;
    form.querySelectorAll('[name=contra]').forEach(c => { c.parentElement.hidden = c.value === p.con; });
    form.querySelectorAll('.tecla').forEach(t => { t.disabled = L.acabado(s); });
    const el = !p.con ? 'Vosotros' : gente(p.a), ell = !p.con ? 'Ellos' : gente(p.b), m = L.marcador(s);
    $('tanteo').innerHTML = [[el, 0, 1], [ell, 1, -1]].map(([t, i, g]) => `<div class="${s.length && m.gana === g ? 'gana' : ''}"><span>${esc(t)}</span>${s.map(x => `<b>${x.split('-')[i]}</b>`).join('')}</div>`).join('') + (s.length ? `<p>${m.gana ? `Ganan ${esc(m.gana > 0 ? el : ell)}` : 'Sin terminar: sin ganador y fuera del ranking'}</p><button type="button" data-s="quitar">Quitar el último set</button>` : '');
  }
  form.addEventListener('change', e => { if (e.target.name === 'fuera' && !e.target.checked && form.con.value === 'ext') form.querySelector('[name=con]:checked').checked = false; ver(); });
  form.addEventListener('click', e => {
    const t = e.target.closest('[data-s]')?.dataset.s; if (!t) return;
    if (t === 'quitar') s.pop(); else if (L.acabado(s)) return aviso('El partido ya está acabado.');
    else if (t !== 'medias') s.push(t); else if (form.mi.value === '0' && form.su.value === '0') return aviso('Pon cuántos juegos llevabais.'); else s.push(`${form.mi.value}-${form.su.value}`);
    ver();
  });
  if (creada) $('borrar').onclick = () => { if ($('borrar').dataset.ya) { $('hoja').close(); guardar(bd.borrar('partidos', id)); } else { $('borrar').dataset.ya = 1; $('borrar').textContent = 'Toca otra vez para borrarlo'; } };
  ver();
}
function apuntar(idq) {
  const v = E.quedadas.find(x => x.id === idq);
  if (!v) return hPartido({ id: 'p' + Date.now(), dia: L.clave(new Date()), pista: L.porFecha(E.partidos)[0]?.pista || 'palomeras' });
  const baja = E.miembros.some(m => !L.voto(v, m.id, v.cierre.k));
  hPartido({ id: v.id, dia: v.cierre.k.slice(0, 10), pista: v.cierre.pista, a: baja ? [E.yo] : [], b: baja ? ['ext'] : [] });
}
function hVer(id) {
  const p = E.partidos.find(x => x.id === id); if (editable(p)) return hPartido(p);
  hoja(`<h2>${esc(titular(p, L.marcador(p.sets)))}</h2><p>${esc(gente(p.a))} contra ${esc(gente(p.b))}: ${p.sets.join(', ')}</p><p class="s">Lo apuntó ${esc(nombre(p.por))}. Solo quien lo apunta puede corregirlo, y durante una semana.</p>`);
}
/* g: gasto que se corrige. v: pista (quedada o partido) de la que sale uno nuevo */
function hGasto(g, v) {
  const opciones = g ? [] : L.sinGasto(E.quedadas, E.partidos, E.gastos, new Date()), solos = E.miembros.length < 4; let avisado = false;
  const fijo = g && g.id[0] !== 'g', nuevoId = 'g' + Date.now(), marca = (id, si) => `<label class="chip"><input type="checkbox" name="entre" value="${id}" ${si ? 'checked' : ''}><span>${esc(nombre(id))}</span></label>`;
  hoja(`<h2>${g ? 'Corregir gasto' : 'Apuntar gasto'}</h2>
    <div class="dos" ${fijo ? 'hidden' : ''}>${radio('tipo', 'cerves', 'Cerves', g ? g.tipo : v ? '' : 'cerves')}${radio('tipo', 'pista', 'Pista', g ? g.tipo : v ? 'pista' : '')}</div>
    <label class="campo" id="de-que">De qué partido<select name="v" id="p-v"><option value="">Otro, sin apuntar en la app</option>${opciones.map(o => `<option value="${o.id}">${esc(L.mayus(huecoGasto(o)))}</option>`).join('')}</select></label>
    <label class="campo">Cuánto (€)<input name="euros" id="p-euros" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${g ? L.euros(g.cents).replace(/[^\d,]/g, '') : ''}"></label>
    <p>Quién pagó</p><div class="ops">${E.miembros.map(m => radio('paga', m.id, esc(m.nombre), g ? g.paga : E.yo)).join('')}</div>
    <label class="chip ancha" id="jugada"><input type="checkbox" name="apuesta" ${g?.apuesta ? 'checked' : ''}><span>Nos la jugamos: paga quien pierda</span></label>
    <div id="entran"><p>Quiénes entran</p><div class="ops">${E.miembros.map(m => marca(m.id, !g || g.entre.includes(m.id))).join('')}</div></div>
    <p class="s" id="reparto" aria-live="polite"></p>
    <div class="dos"><label class="campo">Día<input type="date" name="dia" id="p-dia" required max="${L.clave(new Date((g?.creada || Date.now()) + 29 * 864e5))}" value="${g?.dia || L.clave(new Date())}"></label><label class="campo">Nota (opcional)<input name="nota" id="p-nota" maxlength="40" autocomplete="off" value="${esc(g?.nota)}"></label></div>
    <button class="go">Guardar</button>${g ? '<button type="button" class="sec mal" id="borrar">Borrar gasto</button>' : ''}`, () => {
    const n = leer();
    if (!n.cents) { aviso('Pon cuánto ha costado.'); return false; }
    if (n.cents > 20000) { aviso('Como mucho, 200 €. ¿Seguro que está bien escrito?'); return false; }
    if (!n.entre.length) { aviso('Marca quiénes entran.'); return false; }
    const { id, puede, ...d } = n; Object.assign(d, { por: E.yo, creada: g?.creada || Date.now(), ...(g ? { editada: Date.now() } : {}) });
    if (!avisado && E.gastos.some(x => x.id !== id && L.repetido(x, d))) { avisado = true; aviso('Ese día ya hay un gasto igual. Si es otro, toca Guardar otra vez.'); return false; }
    guardar(bd.poner('gastos', id, d), g ? undefined : id[0] === 'g' ? 'No se ha guardado.' : 'Esa pista ya la ha apuntado otro.');
    tab = 'cuentas'; pintar();
  });
  const form = $('hoja').querySelector('form');
  const partido = id => E.partidos.find(p => p.id === id);
  function leer() {
    const f = new FormData(form), tipo = f.get('tipo'), id = g ? g.id : tipo === 'pista' && f.get('v') || nuevoId, p = partido(id);
    const puede = tipo === 'pista' && id[0] !== 'g' && !solos && !(p && L.deFuera(p)), apuesta = puede && f.has('apuesta');
    return { id, puede, tipo, cents: L.centimos(f.get('euros')), paga: f.get('paga'), entre: apuesta ? E.miembros.map(m => m.id) : f.getAll('entre'), dia: f.get('dia'), nota: f.get('nota').trim(), apuesta };
  }
  function ver() {
    const n = leer(), x = L.asumen(n, E.partidos, new Date()), c = n.cents && x.quien.length ? L.euros(L.parte(n.cents, x.quien)) : '';
    $('de-que').hidden = n.tipo !== 'pista' || !opciones.length; $('jugada').hidden = !n.puede; $('entran').hidden = n.apuesta;
    $('reparto').textContent = x.juego ? 'En juego: no cuenta hasta que apuntéis el resultado.' : x.perdida ? `Perdieron ${L.lista(x.quien.map(nombre))}${c ? `: ${c} cada uno` : ''}.` : n.apuesta && partido(n.id) ? `El partido no se terminó: se reparte entre todos${c ? `, ${c} cada uno` : ''}.` : c && x.quien.length > 1 ? `${c} cada uno.` : '';
  }
  /* Propone lo que se sabe de esa pista; todo se puede cambiar */
  function proponer(o) {
    if (!o) return;
    const c = o.q?.cierre, p = pistas().find(x => x.id === (c ? c.pista : o.p.pista)) || {}, precio = L.centimos(c?.luz && p.precioLuz || p.precio);
    const van = o.p ? [...o.p.a, ...o.p.b] : E.miembros.filter(m => L.voto(o.q, m.id, c.k)).map(m => m.id), paga = c?.reservada?.por || E.yo;
    form.v.value = o.id; form.dia.value = o.dia; if (precio) form.euros.value = L.euros(precio).replace(/[^\d,]/g, '');
    form.querySelectorAll('[name=paga]').forEach(i => { i.checked = i.value === paga; });
    form.querySelectorAll('[name=entre]').forEach(i => { i.checked = van.includes(i.value); });
  }
  form.addEventListener('input', e => {
    if (e.target.name === 'v' || e.target.name === 'tipo' && e.target.value === 'pista') { if (e.target.name === 'tipo' && !g && opciones[0]) form.v.value = opciones[0].id; form.apuesta.checked = false; proponer(opciones.find(o => o.id === form.v.value)); }
    ver();
  });
  if (g) $('borrar').onclick = () => { if ($('borrar').dataset.ya) { $('hoja').close(); guardar(bd.borrar('gastos', g.id)); } else { $('borrar').dataset.ya = 1; $('borrar').textContent = 'Toca otra vez para borrarlo'; } };
  proponer(opciones.find(o => o.id === v)); ver();
}
function hVerGasto(id) {
  const g = E.gastos.find(x => x.id === id), x = L.asumen(g, E.partidos, new Date()), mio = g.por === E.yo && L.corregible(g, new Date()), m = E.quedadas.find(v => v.id === id);
  hoja(`<h2>${esc(nomGasto(g))}, ${L.euros(g.cents)}</h2><p>Pagó ${esc(nombre(g.paga))} el ${fechaCorta(g.dia)}.</p>
    <p>${x.juego ? 'Está en juego: lo asume la pareja que pierda. Si en una semana no hay resultado, se reparte entre todos.' : `${x.perdida ? 'Os la jugasteis. ' : ''}${x.quien.length > 1 ? 'Lo asumen' : 'Lo asume'} ${esc(L.lista(x.quien.map(nombre)))}${x.quien.length > 1 ? `, ${L.euros(L.parte(g.cents, x.quien))} cada uno` : ''}.${g.apuesta && !x.perdida ? ` ${E.partidos.some(p => p.id === id) ? 'El partido no se terminó.' : 'Os la jugasteis, pero nadie apuntó el resultado.'}` : ''}`}</p>
    <p class="s">Lo apuntó ${esc(nombre(g.por))}${g.editada ? ` y lo corrigió el ${fechaCorta(L.clave(new Date(g.editada)))}` : ''}.${mio ? '' : ' Solo quien lo apunta puede corregirlo, hasta una semana después de jugar.'}</p>
    ${g.apuesta && !E.partidos.some(p => p.id === id) && m?.cierre && L.fecha(m.cierre.k) <= new Date() ? `<button type="button" class="go" data-a="resultadoDe" data-q="${id}">Apuntar resultado</button>` : ''}${mio ? `<button type="button" class="sec" data-a="corregirGasto" data-id="${id}">Corregir o borrar</button>` : ''}`);
}
/* Con marcarlo uno de los dos basta. Van numerados: si lo marcan los dos a la vez, solo entra uno */
function pagar({ de, p: a, c }) {
  const n = Math.max(0, ...E.pagos.filter(p => p.de === de && p.a === a).map(p => p.n)) + 1;
  aviso(`Apuntado: ${nombre(de)} pagó ${L.euros(+c)} a ${nombre(a)}.`);
  guardar(bd.poner('pagos', `${de}_${a}_${n}`, { de, a, n, cents: +c, creada: Date.now(), por: E.yo }), 'Ese pago ya estaba apuntado.');
}
/* Quien paga o quien cobra puede deshacerlo durante una semana: vuelve la deuda y el pago queda tachado */
function hVerPago(id) {
  const p = E.pagos.find(x => x.id === id), mio = [p.de, p.a].includes(E.yo), puede = mio && !p.deshecho && Date.now() - p.creada < 7 * 864e5;
  hoja(`<h2>${esc(nombre(p.de))} pagó ${L.euros(p.cents)} a ${esc(nombre(p.a))}</h2><p class="s">Lo apuntó ${esc(nombre(p.por))} el ${fechaCorta(L.clave(new Date(p.creada)))}. ${p.deshecho ? `Lo deshizo ${esc(nombre(p.deshizo))} el ${fechaCorta(L.clave(new Date(p.deshecho)))} y no cuenta.` : puede ? 'Si fue un error, lo puedes deshacer durante una semana y vuelve la deuda.' : mio ? 'Ha pasado más de una semana y ya no se puede deshacer.' : `Solo lo pueden deshacer ${esc(nombre(p.de))} o ${esc(nombre(p.a))}.`}</p>
    ${puede ? '<button type="button" class="sec mal" id="borrar">Fue un error, deshacerlo</button>' : ''}`);
  if (puede) $('borrar').onclick = () => { if ($('borrar').dataset.ya) { $('hoja').close(); guardar(bd.deshacer(id, { deshecho: Date.now(), deshizo: E.yo })); aviso('Pago deshecho. Vuelve la deuda.'); } else { $('borrar').dataset.ya = 1; $('borrar').textContent = 'Toca otra vez para deshacerlo'; } };
}
function hPista(id) {
  const p = pistas().find(x => x.id === id), campo = (n, t, tipo, ej) => `<label class="campo">${t}<input id="p-${n}" name="${n}" type="${tipo}" value="${esc(p[n])}" placeholder="${ej}" ${tipo === 'number' ? 'step="0.01" min="0" inputmode="decimal"' : ''}></label>`;
  hoja(`<h2>${esc(p.nombre)}</h2>${campo('precio', 'Precio sin luz (€)', 'number', '')}${campo('precioLuz', 'Precio con luz (€), si cambia', 'number', '')}${campo('distancia', 'Distancia', 'text', '15 min en coche')}${campo('enlace', 'Enlace de reserva', 'url', 'https://').replace('type="url"', 'type="url" pattern="https://.+" title="Tiene que empezar por https://"')}
    <label class="chip ancha"><input type="checkbox" name="techada" ${p.techada ? 'checked' : ''}><span>Techada</span></label><button class="go">Guardar</button>`,
    f => { guardar(bd.ajustar('pistas', ['precio', 'precioLuz', 'distancia', 'enlace'].map(n => [[id, n], f.get(n).trim()]).concat([[[id, 'techada'], f.has('techada')]]))); });
}
function hApertura() {
  hoja(`<h2>Apertura de reservas</h2><label class="campo">Días antes<input id="r-dias" name="dias" type="number" min="0" max="60" required value="${reserva().dias ?? 7}"></label>
    <label class="campo">Hora (vacía si no la sabes)<input id="r-hora" name="hora" type="time" value="${esc(reserva().hora)}"></label><button class="go">Guardar</button>`,
    f => { guardar(bd.ajustar('reserva', [[['dias'], +f.get('dias')], [['hora'], f.get('hora')]])); });
}

const acciones = {
  tab: d => { tab = d.t; pintar(); scrollTo(0, 0); },
  votar: d => { guardar(bd.cambiar(q.id, [[['votos', E.yo, d.k], L.voto(q, E.yo, d.k) ? undefined : true]])); },
  luz: d => guardar(bd.cambiar(q.id, [[['luz', d.k], !!d.v]])),
  quitar: d => guardar(bd.paso(q.id, x => !Object.values(x.votos || {}).some(v => v[d.k]), [[['huecos', d.k], undefined], [['luz', d.k], undefined], [['sin', d.k], undefined]])),
  apuntar: d => apuntar(d.q), partido: d => hVer(d.id),
  jugador: d => hJugador(d.id), modo: d => { modo = d.m; pintar(); },
  apuntarGasto: d => hGasto(null, d.id), gasto: d => hVerGasto(d.id), pago: d => hVerPago(d.id), pagar,
  corregirGasto: d => { $('hoja').close(); hGasto(E.gastos.find(g => g.id === d.id)); },
  resultadoDe: d => { $('hoja').close(); apuntar(d.q); },
  verTodo: () => { todo = true; pintar(); },
  proponer: d => hProponer(d.d), cerrar: hCerrar, opciones: hOpciones, pista: d => hPista(d.id), apertura: hApertura,
  reservada: () => q.cierre.toca === E.yo ? marcar(q.id, q.cierre.k, E.yo) : hQuien(),
  planb: d => { const c = q.cierre; $('hoja').close(); guardar(bd.paso(q.id, x => sinReservar(c.k)(x) && votado(x, d.k), [[['cierre'], cierre(d.k, c.pista, c.toca, L.conLuz(d.k, q))], [['sin', c.k], true]])); },
  reabrir: () => { $('hoja').close(); guardar(bd.paso(q.id, sinReservar(q.cierre.k), [[['cierre'], undefined]])); },
  anular: () => { $('hoja').close(); guardar(bd.paso(q.id, reservado(q.cierre.k), x => [[votado(x, x.cierre.k) ? ['cierre', 'reservada'] : ['cierre'], undefined]])); },
  /* Con la pista reservada la baja no borra la reserva; sin reservar, se vuelve a votar */
  caigo: () => { const c = q.cierre, v = [['votos', E.yo, c.k], undefined]; $('hoja').close(); guardar(c.reservada ? bd.cambiar(q.id, [v]) : bd.paso(q.id, sinReservar(c.k), [v, [['cierre'], undefined]])); },
  vuelvo: () => { $('hoja').close(); guardar(bd.cambiar(q.id, [[['votos', E.yo, q.cierre.k], true]])); },
  fuera: () => $('hoja').close(),
  entrar: () => bd.entrar().catch(e => aviso('No se ha podido entrar: ' + (e.code || e.message))),
  reintentar: () => bd ? bd.reintentar() : location.reload(),
  salir: () => bd.salir(), vaciar: () => bd.vaciar(),
  copiar: () => navigator.clipboard.writeText(E.yo).then(() => aviso('Copiado'), () => aviso('Mantén pulsado el código para copiarlo'))
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) acciones[b.dataset.a](b.dataset); });
/* Gráfica: al tocar o pasar por encima se leen los valores de ese partido */
const leer = e => { const g = e.target.closest?.('#graf'); if (!g) return; const c = g.getBoundingClientRect(), n = +g.dataset.n - 1, k = Math.max(0, Math.min(n, Math.round(((e.clientX - c.left) * 340 / c.width - 34) * n / 238))); if (k !== (punto ?? n)) { punto = k === n ? null : k; pintar(); } };
document.addEventListener('pointerdown', leer); document.addEventListener('pointermove', leer);
document.addEventListener('change', e => { if (e.target.id === 'ser') bd.ser(e.target.value); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) pintar(); });

abrir(n => { E = n; pintar(); }).then(b => { bd = b; }).catch(e => { E = { fase: 'error', error: e.message }; pintar(); });
/* Versión nueva: se instala entera y se recarga, sin mezclar archivos. Con una hoja abierta espera a que se cierre */
if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habia) return;
    if ($('hoja').open) $('hoja').addEventListener('close', () => setTimeout(() => location.reload(), 1500), { once: true }); else location.reload();
  });
}
