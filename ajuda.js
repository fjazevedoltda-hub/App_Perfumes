// Passo a passo das chaves, mostrado dentro do app
export const AJUDA={
  github:{titulo:'Chave do GitHub',link:'https://github.com/settings/personal-access-tokens/new?name=Perfumes&contents=write',botao:'Abrir o GitHub',passos:[
    'Antes, crie o repositório: no GitHub, toque em + e em New repository. Nome: perfumes-backup. Marque Private e crie.',
    'Toque no botão abaixo e entre na mesma conta.',
    'Em Token name, escreva Perfumes. Em Expiration, escolha a validade. Quando vencer, será preciso criar outra.',
    'Em Repository access, marque Only select repositories e escolha perfumes-backup.',
    'Em Permissions, adicione Contents e mude para Read and write.',
    'Toque em Generate token, copie a chave e cole aqui no app. O GitHub só mostra a chave uma vez.'
  ]},
  gemini:{titulo:'Chave do Gemini',link:'https://aistudio.google.com/apikey',botao:'Abrir o Google AI Studio',passos:[
    'Toque no botão abaixo e entre com a conta Google deste celular.',
    'Aceite os termos, se aparecerem.',
    'Toque em Create API key.',
    'Copie a chave e cole aqui no app. Para continuar no plano gratuito, não ative a cobrança.'
  ],aviso:'No plano gratuito, o Google pode usar o que é enviado para melhorar os produtos dele. Fotografe só o frasco.'}
};
