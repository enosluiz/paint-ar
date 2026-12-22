import type { Pista } from './motor/rastreador'
import type { Ponto } from './motor/tipos'

/** Tempo de voo da bola de tinta, em ms. */
export const VOO = 130
const VIDA = 2600

interface Mancha {
  cor: string; nasceu: number
  /** Posição relativa ao corpo atingido, para a tinta acompanhar a pessoa. */
  pista: number | null; dx: number; dy: number
  raio: number; gotas: { a: number; d: number; r: number }[]; escorre: number[]
  ultimo: { x: number; y: number; e: number }
}

export class Efeitos {
  private manchas: Mancha[] = []

  tiro(cor: string, agora: number, pista: Pista | null, ponto: Ponto, tamanho: number) {
    const e = pista?.corpo.escala ?? tamanho
    this.manchas.push({
      cor, nasceu: agora, pista: pista?.id ?? null, raio: pista ? 0.17 : 0.1,
      dx: pista ? (ponto.x - pista.corpo.centro.x) / e : 0, dy: pista ? (ponto.y - pista.corpo.centro.y) / e : 0,
      gotas: Array.from({ length: 11 }, (_, i) => ({ a: (i / 11) * 6.28 + Math.random() * 0.5, d: 1.05 + Math.random() * 0.9, r: 0.1 + Math.random() * 0.22 })),
      escorre: pista ? [-0.5, 0.05, 0.55].map(() => 0.6 + Math.random() * 1.6) : [],
      ultimo: { x: ponto.x, y: ponto.y, e },
    })
    if (this.manchas.length > 24) this.manchas.shift()
  }

  /** `px`: ponto do vídeo para ponto da tela; `k`: escala; `boca`: de onde sai a bola. */
  desenhar(c: CanvasRenderingContext2D, agora: number, pistas: Pista[], px: (p: Ponto) => Ponto, k: number, boca: Ponto) {
    this.manchas = this.manchas.filter(m => agora - m.nasceu < VOO + (m.pista === null ? 500 : VIDA))
    for (const m of this.manchas) {
      const p = m.pista === null ? null : pistas.find(p => p.id === m.pista)
      if (p) {
        const e = p.corpo.escala, dt = Math.min(120, agora - p.vistoEm)
        m.ultimo = { x: p.corpo.centro.x + p.vel.x * dt + m.dx * e, y: p.corpo.centro.y + p.vel.y * dt + m.dy * e, e }
      } else if (m.pista !== null && agora - m.nasceu > VOO + 400) { m.nasceu = -1e9; continue } // saiu de cena
      const q = px(m.ultimo), t = agora - m.nasceu
      c.fillStyle = m.cor
      if (t < VOO) {
        const f = t / VOO
        c.beginPath(); c.arc(boca.x + (q.x - boca.x) * f, boca.y + (q.y - boca.y) * f, 20 - 13 * f, 0, 7); c.fill()
        continue
      }
      const s = t - VOO, total = m.pista === null ? 500 : VIDA
      const R = Math.max(m.raio * m.ultimo.e * k, 9) * (0.6 + 0.4 * Math.min(1, s / 90))
      c.globalAlpha = Math.min(1, ((total - s) / total) * 3) * 0.94
      c.beginPath()
      m.gotas.forEach((g, i) => {
        const g2 = m.gotas[(i + 1) % m.gotas.length], r = R * (0.72 + g.r)
        const x = q.x + Math.cos(g.a) * r, y = q.y + Math.sin(g.a) * r, am = (g.a + g2.a + (g2.a < g.a ? 6.28 : 0)) / 2
        if (!i) c.moveTo(x, y)
        c.quadraticCurveTo(q.x + Math.cos(am) * R * 1.15, q.y + Math.sin(am) * R * 1.15,
          q.x + Math.cos(g2.a) * R * (0.72 + g2.r), q.y + Math.sin(g2.a) * R * (0.72 + g2.r))
      })
      c.fill()
      for (const g of m.gotas) {
        const d = R * g.d * Math.min(1, s / 120)
        c.beginPath(); c.arc(q.x + Math.cos(g.a) * d, q.y + Math.sin(g.a) * d, R * g.r * 0.7, 0, 7); c.fill()
      }
      c.strokeStyle = m.cor; c.lineCap = 'round'; c.lineWidth = R * 0.2
      m.escorre.forEach((alt, i) => {
        const x = q.x + (i - 1) * R * 0.5
        c.beginPath(); c.moveTo(x, q.y); c.lineTo(x, q.y + R * (0.6 + alt * Math.min(1, s / 1600))); c.stroke()
      })
      c.globalAlpha = 1
    }
  }
}
