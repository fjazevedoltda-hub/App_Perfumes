// Tela com os dados de um perfume: anterior e próximo, parecidos, pirâmide, uso e valores
import { el, norm, money, stamp } from './util.js';
import * as Dados from './dados.js';
import { contexto } from './aprender.js';
import { percursoDa } from './listas.js';
import { cartaoDeFoto, opcaoDeLista } from './sugestoes.js';
import { duvida } from './telaguia.js';
import { quandoUsou, verNota } from './historico.js';
import { mudaValor, semValores } from './valor.js';
import { ajusta } from './recorte.js';
import { folheia } from './gesto.js';
import { go, back, ask, toast, fail, frame, arrow } from './ui.js';
import {
  sub as resumo,
  btn as botao,
  run as executar,
  dataCurta,
  NIVEIS,
  CERTO,
  pegaCaminho,
} from './comum.js';
import { completa, comprei } from './telas.js';

const PEN = 'M4 20l1-4L16 5l3 3L8 19z';

// Perfumes por onde Anterior e Próximo passam: {ids, rotulo}. Fica o mesmo enquanto a pessoa usa as setas,
// para que marcar um uso, por exemplo, não tire o perfume do caminho.
let percurso = null,
  pelaSeta = false;

// Filtro que deixa passar até maximo parecidos com notas em comum e até maximo só da mesma família.
const limitaGrupos = maximo => {
  const contagem = { true: 0, false: 0 };
  return ({ comuns }) => contagem[comuns > 0]++ < maximo;
};

// Notas de um perfume, simplificadas para comparar. Ficam na memória enquanto as notas forem as mesmas.
const simplificadas = new WeakMap();
function notasDe({ notas }) {
  if (!simplificadas.has(notas))
    simplificadas.set(
      notas,
      new Set([...notas.topo, ...notas.coracao, ...notas.fundo].map(nota => norm(nota).replace(/s$/, ''))),
    );
  return simplificadas.get(notas);
}

// Perfumes da coleção parecidos com este: mesma família e notas em comum. Do mais parecido para o menos.
function parecidos(perfume) {
  const minhas = notasDe(perfume),
    familia = Dados.fam(perfume);
  return Dados.list('colecao')
    .filter(item => item.id !== perfume.id)
    .map(item => {
      const comuns = [...notasDe(item)].filter(nota => minhas.has(nota)).length,
        igual = familia && Dados.fam(item) === familia;
      return { item, comuns, pontos: (igual ? 2.5 : 0) + comuns };
    })
    .filter(({ pontos }) => pontos >= 2)
    .sort((a, b) => b.pontos - a.pontos || a.item.nome.localeCompare(b.item.nome, 'pt-BR'))
    .filter(limitaGrupos(30));
}

// Tela com os dados de um perfume. previa: só o desenho, para aparecer ao lado enquanto a pessoa arrasta.
export function ficha(id, previa = false) {
  const inicial = Dados.get(id);
  if (!inicial) return null;
  // O filtro da Coleção só vale para quem veio dela. Voltando da edição, o caminho continua o mesmo.
  const veioDa = history.state?.from,
    volta = percurso?.fixo && percurso.atual === id && veioDa !== inicial.lista;
  if (!previa) {
    const pedido = pegaCaminho();
    if (pedido?.ids.includes(id)) percurso = pedido;
    else if (!percurso?.ids.includes(id) || !(pelaSeta || volta))
      percurso = percursoDa(inicial.lista, id, veioDa === inicial.lista);
    percurso.atual = id;
    pelaSeta = false;
  }
  const { ids, rotulo } = percurso,
    posicao = ids.indexOf(id);

  // Abre outro perfume do percurso, sem criar um passo novo no Voltar.
  // Pula os que foram excluídos ou mudaram de lista enquanto isso.
  const destinoDe = passo => {
      let destino = posicao + passo;
      while (ids[destino] && !Dados.get(ids[destino])) destino += passo;
      return ids[destino];
    },
    vai = passo => {
      const destino = destinoDe(passo);
      if (!destino) return;
      pelaSeta = true;
      go('ficha/' + destino, { replace: true });
      scrollTo(0, 0);
    },
    // Troca feita com o dedo: o perfume já está no lugar, então a tela não anima de novo nem pisca a foto.
    vaiArrastando = (passo, outra) => {
      const destino = destinoDe(passo);
      if (!destino) return false;
      // Se o vizinho foi excluído durante o arrasto, abre o seguinte, e a foto que estava aparecendo não serve.
      const foto = outra.dataset.perfume === destino && outra.querySelector('.capa img');
      vai(passo);
      const app = document.getElementById('app');
      app.classList.remove('entra');
      if (foto) app.querySelector('.capa')?.append(foto);
    };
  let aberto = '';
  const box = el('div', { style: 'display:contents' });
  let capaPronta = null, // {chave, node}: a foto que está na tela, para não piscar a cada toque
    tocado = null; // último botão tocado, para o foco voltar a ele depois de redesenhar
  box.addEventListener('click', evento => (tocado = evento.target.closest?.('button') || null), true);
  const nomeDe = botao => (botao.getAttribute('aria-label') || '') + '|' + botao.textContent;

  // Devolve o foco ao botão tocado, que foi trocado por outro igual. Com uma janela aberta, não mexe.
  function voltaOFoco() {
    const foco = document.activeElement;
    if (!tocado || tocado.isConnected || (foco && foco !== document.body)) return;
    const nome = nomeDe(tocado);
    tocado = [...box.querySelectorAll('button')].find(botao => nomeDe(botao) === nome) || null;
    tocado?.focus({ preventScroll: true });
  }

  // Redesenha a ficha com os dados atuais.
  function refresh() {
    const perfume = Dados.get(id);
    if (!perfume) {
      go('colecao', { replace: true });
      return;
    }

    // Abre a edição.
    const edit = () => go('editar/' + id),
      temPiramide = NIVEIS.some(n => perfume.notas[n[0]].length);

    // Caixa de valor. Sem valor, vira botão para informar.
    const valor = (titulo, valor, vago, acao) =>
      valor !== null
        ? el(
            acao ? 'button' : 'div',
            { class: 'valor', ...(acao ? { type: 'button', onclick: acao } : {}) },
            el('small', { text: titulo }),
            el('span', { class: 'num', text: valor }),
          )
        : el(
            'button',
            { type: 'button', class: 'valor', onclick: acao || edit },
            el('small', { text: titulo }),
            el('span', { class: 'num vago', text: vago }),
          );
    // A foto que já apareceu continua a mesma, a não ser que a foto, o recorte, o nome ou a família mudem.
    const chaveCapa = JSON.stringify([perfume.foto, perfume.recorte, perfume.nome, Dados.fam(perfume)]),
      mesma = capaPronta?.chave === chaveCapa && capaPronta.node.querySelector('img'),
      capa = mesma ? capaPronta.node : frame(perfume, 124, 'capa'),
      col = perfume.lista === 'colecao',
      dias = Dados.diasDeUso(perfume),
      hoje = perfume.usos[stamp()] > 0;
    capaPronta = { chave: chaveCapa, node: capa };
    // Tocar na foto abre Ajustar foto.
    if (perfume.foto && !mesma)
      capa.append(
        el('button', {
          type: 'button',
          class: 'toca-foto',
          'aria-label': 'Ajustar foto',
          onclick: executar(async () => {
            const foto = await Dados.getPhoto(perfume.foto);
            if (!foto) return toast('A foto ainda não chegou neste celular.');
            const novo = await ajusta(foto, perfume.recorte),
              atual = Dados.get(id);
            if (novo === undefined || atual?.foto !== perfume.foto) return;
            await Dados.save({ ...atual, recorte: novo });
            toast('Foto ajustada.', 'Desfazer', () => Dados.mudar([atual]));
          }),
        }),
      );
    // Alto da tela: Voltar, posição no caminho, ajuda e Editar. As setas ficam no rodapé, perto do polegar.
    const seta = (nome, desenho, passo) =>
        ids.length > 1 &&
        el(
          'button',
          {
            type: 'button',
            class: 'seta',
            'aria-label': nome,
            disabled: !destinoDe(passo),
            onclick: () => vai(passo),
          },
          arrow(desenho, 24),
        ),
      barra = el(
        'div',
        { class: 'barra' },
        el(
          'button',
          { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back(perfume.lista) },
          arrow('M15 5l-7 7 7 7'),
        ),
        ids.length > 1
          ? el(
              'div',
              { class: 'passa' },
              el(
                'span',
                { class: 'suave' },
                `${posicao + 1} de ${ids.length}`,
                rotulo && el('small', { text: 'em ' + rotulo }),
              ),
            )
          : el('span'),
        el(
          'span',
          { class: 'linha' },
          duvida('ficha'),
          el(
            'button',
            { type: 'button', class: 'redondo', 'aria-label': 'Editar', onclick: edit },
            arrow(PEN, 20),
          ),
        ),
      );

    // Ação que altera o perfume. mudanca recebe o perfume atual e devolve os campos novos.
    const muda = mudanca =>
      executar(async () => {
        const atual = Dados.get(id);
        if (atual) await Dados.save({ ...atual, ...mudanca(atual) });
      });

    // Número com legenda (usos, último uso, por uso).
    const dado = (valor, titulo) =>
      el('div', {}, el('span', { class: 'num', text: valor }), el('small', { text: titulo }));

    // Linha de 5 níveis (fixação, projeção).
    const medida = (k, titulo, nomes) =>
      el(
        'div',
        { class: 'medida' },
        el('b', { text: titulo }),
        el(
          'span',
          { class: 'niveis', role: 'group', 'aria-label': titulo },
          nomes.map((n, i) =>
            el(
              'button',
              {
                type: 'button',
                'aria-label': n,
                'aria-pressed': String(i < perfume[k]),
                onclick: muda(atual => ({ [k]: atual[k] === i + 1 ? 0 : i + 1 })),
              },
              el('i'),
            ),
          ),
        ),
        el('span', { class: 'suave', text: perfume[k] ? nomes[perfume[k] - 1] : 'Avaliar' }),
      );
    const custo =
      perfume.preco !== null && dias.length
        ? money(Math.round((perfume.preco / dias.length) * 100) / 100)
        : 'Sem dado';
    const iguais = parecidos(perfume),
      comNotas = iguais.filter(({ comuns }) => comuns),
      soFamilia = iguais.filter(({ comuns }) => !comuns),
      emComum = ({ item, comuns }) =>
        comuns ? comuns + (comuns > 1 ? ' notas em comum' : ' nota em comum') : item.marca;
    // Linha de fotos com um grupo de parecidos, ou nada se o grupo está vazio.
    const grupoDeParecidos = (titulo, grupo) =>
      grupo.length > 0 &&
      el(
        'section',
        { class: 'bloco' },
        el(
          'div',
          { class: 'linha' },
          el('h2', { text: titulo }),
          grupo.length > 3 &&
            el('button', {
              type: 'button',
              class: 'link',
              text: 'Ver ' + grupo.length,
              'aria-label': `Ver todos: ${titulo}`,
              onclick: () => verParecidos(titulo, grupo, emComum).catch(fail),
            }),
        ),
        el(
          'div',
          { class: 'sugeridos' },
          grupo
            .slice(0, 10)
            .map(parecido =>
              cartaoDeFoto(
                parecido.item,
                parecido.comuns ? parecido.comuns + ' em comum' : parecido.item.marca,
                () => go('ficha/' + parecido.item.id),
              ),
            ),
        ),
      );
    // Quando usar é o que mais pesa na sugestão: fica logo depois da pirâmide.
    const quandoUsar =
      col &&
      el(
        'section',
        {},
        el('h2', { text: 'Quando usar', style: 'margin-bottom:10px' }),
        el(
          'div',
          { class: 'ocasioes' },
          Dados.OCASIOES.map(ocasiao =>
            el('button', {
              type: 'button',
              'aria-pressed': String(perfume.ocasioes.includes(ocasiao)),
              text: ocasiao,
              onclick: muda(atual => ({
                ocasioes: atual.ocasioes.includes(ocasiao)
                  ? atual.ocasioes.filter(x => x !== ocasiao)
                  : [...atual.ocasioes, ocasiao],
              })),
            }),
          ),
        ),
      );
    const estrelas =
      col &&
      el(
        'div',
        { class: 'estrelas', role: 'group', 'aria-label': 'Minha nota' },
        [1, 2, 3, 4, 5].map(i =>
          el(
            'button',
            {
              type: 'button',
              'aria-label': `Nota ${i} de 5`,
              'aria-pressed': String(i <= perfume.nota),
              onclick: muda(atual => ({ nota: atual.nota === i ? 0 : i })),
            },
            el(
              'svg',
              {
                viewBox: '0 0 24 24',
                width: 26,
                height: 26,
                'aria-hidden': 'true',
                style: 'stroke:var(--acento)',
                'stroke-width': 1.6,
                'stroke-linejoin': 'round',
                fill: i <= perfume.nota ? '#F0C062' : 'none',
              },
              el('path', {
                d: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.100 6.300L12 17.400l-5.600 3 1.100-6.300L3 9.700l6.200-.9z',
              }),
            ),
          ),
        ),
      );
    const folha = el(
      'div',
      { class: 'corpof' },
      el(
        'div',
        { class: 'cabeca-ficha' },
        capa,
        el(
          'div',
          {},
          el('h1', { text: perfume.nome }),
          el('span', {
            class: 'suave',
            text: [resumo(perfume), Dados.fam(perfume).toLowerCase()].filter(Boolean).join(', '),
          }),
          estrelas,
        ),
      ),
      col &&
        el(
          'div',
          { class: 'dados' + (semValores() ? ' dois' : '') },
          dado(dias.length, dias.length === 1 ? 'uso' : 'usos'),
          dado(dias.length ? dataCurta(dias.at(-1)) : 'Nunca', 'último uso'),
          !semValores() && dado(custo, 'por uso'),
        ),
      el(
        'section',
        { class: 'caixa junto' },
        el('h2', { text: 'Pirâmide olfativa' }),
        temPiramide
          ? el(
              'div',
              { class: 'piramide' },
              NIVEIS.map(([k, nome, expl]) =>
                el(
                  'div',
                  { class: 'nivel ' + k },
                  el(
                    'button',
                    {
                      type: 'button',
                      class: 'nome-nivel',
                      'aria-expanded': String(aberto === k),
                      onclick: () => {
                        aberto = aberto === k ? '' : k;
                        refresh();
                      },
                    },
                    el('i'),
                    el('b', { text: nome }),
                  ),
                  el(
                    'div',
                    { class: 'notas-nivel' },
                    perfume.notas[k].length
                      ? perfume.notas[k].map(nota =>
                          el('button', {
                            type: 'button',
                            text: nota,
                            'aria-label': `Ver quem tem ${nota}`,
                            onclick: () => verNota(nota).catch(fail),
                          }),
                        )
                      : el('span', { class: 'suave', text: 'Sem notas' }),
                  ),
                  aberto === k && el('p', { class: 'suave', text: expl }),
                ),
              ),
            )
          : el(
              'div',
              { style: 'display:grid;gap:12px;padding-top:8px' },
              el('p', { class: 'suave', text: 'As notas deste perfume ainda não foram preenchidas.' }),
              el(
                'div',
                { class: 'par' },
                botao(
                  '',
                  '',
                  'Preencher com IA',
                  executar(() => completa(id)),
                ),
                botao('neutro', '', 'Digitar', edit),
              ),
            ),
      ),
      quandoUsar,
      col && quandoUsou(perfume),
      grupoDeParecidos(col ? 'Parecidos na coleção' : 'Parecidos que você já tem', comNotas),
      grupoDeParecidos(col ? 'Mesma fragrância' : 'Mesma fragrância, na coleção', soFamilia),
      col &&
        el(
          'section',
          { class: 'caixa junto' },
          el('h2', { text: 'Na sua pele' }),
          medida('fixacao', 'Fixação', [
            'Até 2 horas',
            '2 a 4 horas',
            '4 a 6 horas',
            '6 a 8 horas',
            'Mais de 8 horas',
          ]),
          medida('projecao', 'Projeção', ['Muito suave', 'Suave', 'Moderada', 'Forte', 'Muito forte']),
        ),
      col
        ? !semValores() &&
            el(
              'div',
              { class: 'par' },
              valor(
                perfume.unidades > 1 ? 'Valor pago (total)' : 'Valor pago',
                perfume.preco === null ? null : money(perfume.preco),
                'Informar',
                () => mudaValor(id).catch(fail),
              ),
              valor(
                perfume.unidades > 1 ? 'Valor atual (cada)' : 'Valor atual',
                perfume.atual === null ? null : money(perfume.atual),
                'Informar',
              ),
            )
        : el(
            'div',
            { class: 'par' },
            !semValores() &&
              valor('Preço', perfume.preco === null ? null : money(perfume.preco), 'Informar', () =>
                mudaValor(id).catch(fail),
              ),
            valor('Prioridade', perfume.prioridade[0].toUpperCase() + perfume.prioridade.slice(1)),
          ),
      perfume.obs &&
        el(
          'section',
          {},
          el('h2', { text: 'Observações', style: 'margin-bottom:6px' }),
          el('p', { class: 'obs', text: perfume.obs }),
        ),
    );
    const palco = el('div', { class: 'palco-ficha' }, folha);
    if (!previa && ids.length > 1)
      folheia(palco, folha, {
        vizinho: passo => {
          const destino = destinoDe(passo),
            outra = destino && ficha(destino, true)?.node[0].querySelector('.corpof');
          if (outra) outra.dataset.perfume = destino;
          return outra;
        },
        troca: vaiArrastando,
      });

    // Marca ou desmarca o uso de hoje.
    const usa = executar(async () => {
      const dia = stamp(),
        antes = [Dados.estadoDia(id, dia)];
      await Dados.usar(id, !hoje, dia, contexto());
      if (hoje) toast('Uso desmarcado.', 'Desfazer', () => Dados.fixar(antes));
    });
    const principal = col
      ? botao(hoje ? 'neutro' : '', CERTO, hoje ? 'Usado hoje' : 'Usei hoje', usa)
      : botao(
          '',
          CERTO,
          'Comprei',
          executar(() => comprei(perfume)),
        );
    if (col && hoje) principal.setAttribute('aria-label', 'Usado hoje. Desmarcar');
    box.replaceChildren(
      barra,
      palco,
      el(
        'div',
        { class: 'fixo' + (ids.length > 1 ? ' com-setas' : '') },
        seta('Anterior', 'M15 5l-7 7 7 7', -1),
        principal,
        seta('Próximo', 'M9 5l7 7-7 7', 1),
      ),
    );
    [...box.childNodes].forEach(n => {
      if (n.nodeType === 3) n.remove();
    });
    voltaOFoco();
  }
  refresh();
  return { node: [box], refresh };
}

// Janela com todos os parecidos.
async function verParecidos(titulo, iguais, emComum) {
  let escolhido = '';
  await ask({
    cls: 'folha',
    title: titulo,
    body: [
      el(
        'div',
        { class: 'opcoes rola' },
        iguais.map(parecido =>
          opcaoDeLista(parecido.item, emComum(parecido), evento => {
            escolhido = parecido.item.id;
            evento.currentTarget.closest('dialog').close('');
          }),
        ),
      ),
    ],
    buttons: [{ label: 'Fechar', value: '', kind: 'neutro' }],
  });
  if (escolhido) go('ficha/' + escolhido);
}
