// Abre a cifra numa aba em segundo plano, espera o site.js ler e fecha a aba.
const SITES = /^https:\/\/([\w-]+\.)*(cifraclub\.com\.br|cifras\.com\.br|ultimate-guitar\.com|bananacifras\.com|palcomp3\.com\.br)\//;
const esperando = new Map();

async function importar(url) {
  if (!SITES.test(url)) return { erro: 'Este site não é aceito.' };
  const aba = await chrome.tabs.create({ url: url.split('#')[0] + '#app-musica-fundo', active: false });
  let prazo;
  try {
    return await new Promise(pronto => {
      esperando.set(aba.id, cifra => pronto({ cifra }));
      prazo = setTimeout(() => pronto({ erro: 'Não consegui ler a cifra. Toque no nome da música para abrir e importar por lá.' }), 25000);
    });
  } finally {
    clearTimeout(prazo);
    esperando.delete(aba.id);
    chrome.tabs.remove(aba.id).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((msg, origem, responder) => {
  if (msg.cifra) return void esperando.get(origem.tab?.id)?.(msg.cifra);
  if (msg.url) { importar(msg.url).then(responder, () => responder({ erro: 'Não consegui abrir o site da cifra.' })); return true; }
});
