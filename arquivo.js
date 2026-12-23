// Backup em arquivo: um único .json com os perfumes e as fotos
import { toB64, fromB64, stamp, IS_IOS } from './util.js';
import * as Dados from './dados.js';

// Montado antes do toque em Salvar: o iPhone só abre o menu Compartilhar logo após o toque.
export async function build() {
  const registros = Dados.all().filter(p => !p.excluido),
    nesteCelular = await Dados.photoIds();
  const partes = [
    JSON.stringify({
      app: 'meus-perfumes',
      schema: Dados.SCHEMA,
      salvo: new Date().toISOString(),
      perfumes: registros,
    }).slice(0, -1),
    ',"fotos":{',
  ];
  let totalDeFotos = 0;
  for (const id of new Set(registros.map(p => p.foto).filter(Boolean)))
    if (nesteCelular.has(id)) {
      const foto = await Dados.getPhoto(id);
      if (foto) partes.push(`${totalDeFotos++ ? ',' : ''}"${id}":"${toB64(foto)}"`);
    }
  partes.push('}}');
  return {
    file: new File(partes, `backup-perfumes-${stamp()}.json`, { type: 'application/json' }),
    perfumes: registros.length,
    fotos: totalDeFotos,
  };
}

// Entrega o arquivo: menu Compartilhar no iPhone, download nos outros.
// Devolve a mensagem para mostrar, ou '' se a pessoa cancelou.
export async function deliver(file) {
  const paraCompartilhar =
    IS_IOS &&
    [file, new File([file], file.name, { type: 'text/plain' })].find(f =>
      navigator.canShare?.({ files: [f] }),
    );
  if (paraCompartilhar) {
    try {
      await navigator.share({ files: [paraCompartilhar] });
      return 'Backup salvo.';
    } catch (erro) {
      if (erro?.name === 'AbortError') return '';
    }
  }
  const url = URL.createObjectURL(file),
    link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return IS_IOS
    ? 'Confira se o arquivo apareceu em Downloads, no app Arquivos. Se não, toque em Salvar de novo.'
    : 'Backup salvo em Downloads.';
}

// Lê um arquivo de backup. Devolve {perfumes, ignored, photos}.
// photos() grava as fotos que faltam e devolve quantas estavam danificadas.
export async function read(file) {
  let conteudo;
  try {
    conteudo = JSON.parse(await file.text());
  } catch {
    throw Error('Não consegui ler este arquivo. Escolha um backup do Meus Perfumes (.json).');
  }
  const lido = Dados.parseCollection(conteudo),
    fotos = conteudo.fotos && typeof conteudo.fotos === 'object' ? conteudo.fotos : {};
  return {
    ...lido,
    photos: async () => {
      const nesteCelular = await Dados.photoIds();
      let ruins = 0;
      for (const perfume of lido.perfumes)
        if (perfume.foto && !nesteCelular.has(perfume.foto) && typeof fotos[perfume.foto] === 'string') {
          try {
            await Dados.putPhoto(fromB64(fotos[perfume.foto]), perfume.foto);
          } catch (erro) {
            if (erro?.name === 'QuotaExceededError') throw erro;
            ruins++;
          }
        }
      return ruins;
    },
  }; // foto danificada: o perfume entra sem ela
}
