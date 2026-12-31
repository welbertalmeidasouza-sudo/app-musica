// Rode com: node teste.js
const assert = require('assert');
const m = require('./musica.js');

const eq = assert.deepStrictEqual;

// Ré para Dó, com baixo, mantendo a coluna
eq(m.transporTexto('D       A/C#   Bm7  G7(b9)', -2, 'D'), 'C       G/B    Am7  F7(b9)');
eq(m.transporTexto('[Intro] D  F#m  (Em A7/9)', -2, 'D'), '[Intro] C  Em   (Dm G7/9)');
eq(m.transporTexto('Refrão: D  D7M', 2, 'D'), 'Refrão: E  E7M');
eq(m.transporTexto('C G Am', 1, 'C'), 'Db Ab Bbm');
eq(m.transporTexto('Bb  Eb/Db', 12, 'Bb'), 'Bb  Eb/Db');
eq(m.transporTexto('Bb  Cb', 1, 'Bb'), 'B   C');
eq(m.transporTexto('E#  Fb', 2, 'C'), 'G   F#');
eq(m.transporTexto('   Bm   (riff)  (G D)', 2, 'D'), '   C#m  (riff)  (A E)');
// Letra e tablatura não mudam
for (const l of ['A vida é bela', 'E agora, José', 'E|---3---2-|', ''])
  eq(m.transporTexto(l, 3, 'C'), l);
// 12 semitons de ida e volta
let t = 'G  D/F#  Em7  C9';
for (let i = 0; i < 12; i++) t = m.transporTexto(t, 1, 'F#');
eq(t.split(/\s+/), 'G D/F# Em7 C9'.split(' '));

eq(m.nomeDoTom('D', -2), 'C');
eq(m.nomeDoTom('Em', 1), 'Fm');
eq(m.nomeDoTom('C', -1), 'B');
eq(m.adivinharTom('letra\n  F#m7  E'), 'F#m');

eq(m.montarBlocos('G   C\noi gente\n\nE|---0---'),
  [{ acordes: 'G   C', letra: 'oi gente' }, { letra: '' }, { tab: 'E|---0---' }]);
// A quebra não perde nem corta nada
const partes = m.quebrar('G           C/E       D', 'uma linha bem comprida de letra', 14);
eq(partes.map(p => p[1]).join(''), 'uma linha bem comprida de letra');
eq(partes.map(p => p[0]).join(''), 'G           C/E       D');
assert(partes.every(p => p[1].length <= 14));

const i = m.indexar({ titulo: 'Canção da Estrada', artista: 'Dupla Exemplo', texto: 'G  C\nsaudade do sertão' });
assert(m.pontuar(i, 'cancao') > m.pontuar(i, 'sertao'));
assert(m.pontuar(i, 'dupla exemplo'));
assert(m.pontuar(i, 'extrada') && m.pontuar(i, 'saudadi estrada'));
eq(m.pontuar(i, 'praia'), 0);

// Solos e riffs saem da tela; acordes e letra ficam
const comSolo = '[Intro] G  C\n\n[Tab - Intro]\n\nParte 1 de 2\n   G\nE|---3---|\nB|---0---|\n\n[Refrão]\nG    C\noi gente\nE|---3---|';
eq(m.semTablatura(comSolo), '[Intro] G  C\n\n[Refrão]\nG    C\noi gente');
eq(m.semTablatura('E|---3---|'), 'E|---3---|'); // só tablatura: não deixa a tela vazia
eq(m.semTablatura('[Solo] G  C\n\nA -- vida'), '[Solo] G  C\n\nA -- vida');

eq(m.semTablatura('[Refrão]\n\n[Tab - Frase 1]\n\n   ↓  ↓ ↑\nE|---3---|\n\n[Tab - Frase 2]\n\nE|---3---|\n\nD2   A2\noi gente'), '[Refrão]\n\nD2   A2\noi gente');
eq(m.transporTexto('   Frase 1      A2', 2, 'D'), '   Frase 1      B2');
eq(m.transporTexto('solo 1 da vida A', 2, 'D'), 'solo 1 da vida A');

const musica = { titulo: 'Noite', artista: 'Fulano', texto: 'G  C\nA viola tocou\nE a saudade do sertão' };
eq(m.trecho(musica, 'saudade'), 'E a saudade do sertão');
eq(m.trecho(musica, 'noite'), '');

// Desenhos tradicionais do violão
const formas = { C: 'x32010', D: 'xx0232', E: '022100', F: '133211', G: '320003', A: 'x02220', B: 'x24442', Am: 'x02210', Bm: 'x24432', Dm: 'xx0231', Em: '022000',
  'F#m': '244222', Gm: '355333', B7: 'x21202', E7: '020100', A7: 'x02020', D7: 'xx0212', G7: '320001', C7M: 'x32000', 'D/F#': '200232', 'G/B': 'x20003', C9: 'x32030' };
for (const [nome, forma] of Object.entries(formas)) eq([nome, m.posicoes(nome)[0].trastes.map(t => t < 0 ? 'x' : t).join('')], [nome, forma]);
eq(m.notasDoAcorde('G7(b9)').notas.sort((a, b) => a - b), [0, 1, 4, 7, 10]);
eq(m.notasDoAcorde('Bm7(b5)').notas.sort((a, b) => a - b), [0, 3, 6, 10]);

// Uma base, vários aparelhos
const mus = (id, mudou, resto) => ({ id, titulo: id, mudou, grupos: [], link: '', aberta: 0, ...resto });
const base = (musicas, grupos = [], gruposMudou = 0, ordem = {}) => ({ musicas, grupos, ordem, gruposMudou });
const igual = (a, b) => { const x = m.juntar(a, b, 99); eq(x, m.juntar(b, a, 99)); eq(m.juntar(x, a, 99), x); return x; };
eq(igual(base([mus('a', 5, { passos: 2 })]), base([mus('a', 3, { passos: 1, aberta: 9 }), mus('b', 1)])).musicas, [mus('a', 5, { passos: 2, aberta: 9 }), mus('b', 1)]);
eq(igual(base([mus('a', 5, { excluida: 5 })]), base([mus('a', 3)])).musicas[0].excluida, 5);
eq(igual(base([mus('a', 5, { excluida: 5 })]), base([mus('a', 6)])).musicas[0].excluida, undefined);
eq(igual(base([{ id: 'a', mudou: 5, excluida: 5, apagada: true }]), base([mus('a', 5, { excluida: 5 })])).musicas[0].apagada, true);
igual(base([mus('a', undefined, { passos: 1 })]), base([mus('a', undefined, { passos: 2 })]));
const dupla = igual(base([mus('a', 1, { link: 'x', grupos: ['G'] })], ['G'], 1), base([mus('b', 2, { link: 'x', grupos: ['H'] })], ['H'], 2));
eq(dupla.musicas.map(x => [x.id, x.excluida, x.grupos]), [['a', 99, ['G']], ['b', undefined, ['H', 'G']]]);
eq(dupla.grupos, ['H', 'G']);
eq(igual(base([], ['A', 'B'], 1), base([], ['A'], 2)).grupos, ['A']);

(async () => {
  const sal = crypto.getRandomValues(new Uint8Array(16)), b = base([mus('a', 1, { texto: 'Violão ção' })], ['G']);
  const chave = await m.chaveDaSenha('uma senha comprida', sal), arq = await m.cifrar(b, chave, sal);
  eq(await m.decifrar(arq, await m.chaveDaSenha('uma senha comprida', m.salDoArquivo(arq))), b);
  assert(!Buffer.from(arq).includes('Viol'));
  await assert.rejects(async () => m.decifrar(arq, await m.chaveDaSenha('outra senha', sal)));
  arq[60] ^= 1;
  await assert.rejects(m.decifrar(arq, chave));
  assert.throws(() => m.salDoArquivo(new Uint8Array(3)));
  console.log('Tudo certo');
})();
