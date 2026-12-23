// Define a família olfativa a partir da pirâmide, no próprio celular (sem internet e sem IA)
import { norm } from './util.js';

// A palavra tem de ser inteira (no singular ou plural), salvo as marcadas com *. Termos mais longos são conferidos primeiro: "musgo de carvalho" não conta como madeira de carvalho, nem "pimenta-rosa" como rosa.
const NOTAS = {
  Cítrico:
    'bergamota limao limoes laranja mandarina tangerina toranja grapefruit pomelo lima yuzu cidra citric* petitgrain verbena capim_limao kumquat',
  Aquático:
    'marinh*=2 aquatic*=2 maritim*=2 calone=2 ozon*=2 alga=1.5 agua=1.5 brisa=1.5 sal_=1.5 lotus=.6 pepino=.8 melancia=.6',
  Aromático:
    'lavanda=2.1 lavandim=1.4 alecrim=1.4 salvia=1.3 tomilho=1.3 manjericao=1.2 hortela menta artemisia=1.2 estragao=1.2 zimbro cha_verde cha_ louro geranio=.8 cardamomo=.7 gengibre=.6 anis=.8 samambaia=1.5 absinto=1.2 coentro=.6 ervas=1.3 notas_verdes=.8 folhas=.6',
  Amadeirado:
    'cedro=1.1 sandalo=1.1 vetiver=1.1 madeira guaiaco oud=1.4 agar=1.4 agarwood=1.4 carvalho pinho cipreste cashmeran=.8 caxemira=.6 betula=.9 papiro ebano teca iso_e patchuli=.8 patchouli=.8 ambroxan=.5',
  Floral:
    'rosa=1.2 jasmim=1.1 jasmine=1.1 jasmins=1.1 tuberosa=1.4 lirio=1.2 muguet=1.2 peonia=1.2 iris=1.1 orris violeta ylang orquidea=1.1 magnolia=1.2 gardenia=1.3 fresia=1.1 heliotropio=.8 mimosa narciso=1.2 osmanthus neroli=.8 flor_de=1.1 flores=1.2 floral=1.2 florais=1.2 frangipani=1.2 camelia hibisco dalia',
  Âmbar:
    'ambar=1.2 ambar_gris=.5 labdano=1.1 ladano=.8 benjoim=1.2 resina=1.2 incenso=1.2 olibano=1.2 mirra=1.3 canela acafrao=1.1 especiarias=.8 opoponax=1.3 balsamo=1.2 noz_moscada=.5 cravo_da_india=.7 baunilha=.8 tonka=.6 pimenta=.2 cumarina=.7 estoraque=1.2',
  Frutado:
    'maca pera=1.1 pessego=1.2 framboesa=1.2 morango=1.2 amora=1.1 cassis=1.1 groselha=1.1 abacaxi=1.2 manga=1.2 lichia=1.2 ameixa cereja=1.2 figo melao coco_=.7 maracuja=1.2 roma damasco=1.1 frutas=1.3 frutad*=1.3 banana=1.2 goiaba=1.2',
  Gourmand:
    'chocolate=1.8 cacau=1.5 caramelo=1.8 cafe=1.5 praline=1.8 baunilha=.7 mel_=1.2 amendoa avela=1.4 algodao_doce=2 acucar=1.6 tonka=.5 marshmallow=2 leite=1.2 rum whisky conhaque licor=1.2 pistache=1.6 toffee=1.8 biscoito=1.8',
  Chipre: 'musgo_de_carvalho=2.2 musgo=1.6 patchuli=.4 patchouli=.4',
  Couro: 'couro=2.6 camurca=2 tabaco=1.3 alcatrao=2',
};

// palavra -> {re, soma: [[família, peso]]}. Uma palavra pode somar em mais de uma família (patchuli, baunilha, tonka).
const TERMOS = new Map(),
  // Cria (ou acha) a regra de procura de uma palavra. "_" vale como espaço e "*" aceita qualquer final.
  termo = palavra => {
    const raiz = palavra.endsWith('*'),
      texto = palavra.replace(/\*$/, '').replace(/_+$/, '').replace(/_/g, ' ');
    if (!TERMOS.has(texto))
      TERMOS.set(texto, { re: new RegExp(` ${texto}${raiz ? '[a-z]*' : '(?:s|es)?'}(?= )`, 'g'), soma: [] });
    return TERMOS.get(texto);
  };
for (const [fam, lista] of Object.entries(NOTAS))
  for (const item of lista.split(' ')) {
    const [palavra, valor] = item.split('=');
    termo(palavra).soma.push([fam, valor === undefined ? 1 : Number(valor)]);
  }
termo('pimenta_rosa'); // não é rosa nem pimenta: não soma nada
const PALAVRAS = [...TERMOS].sort((a, b) => b[0].length - a[0].length).map(item => item[1]);

// Topo conta menos: quase todo perfume abre com cítricos, e quem define a família é o coração e o fundo.
const PESO = { topo: 0.65, coracao: 1.25, fundo: 1.1 };

// Recebe {topo, coracao, fundo} e devolve o nome da família, ou '' se as notas não bastam para decidir.
export function familiaDe(notas) {
  const pontos = {};
  let achou = 0;
  for (const [nivel, peso] of Object.entries(PESO)) {
    const listaDeNotas = notas?.[nivel] || [];
    for (const nota of listaDeNotas) {
      let resto = ' ' + norm(nota).replace(/[^a-z0-9]+/g, ' ') + ' ';
      for (const { re, soma } of PALAVRAS) {
        const semATermo = resto.replace(re, ' #');
        if (semATermo === resto) continue;
        resto = semATermo;
        if (!soma.length) continue;
        achou++;
        for (const [fam, valor] of soma)
          pontos[fam] = (pontos[fam] || 0) + (valor * peso) / Math.sqrt(listaDeNotas.length);
      }
    }
  }
  const ordenadas = Object.entries(pontos).sort((a, b) => b[1] - a[1]);
  return achou >= 2 || ordenadas[0]?.[1] >= 1 ? ordenadas[0]?.[0] || '' : '';
}
