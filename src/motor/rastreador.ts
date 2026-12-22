import { semelhanca } from './assinatura'
import { dist, montarCorpo, regiaoAtingida, type Corpo } from './geometria'
import type { Assinatura, Jogador, Ponto, PontoCorpo, Regiao, ResultadoQuadro } from './tipos'

export interface Fontes { marcador: number; roupa: number; rastreio: number; bussola: number; final: number }

export interface Pista {
  id: number
  corpo: Corpo
  pontos: PontoCorpo[]
  vel: Ponto
  vistoEm: number
  assinatura: Assinatura | null
  /** Semelhança suavizada com cada jogador. */
  sem: number[]
  amostras: number
  /** Jogador confirmado por identificação segura, sem interrupção desde então. */
  segura: number | null
  confirmadaEm: number
  contra: number
  marca: { jogador: number; em: number } | null
  cruzando: boolean
  /** Melhor palpite e a confiança de cada fonte. */
  jogador: number | null
  fontes: Fontes
}

const lim01 = (v: number) => Math.min(1, Math.max(0, v))
const ZERO: Fontes = { marcador: 0, roupa: 0, rastreio: 0, bussola: 0, final: 0 }

/** Semelhança abaixo de MIN não conta; acima de MAX é certeza. */
const SEM_MIN = 0.7, SEM_MAX = 0.92
/** Diferença mínima para o segundo colocado que dá certeza total. */
const VANTAGEM = 0.12
/** Acima disto, duas roupas são parecidas demais para jogar. */
export const LIMITE_PARECIDAS = 0.86

export const semelhancaComJogador = (a: Assinatura, j: Jogador) =>
  Math.max(j.frente ? semelhanca(a, j.frente) : 0, j.costas ? semelhanca(a, j.costas) : 0)

export function semelhancaEntre(a: Jogador, b: Jogador) {
  let m = 0
  for (const x of [a.frente, a.costas]) for (const y of [b.frente, b.costas]) if (x && y) m = Math.max(m, semelhanca(x, y))
  return m
}

export class Rastreador {
  pistas: Pista[] = []
  cruzamentos = 0
  private proximo = 1
  private ultimoCruzamento = -1e9
  private paresCruzando = new Set<string>()
  private rumoVisto: ({ rumo: number; em: number } | null)[]

  constructor(public jogadores: Jogador[]) { this.rumoVisto = jogadores.map(() => null) }

  atualizar(r: ResultadoQuadro, rumo: number | null) {
    const t = r.capturadoEm
    this.associar(r, t)
    this.marcarCruzamentos(t)
    for (const p of this.pistas) if (p.vistoEm === t) this.avaliar(p, t, rumo)
    this.garantirUnicos(t)
    if (rumo !== null) for (const p of this.pistas)
      if (p.vistoEm === t && p.segura !== null) this.rumoVisto[p.segura] = { rumo, em: t }
  }

  private associar(r: ResultadoQuadro, t: number) {
    const dets = r.pessoas.map(d => ({ d, c: montarCorpo(d.pontos) }))
    const pares: { p: Pista; i: number; custo: number }[] = []
    for (const p of this.pistas) {
      const dt = Math.min(400, t - p.vistoEm)
      const prev = { x: p.corpo.centro.x + p.vel.x * dt, y: p.corpo.centro.y + p.vel.y * dt }
      dets.forEach(({ d, c }, i) => {
        let custo = dist(prev, c.centro) / c.escala + 1.2 * Math.abs(Math.log(c.escala / p.corpo.escala))
        if (custo > 1.3) return
        if (p.assinatura && d.assinatura) custo += 1.5 * (1 - semelhanca(p.assinatura, d.assinatura))
        pares.push({ p, i, custo })
      })
    }
    pares.sort((a, b) => a.custo - b.custo)
    const usadas = new Set<number>(), feitas = new Set<Pista>()
    for (const { p, i } of pares) {
      if (usadas.has(i) || feitas.has(p)) continue
      usadas.add(i); feitas.add(p)
      const { d, c } = dets[i], dt = t - p.vistoEm
      if (dt > 350) this.reiniciar(p) // sumiu por um instante: pode ser outra pessoa
      if (dt > 0) {
        const k = 0.5
        p.vel = {
          x: p.vel.x * (1 - k) + ((c.centro.x - p.corpo.centro.x) / dt) * k,
          y: p.vel.y * (1 - k) + ((c.centro.y - p.corpo.centro.y) / dt) * k,
        }
      }
      p.corpo = c; p.pontos = d.pontos; p.vistoEm = t
      this.registrarMarca(p, d.marcador, t)
      this.somarRoupa(p, d.assinatura)
    }
    dets.forEach(({ d, c }, i) => {
      if (usadas.has(i)) return
      const p: Pista = {
        id: this.proximo++, corpo: c, pontos: d.pontos, vel: { x: 0, y: 0 }, vistoEm: t, assinatura: null,
        sem: this.jogadores.map(() => 0), amostras: 0, segura: null, confirmadaEm: 0, contra: 0,
        marca: null, cruzando: false, jogador: null, fontes: { ...ZERO },
      }
      this.registrarMarca(p, d.marcador, t)
      this.somarRoupa(p, d.assinatura)
      this.pistas.push(p)
    })
    this.pistas = this.pistas.filter(p => t - p.vistoEm < 700)
  }

  private registrarMarca(p: Pista, id: number | null, t: number) {
    if (id === null) return
    const j = this.jogadores.findIndex(j => j.marcador === id)
    if (j >= 0) p.marca = { jogador: j, em: t }
  }

  private somarRoupa(p: Pista, a: Assinatura | null) {
    if (!a) return
    p.assinatura = a
    p.amostras++
    const k = Math.max(0.2, 1 / p.amostras)
    this.jogadores.forEach((j, i) => { p.sem[i] += (semelhancaComJogador(a, j) - p.sem[i]) * k })
  }

  private reiniciar(p: Pista) {
    p.segura = null; p.amostras = 0; p.contra = 0; p.marca = null
    p.sem = p.sem.map(() => 0)
  }

  private sobrepostos(a: Pista, b: Pista) {
    const e = Math.max(a.corpo.escala, b.corpo.escala)
    return Math.abs(a.corpo.centro.x - b.corpo.centro.x) < e * 0.75 && Math.abs(a.corpo.centro.y - b.corpo.centro.y) < e * 1.2
  }

  private anotarPar(a: Pista, b: Pista, t: number) {
    const k = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`
    if (!this.paresCruzando.has(k)) {
      this.paresCruzando.add(k)
      // Quem fica escondido no meio do caminho volta como pista nova: é o mesmo cruzamento.
      if (t - this.ultimoCruzamento > 900) this.cruzamentos++
      this.reiniciar(a); this.reiniciar(b)
    }
    this.ultimoCruzamento = t
    a.cruzando = b.cruzando = true
  }

  private marcarCruzamentos(t: number) {
    const antes = new Set(this.pistas.filter(p => p.cruzando))
    for (const p of this.pistas) p.cruzando = false
    const ativos = new Set<string>()
    for (let i = 0; i < this.pistas.length; i++) for (let j = i + 1; j < this.pistas.length; j++) {
      const a = this.pistas[i], b = this.pistas[j]
      if (this.sobrepostos(a, b)) { this.anotarPar(a, b, t); ativos.add(a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`) }
    }
    this.paresCruzando = ativos
    // Ao se separarem, descarta o que foi medido com os corpos misturados e identifica de novo.
    for (const p of antes) if (!p.cruzando) this.reiniciar(p)
  }

  /** Confiança da roupa em cada jogador: precisa parecer com ele E não parecer com os outros. */
  private roupa(p: Pista, j: number) {
    if (!p.amostras) return 0
    let outro = 0
    p.sem.forEach((s, i) => { if (i !== j) outro = Math.max(outro, s) })
    return lim01((p.sem[j] - SEM_MIN) / (SEM_MAX - SEM_MIN)) * (0.25 + 0.75 * lim01((p.sem[j] - outro) / VANTAGEM)) *
      (p.sem[j] > outro ? 1 : 0)
  }

  private avaliar(p: Pista, t: number, rumo: number | null) {
    const marca = p.marca && t - p.marca.em < 1500 && !p.cruzando ? p.marca : null
    const roupas = this.jogadores.map((_, j) => this.roupa(p, j))
    let j = roupas.indexOf(Math.max(...roupas))
    if (marca) j = marca.jogador
    else if (p.segura !== null) {
      // Só abandona uma identidade segura se a roupa a contradisser por vários quadros.
      if (j !== p.segura && roupas[j] > 0.5) p.contra++; else p.contra = 0
      if (p.contra >= 6) this.reiniciar(p); else j = p.segura
    }
    const roupa = roupas[j]
    if (!p.cruzando && (marca || (roupa >= 0.6 && p.amostras >= 4))) { p.segura = j; p.confirmadaEm = t }

    const f: Fontes = { ...ZERO, roupa }
    if (marca) f.marcador = 1 - 0.2 * ((t - marca.em) / 1500)
    if (p.segura === j) f.rastreio = lim01(1 - Math.max(0, t - p.confirmadaEm - 1000) / 5000)
    const visto = this.rumoVisto[j]
    if (rumo !== null && visto && t - visto.em < 4000) {
      const dif = Math.abs(((rumo - visto.rumo + 540) % 360) - 180)
      f.bussola = lim01(1 - dif / 60)
    }
    f.final = 0.65 * f.roupa + 0.35 * f.rastreio
    // Bússola: só desempata, nunca cria uma identidade.
    if (f.final > 0.5 && f.final < 0.7) f.final += 0.05 * f.bussola
    if (f.marcador) f.final = Math.max(f.final, 0.98 * f.marcador)
    p.jogador = f.final > 0.05 ? j : null
    p.fontes = f
  }

  /** Um jogador não pode estar em dois corpos: a pista mais fraca perde o nome. */
  private garantirUnicos(t: number) {
    const vivas = this.pistas.filter(p => p.vistoEm === t && p.jogador !== null)
      .sort((a, b) => b.fontes.final - a.fontes.final)
    const donos = new Map<number, Pista>()
    for (const p of vivas) {
      const dono = donos.get(p.jogador!)
      if (!dono) { donos.set(p.jogador!, p); continue }
      p.fontes.final *= 0.4; p.segura = null
      // Dois corpos colados com a mesma roupa: não dá para saber qual é o certo, então nenhum vale.
      if (p.cruzando && dono.cruzando && !dono.fontes.marcador) dono.fontes.final = Math.min(dono.fontes.final, 0.35)
    }
  }
}

export type Disparo =
  | { tipo: 'erro' | 'atrasado' | 'nao-identificado'; idade: number; pista?: Pista; regiao?: Regiao; ponto?: Ponto }
  | { tipo: 'acerto'; idade: number; pista: Pista; regiao: Regiao; jogador: number; confianca: number; ponto: Ponto }

export const IDADE_MAXIMA = 150

/** Decide o tiro com a detecção mais recente. Vários corpos na mira: vale o maior. */
export function disparar(pistas: Pista[], capturadoEm: number, agora: number, mira: Ponto, limite: number): Disparo {
  const idade = agora - capturadoEm
  // Negativa quando o quadro foi tirado logo depois do toque.
  if (Math.abs(idade) > IDADE_MAXIMA) return { tipo: 'atrasado', idade }
  let alvo: Pista | null = null, regiao: Regiao | null = null
  for (const p of pistas) {
    if (p.vistoEm !== capturadoEm) continue
    const r = regiaoAtingida(mira, p.corpo)
    if (r && (!alvo || p.corpo.escala > alvo.corpo.escala)) { alvo = p; regiao = r }
  }
  if (!alvo || !regiao) return { tipo: 'erro', idade }
  if (alvo.jogador === null || alvo.fontes.final < limite)
    return { tipo: 'nao-identificado', idade, pista: alvo, regiao, ponto: mira }
  return { tipo: 'acerto', idade, pista: alvo, regiao, jogador: alvo.jogador, confianca: alvo.fontes.final, ponto: mira }
}
