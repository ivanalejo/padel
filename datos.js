// Guarda y sincroniza. Dos versiones con las mismas funciones: Firebase o modo prueba (localStorage).
import { firebase as cfg } from './config.js';

/* Un partido: { creada, por, dia, pista, a: [2 jugadores], b: [2 jugadores], sets: ['6-3', ...], fuera }. 'ext' es alguien de fuera.
   Si sale de una quedada lleva su mismo id, para que no se apunte dos veces. */
/* Una quedada: { n, creada, por, huecos: {hueco: quién}, votos: {uid: {hueco: true}}, luz: {hueco: bool}, sin: {hueco: true}, cierre }
   Los votos van por persona para que las reglas de Firestore dejen tocar solo los propios. */
/* Un gasto: { tipo: 'pista'|'cerves', cents, paga, entre: [uids], dia, nota, apuesta, por, creada, editada? }.
   La pista de una quedada o de un partido lleva su mismo id: así no se apunta dos veces y se sabe el resultado si se la jugaron.
   Un pago: { de, a, n, cents, creada, por, deshecho?, deshizo? } con id de_a_n. Lo marca cualquiera de los dos y cuenta al momento. No se borra. */
const LISTAS = ['partidos', 'gastos', 'pagos'];
export async function abrir(avisar) {
  return cfg.apiKey ? nube(avisar) : local(avisar);
}

/* cambios: lista de [ruta, valor]; valor undefined borra el campo */
function aplicar(doc, cambios) {
  for (const [ruta, valor] of cambios) {
    let o = doc;
    for (const p of ruta.slice(0, -1)) o = o[p] ??= {};
    const u = ruta.at(-1);
    if (valor === undefined) delete o[u]; else o[u] = valor;
  }
}

const de = (cambios, doc) => typeof cambios === 'function' ? cambios(doc) : cambios;
/* Si dos crean la quedada a la vez, la segunda suma sus huecos y sus votos a la primera */
const sumar = (d, q) => [
  ...Object.entries(q.huecos).filter(([k]) => !d.huecos[k]).map(([k, p]) => [['huecos', k], p]),
  ...Object.entries(q.votos).flatMap(([u, v]) => Object.keys(v).map(k => [['votos', u, k], true]))
];

function local(avisar) {
  const CLAVE = 'padel-prueba-3';
  const miembros = [['ivan', 'Iván'], ['ruben', 'Rubén'], ['chema', 'Chema'], ['dani', 'Dani']]
    .map(([id, nombre], orden) => ({ id, nombre, orden }));
  let bd = { yo: 'ivan', quedadas: {}, ajustes: {} };
  try { bd = JSON.parse(localStorage.getItem(CLAVE)) || bd; } catch {}
  const emitir = () => {
    try { localStorage.setItem(CLAVE, JSON.stringify(bd)); } catch {}
    LISTAS.forEach(l => { bd[l] ??= {}; });
    avisar({ fase: 'dentro', prueba: true, yo: bd.yo, miembros, ajustes: bd.ajustes,
      ...Object.fromEntries(LISTAS.map(l => [l, Object.entries(bd[l]).map(([id, d]) => ({ ...d, id }))])),
      quedadas: Object.entries(bd.quedadas).map(([id, q]) => ({ ...q, id })) });
  };
  emitir();
  return {
    async crear(id, q) { bd.quedadas[id] ? aplicar(bd.quedadas[id], sumar(bd.quedadas[id], q)) : bd.quedadas[id] = q; emitir(); },
    async paso(id, vale, cambios) { if (!vale(bd.quedadas[id])) throw { code: 'cambiado' }; aplicar(bd.quedadas[id], de(cambios, bd.quedadas[id])); emitir(); },
    async cambiar(id, cambios) { aplicar(bd.quedadas[id], cambios); emitir(); },
    async ajustar(id, cambios) { aplicar(bd.ajustes[id] ??= {}, cambios); emitir(); },
    async poner(l, id, d) { const x = bd[l][id]; if (x && (x.por !== d.por || !d.editada)) throw { code: 'permission-denied' }; bd[l][id] = d; emitir(); },
    async deshacer(id, d) { if (bd.pagos[id].deshecho) throw { code: 'permission-denied' }; Object.assign(bd.pagos[id], d); emitir(); },
    async borrar(l, id) { delete bd[l][id]; emitir(); },
    ser(id) { bd.yo = id; emitir(); },
    vaciar() { bd.quedadas = {}; LISTAS.forEach(l => { bd[l] = {}; }); emitir(); }
  };
}

async function nube(avisar) {
  const V = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
  const [{ initializeApp }, A, F] = await Promise.all([import(V + 'app.js'), import(V + 'auth.js'), import(V + 'firestore.js')]);
  const app = initializeApp(cfg), auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  if (cfg.emulador) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  let e = {}, cortes = [];
  const listo = () => e.miembros && e.quedadas && e.ajustes && LISTAS.every(l => e[l]) && avisar({ fase: 'dentro', ...e });
  const soltar = () => { cortes.forEach(f => f()); cortes = []; };
  const fallo = err => { soltar(); avisar(err.code === 'permission-denied' ? { fase: 'sinpermiso', yo: e.yo } : { fase: 'error', error: err.code || err.message }); };
  function conectar() {
    soltar(); const u = auth.currentUser; e = {};
    if (!u) return avisar({ fase: 'fuera' });
    e.yo = u.uid; avisar({ fase: 'cargando' });
    const oir = (ref, f) => cortes.push(F.onSnapshot(ref, s => { f(s); listo(); }, fallo));
    oir(F.doc(db, 'grupo', 'miembros'), s => { const g = s.data(); e.miembros = g && g.uids.map(id => ({ id, nombre: g.nombres?.[id] || 'Sin nombre' })); });
    oir(F.query(F.collection(db, 'quedadas'), F.orderBy('creada', 'desc'), F.limit(30)), s => e.quedadas = s.docs.map(d => ({ ...d.data(), id: d.id })));
    // Enteras: de ellas salen los saldos. Si las reglas publicadas aún no las conocen, el resto de la app sigue funcionando
    e.sin = {};
    LISTAS.forEach(l => cortes.push(F.onSnapshot(F.collection(db, l),
      s => { e[l] = s.docs.map(d => ({ ...d.data(), id: d.id })); listo(); }, () => { e[l] = []; e.sin[l] = true; listo(); })));
    oir(F.collection(db, 'ajustes'), s => e.ajustes = Object.fromEntries(s.docs.map(d => [d.id, d.data()])));
  }
  A.onAuthStateChanged(auth, conectar);
  const args = cs => cs.flatMap(([r, v]) => [new F.FieldPath(...r), v === undefined ? F.deleteField() : v]);
  return {
    entrar: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    salir: () => A.signOut(auth),
    reintentar: conectar,
    crear: (id, q) => F.runTransaction(db, async t => {
      const r = F.doc(db, 'quedadas', id), d = await t.get(r);
      d.exists() ? t.update(r, ...args(sumar(d.data(), q))) : t.set(r, q);
    }),
    // Cambios de estado: comprueba lo que hay en el servidor antes de escribir. Sin cobertura, falla.
    paso: (id, vale, cs) => F.runTransaction(db, async t => {
      const r = F.doc(db, 'quedadas', id), d = await t.get(r);
      if (!d.exists() || !vale(d.data())) throw { code: 'cambiado' };
      t.update(r, ...args(de(cs, d.data())));
    }),
    cambiar: (id, cs) => F.updateDoc(F.doc(db, 'quedadas', id), ...args(cs)),
    poner: (l, id, d) => F.setDoc(F.doc(db, l, id), d),
    deshacer: (id, d) => F.updateDoc(F.doc(db, 'pagos', id), d),
    borrar: (l, id) => F.deleteDoc(F.doc(db, l, id)),
    ajustar: (id, cs) => { const o = {}; aplicar(o, cs); return F.setDoc(F.doc(db, 'ajustes', id), o, { merge: true }); }
  };
}
