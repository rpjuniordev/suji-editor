// Sūji Editor: interface principal.
import * as A from "./acordes.js";

const $ = (s) => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const fmtTempo = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const ICONES = {
  tocar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.2v13.6a1 1 0 0 0 1.53.85l10.6-6.8a1 1 0 0 0 0-1.7L9.53 4.35A1 1 0 0 0 8 5.2z"/></svg>',
  secao: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12.6V4a1 1 0 0 1 1-1h8.6a1 1 0 0 1 .7.3l7.4 7.4a1 1 0 0 1 0 1.4l-8.6 8.6a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1-.3-.7z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor"/></svg>',
  editar: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  inserir: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  apagar: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
const SECOES = ["Intro", "Verso", "Estrofe", "Pré-refrão", "Refrão", "Ponte", "Solo", "Instrumental", "Interlúdio", "Final"];

const est = {
  lista: [], nome: null, cifra: null, desfazer: [], sujo: false,
  chW: 10, linhaAtual: -1, loop: false,
};

// ------------------------------------------------------------------ utilidades
function aviso(msg, ms = 3500) {
  const a = $("#aviso"); a.textContent = msg; a.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (a.hidden = true), ms);
}
async function api(caminho, opcoes = {}) {
  const r = await fetch(caminho, { headers: { "Content-Type": "application/json" }, ...opcoes });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
  return r.json();
}
function medirCaractere() {
  const s = el("span", "", "MMMMMMMMMM");
  s.style.cssText = "position:absolute;visibility:hidden;font-family:var(--mono);font-size:var(--tam-cifra);white-space:pre";
  $("#folha").appendChild(s);
  est.chW = s.getBoundingClientRect().width / 10 || 10;
  s.remove();
}
function prefs() {
  est.cifra.preferencias ??= { transposicao: 0, capo: 0 };
  return est.cifra.preferencias;
}
// Tom com a transposição, na escrita escolhida para a cifra (se houver).
function tomNaTela() {
  const tom = est.cifra?.metadados?.tom || "", p = prefs();
  return tom && p.transposicao ? A.transpor(tom, p.transposicao, p.grafia ? p.grafia === "b" : A.usaBemol(tom)) : tom;
}
// Escrever com bemóis? Vale a escolha dos botões "Todos em ♯/♭"; sem escolha, decide pelo tom.
function bemolDoTom() {
  const g = prefs().grafia;
  return g ? g === "b" : A.usaBemol(tomNaTela());
}
// Nome do acorde como aparece na tela (com transposição, capotraste e simplificação).
// grafia ("#" ou "b") = escolha feita só para este acorde com a cifra transposta.
function exibir(nome, grafia) {
  const p = prefs();
  const desloc = p.transposicao - p.capo;
  let n = desloc ? A.transpor(nome, desloc, grafia ? grafia === "b" : bemolDoTom()) : nome;
  if ($("#simplificar").checked) n = A.simplificar(n);
  return n;
}
// Caminho inverso: o usuário escolheu um nome na tela; guardamos no tom original.
function guardar(nomeTela) {
  const p = prefs();
  const desloc = p.transposicao - p.capo;
  const tomOrig = est.cifra.metadados.tom || "";
  return desloc ? A.transpor(nomeTela, -desloc, p.grafia ? p.grafia === "b" : A.usaBemol(tomOrig)) : nomeTela;
}
// Campos do acorde escolhido na tela. Transposto, o nome guardado é outro: anota a escrita à parte.
function comoGuardar(nomeTela) {
  const p = prefs();
  return { nome: guardar(nomeTela), grafia: p.transposicao - p.capo ? A.acidentes(nomeTela)[0] : undefined };
}
function esquecerGrafias() {
  est.cifra.linhas.forEach((ln) => (ln.acordes || []).forEach((a) => delete a.grafia));
}
function marcarSujo(v = true) {
  est.sujo = v;
  $("#estado-salvo").textContent = v ? "● alterações não salvas" : "✓ salvo";
}
function lembrar() {
  est.desfazer.push(JSON.stringify(est.cifra));
  if (est.desfazer.length > 80) est.desfazer.shift();
  marcarSujo();
}
function desfazer() {
  if (!est.desfazer.length) return aviso("Nada para desfazer");
  est.cifra = JSON.parse(est.desfazer.pop());
  preencherFicha(); desenhar(); marcarSujo();
}

// ------------------------------------------------------------------ biblioteca
const LIXEIRA = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.2 10.5v5.5M13.8 10.5v5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const detalheDe = (it) => [it.artista, it.tom && `Tom ${it.tom}`].filter(Boolean).join(" · ");
const textoDoErro = (e) => (e instanceof Error ? e.message : String(e));
function status(msg, tipo = "") {
  $("#status").textContent = msg;
  $("#status").className = "status" + (tipo ? " " + tipo : "");
}

async function carregarLista() {
  est.lista = await api("/api/cifras");
  desenharLista();
}
function desenharLista() {
  const q = $("#busca").value.toLowerCase();
  const ul = $("#lista"); ul.replaceChildren();
  for (const it of est.lista) {
    if (q && !`${it.titulo} ${it.artista}`.toLowerCase().includes(q)) continue;
    const li = el("li", "item" + (it.nome === est.nome ? " ativo" : ""));
    const texto = el("div", "item-texto");
    texto.append(el("div", "item-titulo", it.titulo || it.nome), el("div", "item-meta", detalheDe(it)));
    const lixeira = el("button", "item-excluir");
    lixeira.type = "button";
    lixeira.title = "Excluir da lista";
    lixeira.ariaLabel = `Excluir ${it.titulo || it.nome}`;
    lixeira.innerHTML = LIXEIRA;
    li.append(texto, lixeira);
    li.addEventListener("click", () => abrir(it.nome).catch((e) => status(textoDoErro(e), "erro")));
    lixeira.addEventListener("click", (ev) => { ev.stopPropagation(); pedirExclusao(it); });
    li.addEventListener("contextmenu", (ev) => { ev.preventDefault(); abrirMenu(it, ev.clientX, ev.clientY); });
    ul.append(li);
  }
  if (!ul.children.length) ul.append(el("li", "lista-vazia", est.lista.length ? "Nada encontrado." : "Nenhuma cifra ainda."));
}

// ---- menu do botão direito
let itemMenu = null, itemExcluir = null, excluindo = false, exportando = false, salvando = false;
function abrirMenu(item, x, y) {
  itemMenu = item;
  const m = $("#menuItem");
  m.hidden = false; // precisa aparecer antes de medir
  m.style.left = `${Math.min(x, window.innerWidth - m.offsetWidth - 4)}px`;
  m.style.top = `${Math.min(y, window.innerHeight - m.offsetHeight - 4)}px`;
}
function fecharMenu() { $("#menuItem").hidden = true; $("#menuTipo").hidden = true; }

// ---- excluir
function bloqueado(item) {
  if (exportando) return "Espere a exportação terminar para excluir.";
  if (salvando && item.nome === est.nome) return `"${item.titulo}" está sendo salva. Tente de novo em um instante.`;
  return null;
}
function pedirExclusao(item) {
  const motivo = bloqueado(item);
  if (motivo) { status(motivo, "aviso"); return; }
  itemExcluir = item;
  $("#excluirTexto").textContent = `Excluir "${item.titulo || item.nome}" da lista?`;
  $("#excluirMsg").textContent = "";
  $("#excluirArquivos").checked = false; // apagar arquivos é sempre escolha explícita
  explicarExclusao();
  $("#excluir").showModal();
  $("#excluirNao").focus();
}
function explicarExclusao() {
  const tudo = $("#excluirArquivos").checked;
  $("#excluirSim").textContent = tudo ? "Excluir tudo" : "Tirar da lista";
  $("#excluirExplica").textContent = tudo
    ? "A cifra, o PDF e o áudio desta música vão para a Lixeira."
    : "A música sai da lista, mas os arquivos continuam no disco.";
}
async function confirmarExclusao() {
  const item = itemExcluir;
  if (!item || excluindo) return;
  const tudo = $("#excluirArquivos").checked;
  excluindo = true;
  $("#excluirSim").disabled = $("#excluirArquivos").disabled = true;
  try {
    await api(`/api/cifras/${encodeURIComponent(item.nome)}?arquivos=${tudo}`, { method: "DELETE" });
  } catch (e) {
    $("#excluirMsg").textContent = textoDoErro(e); // a janela continua aberta
    return;
  } finally {
    excluindo = false;
    $("#excluirSim").disabled = $("#excluirArquivos").disabled = false;
  }
  $("#excluir").close();
  if (est.nome === item.nome) fecharCifra();
  await carregarLista().catch(() => {});
  const nome = item.titulo || item.nome;
  status(tudo ? `"${nome}" foi para a Lixeira.` : `"${nome}" saiu da lista. Os arquivos continuam no disco.`);
}
function fecharCifra() {
  const audio = $("#audio");
  audio.pause(); audio.removeAttribute("src"); audio.load();
  fecharConstrutor();
  est.nome = null; est.cifra = null; est.desfazer = []; est.sujo = false; est.linhaAtual = -1;
  $("#editor").hidden = true; $("#vazio").hidden = false;
}

// ---- exportar (PDF A4, com "Salvar como")
async function exportarItem(item, tipo = "pdf") {
  if (!item || exportando) return;
  const nome = item.titulo || item.nome;
  exportando = true;
  $("#exportar").disabled = true;
  status(`Exportando "${nome}"...`);
  try {
    if (tipo === "suji") {
      if (item.nome === est.nome && est.sujo) await salvar(true);
      const r = await api(`/api/exportar-suji/${encodeURIComponent(item.nome)}`, { method: "POST" });
      status(r.caminho ? `Salvo em ${r.caminho}` : "Exportação cancelada.");
      return;
    }
    let cifra;
    if (item.nome === est.nome) {
      if (est.sujo) await salvar(true);
      cifra = cifraDaTela();
    } else {
      cifra = cifraParaExportar(await api(`/api/cifras/${encodeURIComponent(item.nome)}`));
    }
    const capo = cifra.preferencias?.capo || 0;
    const r = await api(`/api/exportar/${encodeURIComponent(item.nome)}`, { method: "POST", body: JSON.stringify({ capo, cifra }) });
    status(r.caminho ? `Salvo em ${r.caminho}` : "Exportação cancelada.");
  } catch (e) {
    status(textoDoErro(e), "erro");
  } finally {
    exportando = false;
    $("#exportar").disabled = false;
  }
}

const itemAberto = () => est.lista.find((i) => i.nome === est.nome) || { nome: est.nome, titulo: est.cifra?.metadados?.titulo };
$("#exportar").addEventListener("click", (ev) => {
  ev.stopPropagation();
  const m = $("#menuTipo");
  if (!m.hidden) { m.hidden = true; return; }
  const r = $("#exportar").getBoundingClientRect();
  m.hidden = false;
  m.style.left = `${Math.max(4, Math.min(r.right - m.offsetWidth, window.innerWidth - m.offsetWidth - 4))}px`;
  m.style.top = `${Math.min(r.bottom + 4, window.innerHeight - m.offsetHeight - 4)}px`;
});
$("#tipoPdf").addEventListener("click", () => { fecharMenu(); exportarItem(itemAberto(), "pdf"); });
$("#tipoSuji").addEventListener("click", () => { fecharMenu(); exportarItem(itemAberto(), "suji"); });
$("#menuExportar").addEventListener("click", () => { fecharMenu(); exportarItem(itemMenu, "pdf"); });
$("#menuExportarSuji").addEventListener("click", () => { fecharMenu(); exportarItem(itemMenu, "suji"); });

// ---- configurações (pasta das cifras)
let pastaAtual = "", pastaPadrao = "";
$("#btn-config").addEventListener("click", async () => {
  try {
    const c = await api("/api/config");
    pastaAtual = c.pasta_cifras; pastaPadrao = c.padrao;
    $("#configPasta").value = c.pasta_cifras;
    $("#configPadrao").textContent = c.padrao;
    $("#configMover").checked = true;
    $("#configMsg").textContent = "";
    $("#configEscolher").hidden = !c.tem_janela;
    $("#config").showModal();
  } catch (e) { status(textoDoErro(e), "erro"); }
});
$("#configEscolher").addEventListener("click", async () => {
  try {
    const r = await api("/api/config/escolher-pasta", { method: "POST" });
    if (r.pasta) $("#configPasta").value = r.pasta;
  } catch (e) { $("#configMsg").textContent = textoDoErro(e); }
});
$("#configUsarPadrao").addEventListener("click", (ev) => { ev.preventDefault(); $("#configPasta").value = pastaPadrao; });
$("#configCancelar").addEventListener("click", () => $("#config").close());
$("#configSalvar").addEventListener("click", async () => {
  const nova = $("#configPasta").value.trim();
  if (!nova || nova === pastaAtual) { $("#config").close(); return; }
  $("#configSalvar").disabled = true;
  try {
    if (est.sujo) await salvar(true);
    const r = await api("/api/config", { method: "POST", body: JSON.stringify({ pasta_cifras: nova, mover: $("#configMover").checked }) });
    $("#config").close();
    const aberta = est.nome;
    fecharCifra();
    await carregarLista();
    if (aberta && est.lista.some((i) => i.nome === aberta)) await abrir(aberta);
    let msg = `Pasta das cifras: ${r.pasta}.`;
    if (r.movidos) msg += ` ${r.movidos} arquivo(s) levado(s) para lá.`;
    if (r.ficaram) msg += ` ${r.ficaram} ficaram na pasta antiga porque já existia um com o mesmo nome.`;
    status(msg);
  } catch (e) {
    $("#configMsg").textContent = textoDoErro(e);
  } finally { $("#configSalvar").disabled = false; }
});

// ---- abrir .suji (botão, ou dois cliques no arquivo com o Sūji aberto/fechado)
async function abrirImportada(nome) {
  await carregarLista();
  await abrir(nome);
  status(`"${est.cifra?.metadados?.titulo || nome}" foi aberta e já está em Minhas músicas.`);
}
$("#btn-abrir-suji").addEventListener("click", async () => {
  try {
    const r = await fetch("/api/abrir-suji", { method: "POST" });
    if (r.status === 501) return $("#arq-suji").click(); // modo navegador: escolhe pelo navegador
    const d = await r.json();
    if (!r.ok) throw new Error(d.detail || r.statusText);
    if (d.nome) await abrirImportada(d.nome);
  } catch (e) { status(textoDoErro(e), "erro"); }
});
$("#arq-suji").addEventListener("change", async () => {
  const f = $("#arq-suji").files[0];
  $("#arq-suji").value = "";
  if (!f) return;
  const fd = new FormData(); fd.append("arquivo", f);
  try {
    const r = await fetch("/api/importar-suji", { method: "POST", body: fd });
    const d = await r.json();
    if (!r.ok) throw new Error(d.detail || r.statusText);
    await abrirImportada(d.nome);
  } catch (e) { status(textoDoErro(e), "erro"); }
});
async function verPendentes() {
  try {
    for (const p of await api("/api/pendentes")) {
      if (p.erro) status(p.erro, "erro");
      else if (p.nome) await abrirImportada(p.nome);
    }
  } catch { /* servidor ocupado: tenta de novo */ }
  setTimeout(verPendentes, 1500);
}
setTimeout(verPendentes, 1200);
$("#menuExcluir").addEventListener("click", () => { fecharMenu(); if (itemMenu) pedirExclusao(itemMenu); });
$("#excluirNao").addEventListener("click", () => $("#excluir").close());
$("#excluirArquivos").addEventListener("change", explicarExclusao);
$("#excluirSim").addEventListener("click", () => confirmarExclusao());
$("#excluir").addEventListener("cancel", (ev) => { if (excluindo) ev.preventDefault(); }); // enquanto exclui, Esc não fecha
document.addEventListener("pointerdown", (ev) => {
  if (!$("#menuItem").contains(ev.target) && !$("#menuTipo").contains(ev.target) && ev.target !== $("#exportar")) fecharMenu();
});
window.addEventListener("keydown", (ev) => { if (ev.key === "Escape") fecharMenu(); });
window.addEventListener("blur", fecharMenu);

async function abrir(nome) {
  if (est.sujo && est.nome) await salvar(true);
  est.cifra = await api(`/api/cifras/${encodeURIComponent(nome)}`);
  est.nome = nome; est.desfazer = []; est.linhaAtual = -1;
  $("#vazio").hidden = true; $("#editor").hidden = false;
  if (window.innerHeight < 800) $("#ficha").open = false; // tela baixa (ex.: 1366x768): mais espaço para a cifra
  preencherFicha();
  medirCaractere();
  desenhar();
  marcarSujo(false);
  desenharLista();
  carregarAudio();
}

// ------------------------------------------------------------------ ficha da música
$("#ficha").addEventListener("toggle", () => { $("#ficha .dica").textContent = $("#ficha").open ? "clique para recolher" : "clique para abrir"; });
const CAMPOS = { titulo: "#m-titulo", artista: "#m-artista", tom: "#m-tom", bpm: "#m-bpm", notas: "#m-notas" };
function preencherFicha() {
  const m = est.cifra.metadados;
  for (const [k, s] of Object.entries(CAMPOS)) $(s).value = m[k] ?? "";
  document.querySelectorAll(".selo").forEach((s) => (s.hidden = !(m.auto || []).includes(s.dataset.campo)));
  $("#m-origem").textContent = m.origem ? `Origem: ${m.origem}` : "";
  $("#ficha-resumo").textContent = [m.titulo, m.artista].filter(Boolean).join(" — ") || "Dados da música";
  $("#titulo").textContent = m.titulo || est.nome;
  $("#meta").textContent = [m.artista, m.tom && `Tom ${m.tom}`, m.bpm && `${m.bpm} BPM`].filter(Boolean).join(" · ");
  const p = prefs();
  $("#t-valor").textContent = p.transposicao > 0 ? `+${p.transposicao}` : p.transposicao;
  $("#tom-tela").textContent = m.tom && p.transposicao ? `→ ${tomNaTela()}` : "";
  $("#capo").value = p.capo;
}
for (const [k, s] of Object.entries(CAMPOS)) {
  $(s).addEventListener("change", () => {
    lembrar();
    const m = est.cifra.metadados;
    m[k] = k === "bpm" ? (parseFloat($(s).value) || null) : $(s).value;
    m.auto = (m.auto || []).filter((c) => c !== k);   // editado à mão: sai o selo "auto"
    preencherFicha();
  });
}

// ------------------------------------------------------------------ desenho da cifra
function desenhar() {
  est.ordem = null; est.tocandoChave = null; // tempos ou acordes podem ter mudado
  const folha = $("#folha");
  folha.innerHTML = "";
  folha.classList.toggle("sem-duvidas", !$("#mostrar-duvidas").checked);
  const possiveis = est.cifra.possivel_letra || [];
  if (possiveis.length) {
    const box = el("div", "possiveis");
    box.append(el("div", "rot", "O motor ouviu algo, mas não teve certeza. É letra?"));
    possiveis.forEach((p, k) => {
      const item = el("div", "item");
      item.append(el("span", "", `${fmtTempo(p.inicio)}  “${p.texto}”`));
      const ouvir = el("button", "", "▶"); ouvir.title = "Ouvir o trecho"; ouvir.onclick = () => tocarDe(p.inicio - 1);
      const sim = el("button", "", "Inserir na letra");
      sim.onclick = () => {
        lembrar();
        const ls = est.cifra.linhas;
        const i = ls.findIndex((l) => l.tipo === "letra" && l.inicio > p.inicio);
        // Se cair logo antes de uma linha, junta no começo dela; senão vira uma linha nova.
        if (i >= 0 && ls[i].inicio - p.fim < 2) {
          const extra = p.texto.trim() + " ";
          ls[i].texto = extra + ls[i].texto;
          ls[i].inicio = p.inicio;
          ls[i].acordes.forEach((a) => (a.pos += extra.length));
        } else {
          ls.splice(i < 0 ? ls.length : i, 0, { tipo: "letra", texto: p.texto.trim(), inicio: p.inicio, fim: p.fim, acordes: [], secao: "" });
        }
        possiveis.splice(k, 1);
        desenhar();
      };
      const nao = el("button", "", "Não é letra");
      nao.onclick = () => { lembrar(); possiveis.splice(k, 1); desenhar(); };
      item.append(ouvir, sim, nao);
      box.append(item);
    });
    folha.append(box);
  }
  est.cifra.linhas.forEach((ln, i) => folha.append(desenharLinha(ln, i)));
  marcarGrafia();
}

function desenharLinha(ln, i) {
  const div = el("div", `linha ${ln.tipo}`);
  div.dataset.i = i;
  // Clicar na linha a seleciona (para "Repetir linha"); o loop passa a ser dela.
  div.addEventListener("click", (e) => {
    if (e.target.closest(".acorde, button, input, [contenteditable='true'], .fila-acordes")) return;
    document.querySelector(".linha.atual")?.classList.remove("atual");
    div.classList.add("atual");
    est.linhaAtual = i;
    if (est.loop) { est.faixaLoop = faixaDaLinha(i); tocarDe(est.faixaLoop[0]); desenharOnda(); }
  });
  if (i === est.linhaAtual) div.classList.add("atual");

  // Rótulo de seção (clicar para editar).
  const sec = el("div", "secao" + (ln.secao ? "" : " vazia"), ln.secao ? `[${ln.secao}]` : "+ seção");
  sec.onclick = (e) => { e.stopPropagation(); abrirSecao(sec, ln); };
  div.append(sec);

  const fila = el("div", "fila-acordes");
  if (ln.tipo === "instrumental") {
    ln.acordes.forEach((ac, k) => fila.append(spanAcorde(ln, k, null)));
    const mais = el("button", "", "＋");
    mais.title = "Adicionar acorde";
    mais.onclick = () => abrirConstrutor(mais, null, (nome, t) => {
      lembrar();
      const ac = { ...comoGuardar(nome), pos: 0, inicio: ln.fim, fim: ln.fim, confianca: 1, alternativa: "" };
      ln.acordes.push(ac);
      if (t !== null) sincronizar(ln, ac, t);
      desenhar();
    });
    fila.append(mais);
    div.append(fila);
  } else {
    // Colunas de exibição: se dois acordes colidem, o seguinte é empurrado para a direita.
    let fimAnterior = -1;
    ln.acordes.sort((a, b) => a.pos - b.pos);
    ln.acordes.forEach((ac, k) => {
      const nome = exibir(ac.nome, ac.grafia);
      const col = Math.max(ac.pos, fimAnterior + 1);
      fimAnterior = col + nome.length;
      fila.append(spanAcorde(ln, k, col));
    });
    fila.addEventListener("click", (ev) => {
      if (ev.target !== fila) return;
      const col = Math.max(0, Math.round((ev.clientX - fila.getBoundingClientRect().left) / est.chW));
      const anterior = [...ln.acordes].reverse().find((a) => a.pos <= col);
      abrirConstrutor(ev, anterior ? exibir(anterior.nome, anterior.grafia) : (est.cifra.metadados.tom || "C"), (nome, t) => {
        lembrar();
        const ac = { ...comoGuardar(nome), pos: col, inicio: ln.inicio, fim: ln.fim, confianca: 1, alternativa: "" };
        ln.acordes.push(ac);
        if (t !== null) sincronizar(ln, ac, t);
        desenhar();
      }, null, true);
    });
    const letra = el("div", "fila-letra", ln.texto || " ");
    letra.ondblclick = () => editarLetra(letra, ln);
    div.append(fila, letra);
  }

  const acoes = el("div", "acoes-linha");
  const b = (icone, tit, fn) => {
    const x = el("button", "");
    x.innerHTML = ICONES[icone]; x.title = tit; x.setAttribute("aria-label", tit);
    x.onclick = (e) => { e.stopPropagation(); fn(x); }; acoes.append(x);
  };
  if (ln.inicio !== undefined && temAudio()) b("tocar", "Tocar a partir daqui", () => tocarDe(ln.inicio - 0.3));
  b("secao", ln.secao ? "Mudar a seção (Refrão, Verso…)" : "Marcar seção (Refrão, Verso…)", (x) => abrirSecao(x, ln));
  if (ln.tipo !== "instrumental") b("editar", "Editar a letra", () => editarLetra(div.querySelector(".fila-letra"), ln));
  b("inserir", "Inserir linha abaixo", () => {
    lembrar();
    est.cifra.linhas.splice(i + 1, 0, { tipo: "letra", texto: "", inicio: ln.fim, fim: ln.fim, acordes: [], secao: "" });
    desenhar();
    editarLetra(document.querySelector(`.linha[data-i="${i + 1}"] .fila-letra`), est.cifra.linhas[i + 1]);
  });
  b("apagar", "Apagar esta linha", () => { lembrar(); est.cifra.linhas.splice(i, 1); desenhar(); });
  div.append(acoes);
  return div;
}

function spanAcorde(ln, k, col) {
  const ac = ln.acordes[k];
  const nome = exibir(ac.nome, ac.grafia);
  const s = el("span", "acorde" + ((ac.confianca ?? 1) < 0.5 ? " duvida" : ""), nome);
  if (ac.alternativa && (ac.confianca ?? 1) < 0.5) {
    const sug = el("span", "sug", `ou ${exibir(ac.alternativa)}?`);
    s.append(sug);
  }
  if (col !== null) s.style.left = `${col * est.chW}px`;
  s.dataset.l = est.cifra.linhas.indexOf(ln); s.dataset.k = k;
  s.addEventListener("mouseenter", () => { est.mouseNoAcorde = true; mostrarAcorde(nome); });
  s.addEventListener("mouseleave", () => { est.mouseNoAcorde = false; est.tocandoChave = null; });

  // Arrastar (muda a sílaba) ou clicar (abre o construtor).
  s.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const x0 = ev.clientX, pos0 = ac.pos;
    let arrastou = false;
    const mover = (e) => {
      const dx = e.clientX - x0;
      if (!arrastou && Math.abs(dx) < 4) return;
      if (col === null) return;   // instrumental: sem arrastar
      arrastou = true;
      s.classList.add("arrastando");
      const limite = Math.max((ln.texto || "").length, 1);
      const novo = Math.min(Math.max(0, Math.round(pos0 + dx / est.chW)), limite);
      s.style.left = `${novo * est.chW}px`;
      s.dataset.novo = novo;
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      if (arrastou) {
        lembrar();
        ac.pos = +s.dataset.novo;
        desenhar();
      } else {
        abrirConstrutor(s, nome, (novo, t) => {
          lembrar();
          if (novo === null) ln.acordes.splice(k, 1);
          else {
            Object.assign(ac, { ...comoGuardar(novo), confianca: 1, alternativa: "" });
            if (t !== null) sincronizar(ln, ac, t);
          }
          desenhar();
        }, ac.alternativa ? exibir(ac.alternativa) : null);
      }
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  });
  return s;
}

function editarLetra(div, ln) {
  if (!div) return;
  div.contentEditable = "true";
  div.focus();
  document.getSelection().selectAllChildren(div);
  const fim = () => {
    div.contentEditable = "false";
    const novo = div.textContent.replace(/\s+/g, " ").trim();
    if (novo !== ln.texto) {
      lembrar();
      ln.texto = novo;
      ln.acordes.forEach((a) => (a.pos = Math.min(a.pos, novo.length)));
      desenhar();
    }
  };
  div.onblur = fim;
  div.onkeydown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); div.blur(); }
    if (e.key === "Escape") { div.textContent = ln.texto; div.blur(); }
  };
}

// Seção da linha (Refrão, Verso…): janelinha com opções prontas; o texto continua editável ("Verso 1").
const popSecao = el("div", "pop-secao"); popSecao.hidden = true;
popSecao.innerHTML = `<div class="pop-titulo">Seção desta linha</div><div class="chips"></div>
  <input type="text" maxlength="40" placeholder="Ex.: Verso 1" aria-label="Nome da seção">
  <div class="pop-botoes"><button type="button" class="discreto pop-remover">Tirar seção</button>
  <span></span><button type="button" class="pop-cancelar">Cancelar</button><button type="button" class="primario pop-ok">OK</button></div>`;
document.body.append(popSecao);
let linhaSecao = null;
const inpSecao = popSecao.querySelector("input");
SECOES.forEach((nome) => {
  const c = el("button", "chip", nome); c.type = "button";
  // Clicar escolhe e deixa o cursor no fim, para completar ("Verso" -> "Verso 1"); duplo clique já aplica.
  c.onclick = () => { inpSecao.value = nome; inpSecao.focus(); inpSecao.setSelectionRange(nome.length, nome.length); marcarChip(); };
  c.ondblclick = () => { inpSecao.value = nome; aplicarSecao(); };
  popSecao.querySelector(".chips").append(c);
});
function marcarChip() {
  const v = inpSecao.value.trim().toLowerCase();
  popSecao.querySelectorAll(".chip").forEach((c) => c.classList.toggle("ligado", !!v && v.startsWith(c.textContent.toLowerCase())));
}
function abrirSecao(alvo, ln) {
  linhaSecao = ln;
  inpSecao.value = ln.secao || "";
  popSecao.querySelector(".pop-remover").hidden = !ln.secao;
  marcarChip();
  popSecao.hidden = false;
  const r = alvo.getBoundingClientRect(), w = popSecao.offsetWidth, h = popSecao.offsetHeight;
  popSecao.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
  popSecao.style.top = `${r.bottom + h + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)}px`;
  inpSecao.focus(); inpSecao.select();
}
function fecharSecao() { popSecao.hidden = true; linhaSecao = null; }
function aplicarSecao(valor = inpSecao.value.trim()) {
  const ln = linhaSecao; fecharSecao();
  if (ln && valor !== (ln.secao || "")) { lembrar(); ln.secao = valor; }
  desenhar();
}
inpSecao.oninput = marcarChip;
inpSecao.onkeydown = (e) => {
  if (e.key === "Enter") { e.preventDefault(); aplicarSecao(); }
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fecharSecao(); }
};
popSecao.querySelector(".pop-ok").onclick = () => aplicarSecao();
popSecao.querySelector(".pop-cancelar").onclick = fecharSecao;
popSecao.querySelector(".pop-remover").onclick = () => aplicarSecao("");
document.addEventListener("mousedown", (e) => { if (!popSecao.hidden && !popSecao.contains(e.target)) fecharSecao(); });

function mostrarAcorde(nome, proximo = null, tocando = false) {
  const ac = A.ler(nome);
  const box = $("#acorde-hover");
  $("#painel-acorde h3").textContent = tocando ? "Tocando agora" : "Acorde";
  if (!ac) { box.textContent = nome; return; }
  box.className = "";
  box.innerHTML = `<div class="nome-grande">${nome}</div>${A.svgViolao(A.desenhoViolao(ac))}${A.svgTeclado(ac)}`;
  const pa = proximo && A.ler(proximo);
  if (pa) {
    const div = el("div", "proximo");
    div.append(el("div", "rot", "Depois"));
    const corpo = el("div", "proximo-corpo");
    corpo.append(el("div", "nome-medio", proximo));
    const des = el("div", "proximo-violao"); des.innerHTML = A.svgViolao(A.desenhoViolao(pa), 0.7);
    corpo.append(des);
    div.append(corpo);
    box.append(div);
  }
}

// Acompanha o áudio: mostra o acorde que está tocando e destaca ele na cifra.
function acordesEmOrdem() {
  const lista = [];
  est.cifra.linhas.forEach((ln, l) => (ln.acordes || []).forEach((a, k) => { if (a.inicio !== undefined) lista.push({ l, k, a }); }));
  return lista.sort((x, y) => x.a.inicio - y.a.inicio);
}
function seguirAcorde(t) {
  if (!est.ordem || est.ordemDe !== est.cifra) { est.ordem = acordesEmOrdem(); est.ordemDe = est.cifra; }
  const ordem = est.ordem;
  let i = -1;
  for (let j = 0; j < ordem.length && ordem[j].a.inicio <= t + 0.05; j++) i = j;
  const chave = i < 0 ? null : `${ordem[i].l}:${ordem[i].k}`;
  if (chave === est.tocandoChave) return;
  est.tocandoChave = chave;
  document.querySelector(".acorde.tocando")?.classList.remove("tocando");
  if (i < 0) return;
  document.querySelector(`.acorde[data-l="${ordem[i].l}"][data-k="${ordem[i].k}"]`)?.classList.add("tocando");
  if (!est.mouseNoAcorde) mostrarAcorde(exibir(ordem[i].a.nome, ordem[i].a.grafia), null, true);
}

// Dá ao acorde o tempo do áudio (onde o player está, tocando ou pausado), para ele
// acender no "Tocando agora" e no Sūji Player na hora certa.
function sincronizar(ln, ac, t) {
  const outros = acordesEmOrdem().map((x) => x.a).filter((a) => a !== ac);
  const prox = outros.find((a) => a.inicio > t + 0.01);
  ac.inicio = t;
  ac.fim = prox ? prox.inicio : Math.max(t + 0.5, audio.duration || ln.fim || t);
  // O acorde que tocava antes passa a terminar aqui.
  outros.forEach((a) => { if (a.inicio < t && (a.fim ?? Infinity) > t) a.fim = t; });
  // A linha passa a cobrir esse tempo; linha nova (sem duração) começa no acorde.
  const semDuracao = ln.inicio === undefined || ln.fim === undefined || ln.fim - ln.inicio < 0.3;
  const outrosDaLinha = ln.acordes.filter((a) => a !== ac && a.inicio !== undefined && a.inicio !== ln.inicio);
  if (semDuracao && !outrosDaLinha.length) { ln.inicio = t; ln.fim = Math.max(t, ac.fim); }
  else { ln.inicio = Math.min(ln.inicio ?? t, t); ln.fim = Math.max(ln.fim ?? t, t); }
  est.ordem = null;
}

// ------------------------------------------------------------------ construtor em cascata
const C = { ac: null, cb: null, t: null };
function abrirConstrutor(alvo, nome, cb, sugestao = null, novo = false) {
  const ac = A.ler(nome || "C") || A.ler("C");
  C.ac = { raiz: ac.raiz, tipo: ac.tipo, ext: [...ac.ext], baixo: ac.baixo };
  C.cb = cb;
  // Tempo do player no momento em que o construtor abre (ex.: pausado na palavra "senhor").
  C.t = temAudio() ? audio.currentTime : null;
  $("#c-sinc-rot").hidden = C.t === null;
  $("#c-sinc").checked = C.t !== null && novo;
  if (C.t !== null) $("#c-sinc-t").textContent = fmtTempo(C.t);
  // Acorde que já tem # ou b abre do jeito que está escrito; os outros seguem a cifra.
  $("#c-bemol").checked = A.acidentes(nome) ? ac.bemol : bemolDoTom();
  $("#c-remover").hidden = novo || nome === null;
  const sug = $("#c-sugestao"); sug.innerHTML = "";
  if (sugestao) {
    const b = el("button", "", `Sugestão do motor: ${sugestao}`);
    b.onclick = () => { const s = A.ler(sugestao); C.ac = { raiz: s.raiz, tipo: s.tipo, ext: [...s.ext], baixo: s.baixo }; desenharConstrutor(); };
    sug.append(b);
  }
  const box = $("#construtor");
  box.hidden = false;
  desenharConstrutor();
  // Posiciona perto do acorde, sem sair da tela.
  const r = alvo.getBoundingClientRect ? alvo.getBoundingClientRect() : { left: alvo.clientX, bottom: alvo.clientY, top: alvo.clientY };
  const bw = box.offsetWidth, bh = box.offsetHeight;
  let x = Math.min(Math.max(8, r.left - 40), innerWidth - bw - 8);
  let y = r.bottom + 8;
  if (y + bh > innerHeight - 8) y = Math.max(8, r.top - bh - 8);
  box.style.left = `${x}px`; box.style.top = `${y}px`;
}
function desenharConstrutor() {
  const ac = C.ac, bemol = $("#c-bemol").checked;
  const nome = A.escrever(ac, bemol);
  $("#c-nome").textContent = nome;
  const notasAc = A.notasDoAcorde(ac);
  const grade = (id, sel, fn, marcarFora, comNenhum) => {
    const g = $(id); g.innerHTML = "";
    if (comNenhum) {
      const b = el("button", sel === null ? "sel" : "", "—"); b.title = "Sem baixo diferente"; b.onclick = () => fn(null); g.append(b);
    }
    for (let i = 0; i < 12; i++) {
      const b = el("button", (sel === i ? "sel" : "") + (marcarFora && !notasAc.includes(i) ? " fora" : ""), A.nomeNota(i, bemol));
      b.onclick = () => fn(i);
      g.append(b);
    }
  };
  grade("#c-notas", ac.raiz, (i) => { ac.raiz = i; if (ac.baixo !== null && !A.notasDoAcorde(ac).includes(ac.baixo)) ac.baixo = null; desenharConstrutor(); });
  const tipos = $("#c-tipos"); tipos.innerHTML = "";
  for (const t of A.TIPOS) {
    const b = el("button", ac.tipo === t.id ? "sel" : "");
    b.append(el("span", "", t.rotulo), el("code", "", A.nomeNota(ac.raiz, bemol) + t.sufixo));
    b.onclick = () => { ac.tipo = t.id; desenharConstrutor(); };
    tipos.append(b);
  }
  const ext = $("#c-ext"); ext.innerHTML = "";
  for (const e of A.EXTENSOES) {
    const b = el("button", ac.ext.includes(e.id) ? "sel" : "", e.id);
    b.onclick = () => { ac.ext = ac.ext.includes(e.id) ? ac.ext.filter((x) => x !== e.id) : [...ac.ext, e.id]; desenharConstrutor(); };
    ext.append(b);
  }
  grade("#c-baixo", ac.baixo === ac.raiz ? null : ac.baixo, (i) => { ac.baixo = i === ac.raiz ? null : i; desenharConstrutor(); }, true, true);
  $("#c-violao").innerHTML = A.svgViolao(A.desenhoViolao(ac), 1.25);
  $("#c-teclado").innerHTML = A.svgTeclado(ac);
}
function fecharConstrutor() {
  if (previa) { clearTimeout(previa); previa = null; if (!$("#construtor").hidden) audio.pause(); }
  $("#construtor").hidden = true; C.cb = null;
}
$("#c-bemol").onchange = desenharConstrutor;
$("#c-ouvir").onclick = () => A.tocarAcorde(C.ac);
$("#c-fechar").onclick = fecharConstrutor;
// Ajuste fino do tempo do acorde: 1 s por clique (segurando repete) e "ouvir daqui".
let previa = null;
function ouvirDaqui() {
  if (C.t === null) return;
  clearTimeout(previa);
  audio.currentTime = C.t; audio.play();
  previa = setTimeout(() => { audio.pause(); audio.currentTime = C.t ?? audio.currentTime; }, 1800);
}
function ajustarSinc(passo) {
  if (C.t === null) return;
  C.t = Math.min(Math.max(0, C.t + passo), audio.duration || C.t);
  $("#c-sinc").checked = true;
  $("#c-sinc-t").textContent = fmtTempo(C.t);
  clearTimeout(previa); audio.pause(); audio.currentTime = C.t;
  previa = setTimeout(ouvirDaqui, 450); // ouve o trecho quando você para de ajustar
}
[["#c-sinc-menos", -1], ["#c-sinc-mais", 1]].forEach(([id, passo]) => {
  let repetir = null;
  const parar = () => { clearInterval(repetir); clearTimeout(repetir); repetir = null; };
  $(id).addEventListener("pointerdown", (e) => {
    e.preventDefault(); ajustarSinc(passo);
    repetir = setTimeout(() => (repetir = setInterval(() => ajustarSinc(passo), 300)), 500);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => $(id).addEventListener(ev, parar));
  $(id).addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); ajustarSinc(passo); } });
});
$("#c-sinc-ouvir").onclick = ouvirDaqui;
$("#c-ok").onclick = () => {
  const cb = C.cb, nome = A.escrever(C.ac, $("#c-bemol").checked);
  const t = C.t !== null && $("#c-sinc").checked ? C.t : null;
  fecharConstrutor(); cb && cb(nome, t);
};
$("#c-remover").onclick = () => { const cb = C.cb; fecharConstrutor(); cb && cb(null, null); };
document.addEventListener("pointerdown", (e) => {
  const box = $("#construtor");
  if (!box.hidden && !box.contains(e.target) && !e.target.closest(".acorde, .fila-acordes, .instrumental button")) fecharConstrutor();
});

// ------------------------------------------------------------------ ferramentas
function mudarTransposicao(d) {
  lembrar();
  const p = prefs();
  p.transposicao = ((p.transposicao + d + 18) % 12) - 6;  // fica entre -6 e +5
  esquecerGrafias();
  preencherFicha(); desenhar();
  if (est.cifra.metadados.tom) aviso(`Tom na tela: ${tomNaTela()}`);
}
// Troca todos os acordes da cifra (e o tom) para sustenido ou para bemol de uma vez.
// Depois disso ainda dá para trocar um só, clicando nele.
function acidentesNaTela() {
  return est.cifra.linhas.flatMap((ln) => (ln.acordes || []).map((a) => A.acidentes(exibir(a.nome, a.grafia)))).join("");
}
function trocarTodos(grafia) {
  const bemol = grafia === "b", nomeGrafia = bemol ? "bemol (♭)" : "sustenido (♯)";
  const antes = acidentesNaTela();
  if (!antes) return aviso("Esta cifra não tem acordes com sustenido nem bemol.");
  if (!antes.includes(bemol ? "#" : "b")) return aviso(`Os acordes já estão todos em ${nomeGrafia}.`);
  lembrar();
  prefs().grafia = grafia;
  const m = est.cifra.metadados;
  if (m.tom) m.tom = A.trocarGrafia(m.tom, bemol);
  for (const ln of est.cifra.linhas) for (const a of ln.acordes || []) {
    a.nome = A.trocarGrafia(a.nome, bemol);
    if (a.alternativa) a.alternativa = A.trocarGrafia(a.alternativa, bemol);
  }
  esquecerGrafias();
  preencherFicha(); desenhar();
  aviso(`Todos os acordes em ${nomeGrafia}. Para voltar: Desfazer (Ctrl+Z).`);
}
function marcarGrafia() {
  const ac = acidentesNaTela();
  for (const [id, este, outro] of [["#g-sust", "#", "b"], ["#g-bemol", "b", "#"]]) {
    const ligado = ac.includes(este) && !ac.includes(outro);
    $(id).classList.toggle("ligado", ligado);
    $(id).setAttribute("aria-pressed", ligado);
  }
}
$("#g-sust").onclick = () => trocarTodos("#");
$("#g-bemol").onclick = () => trocarTodos("b");
$("#t-menos").onclick = () => mudarTransposicao(-1);
$("#t-mais").onclick = () => mudarTransposicao(1);
for (let i = 0; i <= 9; i++) { const o = el("option", "", i ? `${i}ª casa` : "Sem capo"); o.value = i; $("#capo").append(o); }
$("#capo").onchange = () => { lembrar(); prefs().capo = +$("#capo").value; esquecerGrafias(); desenhar(); };
$("#simplificar").onchange = desenhar;
$("#mostrar-duvidas").onchange = desenhar;
$("#btn-desfazer").onclick = desfazer;

async function salvar(silencioso = false) {
  if (!est.cifra) return;
  salvando = true;
  try { await api(`/api/cifras/${encodeURIComponent(est.nome)}`, { method: "PUT", body: JSON.stringify(est.cifra) }); }
  finally { salvando = false; }
  marcarSujo(false);
  if (!silencioso) aviso("Cifra salva ✓");
  carregarLista();
}
$("#btn-salvar").onclick = () => salvar();

// A versão que vai para o PDF é a da tela (com transposição, capotraste e simplificação).
function cifraDaTela() {
  const c = JSON.parse(JSON.stringify(est.cifra));
  const p = prefs();
  if (c.metadados.tom && p.transposicao) c.metadados.tom = tomNaTela();
  for (const ln of c.linhas) {
    let fimAnterior = -1;
    for (const a of ln.acordes) {
      a.nome = exibir(a.nome, a.grafia);
      if (ln.tipo !== "instrumental") { a.pos = Math.max(a.pos, fimAnterior + 1); fimAnterior = a.pos + a.nome.length; }
    }
  }
  return c;
}
// Mesma conversão para uma cifra que não está aberta (exportar pelo botão direito).
function cifraParaExportar(cifra) {
  const aberta = est.cifra;
  est.cifra = cifra;
  try { return cifraDaTela(); } finally { est.cifra = aberta; }
}
$("#btn-pasta").onclick = () => api("/api/abrir-pasta", { method: "POST" });
$("#busca").oninput = desenharLista;

// ------------------------------------------------------------------ áudio
const audio = $("#audio");
let picos = null;
function temAudio() { return !!audio.src && !audio.error && audio.duration > 0; }
async function carregarAudio() {
  picos = null; desenharOnda();
  audio.src = `/api/audio/${encodeURIComponent(est.nome)}`;
  try {
    const buf = await (await fetch(audio.src)).arrayBuffer();
    const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 2, 44100);
    const dec = await ctx.decodeAudioData(buf);
    const dados = dec.getChannelData(0), n = 600, passo = Math.floor(dados.length / n);
    picos = Array.from({ length: n }, (_, i) => {
      let m = 0;
      for (let j = i * passo; j < (i + 1) * passo; j += 16) m = Math.max(m, Math.abs(dados[j]));
      return m;
    });
    desenharOnda();
    desenhar();
  } catch { picos = null; desenharOnda("Sem áudio para esta cifra"); }
}
function desenharOnda(msg) {
  const c = $("#onda"), g = c.getContext("2d");
  const W = c.clientWidth * devicePixelRatio, H = c.clientHeight * devicePixelRatio;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  g.clearRect(0, 0, c.width, c.height);
  if (!picos) { g.fillStyle = "#777"; g.font = `${12 * devicePixelRatio}px sans-serif`; g.fillText(msg || "Carregando áudio…", 10, c.height / 2); return; }
  const prog = audio.duration ? audio.currentTime / audio.duration : 0;
  const w = c.width / picos.length;
  picos.forEach((p, i) => {
    const h = Math.max(1, p * c.height * 0.95);
    g.fillStyle = i / picos.length < prog ? "#FFB020" : "#555";
    g.fillRect(i * w, (c.height - h) / 2, Math.max(1, w - 0.5), h);
  });
  if (est.loop && est.faixaLoop && audio.duration) {
    const [a, b] = est.faixaLoop;
    g.fillStyle = "#2DD4BF33";
    g.fillRect((a / audio.duration) * c.width, 0, ((b - a) / audio.duration) * c.width, c.height);
  }
}
$("#onda").onclick = (e) => {
  if (!audio.duration) return;
  const r = e.target.getBoundingClientRect();
  audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
};
function tocarDe(t) { audio.currentTime = Math.max(0, t); audio.play(); }
$("#p-tocar").onclick = () => (audio.paused ? audio.play() : audio.pause());
// Voltar ao início / voltar e avançar alguns segundos (5 ou 10, escolhido no painel e lembrado).
function salto() { return parseFloat($("#p-salto").value) || 5; }
function pular(seg) {
  if (!audio.duration) return;
  audio.currentTime = Math.min(Math.max(0, audio.currentTime + seg), Math.max(0, audio.duration - 0.05));
  desenharOnda();
}
function irAoInicio() { if (audio.duration) { audio.currentTime = 0; desenharOnda(); } }
function rotularSalto() {
  const s = salto();
  $("#p-voltar").title = `Voltar ${s} s (←)`; $("#p-voltar").setAttribute("aria-label", `Voltar ${s} segundos`);
  $("#p-avancar").title = `Avançar ${s} s (→)`; $("#p-avancar").setAttribute("aria-label", `Avançar ${s} segundos`);
}
$("#p-inicio").onclick = irAoInicio;
$("#p-voltar").onclick = () => pular(-salto());
$("#p-avancar").onclick = () => pular(salto());
$("#p-salto").value = localStorage.getItem("suji.salto") || "5";
$("#p-salto").onchange = () => { localStorage.setItem("suji.salto", $("#p-salto").value); rotularSalto(); };
rotularSalto();
const ICONE_PLAY = $("#p-tocar").innerHTML;
const ICONE_PAUSA = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>';
audio.onplay = () => { document.body.classList.add("audio-tocando"); $("#p-tocar").innerHTML = ICONE_PAUSA; $("#p-tocar").setAttribute("aria-label", "Pausar"); };
audio.onpause = () => { document.body.classList.remove("audio-tocando"); $("#p-tocar").innerHTML = ICONE_PLAY; $("#p-tocar").setAttribute("aria-label", "Tocar"); };
// Volume próprio do Sūji (não mexe no volume do sistema); lembrado entre aberturas.
function aplicarVolume() {
  const v = parseInt($("#p-volume").value, 10);
  audio.volume = v / 100;
  audio.muted = est.mudo || v === 0;
  $("#p-volume-num").textContent = `${v}%`;
  const b = $("#p-mudo");
  b.classList.toggle("mudo", audio.muted);
  b.classList.toggle("baixo", !audio.muted && v < 50);
  b.title = audio.muted ? "Ligar o som (M)" : "Silenciar (M)";
  b.setAttribute("aria-label", audio.muted ? "Ligar o som" : "Silenciar");
}
function alternarMudo() {
  if (parseInt($("#p-volume").value, 10) === 0) { $("#p-volume").value = 50; est.mudo = false; }
  else est.mudo = !est.mudo;
  aplicarVolume();
}
est.mudo = false;
$("#p-volume").value = localStorage.getItem("suji.volume") ?? "100";
$("#p-volume").oninput = () => { est.mudo = false; localStorage.setItem("suji.volume", $("#p-volume").value); aplicarVolume(); };
$("#p-mudo").onclick = alternarMudo;
aplicarVolume();
audio.onloadedmetadata = () => ($("#tempo-total").textContent = fmtTempo(audio.duration));

function faixaDaLinha(i) {
  const ls = est.cifra.linhas, ln = ls[i];
  const prox = ls.slice(i + 1).find((x) => x.inicio !== undefined);
  return [Math.max(0, (ln.inicio ?? 0) - 0.4), Math.max(ln.fim ?? 0, prox ? prox.inicio - 0.1 : ln.fim ?? 0) + 0.2];
}
$("#p-loop").onclick = () => {
  est.loop = !est.loop;
  $("#p-loop").classList.toggle("ligado", est.loop);
  if (est.loop) {
    const i = est.linhaAtual >= 0 ? est.linhaAtual : 0;
    est.faixaLoop = faixaDaLinha(i);
    audio.playbackRate = parseFloat($("#p-vel").value);
    audio.preservesPitch = true;
    tocarDe(est.faixaLoop[0]);
    aviso(`Repetindo a linha a ${Math.round(audio.playbackRate * 100)}% da velocidade`);
  } else {
    audio.playbackRate = 1;
  }
  desenharOnda();
};
$("#p-vel").onchange = () => { if (est.loop) audio.playbackRate = parseFloat($("#p-vel").value); };

function aCadaQuadro() {
  if (est.cifra && audio.duration) {
    const t = audio.currentTime;
    if (est.loop && est.faixaLoop && t > est.faixaLoop[1]) audio.currentTime = est.faixaLoop[0];
    $("#tempo-atual").textContent = fmtTempo(t);
    const ls = est.cifra.linhas;
    let atual = -1;
    for (let i = 0; i < ls.length; i++) if (ls[i].inicio !== undefined && ls[i].inicio - 0.5 <= t) atual = i;
    if (atual !== est.linhaAtual && !est.loop) {
      document.querySelector(".linha.atual")?.classList.remove("atual");
      est.linhaAtual = atual;
      const d = document.querySelector(`.linha[data-i="${atual}"]`);
      if (d) {
        d.classList.add("atual");
        if ($("#p-seguir").checked && !audio.paused) d.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
    if (!audio.paused || est.tocandoChave) seguirAcorde(t);
    if (!audio.paused && performance.now() - (aCadaQuadro.ultima || 0) > 100) { aCadaQuadro.ultima = performance.now(); desenharOnda(); }
  }
  requestAnimationFrame(aCadaQuadro);
}
requestAnimationFrame(aCadaQuadro);

// ------------------------------------------------------------------ nova música
$("#btn-nova").onclick = () => { $("#modal-nova").hidden = false; $("#n-link").focus(); };
$("#n-cancelar").onclick = () => ($("#modal-nova").hidden = true);
$("#n-ok").onclick = async () => {
  let entrada = $("#n-link").value.trim();
  const arq = $("#n-arquivo").files[0];
  if (!entrada && !arq) return aviso("Cole um link ou escolha um arquivo de áudio");
  $("#modal-nova").hidden = true;
  $("#painel-trabalho").hidden = false;
  $("#tr-msg").textContent = "Enviando…";
  try {
    if (!entrada && arq) {
      const fd = new FormData(); fd.append("arquivo", arq);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      entrada = (await r.json()).caminho;
    }
    const t = await api("/api/transcrever", { method: "POST", body: JSON.stringify({ entrada, idioma: $("#n-idioma").value, modelo: $("#n-modelo").value }) });
    acompanhar(t.id);
  } catch (e) { $("#tr-msg").textContent = `Erro: ${e.message}`; }
  $("#n-link").value = ""; $("#n-arquivo").value = "";
};
let trabalhoAtual = null;
$("#tr-cancelar").onclick = async () => {
  if (!trabalhoAtual) return;
  await api(`/api/trabalhos/${trabalhoAtual}/cancelar`, { method: "POST" });
  $("#tr-msg").textContent = "Cancelando…";
};
async function acompanhar(id) {
  trabalhoAtual = id;
  $("#tr-cancelar").hidden = false;
  let t;
  try { t = await api(`/api/trabalhos/${id}`); }
  catch { return setTimeout(() => acompanhar(id), 2000); }
  const pct = t.porcentagem || 0;
  $("#tr-barra").style.width = `${pct}%`;
  $("#tr-pct").textContent = `${pct}%`;
  // Estimativa do tempo restante pelo ritmo até agora.
  let resto = "";
  if (pct >= 8 && pct < 100) resto = ` · faltam ~${Math.max(1, Math.round((t.decorrido * (100 - pct)) / pct / 60))} min`;
  $("#tr-tempo").textContent = `${fmtTempo(t.decorrido)}${resto}`;
  $("#tr-msg").textContent = t.mensagem;
  const nomes = ["Preparando o áudio (baixar/converter)", "Separando a voz dos instrumentos", "Detectando acordes, tom e BPM",
    "Transcrevendo a letra", "Encaixando os acordes nas sílabas"];
  const etapa = t.estado === "pronto" ? 6 : (t.etapa || 1);
  $("#tr-etapas").innerHTML = nomes.map((n, i) =>
    `<li class="${i + 1 < etapa ? "feita" : i + 1 === etapa ? "agora" : "depois"}">${n}</li>`).join("");
  if (t.estado === "pronto") {
    trabalhoAtual = null; $("#tr-cancelar").hidden = true;
    $("#tr-msg").textContent = "Pronto! Abrindo a cifra…";
    await carregarLista();
    await abrir(t.nome);
    $("#ficha").open = true;
    aviso("Cifra gerada! Confira os dados da música e os acordes marcados com dúvida.", 6000);
    setTimeout(() => ($("#painel-trabalho").hidden = true), 4000);
  } else if (t.estado === "erro") {
    trabalhoAtual = null; $("#tr-cancelar").hidden = true;
    $("#tr-msg").textContent = t.erro === "cancelado" ? "Cancelado." : `Não deu certo: ${t.erro}`;
    setTimeout(() => ($("#painel-trabalho").hidden = true), t.erro === "cancelado" ? 2500 : 20000);
  } else setTimeout(() => acompanhar(id), 1500);
}

// ------------------------------------------------------------------ teclado
document.addEventListener("keydown", (e) => {
  if ($("#excluir").open || $("#config").open || $("#sobre").open || $("#apoio").open) return; // as janelas cuidam das próprias teclas
  const digitando = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
  if (e.ctrlKey && e.key.toLowerCase() === "s") { e.preventDefault(); salvar(); }
  else if (e.ctrlKey && e.key.toLowerCase() === "z" && !digitando) { e.preventDefault(); desfazer(); }
  else if (e.key === "Escape") { fecharConstrutor(); $("#modal-nova").hidden = true; }
  else if (e.key === "Enter" && !$("#construtor").hidden && !digitando) $("#c-ok").click();
  else if (e.key === "Delete" && !$("#construtor").hidden && !digitando && !$("#c-remover").hidden) { e.preventDefault(); $("#c-remover").click(); }
  else if (e.code === "Space" && !digitando && est.cifra) { e.preventDefault(); $("#p-tocar").click(); }
  else if (!digitando && est.cifra && !e.ctrlKey && !e.altKey && !e.metaKey && $("#construtor").hidden) {
    if (e.key === "ArrowLeft") { e.preventDefault(); pular(-salto()); }
    else if (e.key === "ArrowRight") { e.preventDefault(); pular(salto()); }
    else if (e.key === "Home") { e.preventDefault(); irAoInicio(); }
    else if (e.key.toLowerCase() === "m") { e.preventDefault(); alternarMudo(); }
  }
});
window.addEventListener("resize", () => { if (est.cifra) { medirCaractere(); desenhar(); desenharOnda(); } });
window.addEventListener("beforeunload", () => { if (est.sujo) navigator.sendBeacon && salvar(true); });

// ------------------------------------------------------------------ sobre e apoio
montarApoio();
$("#btn-sobre").onclick = async () => {
  try { $("#sobreVersao").textContent = (await (await fetch("/api/info")).json()).versao; } catch {}
  $("#sobre").showModal();
};
$("#sobreFechar").onclick = () => $("#sobre").close();
$("#sobreSite").onclick = (e) => { e.preventDefault(); fetch("/api/abrir-site", { method: "POST" }); };
const abrirApoio = () => { $("#sobre").close(); $("#apoio").showModal(); };
$("#btn-apoie").onclick = abrirApoio;
$("#sobreApoie").onclick = abrirApoio;
$("#apoioFechar").onclick = () => $("#apoio").close();

// ------------------------------------------------------------------ início
setTimeout(() => $("#splash").classList.add("saindo"), 2200);
setTimeout(() => $("#splash").remove(), 3000);
carregarLista().catch((e) => aviso(`Erro ao carregar as cifras: ${e.message}`));
