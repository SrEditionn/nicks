# ANKOO v5 · Minimalista + PIN de 4 dígitos

A versão v5 mantém o KV e os dados existentes, o explorador de amigos e a edição por sessão. As páginas / e /amigos/ usam o mesmo visual minimalista com cartões maiores.

## Como ativar edição

No Cloudflare Pages (projeto `anko` → Configurações → Variáveis e segredos → Produção), cadastre **somente um novo segredo:** `ANKOO_ADMIN_PASSWORD`, com **exatamente quatro números** (exemplo de formato `0123`, não use esse exemplo como senha). Não publique o PIN no GitHub. O binding KV `LIST` e o segredo `ANKOO_LIST_CODE` já precisam estar configurados — são os mesmos da lista existente.

`ANKOO_SESSION_SECRET` passa a ser **opcional**. Se já existir, o sistema continua usando-o para assinar cookies. Caso contrário, o servidor usa os segredos existentes do banco junto do PIN para assinar sessões; nada disso é enviado ao navegador. O PIN de 4 números não oferece segurança forte contra pessoas que tentem adivinhá-lo. Existe um limite básico de tentativas de login por IP pelo KV, mas esse controle não é proteção infalível. Não exponha o PIN.

A sessão utiliza cookie HttpOnly, Secure e SameSite=Strict. O antigo Worker ainda aceita o código original de sincronização; mantenha-o secreto.

## Publicação

Repositório: https://github.com/SrEditionn/nicks — executar manualmente a Action **Publicar no Cloudflare Pages (manual)** para enviar a atualização ao projeto existente. Para trocar o PIN, atualize a variável de produção e execute nova implantação se necessário. O site atual não é alterado até a execução do workflow.

## Arquivos

`public/index.html`, `public/amigos/index.html`: telas minimalistas. `public/minimal.css`: CSS compartilhado. `public/main.js`, `public/amigos/app.js`: funcionalidades originais mantidas. `functions/api/auth.js` e `src/auth.js`: autenticação por PIN.

## Testes

`node tests/test-auth.mjs`, `node tests/test-list.mjs`, `node tests/test-api.mjs`, `python tests/verificar_arquivos.py`.

## Consulta de amigos: erro 401

A API primeiro tenta a paginação oficial do Roblox `/v1/users/{id}/friends/find`, sem forçar `FriendScore` (permite até 1.000 amigos quando autorizado). Se a primeira página retornar 400, 401 ou 403, tenta `/v1/users/{id}/friends`, que retorna no máximo 200 amigos. A interface informa quando os resultados são parciais. Se os dois endpoints recusarem acesso, apresenta uma mensagem clara; não utiliza cookies de login Roblox nem contorna restrições de privacidade. A correção foi testada com respostas simuladas: acesso normal, recusa 401 e fallback parcial. O funcionamento com Roblox real deve ser validado após a publicação.

## Abrir as amizades de um perfil ao adicioná-lo

Na página `/amigos/`, clicar em **Adicionar** num amigo ou no perfil de origem
salva o usuário na coleção principal e abre outra guia em `/amigos/?user=ID`.
A nova página já inicia a consulta por esse ID; a consulta da guia original
permanece aberta. O navegador determina se a guia recém-criada será
colocada em primeiro plano. Se bloquear pop-ups, a lista ainda é salva e o
site informa que é preciso autorizar novas guias para o Ankoo.


## Miniaturas de avatar 2D

As duas páginas exibem apenas **miniaturas raster estáticas** do Roblox: corpo inteiro por `/v1/users/avatar` em PNG 420×420 e rosto por `/v1/users/avatar-headshot` em PNG 150×150. Não usam `/v1/users/avatar-3d`, vídeo, modelo 3D ou visualizador animado. URLs GIF/APNG, endpoints de objetos 3D e miniaturas animadas antigas são ignorados na interface. As imagens de corpo inteiro são atualizadas pelo Worker original, que também solicita PNG 2D, com fallback no Pages.

**Limitação:** o próprio Roblox decide a pose usada na miniatura PNG. Uma pose diferente de pé reto ainda é uma **imagem 2D parada**, não um modelo 3D animado. Esta alteração não controla nem altera a pose do personagem.

## Pose alternativa "Em pé" sob demanda (v6)
O carregamento rápido de centenas de amigos não muda: busca as miniaturas públicas do Roblox em lotes.
A rota adicional GET /api/roblox?action=neutral&userId=ID **só é chamada ao clicar "Em pé"** no cartão.
Ela consulta os itens que o usuário veste, compara até 5 roupas salvas públicas (itens, cores de corpo, escalas e tipo de avatar) e só troca a imagem se uma roupa salva correspondente tiver miniatura disponível. Imagem e dados originais permanecem se não houver correspondência ou ocorrer erro.
As miniaturas de roupas são uma alternativa independente da imagem de perfil personalizada, mas **o Roblox não garante oficialmente que sejam sempre em pose neutra**. A alternativa fica só na guia atual para não gravar um visual desatualizado no banco KV.
Não é necessário token Roblox, login extra, modelos 3D ou nova variável Cloudflare. Não há requisições extras ao abrir a lista ou consultar amigos.


## Publicação automática (rota de amigos corrigida)

O projeto Pages `anko` está conectado diretamente ao GitHub `SrEditionn/nicks` (branch `main`). Em 14/10/2026, o build automático tinha o diretório de saída vazio: a Cloudflare publicava os arquivos da raiz em vez da pasta `public/`, provocando erros 404 na home e em `/amigos/?user=ID` após implantações do GitHub.

O diretório foi ajustado via API do Pages para `public` (sem alterar KV, senhas ou outras configurações). Uma atualização no GitHub agora dispara publicação automática do conteúdo correto. O workflow manual de Wrangler continua disponível, mas não é necessário para cada mudança. O teste automático consulta os URLs diretos após a implantação na Cloudflare.


## Downloader de GIFs do X

A rota `/x/` transforma mídias públicas retornadas pela API Sorsa em GIFs no navegador, sem FFmpeg instalado no servidor. O padrão é 640 px de largura e 15 FPS, com paleta de até 256 cores, duração máxima de 25 s e limite de 20 MB por arquivo. O tamanho é estimado por amostras e conferido antes de baixar. Não há redução automática de qualidade.

Use sua própria chave Sorsa. Para guardá-la entre sessões, faça login no Ankoo com o PIN de administrador, abra `/x/`, informe a chave e clique em **Salvar chave para uso privado**. A chave é criptografada no KV, em uma chave separada da coleção de nicks. Alternativamente, configure o segredo `SORSA_API_KEY` no Cloudflare Pages. A chave padrão guardada é utilizada por visitantes quando não informam uma chave própria. Apenas o administrador pode alterá-la. Há um limite aproximado de 10 consultas públicas por minuto por IP na chave compartilhada, que utiliza a cota da conta Sorsa. A chave nunca deve ser colocada no HTML, GitHub ou em um arquivo público. O proxy de mídia aceita somente URLs dos servidores do X com tickets assinados e temporários.


## Backup privado de contas seguidas do X

Rota `/backup/`, sem servidor de dados, APIs externas ou credenciais. ZIP oficial (incluindo partes following JS/JSON) é lido em um Worker com slices do arquivo, descompressão DEFLATE nativa, CRC e suporte a diretório ZIP64. CSV/TXT/JSON também são aceitos. IDs são strings; arrobas ausentes não são inventados. O armazenamento IndexedDB é local ao navegador/origem; versão original mestre é bloqueada e seu arquivo é preservado. Cada destino tem suas próprias marcações manuais. Exportações XLSX/CSV/TXT/JSON são produzidas localmente. Não há automação de follows.

Atenção: dados locais não são criptografados nem sincronizados. Exportar backups completos periodicamente. As listas originais e o histórico pessoal devem ser importados pelo usuário localmente, nunca enviados ao GitHub. O painel compacto usa Document Picture-in-Picture quando disponível e um painel fixo interno quando não. O navegador controla se a janela de perfil pode ser reutilizada. Limite de segurança de 128 MiB por parte descomprimida; arquivos ZIP com vários volumes físicos não são suportados.

Teste do gerenciador: `node tests/test-x-backup.mjs` (Node 22+; dados sintéticos, sem requisições externas).
