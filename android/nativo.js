// Só entra no app Android, antes da página: oferece, com o AppNativo, o que no computador vem do navegador e da extensão.
(() => {
  document.documentElement.dataset.importador = '2';
  addEventListener('message', e => {
    if (e.source === window && e.data?.tipo === 'importar') AppNativo.importar(e.data.url, e.data.pedido);
  });

  // Tela sempre ligada
  Object.defineProperty(navigator, 'wakeLock', { value: { async request() {
    AppNativo.telaLigada(true);
    const trava = new EventTarget();
    trava.release = async () => { AppNativo.telaLigada(false); trava.dispatchEvent(new Event('release')); };
    return trava;
  } } });

  // Exportar base: o Android pergunta onde salvar
  const clicar = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download) return clicar.call(this);
    fetch(this.href).then(r => r.text()).then(t => AppNativo.exportar(this.download, t));
  };

  // Botão voltar do Android. Devolve false na tela inicial, e aí o app sai.
  window.aoVoltar = () => {
    const janela = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (janela) { janela.close(); return true; }
    if (!document.getElementById('lista').hidden && !selecao && !verArtistas && soArtista === null) return false;
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    setTimeout(() => document.activeElement?.blur(), 50); // sem abrir o teclado
    return true;
  };
})();
