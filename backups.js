// Backups anteriores: um resumo por dia em Backup e arquivos e a tela com todos os dias e horários
import { el, plural, stamp, daysAgo, agrega } from './util.js';
import * as Dados from './dados.js';
import * as Sync from './sync.js';
import { duvida } from './telaguia.js';
import { back, go, toast, ask, arrow } from './ui.js';
import { run as executar, btn as botao } from './comum.js';

const SETA = 'M9 5l7 7-7 7',
  RESUMO = 3, // dias mostrados em Backup e arquivos
  PAGINAS = 3; // no máximo, quantas buscas fazer para achar esses dias
// O que já foi buscado no GitHub, do mais novo para o mais antigo.
let itens = [],
  pagina = 0,
  fim = false,
  daVersao = '', // sincronização em que a lista foi lida
  buscando = null;

// ---------- Busca ----------
// Identifica a lista atual: muda quando troca o repositório ou quando há sincronização nova.
const versao = () => (Sync.state.conf ? Sync.state.conf.repo + ' ' + Sync.state.last : '');

// Lê uma página e junta com o que já foi lido, sem repetir.
async function lePagina(numero) {
  const lida = await Sync.history(numero),
    vistos = new Set(itens.map(item => item.sha)),
    novos = lida.itens.filter(item => !vistos.has(item.sha));
  if (numero > 1) {
    itens = [...itens, ...novos];
    pagina = numero;
    fim = lida.fim;
  } else if (pagina && novos.length < lida.itens.length) {
    itens = [...novos, ...itens]; // só chegaram backups novos: mantém as páginas já lidas
  } else {
    itens = lida.itens;
    pagina = 1;
    fim = lida.fim;
  }
}

// Atualiza a lista, se houve sincronização. Com mais, busca também a página seguinte. Uma busca por vez.
async function carrega(mais = false) {
  while (buscando) await buscando.catch(() => {});
  const chave = versao();
  if (!chave) return;
  buscando = (async () => {
    if (chave !== daVersao) {
      // Outro repositório: a lista antiga não serve.
      if (chave.split(' ')[0] !== daVersao.split(' ')[0]) {
        itens = [];
        pagina = 0;
      }
      await lePagina(1);
      daVersao = chave;
    }
    if (mais && !fim) await lePagina(pagina + 1);
  })();
  try {
    await buscando;
  } finally {
    buscando = null;
  }
}

// ---------- Textos ----------
// Junta por dia, no horário deste celular. Cada backup leva o que mudou em relação ao anterior.
function porDia() {
  const dias = new Map();
  itens.forEach((item, i) => {
    const dia = stamp(new Date(item.date)),
      antes = itens[i + 1];
    let mudou = '';
    if (!antes) mudou = fim ? 'Primeiro backup' : '';
    else if (item.total === null || antes.total === null || item.total === antes.total)
      mudou = 'Dados alterados';
    else {
      const diferenca = item.total - antes.total;
      mudou = plural(Math.abs(diferenca), 'perfume', 'perfumes') + (diferenca > 0 ? ' a mais' : ' a menos');
    }
    agrega(dias, dia, { ...item, mudou });
  });
  return [...dias];
}

// "Hoje", "Ontem" ou "Terça, 22 de dezembro".
function nomeDoDia(dia) {
  if (dia === stamp()) return 'Hoje';
  if (dia === daysAgo(1)) return 'Ontem';
  const data = new Date(dia + 'T12:00'),
    semana = data.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', ''),
    resto = data.toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'long',
      ...(data.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    });
  return semana[0].toUpperCase() + semana.slice(1) + ', ' + resto;
}
const hora = item => new Date(item.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const quantos = item => (item.total === null ? 'Backup' : plural(item.total, 'perfume', 'perfumes'));
const resumoDoDia = lista =>
  `Último às ${hora(lista[0])}` + (lista.length > 1 ? `, ${lista.length} backups` : '');

// ---------- Backup e arquivos ----------
// Seção com os últimos dias. Devolve {node, refresh}.
export function resumo() {
  const lista = el('div', { class: 'dias-backup' }),
    node = el('section', { class: 'bloco' }, el('h2', { text: 'Backups anteriores' }), lista);
  let mostrada = '';

  async function refresh() {
    node.hidden = !Sync.state.conf;
    const chave = versao();
    if (!chave || chave === mostrada || Sync.state.busy) return;
    mostrada = chave;
    try {
      await carrega();
      while (porDia().length < RESUMO && !fim && pagina < PAGINAS) await carrega(true);
      const dias = porDia();
      lista.replaceChildren(
        ...dias
          .slice(0, RESUMO)
          .map(([dia, doDia]) =>
            el(
              'a',
              { href: '#backups/' + dia },
              el(
                'span',
                {},
                el('b', { text: nomeDoDia(dia) }),
                el('span', { class: 'suave', text: resumoDoDia(doDia) }),
              ),
              el('span', { class: 'suave', text: quantos(doDia[0]) }),
              arrow(SETA, 20),
            ),
          ),
        dias.length > RESUMO || (dias.length && !fim)
          ? el('a', { class: 'todos', href: '#backups' }, el('b', { text: 'Ver todos os dias' }))
          : '',
        dias.length ? '' : el('p', { class: 'suave', text: 'Ainda não há backups.' }),
      );
    } catch (erro) {
      mostrada = '';
      if (!lista.children.length) lista.replaceChildren(el('p', { class: 'suave', text: erro.message }));
    }
  }
  return { node, refresh };
}

// ---------- Restaurar ----------
// Pergunta como restaurar e aplica. src vem de read() ou de openVersion().
export async function restaura(origemDosDados, origem) {
  const modo = await ask({
    title: 'Restaurar backup',
    body: [
      `${origem} tem ${plural(origemDosDados.perfumes.filter(perfume => !perfume.excluido).length, 'perfume', 'perfumes')}.` +
        (origemDosDados.ignored
          ? ` ${plural(origemDosDados.ignored, 'item inválido será ignorado', 'itens inválidos serão ignorados')}.`
          : ''),
      'Juntar traz o que falta e mantém o que você já tem. Substituir deixa a coleção exatamente como no backup, nos dois celulares.',
    ],
    buttons: [
      { label: 'Juntar', value: 'juntar' },
      { label: 'Substituir tudo', value: 'trocar', kind: 'branco' },
      { label: 'Cancelar', value: '', kind: 'neutro' },
    ],
  });
  if (!modo) return;
  toast('Restaurando…');
  const antes = Dados.liveCopy(),
    ruins = (await origemDosDados.photos()) || 0;
  Sync.allowOverwrite();
  await (modo === 'trocar'
    ? Dados.replaceAll(origemDosDados.perfumes)
    : Dados.joinFile(origemDosDados.perfumes));
  toast(
    'Backup restaurado.' +
      (ruins
        ? ` ${plural(ruins, 'foto estava danificada e ficou', 'fotos estavam danificadas e ficaram')} de fora.`
        : ''),
    'Desfazer',
    () => Dados.replaceAll(antes),
  );
}

// ---------- Tela Backups anteriores ----------
// aberto, se informado, é o dia que já aparece com os horários.
export function backups(aberto) {
  const abertos = new Set(aberto ? [aberto] : []),
    corpo = el('div', { class: 'dias-backup' }),
    rodape = el('div', { class: 'mais-antigos' });
  let vivo = true,
    erroAtual = '';

  // Restaura o backup de um horário, depois de perguntar.
  const abre = (dia, item) =>
    executar(async () => {
      toast('Abrindo o backup…');
      const conteudo = await Sync.openVersion(item.sha);
      const quando = nomeDoDia(dia);
      await restaura(
        conteudo,
        `O backup de ${/^(Hoje|Ontem)$/.test(quando) ? quando.toLowerCase() : quando}, às ${hora(item)},`,
      );
    });

  function desenha() {
    if (!Sync.state.conf) {
      corpo.replaceChildren(
        el('p', { text: 'Ligue o backup para guardar a coleção a cada alteração.' }),
        botao('', '', 'Ligar o backup', () => go('guiado')),
      );
      rodape.replaceChildren();
      return;
    }
    corpo.replaceChildren(
      ...porDia().map(([dia, doDia]) => {
        const caixa = el(
          'details',
          { class: 'dia-backup' },
          el(
            'summary',
            {},
            el(
              'span',
              {},
              el('b', { text: nomeDoDia(dia) }),
              el('span', { class: 'suave', text: resumoDoDia(doDia) }),
            ),
            el('span', { class: 'suave', text: quantos(doDia[0]) }),
            arrow('M5 9l7 7 7-7', 20),
          ),
          el(
            'div',
            {},
            doDia.map(item =>
              el(
                'button',
                { type: 'button', onclick: abre(dia, item) },
                el('b', { text: hora(item) }),
                el('span', {
                  class: 'suave',
                  text: [item === doDia[0] && item.sha === itens[0].sha && 'Mais recente', item.mudou]
                    .filter(Boolean)
                    .join('. '),
                }),
                el('span', { text: quantos(item) }),
              ),
            ),
          ),
        );
        caixa.open = abertos.has(dia);
        caixa.addEventListener('toggle', () => (caixa.open ? abertos.add(dia) : abertos.delete(dia)));
        return caixa;
      }),
    );
    rodape.replaceChildren(
      erroAtual ? el('p', { class: 'suave', text: erroAtual }) : '',
      !pagina && !erroAtual ? el('p', { class: 'suave', text: 'Buscando os backups…' }) : '',
      !pagina || fim
        ? ''
        : el('button', {
            type: 'button',
            class: 'link',
            text: 'Ver dias mais antigos',
            onclick: () => busca(true),
          }),
      fim && !itens.length ? el('p', { class: 'suave', text: 'Ainda não há backups.' }) : '',
    );
  }

  // Busca e redesenha, se a tela ainda estiver aberta.
  async function busca(mais) {
    try {
      await carrega(mais);
      erroAtual = '';
    } catch (erro) {
      erroAtual = erro.message;
    }
    if (!vivo) return;
    desenha();
    // Observa de novo: se o fim ainda aparece, busca a página seguinte.
    olho?.unobserve(rodape);
    olho?.observe(rodape);
  }

  // Chegou ao fim da lista: busca os dias mais antigos sozinho.
  const olho =
    window.IntersectionObserver &&
    new IntersectionObserver(
      vistos => vistos.at(-1).isIntersecting && pagina && !fim && !erroAtual && !buscando && busca(true),
      { rootMargin: '200px' },
    );
  let mostrada = versao();
  desenha();
  busca(false);
  return {
    node: [
      el(
        'div',
        { class: 'linha', style: 'justify-content:flex-start' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back('ajustes') },
          arrow('M15 5l-7 7 7 7'),
        ),
        el('h1', { class: 'menor', text: 'Backups' }),
        duvida('backups'),
      ),
      el('p', { text: 'Toque em um dia para ver os horários e em um horário para restaurar.' }),
      corpo,
      rodape,
    ],
    // Só busca de novo quando há sincronização nova.
    refresh() {
      if (Sync.state.busy || versao() === mostrada) return;
      mostrada = versao();
      busca(false);
    },
    leave() {
      vivo = false;
      olho?.disconnect();
    },
  };
}
