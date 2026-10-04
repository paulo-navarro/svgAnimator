# Comandos do projeto. Toda função com um comentário `## descrição` logo acima vira
# comando do menu; funções sem ele são helpers e o menu ignora.
# (info/warn/error e as variáveis de cor vêm do ./menu.)

# Imagem usada para mexer em package.json/lock sem node no host.
# Mesma versão do Dockerfile, para o lock sair igual ao que o build instala.
NODE_IMAGE="${NODE_IMAGE:-node:26-alpine}"

## Sobe o stack de desenvolvimento (Vite com reload)
dev() {
    info "Subindo em modo dev → http://localhost:${SVGANIM_DEV_PORT:-5176}"
    docker compose --profile dev up --build
}

## Sobe o dev em background
dev_detached() { docker compose --profile dev up -d --build --wait; }

## Sobe o stack de produção (build + nginx)
prod() {
    info "Subindo em modo prod → http://localhost:${SVGANIM_PORT:-8085}"
    docker compose --profile prod up --build
}

## Sobe o prod em background
prod_detached() { docker compose --profile prod up -d --build --wait; }

## Derruba tudo (dev e prod)
down() { docker compose --profile dev --profile prod --profile tools --profile e2e down; }

## Acompanha os logs do stack em execução
logs() { docker compose --profile dev --profile prod logs -f --tail 50; }

## Mostra o status dos containers
ps() { docker compose --profile dev --profile prod ps -a; }

## Rebuild das imagens de produção sem subir
build() { docker compose --profile prod build; }

## Vitest (core), num container descartável
tests() { docker compose --profile tools run --rm --build tools "$@"; }

## tsc --noEmit no projeto inteiro
typecheck() { docker compose --profile tools run --rm --build tools npx tsc --noEmit; }

## Playwright (Chromium, Firefox e WebKit) contra o dev; sobe o dev sozinho
e2e() { docker compose --profile dev --profile e2e run --rm --build e2e; }

## Mede em que motores o CSS anima d, cx, x e transform (uma linha COMPAT por motor)
compat() {
    docker compose --profile dev --profile e2e run --rm --build e2e npx playwright test e2e/compat.spec.ts --reporter=list
}

# O node_modules do container é volume anônimo: o --build sozinho reaproveita o antigo, então a
# imagem teria o pacote novo e o container não. Daí o --renew-anon-volumes.
## Adiciona pacote: ./menu add <pacote> [--dev]
add() {
    local pkg="${1:-}" dev=""
    [[ -n "$pkg" ]] || { warn "uso: ./menu add <pacote> [-D|--dev]"; return 1; }
    [[ "${2:-}" == "-D" || "${2:-}" == "--dev" ]] && dev="--save-dev"
    docker run --rm --user "$(id -u):$(id -g)" -e npm_config_cache=/tmp/.npm \
        -v "$PWD:/app" -w /app "$NODE_IMAGE" \
        npm install --package-lock-only $dev "$pkg"
    docker compose --profile dev up -d --build --renew-anon-volumes frontend
}
