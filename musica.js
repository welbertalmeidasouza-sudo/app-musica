// Regras de cifra e de busca, sem tela. Usado pela página e pelo teste.js.

const SUSTENIDOS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEMOIS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const TONS_MAIORES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const TONS_MENORES = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
const TONS_COM_BEMOL = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm'];

const ACORDE = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|º|°|ø|\+|-|[#b]?\d+|\([^()]*\)|\/[#b]?\d+[+-]?)*(?:\/[A-G][#b]?)?$/;
const NEUTRO = /^(?:\(?\d+x\)?|\(?x\d+\)?|[|%()\-/:.,]+)$/i;

const altura = nota => (SUSTENIDOS.indexOf(nota[0]) + (nota[1] === '#' ? 1 : nota[1] === 'b' ? 11 : 0)) % 12;

// Separa "(C" ou "Am)" da pontuação em volta, sem estragar "G7(b9)".
function miolo(palavra) {
  const antes = palavra.match(/^[(|]*/)[0];
  let acorde = palavra.slice(antes.length).replace(/[|,]+$/, '');
  if (acorde.endsWith(')') && !acorde.includes('(')) acorde = acorde.replace(/\)+$/, '');
  return { antes, acorde, depois: palavra.slice(antes.length + acorde.length) };
}

// Devolve as palavras da linha com a coluna de cada uma, ou null se for letra ou tablatura.
function acordesDaLinha(linha) {
  const semRotulo = linha
    .replace(/\[[^\]]*\]/g, r => ' '.repeat(r.length))
    .replace(/^\s*[\p{L}\d ]+:/u, r => ' '.repeat(r.length))
    .replace(/(?<!\S)(?:frase|riff|solo|parte|dedilhado)\s+\d+(?!\S)/gi, r => ' '.repeat(r.length))
    // "(riff)", "(2 vezes)" é recado; "(C G)" é acorde.
    .replace(/(?<!\S)\(([^()]*)\)/g, (r, dentro) =>
      dentro.split(/\s+/).every(p => !p || ACORDE.test(p) || NEUTRO.test(p)) ? r : ' '.repeat(r.length));
  const palavras = [...semRotulo.matchAll(/\S+/g)].map(m => ({ coluna: m.index, texto: m[0], ...miolo(m[0]) }));
  const acordes = palavras.filter(p => ACORDE.test(p.acorde));
  return acordes.length && palavras.every(p => ACORDE.test(p.acorde) || NEUTRO.test(p.texto)) ? acordes : null;
}

function nomeDoTom(tom, passos) {
  const m = /^([A-G][#b]?)(m?)$/.exec(tom || '');
  if (!m) return '';
  if (!passos) return tom;
  return (m[2] ? TONS_MENORES : TONS_MAIORES)[(((altura(m[1]) + passos) % 12) + 12) % 12];
}

function transporTexto(texto, passos, tom) {
  if (passos % 12 === 0) return texto;
  const notas = TONS_COM_BEMOL.includes(nomeDoTom(tom, passos)) ? BEMOIS : SUSTENIDOS;
  const mover = nota => notas[(((altura(nota) + passos) % 12) + 12) % 12];
  return texto.split('\n').map(linha => {
    const acordes = acordesDaLinha(linha);
    if (!acordes) return linha;
    let saida = '', lido = 0;
    // O espaço depois do acorde absorve a diferença, pra tudo ficar em cima da mesma sílaba.
    const ate = coluna => linha.slice(lido, coluna).replace(/^ +/, e => ' '.repeat(Math.max(1, e.length - (saida.length - lido))));
    for (const { coluna, texto: palavra, antes, acorde, depois } of acordes) {
      saida += ate(coluna);
      const novo = acorde.replace(/^[A-G][#b]?/, mover).replace(/\/([A-G][#b]?)$/, (_, n) => '/' + mover(n));
      saida += antes + novo + depois;
      lido = coluna + palavra.length;
    }
    return saida + ate();
  }).join('\n');
}

function adivinharTom(texto) {
  // shortcut: usa o primeiro acorde quando o site não informa o tom; dá pra corrigir em Editar.
  for (const linha of texto.split('\n')) {
    const acordes = acordesDaLinha(linha);
    if (acordes) return acordes[0].acorde.match(/^[A-G][#b]?(?:m(?!aj))?/)[0];
  }
  return '';
}

const ehTablatura = l => /--/.test(l) && /^\s*[A-G]?[#b]?(?:\s*[|:]|[-\dx]*--)/i.test(l) && !/\p{L}{4,}/u.test(l);

// Tira solos e riffs em tablatura só da tela; o texto guardado continua inteiro.
function semTablatura(texto) {
  const secoes = [[]];
  for (const linha of texto.split('\n')) {
    if (/^\s*\[/.test(linha)) secoes.push([]);
    secoes.at(-1).push(linha);
  }
  const saida = secoes.flatMap(linhas => {
    if (!linhas.some(ehTablatura)) return linhas;
    const deSolo = /^\s*\[[^\]]*(tab|solo|riff|dedilh)/i.test(linhas[0]);
    const soTitulo = /^\s*\[[^\]]*\]\s*$/;
    const fica = linhas.filter((l, i) => !ehTablatura(l) && !/^\s*parte \d+/i.test(l)
      && !/^[\s↓↑]*[↓↑][\s↓↑]*$/.test(l) && !(deSolo && i === 0 && soTitulo.test(l))
      && !(deSolo && acordesDaLinha(l) && ehTablatura(linhas[i + 1] || '')));
    // Sobrou só o nome da parte: tira também.
    return fica.some(l => l.trim() && !soTitulo.test(l)) ? fica : [];
  }).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '');
  return saida.trim() ? saida : texto;
}

// Junta cada linha de acordes com a letra logo abaixo.
function montarBlocos(texto) {
  const linhas = texto.split('\n'), blocos = [];
  for (let i = 0; i < linhas.length; i++) {
    if (!acordesDaLinha(linhas[i])) {
      blocos.push(ehTablatura(linhas[i]) ? { tab: linhas[i] } : { letra: linhas[i] });
      continue;
    }
    const proxima = linhas[i + 1];
    const temLetra = proxima?.trim() && !acordesDaLinha(proxima) && !ehTablatura(proxima) && !/^\s*\[/.test(proxima);
    blocos.push({ acordes: linhas[i], letra: temLetra ? proxima : '' });
    if (temLetra) i++;
  }
  return blocos;
}

// Quebra acorde e letra na mesma coluna, pra caber na tela com letra grande.
function quebrar(acordes, letra, largura) {
  const partes = [];
  while (Math.max(acordes.trimEnd().length, letra.trimEnd().length) > largura) {
    let corte = largura;
    for (let c = largura; c > largura / 2; c--) {
      const acordeInteiro = !(acordes[c - 1] || ' ').trim() || !(acordes[c] || ' ').trim();
      if (acordeInteiro && !(letra[c - 1] || ' ').trim()) { corte = c; break; }
    }
    partes.push([acordes.slice(0, corte), letra.slice(0, corte)]);
    acordes = acordes.slice(corte);
    letra = letra.slice(corte);
  }
  partes.push([acordes, letra]);
  return partes;
}

const normalizar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

function distancia(a, b) {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++)
      nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] !== b[j - 1]));
    linha = nova;
  }
  return linha[b.length];
}

const parecida = (busca, palavra) => {
  const erros = busca.length >= 7 ? 2 : busca.length >= 4 ? 1 : 0;
  return erros > 0 && Math.abs(busca.length - palavra.length) <= erros && distancia(busca, palavra) <= erros;
};

function indexar(m) {
  const nome = normalizar(m.titulo), artista = normalizar(m.artista);
  const letra = normalizar(m.texto.split('\n').filter(l => !acordesDaLinha(l)).join(' '));
  const tudo = [nome, artista, letra].join(' ');
  return { nome, artista, tudo, palavras: [...new Set(tudo.split(' '))] };
}

// 0 = não achou; quanto maior, mais parecido.
function pontuar(indice, busca) {
  const q = normalizar(busca);
  if (!q) return 1;
  if (indice.nome.startsWith(q)) return 6;
  if (indice.nome.includes(q)) return 5;
  if (indice.artista.includes(q)) return 4;
  if (indice.tudo.includes(q)) return 3;
  const termos = q.split(' ');
  if (termos.every(t => indice.tudo.includes(t))) return 2;
  return termos.every(t => indice.tudo.includes(t) || indice.palavras.some(p => parecida(t, p))) ? 1 : 0;
}

// O verso onde a busca bateu, quando não foi no nome nem no artista.
function trecho(m, busca) {
  const q = normalizar(busca);
  if (!q || pontuar(indexar(m), busca) > 3) return '';
  let melhor = '', pontos = 0;
  for (const linha of m.texto.split('\n')) {
    if (acordesDaLinha(linha) || ehTablatura(linha)) continue;
    const l = normalizar(linha);
    const p = l.includes(q) ? 99 : q.split(' ').filter(t => l.split(' ').some(x => x.includes(t) || parecida(t, x))).length;
    if (p > pontos) { melhor = linha.trim(); pontos = p; }
  }
  return melhor;
}

/* ---------- desenho dos acordes no violão ---------- */
// Notas do acorde em semitons a partir da fundamental, na notação brasileira (C9 = com nona, 7+ = 7M).
function notasDoAcorde(acorde) {
  const m = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(acorde);
  if (!m || !ACORDE.test(acorde)) return null;
  const raiz = altura(m[1]), baixo = m[3] ? altura(m[3]) : raiz;
  let r = m[2], terca = 4, quinta = 7;
  const extras = new Set();
  const tem = regra => { const antes = r; r = r.replace(regra, ' '); return r !== antes; };
  if (/^5$/.test(r)) return { raiz, baixo, notas: [0, 7] };
  if (tem(/maj7|maj|7M|M7|7\+|M/)) extras.add(11);
  if (tem(/dim7?|[º°]7?/)) { terca = 3; quinta = 6; extras.add(9); }
  if (tem(/ø7?/)) { terca = 3; quinta = 6; extras.add(10); }
  if (tem(/min|m/)) terca = 3;
  if (tem(/b5|5-/)) quinta = 6;
  if (tem(/#5|5\+|aug|^\+/)) quinta = 8;
  if (tem(/b9|9-/)) extras.add(1);
  if (tem(/#9|9\+/)) extras.add(3);
  if (tem(/#11|11\+/)) extras.add(6);
  if (tem(/b13|13-/)) extras.add(8);
  if (tem(/13/)) extras.add(9);
  if (tem(/11/)) extras.add(5);
  if (tem(/sus2/)) terca = 2;
  if (tem(/sus4?|4/)) terca = 5;
  if (tem(/9|2/)) extras.add(2);
  if (tem(/7/)) extras.add(10);
  if (tem(/6/)) extras.add(9);
  if (/[\d#b+-]/.test(r)) return null;
  return { raiz, baixo, notas: [...new Set([0, terca, quinta, ...extras])] };
}

// Formas que todo violonista conhece, contadas a partir da pestana (0 = pestana, x = muda).
const FORMAS = {
  '': ['022100', 'x02220'], m: ['022000', 'x02210'], 7: ['020100', 'x02020'], m7: ['020000', 'x02010'],
  '7M': ['x', 'x02120'], 5: ['022xxx', 'x022xx'], 4: ['022200', 'x02230'], 'm7(b5)': ['x', 'x0101x'],
};
const ABERTAS = { C: 'x32010', G: '320003', B7: 'x21202', C7M: 'x32000', C7: 'x32310', G7M: '320002', F7M: 'xx3210',
  G7: '320001', C9: 'x32030', A4: 'x02230', D4: 'xx0233', E4: '022200', A9: 'x02200', D9: 'xx0230', G9: '320203', Dm7: 'xx0211', E: '022100', D: 'xx0232' };
const lerForma = (forma, casa) => [...forma].map(c => c === 'x' ? -1 : +c + casa);

// Procura as posições tocáveis e devolve até 4, da mais fácil pra mais alta. -1 = corda muda.
function posicoes(acorde) {
  const a = notasDoAcorde(acorde);
  if (!a) return [];
  const CORDAS = [4, 9, 2, 7, 11, 4];
  const alvo = a.notas.map(n => (n + a.raiz) % 12);
  const todas = new Set([...alvo, a.baixo]);
  const justa = (a.raiz + 7) % 12;
  const precisa = alvo.filter(n => a.notas.length < 4 || n !== justa);
  const achadas = new Map();
  for (let p = 1; p <= 10; p++) {
    const opcoes = CORDAS.map(c => [0, p, p + 1, p + 2, p + 3].filter(f => todas.has((c + f) % 12)));
    const montar = (i, trastes) => {
      if (i === 6) return avaliar(trastes);
      if (trastes.every(t => t < 0) && i < 2) montar(i + 1, [...trastes, -1]);
      const primeira = trastes.every(t => t < 0);
      for (const f of opcoes[i]) if (!primeira || (CORDAS[i] + f) % 12 === a.baixo) montar(i + 1, [...trastes, f]);
    };
    const avaliar = t => {
      const soam = new Set(t.map((f, i) => f < 0 ? -1 : (CORDAS[i] + f) % 12));
      if (!precisa.every(n => soam.has(n))) return;
      const presas = t.filter(f => f > 0), menor = Math.min(...presas, 99);
      const iguais = t.filter(f => f === menor).length;
      const pestana = iguais > 1 && t.slice(t.indexOf(menor)).every(f => f >= menor);
      const dedos = presas.length - (pestana ? iguais - 1 : 0);
      if (dedos > 4) return;
      const largura = presas.length ? Math.max(...presas) - menor : 0;
      const mudas = t.filter(f => f < 0).length, soltas = t.filter(f => f === 0).length;
      // Corda solta longe do começo do braço soa e se toca mal.
      const custo = (presas.length ? menor : 0) + dedos * 0.6 + largura * 0.6 + mudas * 0.4 + (pestana ? 1 : 0) + (menor < 99 && menor > 3 ? soltas * 2 : 0);
      achadas.set(t.join(), { trastes: t, custo, casa: menor === 99 ? 0 : menor, pestana: pestana ? menor : 0 });
    };
    montar(0, []);
  }
  const tipo = acorde.replace(/^[A-G][#b]?/, '');
  (FORMAS[tipo] || []).forEach((forma, corda) => {
    if (forma === 'x') return;
    const casa = (a.raiz - CORDAS[corda] + 12) % 12;
    const trastes = lerForma(forma, casa);
    achadas.set(trastes.join(), { trastes, custo: casa, casa, pestana: forma.includes('xx') ? 0 : casa });
  });
  if (ABERTAS[acorde]) {
    const trastes = lerForma(ABERTAS[acorde], 0);
    achadas.set(trastes.join(), { trastes, custo: -1, casa: Math.min(...trastes.filter(f => f > 0)), pestana: 0 });
  }
  const lista = [];
  for (const x of [...achadas.values()].sort((x, y) => x.custo - y.custo))
    if (lista.length < 4 && lista.every(y => Math.abs(y.casa - x.casa) > 1)) lista.push(x);
  return lista;
}

/* ---------- uma base para vários aparelhos ---------- */
const retrato = m => JSON.stringify(m, Object.keys(m).sort());
const retratoDaBase = b => JSON.stringify([b.musicas.map(retrato), b.grupos, b.ordem]);

// Junta duas bases: em cada música vale a mudança mais nova. O resultado é o mesmo em qualquer aparelho e em qualquer ordem.
function juntar(a, b, agora) {
  const vence = (x, y) => (x.mudou || 0) !== (y.mudou || 0) ? (x.mudou || 0) > (y.mudou || 0)
    : !!x.apagada !== !!y.apagada ? !!x.apagada : retrato(x) >= retrato(y);
  const todas = new Map();
  for (const m of [...a.musicas, ...b.musicas]) {
    const outra = todas.get(m.id);
    if (!outra) { todas.set(m.id, m); continue; }
    const v = vence(m, outra) ? m : outra, aberta = Math.max(m.aberta || 0, outra.aberta || 0);
    todas.set(m.id, v.apagada || (v.aberta || 0) === aberta ? v : { ...v, aberta });
  }
  // A mesma cifra importada em dois aparelhos: fica uma, a outra vai pra lixeira.
  const porLink = new Map();
  for (const m of [...todas.values()].sort((x, y) => x.id < y.id ? -1 : 1)) {
    if (m.excluida || !m.link) continue;
    const outra = porLink.get(m.link);
    if (!outra) { porLink.set(m.link, m); continue; }
    const fica = vence(m, outra) ? m : outra, sai = fica === m ? outra : m;
    const unida = { ...fica, grupos: [...new Set([...fica.grupos, ...sai.grupos])], mudou: agora };
    todas.set(fica.id, unida); porLink.set(m.link, unida);
    todas.set(sai.id, { ...sai, excluida: agora, mudou: agora });
  }
  const musicas = [...todas.values()].sort((x, y) => x.id < y.id ? -1 : 1);
  const [ga, gb] = [a.gruposMudou || 0, b.gruposMudou || 0];
  const textoGrupos = x => JSON.stringify([x.grupos, x.ordem]);
  const [novo, velho] = (ga !== gb ? ga > gb : textoGrupos(a) >= textoGrupos(b)) ? [a, b] : [b, a];
  // Grupo que ainda tem música não some, mesmo que tenha sido criado no outro aparelho.
  const grupos = [...new Set([...novo.grupos, ...(ga === gb ? velho.grupos : []), ...musicas.filter(m => !m.excluida).flatMap(m => m.grupos)])];
  const ordens = { ...velho.ordem, ...novo.ordem };
  const ordem = Object.fromEntries(grupos.filter(g => Object.hasOwn(ordens, g)).map(g => [g, ordens[g]]));
  return { musicas, grupos, ordem, gruposMudou: Math.max(ga, gb) };
}

/* ---------- criptografia ---------- */
// Arquivo: "AMC1" + sal (16 bytes) + iv (12 bytes) + base compactada e cifrada com AES-256-GCM.
const MARCA = new TextEncoder().encode('AMC1');
const compactar = (dados, Fluxo) => new Response(new Blob([dados]).stream().pipeThrough(new Fluxo('gzip'))).arrayBuffer();

async function chaveDaSenha(senha, sal) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  // O arquivo é público: um milhão de voltas deixa cada tentativa de adivinhar a senha bem lenta.
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 1_000_000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function cifrar(base, chave, sal) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const claro = await compactar(JSON.stringify(base), CompressionStream);
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: MARCA }, chave, claro);
  return new Uint8Array(await new Blob([MARCA, sal, iv, cifrado]).arrayBuffer());
}
function salDoArquivo(bytes) {
  if (bytes.length < 48 || MARCA.some((b, i) => bytes[i] !== b)) throw new Error('arquivo de backup inválido');
  return bytes.slice(4, 20);
}
async function decifrar(bytes, chave) {
  salDoArquivo(bytes);
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(20, 32), additionalData: MARCA }, chave, bytes.slice(32));
  return JSON.parse(new TextDecoder().decode(await compactar(claro, DecompressionStream)));
}

if (typeof module !== 'undefined')
  module.exports = { acordesDaLinha, nomeDoTom, transporTexto, adivinharTom, montarBlocos, quebrar, indexar, pontuar, semTablatura, trecho, notasDoAcorde, posicoes, juntar, retratoDaBase, chaveDaSenha, cifrar, decifrar, salDoArquivo };
