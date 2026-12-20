# XR18 Buses — Aplicação de retorno de palco

## Primeiros passos de desenvolvimento

O repositório contém uma base inicial React/Vite e Node.js/Express. É necessário Node.js 20 ou superior e npm:

```bash
npm install
npm run dev
```

Acesse o endereço local informado pelo Vite. O frontend encaminha `/api` ao backend local na porta 3000. Para executar o teste inicial e gerar a versão de frontend:

Configure o endereço da mesa no arquivo `.env` na raiz do projeto, usando `.env.example` como referência:

```dotenv
XR18_HOST=192.168.10.20
```

Substitua pelo IP ou nome DNS real da XR18 e reinicie o servidor após alterar o arquivo. O `.env` não é versionado. Ao abrir a página, o servidor envia uma consulta OSC `/info` por UDP na porta 10024 e informa se recebeu resposta em até dois segundos. A verificação é repetida a cada dez segundos enquanto a página estiver aberta; também é possível solicitá-la pelo botão **Verificar novamente**. Essa consulta é somente de leitura; a validação com a mesa física ainda é necessária.

A tela também consulta, sob demanda, os valores normalizados dos envios dos canais 1 a 18 para o bus selecionado. Valores ausentes são mostrados como sem resposta, nunca como zero. A porcentagem representa o valor normalizado do protocolo, não decibéis; o mapeamento e as respostas devem ser validados na XR18 física antes de uso operacional.

Nomes e cores são consultados diretamente na mesa ao abrir a tela e ao selecionar **Atualizar dados**; não são recuperados do arquivo de configuração. Informações sem resposta são indicadas como indisponíveis, e nomes vazios como não definidos. As cores invertidas são apresentadas com a mesma cor básica, sem reproduzir a inversão do visor. As entradas 17 e 18 compartilham o nome e a cor do retorno auxiliar estéreo. Os endereços e o mapeamento, inclusive os níveis dessas entradas, ainda precisam ser validados na XR18 física.

Para atualizar nomes, cores e níveis após uma alteração feita em outro controlador, use **Atualizar dados**. Não há sincronização automática entre clientes. Se uma resposta estiver ausente, verifique `XR18_HOST`, a conectividade UDP na porta 10024 e a configuração da mesa; tente novamente após corrigir o problema. A ausência de resposta não significa que o nome ou o nível esteja vazio ou zerado.

```bash
npm test
npm run build
```

Esta é apenas uma base de desenvolvimento: **não há autenticação**. Não exponha o serviço à internet ou a redes não confiáveis. Após `npm run build`, `npm start` serve a interface gerada e a API em `127.0.0.1:3000` por padrão.

### Ajuste experimental dos retornos

Os ajustes ficam desativados por padrão. Para testes controlados, configure `XR18_WRITES_ENABLED=true` no `.env` e reinicie o servidor. **Não há autenticação:** qualquer pessoa com acesso à API poderá alterar os níveis; mantenha o serviço isolado e não o exponha à internet. A configuração deve ser usada somente após avaliar os riscos para músicos e equipamentos.

Selecione o bus e ajuste o controle de um canal que tenha respondido. O nível é enviado automaticamente após uma breve pausa no movimento; durante a consulta seguinte, os controles ficam temporariamente indisponíveis. O servidor envia o nível normalizado por OSC e consulta o mesmo endereço em seguida. A leitura é apenas uma observação posterior, não uma confirmação confiável de que o comando foi aplicado ou permanecerá aplicado; outros controladores podem alterar o valor. Se não houver resposta ou ocorrer erro, o resultado é incerto: o comando pode ter sido aplicado. Confira a mesa antes de tentar novamente. O mapeamento OSC, os canais e a escala ainda precisam ser validados na XR18 física, inicialmente em condições seguras e com volumes baixos. A atualização automática entre usuários ainda não foi implementada.

Para voltar ao modo somente leitura, remova `XR18_WRITES_ENABLED` ou defina `XR18_WRITES_ENABLED=false` e reinicie o servidor. A escrita só é ativada com o valor exato `true`. Canais sem leitura de nível não permitem ajuste pela interface.

O frontend inclui uma base PWA com manifesto e aviso offline. O service worker é registrado apenas no build de produção e não armazena respostas da API nem níveis da mesa. A instalação depende do navegador, de HTTPS (ou localhost) e de validar os requisitos de ícones e distribuição em cada plataforma; ainda não foi testada em dispositivos.

### Buses habilitados em arquivo criptografado

Sem configuração adicional, os seis buses são habilitados. O arquivo permite desabilitar buses, mas **não é fonte de nomes nem cores**: nomes nele existentes são ignorados pela interface. Para configurar os buses habilitados:

1. Crie a pasta `config` e copie `config.example.json` para `config/layout.json`. Defina `"enabled": false` nos buses que não devem aparecer. Itens omitidos mantêm o padrão. O formato legado ainda exige um campo `name` nos itens informados, mas seu valor não é exibido.
2. Gere uma chave aleatória de 32 bytes com `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` e coloque-a em `XR18_CONFIG_KEY` no `.env` ou no ambiente do serviço. Proteja a saída exibida no terminal.
3. Execute `npm run config:encrypt -- config/layout.json config/layout.enc`. O comando não sobrescreve arquivos existentes.
4. Defina `XR18_CONFIG_FILE=config/layout.enc` no `.env` e reinicie o servidor a partir da raiz do projeto.

O arquivo usa AES-256-GCM com autenticação de integridade. Faça backup protegido do arquivo cifrado **e da chave separadamente**: sem a chave não será possível recuperar a configuração. A versão em texto claro também contém os nomes; mantenha-a com acesso restrito ou remova-a de forma segura após criar o arquivo cifrado. A pasta `config` e o `.env` não devem ser enviados ao Git. Se o arquivo ou a chave configurados forem inválidos, o servidor não inicia; ele não substitui silenciosamente a configuração por valores padrão.

**Documento de proposta do MVP**  
**Versão:** 0.1  
**Status:** Para revisão

## 1. Visão geral

Aplicação web para que vocais e músicos possam visualizar e ajustar os retornos de palco de uma mesa Behringer XR18 usando celular ou computador. A interface será responsiva e instalável como PWA.

No MVP, qualquer usuário autenticado poderá selecionar e ajustar qualquer bus habilitado. As alterações são compartilhadas: quando alguém altera um retorno, os demais usuários conectados devem ver o estado atualizado.

## 2. Objetivos do MVP

- Facilitar o ajuste dos retornos durante ensaios e apresentações.
- Oferecer uma interface clara, adequada para dispositivos móveis.
- Permitir instalação da aplicação como PWA.
- Comunicar-se com a XR18 por meio de um servidor na rede local.
- Manter a configuração em arquivo criptografado, sem banco de dados.
- Disponibilizar o acesso web por domínio privado e HTTPS.

## 3. Escopo funcional

### Incluído

- Frontend em React.
- Backend em Node.js.
- Comunicação backend–XR18 por OSC sobre UDP na rede local.
- Autenticação de usuários.
- Listagem e seleção de buses habilitados.
- Visualização e ajuste dos níveis de envio dos canais ao bus selecionado.
- Atualização da interface quando outro usuário altera os controles.
- Indicadores de estado e erro de conexão.
- PWA responsiva e instalável em dispositivos compatíveis.
- Configuração em arquivo criptografado, sem banco de dados.

### Fora do escopo inicial

- Banco de dados.
- Aplicativos nativos para iOS ou Android.
- Permissões exclusivas por músico ou bus.
- Interface web de administração da configuração.
- Controle direto da XR18 pelo navegador.

## 4. Arquitetura proposta

```text
Celular / computador
        │
        │ HTTPS
        ▼
Cloudflare → pfSense / HAProxy → Backend Node.js
                                      │
                                      │ OSC / UDP na rede local
                                      ▼
                                    XR18
```

O navegador comunica-se com o backend, e não diretamente com a mesa. O backend valida as solicitações, envia os comandos OSC à XR18 e distribui atualizações aos clientes conectados.

O tráfego OSC deve permanecer na rede local. O acesso externo, se habilitado, deve expor somente os serviços web necessários através de HTTPS e autenticação.

## 5. Equipamento e canais

A mesa-alvo é uma Behringer XR18, com 18 entradas: 16 entradas XLR/P10 e 2 entradas P10. A aplicação deverá permitir configurar nomes amigáveis para os canais usados na interface.

A XR18 disponibiliza buses auxiliares que podem ser utilizados como mixes de retorno. A quantidade e os nomes dos buses ativos no MVP ainda serão definidos. A interface deve deixar evidente qual bus está selecionado antes de permitir alterações.

## 6. Configuração e criptografia

A configuração será armazenada em um arquivo local criptografado. Ela poderá incluir:

- Endereço IP da XR18 e parâmetros de conexão necessários.
- Nomes e identificação dos canais.
- Buses habilitados e nomes apresentados aos usuários.
- Dados e parâmetros necessários à autenticação.

A chave de criptografia não deve ser armazenada junto ao arquivo cifrado. Deve ser fornecida ao serviço por variável de ambiente ou mecanismo seguro equivalente. O projeto deverá documentar backup e recuperação do arquivo e da chave.

No MVP, alterações podem ser feitas manualmente e aplicadas por recarga ou reinício controlado do serviço. Uma interface administrativa poderá ser considerada posteriormente.

## 7. Autenticação e acesso

Todos os usuários autenticados terão acesso aos buses habilitados. Não haverá associação exclusiva de usuário a bus no MVP.

O método de autenticação ainda precisa ser escolhido:

- contas individuais configuradas no arquivo; ou
- credencial/código de acesso compartilhado.

O domínio privado e o HTTPS não substituem autenticação. O backend deve validar as solicitações antes de enviar comandos à XR18.

## 8. Requisitos funcionais

1. Usuário autenticado pode consultar os buses habilitados.
2. Usuário pode selecionar um bus e visualizar os níveis atuais dos canais nesse bus.
3. Usuário pode ajustar o nível de envio de um canal para o bus selecionado.
4. Alterações de outros usuários são refletidas para os clientes conectados.
5. A aplicação informa indisponibilidade do backend ou da XR18.
6. A interface não deve apresentar valores como confirmados quando a comunicação falhar.
7. A aplicação pode ser instalada como PWA em dispositivos compatíveis.

## 9. Requisitos técnicos e operacionais

- O backend deve estar na rede local da XR18 ou possuir conectividade de rede até ela.
- A comunicação OSC e os endereços de controle da XR18 devem ser validados em teste antes de fechar o mapeamento da interface.
- O servidor deve tratar perda de conexão e reconexão à mesa.
- O serviço deve registrar erros de conexão e comandos inválidos sem expor segredos nos logs.
- A configuração e a chave devem ter cópias de segurança com acesso restrito.
- O proxy HTTPS deve encaminhar corretamente as conexões necessárias à comunicação em tempo real entre navegador e backend.

## 10. Decisões pendentes

1. Quantos buses serão habilitados no MVP e quais serão seus nomes?
2. A autenticação será por contas individuais ou credencial compartilhada?
3. Além dos níveis de envio, o MVP incluirá mute e panorama?
4. Quais são os nomes e a ordem dos canais?
5. Onde ficará hospedado o backend Node.js e como acessará a rede da XR18?
6. Qual mecanismo será usado para guardar e recuperar a chave de criptografia?
7. O acesso será somente pela rede local/VPN ou também pela internet através do domínio?

## 11. Preparar usuário no LXC do Proxmox

As instruções abaixo assumem um container Debian ou Ubuntu. Execute os comandos no console do LXC como `root`, ou por uma conta administrativa com `sudo`. Substitua `xr18admin` pelo nome de usuário desejado.

### 11.1 Atualizar o container e instalar sudo

```bash
apt update
apt install -y sudo
```

### 11.2 Criar uma conta administrativa

```bash
adduser xr18admin
usermod -aG sudo xr18admin
```

Defina uma senha forte quando solicitado. Encerre a sessão e entre novamente como `xr18admin` para que a associação ao grupo `sudo` seja aplicada. Verifique o acesso administrativo:

```bash
sudo whoami
```

O resultado esperado é `root`. Não é recomendado usar a conta `root` diretamente para o trabalho cotidiano.

### 11.3 (Opcional) Configurar acesso SSH por chave

Gere uma chave SSH no computador cliente, caso ainda não possua uma:

```bash
ssh-keygen -t ed25519
```

Instale a chave pública no LXC. Se `ssh-copy-id` estiver disponível no cliente:

```bash
ssh-copy-id xr18admin@IP_DO_LXC
```

Alternativamente, no LXC, conectado como `xr18admin`, crie o arquivo `~/.ssh/authorized_keys` e cole nele o conteúdo da chave pública do cliente (normalmente `id_ed25519.pub`):

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
nano ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

Teste a conexão antes de fechar o console do Proxmox:

```bash
ssh xr18admin@IP_DO_LXC
```

Mantenha o SSH acessível somente pela rede administrativa/VPN e pelas regras de firewall necessárias. Não desative o acesso por senha nem altere a configuração de SSH antes de confirmar que a autenticação por chave funciona.

### 11.4 Criar uma conta dedicada para executar a aplicação

Quando o serviço for implantado, prefira executá-lo com uma conta de sistema sem login interativo, separada da conta administrativa:

```bash
adduser --system --group --home /opt/xr18buses --shell /usr/sbin/nologin xr18app
install -d -o xr18app -g xr18app -m 750 /opt/xr18buses
```

Essa conta não deve receber `sudo`. A configuração criptografada e os segredos devem ter permissões restritas; a chave de criptografia não deve ser commitada no Git nem colocada no diretório público da aplicação. A forma definitiva de disponibilizar a chave ao serviço será especificada junto com a configuração do backend.

## 12. Próximas etapas sugeridas

1. Confirmar as decisões pendentes e o mapeamento físico de canais e buses.
2. Validar comunicação OSC entre um protótipo Node.js e a XR18.
3. Definir autenticação, formato de configuração e estratégia de atualização em tempo real.
4. Implementar backend e interface móvel.
5. Validar PWA, HTTPS, proxy, reconexão e uso simultâneo por vários usuários.

---

Este documento descreve uma proposta inicial e deve ser revisado antes do início da implementação.
