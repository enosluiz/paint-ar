# Arroto Zumbi

Jogo de realidade aumentada no navegador: zumbis mal-educados aparecem no ambiente, e você atira, recarrega e foge.

    npm install
    npm run dev      # desenvolvimento
    npm run build    # gera dist/

Câmera e sensores só funcionam em HTTPS ou em localhost. Cada envio ao ramo `main` publica no GitHub Pages.

- `src/jogo.ts`: regras e números de dificuldade, no topo do arquivo
- `src/fases.ts`: fases, chefões, latas de bônus e melhorias
- `src/zumbi.ts`: personagens e arma, montados em código com three.js
- `src/som.ts`: puns, arrotos, tiros e trilha, todos gerados no aparelho
- `src/sensores.ts`: câmera, giroscópio e passos

O giroscópio prende os zumbis à direção, não à posição: andar pela sala não contorna um zumbi. Por isso a fuga é marchar no lugar.
A imagem da câmera não sai do aparelho.

O projeto anterior, um paintball com detecção de pessoas, está no ramo `paintball`.
