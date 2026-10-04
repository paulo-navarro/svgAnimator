# Depois

Sem data, sem ordem.

- **Exportar Lottie:** só um subconjunto (transform, opacity, fill, path). Vale se
  aparecer uso real
- **Pacote npm do core:** `src/core/` já não depende de React, só falta publicar
- **CLI:** `svganim frames/*.svg -o out.svg`, o core rodando em Node, dentro do Docker
- **Importar de outros editores:** Figma e Illustrator exportam SVG com estruturas
  próprias; testar e adicionar as limpezas que faltarem
- **Interpolar cor em espaço perceptual** (OKLCH) em vez de RGB
- **Camadas de áudio** na timeline, para animação com som (só no export de vídeo)
- **Compartilhar por link:** projeto comprimido no fragmento da URL, sem servidor,
  enquanto couber
- **Editar o SVG na cena:** mexer num elemento com o mouse e gerar o quadro a partir
  da mudança, em vez de exportar do Inkscape
- **Tema claro**
