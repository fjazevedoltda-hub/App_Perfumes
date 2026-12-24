// Tema claro ou escuro. Carrega antes do resto da página, como o version.js, para o app não piscar claro ao abrir no escuro.
// A escolha fica só neste celular: 'claro', 'escuro' ou '' (Automático, segue o celular).
// As cores de cada tema ficam no começo do styles.css.
(() => {
  const CHAVE = 'meus-perfumes-tema',
    noEscuro = matchMedia('(prefers-color-scheme: dark)');
  let escolha = '',
    abrindo = true; // durante a abertura, a barra do relógio acompanha o verde dela
  try {
    escolha = localStorage.getItem(CHAVE) || '';
  } catch {
    // sem espaço para guardar: fica no Automático
  }

  // Aplica o tema na página e na barra do relógio do celular. As cores da barra são as de --fundo.
  function aplica() {
    const escuro = escolha === 'escuro' || (escolha !== 'claro' && noEscuro.matches);
    document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro';
    document.querySelector('meta[name="theme-color"]').content = abrindo
      ? '#10312f'
      : escuro
        ? '#0d1918'
        : '#eef3f1';
  }

  // Usado por Ajustes (lê a escolha e troca) e por main.js (a abertura terminou).
  self.TEMA = {
    abriu() {
      abrindo = false;
      aplica();
    },
    escolha: () => (/^(claro|escuro)$/.test(escolha) ? escolha : ''),
    muda(nova) {
      escolha = nova;
      try {
        localStorage.setItem(CHAVE, nova);
      } catch {
        // vale até fechar o app
      }
      aplica();
    },
  };
  noEscuro.addEventListener('change', aplica);
  aplica();
})();
