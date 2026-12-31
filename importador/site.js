// Roda na página da cifra, no navegador do usuário. Leva a cifra pro App Música.
(() => {
  const APP = 'http://localhost:8123/';
  let abrirSozinho = location.hash === '#app-musica'; // veio de um toque no app
  let emSegundoPlano = location.hash === '#app-musica-fundo'; // aba em segundo plano, aberta pelo fundo.js
  let tamanhoAntes = 0, botao;

  const acharCifra = () => [...document.querySelectorAll('pre')]
    .sort((a, b) => b.textContent.length - a.textContent.length)
    .find(p => p.textContent.trim().length > 40);

  function capturar(pre) {
    const copia = pre.cloneNode(true);
    // textContent, e não innerText: o Cifra Club esconde do innerText o que está fora da tela.
    for (const d of [...copia.querySelectorAll('div,p')].reverse()) if (!d.textContent.endsWith('\n')) d.append('\n');
    copia.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
    const pagina = document.body.innerText;
    const achar = regra => (regra.exec(pagina) || [])[1] || '';
    const capo = +achar(/Capotraste:?\s*(?:na\s*)?(\d+)ª casa/i);
    // "Tom: F#m (com forma de Em)": com capotraste vale o tom real; sem ele, a forma escrita.
    const forma = achar(/forma (?:dos acordes no tom )?de\s+([A-G][#b]?m?)(?![\w#])/i);
    const tom = (!capo && forma) || achar(/\b(?:Tom|Key):?\s*([A-G][#b]?m?)(?![\w#])/);
    const ug = /^(.+?) (?:chords|tab|tabs|ukulele|bass)\b.* by (.+?) @/i.exec(document.title);
    const [titulo, artista = ''] = ug ? [ug[1], ug[2]] : document.title.split(/ CIFRA | - | \| /);
    return { titulo, artista, tom, capo, texto: copia.textContent, link: location.origin + location.pathname };
  }

  const levar = pre => APP + '#importar=' + encodeURIComponent(JSON.stringify(capturar(pre)));

  setInterval(() => {
    const pre = document.body && acharCifra();
    if (!pre) { botao?.remove(); return; }
    // Só age sozinho quando a cifra parou de carregar.
    const parou = pre.textContent.length === tamanhoAntes;
    if (emSegundoPlano && parou) {
      emSegundoPlano = false;
      chrome.runtime.sendMessage({ cifra: capturar(pre) });
    }
    if (abrirSozinho && parou) {
      abrirSozinho = false;
      return location.replace(levar(pre));
    }
    tamanhoAntes = pre.textContent.length;
    if (!botao) {
      botao = document.createElement('button');
      botao.textContent = 'Abrir no App Música';
      botao.style.cssText = 'all:initial;position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;padding:18px 32px;border-radius:14px;background:#ffb547;color:#141414;font:700 20px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 20px #0008';
      botao.onclick = () => { const p = acharCifra(); if (p) location.href = levar(p); };
    }
    if (!botao.isConnected) document.body.append(botao);
  }, 400);
})();
