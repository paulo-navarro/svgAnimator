# Fase 0 — Esqueleto ✅

Tudo de pé, nada de negócio ainda. Copiado do `Portfolio_tracker_3` o que deu, sem a
parte de banco e servidor (tabela *Versões* do [ROADMAP](../ROADMAP.md)).

## Tarefas

- [x] **0.1** Mover o código de 2021 para `legacy/` com `git mv` (`index.html`, `js/`,
      `svgAnimatorInterface.css`). Apagar `ace/` da árvore (o histórico guarda). Fica o
      `.gitignore` com `drawings/`, `node_modules/`, `dist/`, `.env`
- [x] **0.2** `make_cmd/` copiado (`colors.mk`, `cli.mk`, `make_menu.sh`) e `Makefile`
      com `.DEFAULT_GOAL := menu` e `## descrição` em todos os alvos
- [x] **0.3** `docker-compose.yml` com perfis `dev`, `prod`, `tools` e `e2e`,
      `name: svganim`. Sem banco, sem volume nomeado
- [x] **0.4** `Dockerfile` multi-stage (`dev` / `builder` / `prod`) em `node:26-alpine`;
      `prod` é `nginx:1.31-alpine` servindo o `dist/`
- [x] **0.5** TypeScript 7 com `moduleResolution: bundler` e `"types"` listado
      explicitamente (o TS 7 não carrega `@types/*` sozinho)
- [x] **0.6** Vite 8 + React 19: uma página que mostra a versão e "pronto"
- [x] **0.7** `src/core/` com um `index.ts` vazio e um teste Vitest que passa, só para
      provar a estrutura (`make test`)
- [x] **0.8** Playwright na imagem oficial, como estágio `e2e` do Dockerfile, com a
      versão igual à do `package.json` (1.63.0, sem `^`); um teste abre a página e
      confere o texto nos três motores (`make e2e`)
- [x] **0.9** `make typecheck`, `make frontend-add PKG=...`, `make logs`, `make ps`,
      `make down`
- [x] **0.10** `README.md` curto: o que é, `make` abre o menu, onde está o roadmap

## Pronto quando

Numa máquina só com Docker, `make dev` sobe em `localhost:5176`, a página abre, e
`make test` e `make e2e` passam. Sem `node` nem `npm` instalados no host.

## O que a verificação achou

- **`make test`, `make typecheck` e `make e2e` passam.** O e2e roda em Chromium,
  Firefox e WebKit (3 de 3), na imagem `mcr.microsoft.com/playwright:v1.63.0-noble`.
- **O `e2e` precisou de perfil próprio.** Ele depende do `frontend`, que é do perfil
  `dev`; com só `tools` ativo o compose recusava tudo com "depends on undefined
  service", inclusive `make test`. Agora o `e2e` é do perfil `e2e`, e o `make e2e`
  passa `dev` e `e2e`.
- **O `help` do `cli.mk` não listava alvo com dígito no nome** (`e2e`). O menu
  listava. Corrigido na cópia daqui; o `Portfolio_tracker_3` tem o mesmo defeito.
- **Dev pela LAN:** `http://192.168.15.11:5176/` responde 200, sem reescrever Host.
- **Prod testado com `make prod-detached`** (em outra porta, porque a 8085 estava
  ocupada): sobe, fica `healthy`, serve o `index.html` e o bundle com hash. A imagem
  final tem 63 MB.
- **A imagem do Playwright pesa 2,64 GB.** Vem com três navegadores e só é usada no
  `make e2e`; o resto do projeto não a puxa.
- **`make frontend-add` conferido** com um pacote que já existia: o `package.json`
  não muda, o container recria o volume anônimo e o dev volta `healthy`.
- **`node_modules/` na raiz é uma pasta vazia de dono root**, o ponto de montagem do
  volume anônimo. Está no `.gitignore` e não atrapalha; só não dá para apagá-la sem
  `sudo`.
- **O `legacy/index.html` não abria mais:** ele carregava `./ace/`, que saiu da
  árvore. Era o combinado (referência de leitura). O `legacy/` inteiro saiu na fase 2.
- **Um `pkill -f` com a porta no texto mata o próprio shell** que o chama, porque a
  linha de comando contém o padrão. Ao derrubar o servidor temporário da 8085 isso
  aconteceu; o servidor caiu do mesmo jeito.

## Cuidados

- **Bind em `0.0.0.0` no dev**, para abrir pelo IP da LAN (celular, outro PC), como
  o servidor estático de hoje. O proxy do Vite não reescreve o Host.
- **A porta 8085 é a do prod.** O servidor estático temporário que serviu o código de
  2021 já foi parado; a porta está livre para o `make prod`.
