// Início do app: abre os dados, desenha a tela, sincroniza e procura versão nova
import { $ } from './util.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import * as Telas from './telas.js';
import * as Inicio from './inicio.js';
import * as Listas from './listas.js';
import * as Fila from './fila.js';
import { ficha } from './ficha.js';
import { arrastando } from './gesto.js';
import { backups } from './backups.js';
import { varios } from './varios.js';
import { organizar } from './organizar.js';
import { ajuda, primeirosPassos } from './telaguia.js';
import { sugestoes } from './sugestoes.js';
import { limpa as limpaMinis, chaveDaFoto } from './minis.js';
import * as Clima from './clima.js';
import * as Aprender from './aprender.js';
import * as Atualiza from './atualiza.js';
import { cuidaDoTeclado } from './teclado.js';
import { path, setDraw, go, goTab } from './ui.js';

const app = $('app'),
  scrolls = {};
let view = null,
  route = '';

// Escolhe a tela pelo endereço, por exemplo "ficha/ID".
function screen(rota) {
  const [tela, id, parte] = rota.split('/');
  if (tela === 'desejos') return Listas.desejos();
  if (tela === 'ajustes' || tela === 'backup') return Telas.backup();
  if (tela === 'copias') return Telas.copias();
  if (tela === 'backups') return backups(id);
  if (tela === 'guiado') return Inicio.guiado();
  if (tela === 'clima') return Inicio.clima();
  if (tela === 'aprendi') return Inicio.aprendi();
  if (tela === 'colecao') return Listas.colecao();
  if (tela === 'sugestoes') return sugestoes();
  if (tela === 'conexoes') return Telas.conexoes();
  if (tela === 'ficha') return ficha(id);
  if (tela === 'varios') return varios(id);
  if (tela === 'organizar') return organizar(id);
  if (tela === 'ajuda') return ajuda(id, parte);
  if (tela === 'passos') return primeirosPassos();
  if (tela === 'novo') return Telas.form(rota, '', id);
  if (tela === 'editar') return Telas.form(rota, id);
  return Inicio.inicio();
}

// Redesenha a tela aberta com os dados atuais. Se a pessoa está arrastando algo, espera soltar:
// uma sincronização que termina no meio não pode tirar a tela do dedo.
let espera = 0;
function redesenha() {
  clearTimeout(espera);
  if (arrastando()) espera = setTimeout(redesenha, 100);
  else view?.refresh?.();
}

// Desenha a tela do endereço atual e guarda a posição da rolagem da anterior.
function draw() {
  const rota = path();
  if (route) scrolls[route] = scrollY;
  view?.leave?.();
  if (/^(novo|editar)/.test(route) && route !== rota) Telas.leavingForm(rota);
  const nova = screen(rota);
  if (!nova) {
    go('colecao', { replace: true });
    return;
  }
  const anterior = route;
  view = nova;
  route = rota;
  app.replaceChildren(...[].concat(nova.node).filter(Boolean));
  const base = rota.split('/')[0],
    telaCheia =
      /^(ficha|novo|editar|conexoes|guiado|clima|aprendi|sugestoes|varios|organizar|ajuda|passos|copias|backups)$/.test(
        base,
      );
  $('nav').hidden = telaCheia;
  app.classList.toggle('sem-nav', telaCheia);
  app.classList.remove('entra');
  void app.offsetWidth;
  app.classList.add('entra');
  document
    .querySelectorAll('.nav a')
    .forEach(a =>
      a.dataset.tab === base ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'),
    );
  scrollTo(
    0,
    telaCheia &&
      rota !== 'ajuda' &&
      !/^(sugestoes|organizar)$/.test(base) &&
      !/^(ficha|novo|editar)/.test(anterior)
      ? 0
      : base === 'ficha' ||
          (/^(sugestoes|organizar)$/.test(base) && /^(ficha|editar)/.test(anterior)) ||
          (rota === 'ajuda' && /^(ajuda|passos)/.test(anterior)) ||
          !telaCheia
        ? scrolls[rota] || 0
        : 0,
  );
  if (anterior) app.focus({ preventScroll: true });
}

// Links internos passam pela navegação do app.
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const to = a.getAttribute('href').slice(1);
  if (a.dataset.tab && to !== 'novo') goTab(to);
  else go(to === 'novo' && path().startsWith('desejos') ? 'novo/desejos' : to);
});

// Ponto vermelho em Ajustes quando o backup precisa de atenção.
function dot() {
  $('dot').hidden = !(Sync.state.kind === 'key' || (Sync.state.kind === 'other' && Sync.state.error));
}

// Sincroniza, se o app estiver visível e com internet.
const wake = () => {
  if (
    Sync.state.conf &&
    Sync.state.auto &&
    document.visibilityState === 'visible' &&
    navigator.onLine !== false &&
    Date.now() >= Sync.state.esperar
  )
    Sync.sync().catch(() => {});
};

const ABERTURA = 1500; // tempo da abertura na tela, em milissegundos

// Tira a abertura quando ela completa o tempo, ou no primeiro toque. Ao recarregar (depois de atualizar), sai na hora.
function encerra(abertura) {
  const recarregou = performance.getEntriesByType('navigation')[0]?.type === 'reload',
    apareceu = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now(),
    sai = () => {
      clearTimeout(relogio);
      if (abertura.classList.contains('sai')) return;
      abertura.classList.add('sai');
      self.TEMA.abriu();
      setTimeout(() => abertura.remove(), 420);
    },
    relogio = setTimeout(sai, recarregou ? 0 : Math.max(0, apareceu + ABERTURA - performance.now()));
  abertura.addEventListener('click', sai);
}

// Abre os dados, mostra a primeira tela e liga as atualizações automáticas.
async function start() {
  try {
    await Dados.open();
    await Sync.load();
    await Clima.abrir();
    await Aprender.abrir();
  } catch (e) {
    self.APP_ABRIU = true; // o motivo aparece aqui embaixo: socorro.js não precisa agir
    console.error(e);
    $('boot').classList.add('visivel');
    $('boot').textContent =
      'Não consegui abrir os dados neste celular. Feche o app e abra de novo. Se estiver em navegação privada, saia dela. (' +
      (e?.name || 'Erro') +
      ': ' +
      (e?.message || 'sem detalhe') +
      ')';
    return;
  }
  setDraw(draw);
  if (!history.state) history.replaceState({ d: 0, from: '' }, '', '#' + path());
  // A primeira tela é desenhada por baixo da abertura, que fica por cima até completar o tempo dela.
  const abertura = $('abertura');
  document.body.append(abertura);
  draw();
  encerra(abertura);
  cuidaDoTeclado();
  self.APP_ABRIU = true; // avisa socorro.js que deu tudo certo
  Dados.onChange(() => redesenha());
  Sync.onState(() => {
    dot();
    redesenha();
  });
  Clima.onClima(() => {
    if (route === 'inicio') redesenha();
  });
  Clima.atualizar().catch(() => {});
  Fila.onFila(() => {
    if (route === 'inicio' || route.startsWith('varios')) redesenha();
  });
  Fila.abrir().catch(() => {});
  Dados.cleanPhotos().catch(() => {});
  const limpa = () =>
    limpaMinis(new Set(Dados.all().map(p => chaveDaFoto(p.foto, p.recorte)))).catch(() => {});
  let limpeza = 0;
  limpa();
  Dados.onChange(() => {
    clearTimeout(limpeza);
    limpeza = setTimeout(limpa, 15000); // depois que as telas já trocaram a foto e o Desfazer sumiu
  });
  Dados.protect();
  wake();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      wake();
      Atualiza.procura();
      Clima.atualizar().catch(() => {});
      if (route === 'inicio') redesenha();
    } else if (Sync.state.dirty && Sync.state.auto && Sync.state.conf) Sync.sync().catch(() => {});
  });
  addEventListener('online', () => {
    wake();
    Clima.atualizar(true).catch(() => {});
  });
  setInterval(() => {
    wake();
    if (document.visibilityState !== 'visible') return;
    Clima.atualizar().catch(() => {});
    Atualiza.procura(5 * 60000); // com o app aberto, procura versão nova a cada 5 minutos
  }, 60000);
}
start();
Atualiza.inicia();
