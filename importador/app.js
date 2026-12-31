// Ponte entre a página do App Música e a extensão.
document.documentElement.dataset.importador = '2'; // versão que importa sem abrir a cifra
addEventListener('message', async e => {
  if (e.source !== window || e.data?.tipo !== 'importar') return;
  let resposta;
  try { resposta = await chrome.runtime.sendMessage({ url: e.data.url }); }
  catch { resposta = { erro: 'O importador foi atualizado. Recarregue esta página e tente de novo.' }; }
  postMessage({ tipo: 'importada', pedido: e.data.pedido, ...resposta }, location.origin);
});
