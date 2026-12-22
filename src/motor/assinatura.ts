import type { Assinatura, PontoCorpo, Ponto } from './tipos'
import * as G from './geometria'

const N_MATIZ = 12, N_CINZA = 5
const TAM = N_MATIZ * 2 + N_CINZA
/** Só o tronco: pernas e pés ficam fora do quadro com facilidade. */
export const PARTES = ['Peito', 'Cintura'] as const
const PESOS = [0.5, 0.5]

const suave = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export interface Luz { r: number; g: number; b: number; brilho: number }

/** Estima a cor e a força da luz da cena, para descontá-las da roupa. */
export function medirLuz(d: Uint8ClampedArray): Luz {
  let r = 0, g = 0, b = 0, n = 0
  for (let i = 0; i < d.length; i += 4 * 37) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++ }
  r /= n; g /= n; b /= n
  const brilho = 0.3 * r + 0.59 * g + 0.11 * b
  const m = (r + g + b) / 3 || 1
  // Correção parcial: a cena pode ser mesmo colorida (parede, gramado).
  const ganho = (c: number) => Math.min(1.5, Math.max(0.67, (m / Math.max(c, 1)) ** 0.8))
  const forca = Math.min(1.8, Math.max(0.7, 115 / Math.max(brilho, 1)))
  return { r: ganho(r) * forca, g: ganho(g) * forca, b: ganho(b) * forca, brilho }
}

function somarPixel(h: Float32Array, r: number, g: number, b: number) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min
  const l = Math.min(255, 0.3 * r + 0.59 * g + 0.11 * b)
  const croma = suave(0.12, 0.6, c / Math.max(max, 40)) * suave(25, 70, max)
  if (croma > 0) {
    let hue = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4
    hue = (hue / 6) * N_MATIZ
    const i0 = Math.floor(hue) % N_MATIZ, f = hue - Math.floor(hue), i1 = (i0 + 1) % N_MATIZ
    const claro = suave(50, 170, l)
    h[i0 * 2] += croma * (1 - f) * (1 - claro)
    h[i1 * 2] += croma * f * (1 - claro)
    h[i0 * 2 + 1] += croma * (1 - f) * claro
    h[i1 * 2 + 1] += croma * f * claro
  }
  const p = (l / 256) * (N_CINZA - 1), j = Math.floor(p), f = p - j
  h[N_MATIZ * 2 + j] += (1 - croma) * (1 - f)
  h[N_MATIZ * 2 + j + 1] += (1 - croma) * f
}

/** Extrai as cores do tronco. `esc` converte pixels do vídeo para a imagem dada. */
export function extrairAssinatura(img: ImageData, luz: Luz, p: PontoCorpo[], esc: number): Assinatura | null {
  const { width: W, height: H, data } = img
  const amostras: Ponto[][] = [[], []]
  const ok = (...is: number[]) => is.every(i => p[i].v > 0.45)
  const mix = (a: Ponto, b: Ponto, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

  if (ok(G.OMBRO_E, G.OMBRO_D)) {
    // Grade dentro do tronco, recuada das bordas para não pegar o fundo.
    for (let i = 0; i < 18; i++) for (let j = 0; j < 14; j++) {
      const t = 0.08 + (i / 17) * 0.84, s = 0.14 + (j / 13) * 0.72
      amostras[i < 9 ? 0 : 1].push(mix(mix(p[G.OMBRO_E], p[G.QUADRIL_E], t), mix(p[G.OMBRO_D], p[G.QUADRIL_D], t), s))
    }
  }
  const partes = amostras.map(pts => {
    const h = new Float32Array(TAM)
    let n = 0
    for (const q of pts) {
      const x = Math.round(q.x * esc), y = Math.round(q.y * esc)
      if (x < 0 || y < 0 || x >= W || y >= H) continue
      const i = (y * W + x) * 4
      somarPixel(h, data[i] * luz.r, data[i + 1] * luz.g, data[i + 2] * luz.b)
      n++
    }
    return n >= pts.length * 0.6 && n >= 30 ? Array.from(h, v => v / n) : null
  })
  return partes[0] && partes[1] ? { partes } : null
}

/** Semelhança de 0 a 1 entre duas roupas. As faixas suaves já dão tolerância à luz. */
export function semelhanca(a: Assinatura, b: Assinatura): number {
  let s = 0, w = 0
  for (let i = 0; i < PESOS.length; i++) {
    const p = a.partes[i], q = b.partes[i]
    if (!p || !q) continue
    let bc = 0
    for (let k = 0; k < TAM; k++) bc += Math.sqrt(p[k] * q[k])
    s += bc * PESOS[i]; w += PESOS[i]
  }
  return w ? s / w : 0
}

export function media(lista: Assinatura[]): Assinatura {
  return {
    partes: PESOS.map((_, i) => {
      const ps = lista.map(a => a.partes[i]).filter((p): p is number[] => !!p)
      if (ps.length < lista.length / 2) return null
      return ps[0].map((_, k) => ps.reduce((s, p) => s + p[k], 0) / ps.length)
    }),
  }
}

/** Cor dominante de uma parte, só para mostrar na tela o que foi registrado. */
export function corDaParte(h: number[] | null): string {
  if (!h) return 'transparent'
  let k = 0
  for (let i = 1; i < TAM; i++) if (h[i] > h[k]) k = i
  if (k >= N_MATIZ * 2) { const l = 6 + ((k - N_MATIZ * 2) / (N_CINZA - 1)) * 88; return `hsl(0 0% ${l}%)` }
  return `hsl(${(k >> 1) * (360 / N_MATIZ)} 65% ${k % 2 ? 60 : 28}%)`
}
