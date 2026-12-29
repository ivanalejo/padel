// Guarda y sincroniza. Dos versiones con las mismas funciones: Firebase o modo prueba (localStorage).
import { firebase as cfg } from './config.js';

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

function local(avisar) {
  const CLAVE = 'padel-prueba-2';
  const miembros = [['ivan', 'Iván'], ['ruben', 'Rubén'], ['chema', 'Chema'], ['dani', 'Dani']]
    .map(([id, nombre], orden) => ({ id, nombre, orden }));
  let bd = { yo: 'ivan', quedadas: {}, ajustes: {} };
  try { bd = JSON.parse(localStorage.getItem(CLAVE)) || bd; } catch {}
  const emitir = () => {
    try { localStorage.setItem(CLAVE, JSON.stringify(bd)); } catch {}
    avisar({ fase: 'dentro', prueba: true, yo: bd.yo, miembros, ajustes: bd.ajustes,
      quedadas: Object.entries(bd.quedadas).map(([id, q]) => ({ ...q, id })) });
  };
  emitir();
  return {
    async crear(id, q) { bd.quedadas[id] = q; emitir(); },
    async paso(id, vale, cambios) { if (!vale(bd.quedadas[id])) throw { code: 'cambiado' }; aplicar(bd.quedadas[id], cambios); emitir(); },
    async cambiar(id, cambios) { aplicar(bd.quedadas[id], cambios); emitir(); },
    async ajustar(id, cambios) { aplicar(bd.ajustes[id] ??= {}, cambios); emitir(); },
    ser(id) { bd.yo = id; emitir(); },
    vaciar() { bd.quedadas = {}; emitir(); }
  };
}

async function nube(avisar) {
  const V = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
  const [{ initializeApp }, A, F] = await Promise.all([import(V + 'app.js'), import(V + 'auth.js'), import(V + 'firestore.js')]);
  const app = initializeApp(cfg), auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  if (cfg.emulador) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  let e = {}, cortes = [];
  const listo = () => e.miembros && e.quedadas && e.ajustes && avisar({ fase: 'dentro', ...e });
  const fallo = err => avisar(err.code === 'permission-denied' ? { fase: 'sinpermiso', yo: e.yo } : { fase: 'error', error: err.code || err.message });
  A.onAuthStateChanged(auth, u => {
    cortes.forEach(f => f()); cortes = []; e = {};
    if (!u) return avisar({ fase: 'fuera' });
    e.yo = u.uid;
    const oir = (ref, f) => cortes.push(F.onSnapshot(ref, s => { f(s); listo(); }, fallo));
    oir(F.collection(db, 'miembros'), s => e.miembros = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.orden - b.orden));
    oir(F.query(F.collection(db, 'quedadas'), F.orderBy('creada', 'desc'), F.limit(30)), s => e.quedadas = s.docs.map(d => ({ ...d.data(), id: d.id })));
    oir(F.collection(db, 'ajustes'), s => e.ajustes = Object.fromEntries(s.docs.map(d => [d.id, d.data()])));
  });
  const args = cs => cs.flatMap(([r, v]) => [new F.FieldPath(...r), v === undefined ? F.deleteField() : v]);
  return {
    entrar: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    salir: () => A.signOut(auth),
    // merge: si dos crean la quedada a la vez, sus huecos se juntan en vez de pisarse
    crear: (id, q) => F.setDoc(F.doc(db, 'quedadas', id), q, { merge: true }),
    // Cambios de estado: comprueba lo que hay en el servidor antes de escribir. Sin cobertura, falla.
    paso: (id, vale, cs) => F.runTransaction(db, async t => {
      const r = F.doc(db, 'quedadas', id), d = await t.get(r);
      if (!d.exists() || !vale(d.data())) throw { code: 'cambiado' };
      t.update(r, ...args(cs));
    }),
    cambiar: (id, cs) => F.updateDoc(F.doc(db, 'quedadas', id), ...args(cs)),
    ajustar: (id, cs) => { const o = {}; aplicar(o, cs); return F.setDoc(F.doc(db, 'ajustes', id), o, { merge: true }); }
  };
}
