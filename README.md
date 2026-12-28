# Playbook Lab OS - Second Brain

Mapa visual e memória consultável para o workspace de uma equipe que trabalha com agentes de IA. O Second Brain varre uma pasta (notas, playbooks, projetos, skills), organiza tudo nas camadas ARMS e mostra o resultado como um grafo orbital no navegador. Junto vem o `brain.js`, uma CLI para guardar e recuperar fatos da memória sem precisar abrir arquivo por arquivo.

![Grafo orbital do Second Brain com as camadas Applications, Routines, Memory e Skills](docs/images/hero.png)

![Node.js](https://img.shields.io/badge/Node.js-sem_depend%C3%AAncias-339933?logo=nodedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)
![Markdown](https://img.shields.io/badge/mem%C3%B3ria-Markdown-000000?logo=markdown&logoColor=white)
![Licença](https://img.shields.io/badge/licen%C3%A7a-CC_BY_4.0-lightgrey)

## Veja funcionando

O grafo de um workspace de exemplo (a empresa fictícia Rota Verde Snacks): passar o mouse num departamento, trocar o layout entre Hex, Rings e Force, abrir as pastas com Expand all e ver a legenda com a contagem por camada ARMS e por departamento.

![Grafo do Second Brain: departamentos, layouts e legenda](docs/images/gifs/grafo.gif)

## Por que existe

Empresas que crescem rápido espalham conhecimento por todo lado: playbooks de vendas, informações de clientes, scripts de automação, rotinas comerciais. O Second Brain junta isso numa base só, legível para pessoas e para copilotos de IA, e deixa claro o que existe, onde está e com o que se liga.

## Camadas ARMS

Cada item do workspace cai em uma de quatro camadas:

- **A, Applications**: ferramentas conectadas (MCPs, CLIs e APIs), como Notion, Gmail e HubSpot. Vêm de `config/apps.json`.
- **R, Routines**: tarefas agendadas e crons. Vêm de `config/routines.json`.
- **M, Memory**: arquivos de contexto (notas, playbooks, documentação, projetos), agrupados por departamento.
- **S, Skills**: capacidades dos agentes. Tudo que está nas pastas de `skillDirs` ou em pastas chamadas `skills`, `commands`, `.claude` ou `.agents`.

Os departamentos (por exemplo Sales & Clients, Marketing, Development, Learning, Memory & Infra) são definidos em `config/departments.json`, com cor, ícone e regras de classificação por prefixo de pasta ou palavra no nome do arquivo.

## O que faz

- **Grafo orbital** com quatro layouts (Rings, Force, Circle e Hex) e duas visões (por departamento ou por pastas).
- **Pastas recolhidas por padrão**: só as pastas listadas em `visibleRoots` abrem de cara; o resto vira um nó que expande com um clique.
- **Links entre notas**: os links markdown entre arquivos viram arestas do grafo.
- **Busca no workspace inteiro** pelo menu (atalho `/`), não só no que está visível.
- **Leitor de arquivos** dentro do app e botão para abrir o arquivo no computador.
- **Legenda com contagem** por camada e por departamento, que também serve de filtro.
- **Arquivos sensíveis marcados**: `.env`, `.pem`, `.key`, arquivos com `secret`, `credential` ou `apikey` no nome nunca contam como acessíveis aos agentes.
- **Ajustes visuais salvos**: o botão "Bake settings" grava as configurações do painel em `baked/`.
- **Zero dependências**: só Node.js. O servidor escuta apenas em `127.0.0.1`.

## Telas

Os prints foram tirados rodando o app localmente sobre um workspace de exemplo, com notas e projetos fictícios.

| Layout Force com o menu aberto | Legenda das camadas e departamentos |
| --- | --- |
| ![Layout Force com painel de layout, visão e busca](docs/images/layout-force-e-menu.png) | ![Legenda com contagem por camada ARMS e por departamento](docs/images/legenda-arms.png) |

| Celular | CLI de memória (`brain.js`) |
| --- | --- |
| ![Grafo no celular](docs/images/mobile.png) | ![Saída real do brain.js store e recall](docs/images/brain-cli.png) |

## Como funciona

```mermaid
flowchart LR
    CFG[config/*.json] --> SCAN
    WS[(Pasta do workspace<br/>root em workspace.json)] --> SCAN[scan.js<br/>varre, classifica em ARMS,<br/>departamentos e links]
    SCAN --> SRV[server.js<br/>127.0.0.1:5210]
    SRV -- /api/graph, /api/expand,<br/>/api/search, /api/file --> UI[public/index.html<br/>grafo no navegador]
    WS <--> BRAIN[brain.js<br/>store / recall / ask]
    BRAIN --> AG[Agente de IA<br/>ou terminal]
```

## CLI de memória (`brain.js`)

Guarda e recupera fatos da pasta de memória direto do terminal. Foi pensado para agentes: em vez de sair lendo arquivos, o agente roda um comando e recebe só o trecho relevante.

```bash
# grava a nota no formato da memória e adiciona a linha no índice
node brain.js store "Meta do time comercial para o Q3: 150 mil em novos contratos" --type project --name meta-comercial-q3

# busca pelo índice e abre só os melhores arquivos
node brain.js recall "meta comercial q3"

# monta um prompt com a evidência e copia para a área de transferência (não chama nenhuma API)
node brain.js ask "qual a meta comercial do Q3?"
```

Opções do `store`: `--type feedback|project|user|reference`, `--name slug`, `--why "..."` e `--sandbox` (grava numa pasta de teste em `.cache/`).

Em [`snippets/claude-md.md`](snippets/claude-md.md) há dois blocos prontos para colar no `CLAUDE.md` e fazer o agente usar `brain.js recall` antes de procurar arquivos na mão.

## Instalação

Precisa só do Node.js. Não há `npm install`.

### 1. Copie os modelos de configuração

No Windows (PowerShell):

```powershell
Get-ChildItem config/*.example | ForEach-Object { Copy-Item $_.FullName $_.FullName.Replace(".example", "") }
```

No Linux/macOS:

```bash
for f in config/*.example; do cp "$f" "${f%.example}"; done
```

Os arquivos `config/*.json` ficam fora do git; só os `.example` são versionados.

### 2. Aponte para o seu workspace

Em `config/workspace.json`:

- `root`: a pasta que o Second Brain vai mapear (o padrão `..` é a pasta acima deste repositório).
- `memoryDir`: onde ficam as notas de memória (ex.: `MyMemory/notes`).
- `memoryIndex`: o índice da memória. O `brain.js` procura esse arquivo **dentro** de `memoryDir`, então use só o nome (ex.: `INDEX.md`).
- `skillDirs`, `projectsDir`, `sharedPrefixes` e `visibleRoots`: pastas de skills, de projetos, pastas compartilhadas e o que aparece aberto no grafo.

Depois ajuste `departments.json`, `apps.json` e `routines.json` para a realidade do time.

### 3. Rode

```bash
node server.js
```

Abra [http://localhost:5210](http://localhost:5210). Para outra porta, use a variável `PORT`. Para gerar o grafo sem servidor: `node scan.js`.

## Estrutura

```text
server.js        servidor HTTP local e API do grafo
scan.js          varredura do workspace e classificação ARMS
brain.js         CLI de memória (store, recall, ask)
public/          interface do grafo (HTML, CSS e JS puros)
config/          modelos .example de workspace, departamentos, apps, rotinas, agentes e acessos
snippets/        blocos opcionais para o CLAUDE.md
assets/          imagens
```

## Créditos

O motor de visualização (`public/`, `server.js` e `scan.js`) é derivado do visualizador "Second Brain" de Jay E / RoboNuggets, usado sob a licença [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Detalhes em [NOTICE](NOTICE) e [LICENSE](LICENSE).

## Playbook Lab

Quer usar um segundo cérebro assim no seu time comercial, acelerar o onboarding de SDRs e dar contexto melhor aos seus agentes de IA? [Fale com a Playbook Lab](https://playbooklab.com.br).
