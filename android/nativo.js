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

  // Pasta do backup automático
  class Pasta {
    constructor(name) { this.name = name; }
    async queryPermission() { return AppNativo.pastaLiberada() ? 'granted' : 'denied'; }
    async requestPermission() { return await escolher().then(() => 'granted', () => 'denied'); }
    async getFileHandle(nome) {
      let texto = '';
      return { createWritable: async () => ({
        write: async t => { texto = t; },
        close: async () => { if (!AppNativo.gravarNaPasta(nome, texto)) throw new Error('não gravou na pasta'); },
      }) };
    }
  }
  const escolher = () => new Promise((ok, falha) => {
    window.pastaEscolhida = nome => nome ? ok(new Pasta(nome)) : falha(new Error('cancelado'));
    AppNativo.escolherPasta();
  });
  window.showDirectoryPicker = escolher;
  window.reabrirPasta = p => new Pasta(p.name);

  // Botão voltar do Android. Devolve false na tela inicial, e aí o app sai.
  window.aoVoltar = () => {
    const janela = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (janela) { janela.close(); return true; }
    if (!document.getElementById('lista').hidden && !selecao) return false;
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    setTimeout(() => document.activeElement?.blur(), 50); // sem abrir o teclado
    return true;
  };
})();
