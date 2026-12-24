// Tela Organizar: o que falta na coleção, com jeitos rápidos de completar
import { el, plural, parseMoney, shrinkPhoto } from './util.js';
import { SAIDAS } from './regra.js';
import { semValores } from './valor.js';
import { marcaOcasiao } from './ocasiao.js';
import * as Dados from './dados.js';
import * as IA from './ia.js';
import { marcasDe, chaveDaMarca, marcasParecidas } from './marcas.js';
import { duvida } from './telaguia.js';
import { back, go, toast, ask, fail, frame, arrow } from './ui.js';
import { sub as resumo, btn as botao, run as executar, pref, conferir, porNome, CERTO } from './telas.js';

const DIR = 'M9 5l7 7-7 7',
  CAM = 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z';

// Dados que podem faltar: [título, explicação, teste].
const FALTAS = {
  foto: ['Sem foto', 'Tirar ou escolher', perfume => !perfume.foto],
  marca: ['Sem marca', 'Atrapalha o filtro', perfume => !perfume.marca],
  notas: ['Sem notas', 'A IA preenche em fila', perfume => !Dados.temNotas(perfume)],
  valor: ['Sem valor', 'Fora do total', perfume => perfume.preco === null],
};

// Perfumes da coleção em que falta um dado.
export const semDado = falta => Dados.list('colecao').filter(FALTAS[falta][2]).sort(porNome);

// Pares de marcas que a pessoa disse que são diferentes. Fica guardado neste celular.
function diferentes() {
  try {
    return JSON.parse(pref('marcas-diferentes') || '[]');
  } catch {
    return [];
  }
}

// Marcas escritas de dois jeitos, na coleção e nos desejos.
const paresDeMarca = () =>
  marcasParecidas([...Dados.list('colecao'), ...Dados.list('desejos')], diferentes());

// ---------- Notas com IA, em fila ----------
export const TEMPO = { entre: 4000 }; // espera entre um perfume e outro, para respeitar a cota gratuita
let fila = null; // {feitos, total, nome} enquanto a IA preenche
const ouvintes = new Set(); // telas abertas que mostram o andamento

// Procura as notas de todos os que não têm. Cada um é salvo na hora: se parar no meio, nada se perde.
async function preencheNotas() {
  if (fila) return;
  if (!(await IA.hasKey())) {
    go('conexoes');
    return toast('Cole a chave do Gemini para preencher com a IA.');
  }
  const lista = semDado('notas');
  if (!lista.length) return;
  let achados = 0,
    erros = 0, // perfumes em que a IA falhou
    seguidos = 0, // falhas uma atrás da outra
    falha = '';
  fila = { feitos: 0, total: lista.length, nome: '', parar: false };
  try {
    for (const { id, nome, marca } of lista) {
      if (fila.feitos) await new Promise(pronto => setTimeout(pronto, TEMPO.entre));
      if (fila.parar) break;
      fila.nome = nome;
      ouvintes.forEach(ouvinte => ouvinte());
      let lido;
      try {
        lido = await IA.identify({ nome, marca });
        seguidos = 0;
      } catch (erro) {
        // Sem chave, sem cota, sem internet ou 3 falhas seguidas: não adianta continuar. Outro erro só pula este.
        const geral = erro.noKey || erro.bad || erro.chave || erro.cota || navigator.onLine === false;
        if (geral || ++seguidos >= 3) throw erro;
        erros++;
        fila.feitos++;
        continue;
      }
      const atual = Dados.get(id);
      if (atual && !Dados.temNotas(atual) && lido.temNotas) {
        await Dados.save({
          ...atual,
          familia: atual.familia || lido.familia,
          notas: { topo: lido.topo, coracao: lido.coracao, fundo: lido.fundo },
        });
        achados++;
      }
      fila.feitos++;
    }
  } catch (erro) {
    falha = erro.message;
  }
  const { feitos, total, parar } = fila;
  fila = null;
  ouvintes.forEach(ouvinte => ouvinte());
  toast(
    [
      achados ? `Notas preenchidas em ${plural(achados, 'perfume', 'perfumes')}. Confira.` : '',
      falha,
      !falha && feitos - erros > achados
        ? `A IA não encontrou ${plural(feitos - erros - achados, 'perfume', 'perfumes')}. Confira nome e marca.`
        : '',
      parar && feitos < total ? `Pausado. Faltam ${total - feitos}.` : '',
      !falha && erros ? `A IA não respondeu em ${erros}. Toque de novo mais tarde.` : '',
      falha && total > feitos ? 'Toque de novo mais tarde para continuar.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  );
}

// ---------- Repetidos e marcas ----------
// Confere todos os pares repetidos, um depois do outro, até acabar ou a pessoa fechar.
async function confereTodos() {
  for (const lista of ['colecao', 'desejos'])
    while (Dados.repetidos(lista).length) if (!(await conferir(lista))) return;
}

// Mostra cada par de marcas parecidas e aplica o nome escolhido.
async function confereMarcas() {
  for (let par; (par = paresDeMarca()[0]);) {
    const [a, b] = par,
      resposta = await ask({
        cls: 'folha',
        title: 'É a mesma marca?',
        body: ['Escolha o nome certo. Ele vale para todos os perfumes das duas.'],
        buttons: [
          { label: `${a.nome} (${a.total})`, value: 'a' },
          { label: `${b.nome} (${b.total})`, value: 'b' },
          { label: 'São marcas diferentes', value: 'diferentes', kind: 'neutro' },
          { label: 'Fechar', value: '', kind: 'texto' },
        ],
      });
    if (!resposta) return;
    if (resposta === 'diferentes') {
      pref('marcas-diferentes', JSON.stringify([...diferentes(), a.chave + '|' + b.chave]));
      continue;
    }
    const certa = resposta === 'a' ? a : b,
      errada = resposta === 'a' ? b : a,
      antes = Dados.liveCopy().filter(perfume => chaveDaMarca(perfume) === errada.chave);
    await Dados.mudar(antes.map(perfume => ({ ...perfume, marca: certa.nome })));
    toast(`${plural(antes.length, 'perfume', 'perfumes')} em ${certa.nome}.`, 'Desfazer', () =>
      Dados.mudar(antes),
    );
  }
}

// ---------- Telas ----------
// Alto das telas, com o botão Voltar.
const topo = (titulo, para) =>
  el(
    'div',
    { class: 'linha', style: 'justify-content:flex-start' },
    el(
      'button',
      { type: 'button', class: 'redondo', 'aria-label': 'Voltar', onclick: () => back(para) },
      arrow('M15 5l-7 7 7 7'),
    ),
    el('h1', { class: 'menor', text: titulo }),
    duvida('organizar'),
  );

// Tela Organizar. falta, se informada, abre a lista de um dado: foto, marca, notas ou valor.
export function organizar(falta) {
  return FALTAS[falta] ? listaDe(falta) : resumoGeral();
}

// Resumo: quantos estão completos e o que falta.
function resumoGeral() {
  const root = el('div', { style: 'display:contents' });

  // Uma linha do que falta resolver.
  const linha = ([, titulo, explica, total, abre]) =>
    el(
      'button',
      { type: 'button', class: 'pendencia', onclick: abre },
      el('span', {}, el('b', { text: titulo }), el('span', { class: 'suave', text: explica })),
      el('strong', { text: String(total) }),
      arrow(DIR, 20),
    );

  // Redesenha com os dados atuais.
  function refresh() {
    const todos = Dados.list('colecao'),
      testes = Object.values(FALTAS).map(item => item[2]),
      completos = todos.filter(perfume => !testes.some(testa => testa(perfume))).length,
      repetidos = Dados.repetidos('colecao').length + Dados.repetidos('desejos').length;
    // Cada item: [nome curto, título, explicação, quantos faltam, o que abrir].
    const itens = [
        [
          'repetidos',
          'Repetidos',
          'Conferir todos em sequência',
          repetidos,
          () => confereTodos().catch(fail),
        ],
        ...Object.entries(FALTAS)
          .filter(([chave]) => chave !== 'valor' || !semValores())
          .map(([chave, [titulo, explica]]) => [
            { foto: 'fotos', marca: 'marcas', notas: 'notas', valor: 'valores' }[chave],
            titulo,
            explica,
            semDado(chave).length,
            () => go('organizar/' + chave),
          ]),
        [
          'nomes das marcas',
          'Marca escrita de dois jeitos',
          'Por exemplo, YSL e Yves Saint Laurent',
          paresDeMarca().length,
          () => confereMarcas().catch(fail).finally(refresh),
        ],
      ],
      faltam = itens.filter(item => item[3]),
      emDia = itens.filter(item => !item[3]).map(item => item[0]);
    root.replaceChildren(
      ...[
        el(
          'section',
          { class: 'caixa' },
          el('b', {
            text: `${completos} de ${plural(todos.length, 'perfume completo', 'perfumes completos')}`,
          }),
          el(
            'span',
            { class: 'progresso', 'aria-hidden': 'true' },
            el('i', { style: `width:${todos.length ? (completos / todos.length) * 100 : 0}%` }),
          ),
          el('p', { class: 'suave pequeno', text: 'Completo tem foto, marca, notas e valor.' }),
        ),
        faltam.length > 0 && el('div', { class: 'opcoes' }, faltam.map(linha)),
        emDia.length > 0 &&
          el('p', { class: 'suave pequeno em-dia' }, arrow(CERTO, 18), 'Em dia: ' + emDia.join(', ')),
        el('h2', { text: 'Ocasiões' }),
        el(
          'div',
          { class: 'conta-ocasiao' },
          SAIDAS.map(ocasiao =>
            el(
              'button',
              { type: 'button', disabled: !todos.length, onclick: () => marcaOcasiao(ocasiao) },
              el('strong', {
                text: String(todos.filter(perfume => perfume.ocasioes.includes(ocasiao)).length),
              }),
              el('span', { class: 'suave', text: ocasiao }),
            ),
          ),
        ),
        el('a', { class: 'ir linha', href: '#varios' }, 'Adicionar vários perfumes', arrow(DIR, 20)),
      ].filter(Boolean),
    );
  }
  refresh();
  return { node: [topo('Organizar', 'colecao'), root], refresh };
}

// Lista dos perfumes em que falta um dado, com o campo para completar ali mesmo.
function listaDe(falta) {
  const [titulo] = FALTAS[falta],
    explica = {
      foto: 'Toque na câmera para tirar ou escolher a foto.',
      marca: 'Escreva a marca e passe para o próximo. Cada uma é salva sozinha.',
      notas: 'A IA procura pelo nome e pela marca. Toque em um perfume para digitar.',
      valor: 'Escreva quanto pagou e passe para o próximo. Cada valor é salvo sozinho.',
    }[falta],
    contagem = el('p', { class: 'suave' }),
    lista = el('div', { class: 'opcoes' }),
    acao = el('div', { class: 'bloco' }),
    marcas = el('datalist', { id: 'marcas-conhecidas' }),
    linhas = new Map(); // id -> linha na tela
  let alvo = ''; // perfume que vai receber a foto
  const arquivo = el('input', {
    type: 'file',
    accept: 'image/*',
    class: 'arq',
    tabindex: -1,
    'aria-hidden': 'true',
    onchange: async evento => {
      const foto = evento.target.files?.[0];
      evento.target.value = '';
      if (!foto) return;
      try {
        const id = await Dados.putPhoto(await shrinkPhoto(foto)),
          perfume = Dados.get(alvo);
        if (perfume) await Dados.save({ ...perfume, foto: id, recorte: null });
      } catch (erro) {
        fail(erro);
      }
    },
  });

  // Campo de marca ou de valor: salva ao sair dele, e Enter leva ao próximo.
  function campoDe(id, nome) {
    const input = el('input', {
      'aria-label': `${falta === 'marca' ? 'Marca' : 'Valor'} de ${nome}`,
      autocomplete: 'off',
      enterkeyhint: 'next',
      ...(falta === 'marca'
        ? { list: 'marcas-conhecidas', autocapitalize: 'words', placeholder: 'Marca', maxlength: 80 }
        : { inputmode: 'decimal', placeholder: 'R$ 0,00' }),
      onkeydown: evento => {
        if (evento.key !== 'Enter') return;
        evento.preventDefault();
        const campos = [...lista.querySelectorAll('input')];
        (campos[campos.indexOf(input) + 1] || document.activeElement).focus();
        if (document.activeElement === input) input.blur();
      },
      onblur: async () => {
        const texto = input.value.trim(),
          perfume = Dados.get(id);
        if (!texto || !perfume) return;
        const valor = falta === 'marca' ? texto : parseMoney(texto);
        if (Number.isNaN(valor)) {
          input.setAttribute('aria-invalid', 'true');
          return toast('Use só números no valor.');
        }
        await Dados.save({ ...perfume, ...(falta === 'marca' ? { marca: valor } : { preco: valor }) }).catch(
          fail,
        );
      },
    });
    return input;
  }

  // Linha de um perfume, com o que serve para completar.
  function linhaDe(perfume) {
    const abre = () => go('editar/' + perfume.id);
    return el(
      'div',
      { class: 'completar ' + falta },
      el(
        'button',
        { type: 'button', class: 'quem', 'aria-label': 'Editar ' + perfume.nome, onclick: abre },
        frame(perfume, 44),
        el(
          'span',
          {},
          el('b', { text: perfume.nome }),
          el('span', { class: 'suave', text: resumo(perfume) }),
        ),
        falta === 'notas' && arrow(DIR, 20),
      ),
      falta === 'foto'
        ? el(
            'button',
            {
              type: 'button',
              class: 'feito',
              'aria-label': 'Foto de ' + perfume.nome,
              onclick: () => {
                alvo = perfume.id;
                arquivo.click();
              },
            },
            arrow(CAM, 20),
          )
        : falta !== 'notas' && campoDe(perfume.id, perfume.nome),
    );
  }

  // Acrescenta e tira linhas sem mexer nas outras, para não perder o que está sendo digitado.
  function refresh() {
    const perfumes = semDado(falta),
      ids = new Set(perfumes.map(perfume => perfume.id));
    for (const [id, linha] of linhas)
      if (!ids.has(id)) {
        linha.remove();
        linhas.delete(id);
      }
    perfumes.forEach((perfume, i) => {
      if (linhas.has(perfume.id)) return;
      linhas.set(perfume.id, linhaDe(perfume));
      lista.insertBefore(linhas.get(perfume.id), lista.children[i] || null);
    });
    lista.hidden = !perfumes.length;
    contagem.textContent = perfumes.length ? explica : 'Tudo certo por aqui.';
    marcas.replaceChildren(
      ...marcasDe([...Dados.list('colecao'), ...Dados.list('desejos')])
        .filter(marca => marca.chave)
        .map(marca => el('option', { value: marca.nome })),
    );
    if (falta === 'notas')
      acao.replaceChildren(
        ...(fila
          ? [
              el(
                'section',
                { class: 'andamento', role: 'status' },
                el('h2', { text: `Procurando ${fila.feitos + 1} de ${fila.total}` }),
                el(
                  'span',
                  { class: 'progresso', 'aria-hidden': 'true' },
                  el('i', { style: `width:${(fila.feitos / fila.total) * 100}%` }),
                ),
                el('p', { text: fila.nome + '. Pode usar o resto do app.' }),
                el('button', {
                  type: 'button',
                  class: 'btn pausa',
                  disabled: fila.parar,
                  text: fila.parar ? 'Terminando este…' : 'Pausar',
                  onclick: () => {
                    fila.parar = true;
                    refresh();
                  },
                }),
              ),
            ]
          : perfumes.length
            ? [botao('', '', 'Preencher notas com IA', executar(preencheNotas))]
            : []),
      );
  }
  ouvintes.add(refresh);
  refresh();
  return {
    node: [topo(titulo, 'organizar'), contagem, arquivo, marcas, acao, lista],
    refresh,
    leave: () => ouvintes.delete(refresh),
  };
}
