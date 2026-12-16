// Sūji Player: abre arquivos .suji no celular/tablet, toca o áudio e rola a cifra.
import * as A from "./acordes.js";
import * as banco from "./banco.js";
import { lerZip } from "./zip.js";

const $ = (s) => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const textoDoErro = (e) => (e instanceof Error ? e.message : String(e));
const LIXEIRA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.2 10.5v5.5M13.8 10.5v5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const prefs = JSON.parse(localStorage.getItem("suji-player") || "{}");
prefs.fonte ??= window.innerWidth >= 700 ? 26 : 20; prefs.rolagem ??= 3; prefs.velAudio ??= 1;
const guardarPrefs = () => localStorage.setItem("suji-player", JSON.stringify(prefs));
document.documentElement.style.setProperty("--tam", `${prefs.fonte}px`);

const est = { lista: [], musica: null, deslocTom: 0, tocando: false, linhaAtual: -1, acordeAtual: null, maoAte: 0 };
const audio = $("#audio");

function status(msg, tipo = "") { $("#status").textContent = msg; $("#status").className = "status" + (tipo ? " " + tipo : ""); }

// ------------------------------------------------------------------ importar .suji
async function idDe(bytes) {
  if (crypto.subtle) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-1", bytes));
    return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // sem https não existe crypto.subtle: usa um resumo simples (FNV-1a)
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (const b of bytes) { h1 = Math.imul(h1 ^ b, 16777619); h2 = Math.imul(h2 + b, 2654435761); }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16) + bytes.length.toString(16);
}

async function importar(arquivo) {
  const partes = await lerZip(await arquivo.arrayBuffer());
  if (!partes["cifra.json"]) throw new Error(`"${arquivo.name}" não tem uma cifra do Sūji dentro.`);
  let info = {};
  try { info = JSON.parse(new TextDecoder().decode(partes["suji.json"] || new Uint8Array())); } catch { /* sem info */ }
  if ((info.versao || 1) > 1) throw new Error("Esse .suji foi feito por uma versão mais nova do Sūji. Atualize o Player.");
  const cifra = JSON.parse(new TextDecoder().decode(partes["cifra.json"]));
  if (cifra.formato !== "suji-cifra") throw new Error(`"${arquivo.name}" não tem uma cifra do Sūji dentro.`);
  const nomeAudio = Object.keys(partes).find((n) => /^audio\.(mp3|m4a|ogg|wav|flac)$/i.test(n));
  const tipos = { mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav", flac: "audio/flac" };
  const m = cifra.metadados || {};
  const musica = {
    id: await idDe(partes["cifra.json"]),
    titulo: m.titulo || arquivo.name.replace(/\.suji$/i, ""), artista: m.artista || "", tom: m.tom || "",
    cifra,
    audio: nomeAudio ? new Blob([partes[nomeAudio]], { type: tipos[nomeAudio.split(".").pop().toLowerCase()] }) : null,
    importada: Date.now(), aberta: Date.now(),
  };
  await banco.guardar(musica);
  return musica;
}

async function importarVarios(arquivos) {
  let ultima = null, ok = 0;
  for (const f of arquivos) {
    try { ultima = await importar(f); ok++; } catch (e) { status(textoDoErro(e), "erro"); }
  }
  await carregarLista();
  if (ok === 1 && ultima) abrir(ultima.id);
  else if (ok > 1) status(`${ok} músicas adicionadas.`);
}

$("#btn-abrir").onclick = () => $("#arquivo").click();
$("#arquivo").onchange = async () => {
  const arquivos = [...$("#arquivo").files];
  $("#arquivo").value = "";
  if (arquivos.length) await importarVarios(arquivos);
};

// Arquivos que chegaram pelo "Compartilhar → Sūji Player" (o service worker guarda aqui).
async function verCompartilhados() {
  if (!("caches" in window)) return;
  const cache = await caches.open("suji-compartilhados");
  const pedidos = await cache.keys();
  if (!pedidos.length) return;
  const arquivos = [];
  for (const p of pedidos) {
    const r = await cache.match(p);
    const nome = decodeURIComponent(new URL(p.url).searchParams.get("nome") || "musica.suji");
    arquivos.push(new File([await r.blob()], nome));
    await cache.delete(p);
  }
  history.replaceState(null, "", location.pathname);
  await importarVarios(arquivos);
}

// ------------------------------------------------------------------ biblioteca
async function carregarLista() {
  est.lista = await banco.listar();
  desenharLista();
}
function desenharLista() {
  const q = $("#busca").value.toLowerCase();
  const ul = $("#lista"); ul.replaceChildren();
  for (const it of est.lista) {
    if (q && !`${it.titulo} ${it.artista}`.toLowerCase().includes(q)) continue;
    const li = el("li", "item");
    const texto = el("div", "item-texto");
    const meta = [it.artista, it.tom && `Tom ${it.tom}`, !it.temAudio && "sem áudio"].filter(Boolean).join(" · ");
    texto.append(el("div", "item-titulo", it.titulo), el("div", "item-meta", meta));
    const lixeira = el("button", "item-excluir");
    lixeira.type = "button"; lixeira.ariaLabel = `Excluir ${it.titulo}`; lixeira.innerHTML = LIXEIRA;
    lixeira.onclick = (ev) => { ev.stopPropagation(); pedirExclusao(it); };
    li.append(texto, lixeira);
    li.onclick = () => abrir(it.id);
    ul.append(li);
  }
  $("#dica-vazia").hidden = est.lista.length > 0;
  if (est.lista.length && !ul.children.length) ul.append(el("li", "suave", "Nada encontrado."));
}
$("#busca").oninput = desenharLista;

let itemExcluir = null;
function pedirExclusao(item) {
  itemExcluir = item;
  $("#excluirTexto").textContent = `Excluir "${item.titulo}" da lista?`;
  $("#excluirMsg").textContent = "";
  $("#excluir").showModal();
  $("#excluirNao").focus();
}
$("#excluirNao").onclick = () => $("#excluir").close();
$("#excluirSim").onclick = async () => {
  try { await banco.apagar(itemExcluir.id); }
  catch (e) { $("#excluirMsg").textContent = textoDoErro(e); return; }
  $("#excluir").close();
  await carregarLista();
  status(`"${itemExcluir.titulo}" saiu da lista.`);
};

// ------------------------------------------------------------------ leitura
async function abrir(id) {
  const m = await banco.pegar(id);
  if (!m) return;
  m.aberta = Date.now();
  banco.guardar(m).catch(() => {});
  est.musica = m;
  est.deslocTom = m.deslocTom || 0;
  est.linhaAtual = -1; est.acordeAtual = null;
  pausar();
  if (audio.src) URL.revokeObjectURL(audio.src);
  audio.removeAttribute("src");
  if (m.audio) { audio.src = URL.createObjectURL(m.audio); audio.playbackRate = prefs.velAudio; }
  $("#titulo").textContent = m.titulo;
  const capo = cifraP().capo;
  $("#subtitulo").textContent = [m.artista, capo && `Capotraste na ${capo}ª casa`].filter(Boolean).join(" · ");
  $("#tela-lista").hidden = true; $("#tela-leitor").hidden = false;
  desenhar();
  atualizarBarra();
  window.scrollTo(0, 0);
  mostrarBarra();
  history.pushState({ leitor: true }, "", "#musica");
}
function voltar() {
  pausar();
  $("#tela-leitor").hidden = true; $("#tela-lista").hidden = false;
  est.musica = null;
  carregarLista();
}
$("#btn-voltar").onclick = () => history.back();
window.addEventListener("popstate", () => { if (!$("#tela-leitor").hidden) voltar(); });

const cifraP = () => est.musica.cifra.preferencias || {};
function deslocamento() { return (cifraP().transposicao || 0) + est.deslocTom - (cifraP().capo || 0); }
function tomNaTela() {
  const tom = est.musica.cifra.metadados?.tom || "";
  const d = (cifraP().transposicao || 0) + est.deslocTom;
  return tom ? A.transpor(tom, d, A.usaBemol(tom)) : "";
}
function exibir(nome) {
  const d = deslocamento();
  if (!d) return nome;
  const tom = tomNaTela();
  return A.transpor(nome, d, tom ? A.usaBemol(tom) : A.usaBemol(nome));
}

/** Uma linha de letra vira "blocos" (palavra + acordes em cima), para quebrar bem em tela estreita. */
function blocosDaLinha(ln) {
  const texto = ln.texto || "";
  const palavras = [];
  const re = /\S+\s*/g; let m;
  while ((m = re.exec(texto))) palavras.push({ ini: m.index, txt: m[0], acordes: [] });
  if (!palavras.length) palavras.push({ ini: 0, txt: " ", acordes: [] });
  (ln.acordes || []).forEach((a, k) => {
    let w = palavras.length - 1;
    for (let i = 0; i < palavras.length; i++) if ((a.pos || 0) < palavras[i].ini + palavras[i].txt.length) { w = i; break; }
    palavras[w].acordes.push({ k, off: Math.max(0, (a.pos || 0) - palavras[w].ini), nome: exibir(a.nome) });
  });
  return palavras;
}

function desenhar() {
  const folha = $("#folha"); folha.replaceChildren();
  const c = est.musica.cifra;
  c.linhas.forEach((ln, i) => {
    if (ln.secao) folha.append(el("div", "secao", ln.secao));
    const div = el("div", "linha" + (ln.tipo === "instrumental" ? " instrumental" : ""));
    div.dataset.i = i;
    if (ln.tipo === "instrumental") {
      const fila = el("div", "ac-linha");
      ln.acordes.forEach((a, k) => fila.append(spanAcorde(exibir(a.nome), i, k)));
      div.append(fila);
    } else {
      for (const p of blocosDaLinha(ln)) {
        const bloco = el("span", "bloco");
        const fila = el("span", "ac-linha");
        let col = 0;
        for (const a of p.acordes) {
          const pos = Math.max(a.off, col ? col + 1 : 0);
          if (pos > col) fila.append(" ".repeat(pos - col));
          fila.append(spanAcorde(a.nome, i, a.k));
          col = pos + a.nome.length;
        }
        fila.append(" ");
        bloco.append(fila, el("span", "letra", p.txt));
        div.append(bloco);
      }
    }
    folha.append(div);
  });
  if (c.metadados?.notas) folha.append(el("div", "rodape-notas", c.metadados.notas));
}
function spanAcorde(nome, i, k) {
  const s = el("span", "ac", nome);
  s.dataset.l = i; s.dataset.k = k;
  s.onclick = () => mostrarAcorde(nome);
  return s;
}

function mostrarAcorde(nome) {
  const ac = A.ler(nome);
  $("#acorde-nome").textContent = nome;
  $("#acorde-violao").innerHTML = ac ? A.svgViolao(A.desenhoViolao(ac), 1.3) : "";
  $("#acorde-teclado").innerHTML = ac ? A.svgTeclado(ac) : "";
  $("#acorde").hidden = false;
}
$("#acorde-fechar").onclick = () => ($("#acorde").hidden = true);
$("#acorde").onclick = (ev) => { if (ev.target === $("#acorde")) $("#acorde").hidden = true; };

// ------------------------------------------------------------------ barra: tom, fonte, velocidade
const VEL_AUDIO = [0.5, 0.6, 0.75, 0.85, 1];
function atualizarBarra() {
  $("#b-tom").textContent = tomNaTela() || (est.deslocTom > 0 ? `+${est.deslocTom}` : String(est.deslocTom));
  const comAudio = !!est.musica?.audio;
  $("#b-vel-rot").textContent = comAudio ? "áudio" : "rolagem";
  $("#b-vel").textContent = comAudio ? `${Math.round(prefs.velAudio * 100)}%` : String(prefs.rolagem);
  $("#b-tocar").textContent = est.tocando ? "❚❚" : "▶";
  $("#b-tocar").ariaLabel = est.tocando ? "Pausar" : "Tocar";
}
function mudarTom(d) {
  est.deslocTom += d;
  if (est.deslocTom > 11) est.deslocTom -= 12;
  if (est.deslocTom < -11) est.deslocTom += 12;
  est.musica.deslocTom = est.deslocTom;
  banco.guardar(est.musica).catch(() => {});
  const y = window.scrollY; desenhar(); window.scrollTo(0, y);
  est.linhaAtual = -1; est.acordeAtual = null;
  atualizarBarra();
}
$("#b-tom-menos").onclick = () => mudarTom(-1);
$("#b-tom-mais").onclick = () => mudarTom(1);
const FONTE_MIN = 12, FONTE_MAX = 48;
// Muda o tamanho da letra mantendo no mesmo lugar o trecho que está no meio da tela.
function aplicarFonte(tam) {
  tam = Math.min(FONTE_MAX, Math.max(FONTE_MIN, Math.round(tam)));
  if (tam === prefs.fonte) return;
  const alt = document.body.scrollHeight || 1, meio = window.scrollY + window.innerHeight / 2;
  prefs.fonte = tam;
  document.documentElement.style.setProperty("--tam", `${tam}px`);
  window.scrollTo(0, Math.max(0, meio / alt * document.body.scrollHeight - window.innerHeight / 2));
}
function mudarFonte(d) { aplicarFonte(prefs.fonte + d); guardarPrefs(); }

// Pinça com dois dedos na cifra: aumenta ou diminui só a letra (a tela e a barra não mudam de tamanho).
const pinca = { dist0: 0, fonte0: 0, pedido: 0 };
const distancia = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
const leitor = $("#tela-leitor");
leitor.addEventListener("touchstart", (ev) => {
  if (ev.touches.length === 2) { pinca.dist0 = distancia(ev.touches) || 1; pinca.fonte0 = prefs.fonte; }
}, { passive: true });
leitor.addEventListener("touchmove", (ev) => {
  if (ev.touches.length !== 2 || !pinca.dist0) return;
  ev.preventDefault();                       // impede o zoom do navegador
  const alvo = pinca.fonte0 * distancia(ev.touches) / pinca.dist0;
  cancelAnimationFrame(pinca.pedido);
  pinca.pedido = requestAnimationFrame(() => aplicarFonte(alvo));
}, { passive: false });
leitor.addEventListener("touchend", (ev) => {
  if (pinca.dist0 && ev.touches.length < 2) { pinca.dist0 = 0; guardarPrefs(); est.maoAte = performance.now() + 1500; }
});
// Safari/iPad: gestos próprios de zoom
for (const ev of ["gesturestart", "gesturechange"]) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
$("#b-fonte-menos").onclick = () => mudarFonte(-2);
$("#b-fonte-mais").onclick = () => mudarFonte(2);
function mudarVel(d) {
  if (est.musica?.audio) {
    const i = Math.min(VEL_AUDIO.length - 1, Math.max(0, VEL_AUDIO.indexOf(prefs.velAudio) + d));
    prefs.velAudio = VEL_AUDIO[i] ?? 1; audio.playbackRate = prefs.velAudio;
  } else prefs.rolagem = Math.min(10, Math.max(1, prefs.rolagem + d));
  guardarPrefs(); atualizarBarra();
}
$("#b-vel-menos").onclick = () => mudarVel(-1);
$("#b-vel-mais").onclick = () => mudarVel(1);

// ------------------------------------------------------------------ barra que se recolhe sozinha
// Some depois de alguns segundos sem uso, para não cobrir a cifra. Um toque na cifra
// (fora dos acordes) mostra de novo; outro toque recolhe na hora.
const barra = $("#barra");
const ESPERA_BARRA = 4000;
let timerBarra = 0;
function agendarOcultar() { clearTimeout(timerBarra); timerBarra = setTimeout(ocultarBarra, ESPERA_BARRA); }
function mostrarBarra() { barra.classList.remove("oculta"); $("#puxador").hidden = true; agendarOcultar(); }
function ocultarBarra() {
  clearTimeout(timerBarra);
  if ($("#tela-leitor").hidden) return;
  barra.classList.add("oculta"); $("#puxador").hidden = false;
}
for (const ev of ["pointerdown", "click", "keydown"]) barra.addEventListener(ev, agendarOcultar);
$("#puxador").onclick = mostrarBarra;
// Toque curto na cifra (sem arrastar e sem pinça) mostra/recolhe a barra na hora, sem esperar o "click".
const toque = { x: 0, y: 0, t: 0, id: null, multi: false };
$("#tela-leitor").addEventListener("pointerdown", (ev) => {
  if (!ev.isPrimary) { toque.multi = true; return; }
  Object.assign(toque, { x: ev.clientX, y: ev.clientY, t: performance.now(), id: ev.pointerId, multi: false });
});
$("#tela-leitor").addEventListener("pointerup", (ev) => {
  if (ev.pointerId !== toque.id || toque.multi) return;
  toque.id = null;
  if (performance.now() - toque.t > 500 || Math.hypot(ev.clientX - toque.x, ev.clientY - toque.y) > 12) return;
  if (ev.target.closest(".barra, .ac, .topo-leitor, button, .puxador")) return;
  if (barra.classList.contains("oculta")) mostrarBarra(); else ocultarBarra();
});

// ------------------------------------------------------------------ tocar e rolar
let travaTela = null;
async function manterTelaAcesa(sim) {
  try {
    if (sim && "wakeLock" in navigator) travaTela = await navigator.wakeLock.request("screen");
    else if (!sim && travaTela) { await travaTela.release(); travaTela = null; }
  } catch { /* sem suporte: tudo bem */ }
}
function tocar() {
  est.tocando = true;
  if (est.musica?.audio) audio.play().catch(() => { est.tocando = false; atualizarBarra(); });
  manterTelaAcesa(true);
  ultimoQuadro = 0;
  atualizarBarra();
}
function pausar() {
  est.tocando = false;
  audio.pause();
  manterTelaAcesa(false);
  atualizarBarra();
}
$("#b-tocar").onclick = () => (est.tocando ? pausar() : tocar());
audio.onended = pausar;
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && est.tocando) manterTelaAcesa(true); });

// Se a pessoa rolar com o dedo, a rolagem automática espera um pouco antes de seguir.
for (const ev of ["touchstart", "wheel"]) window.addEventListener(ev, () => (est.maoAte = performance.now() + 3500), { passive: true });

let ultimoQuadro = 0, resto = 0;
function quadro(agora) {
  if (est.tocando && est.musica && !$("#tela-leitor").hidden) {
    if (est.musica.audio) seguirAudio();
    else if (agora > est.maoAte) {
      // rolagem sem áudio: velocidade 1 a 10 (pixels por segundo crescem devagar)
      const dt = ultimoQuadro ? Math.min(0.1, (agora - ultimoQuadro) / 1000) : 0;
      resto += dt * (6 + prefs.rolagem * prefs.rolagem * 2.2);
      const passo = Math.floor(resto);
      if (passo) { window.scrollBy(0, passo); resto -= passo; }
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 2) pausar();
    }
  }
  ultimoQuadro = agora;
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);

function seguirAudio() {
  const t = audio.currentTime;
  const ls = est.musica.cifra.linhas;
  let atual = -1;
  for (let i = 0; i < ls.length; i++) if (ls[i].inicio !== undefined && ls[i].inicio - 0.6 <= t) atual = i;
  if (atual !== est.linhaAtual) {
    document.querySelector(".linha.atual")?.classList.remove("atual");
    est.linhaAtual = atual;
    const d = document.querySelector(`.linha[data-i="${atual}"]`);
    if (d) {
      d.classList.add("atual");
      if (performance.now() > est.maoAte) {
        const y = d.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3;
        window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }
    }
  }
  // acorde que está soando
  let chave = null;
  ls.forEach((ln, i) => (ln.acordes || []).forEach((a, k) => { if (a.inicio !== undefined && a.inicio <= t + 0.05 && (a.fim ?? Infinity) > t) chave = `${i}:${k}`; }));
  if (chave !== est.acordeAtual) {
    document.querySelector(".ac.tocando")?.classList.remove("tocando");
    est.acordeAtual = chave;
    if (chave) { const [l, k] = chave.split(":"); document.querySelector(`.ac[data-l="${l}"][data-k="${k}"]`)?.classList.add("tocando"); }
  }
}

// ------------------------------------------------------------------ início
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
carregarLista().then(verCompartilhados).catch((e) => status(textoDoErro(e), "erro"));
