import * as T from 'three'
import { criarArma, FICHA, Zumbi, type Tipo } from './zumbi'
import type { Sensores } from './sensores'
import type { Som } from './som'

const CHAO = -1.4, NASCE = 8, ALCANCE = 1.15, PENTE = 6, RECARGA = 2.6, INTERVALO = 0.28, MASTIGA = 2.1
/** Passos para se soltar de um zumbi que já agarrou: cada onda exige mais. */
const passosParaSoltar = (onda: number) => Math.min(12, 4 + Math.floor(onda * 0.75))
export const CEREBROS = 5
const PASSO = 0.42, CUSTO_PASSO = 7, FOLEGO_SEG = 10

export interface Placar {
  cerebros: number; pontos: number; onda: number; tiros: number; recarga: number; folego: number
  abatidos: number; agarrado: boolean; soltar: number; precisa: number; podeAtirar: boolean; setas: { ang: number; perto: number; cima: boolean }[]
}
export interface Avisos {
  painel(p: Placar): void
  texto(t: string, tipo?: 'bom' | 'ruim' | 'onda'): void
  mordida(): void
  perigo(): void
  fim(p: Placar): void
}

const PUNS = ['PUM!', 'PRRRT!', 'BLURP!', 'FRUUUM!', 'PFFFT!'], ARROTOS = ['BUUURP!', 'BRAAAP!', 'BUÁÁÁRP!']
const escolher = <A,>(l: A[]) => l[Math.floor(Math.random() * l.length)]
const angulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Jogo {
  cena = new T.Scene()
  cam = new T.PerspectiveCamera(66, 1, 0.02, 60)
  rend: T.WebGLRenderer
  zumbis: Zumbi[] = []
  modo: 'menu' | 'jogando' | 'pausado' | 'fim' = 'menu'
  p: Placar = this.novo()
  private arma = criarArma()
  private recuo = 0
  private coice = 0
  private faltam = 0
  private proximo = 0
  private descanso = 0
  private protegido = 0
  private avisosPerigo = 0
  private pausaPerigo = 0
  private nuvens: { s: T.Sprite; v: T.Vector3; t: number; dur: number; r: number; queda: number }[] = []
  private balas: { m: T.Mesh; de: T.Vector3; para: T.Vector3; t: number; fim: () => void }[] = []
  private palavras: { s: T.Sprite; t: number }[] = []
  private antes = performance.now()
  private tempo = 0
  private texNuvem = desenharNuvem()
  private texPalavras = new Map<string, T.SpriteMaterial>()

  constructor(tela: HTMLCanvasElement, private sens: Sensores, private som: Som, private av: Avisos) {
    this.rend = new T.WebGLRenderer({ canvas: tela, alpha: true, antialias: true, powerPreference: 'high-performance' })
    this.rend.setPixelRatio(Math.min(2, devicePixelRatio))
    this.cena.add(new T.HemisphereLight('#ffffff', '#8d7aa8', 2.1))
    const sol = new T.DirectionalLight('#fff4dc', 2.2); sol.position.set(2, 5, 4); this.cena.add(sol)
    this.cena.add(this.cam)
    this.cam.add(this.arma); this.arma.scale.setScalar(0.72)
    this.menu()
    requestAnimationFrame(this.laco)
  }
  private novo(): Placar { return { cerebros: CEREBROS, pontos: 0, onda: 0, tiros: PENTE, recarga: 0, folego: 100, abatidos: 0, agarrado: false, soltar: 0, precisa: 4, podeAtirar: true, setas: [] } }
  private limpar() { for (const z of this.zumbis) this.cena.remove(z.raiz); this.zumbis = []; for (const b of this.balas) this.cena.remove(b.m); this.balas = [] }

  menu() {
    this.modo = 'menu'; this.limpar(); this.arma.visible = false
    const z = new Zumbi('comum'); z.dist = 3.5; z.proxSom = 1.2; this.cena.add(z.raiz); this.zumbis = [z]
  }
  comecar() {
    this.limpar(); this.p = this.novo(); this.modo = 'jogando'; this.arma.visible = true
    this.faltam = 0; this.descanso = 0.6; this.protegido = 0; this.avisosPerigo = 0; this.pausaPerigo = 0; this.sens.recentrar(); this.som.jogo(true)
  }
  pausar(sim: boolean) { if (sim ? this.modo !== 'jogando' : this.modo !== 'pausado') return; this.modo = sim ? 'pausado' : 'jogando'; this.som.pausar(sim) }

  // ---------- Ações do jogador ----------
  atirar() {
    const p = this.p
    if (this.modo !== 'jogando' || this.recuo > 0 || p.recarga > 0) { if (p.recarga > 0 && this.modo === 'jogando') this.som.tocar('vazia'); return }
    if (p.tiros <= 0) { this.recarregar(); return }
    p.tiros--; this.recuo = INTERVALO; this.coice = 1
    this.som.tocar('tiro'); navigator.vibrate?.(20)
    const dir = new T.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion)
    let melhor: { z: Zumbi; cabeca: boolean; d: number; ponto: T.Vector3 } | null = null
    for (const z of this.zumbis) {
      if (z.estado !== 'andando' && z.estado !== 'comendo') continue
      const a = z.alvos()
      const testar = (c: T.Vector3, rx: number, ry: number, cabeca: boolean) => {
        const d = c.dot(dir); if (d <= 0) return
        // Margem maior ao longe, onde a mão treme mais que o alvo mede.
        const q = dir.clone().multiplyScalar(d), folga = 0.03 + d * 0.012, dy = (q.y - c.y) / (ry + folga), dx = Math.hypot(q.x - c.x, q.z - c.z) / (rx + folga)
        if (dx * dx + dy * dy <= 1 && (!melhor || d < melhor.d - 0.3 || (z === melhor.z && cabeca))) melhor = { z, cabeca, d, ponto: q }
      }
      testar(a.cor, a.rx, a.ry, false); testar(a.cab, a.rCab, a.rCab, true)
    }
    const alvo = melhor as { z: Zumbi; cabeca: boolean; d: number; ponto: T.Vector3 } | null
    const de = this.arma.localToWorld(new T.Vector3(0, 0.012, -0.25)), para = alvo ? alvo.ponto : dir.multiplyScalar(14)
    const m = new T.Mesh(BOLA, GOSMA); m.scale.setScalar(0.05); this.cena.add(m)
    this.balas.push({ m, de, para, t: 0, fim: () => alvo && this.acertar(alvo.z, alvo.cabeca, alvo.ponto) })
    if (p.tiros === 0) this.recarregar()
  }
  recarregar() {
    if (this.modo !== 'jogando' || this.p.recarga > 0 || this.p.tiros === PENTE) return
    this.p.recarga = RECARGA; this.som.tocar('solta')
  }
  /** Marchar no lugar (ou tocar em Fugir) deixa os zumbis para trás. */
  passo() {
    if (this.modo !== 'jogando') return
    if (this.p.agarrado) { // debater-se não gasta fôlego: sempre existe uma saída
      this.som.tocar('passo'); navigator.vibrate?.(25)
      if (++this.p.soltar >= this.p.precisa) { const z = this.zumbis.find(z => z.estado === 'comendo'); if (z) this.soltar(z, 2.4) }
      return
    }
    if (this.p.folego < CUSTO_PASSO) return
    this.p.folego -= CUSTO_PASSO; this.som.tocar('passo')
    for (const z of this.zumbis) if (z.estado === 'andando') z.empurrao += PASSO
  }

  private soltar(z: Zumbi, longe: number) {
    z.mudar('andando'); z.empurrao += longe; z.dor = 0.6
    this.p.agarrado = false; this.p.soltar = 0; this.protegido = Math.max(this.protegido, 0.5)
    this.av.texto('Escapou!', 'bom')
  }

  // ---------- Regras ----------
  private acertar(z: Zumbi, cabeca: boolean, ponto: T.Vector3) {
    if (this.modo !== 'jogando') return
    this.som.tocar(cabeca ? 'cabeca' : 'gosma', this.onde(z))
    for (let i = 0; i < 9; i++) this.nuvem(ponto, new T.Vector3((Math.random() - 0.5) * 2.4, Math.random() * 2, (Math.random() - 0.5) * 2.4), 0.55, 0.07, GOTA, 5)
    if (z.estado !== 'andando' && z.estado !== 'comendo') return
    z.dor = 1; z.empurrao += 0.35
    z.vida -= cabeca ? 3 : 1
    if (z.estado === 'comendo') this.soltar(z, 1.6)
    if (z.vida <= 0) this.derrubar(z, cabeca)
  }
  private derrubar(z: Zumbi, cabeca: boolean) {
    const g = FICHA[z.tipo].pontos * (cabeca ? 2 : 1)
    this.p.pontos += g; this.p.abatidos++
    this.av.texto(cabeca ? `Na cabeça! +${g}` : `+${g}`, 'bom')
    // Esvazia como balão ou despenca de costas. Sempre com gases.
    if (cabeca || z.tipo === 'voador' || Math.random() < 0.4) this.esvaziar(z)
    else { z.mudar('caindo'); this.som.tocar('peido', { ...this.onde(z), qual: 1, atraso: 0.25 }) }
  }
  private esvaziar(z: Zumbi) {
    z.desprender(); z.mudar('balao'); z.bocaAberta = 2; z.voo.set((Math.random() - 0.5) * 3, 2.4, (Math.random() - 0.5) * 3)
    this.som.tocar('balao', this.onde(z)); this.palavra(z, 'FIUUUUU!')
  }
  private onde(z: Zumbi) {
    const f = new T.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion), rel = angulo(z.ang - Math.atan2(f.x, -f.z))
    return { lado: Math.sin(rel) * 0.85, perto: T.MathUtils.clamp(1.15 - z.dist / 9, 0, 1) }
  }
  private nascer() {
    const n = this.p.onda, r = Math.random()
    const tipo: Tipo = n >= 3 && r < 0.16 ? 'gordo' : n >= 2 && r < 0.42 ? 'voador' : n >= 2 && r < 0.62 ? 'corredor' : 'comum'
    const z = new Zumbi(tipo), f = new T.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion)
    // Começa à frente; das ondas 3 em diante, vem de qualquer lado.
    const abre = n === 1 ? 0.55 : n === 2 ? 1.4 : Math.PI
    z.ang = angulo(Math.atan2(f.x, -f.z) + (Math.random() * 2 - 1) * abre); z.dist = NASCE + Math.random() * 1.5
    this.cena.add(z.raiz); this.zumbis.push(z)
    this.som.tocar('gemido', this.onde(z))
  }
  private grosseria(z: Zumbi) {
    const v = new T.Vector3()
    if (z.tipo === 'gordo' ? Math.random() < 0.6 : Math.random() < 0.25) {
      const d = this.som.tocar('arroto', this.onde(z)); z.bocaAberta = d || 1
      this.palavra(z, escolher(ARROTOS))
      z.boca(v); for (let i = 0; i < 4; i++) this.nuvem(v, new T.Vector3(-Math.sin(z.ang) * 0.6, 0.2, Math.cos(z.ang) * 0.6), 1.1, 0.16, GAS, -0.2)
    } else if (Math.random() < 0.72) {
      this.som.tocar('peido', { ...this.onde(z), qual: z.tipo === 'corredor' ? 2 : z.tipo === 'voador' ? 3 : -1 })
      this.palavra(z, escolher(PUNS)); z.impulso = z.tipo === 'corredor' ? 0.9 : 0.4 // propulsão a gás
      z.traseiro(v); for (let i = 0; i < 6; i++) this.nuvem(v, new T.Vector3(Math.sin(z.ang) * 0.7 + (Math.random() - 0.5) * 0.5, 0.15 + Math.random() * 0.3, -Math.cos(z.ang) * 0.7), 1.3, 0.2, GAS, -0.15)
    } else { this.som.tocar('gemido', this.onde(z)); z.bocaAberta = 0.8 }
  }
  private regras(dt: number) {
    const p = this.p
    this.recuo = Math.max(0, this.recuo - dt); this.protegido = Math.max(0, this.protegido - dt)
    p.folego = Math.min(100, p.folego + FOLEGO_SEG * dt)
    if (p.recarga > 0 && (p.recarga -= dt) <= 0) { p.recarga = 0; p.tiros = PENTE; this.som.tocar('encaixa'); navigator.vibrate?.([20, 30, 40]) }

    const vivos = this.zumbis.filter(z => z.estado === 'andando' || z.estado === 'comendo').length
    if (this.faltam === 0 && vivos === 0) {
      if ((this.descanso -= dt) <= 0) {
        p.onda++; this.faltam = 3 + p.onda * 2; this.proximo = 0.8; this.descanso = 2.6
        this.av.texto(`Onda ${p.onda}`, 'onda'); this.som.tocar('onda', { tom: 1 })
        if (p.onda > 1 && p.onda % 2 === 1 && p.cerebros < CEREBROS) p.cerebros++ // prêmio por sobreviver
      }
    } else if (this.faltam > 0 && vivos < Math.min(2 + p.onda, 7) && (this.proximo -= dt) <= 0) {
      this.faltam--; this.proximo = Math.max(0.6, 2.6 - p.onda * 0.25); this.nascer()
    }

    for (const z of this.zumbis) {
      if (z.estado === 'andando') {
        const v = FICHA[z.tipo].veloc * (1 + (p.onda - 1) * 0.12) * (z.impulso > 0 ? 2 : 1)
        z.impulso = Math.max(0, z.impulso - dt)
        const e = Math.min(z.empurrao, dt * 3.2); z.empurrao -= e
        z.dist = Math.min(NASCE + 2, z.dist - (z.dor > 0.3 ? 0 : v * dt) + e)
        if (z.tipo === 'voador') { // ziguezagueia no alto e mergulha quando chega perto
          z.ang += Math.sin(z.t * 1.7) * 0.22 * dt
          const quer = z.dist < 2.4 ? 0.12 : z.teto + Math.sin(z.t * 1.1) * 0.25
          z.altura += (quer - z.altura) * Math.min(1, dt * 1.8)
        }
        const espera = (p.agarrado || this.protegido > 0) ? ALCANCE + 0.7 : ALCANCE
        if (z.dist < espera) z.dist = Math.min(espera, z.dist + dt * 2)
        if (z.dist <= ALCANCE + 0.01 && !p.agarrado && this.protegido <= 0) {
          z.mudar('comendo'); z.empurrao = 0; p.agarrado = true; p.soltar = 0; p.precisa = passosParaSoltar(p.onda)
          this.som.tocar('mastiga', { ...this.onde(z), perto: 1, tom: 1 }); navigator.vibrate?.([80, 60, 80, 60, 80])
        }
        if ((z.proxSom -= dt) <= 0) { z.proxSom = 2.6 + Math.random() * 4.5; this.grosseria(z) }
      } else if (z.estado === 'comendo') {
        z.dist = Math.max(z.tipo === 'voador' ? 1.1 : 0.92, z.dist - dt)
        if (z.tEstado > MASTIGA) {
          p.agarrado = false; p.soltar = 0; p.cerebros--; this.protegido = 2.2
          z.mudar('satisfeito'); z.bocaAberta = 1.6
          this.som.tocar('arroto', { ...this.onde(z), perto: 1, qual: 1 }); this.palavra(z, 'BUUURP!'); this.av.mordida()
          if (p.cerebros <= 0) { this.modo = 'fim'; this.som.tocar('fim', { atraso: 1.3, tom: 1 }); setTimeout(() => { this.som.jogo(false); this.av.fim({ ...p }) }, 1900) }
        }
      }
    }
    // Antes do bote: lembra que dá para fugir, poucas vezes por partida.
    this.pausaPerigo -= dt
    p.podeAtirar = p.recarga <= 0 && p.tiros > 0
    if (!p.agarrado && !p.podeAtirar && this.avisosPerigo < 4 && this.pausaPerigo <= 0 && p.folego > 30 && this.zumbis.some(z => z.estado === 'andando' && z.dist < 2.6)) {
      this.avisosPerigo++; this.pausaPerigo = 9; this.av.perigo()
    }
  }

  // ---------- Desenho ----------
  private nuvem(pos: T.Vector3, v: T.Vector3, dur: number, r: number, c: string, queda: number) {
    if (this.nuvens.length > 90) return
    const s = new T.Sprite(new T.SpriteMaterial({ map: this.texNuvem, color: c, transparent: true, depthWrite: false }))
    s.position.copy(pos); this.cena.add(s); this.nuvens.push({ s, v: v.multiplyScalar(0.7 + Math.random() * 0.6), t: 0, dur, r, queda })
  }
  private palavra(z: Zumbi, t: string) {
    let m = this.texPalavras.get(t)
    if (!m) { m = new T.SpriteMaterial({ map: escrever(t), transparent: true, depthTest: false }); this.texPalavras.set(t, m) }
    const s = new T.Sprite(m); s.position.copy(z.alvos().cab).setY(CHAO + z.altura + 2.1 * FICHA[z.tipo].alt)
    if (this.modo === 'menu') s.position.set(0.42, CHAO + 0.62, -z.dist + 0.6) // longe do título
    s.renderOrder = 5; this.cena.add(s); this.palavras.push({ s, t: 0 })
  }
  private laco = () => {
    requestAnimationFrame(this.laco)
    const t = performance.now(), dt = Math.min(0.05, (t - this.antes) / 1000); this.antes = t
    this.quadro(dt)
  }
  /** Avança o jogo; separado do relógio para poder ser testado. */
  quadro(dt: number) {
    const el = this.rend.domElement, w = el.clientWidth, h = el.clientHeight
    if (!w || !h) return
    const tam = this.rend.getSize(new T.Vector2())
    if (tam.x !== w || tam.y !== h) { this.rend.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w > h ? 48 : 66; this.cam.updateProjectionMatrix() }
    if (this.modo !== 'pausado') { this.tempo += dt; this.mover(dt) }
    this.rend.render(this.cena, this.cam)
  }
  private mover(dt: number) {
    if (this.modo === 'menu') { this.cam.quaternion.identity(); this.cam.rotation.x = -0.235 } else this.sens.aplicar(this.cam.quaternion, dt)
    this.cam.updateMatrixWorld()
    if (this.modo === 'jogando') this.regras(dt)

    for (const z of this.zumbis) {
      const r = z.raiz
      if (this.modo === 'menu') {
        if ((z.proxSom -= dt) <= 0) { z.proxSom = 3.2; this.grosseria(z) }
        z.ang = 0; r.position.set(0, CHAO, -z.dist); r.rotation.y = Math.sin(this.tempo * 0.8) * 0.35; z.animar(dt, 0.8); continue
      }
      if (z.estado === 'balao') {
        z.tEstado += dt; z.voo.x += Math.sin(z.tEstado * 13) * 0.9; z.voo.z += Math.cos(z.tEstado * 11) * 0.9
        r.position.addScaledVector(z.voo, dt); r.rotation.x += dt * 9; r.rotation.z += dt * 13; r.scale.setScalar(Math.max(0.05, 1 - z.tEstado / 1.5))
        if (Math.random() < dt * 28) this.nuvem(r.position, new T.Vector3(0, -0.4, 0), 0.8, 0.13, GAS, 0)
        continue
      }
      if (z.estado === 'caindo') {
        z.tEstado += dt; const k = Math.min(1, z.tEstado / 0.45); r.rotation.order = 'YXZ'; r.rotation.x = -k * k * 1.5
        if (z.tEstado > 0.3 && z.tEstado < 1 && Math.random() < dt * 14) this.nuvem(r.position.clone().setY(CHAO + 0.3), new T.Vector3(0, 0.5, 0), 1, 0.2, GAS, -0.2)
        if (z.tEstado > 1.2) r.position.y -= dt * 1.2
        continue
      }
      if (z.estado === 'satisfeito' && z.tEstado > 1.7 && this.modo === 'jogando') { this.esvaziar(z); continue }
      if (z.tipo === 'voador' && Math.random() < dt * 7) this.nuvem(z.traseiro(new T.Vector3()), new T.Vector3((Math.random() - 0.5) * 0.3, -1, (Math.random() - 0.5) * 0.3), 0.6, 0.12, GAS, 0) // jato
      z.animar(dt, z.estado === 'andando' ? FICHA[z.tipo].veloc * (z.impulso > 0 ? 2.6 : 1.3) : 0.6)
      r.position.set(Math.sin(z.ang) * z.dist, CHAO, -Math.cos(z.ang) * z.dist)
      r.rotation.y = Math.atan2(-r.position.x, -r.position.z)
    }
    this.zumbis = this.zumbis.filter(z => { const fora = (z.estado === 'balao' && z.tEstado > 1.45) || (z.estado === 'caindo' && z.tEstado > 1.9); if (fora) this.cena.remove(z.raiz); return !fora })

    this.balas = this.balas.filter(b => {
      b.t += dt / 0.11; b.m.position.lerpVectors(b.de, b.para, Math.min(1, b.t))
      if (b.t >= 1) { this.cena.remove(b.m); b.fim() }
      return b.t < 1
    })
    this.nuvens = this.nuvens.filter(n => {
      n.t += dt; const k = n.t / n.dur; n.v.y -= n.queda * dt; n.s.position.addScaledVector(n.v, dt)
      n.s.scale.setScalar(n.r * (n.queda > 1 ? 1 - k * 0.5 : 0.8 + k * 1.8)); n.s.material.opacity = (n.queda > 1 ? 1 : 0.72) * (1 - k)
      if (k >= 1) { this.cena.remove(n.s); n.s.material.dispose() }
      return k < 1
    })
    this.palavras = this.palavras.filter(p => {
      p.t += dt; p.s.position.y += dt * 0.25
      const d = Math.max(1, p.s.position.length()) * 0.3 * Math.min(1, p.t * 9) * (1 + 0.06 * Math.sin(p.t * 45) * Math.max(0, 1 - p.t))
      p.s.scale.set(d, d / 2, 1)
      if (p.t > 1.1) this.cena.remove(p.s)
      return p.t <= 1.1
    })

    // Arma: coice no tiro, mergulho e giro na recarga
    this.coice = Math.max(0, this.coice - dt * 7)
    const rec = this.p.recarga > 0 ? Math.sin(Math.min(1, (RECARGA - this.p.recarga) / RECARGA) * Math.PI) : 0
    this.arma.position.set(0.085, -0.145 - rec * 0.05 + Math.sin(this.tempo * 2.2) * 0.003, -0.4 + this.coice * 0.05)
    this.arma.rotation.set(0.05 + this.coice * 0.35 + rec * 0.7, 0.12, rec * 0.9)
    const tq = this.arma.getObjectByName('tanque')!, cheio = this.p.recarga > 0 ? 1 - this.p.recarga / RECARGA : this.p.tiros / PENTE
    tq.scale.y = 0.012 + 0.03 * cheio

    if (this.modo === 'jogando' || this.modo === 'fim') {
      const f = new T.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion), rumo = Math.atan2(f.x, -f.z), olho = Math.asin(T.MathUtils.clamp(f.y, -1, 1)), meiaV = T.MathUtils.degToRad(this.cam.fov / 2)
      this.p.setas = this.zumbis.filter(z => z.estado === 'andando' || z.estado === 'comendo').map(z => ({ ang: angulo(z.ang - rumo), perto: T.MathUtils.clamp(1 - (z.dist - 1) / 6, 0, 1), cima: Math.atan2(CHAO + z.altura + 0.8, z.dist) - olho > meiaV }))
        .filter(s => Math.abs(s.ang) > this.meiaVisao() + 0.1 || s.cima)
      this.av.painel(this.p)
    }
  }
  private meiaVisao() { return Math.atan(Math.tan(T.MathUtils.degToRad(this.cam.fov / 2)) * this.cam.aspect) }
}

const BOLA = new T.SphereGeometry(1, 12, 10), GOSMA = new T.MeshBasicMaterial({ color: '#b8ee30' })
const GAS = '#a9d62b', GOTA = '#c4f53c'

function desenharNuvem() {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 6, 32, 32, 31)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(c)
}
function escrever(t: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256
  const x = c.getContext('2d')!
  x.translate(256, 128); x.rotate(-0.09); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'
  let f = 120; do { x.font = `400 ${f}px "Bagel Fat One",sans-serif`; f -= 6 } while (x.measureText(t).width > 440)
  x.lineWidth = 26; x.strokeStyle = '#2b0f3a'; x.strokeText(t, 0, 0); x.fillStyle = '#ffd447'; x.fillText(t, 0, 0)
  const r = new T.CanvasTexture(c); r.colorSpace = T.SRGBColorSpace
  return r
}
