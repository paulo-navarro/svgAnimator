# Fase 5 — Exportar

Levar a animação para fora do navegador de SVG: GIF, vídeo e imagens.

## Tarefas

- [ ] **5.1** Renderizador de quadros: dado o tempo `t`, devolve um bitmap. Usa o
      preview com a animação pausada em `t` (Web Animations API) desenhada num
      `<canvas>` por `<img>` de blob
- [ ] **5.2** Taxa e tamanho configuráveis: 12, 24 ou 30 fps; largura e altura com
      proporção travada; fundo transparente ou cor
- [ ] **5.3** GIF com `gifenc`, num Web Worker para não travar a tela. Barra de
      progresso e botão de cancelar
- [ ] **5.4** WebM com `MediaRecorder` sobre `canvas.captureStream`. Lembrar que a
      duração real do vídeo é a do relógio, então a captura roda em tempo real
- [ ] **5.5** Sequência de PNGs em ZIP, um por quadro. Nome com zero à esquerda
      (`frame_0001.png`)
- [ ] **5.6** Sprite sheet: grade de quadros num PNG só, mais um trecho de CSS
      (`steps()`) para tocar
- [ ] **5.7** Aviso de tamanho antes de exportar ("GIF de 480 quadros, uns 40 MB")
- [ ] **5.8** Teste: exportar a fixture em GIF e conferir número de quadros, dimensão
      e delay pelo cabeçalho do arquivo

## Pronto quando

Baixo o mesmo projeto em GIF, WebM, ZIP de PNGs e sprite sheet, e o GIF abre no
visualizador do sistema tocando na velocidade certa.

## Cuidados

- **GIF só tem 256 cores e 1 bit de transparência.** Gradiente vira degradê
  serrilhado. A tela avisa, e sugere WebM quando o projeto tem gradiente ou
  `opacity`.
- **Canvas contaminado:** desenhar SVG com imagem externa marca o canvas como
  cross-origin e bloqueia a leitura. O sanitizador já tira `href` externo, e a 5.1
  confere que isso continua valendo.
- **Lottie fica em [Depois](later.md).** A conversão de CSS para Lottie perde
  propriedades e não cabe numa fase de exportação simples.
