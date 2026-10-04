# Fase 7 — IA

O que não existia em 2021. Só entra depois de o produto sem IA estar de pé, e é
sempre opt-in: desligado por padrão, com a chave do próprio usuário.

**Antes de começar:** resolver a pergunta em aberto do ROADMAP (chave no navegador ou
proxy). Até lá, nada desta fase é escrito.

## Tarefas

- [ ] **7.1** Configuração: campo de chave e escolha do modelo, guardados só no
      `IndexedDB` deste navegador. Sem chave, a fase inteira fica escondida
- [ ] **7.2** Nomear ids: para SVG exportado do Inkscape com `path881`, `g927`, a IA
      sugere nomes (`olho_esquerdo`, `boca`) olhando o desenho. O usuário revisa em
      lista e aplica, e o renomeio vale em todos os quadros
- [ ] **7.3** Agrupar: sugere quais elementos se movem juntos, para virarem um
      `<g>` com uma track só
- [ ] **7.4** Descrever e gerar: "faz o olho piscar em 0,3 s" produz quadros
      intermediários ou keyframes, mostrados como diferença antes de aceitar
- [ ] **7.5** Tweening: entre dois quadros, gera N intermediários com easing
      sugerido, para completar animação com poucos desenhos-chave
- [ ] **7.6** Toda sugestão é proposta, nunca aplicada sozinha. Desfazer (2.4)
      cobre a aplicação
- [ ] **7.7** A saída da IA passa pelo mesmo `sanitize` da fase 1 antes de entrar em
      qualquer quadro
- [ ] **7.8** Custo à vista: mostra o tamanho aproximado do que será enviado antes
      de enviar, e nunca envia o projeto inteiro sem o usuário ver

## Pronto quando

Com uma chave configurada, um SVG com ids `path###` volta com nomes legíveis que
aceito em bloco, e "faz o olho piscar" gera um quadro novo que aparece na timeline
como sugestão a aprovar. Sem chave, a interface é idêntica à da fase 6.

## Cuidados

- **SVG enviado a uma API sai do navegador.** Isso contradiz "sem backend, sem
  telemetria" e precisa estar dito na tela, no README e no aviso do 7.8.
- **A resposta da IA é entrada não confiável.** Vale a 7.7, e o e2e testa uma
  resposta com `<script>` para confirmar que sai limpa.
