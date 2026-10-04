# Fase 6 — Produção

No ar, com cara de projeto e não de rascunho.

## Tarefas

- [ ] **6.1** Imagem `prod` final: nginx com `Content-Security-Policy` restrita
      (`default-src 'self'`; `img-src 'self' blob: data:`), `X-Content-Type-Options`,
      `Referrer-Policy`, gzip e cache longo nos arquivos com hash
- [ ] **6.2** `make prod` local: sobe em `127.0.0.1:8085` e o e2e roda contra ele
- [ ] **6.3** Deploy na VPS como os outros apps: `make deploy` faz rsync e
      `docker compose --profile prod up -d --build`; nginx de borda com certbot
      (`make prod-cert`, `make prod-cert-status`)
- [ ] **6.4** PWA com `vite-plugin-pwa`: instalável e funciona sem internet, já que
      não há backend. Aviso de nova versão disponível
- [ ] **6.5** README de verdade: o que é, GIF de demonstração (gerado pela própria
      fase 5), como rodar (`make`), formato do `.svganim.json`, limitações
- [ ] **6.6** Licença escolhida (ver *Em aberto* do ROADMAP) e `LICENSE` no repo
- [ ] **6.7** GitHub Actions: `make typecheck test e2e` a cada push, em Docker
- [ ] **6.8** Página de exemplos: três projetos prontos que abrem com um clique
      (fixtures da fase 1, refeitas com desenho decente)
- [ ] **6.9** Sem telemetria e sem chamada externa. Um teste e2e falha se a página
      tentar qualquer requisição fora da própria origem

## Pronto quando

`https://<domínio>` abre, instala no celular, e com o modo avião ligado ainda deixa
subir SVGs e gerar a animação. O CI fica verde num commit limpo.

## Cuidados

- **CSP e o `<style>` do preview:** o texto do `<style>` é montado em runtime, então
  `style-src 'unsafe-inline'` pode ser inevitável. Preferir `nonce` gerado no nginx;
  se não der, documentar por que e o que o compensa (sanitização e `<img>` de blob).
- **A prévia usa `<iframe src="blob:">` e as miniaturas `<img src="blob:">`** (fase 2).
  A CSP precisa de `frame-src blob:` e `img-src 'self' blob: data:`, senão a cena e os
  quadros somem em produção e o dev não avisa. O e2e da fase 2 deve rodar também
  contra o `make prod`.
- **Rodar o `make prod` local antes de subir,** como no cripto: pega o que o dev
  esconde (caminhos, cache, CSP quebrando algo).
