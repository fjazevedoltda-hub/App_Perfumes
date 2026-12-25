// Socorro: age só quando o app não consegue abrir, por exemplo por faltar um arquivo no GitHub.
// Carrega antes de main.js e não depende de nenhum outro arquivo. Os perfumes ficam em outro lugar e não são tocados aqui.
(() => {
  const MARCA = 'meus-perfumes-socorro', // já tentou refazer a cópia do app nesta abertura
    PREFIXO = 'meus-perfumes-'; // o mesmo do sw.js
  let agindo = false;

  // A marca pode não funcionar em navegadores que bloqueiam o armazenamento. Sem ela, o app não se refaz sozinho,
  // para não ficar recarregando sem parar.
  function jaTentou() {
    try {
      if (sessionStorage.getItem(MARCA)) return true;
      sessionStorage.setItem(MARCA, '1');
      return !sessionStorage.getItem(MARCA);
    } catch {
      return true;
    }
  }

  // Mostra o que houve no lugar de "Abrindo sua coleção…", com um botão para tentar outra vez.
  function mostra(texto) {
    const aviso = document.getElementById('boot'),
      botao = document.createElement('button');
    if (!aviso) return;
    aviso.classList.add('visivel');
    aviso.textContent = texto + ' Seus perfumes continuam guardados. Não apague o app.';
    botao.type = 'button';
    botao.className = 'btn socorro';
    botao.textContent = 'Tentar de novo';
    botao.onclick = () => {
      try {
        sessionStorage.removeItem(MARCA);
      } catch {
        // sem onde guardar: só recarrega
      }
      location.reload();
    };
    aviso.after(botao);
  }

  // Lê um arquivo direto do GitHub, sem usar nenhuma cópia ("check" faz o sw.js deixar passar).
  const publicado = nome => fetch(nome + '?check=' + Date.now(), { cache: 'no-store' });

  // Nomes dos arquivos publicados que faltam ou são de outra versão. Sem internet, dá erro.
  async function incompletos() {
    const resposta = await publicado('arquivos.json');
    if (!resposta.ok) return ['arquivos.json'];
    const { arquivos } = await resposta.json(),
      errados = await Promise.all(
        Object.entries(arquivos).map(async ([nome, certo]) => {
          const arquivo = await publicado(nome);
          if (!arquivo.ok) return nome;
          const conta = await crypto.subtle.digest('SHA-256', await arquivo.arrayBuffer());
          return [...new Uint8Array(conta)].map(n => n.toString(16).padStart(2, '0')).join('') === certo
            ? ''
            : nome;
        }),
      );
    return errados.filter(Boolean);
  }

  // Joga fora a cópia do app guardada neste celular e busca tudo de novo no GitHub.
  async function refaz() {
    const aqui = await navigator.serviceWorker?.getRegistration();
    await aqui?.unregister();
    for (const nome of await caches.keys()) if (nome.startsWith(PREFIXO)) await caches.delete(nome);
    const { arquivos } = await (await publicado('arquivos.json')).json();
    await Promise.all(
      ['./', 'version.js', ...Object.keys(arquivos)].map(nome => fetch(nome, { cache: 'reload' })),
    );
    location.reload();
  }

  async function socorre(evento) {
    // Só interessa o que impede de abrir: erro no código ou um .js que não chegou.
    if (self.APP_ABRIU || agindo || (evento.target instanceof Element && evento.target.tagName !== 'SCRIPT'))
      return;
    agindo = true;
    try {
      const faltam = await incompletos();
      if (faltam.length)
        return mostra(
          'A atualização publicada no GitHub está incompleta. Envie de novo: ' +
            faltam.slice(0, 6).join(', ') +
            (faltam.length > 6 ? ` e mais ${faltam.length - 6}.` : '.'),
        );
      if (jaTentou())
        return mostra('Não consegui abrir o app. (' + (evento.message || evento.reason || 'erro') + ')');
      await refaz();
    } catch {
      mostra('Não consegui abrir o app. Confira a internet.');
    }
  }
  addEventListener('error', socorre, true);
  addEventListener('unhandledrejection', socorre);
})();
