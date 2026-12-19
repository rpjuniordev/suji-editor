// Apoio voluntário ao Sūji via Pix e aviso de autoria.
// >>> Para trocar a chave Pix, mude só APOIO.chave abaixo. Vazia = o botão "Apoie" não aparece. <<<
const APOIO = {
  chave: "0c4bccea-d8e2-4860-ad8f-464a010a6acf", // chave Pix (e-mail, celular +55..., CPF, CNPJ ou aleatória)
  nome: "Ronaldo Jr",     // nome que aparece no QR Code (o banco mostra o nome real da conta)
  cidade: "BRASIL",
  frase: "O Sūji é feito por Rpjunior (Ronaldo Junior), de forma independente, e é gratuito e sempre vai ser. Se ele te ajudou, você pode apoiar o desenvolvimento com qualquer valor pelo Pix. É voluntário e não libera nenhuma função extra: é só um obrigado.",
};
const OFICIAL = "github.com/rpjuniordev/suji-editor";
const AUTORIA = `Sūji © 2026 Ronaldo Jr (rpjuniordev). Versão oficial e gratuita só em ${OFICIAL}. Se te cobraram por ele, você pagou por algo gratuito.`;

// "Pix copia e cola" estático, sem valor (padrão BR Code do Banco Central, EMV + CRC16).
function pixCopiaECola({ chave, nome, cidade }) {
  const limpar = (s, n) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").toUpperCase().slice(0, n);
  const campo = (id, v) => id + String(v.length).padStart(2, "0") + v;
  const conta = campo("00", "br.gov.bcb.pix") + campo("01", chave.trim());
  let s = campo("00", "01") + campo("26", conta) + campo("52", "0000") + campo("53", "986") +
    campo("58", "BR") + campo("59", limpar(nome, 25) || "SUJI") + campo("60", limpar(cidade, 15) || "BRASIL") +
    campo("62", campo("05", "***")) + "6304";
  let crc = 0xffff;
  for (const ch of new TextEncoder().encode(s)) {
    crc ^= ch << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return s + crc.toString(16).toUpperCase().padStart(4, "0");
}

function montarApoio() {
  document.querySelectorAll(".autoria").forEach((e) => (e.textContent = AUTORIA));
  const tem = !!APOIO.chave.trim();
  document.querySelectorAll(".so-com-pix").forEach((e) => (e.hidden = !tem));
  if (!tem) return;
  const codigo = pixCopiaECola(APOIO);
  document.getElementById("apoioFrase").textContent = APOIO.frase;
  document.getElementById("apoioChave").textContent = APOIO.chave;
  const qr = qrcode(0, "M"); qr.addData(codigo); qr.make();
  document.getElementById("apoioQr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: "QR Code Pix" });
  const copiar = async (texto, botao, ok) => {
    try { await navigator.clipboard.writeText(texto); }
    catch { const t = document.createElement("textarea"); t.value = texto; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
    const antes = botao.textContent; botao.textContent = ok; setTimeout(() => (botao.textContent = antes), 1800);
  };
  document.getElementById("apoioCopiarChave").onclick = (e) => copiar(APOIO.chave, e.currentTarget, "Chave copiada ✓");
  document.getElementById("apoioCopiarCodigo").onclick = (e) => copiar(codigo, e.currentTarget, "Código copiado ✓");
}
