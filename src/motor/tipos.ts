export interface Ponto { x: number; y: number }
export interface PontoCorpo extends Ponto { v: number }
export type Regiao = 'cabeca' | 'corpo'
export type Vista = 'frente' | 'costas'

/** Descrição numérica da roupa. Não contém imagem nem nada do rosto. */
export interface Assinatura {
  /** Um histograma por parte do corpo; null quando a parte não estava visível. */
  partes: (number[] | null)[]
}

/** Uma pessoa vista em um quadro, em pixels do vídeo. */
export interface Deteccao {
  pontos: PontoCorpo[]
  assinatura: Assinatura | null
  marcador: number | null
}

export interface ResultadoQuadro {
  pessoas: Deteccao[]
  largura: number
  altura: number
  /** Brilho médio do quadro, 0 a 255. */
  brilho: number
  /** Instante em que o quadro saiu da câmera (performance.now da página). */
  capturadoEm: number
  processamentoMs: number
}

export interface Jogador {
  nome: string
  cor: string
  frente: Assinatura | null
  costas: Assinatura | null
  marcador: number
}
