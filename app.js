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

function aviso(t) { $('aviso').textContent = t; $('aviso').className = 'ver'; clearTimeout(aviso.t); aviso.t = setTimeout(() => $('aviso').className = '', 3500); }
/* No se espera a la red: Firestore pinta al momento y sincroniza al volver la cobertura */
const guardar = p => p?.catch?.(e => aviso({ 'permission-denied': 'Ya no se puede cambiar.', cambiado: 'Alguien lo acaba de cambiar. Míralo otra vez.', unavailable: 'Para esto necesitas cobertura.' }[e.code] || 'No se ha guardado. Prueba otra vez.'));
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
  <div class="pie">${res ? `<a class="go" ${w}>Avisar por WhatsApp</a>`
    : `${enlace ? `<a class="go" href="${esc(enlace)}" target="_blank" rel="noopener">Ir a reservar</a>` : ''}<button class="${enlace ? 'sec' : 'go'}" data-a="reservada">Ya está reservada</button>`}
    <div class="dos">${res ? '' : `<a class="sec" ${w}>WhatsApp</a>`}<button class="sec" data-a="opciones">Cambiar algo</button></div></div></div>`;
}
const vVacia = () => `<div class="noche"><header><h1>No hay partido a la vista</h1><p>Alguien tendrá que dar el primer paso.</p></header>
  <div class="pista"><i class="n"></i><i class="s1"></i><i class="s2"></i><i class="c"></i>${E.miembros.map(m => `<div class="pl no"><span>?</span>${esc(m.nombre)}</div>`).join('')}${huecosLibres()}</div>
  <div class="pie"><button class="go" data-a="proponer">Proponer días y horas</button></div></div>`;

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
  $('app').innerHTML = tab === 'pistas' ? vPistas() : !q ? vVacia() : q.cierre ? vCerrada() : vVotar();
  $('nav').innerHTML = [['quedada', 'Quedada'], ['pistas', 'Reservas']].map(([t, n]) => `<button id="nav-${t}" data-a="tab" data-t="${t}" ${t === tab ? 'aria-current="page"' : ''}>${n}</button>`).join('');
  if (E.prueba) $('prueba').innerHTML = `<label>Prueba: eres <select id="ser">${E.miembros.map(m => `<option value="${m.id}" ${m.id === E.yo ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></label><button data-a="vaciar">Empezar de cero</button>`;
  if (foco) $(foco)?.focus({ preventScroll: true });
}

/* ---------- Hojas ---------- */
function hoja(html, alEnviar) {
  $('hoja').innerHTML = `<form method="dialog">${html}<button type="button" class="sec" data-a="fuera">Cancelar</button></form>`;
  $('hoja').querySelector('form').onsubmit = e => { e.preventDefault(); if (alEnviar?.(new FormData(e.target)) !== false) $('hoja').close(); };
  $('hoja').showModal();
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
