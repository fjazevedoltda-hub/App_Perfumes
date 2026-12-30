// Textos da Ajuda. Os números vêm das mesmas constantes que o app usa: se a regra mudar, o texto muda junto.
// Ao mudar uma tela, atualize aqui o assunto (temas) e a ajuda rápida (DICAS).
import { CLIMA, HORA, PONTOS, DIAS_PARADO } from './regra.js';
import { META, FORCA, MEIA_VIDA } from './aprender.js';
import { LIMITES, HORARIOS } from './clima.js';
import { PARADO } from './filtros.js';
import { LIMITE } from './fila.js';

// Número com sinal, no formato brasileiro: +4,9 ou −3.
const pontos = n =>
  (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

// Famílias de uma tabela da regra com nota igual ou maior que o mínimo (ou igual ou menor que o máximo).
const familias = (tabela, serve) =>
  Object.entries(tabela)
    .filter(([, valor]) => serve(valor))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([nome]) => nome.toLowerCase())
    .join(', ');

const extremo = (tabelas, qual) => Math[qual](...tabelas.flatMap(t => Object.values(t)));

// Linhas da tabela de pontos: [sinal, explicação, máximo, mínimo].
export const sinais = () =>
  [
    ['Clima que você marcou', 'Em Quando usar, na ficha', PONTOS.clima, -PONTOS.clima],
    [
      'Fragrância e clima',
      'Só se você não marcou nenhum clima',
      extremo(Object.values(CLIMA), 'max'),
      extremo(Object.values(CLIMA), 'min'),
    ],
    [
      'Horário',
      'Pela fragrância ou pela marca Noite',
      Math.max(PONTOS.noite, extremo(Object.values(HORA), 'max')),
      Math.min(PONTOS.noiteDeDia, extremo(Object.values(HORA), 'min')),
    ],
    ['Ocasião', 'Trabalho, dia a dia ou especial, em Quando usar', PONTOS.ocasiao, PONTOS.outraOcasiao],
    ['Tempo parado', 'Usado ontem desce, parado sobe', PONTOS.parado, PONTOS.ontem],
    ['Suas estrelas', '5 estrelas sobe, 1 desce', 2, -2],
    [
      'Seu hábito',
      `Cresce até ${META} usos anotados`,
      FORCA.perfume + FORCA.familia,
      -FORCA.perfume - FORCA.familia,
    ],
  ].map(([nome, explica, mais, menos]) => [nome, explica, pontos(mais), pontos(menos)]);

// Assuntos da Ajuda. Cada parte tem: t (título), x (parágrafos), l (lista), p (passos em ordem),
// tabela (mostra os pontos) e v (botão que leva à tela: [texto, endereço]).
export const temas = () => [
  {
    id: 'sugestao',
    icone:
      'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M5 19l1.400-1.400M17.600 6.400 19 5',
    titulo: 'Como a sugestão é definida',
    resumo: 'Os pontos, um por um',
    partes: [
      {
        t: 'Os pontos',
        x: ['Cada perfume soma pontos para o momento. Quem soma mais aparece primeiro.'],
        tabela: true,
        fim: 'O número verde é o máximo que o sinal soma. O vermelho é o máximo que ele tira.',
      },
      {
        t: 'Para acertar mais',
        l: [
          'Marque Quando usar na ficha dos seus preferidos. É o sinal mais forte.',
          'Dê estrelas.',
          'Toque em Usei hoje na hora de passar o perfume e responda Combinou ou Nem tanto.',
          'Preencha as notas. Sem elas, o app não sabe a fragrância.',
        ],
      },
      {
        t: 'Quente, ameno ou frio',
        x: ['O app usa a sensação térmica da sua cidade, na hora escolhida.'],
        l: [
          `Quente: ${LIMITES.calor}° ou mais.`,
          `Ameno: de ${LIMITES.ameno}° até menos de ${LIMITES.calor}°.`,
          `Frio: menos de ${LIMITES.ameno}°.`,
        ],
        fim: 'Umidade e chuva aparecem no texto, mas não mudam os pontos.',
      },
      {
        t: 'Fragrâncias em cada clima',
        x: ['Valem quando você não marcou nenhum clima no perfume.'],
        l: [
          `No calor sobem: ${familias(CLIMA.Calor, v => v >= 2)}. Descem: ${familias(CLIMA.Calor, v => v < 0)}.`,
          `No clima ameno sobem mais: ${familias(CLIMA.Ameno, v => v >= 2)}.`,
          `No frio sobem: ${familias(CLIMA.Frio, v => v >= 2)}. Descem: ${familias(CLIMA.Frio, v => v < 0)}.`,
        ],
      },
      {
        t: 'Manhã, tarde e noite',
        l: [
          `Manhã: das ${HORARIOS.manha}h às ${HORARIOS.tarde}h. Tarde: das ${HORARIOS.tarde}h às ${HORARIOS.noite}h. Noite: das ${HORARIOS.noite}h às ${HORARIOS.manha}h.`,
          `À noite sobem: ${familias(HORA.noite, v => v > 0)}.`,
          `De dia sobem: ${familias(HORA.dia, v => v > 0)}.`,
          `Se você marcou Noite, o perfume ganha ${PONTOS.noite} pontos à noite. De dia, perde ${-PONTOS.noiteDeDia}, a não ser que também tenha Dia a dia ou Trabalho.`,
        ],
      },
      {
        t: 'Tempo parado',
        l: [
          'Usado hoje ou ontem: desce, para variar.',
          `A partir do terceiro dia, sobe um pouco a cada dia, até ${DIAS_PARADO} dias.`,
          `Nunca usado: ganha ${PONTOS.nunca} ponto.`,
        ],
      },
      {
        t: 'Seu hábito',
        x: [
          'O app compara o momento de agora com os usos que você anotou: clima, período e ocasião.',
          `O peso cresce a cada uso e chega ao total com ${META}. Usos antigos valem menos: metade a cada ${Math.round(MEIA_VIDA / 30)} meses.`,
        ],
        l: [
          'Combinou vale mais do que usar sem responder.',
          'Nem tanto tira pontos.',
          'O clima e a Noite que você marca em Quando usar pesam mais do que o hábito.',
        ],
        v: ['Ver o que aprendi', 'aprendi'],
      },
      {
        t: 'Empate e ordem das linhas',
        x: ['Se dois perfumes empatam, a ordem entre eles muda a cada dia.'],
        l: [
          'Em Sugestões, nos grupos de clima e ocasião, vêm primeiro os que você marcou para aquele grupo.',
          'Depois os sem marcação. No fim, os marcados só para outros.',
        ],
      },
    ],
  },
  {
    id: 'inicio',
    icone: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
    titulo: 'Início e anotar uso',
    resumo: 'Usei hoje, Combinou e semana',
    partes: [
      {
        t: 'A sugestão do momento',
        l: [
          'Escolha Agora ou o próximo período, no alto.',
          'Ao lado, escolha para onde você vai: dia a dia, trabalho ou especial. Os perfumes marcados para essa ocasião sobem.',
          'Para marcar vários de uma vez, use Ajustes > Organizar > Ocasiões.',
          'Por que este? mostra os motivos. Ali também estão Ver outro e Não combina com este clima.',
        ],
      },
      {
        t: 'Anotar o uso',
        p: [
          'Toque em Usei hoje na hora de passar o perfume. O app guarda o clima, o período e a ocasião.',
          'No alto do Início aparece a linha Usado hoje. Responda Combinou ou Nem tanto. Responder é opcional.',
          'O cartão passa a sugerir para o próximo momento.',
          'Errou? Toque na linha Usado hoje: ali dá para corrigir, mudar a resposta ou desmarcar.',
        ],
      },
      {
        t: 'Esqueci de anotar',
        x: [
          'Toque no dia em Sua semana, no Início, e escolha o perfume. Se o uso foi antes, mude o dia nessa janela.',
        ],
      },
      {
        t: 'Atualizar o clima',
        l: [
          'O app busca o clima sozinho, uma vez por hora, enquanto está aberto.',
          'Toque na temperatura para atualizar agora.',
          'Toque no nome da cidade, no alto, para trocar. As 5 últimas ficam na lista.',
        ],
        v: ['Abrir Clima', 'clima'],
      },
      {
        t: 'Ver todas as sugestões',
        x: [
          'Toque em Ver todos, em Também combinam. Você pode organizar de 9 formas: os que mais combinam, horário, fragrância, notas, ocasião, clima, marca, tempo parado e estrelas.',
          'Em Combinam, cada perfume mostra o motivo. Os que perdem pontos ficam separados, em Combinam menos agora.',
        ],
        v: ['Abrir Sugestões', 'sugestoes'],
      },
      {
        t: 'Esquecidos',
        x: [`Mostra os perfumes sem uso há ${PARADO} dias ou mais, do mais antigo para o mais recente.`],
      },
    ],
  },
  {
    id: 'colecao',
    icone: 'M10 3h4v4h-4zM8 8h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z',
    titulo: 'Coleção e filtros',
    resumo: 'Achar, ordenar e organizar',
    partes: [
      {
        t: 'Achar um perfume',
        l: [
          'Busque por nome, marca ou nota. Não precisa de acento.',
          'Com 60 perfumes ou mais, toque em uma letra na lateral.',
          'Os atalhos mostram favoritos, nunca usados, parados e os do clima de agora. Só aparecem quando ajudam a separar. Toque de novo para desligar.',
        ],
      },
      {
        t: 'Filtrar e ordenar',
        x: [
          'O botão ao lado da busca junta tudo. Toque em um filtro, como Marca, para ver as opções: como mostrar, a ordem, marca, fragrância, quando usar, uso e estrelas. O total no alto passa a contar só o que aparece.',
        ],
        fim: 'Toque em Limpar para voltar a ver tudo.',
      },
      {
        t: 'Fotos ou lista',
        x: ['Os dois botões ao lado do total trocam a vista. Cada celular lembra a sua escolha.'],
        l: [
          'Em fotos, escolha 3 ou 2 por linha em Filtrar e ordenar.',
          'Na ordem por marca, cada marca fica em uma linha. Arraste as fotos para a esquerda para ver as outras, ou toque em Ver todos para abrir a marca inteira.',
          'Em lista, arraste a linha: à direita edita, à esquerda exclui. Arraste pouco para ver o botão, ou até passar da metade para fazer direto.',
          'Em lista aparece o valor. Toque nele para mudar, ou em Pôr valor para completar.',
        ],
      },
      {
        t: 'Esconder valores',
        x: [
          'Toque no olho ao lado do total, na Coleção ou em Desejos. Todo valor some do app neste celular, até você tocar de novo. Serve para mostrar a coleção a alguém.',
          'Os valores continuam salvos e no backup. Não é uma senha: quem tocar no olho volta a ver.',
        ],
      },
      {
        t: 'A ficha do perfume',
        l: [
          'Toque nas estrelas para dar a sua nota. Toque de novo na mesma para tirar.',
          'Toque em uma nota para ver quem mais tem. Toque em Topo, Coração ou Fundo para ver o que significa.',
          'Quando você usou mostra o dia, o clima, a ocasião e se combinou. Toque em um uso para corrigir.',
          'Toque em um valor para mudar.',
          'Marque Quando usar, fixação e projeção ali mesmo. Tudo é salvo na hora.',
          'Arraste a tela para a esquerda para ver o próximo perfume, e para a direita para o anterior. Ou use as setas embaixo.',
          'Eles seguem a lista de onde você veio: Coleção com filtro, Sugestões ou Início.',
          'Parecidos mostra os que têm notas em comum. Mesma fragrância mostra os da mesma família, sem notas iguais.',
        ],
      },
      {
        t: 'Ajustar foto',
        x: [
          'Na ficha, toque na foto. Arraste e use dois dedos até o frasco encher o quadro, e toque em Usar esta foto.',
          'A foto original continua guardada. Para desfazer, use Voltar à foto inteira.',
        ],
      },
      {
        t: 'Organizar',
        x: [
          'Na Coleção, toque em Completar quando algo faltar. Também fica em Ajustes. Mostra repetidos, o que falta preencher e marcas escritas de dois jeitos.',
          'Preencher notas com IA pode ser pausado. O que já foi preenchido fica salvo.',
        ],
        v: ['Abrir Organizar', 'organizar'],
      },
      {
        t: 'Excluir um perfume',
        x: [
          'Na Coleção em lista, arraste à esquerda. Ou, na ficha, toque no lápis. Excluir fica no rodapé da edição. O perfume sai dos dois celulares.',
        ],
      },
    ],
  },
  {
    id: 'adicionar',
    icone: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
    titulo: 'Adicionar perfumes',
    resumo: 'Um por vez ou vários',
    partes: [
      {
        t: 'Um perfume pela foto',
        p: [
          'Toque no + do menu.',
          'Tire a foto do frasco ou da caixa, ou escolha da galeria.',
          'A IA preenche nome, marca, volume e notas. Confira e salve.',
        ],
        v: ['Adicionar perfume', 'novo'],
      },
      {
        t: 'Sem foto',
        x: [
          'Toque em Digitar sem foto e escreva nome e marca. A IA procura a pirâmide sozinha. Você também pode digitar as notas.',
          'Procurar foto abre as imagens do Google com o nome e a marca. Salve a que gostar, volte ao app e toque em Colocar foto.',
        ],
      },
      {
        t: 'Vários de uma vez',
        l: [
          'No alto, escolha Já tenho (coleção) ou Quero comprar (desejos). Vale para todas as fotos da fila.',
          `Escolha até ${LIMITE} fotos, uma por perfume.`,
          'Deixe o app aberto enquanto a IA lê uma foto de cada vez.',
          'Se a cota gratuita acabar, a fila fica guardada neste celular e continua depois.',
          'Confira só os que têm dúvida. Salvar e próximo leva direto à próxima. Ali dá para mudar a lista de um perfume só.',
        ],
        v: ['Adicionar vários', 'varios'],
      },
      {
        t: 'Foto que a IA lê melhor',
        l: [
          'Mostre o rótulo inteiro, de frente e sem reflexo.',
          'Deixe só um perfume na foto.',
          'Se o frasco não tem nome, fotografe a caixa.',
        ],
      },
      {
        t: 'A IA pode errar',
        x: [
          'Confira nome, marca e notas antes de salvar. O que você digita vale mais do que a leitura da IA.',
        ],
      },
      {
        t: 'Perfume repetido',
        x: ['O app avisa quando o perfume já existe e pergunta se você tem mais de uma unidade.'],
      },
    ],
  },
  {
    id: 'desejos',
    icone:
      'M12 20S3.500 15 3.500 9.200A4.700 4.700 0 0 1 12 6.500a4.700 4.700 0 0 1 8.500 2.700C20.500 15 12 20 12 20z',
    titulo: 'Desejos',
    resumo: 'Prioridade e Comprei',
    partes: [
      {
        t: 'Montar a lista',
        x: ['Em Desejos, toque no +. Preencha o preço e a prioridade: alta, média ou baixa.'],
        v: ['Adicionar desejo', 'novo/desejos'],
      },
      {
        t: 'Vários de uma vez',
        x: [
          'Na loja, fotografe os frascos e adicione todos como desejo. Preço e prioridade ficam na conferência de cada um.',
        ],
        v: ['Adicionar vários', 'varios/desejos'],
      },
      {
        t: 'O preço mudou',
        x: [
          'Toque no preço, na lista ou na ficha, e escreva o novo. O app mostra a diferença para o anterior.',
        ],
      },
      {
        t: 'Totais',
        x: ['Cada prioridade mostra o seu total. Desejos sem preço não entram na soma.'],
      },
      {
        t: 'Comprei',
        x: [
          'Toque em Comprei e informe quanto pagou. O perfume passa para a coleção com foto e notas. Dá para desfazer logo em seguida.',
        ],
      },
      {
        t: 'Arrastar',
        l: [
          'À direita: põe na coleção. Com preço, vai direto, e o preço vira o valor pago. Sem preço, o app pergunta quanto você pagou.',
          'À esquerda: exclui o desejo. Desfazer aparece por alguns segundos.',
          'Arraste pouco para ver o botão, ou até passar da metade para fazer direto.',
          'Comece em cima da foto ou do nome. Na borda da tela, o celular entende como voltar.',
        ],
      },
      {
        t: 'Antes de comprar',
        x: ['Abra o desejo e veja Parecidos que você já tem.'],
      },
    ],
  },
  {
    id: 'backup',
    icone:
      'M7 18a4.500 4.500 0 0 1-.500-9A6 6 0 0 1 18 9.500a4.300 4.300 0 0 1 0 8.500zM12 11v5M10 14l2 2 2-2',
    titulo: 'Backup e dois celulares',
    resumo: 'Não perder nada',
    partes: [
      {
        t: 'Por que ligar',
        x: [
          'Sem backup, a coleção existe só neste celular. Se o app for apagado, ela se perde.',
          'Com o backup ligado, cada alteração vai para o seu repositório particular no GitHub.',
        ],
        v: ['Ligar o backup', 'guiado'],
      },
      {
        t: 'Usar nos dois celulares',
        p: [
          'Ligue o backup no primeiro celular.',
          'No outro, abra o app e ligue o backup com o mesmo repositório.',
          'Espere aparecer Tudo salvo. A coleção chega sozinha.',
        ],
        fim: 'Cada celular guarda a sua chave do GitHub, a do Gemini e a cidade.',
      },
      {
        t: 'Mudei o mesmo perfume nos dois',
        x: ['Vale a alteração mais recente. Os usos anotados nos dois celulares se somam.'],
      },
      {
        t: 'Juntar ou Substituir',
        l: [
          'Juntar traz o que falta e mantém o que você já tem. Na dúvida, use este.',
          'Substituir deixa a coleção exatamente como no backup, nos dois celulares.',
        ],
      },
      {
        t: 'Voltar a uma data anterior',
        p: [
          'Em Ajustes > Backup e arquivos, veja Backups anteriores e toque no dia.',
          'Escolha o horário. Cada um diz o que mudou.',
          'Escolha Juntar ou Substituir.',
        ],
        fim: 'Os backups vão acumulando no GitHub e nenhum é apagado. Restaurar cria mais um, então dá para voltar atrás.',
        v: ['Ver os backups', 'backups'],
      },
      {
        t: 'Backup em arquivo',
        x: [
          'Em Ajustes > Backup e arquivos, Salvar arquivo guarda dados e fotos em Arquivos, no OneDrive ou onde preferir. Restaurar recupera tudo.',
        ],
      },
      {
        t: 'O que não vai no backup',
        l: ['As chaves e a cidade.', 'As fotos de Adicionar vários que ainda não foram salvas.'],
      },
    ],
  },
  {
    id: 'chaves',
    icone: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
    titulo: 'Chaves e privacidade',
    resumo: 'Gemini, GitHub e clima',
    partes: [
      {
        t: 'Para que serve cada chave',
        l: [
          'Gemini: a IA que lê a foto e preenche as notas.',
          'GitHub: o backup e os dois celulares.',
          'O clima não precisa de chave.',
        ],
        v: ['Abrir Conexões', 'conexoes'],
      },
      {
        t: 'O que sai do celular',
        l: [
          'Para o Google (Gemini): a foto, o nome e a marca do perfume a identificar.',
          'Para o seu repositório particular: a coleção, os desejos, as fotos e os usos.',
          'Para o Open-Meteo: a posição aproximada da cidade, ou o nome que você buscar.',
        ],
        fim: 'No plano gratuito, o Google pode usar o que é enviado para melhorar os produtos dele. Fotografe só o frasco.',
      },
      {
        t: 'Cuidados com as chaves',
        l: [
          'Elas ficam só neste celular. Cada uma é enviada apenas ao próprio serviço.',
          'O app mostra pontos no lugar da chave. Mostrar a chave revela o texto, só para conferir.',
          'Não mande a chave a ninguém, nem em mensagem ou print.',
          'Se uma chave vazar, apague-a no site em que foi criada e crie outra.',
        ],
      },
      {
        t: 'Repositório particular',
        x: [
          'O repositório do backup precisa ser Private. Se estiver público, o app não conecta, porque qualquer pessoa veria a sua coleção.',
        ],
      },
    ],
  },
  {
    id: 'problemas',
    icone:
      'M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 17.500h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    titulo: 'Algo não funciona',
    resumo: 'Problemas comuns',
    partes: [
      {
        t: 'A IA não respondeu',
        x: [
          'O Gemini pode estar ocupado. Espere alguns minutos e toque em Tentar de novo. Enquanto isso, você pode digitar.',
        ],
      },
      {
        t: 'O limite do Gemini acabou',
        x: ['O plano gratuito tem limite por minuto e por dia. Tente mais tarde. Não ative a cobrança.'],
      },
      {
        t: 'A IA não reconheceu o perfume',
        x: ['Escreva nome e marca. Com eles, a IA procura as notas sem depender da foto.'],
      },
      {
        t: 'Chave do GitHub vencida',
        x: [
          'O app avisa no Início e em Ajustes. Com a validade informada em Conexões, avisa 10 dias antes. Crie outra chave e cole no passo a passo. Nada se perde: o que mudou fica no celular até enviar.',
        ],
        v: ['Corrigir passo a passo', 'guiado'],
      },
      {
        t: 'Aparece Falta enviar',
        x: ['Há alterações só neste celular. Confira a internet e toque em Sincronizar, em Ajustes.'],
        v: ['Abrir Ajustes', 'ajustes'],
      },
      {
        t: 'O clima não aparece',
        x: ['Toque na temperatura para tentar de novo. Sem clima, a sugestão usa os outros sinais.'],
        v: ['Abrir Clima', 'clima'],
      },
      {
        t: 'Aparece Definir cidade no Início',
        x: ['Toque ali, escreva o nome e toque na sua cidade. Ela é salva na hora.'],
        v: ['Abrir Clima', 'clima'],
      },
      {
        t: 'A versão nova não chegou',
        x: ['Em Ajustes, toque em Procurar atualização. Depois de publicar no GitHub, espere uns 2 minutos.'],
        v: ['Abrir Ajustes', 'ajustes'],
      },
      {
        t: 'Abrir pelo ícone',
        x: [
          'Use sempre o ícone da tela do celular. No iPhone, a coleção aberta no Safari é separada da coleção do ícone.',
        ],
      },
      {
        t: 'Sem internet',
        x: [
          'Você pode ver a coleção, editar e anotar usos. A IA, o clima novo e o envio do backup esperam a internet voltar.',
        ],
      },
    ],
  },
];

// Ajuda rápida, aberta pelo botão "?" de cada tela: título e passos [o quê, como].
export const DICAS = () => ({
  inicio: [
    'Como usar o Início',
    [
      ['Escolher o momento', 'Agora ou o próximo período. Ao lado, a ocasião.'],
      ['Entender a sugestão', 'Por que este? mostra os motivos.'],
      [
        'Anotar',
        'Toque em Usei hoje na hora de passar. Depois diga se combinou. Para corrigir, toque em Usado hoje.',
      ],
      ['Esqueceu um dia', 'Toque no dia, em Sua semana.'],
      ['Clima', 'Toque na temperatura para atualizar e na cidade para trocar.'],
    ],
  ],
  sugestoes: [
    'Como usar Sugestões',
    [
      ['Organizar', 'Deslize os botões do alto e escolha uma das 9 formas.'],
      ['Entender', 'Em Combinam, o motivo está embaixo do nome. Os que perdem pontos ficam no fim.'],
      ['Ler a ordem', 'Nos grupos, quem mais combina vem à esquerda.'],
      ['Ver um grupo inteiro', 'Toque em Ver, ao lado do título do grupo.'],
      ['Melhorar a ordem', 'Marque Quando usar e dê estrelas na ficha.'],
    ],
  ],
  colecao: [
    'Como usar a Coleção',
    [
      ['Achar', 'Digite nome, marca ou nota. Com 60 ou mais, há letras na lateral.'],
      ['Fotos ou lista', 'Use os botões ao lado do total. Na lista, toque no valor para mudar.'],
      ['Esconder valores', 'Toque no olho. Some em todo o app, até você tocar de novo.'],
      ['Ver mais da marca', 'Na ordem por marca, em fotos, arraste a linha para a esquerda ou toque em Ver todos.'],
      ['Arrastar na lista', 'À direita, editar. À esquerda, excluir.'],
      ['Filtrar e ordenar', 'O botão ao lado da busca. Ali também fica 2 ou 3 fotos por linha.'],
      ['Completar', 'Aparece quando falta valor, foto ou nota. Leva ao que falta.'],
    ],
  ],
  desejos: [
    'Como usar Desejos',
    [
      ['Adicionar', 'Toque no + e informe preço e prioridade.'],
      ['O preço mudou', 'Toque no preço e escreva o novo. Aparece a diferença.'],
      ['Ver totais', 'Cada prioridade mostra quanto custa o grupo.'],
      ['Comprou?', 'Toque em ✓ ou arraste à direita. Ele passa para a coleção com foto e notas.'],
      ['Desistiu?', 'Arraste à esquerda para excluir. Dá para desfazer.'],
      ['Antes de comprar', 'Abra o desejo e veja os parecidos que você já tem.'],
    ],
  ],
  ajustes: [
    'Como usar Ajustes',
    [
      ['Backup', 'Tudo salvo quer dizer que a coleção está no GitHub.'],
      ['Backup e arquivos', 'Sincronização automática, cópia em arquivo e backups anteriores.'],
      ['Conexões', 'Onde ficam as chaves do GitHub e da IA.'],
      ['Aparência', 'Automático segue o celular. A escolha vale só para este.'],
      ['Versão nova', 'Toque em Procurar atualização.'],
    ],
  ],
  ficha: [
    'Como usar a ficha',
    [
      ['Sua nota', 'Toque nas estrelas. As mais altas sobem na sugestão.'],
      ['Quando usar', 'Marque clima, horário e ocasião. É o sinal que mais pesa.'],
      ['Foto', 'Toque na foto para ajustar o quadro.'],
      ['Notas', 'Toque em uma nota para ver quem mais tem.'],
      ['Mudar dados', 'O lápis abre a edição, com foto, valores e excluir.'],
      [
        'Passar de um para outro',
        'Arraste a tela para o lado ou use as setas embaixo. Seguem a lista de onde você veio.',
      ],
    ],
  ],
  novo: [
    'Como adicionar',
    [
      ['Pela foto', 'Mostre o rótulo inteiro, de frente e sem reflexo.'],
      ['Pelo nome', 'Escreva nome e marca. A IA procura as notas.'],
      ['Conferir', 'A IA pode errar. Toque em uma linha de notas para corrigir.'],
      ['Valores', 'O valor pago entra no total da coleção e no custo por uso.'],
    ],
  ],
  varios: [
    'Como adicionar vários',
    [
      ['Já tenho ou Quero comprar', 'Escolha no alto se as fotos vão para a coleção ou para os desejos.'],
      ['Escolher', `Até ${LIMITE} fotos da galeria, uma por perfume.`],
      ['Esperar', 'Deixe o app aberto. A IA lê uma foto de cada vez.'],
      ['Conferir', 'Toque em um com dúvida, corrija e use Salvar e próximo para seguir.'],
      ['Se a cota acabar', 'A fila fica guardada neste celular e continua depois.'],
    ],
  ],
  organizar: [
    'Como organizar',
    [
      ['Ver o que falta', 'Só aparece o que tem algo a resolver. O resto fica em Em dia.'],
      ['Completar', 'Toque na linha e preencha ali mesmo, um depois do outro.'],
      ['Pausar', 'Pare a IA quando quiser. O que já foi preenchido fica salvo.'],
      ['Repetidos', 'Confira cada par: junte os iguais ou mantenha separados.'],
      ['Ocasiões', 'Toque em uma para marcar vários perfumes de uma vez.'],
      ['Marcas', 'Se a mesma marca tem dois nomes, escolha o certo.'],
    ],
  ],
  clima: [
    'Como usar o Clima',
    [
      ['Escolher a cidade', 'Escreva o nome e toque na cidade. Ela é salva na hora.'],
      ['Voltar a uma cidade', 'As 5 últimas que você usou aparecem ao abrir a tela.'],
      ['Atualizar', 'No Início, toque na temperatura. Sozinho, é uma vez por hora.'],
      ['Sem clima', 'Você pode desligar. A sugestão usa os outros sinais.'],
    ],
  ],
  aprendi: [
    'Como o app aprende',
    [
      ['Anotar', `Cada uso conta. O hábito pesa tudo com ${META} usos.`],
      ['Responder', 'Combinou faz subir em dias parecidos. Nem tanto faz descer.'],
      ['Apagar uma frase', 'Toque no X. A sua semana não muda.'],
      ['Desligar', 'O botão vale só para este celular.'],
    ],
  ],
  copias: [
    'Backup e arquivos',
    [
      ['Automático', 'Cada alteração vai sozinha para o seu repositório.'],
      ['Salvar arquivo', 'Guarda dados e fotos em Arquivos ou onde preferir.'],
      ['Restaurar', 'Recupera tudo de um arquivo salvo.'],
      ['Backups anteriores', 'Toque em um dia para voltar a ele.'],
    ],
  ],
  backups: [
    'Como usar os backups',
    [
      ['Achar o dia', 'Cada linha é um dia, com o último backup dele. Desça para ver os mais antigos.'],
      ['Escolher o horário', 'Toque no dia. Cada horário diz o que mudou.'],
      ['Restaurar', 'Juntar traz o que falta. Substituir deixa tudo como estava, nos dois celulares.'],
      ['Mudou de ideia', 'Restaurar cria um backup novo. Os outros continuam na lista.'],
    ],
  ],
  conexoes: [
    'Como usar Conexões',
    [
      ['Criar a chave', 'Toque em Como criar esta chave e siga os passos.'],
      ['Mudar', 'Uma conexão pronta fica em uma linha. Toque em Mudar para trocar a chave ou remover.'],
      ['Colar', 'Cole uma vez em cada celular e toque em Testar e salvar.'],
      ['Validade', 'Informe até quando a chave do GitHub vale. O Início avisa 10 dias antes de vencer.'],
      ['Proteger', 'A chave fica só neste celular. Não mande a ninguém, nem em print.'],
    ],
  ],
});
