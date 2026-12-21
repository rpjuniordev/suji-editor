// Teoria de acordes do Sūji: ler/escrever nomes na notação brasileira, transpor,
// montar o desenho no violão e no teclado.

export const NOTAS_SUST = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const NOTAS_BEMOL = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const INDICE = {};
NOTAS_SUST.forEach((n, i) => (INDICE[n] = i));
NOTAS_BEMOL.forEach((n, i) => (INDICE[n] = i));
Object.assign(INDICE, { Cb: 11, Fb: 4, "E#": 5, "B#": 0 });

// Tipos do construtor (2º nível). sufixo = como aparece na cifra.
export const TIPOS = [
  { id: "maior", rotulo: "Maior", sufixo: "", int: [0, 4, 7] },
  { id: "m", rotulo: "Menor", sufixo: "m", int: [0, 3, 7] },
  { id: "7", rotulo: "Com 7ª (dominante)", sufixo: "7", int: [0, 4, 7, 10] },
  { id: "7M", rotulo: "Com 7ª maior", sufixo: "7M", int: [0, 4, 7, 11] },
  { id: "m7", rotulo: "Menor com 7ª", sufixo: "m7", int: [0, 3, 7, 10] },
  { id: "m7M", rotulo: "Menor com 7ª maior", sufixo: "m(7M)", int: [0, 3, 7, 11] },
  { id: "6", rotulo: "Com 6ª", sufixo: "6", int: [0, 4, 7, 9] },
  { id: "m6", rotulo: "Menor com 6ª", sufixo: "m6", int: [0, 3, 7, 9] },
  { id: "sus2", rotulo: "Suspenso 2ª", sufixo: "sus2", int: [0, 2, 7] },
  { id: "sus4", rotulo: "Suspenso 4ª", sufixo: "sus4", int: [0, 5, 7] },
  { id: "7sus4", rotulo: "7ª suspenso 4ª", sufixo: "7sus4", int: [0, 5, 7, 10] },
  { id: "dim", rotulo: "Diminuto", sufixo: "°", int: [0, 3, 6] },
  { id: "dim7", rotulo: "Diminuto com 7ª", sufixo: "°7", int: [0, 3, 6, 9] },
  { id: "m7b5", rotulo: "Meio-diminuto", sufixo: "m7(b5)", int: [0, 3, 6, 10] },
  { id: "aug", rotulo: "Aumentado", sufixo: "+", int: [0, 4, 8] },
];

// Extensões (3º nível): podem ser várias.
export const EXTENSOES = [
  { id: "9", int: 2 }, { id: "b9", int: 1 }, { id: "#9", int: 3 },
  { id: "11", int: 5 }, { id: "#11", int: 6 },
  { id: "13", int: 9 }, { id: "b13", int: 8 },
];

const SUFIXOS = [...TIPOS].sort((a, b) => b.sufixo.length - a.sufixo.length);
const APELIDOS = { "maj7": "7M", "M7": "7M", "min": "m", "dim": "°", "º": "°", "aug": "+", "m7b5": "m7(b5)", "ø": "m7(b5)", "sus": "sus4" };

export function usaBemol(nomeOuTom) {
  return /^(F|Bb|Eb|Ab|Db|Gb|Cb)(?!#)|^[A-G]b/.test(nomeOuTom || "") || /^(Dm|Gm|Cm|Fm|Bbm|Ebm)$/.test(nomeOuTom || "");
}

export function nomeNota(i, bemol) {
  return (bemol ? NOTAS_BEMOL : NOTAS_SUST)[((i % 12) + 12) % 12];
}

// "Am7(9)/G" -> {raiz: 9, tipo: "m7", ext: ["9"], baixo: 7}
export function ler(nome) {
  const m = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec((nome || "").trim());
  if (!m) return null;
  const raiz = INDICE[m[1]];
  let resto = m[2];
  const ext = [];
  const par = /\(([^)]*)\)$/.exec(resto);
  if (par && !/^(7M|b5)$/.test(par[1])) {
    par[1].split(/[\/,]/).forEach((e) => {
      e = e.trim().replace(/^add/, "");
      if (EXTENSOES.some((x) => x.id === e)) ext.push(e);
    });
    resto = resto.slice(0, par.index);
  }
  resto = APELIDOS[resto] ?? resto;
  // "C9" (sem parênteses) = C com 9ª adicionada; "C7(9)" = C7 + 9.
  if (/^(add)?9$/.test(resto)) { resto = ""; ext.push("9"); }
  if (/^m(add)?9$/.test(resto)) { resto = "m"; ext.push("9"); }
  const tipo = SUFIXOS.find((t) => t.sufixo === resto) || TIPOS[0];
  return { raiz, tipo: tipo.id, ext: [...new Set(ext)], baixo: m[3] ? INDICE[m[3]] : null, bemol: /b/.test(m[1]) || (m[3] || "").includes("b") };
}

export function escrever({ raiz, tipo, ext = [], baixo = null }, bemol = false) {
  const t = TIPOS.find((x) => x.id === tipo) || TIPOS[0];
  let nome = nomeNota(raiz, bemol) + t.sufixo;
  const ordem = EXTENSOES.map((e) => e.id);
  const exts = [...ext].sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b));
  if (exts.length) {
    if (t.sufixo === "" && exts.length === 1 && exts[0] === "9") nome += "9"; // C9 (forma comum no Brasil)
    else nome += "(" + exts.join("/") + ")";
  }
  if (baixo !== null && baixo !== undefined && baixo !== raiz) nome += "/" + nomeNota(baixo, bemol);
  return nome;
}

export function notasDoAcorde(ac) {
  const t = TIPOS.find((x) => x.id === ac.tipo) || TIPOS[0];
  const ints = [...t.int, ...ac.ext.map((e) => EXTENSOES.find((x) => x.id === e).int)];
  return [...new Set(ints.map((i) => (ac.raiz + i) % 12))];
}

export function transpor(nome, semitons, bemol) {
  const ac = ler(nome);
  if (!ac) return nome;
  ac.raiz = (ac.raiz + semitons + 120) % 12;
  if (ac.baixo !== null) ac.baixo = (ac.baixo + semitons + 120) % 12;
  return escrever(ac, bemol);
}

// Troca só a escrita do acidente, na nota e no baixo: "D/F#" <-> "D/Gb". O resto do nome fica
// como está ("Bbm7(b5)" -> "A#m7(b5)"), inclusive tipos que o construtor não conhece.
export function trocarGrafia(nome, bemol) {
  const m = /^([A-G][#b]?)(.*?)(\/[A-G][#b]?)?$/.exec((nome || "").trim());
  if (!m) return nome;
  const nota = (n) => (n[1] === (bemol ? "#" : "b") ? nomeNota(INDICE[n], bemol) : n);
  return nota(m[1]) + m[2] + (m[3] ? "/" + nota(m[3].slice(1)) : "");
}

// Acidentes escritos na nota e no baixo: "", "#", "b" ou os dois (não conta "(b5)" nem "(#11)").
export function acidentes(nome) {
  const m = /^[A-G]([#b]?).*?(?:\/[A-G]([#b]?))?$/.exec((nome || "").trim());
  return m ? (m[1] || "") + (m[2] || "") : "";
}

export function simplificar(nome) {
  const ac = ler(nome);
  if (!ac) return nome;
  const mapa = { "7M": "maior", "6": "maior", "m7": "m", "m7M": "m", "m6": "m", "sus2": "maior", "7sus4": "7", "dim7": "dim" };
  ac.tipo = mapa[ac.tipo] || ac.tipo;
  ac.ext = [];
  ac.baixo = null;
  return escrever(ac, ac.bemol);
}

// ---------------------------------------------------------------- violão
// Afinação padrão, da 6ª (grave) para a 1ª corda.
const CORDAS = [4, 9, 2, 7, 11, 4];
const CORDAS_MIDI = [40, 45, 50, 55, 59, 64];

// Procura um desenho tocável: até 4 casas de abertura, baixo certo na corda mais grave tocada,
// todas as notas essenciais presentes. Retorna [casa por corda, -1 = abafada].
// Desenhos clássicos (como aparecem em revistinhas de cifra). Formas "E" e "A" são móveis
// (pestana): os números são casas relativas à casa da tônica na 6ª ou na 5ª corda.
const ABERTOS = {
  "0|maior": [-1, 3, 2, 0, 1, 0], "0|7": [-1, 3, 2, 3, 1, 0], "0|7M": [-1, 3, 2, 0, 0, 0], "0|sus2": [-1, 3, 0, 0, 1, 3],
  "2|maior": [-1, -1, 0, 2, 3, 2], "2|m": [-1, -1, 0, 2, 3, 1], "2|7": [-1, -1, 0, 2, 1, 2], "2|m7": [-1, -1, 0, 2, 1, 1],
  "2|7M": [-1, -1, 0, 2, 2, 2], "2|sus4": [-1, -1, 0, 2, 3, 3], "2|sus2": [-1, -1, 0, 2, 3, 0], "2|6": [-1, -1, 0, 2, 0, 2],
  "7|maior": [3, 2, 0, 0, 0, 3], "7|7": [3, 2, 0, 0, 0, 1], "7|7M": [3, -1, 0, 0, 0, 2], "7|6": [3, 2, 0, 0, 0, 0],
  "5|7M": [-1, -1, 3, 2, 1, 0],
};
const FORMA_E = { maior: [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0],
  "7M": [0, -1, 1, 1, 0, -1], sus4: [0, 2, 2, 2, 0, 0], "7sus4": [0, 2, 0, 2, 0, 0], m7b5: [0, -1, 0, 0, -1, -1] };
const FORMA_A = { maior: [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], 7: [-1, 0, 2, 0, 2, 0], m7: [-1, 0, 2, 0, 1, 0],
  "7M": [-1, 0, 2, 1, 2, 0], sus4: [-1, 0, 2, 2, 3, 0], sus2: [-1, 0, 2, 2, 0, 0], "7sus4": [-1, 0, 2, 0, 3, 0],
  m7b5: [-1, 0, 1, 0, 1, -1], dim7: [-1, 0, 1, 2, 1, 2], 6: [-1, 0, 2, 2, 2, 2], m6: [-1, 0, 2, 2, 1, 2] };

function desenhoClassico(ac) {
  if (ac.ext.length || (ac.baixo !== null && ac.baixo !== ac.raiz)) return null;
  const aberto = ABERTOS[`${ac.raiz}|${ac.tipo}`];
  if (aberto) return aberto;
  const opcoes = [];
  for (const [forma, corda] of [[FORMA_E, 4], [FORMA_A, 9]]) {
    const f = forma[ac.tipo];
    if (!f) continue;
    const r = (ac.raiz - corda + 12) % 12;
    opcoes.push({ r, d: f.map((c) => (c < 0 ? -1 : c + r)) });
  }
  if (!opcoes.length) return null;
  opcoes.sort((a, b) => a.r - b.r);
  return opcoes[0].d;
}

export function desenhoViolao(ac) {
  const classico = desenhoClassico(ac);
  if (classico) return classico;
  const notas = notasDoAcorde(ac);
  const baixo = ac.baixo ?? ac.raiz;
  const t = TIPOS.find((x) => x.id === ac.tipo) || TIPOS[0];
  // A 5ª justa pode faltar quando o acorde tem muitas notas.
  const quinta = (ac.raiz + 7) % 12;
  const essenciais = notas.filter((n) => !(notas.length > 4 && n === quinta && t.int.includes(7)));
  let melhor = null;

  for (let inicio = 0; inicio <= 9; inicio++) {
    const opcoes = CORDAS.map((aberta) => {
      const ops = [-1];
      for (let casa = inicio === 0 ? 0 : inicio; casa <= inicio + 3; casa++) {
        if (notas.includes((aberta + casa) % 12)) ops.push(casa);
      }
      if (inicio > 0 && inicio <= 3 && notas.includes(aberta % 12)) ops.push(0);
      return ops;
    });
    const atual = [];
    const busca = (i) => {
      if (i === 6) return avaliar([...atual]);
      for (const c of opcoes[i]) { atual.push(c); busca(i + 1); atual.pop(); }
    };
    const avaliar = (d) => {
      const tocadas = d.map((c, i) => (c < 0 ? null : (CORDAS[i] + c) % 12));
      const primeira = tocadas.findIndex((x) => x !== null);
      if (primeira < 0 || primeira > 2) return;            // precisa usar pelo menos 4 cordas
      if (tocadas[primeira] !== baixo) return;               // baixo certo
      // sem cordas abafadas no meio
      for (let i = primeira; i < 6; i++) if (tocadas[i] === null) return;
      const presentes = new Set(tocadas.filter((x) => x !== null));
      if (!essenciais.every((n) => presentes.has(n))) return;
      const pressionadas = d.filter((c) => c > 0);
      const min = Math.min(...pressionadas, 99), max = Math.max(...pressionadas, 0);
      if (pressionadas.length && max - min > 3) return;
      // Dedos: com pestana, as notas na casa mínima contam como 1 dedo.
      const naMin = pressionadas.filter((c) => c === min).length;
      const temPestana = naMin >= 2 && d.indexOf(min) < d.lastIndexOf(min) && !d.slice(d.indexOf(min)).some((c) => c === 0);
      const dedos = temPestana ? 1 + pressionadas.filter((c) => c > min).length : pressionadas.length;
      if (dedos > 4) return;
      const abertas = d.filter((c) => c === 0).length;
      const span = pressionadas.length ? max - min : 0;
      const nota = primeira * 1.0 + dedos * 1.2 + (min === 99 ? 0 : min) * 1.0 + span * 0.8
        + (temPestana ? 1.5 : 0) + (max >= 4 ? abertas * 1.2 : 0) - presentes.size * 0.1;
      if (!melhor || nota < melhor.nota) melhor = { nota, d };
    };
    busca(0);
  }
  return melhor ? melhor.d : null;
}

export function midiDoDesenho(d) {
  return d.map((c, i) => (c < 0 ? null : CORDAS_MIDI[i] + c)).filter((x) => x !== null);
}

export function svgViolao(d, tamanho = 1) {
  if (!d) return `<div class="sem-desenho">Sem desenho simples para este acorde</div>`;
  const pressionadas = d.filter((c) => c > 0);
  const min = pressionadas.length ? Math.min(...pressionadas) : 1;
  const base = Math.max(...pressionadas, 0) <= 4 ? 1 : min;
  const L = 120 * tamanho, A = 140 * tamanho, x0 = 18 * tamanho, y0 = 26 * tamanho;
  const dx = (L - 2 * x0) / 5, dy = (A - y0 - 10 * tamanho) / 4;
  let s = `<svg viewBox="0 0 ${L} ${A}" width="${L}" height="${A}" class="violao">`;
  if (base === 1) s += `<rect x="${x0}" y="${y0 - 4}" width="${dx * 5}" height="4" fill="#E8E8E8"/>`;
  else s += `<text x="${x0 - 6}" y="${y0 + dy * 0.65}" class="casa-num" text-anchor="end">${base}</text>`;
  for (let i = 0; i < 6; i++) s += `<line x1="${x0 + i * dx}" y1="${y0}" x2="${x0 + i * dx}" y2="${y0 + 4 * dy}" stroke="#777"/>`;
  for (let j = 0; j <= 4; j++) s += `<line x1="${x0}" y1="${y0 + j * dy}" x2="${x0 + 5 * dx}" y2="${y0 + j * dy}" stroke="#555"/>`;
  // pestana: mesma casa mínima em várias cordas
  const contagem = d.filter((c) => c === min && c > 0).length;
  if (min > 0 && (contagem >= 3 || (contagem >= 2 && base > 1))) {
    const cordas = d.map((c, i) => (c === min ? i : null)).filter((x) => x !== null);
    const yb = y0 + (min - base + 0.5) * dy;
    s += `<rect x="${x0 + cordas[0] * dx - 6}" y="${yb - 6}" width="${(cordas.at(-1) - cordas[0]) * dx + 12}" height="12" rx="6" fill="#FFB020"/>`;
  }
  d.forEach((c, i) => {
    const x = x0 + i * dx;
    if (c < 0) s += `<text x="${x}" y="${y0 - 9}" class="corda-x" text-anchor="middle">×</text>`;
    else if (c === 0) s += `<circle cx="${x}" cy="${y0 - 13}" r="4.5" fill="none" stroke="#E8E8E8" stroke-width="1.5"/>`;
    else s += `<circle cx="${x}" cy="${y0 + (c - base + 0.5) * dy}" r="${7 * tamanho}" fill="#FFB020"/>`;
  });
  return s + "</svg>";
}

// ---------------------------------------------------------------- teclado
export function svgTeclado(ac) {
  const notas = notasDoAcorde(ac);
  const baixo = ac.baixo ?? ac.raiz;
  const brancas = [0, 2, 4, 5, 7, 9, 11];
  const pretas = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 };
  const lw = 16, lh = 70, oitavas = 2;
  let s = `<svg viewBox="0 0 ${lw * 7 * oitavas} ${lh + 2}" class="teclado">`;
  for (let o = 0; o < oitavas; o++) {
    brancas.forEach((n, i) => {
      const on = notas.includes(n) && (o === 1 || n === baixo);
      const cor = o === 0 && n === baixo ? "#2DD4BF" : o === 1 && notas.includes(n) ? "#FFB020" : "#F4F4F4";
      s += `<rect x="${(o * 7 + i) * lw}" y="0" width="${lw - 1}" height="${lh}" rx="2" fill="${on ? cor : "#F4F4F4"}"/>`;
    });
  }
  for (let o = 0; o < oitavas; o++) {
    Object.entries(pretas).forEach(([n, i]) => {
      n = +n;
      const on = (o === 1 && notas.includes(n)) || (o === 0 && n === baixo);
      const cor = o === 0 ? "#2DD4BF" : "#FFB020";
      s += `<rect x="${(o * 7 + i) * lw + lw * 0.65}" y="0" width="${lw * 0.7}" height="${lh * 0.6}" rx="2" fill="${on ? cor : "#1E1E1E"}"/>`;
    });
  }
  return s + "</svg>";
}

// ---------------------------------------------------------------- som
let ctxAudio = null;
export function tocarAcorde(ac) {
  ctxAudio = ctxAudio || new AudioContext();
  const d = desenhoViolao(ac);
  let midis = d ? midiDoDesenho(d) : notasDoAcorde(ac).map((n) => 48 + n);
  if (!d && ac.baixo !== null) midis = [36 + ac.baixo, ...midis];
  const t0 = ctxAudio.currentTime + 0.02;
  midis.forEach((m, i) => {
    const f = 440 * 2 ** ((m - 69) / 12);
    const t = t0 + i * 0.035; // dedilhado rápido, como uma batida no violão
    const ganho = ctxAudio.createGain();
    ganho.gain.setValueAtTime(0, t);
    ganho.gain.linearRampToValueAtTime(0.16, t + 0.005);
    ganho.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    const filtro = ctxAudio.createBiquadFilter();
    filtro.type = "lowpass";
    filtro.frequency.setValueAtTime(3200, t);
    filtro.frequency.exponentialRampToValueAtTime(600, t + 1.5);
    [1, 2, 3].forEach((h, k) => {
      const o = ctxAudio.createOscillator();
      o.type = k === 0 ? "triangle" : "sine";
      o.frequency.value = f * h;
      const g = ctxAudio.createGain();
      g.gain.value = [1, 0.35, 0.15][k];
      o.connect(g).connect(filtro);
      o.start(t);
      o.stop(t + 2.3);
    });
    filtro.connect(ganho).connect(ctxAudio.destination);
  });
}
