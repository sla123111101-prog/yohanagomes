YOHANA GOMES - SITE PARA VERCEL

ESTRUTURA DO PROJETO
A raiz do repositorio precisa conter api/, lib/, public/, package.json e vercel.json. Nao envie apenas os arquivos soltos: mantenha as pastas.

CONFIGURAR O ARMAZENAMENTO
1. Na Vercel, abra o projeto e acesse Storage.
2. Crie um Blob Store com acesso Private e conecte-o a este projeto.
3. A Vercel disponibiliza as credenciais do Blob conectado. O site usa o SDK oficial @vercel/blob; nao coloque tokens no codigo ou no GitHub.

CONFIGURAR O CODIGO DE PRIMEIRO ACESSO
1. Abra Project Settings > Environment Variables.
2. Cadastre ADMIN_SETUP_KEY com o codigo privado fornecido pelo desenvolvedor (minimo 32 caracteres). Marque Production; marque Preview tambem se quiser testar a area administrativa em previews.
3. Salve e publique novamente para a funcao receber a variavel.
4. Abra /admin/. No primeiro acesso, informe esse codigo e crie uma senha de pelo menos 12 caracteres. O nome Yohana Gomes ja esta definido.
5. Nos acessos seguintes, basta a senha. Para reabrir o primeiro acesso, confirme a senha atual e informe o mesmo codigo privado.

PAINEL E VÍDEOS
- Entre em /admin e escolha um tópico da página principal para adicionar seus vídeos.
- Para a página /videos, crie um nicho e abra-o para publicar vídeos nele.
- Cada vídeo pertence a um único destino. É possível movê-lo, removê-lo ou renomear o nicho.
- Para excluir um nicho, primeiro mova ou remova seus vídeos.
- Os vídeos antigos permanecem na abertura da página principal. Você pode movê-los pelo painel.
- Não há limite fixo de nichos ou vídeos no código. O armazenamento e o uso continuam sujeitos aos limites do plano da Vercel.
- Arquivos MP4, WebM ou MOV são enviados em partes, sem limite fixo de tamanho definido pelo site.
- O título de cada vídeo é exibido junto ao player.

PAGINA DE FOTOGRAFIAS
- A pagina publica /fotografias apresenta o portfolio do fotografo parceiro da Yohana.
- A fotografia pode ser adicionada a campanhas com Yohana como servico adicional; quando escolhida, o investimento do fotografo e somado ao orcamento total conforme o escopo.
- No painel /admin, adicione fotos JPG, PNG ou WebP sem limite fixo de quantidade ou tamanho definido pelo site. Título e descrição são opcionais.
- Cadastre ou altere o Instagram do fotografo no mesmo painel; informe o @ ou o link do perfil.
- A galeria monta automaticamente as colunas conforme a quantidade de fotos cadastradas, sem cards vazios.
- Para trocar uma imagem, remova-a no painel e envie a nova. As alteracoes aparecem na pagina publica.

SEGURANCA
- Ha uma unica conta predefinida para Yohana Gomes.
- A senha e armazenada como hash scrypt com salt, nunca em texto puro.
- O codigo de primeiro acesso fica apenas como variavel privada da Vercel.
- Os dados da conta, sessoes, tentativas de login, manifestos e arquivos de video/foto ficam num Blob Store privado. As imagens sao disponibilizadas publicamente somente pelo endpoint /api/photos.
- O site serve os videos pelo endpoint /api/media com suporte a requisicoes parciais de video.

MIGRACAO DO NETLIFY
O armazenamento do Netlify nao e compartilhado com a Vercel. Crie a conta no primeiro acesso da Vercel e envie os videos novamente pelo painel. O codigo privado de verificacao pode ser reutilizado, desde que seja cadastrado como ADMIN_SETUP_KEY na Vercel.
