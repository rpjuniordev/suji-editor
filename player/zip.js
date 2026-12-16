// Leitor de zip mínimo (o .suji é um zip). Sem bibliotecas: usa DecompressionStream do navegador.

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

async function inflar(dados) {
  const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

/** Lê um zip (ArrayBuffer) e devolve { nome: Uint8Array }. */
export async function lerZip(buffer) {
  const v = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  // Fim do diretório central: procura a assinatura de trás para frente.
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (u32(v, i) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error("Esse arquivo não é um .suji válido.");
  const total = u16(v, fim + 10);
  let p = u32(v, fim + 16);
  const nomes = new TextDecoder();
  const saida = {};
  for (let k = 0; k < total; k++) {
    if (u32(v, p) !== 0x02014b50) throw new Error("O arquivo .suji está estragado.");
    const metodo = u16(v, p + 10);
    const tamComp = u32(v, p + 20);
    const nLen = u16(v, p + 28), eLen = u16(v, p + 30), cLen = u16(v, p + 32);
    const local = u32(v, p + 42);
    const nome = nomes.decode(bytes.subarray(p + 46, p + 46 + nLen));
    p += 46 + nLen + eLen + cLen;
    if (u32(v, local) !== 0x04034b50) throw new Error("O arquivo .suji está estragado.");
    const ini = local + 30 + u16(v, local + 26) + u16(v, local + 28);
    const dados = bytes.subarray(ini, ini + tamComp);
    if (metodo === 0) saida[nome] = dados;
    else if (metodo === 8) saida[nome] = await inflar(dados);
    else throw new Error("Esse .suji usa uma compressão que o Player não conhece.");
  }
  return saida;
}
