# Fase 3 — Timeline e projeto ✅

Sair de "todos os quadros com o mesmo tempo" para controle de verdade, e guardar o
trabalho.

## Tarefas

- [x] **3.1** Modelo de tempo: cada quadro tem um **peso**, o tempo relativo do trecho que
      vai dele até o próximo (padrão 1), e o projeto tem uma **espera no fim** (padrão 0),
      o tempo em que o último quadro fica parado antes de repetir. Os percentuais dos
      keyframes saem dos pesos. Com os padrões o resultado é idêntico ao espaçamento
      igual de antes: os snapshots da fase 1 não mudaram
- [x] **3.2** Easing por trecho: os nomes do CSS, `cubic-bezier(...)` e `steps(...)`, como
      `animation-timing-function` no keyframe em que o trecho começa. Editor com
      seletor, curva desenhada com dois pontos arrastáveis e os quatro números
- [x] **3.3** Linha do tempo: um bloco por trecho, largura proporcional ao tempo, com
      marcador numerado em cada quadro e um bloco listrado para a espera. Arrastar a
      borda do bloco muda o peso (as setas do teclado também)
- [x] **3.4** Cabeça de reprodução lida da própria animação a cada quadro de tela, com
      tempo decorrido. Clicar ou arrastar na linha do tempo pausa e posiciona; botões
      para o início, o quadro-chave anterior, tocar/pausar, o seguinte e o fim
- [x] **3.5** Cascas de cebola: com a animação pausada, o quadro anterior (vermelho) e o
      seguinte (azul), em silhueta de cor sólida, atrás da cena, em relação ao quadro
      escolhido. Um controle de intensidade (10 a 100%, padrão 60%) aparece ao ligar
- [x] **3.6** `fill-mode` ("Ao terminar"), repetições e direção; "Vai e volta" é um atalho
      para `alternate`
- [x] **3.7** Casar elementos sem `id` pela posição na árvore, opção do projeto. O
      elemento ganha um `id` (`pos-1-0-2`, o caminho) que aparece no SVG gerado, e a tela
      avisa quantos foram casados e que a estrutura precisa ser igual nos quadros
- [x] **3.8** Faixas: cada propriedade animada de cada elemento com um interruptor, mais
      um por elemento. As desligadas ficam fora do CSS e continuam na lista
- [x] **3.9** Salva sozinho no IndexedDB (700 ms depois da última mudança), abre no
      projeto mais recente e lista os projetos numa janela (abrir, criar, excluir)
- [x] **3.10** Exportar e abrir `.svganim.json`: o projeto inteiro, SVGs dentro. O
      arquivo diz `format` e `version`; há uma tabela de migrações e um arquivo da versão
      1 guardado em `src/app/__fixtures__/`
- [x] **3.11** Desfazer e refazer cobrem peso, easing, espera, ordem, ajustes, faixas e o
      nome do projeto. Arrastar ou digitar é um passo só; ligar e desligar são passos
      separados

## Pronto quando

Abro o projeto, dou 3× ao primeiro trecho e `ease-out`, fecho a aba, volto e está tudo
igual (`e2e/timeline.spec.ts`: 28 casos por motor, incluindo esse). O `.svganim.json`
exportado abre num navegador limpo e o SVG gerado sai byte a byte igual.

`make test`: 140 testes. `make e2e`: 162 casos (54 por motor).

## O que a verificação achou

- **As cascas de cebola quase não apareciam** (achado de uso, não dos testes). Elas eram o
  desenho original com `sepia` e `hue-rotate` a 35% de opacidade, e o tom dependia das
  cores do desenho: sobre o fundo preto, um traço escuro ou azul sumia. Reproduzido antes de
  corrigir, com um teste que conta pixels avermelhados e azulados numa captura da cena: dava
  **zero** de cada. Agora cada vizinho é pintado de uma cor só por `feColorMatrix` (mantém a
  forma, troca a cor), e o mesmo teste passa nos três motores. O custo: a casca é uma
  silhueta, sem os detalhes de dentro. Os testes só cobrem a fixture `move`; o desenho
  que motivou o ajuste não foi medido, só visto numa captura com traço fino e cores escuras.
- **A alça de arrastar ficava debaixo do marcador do quadro.** Os dois se sobrepunham no
  meio do bloco, então quem tentasse pegar a borda clicava no marcador. O teste de
  arrastar pegou. A alça agora ocupa só a metade de baixo.
- **Ao recarregar, a cabeça de reprodução perdia o ponto** (WebKit). Ao mudar o tempo com
  a animação pausada o iframe recarrega, e nesse intervalo o documento novo já responde
  com progresso 0: a linha do tempo lia isso e sobrescrevia o ponto guardado. Agora a
  cena congela o ponto durante o recarregamento e o restaura no `load`.
- **A duração mínima estava diferente no arquivo (0,05 s) e na tela (0,1 s).** O teste
  de importação de arquivo hostil mostrou o campo com um valor que o próprio campo não
  aceita. Os dois passaram a 0,1 s.
- **Juntar tudo no histórico era o padrão errado.** Na fase 2 toda mudança de ajuste
  se juntava com a seguinte; ligar e desligar faixas em sequência virava um passo só. Agora
  quem junta é opt-in (digitar e arrastar), e checkboxes e seletores são passos separados.
- **Arrastar não acerta o valor redondo:** o percentual sai 74,9%, não 75%. Os testes
  aceitam uma faixa; o valor exato continua disponível digitando o peso.
- **O easing entra no CSS, e o texto pode vir de um arquivo importado.** Por isso o core
  só aceita uma gramática estrita (nomes, `cubic-bezier` com x entre 0 e 1, `steps`); testado
  com `ease; } body { display:none`, `url(...)`, `var(...)` e outros. Um easing inválido
  vira aviso e usa o padrão, tanto no app quanto ao abrir um arquivo.
- **O SVG de um arquivo de projeto é entrada não confiável:** ao abrir, passa pelo
  sanitizador de novo, mesmo que tenha sido gravado já limpo. Testado com `<script>`,
  `onload` e `onclick` dentro do `.svganim.json`.
- **Abrir o app não sobrescreve o que o usuário já fez:** a restauração do projeto salvo
  só vale se ele ainda não enviou nada quando a leitura do IndexedDB termina.
- **`crypto.randomUUID` não existe fora de contexto seguro** (o dev também abre por http
  na rede), então os identificadores de projeto usam data e sorteio.
- **Sem IndexedDB o app segue e diz que não vai salvar** (testado removendo
  `window.indexedDB`). O e2e de projetos roda em contextos novos, então cada teste começa
  sem nada salvo.
- **Rodar o Playwright direto com `docker compose run` sem `--build` usa a cópia velha
  dos testes.** Só o `make e2e` (que tem `--build`) é confiável; gastei uma rodada lendo
  falhas de um spec que já tinha sido corrigido.

## Limites conhecidos

- **O easing de um trecho vale de um keyframe ao seguinte que existir para o elemento.**
  Se um elemento falta num quadro, o trecho dele se estende, e o easing do quadro que
  faltou não entra.
- **Casar por posição só é confiável com a mesma estrutura em todos os quadros.** Um
  elemento a mais desloca os seguintes e casa o errado; os avisos de ausência aparecem,
  mas a decisão é do usuário.
- **O salvamento grava o projeto inteiro a cada mudança (com 700 ms de espera).** Projetos
  com muitos quadros pesados gravam MB por vez. Se a cota do navegador estourar, a tela
  diz "Não consegui salvar", sem tentar limpar nada.
- **O histórico de desfazer não é salvo:** ao reabrir, começa vazio.
- **Nome do projeto repetido é permitido;** a lista mostra data e quantidade de quadros
  para distinguir.
- **Não medi o desempenho com centenas de quadros.** O limite de importação é 300, mas a
  linha do tempo e a leitura contínua do progresso só foram vistas com poucos.
- **Safari de verdade continua sem teste** (o WebKit do Playwright não é o Safari).
