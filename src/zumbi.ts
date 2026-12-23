import * as T from 'three'

export type Tipo = 'comum' | 'corredor' | 'gordo' | 'voador' | 'chefe'
export const FICHA: Record<Tipo, { vida: number; veloc: number; alt: number; larg: number; pontos: number }> = {
  comum: { vida: 2, veloc: 0.72, alt: 1, larg: 1, pontos: 10 },
  corredor: { vida: 1, veloc: 1.15, alt: 0.86, larg: 0.78, pontos: 15 },
  voador: { vida: 2, veloc: 0.8, alt: 0.82, larg: 0.95, pontos: 25 },
  chefe: { vida: 20, veloc: 0.5, alt: 1.4, larg: 1.45, pontos: 200 },
  gordo: { vida: 5, veloc: 0.46, alt: 1.08, larg: 1.5, pontos: 30 },
}

// Sombreado de desenho animado em três tons
const degraus = new T.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, T.RedFormat)
degraus.minFilter = degraus.magFilter = T.NearestFilter; degraus.needsUpdate = true
const cor = (c: string | number, map?: T.Texture) => new T.MeshToonMaterial({ color: c, gradientMap: degraus, ...(map ? { map } : {}) })

function estampa(fundo: string, desenho: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const x = c.getContext('2d')!; x.fillStyle = fundo; x.fillRect(0, 0, 128, 128); desenho(x)
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(3, 1.5); t.colorSpace = T.SRGBColorSpace
  return t
}
const coracao = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  x.beginPath(); x.moveTo(cx, cy + r); x.bezierCurveTo(cx - r * 2, cy - r * 0.4, cx - r * 0.8, cy - r * 1.6, cx, cy - r * 0.4)
  x.bezierCurveTo(cx + r * 0.8, cy - r * 1.6, cx + r * 2, cy - r * 0.4, cx, cy + r); x.fill()
}
const M = {
  peles: ['#86bd58', '#6fae8c', '#a7b85a', '#9b8fc4'].map(c => cor(c)),
  camisas: ['#e8553d', '#3a7bd5', '#f2b632', '#e9e4d8'].map(c => cor(c)),
  cuecas: [
    cor('#fff', estampa('#fdf6ee', x => { x.fillStyle = '#e8305f'; coracao(x, 32, 36, 15); coracao(x, 96, 98, 15) })),
    cor('#fff', estampa('#ffd447', x => { x.fillStyle = '#2b0f3a'; for (const [a, b] of [[32, 32], [96, 96]]) { x.beginPath(); x.arc(a, b, 14, 0, 7); x.fill() } })),
    cor('#fff', estampa('#eef4ff', x => { x.fillStyle = '#3a7bd5'; x.fillRect(0, 20, 128, 22); x.fillRect(0, 84, 128, 22) })),
  ],
  cerebro: cor('#ff86b2'), sulco: cor('#d9558a'), olho: cor('#fffdf2'), pupila: new T.MeshBasicMaterial({ color: '#1c0a26' }),
  boca: new T.MeshBasicMaterial({ color: '#3a0d2c' }), dente: cor('#fff3c4'), lingua: cor('#f0567f'), meia: cor('#f6f1e6'),
  ouro: (() => { const m = cor('#ffc928'); m.side = T.DoubleSide; return m })(),
  sombra: new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.32, depthWrite: false }),
}
const G = {
  bola: new T.SphereGeometry(1, 20, 16), cap: new T.CapsuleGeometry(1, 1, 6, 14), caixa: new T.BoxGeometry(1, 1, 1),
  boca: new T.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), disco: new T.CircleGeometry(1, 24), rosca: new T.TorusGeometry(1, 0.32, 8, 16, 4.2),
  aro: new T.CylinderGeometry(1, 0.9, 1, 20, 1, true), cone: new T.ConeGeometry(1, 1, 8), lata: new T.CylinderGeometry(1, 1, 1, 20),
}
const peca = (pai: T.Object3D, g: T.BufferGeometry, m: T.Material, p: [number, number, number], s: [number, number, number] | number, r?: [number, number, number]) => {
  const o = new T.Mesh(g, m); o.position.set(...p); typeof s === 'number' ? o.scale.setScalar(s) : o.scale.set(...s); if (r) o.rotation.set(...r)
  pai.add(o); return o
}
const no = (pai: T.Object3D, x: number, y: number, z: number) => { const g = new T.Group(); g.position.set(x, y, z); pai.add(g); return g }
const sorteio = <A,>(l: A[]) => l[Math.floor(Math.random() * l.length)]

export type Estado = 'andando' | 'comendo' | 'satisfeito' | 'balao' | 'caindo'

export class Zumbi {
  raiz = new T.Group()
  estado: Estado = 'andando'
  t = Math.random() * 10
  tEstado = 0
  vida: number
  vidaMax: number
  dist = 8
  ang = 0
  empurrao = 0
  impulso = 0
  proxSom = 1 + Math.random() * 3
  bocaAberta = 0
  dor = 0
  voo = new T.Vector3()
  /** Altura do voo acima do chão, e a preferida deste zumbi. */
  altura = 0
  teto = 0.55 + Math.random() * 0.75
  private helice: T.Group | null = null
  private sombra: T.Mesh
  private corpo: T.Group; private cabeca: T.Group; private maxilar: T.Group
  private pernas: T.Group[]; private bracos: T.Group[]; private olhos: T.Group[]
  private barriga: T.Mesh

  constructor(public tipo: Tipo, public voa = tipo === 'voador') {
    const f = FICHA[tipo], pele = sorteio(M.peles), camisa = sorteio(M.camisas), cueca = sorteio(M.cuecas), L = f.larg
    this.vida = this.vidaMax = f.vida
    const s = peca(this.raiz, G.disco, M.sombra, [0, 0.01, 0], [0.42 * L, 0.34 * L, 1], [-Math.PI / 2, 0, 0]); s.renderOrder = -1; this.sombra = s
    const c = (this.corpo = no(this.raiz, 0, 0, 0)); c.scale.setScalar(f.alt)
    // Pernas finas, cueca e meias caídas
    this.pernas = [-1, 1].map(l => {
      const p = no(c, 0.13 * l * L, 0.62, 0)
      peca(p, G.cap, pele, [0, -0.28, 0], [0.065, 0.2, 0.065]); peca(p, G.cap, M.meia, [0, -0.47, 0], [0.074, 0.06, 0.074])
      peca(p, G.bola, pele, [0, -0.58, 0.07], [0.09, 0.055, 0.15]); return p
    })
    peca(c, G.bola, cueca, [0, 0.68, 0], [0.235 * L, 0.17, 0.2 * L])
    this.barriga = peca(c, G.bola, pele, [0, 0.86, 0.02 * L], [0.235 * L, 0.2, 0.215 * L])
    peca(c, G.bola, M.sulco, [0, 0.85, 0.232 * L], 0.018)
    peca(c, G.cap, camisa, [0, 1.05, 0], [0.225 * L, 0.13, 0.17 * L])
    for (const [x, r] of [[-0.12, 0.3], [0.03, -0.2], [0.15, 0.15]]) peca(c, G.caixa, camisa, [x * L, 0.87, 0.17 * L], [0.09, 0.12, 0.03], [-0.25, 0, r]) // barra rasgada
    // Braços esticados
    this.bracos = [-1, 1].map(l => {
      const b = no(c, 0.24 * l * L, 1.14, 0.02)
      peca(b, G.bola, camisa, [0, 0, 0.03], [0.095, 0.095, 0.12]); peca(b, G.cap, pele, [0, 0, 0.29], [0.052, 0.2, 0.052], [Math.PI / 2, 0, 0])
      peca(b, G.bola, pele, [0, 0, 0.56], [0.075, 0.05, 0.075])
      for (const d of [-0.05, 0, 0.05]) peca(b, G.cap, pele, [d, -0.02, 0.65], [0.019, 0.04, 0.019], [1.95, 0, 0])
      return b
    })
    peca(c, G.cap, pele, [0, 1.3, 0.01], [0.075, 0.08, 0.075])
    // Cabeção com o cérebro de fora
    const h = (this.cabeca = no(c, 0, 1.36, 0.03))
    peca(h, G.bola, pele, [0, 0.2, 0], [0.245, 0.225, 0.225]); peca(h, G.bola, pele, [0, 0.06, 0.05], [0.2, 0.12, 0.17])
    for (const l of [-1, 1]) peca(h, G.bola, pele, [0.25 * l, 0.15, 0], [0.045, 0.075, 0.05])
    for (const [x, y, z, r] of [[-0.09, 0.38, 0.05, 0.1], [0.08, 0.39, 0.06, 0.105], [-0.12, 0.36, -0.07, 0.1], [0.11, 0.36, -0.08, 0.1], [0, 0.42, -0.02, 0.11], [0, 0.36, 0.12, 0.085]] as const) peca(h, G.bola, M.cerebro, [x, y, z], r)
    for (const [x, y, z, r] of [[-0.09, 0.465, 0.04, 0.4], [0.09, 0.475, 0.05, 2.2], [0, 0.52, -0.04, 1.2]] as const) peca(h, G.rosca, M.sulco, [x, y, z], 0.042, [Math.PI / 2, 0, r])
    this.olhos = ([[-0.095, 0.225, 0.175, 0.088], [0.1, 0.215, 0.18, 0.064]] as const).map(([x, y, z, r], i) => {
      const o = no(h, x, y, z); peca(o, G.bola, M.olho, [0, 0, 0], r); peca(o, G.bola, M.pupila, [i ? -0.012 : 0.02, i ? 0.02 : -0.012, r * 0.86], r * 0.34); return o
    })
    peca(h, G.bola, M.boca, [0, 0.045, 0.13], [0.125, 0.05, 0.098])
    const mx = (this.maxilar = no(h, 0, 0.045, 0.03))
    peca(mx, G.boca, pele, [0, 0, 0.09], [0.155, 0.11, 0.13]); peca(mx, G.disco, M.boca, [0, 0.003, 0.09], [0.135, 0.112, 1], [-Math.PI / 2, 0, 0])
    peca(mx, G.bola, M.lingua, [0.02, 0.005, 0.13], [0.06, 0.022, 0.09])
    for (const x of [-0.08, 0.085]) peca(mx, G.caixa, M.dente, [x, 0.03, 0.175], [0.035, 0.05, 0.02])
    for (const x of [-0.035, 0.055]) peca(h, G.caixa, M.dente, [x, 0.04, 0.215], [0.042, 0.05, 0.018])
    if (tipo === 'gordo') this.barriga.scale.multiplyScalar(1.12)
    if (tipo === 'chefe') { // coroa torta e capa
      this.barriga.scale.multiplyScalar(1.15)
      if (!voa) {
        const co = no(h, 0.02, 0.46, 0); co.rotation.z = -0.14
        peca(co, G.aro, M.ouro, [0, 0.03, 0], [0.19, 0.09, 0.18])
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; peca(co, G.cone, M.ouro, [Math.cos(a) * 0.18, 0.12, Math.sin(a) * 0.17], [0.05, 0.11, 0.05]); peca(co, G.bola, M.camisas[i % 2], [Math.cos(a) * 0.18, 0.18, Math.sin(a) * 0.17], 0.024) }
      }
      peca(c, G.bola, M.camisas[0], [0, 0.85, -0.2 * L], [0.3 * L, 0.42, 0.06], [0.12, 0, 0]); peca(c, G.bola, M.dente, [0, 1.2, -0.03], [0.2 * L, 0.05, 0.16 * L])
    }
    if (voa) { // boné de hélice; o empuxo de verdade sai por baixo
      this.altura = this.teto
      peca(h, G.bola, M.camisas[0], [0, 0.4, 0], [0.2, 0.16, 0.19]); peca(h, G.bola, M.camisas[2], [0, 0.4, 0], [0.07, 0.165, 0.195])
      peca(h, G.bola, M.camisas[1], [0, 0.35, 0.17], [0.13, 0.025, 0.11]); peca(h, G.cap, M.dente, [0, 0.59, 0], [0.012, 0.03, 0.012])
      const he = (this.helice = no(h, 0, 0.64, 0))
      peca(he, G.bola, M.camisas[0], [0, 0, 0], 0.03)
      for (const l of [-1, 1]) peca(he, G.bola, M.camisas[l > 0 ? 1 : 2], [0.17 * l, 0, 0], [0.16, 0.012, 0.05], [0.35 * l, 0, 0])
    }
  }

  mudar(e: Estado) { this.estado = e; this.tEstado = 0 }
  /** Pontos do mundo usados na mira: centro e raio da cabeça e do corpo. */
  alvos() {
    const a = FICHA[this.tipo], cab = this.cabeca.localToWorld(new T.Vector3(0, 0.22, 0)), cor = this.corpo.localToWorld(new T.Vector3(0, 0.9, 0))
    return { cab, rCab: 0.3 * a.alt, cor, rx: 0.3 * a.larg * (this.tipo === 'chefe' ? 1.25 : 1), ry: 0.52 * a.alt }
  }
  traseiro(v: T.Vector3) { return this.corpo.localToWorld(v.set(0, 0.68, -0.25)) }
  boca(v: T.Vector3) { return this.cabeca.localToWorld(v.set(0, 0.05, 0.28)) }

  /** Solta o corpo no ponto em que está, para o voo final girar em torno dele. */
  desprender() { this.raiz.position.y += this.altura; this.altura = 0; this.corpo.position.y = 0; this.sombra.visible = false }

  animar(dt: number, ritmo: number) {
    this.t += dt * ritmo; this.tEstado += dt; this.dor = Math.max(0, this.dor - dt * 3)
    const t = this.t * 5.2, s = Math.sin(t), comendo = this.estado === 'comendo'
    this.pernas.forEach((p, i) => { p.rotation.x = (i ? -s : s) * 0.55 })
    this.corpo.position.y = Math.abs(Math.cos(t)) * 0.045
    this.corpo.rotation.set((comendo ? 0.28 : 0.08) - this.dor * 0.45, 0, s * 0.075)
    if (this.helice) {
      this.helice.rotation.y += dt * 26
      this.corpo.position.y = this.altura + Math.sin(this.t * 3.1) * 0.06
      this.corpo.rotation.x += comendo ? -0.12 : this.tipo === 'chefe' ? 0.08 : 0.42 // inclinado para a frente, pernas para trás
      this.pernas.forEach((p, i) => { p.rotation.x = 0.55 + Math.sin(t * 1.6 + i * 3) * 0.3 })
      this.sombra.scale.setScalar(Math.max(0.16, 0.36 - this.altura * 0.13))
    }
    this.bracos.forEach((b, i) => b.rotation.set((comendo ? -0.35 : -0.05) + Math.sin(t * 0.9 + i * 2) * 0.16, (i ? -1 : 1) * 0.1, 0))
    this.cabeca.rotation.set(Math.sin(t * 0.5) * 0.08 - this.dor * 0.5, Math.sin(t * 0.31) * 0.14, Math.cos(t * 0.5) * 0.17)
    this.bocaAberta = Math.max(0, this.bocaAberta - dt)
    const abre = comendo ? 0.25 + 0.45 * Math.abs(Math.sin(this.tEstado * 11)) : this.bocaAberta > 0 ? 0.78 : 0.2 + 0.07 * s
    this.maxilar.rotation.x += (abre - this.maxilar.rotation.x) * Math.min(1, dt * 18)
    this.olhos.forEach((o, i) => { o.rotation.y = Math.sin(t * 0.4 + i * 1.7) * 0.4; o.scale.setScalar(1 + this.dor * 0.4 + (this.bocaAberta > 0 ? 0.15 : 0)) })
    this.barriga.scale.z = 0.215 * FICHA[this.tipo].larg * (1 + (this.bocaAberta > 0 ? 0.12 * Math.sin(this.tEstado * 40) : 0) + (this.estado === 'satisfeito' ? 0.25 : 0))
  }
}

/** Lata de bônus que gira no ar. */
export function criarLata(c: string) {
  const g = new T.Group()
  peca(g, G.lata, cor(c), [0, 0, 0], [0.105, 0.22, 0.105]); peca(g, G.lata, M.dente, [0, 0, 0], [0.108, 0.09, 0.108])
  for (const y of [-0.115, 0.115]) peca(g, G.lata, cor('#cfd3de'), [0, y, 0], [0.108, 0.018, 0.108])
  peca(g, G.bola, cor(c), [0, 0, 0.1], [0.032, 0.032, 0.016])
  return g
}

/** Arma de brinquedo que cospe gosma. */
export function criarArma() {
  const a = new T.Group(), rosa = cor('#ff5c97'), roxo = cor('#5b2a86'), am = cor('#ffd447')
  peca(a, G.cap, roxo, [0, 0, 0], [0.034, 0.07, 0.034], [Math.PI / 2, 0, 0]); peca(a, G.cap, rosa, [0, 0.012, -0.12], [0.023, 0.07, 0.023], [Math.PI / 2, 0, 0])
  peca(a, G.bola, am, [0, 0.012, -0.225], [0.036, 0.036, 0.018]); peca(a, G.bola, M.boca, [0, 0.012, -0.238], [0.02, 0.02, 0.009])
  peca(a, G.cap, rosa, [0, -0.075, 0.045], [0.02, 0.042, 0.026], [-0.35, 0, 0]); peca(a, G.bola, am, [0, 0.03, -0.045], [0.02, 0.012, 0.05])
  const tanque = new T.Mesh(G.bola, new T.MeshToonMaterial({ color: '#b8ee30', gradientMap: degraus })); tanque.position.set(0, 0.068, 0.02); tanque.scale.set(0.034, 0.042, 0.045); tanque.name = 'tanque'; a.add(tanque)
  return a
}
