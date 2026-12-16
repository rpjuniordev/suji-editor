// Biblioteca do Player: guarda as músicas no próprio aparelho (IndexedDB), para abrir sem internet.

const DB = "suji-player", LOJA = "musicas";

function abrirBanco() {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}

async function transacao(modo, fn) {
  const db = await abrirBanco();
  return new Promise((ok, erro) => {
    const t = db.transaction(LOJA, modo);
    const loja = t.objectStore(LOJA);
    let resultado;
    Promise.resolve(fn(loja)).then((r) => (resultado = r));
    t.oncomplete = () => ok(resultado);
    t.onerror = () => erro(t.error);
  });
}
const pedido = (req) => new Promise((ok, erro) => { req.onsuccess = () => ok(req.result); req.onerror = () => erro(req.error); });

/** Lista sem o áudio (mais leve). */
export async function listar() {
  const todas = await transacao("readonly", (l) => pedido(l.getAll()));
  return todas
    .map(({ audio, ...resto }) => ({ ...resto, temAudio: !!audio }))
    .sort((a, b) => (b.aberta || 0) - (a.aberta || 0));
}
export const pegar = (id) => transacao("readonly", (l) => pedido(l.get(id)));
export const guardar = (musica) => transacao("readwrite", (l) => pedido(l.put(musica)));
export const apagar = (id) => transacao("readwrite", (l) => pedido(l.delete(id)));
