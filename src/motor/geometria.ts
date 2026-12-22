import type { Ponto, PontoCorpo, Regiao, Vista } from './tipos'

// Índices do MediaPipe Pose
export const NARIZ = 0, OMBRO_E = 11, OMBRO_D = 12, QUADRIL_E = 23, QUADRIL_D = 24
export const JOELHO_E = 25, JOELHO_D = 26, TORNOZELO_E = 27, TORNOZELO_D = 28
export const CALCANHAR_E = 29, CALCANHAR_D = 30, PONTA_E = 31, PONTA_D = 32
const ROSTO = [0, 2, 5, 7, 8] // nariz, olhos, orelhas

export const meio = (a: Ponto, b: Ponto): Ponto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
export const dist = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y)
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export interface Elipse { x: number; y: number; rx: number; ry: number; ang: number }
export interface Corpo {
  cabeca: Elipse
  tronco: Ponto[]
  centro: Ponto
  /** Distância ombros-quadris: a medida de tamanho aparente mais estável. */
  escala: number
  vista: Vista
  topo: number
  base: number
}

export function montarCorpo(p: PontoCorpo[], margem = 1.15): Corpo {
  const ombros = meio(p[OMBRO_E], p[OMBRO_D])
  const quadris = meio(p[QUADRIL_E], p[QUADRIL_D])
  const largOmbros = dist(p[OMBRO_E], p[OMBRO_D])
  // De perfil os ombros somem; agachado, o tronco encurta. Usa a maior das duas medidas.
  const escala = Math.max(dist(ombros, quadris), largOmbros * 1.1, 1)

  // "Para cima" segue o eixo do tronco, então vale para quem está inclinado.
  let ux = ombros.x - quadris.x, uy = ombros.y - quadris.y
  const n = Math.hypot(ux, uy) || 1
  ux /= n; uy /= n

  // Cabeça prevista só pelos ombros: vale de costas e com o celular na frente do rosto.
  const previsto = { x: ombros.x + ux * escala * 0.4, y: ombros.y + uy * escala * 0.4 }
  let px = 0, py = 0, soma = 0
  for (const i of ROSTO) { const w = p[i].v; px += p[i].x * w; py += p[i].y * w; soma += w }
  let cx = previsto.x, cy = previsto.y
  if (soma > 0.5) {
    // O centro do rosto fica um pouco abaixo do centro da cabeça.
    const rosto = { x: px / soma + ux * escala * 0.05, y: py / soma + uy * escala * 0.05 }
    const desvio = dist(rosto, previsto) / escala
    // Rosto longe demais do previsto é erro de detecção: perde peso.
    const peso = limitar(soma / ROSTO.length, 0, 1) * limitar(1.6 - desvio * 3, 0, 1) * 0.85
    cx += (rosto.x - cx) * peso
    cy += (rosto.y - cy) * peso
  }
  const rx = escala * 0.2 * margem
  const cabeca = { x: cx, y: cy, rx, ry: rx * 1.3, ang: Math.atan2(ux, -uy) }

  // Tronco: ombros e quadris, com largura mínima para quem está de perfil.
  const lx = -uy, ly = ux
  const meiaLarg = (a: Ponto, b: Ponto, min: number) => Math.max(dist(a, b) / 2, escala * min) * margem
  const lo = meiaLarg(p[OMBRO_E], p[OMBRO_D], 0.26), lq = meiaLarg(p[QUADRIL_E], p[QUADRIL_D], 0.24) * 1.1
  const sobe = escala * 0.04, desce = escala * 0.1 * margem
  const tronco = [
    { x: ombros.x - lx * lo + ux * sobe, y: ombros.y - ly * lo + uy * sobe },
    { x: ombros.x + lx * lo + ux * sobe, y: ombros.y + ly * lo + uy * sobe },
    { x: quadris.x + lx * lq - ux * desce, y: quadris.y + ly * lq - uy * desce },
    { x: quadris.x - lx * lq - ux * desce, y: quadris.y - ly * lq - uy * desce },
  ]
  return {
    cabeca, tronco, escala, centro: meio(ombros, quadris),
    // De frente para a câmera, o ombro esquerdo da pessoa aparece à direita da imagem.
    vista: p[OMBRO_E].x >= p[OMBRO_D].x ? 'frente' : 'costas',
    topo: cy - cabeca.ry,
    base: Math.max(p[TORNOZELO_E].y, p[TORNOZELO_D].y, p[PONTA_E].y, p[PONTA_D].y),
  }
}

export function dentroElipse(q: Ponto, e: Elipse) {
  const c = Math.cos(-e.ang), s = Math.sin(-e.ang), dx = q.x - e.x, dy = q.y - e.y
  return ((dx * c - dy * s) / e.rx) ** 2 + ((dx * s + dy * c) / e.ry) ** 2 <= 1
}

export function dentroPoligono(q: Ponto, pol: Ponto[]) {
  let dentro = false
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j]
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro
  }
  return dentro
}

export function regiaoAtingida(q: Ponto, c: Corpo): Regiao | null {
  if (dentroElipse(q, c.cabeca)) return 'cabeca'
  if (dentroPoligono(q, c.tronco)) return 'corpo'
  return null
}
