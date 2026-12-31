// Abre o app neste computador, em http://localhost:8123. Nada fica visível na rede.
const http = require('http'), fs = require('fs'), path = require('path');
const TIPOS = {
  'index.html': 'text/html', 'musica.js': 'text/javascript', 'sw.js': 'text/javascript',
  'manifest.webmanifest': 'application/manifest+json', 'icone.svg': 'image/svg+xml',
};
http.createServer((req, res) => {
  const nome = req.url.split('?')[0].slice(1) || 'index.html';
  if (!Object.hasOwn(TIPOS, nome)) return res.writeHead(404).end();
  fs.readFile(path.join(__dirname, nome), (erro, dados) => {
    if (erro) return res.writeHead(500).end();
    res.writeHead(200, { 'Content-Type': TIPOS[nome] + '; charset=utf-8', 'Cache-Control': 'no-cache' }).end(dados);
  });
}).listen(8123, '127.0.0.1');
