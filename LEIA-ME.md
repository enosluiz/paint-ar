# Paint AR, Etapa 1

Um celular, cadastro corporal de 2 pessoas, tiro em cabeça e corpo, e modo de diagnóstico.

## Rodar

    npm install
    npm run modelos  # baixa os modelos do Google
    npm run dev      # desenvolvimento
    npm run build    # gera dist/

A câmera só abre em HTTPS (ou em localhost). Publique a pasta `dist` em qualquer hospedagem estática com HTTPS.
Em `.github/workflows/publicar.yml` está a publicação automática no GitHub Pages.

## Como identifica

1. EfficientDet-Lite0 acha as pessoas de tempos em tempos.
2. Pose Landmarker Lite roda no recorte de cada pessoa. Sozinho, ele perde a segunda pessoa quando as duas estão próximas.
3. `assinatura.ts` descreve as cores do peito e da cintura, descontando a luz.
4. `rastreador.ts` acompanha cada corpo e, a cada cruzamento, apaga a identidade e identifica de novo.
5. Confiança final = 65% roupa + 35% rastreamento. O marcador ArUco se sobrepõe. A bússola só desempata.

## Onde ajustar

- `rastreador.ts`: `SEM_MIN`, `SEM_MAX`, `VANTAGEM`, `LIMITE_PARECIDAS`
- `geometria.ts`: tamanho da cabeça e do tronco, margem de 1,15
- `motor.ts`: `NIVEIS`, que reduzem o trabalho quando as detecções caem abaixo de 12 por segundo
- `?cpu` no endereço desliga a GPU, para comparar em aparelhos com problema

## Privacidade

Imagens e assinaturas ficam só na memória. O envio de estatísticas do MediaPipe ao Google está bloqueado em `nucleo.ts`.

## Licenças

MediaPipe: Apache-2.0. js-aruco2: MIT, em `src/motor/aruco`.

## Sons

`src/som.ts` gera os efeitos e a trilha no próprio aparelho, sem arquivos de áudio. A trilha é original.
