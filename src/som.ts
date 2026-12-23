/** Efeitos e trilha gerados no aparelho: sem arquivos de áudio e sem direitos de terceiros. */
const TAXA = 32000

// ---------- Sons calculados amostra por amostra ----------
type Curva = [number, number][] // [fração do tempo, valor]
const em = (c: Curva, x: number) => {
  for (let i = 1; i < c.length; i++) if (x <= c[i][0]) {
    const [a, va] = c[i - 1], [b, vb] = c[i]
    return va + ((vb - va) * (x - a)) / (b - a || 1)
  }
  return c[c.length - 1][1]
}
/** Ressonador de duas pontas, para imitar boca e outras cavidades. */
class Ressonador {
  private a = 0; private b = 0; private g = 0; private y1 = 0; private y2 = 0
  ajustar(f: number, larg: number) {
    const r = Math.exp((-Math.PI * larg) / TAXA)
    this.a = 2 * r * Math.cos((2 * Math.PI * f) / TAXA); this.b = -r * r; this.g = 1 - r
  }
  passar(x: number) { const y = this.g * x + this.a * this.y1 + this.b * this.y2; this.y2 = this.y1; this.y1 = y; return y }
}
function finalizar(d: Float32Array, pico = 0.9) {
  let media = 0, m = 0
  for (const v of d) media += v / d.length
  for (let i = 0; i < d.length; i++) { d[i] -= media; m = Math.max(m, Math.abs(d[i])) }
  const f = TAXA * 0.008
  for (let i = 0; i < d.length; i++) d[i] *= (pico / (m || 1)) * Math.min(1, i / 60, (d.length - 1 - i) / f)
  const b = new AudioBuffer({ length: d.length, sampleRate: TAXA, numberOfChannels: 1 })
  b.copyToChannel(d as Float32Array<ArrayBuffer>, 0)
  return b
}

interface Peido { dur: number; tom: Curva; trepida: number; fundo: number; molhado: number; agudo: number }
function peido({ dur, tom, trepida, fundo, molhado, agudo }: Peido) {
  const n = Math.round(dur * TAXA), d = new Float32Array(n), r1 = new Ressonador(), r2 = new Ressonador()
  let fase = 0, desvio = 0, bate = 0, forca = 1, lp = 0, chiado = 0
  for (let i = 0; i < n; i++) {
    const x = i / n
    if (i % 64 === 0) {
      desvio = desvio * 0.93 + (Math.random() - 0.5) * 0.13
      r1.ajustar(260 + 150 * agudo + 70 * Math.sin(x * 9), 130); r2.ajustar(800 + 900 * agudo, 260)
    }
    fase += (em(tom, x) * (1 + desvio)) / TAXA
    if (fase >= 1) { fase -= 1; forca = 0.62 + Math.random() * 0.38 } // cada estalo sai com força diferente
    bate += (trepida * (1 + desvio * 2)) / TAXA
    const aperto = 1 - fundo * (0.5 + 0.5 * Math.sin(bate * 2 * Math.PI)) ** 2
    const pulso = (Math.exp(-fase * 9) - Math.exp(-fase * 34)) * 2.2 * forca
    chiado += (Math.random() * 2 - 1 - chiado) * 0.3
    const s = pulso + chiado * molhado * (0.35 + pulso)
    const v = s * 0.75 + r1.passar(s) * 5 + r2.passar(s) * (2 + 3 * agudo)
    lp += (v - lp) * (0.32 + 0.3 * agudo)
    d[i] = Math.tanh(lp * 1.5) * aperto * Math.min(1, x * 25) * (1 - x) ** 0.35
  }
  return finalizar(d)
}

interface Voz { dur: number; tom: Curva; f1: Curva; f2: Curva; rouco: number; volume: Curva }
function voz({ dur, tom, f1, f2, rouco, volume }: Voz) {
  const n = Math.round(dur * TAXA), d = new Float32Array(n), a = new Ressonador(), b = new Ressonador(), c = new Ressonador()
  let fase = 0, forca = 1, desvio = 0, impar = false, lp = 0
  for (let i = 0; i < n; i++) {
    const x = i / n
    if (i % 64 === 0) { a.ajustar(em(f1, x), 90); b.ajustar(em(f2, x), 120); c.ajustar(2500, 260); desvio = desvio * 0.85 + (Math.random() - 0.5) * 0.22 * rouco }
    fase += (em(tom, x) * (1 + desvio)) / TAXA
    if (fase >= 1) { fase -= 1; impar = !impar; forca = 1 - rouco * (impar ? 0.55 : 0) - Math.random() * 0.4 * rouco }
    const s = ((fase < 0.6 ? Math.sin((fase / 0.6) * Math.PI) ** 2 : 0) - 0.3 - (fase > 0.56 && fase < 0.62 ? 0.8 : 0)) * forca + (Math.random() - 0.5) * 0.3 * rouco
    lp += (a.passar(s) * 9 + b.passar(s) * 5.5 + c.passar(s) * 1.2 - lp) * 0.3
    d[i] = Math.tanh(lp * 0.55) * em(volume, x)
  }
  return finalizar(d)
}
function mastigar() {
  const n = Math.round(1.1 * TAXA), d = new Float32Array(n), r = new Ressonador(), q = new Ressonador()
  for (const [k, t0] of [0, 0.26, 0.5, 0.78].entries()) for (let i = 0; i < 0.2 * TAXA; i++) {
    const x = i / (0.2 * TAXA)
    if (i % 64 === 0) { r.ajustar(420 + 900 * x + k * 60, 170); q.ajustar(1700 - 900 * x, 200) }
    const s = (Math.random() * 2 - 1) * (Math.random() < 0.18 + 0.5 * (1 - x) ? 1 : 0.1)
    d[Math.round(t0 * TAXA) + i] += (r.passar(s) * 7 + q.passar(s) * 5 + s * 0.12) * Math.sin(Math.PI * x ** 0.6)
  }
  return finalizar(d, 0.85)
}
/** Estalos, sopros e notas simples. */
function batida(dur: number, camadas: { t?: number; f0?: number; f1?: number; ruido?: number; corte?: number; queda: number; v: number }[]) {
  const n = Math.round(dur * TAXA), d = new Float32Array(n)
  for (const c of camadas) {
    let fase = 0, lp = 0
    for (let i = Math.round((c.t ?? 0) * TAXA), j = 0; i < n; i++, j++) {
      const s = j / TAXA, x = Math.min(1, s / c.queda), e = Math.exp(-5 * s / c.queda) * Math.min(1, j / 40)
      if (c.f0) { fase += (c.f0 * ((c.f1 ?? c.f0) / c.f0) ** x) / TAXA; d[i] += Math.asin(Math.sin(fase * 2 * Math.PI)) * 0.64 * e * c.v }
      if (c.ruido) { lp += (Math.random() * 2 - 1 - lp) * (c.corte ?? 0.5); d[i] += lp * c.ruido * e * c.v }
    }
  }
  return finalizar(d)
}

const PEIDOS: Peido[] = [
  { dur: 0.55, tom: [[0, 118], [0.6, 92], [1, 70]], trepida: 17, fundo: 0.45, molhado: 0.4, agudo: 0.1 }, // clássico
  { dur: 1.3, tom: [[0, 86], [0.5, 104], [0.8, 74], [1, 58]], trepida: 11, fundo: 0.6, molhado: 0.5, agudo: 0 }, // longo
  { dur: 0.75, tom: [[0, 240], [0.4, 330], [0.7, 290], [1, 430]], trepida: 21, fundo: 0.3, molhado: 0.15, agudo: 0.9 }, // fininho
  { dur: 0.9, tom: [[0, 76], [1, 66]], trepida: 8, fundo: 0.97, molhado: 0.6, agudo: 0.05 }, // motoboy
  { dur: 0.7, tom: [[0, 105], [0.5, 80], [1, 90]], trepida: 26, fundo: 0.8, molhado: 1.4, agudo: 0.15 }, // molhado
]
const BALAO: Peido = { dur: 1.5, tom: [[0, 190], [0.3, 310], [0.55, 220], [0.8, 380], [1, 150]], trepida: 24, fundo: 0.5, molhado: 0.35, agudo: 0.6 }
const ARROTOS: Voz[] = [
  { dur: 1.25, tom: [[0, 82], [0.25, 112], [0.7, 88], [1, 62]], f1: [[0, 380], [0.25, 720], [0.7, 640], [1, 340]], f2: [[0, 800], [0.3, 1250], [0.75, 1050], [1, 700]], rouco: 1, volume: [[0, 0.3], [0.12, 1], [0.7, 0.85], [1, 0]] },
  { dur: 1.9, tom: [[0, 70], [0.2, 98], [0.5, 78], [0.7, 104], [1, 52]], f1: [[0, 340], [0.2, 620], [0.5, 480], [0.7, 780], [1, 320]], f2: [[0, 760], [0.3, 1100], [0.5, 860], [0.7, 1300], [1, 640]], rouco: 1, volume: [[0, 0.2], [0.1, 1], [0.48, 0.7], [0.62, 1], [1, 0]] },
  { dur: 0.6, tom: [[0, 130], [0.4, 165], [1, 95]], f1: [[0, 450], [0.4, 820], [1, 420]], f2: [[0, 950], [0.4, 1400], [1, 850]], rouco: 0.8, volume: [[0, 0.4], [0.2, 1], [1, 0]] },
]
const GEMIDOS: Voz[] = [
  { dur: 1.4, tom: [[0, 96], [0.4, 128], [1, 78]], f1: [[0, 320], [0.5, 560], [1, 340]], f2: [[0, 720], [0.5, 950], [1, 680]], rouco: 0.35, volume: [[0, 0], [0.25, 0.9], [0.7, 0.8], [1, 0]] },
  { dur: 1.1, tom: [[0, 150], [0.5, 118], [1, 135]], f1: [[0, 400], [0.5, 700], [1, 520]], f2: [[0, 1100], [0.5, 1000], [1, 1500]], rouco: 0.45, volume: [[0, 0], [0.2, 1], [0.8, 0.7], [1, 0]] },
]

type Nome = 'peido' | 'balao' | 'arroto' | 'gemido' | 'mastiga' | 'tiro' | 'gosma' | 'cabeca' | 'vazia' | 'solta' | 'encaixa' | 'onda' | 'fim' | 'passo' | 'bonus' | 'explode' | 'vitoria'
const VOLUME: Record<Nome, number> = { peido: 0.75, balao: 0.6, arroto: 1, gemido: 0.4, mastiga: 0.85, tiro: 0.5, gosma: 0.55, cabeca: 0.6, vazia: 0.5, solta: 0.5, encaixa: 0.65, onda: 0.5, fim: 0.6, passo: 0.3, bonus: 0.6, explode: 0.75, vitoria: 0.65 }

function gerarSons(): Record<Nome, AudioBuffer[]> {
  return {
    peido: PEIDOS.map(peido), balao: [peido(BALAO)], arroto: ARROTOS.map(voz), gemido: GEMIDOS.map(voz), mastiga: [mastigar()],
    tiro: [batida(0.25, [{ f0: 520, f1: 110, queda: 0.1, v: 0.8 }, { ruido: 1, corte: 0.6, queda: 0.09, v: 0.9 }])],
    gosma: [batida(0.35, [{ f0: 210, f1: 60, queda: 0.15, v: 0.9 }, { ruido: 1, corte: 0.2, queda: 0.2, v: 1.6 }, { t: 0.1, f0: 900, f1: 400, queda: 0.06, v: 0.25 }])],
    cabeca: [batida(0.6, [{ f0: 240, f1: 900, queda: 0.1, v: 0.8 }, { ruido: 1, corte: 0.3, queda: 0.15, v: 1.2 }, { t: 0.08, f0: 784, queda: 0.25, v: 0.35 }, { t: 0.16, f0: 1175, queda: 0.4, v: 0.35 }])],
    vazia: [batida(0.09, [{ f0: 1500, f1: 700, queda: 0.03, v: 0.7 }, { ruido: 1, queda: 0.03, v: 0.8 }])],
    solta: [batida(0.2, [{ f0: 700, f1: 260, queda: 0.07, v: 0.7 }, { t: 0.08, ruido: 1, corte: 0.4, queda: 0.09, v: 0.9 }])],
    encaixa: [batida(0.35, [{ ruido: 1, corte: 0.35, queda: 0.05, v: 1 }, { f0: 300, f1: 180, queda: 0.06, v: 0.8 }, { t: 0.13, f0: 900, f1: 1300, queda: 0.12, v: 0.6 }])],
    onda: [batida(1, [{ f0: 165, queda: 0.35, v: 0.7 }, { t: 0.2, f0: 156, queda: 0.35, v: 0.7 }, { t: 0.4, f0: 247, queda: 0.7, v: 0.9 }])],
    fim: [batida(1.7, [{ f0: 330, queda: 0.4, v: 0.7 }, { t: 0.3, f0: 311, queda: 0.4, v: 0.7 }, { t: 0.6, f0: 294, queda: 0.4, v: 0.7 }, { t: 0.9, f0: 277, f1: 130, queda: 1.2, v: 1 }])],
    bonus: [batida(0.7, [523, 659, 784, 1047].map((f, i) => ({ t: i * 0.07, f0: f, queda: 0.3, v: 0.6 })))],
    explode: [batida(0.7, [{ f0: 130, f1: 34, queda: 0.5, v: 1.2 }, { ruido: 1, corte: 0.12, queda: 0.5, v: 3 }, { ruido: 1, corte: 0.6, queda: 0.12, v: 0.7 }])],
    vitoria: [batida(1.9, [[0, 392], [0.15, 392], [0.3, 392], [0.45, 523], [0.8, 466], [1.0, 523], [1.0, 659], [1.0, 784]].map(([t, f]) => ({ t, f0: f, queda: t < 1 ? 0.32 : 0.9, v: 0.5 })))],
    passo: [batida(0.14, [{ f0: 120, f1: 55, queda: 0.08, v: 1 }, { ruido: 1, corte: 0.15, queda: 0.06, v: 0.8 }])],
  }
}

// ---------- Trilha ----------
const ruido = (c: BaseAudioContext, dur: number) => {
  const b = c.createBuffer(1, Math.ceil(dur * c.sampleRate), c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const s = c.createBufferSource(); s.buffer = b
  return s
}
/** Ganho com ataque rápido e queda exponencial. */
const envelope = (c: BaseAudioContext, t: number, pico: number, queda: number, ataque = 0.002) => {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(pico, t + ataque)
  g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + queda)
  return g
}
const filtro = (c: BaseAudioContext, tipo: BiquadFilterType, f: number, q = 0.7) => {
  const n = c.createBiquadFilter(); n.type = tipo; n.frequency.value = f; n.Q.value = q
  return n
}
const BPM = 138, TEMPO = 60 / BPM, COMPASSOS = 16, DURACAO = COMPASSOS * 4 * TEMPO
const nota = (n: number) => 440 * 2 ** ((n - 69) / 12)

/** Trilha original: riff em mi menor, 16 compassos, com guitarra distorcida, baixo e bateria. */
function comporTrilha(c: BaseAudioContext) {
  const mesa = c.createDynamicsCompressor()
  mesa.threshold.value = -14; mesa.ratio.value = 4
  const saida = c.createGain(); saida.gain.value = 0.62
  mesa.connect(saida).connect(c.destination)

  const dist = c.createWaveShaper(), curva = new Float32Array(1024)
  for (let i = 0; i < 1024; i++) curva[i] = Math.tanh((i / 511.5 - 1) * 7)
  dist.curve = curva; dist.oversample = '2x'
  const caixaSom = filtro(c, 'lowpass', 3300), corpo = filtro(c, 'peaking', 750, 0.9), limpa = filtro(c, 'highpass', 95)
  corpo.gain.value = 4
  const gGuit = c.createGain(); gGuit.gain.value = 0.2
  dist.connect(limpa).connect(corpo).connect(caixaSom).connect(gGuit).connect(mesa)

  const guitarra = (t: number, n: number, dur: number, abafada: boolean) => {
    for (const [i, det] of [[0, -6], [0, 7], [7, 3], [12, -3]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = nota(n + i); o.detune.value = det
      const g = c.createGain(), d = abafada ? 0.075 : dur * 0.94
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.004)
      g.gain.setValueAtTime(0.2, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d)
      o.connect(g).connect(dist); o.start(t); o.stop(t + d + 0.02)
    }
  }
  const baixo = (t: number, n: number, dur: number) => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = nota(n - 12)
    o.connect(filtro(c, 'lowpass', 520, 2)).connect(envelope(c, t, 0.36, dur * 1.3, 0.005)).connect(mesa); o.start(t); o.stop(t + dur * 1.4)
  }
  const solo = (t: number, n: number, dur: number) => {
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = nota(n)
    o.connect(filtro(c, 'lowpass', 2400)).connect(envelope(c, t, 0.085, dur * 1.2, 0.008)).connect(mesa); o.start(t); o.stop(t + dur * 1.3)
  }
  const bumbo = (t: number) => {
    const o = c.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.09)
    o.connect(envelope(c, t, 0.85, 0.2)).connect(mesa); o.start(t); o.stop(t + 0.25)
  }
  const chiado = (t: number, tipo: BiquadFilterType, f: number, v: number, q: number) => {
    const s = ruido(c, q + 0.03); s.connect(filtro(c, tipo, f, 0.6)).connect(envelope(c, t, v, q)).connect(mesa); s.start(t)
  }
  const caixa = (t: number) => { chiado(t, 'bandpass', 2100, 0.6, 0.15); const o = c.createOscillator(); o.frequency.value = 185; o.connect(envelope(c, t, 0.35, 0.09)).connect(mesa); o.start(t); o.stop(t + 0.12) }

  // Colcheias por compasso: [altura, duração em colcheias, abafada]
  type N = [number, number, boolean]
  const A: N[][] = [
    [[40, 1, false], [40, 1, true], [40, 1, true], [43, 1, false], [40, 1, true], [45, 1, false], [40, 1, true], [46, 1, false]],
    [[45, 2, false], [43, 1, false], [40, 1, true], [40, 1, true], [38, 1, false], [40, 2, false]],
  ]
  const B: N[][] = [[[48, 3, false], [48, 1, true], [50, 4, false]], [[43, 3, false], [43, 1, true], [47, 4, false]]]
  const c8 = TEMPO / 2
  for (let k = 0; k < COMPASSOS; k++) {
    const t0 = k * 4 * TEMPO, refrao = k >= 8 && k < 14, linha = (refrao ? B : A)[k % 2]
    let p = 0
    for (const [n, d, ab] of linha) { guitarra(t0 + p * c8, n, d * c8, ab); for (let i = 0; i < d; i++) baixo(t0 + (p + i) * c8, n, c8 * 0.8); p += d }
    for (const b of refrao ? [0, 1.5, 2, 3.5] : [0, 0.75, 2, 2.5]) bumbo(t0 + b * TEMPO)
    caixa(t0 + TEMPO); caixa(t0 + 3 * TEMPO)
    if (k % 8 === 7) for (const b of [2.5, 3.25, 3.5, 3.75]) caixa(t0 + b * TEMPO)
    for (let i = 0; i < 8; i++) chiado(t0 + i * c8, 'highpass', 7000, i % 2 ? 0.09 : 0.15, 0.05)
    if (k % 8 === 0) chiado(t0, 'highpass', 4200, 0.4, 1.1)
    if (refrao) [[76, 79, 81, 79], [74, 71, 74, 78]][k % 2].forEach((n, i) => solo(t0 + i * TEMPO, n, TEMPO))
  }
}


async function calcular(dur: number, f: (c: BaseAudioContext) => void) {
  const c = new OfflineAudioContext(1, Math.ceil(dur * TAXA), TAXA)
  f(c)
  return c.startRendering()
}
/** Trilha com a cauda das últimas notas somada ao começo, para repetir sem emenda. */
async function gerarTrilha() {
  const b = await calcular(DURACAO + 1.2, comporTrilha), n = Math.round(DURACAO * TAXA)
  const d = b.getChannelData(0), r = new AudioBuffer({ length: n, sampleRate: TAXA, numberOfChannels: 1 }), s = r.getChannelData(0)
  s.set(d.subarray(0, n))
  for (let i = n; i < d.length; i++) s[i - n] += d[i]
  return r
}

const ler = (k: string) => { try { return localStorage.getItem(k) !== 'nao' } catch { return true } }
const gravar = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? 'sim' : 'nao') } catch { /* sem armazenamento */ } }
const VOL_MUSICA = 0.2

export class Som {
  efeitos = ler('zumbi-efeitos')
  musica = ler('zumbi-musica')
  private ctx: AudioContext | null = null
  private mestre!: AudioNode
  private volume!: GainNode
  private sons: Record<Nome, AudioBuffer[]> | null = null
  private trilha: AudioBuffer | null = null
  private tocando: AudioBufferSourceNode | null = null
  private emJogo = false

  /** Precisa ser chamado dentro de um toque: os celulares só liberam o som assim. */
  liberar() {
    if (this.ctx) { void this.ctx.resume(); return }
    try {
      const n = navigator as any
      if (n.audioSession) n.audioSession.type = 'playback' // iPhone: toca mesmo no modo silencioso
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
    } catch { return }
    void this.ctx.resume()
    const limite = this.ctx.createDynamicsCompressor()
    limite.threshold.value = -8; limite.ratio.value = 12; limite.attack.value = 0.002; limite.release.value = 0.12
    limite.connect(this.ctx.destination); this.mestre = limite
    this.volume = this.ctx.createGain(); this.volume.gain.value = VOL_MUSICA; this.volume.connect(limite)
    this.sons = gerarSons()
    void gerarTrilha().then(b => { this.trilha = b; this.atualizar() }).catch(console.warn)
  }

  /** `lado` de -1 (esquerda) a 1 (direita); `perto` de 0 a 1. Devolve a duração em segundos. */
  tocar(nome: Nome, { lado = 0, perto = 1, atraso = 0, qual = -1, tom = 0 } = {}) {
    const c = this.ctx, lista = this.sons?.[nome]
    if (!c || !lista || !this.efeitos) return 0
    const b = lista[qual >= 0 ? qual % lista.length : Math.floor(Math.random() * lista.length)]
    const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + atraso
    s.buffer = b; s.playbackRate.value = tom || 0.88 + Math.random() * 0.24
    g.gain.value = VOLUME[nome] * (0.25 + 0.75 * perto)
    s.connect(g)
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, lado)); g.connect(p).connect(this.mestre) } else g.connect(this.mestre)
    s.start(t)
    if (nome === 'arroto' || nome === 'mastiga') { // a música abre espaço para a grosseria
      const v = this.volume.gain
      v.cancelScheduledValues(t); v.setTargetAtTime(0.05, t, 0.04); v.setTargetAtTime(VOL_MUSICA, t + b.duration, 0.3)
    }
    return b.duration / s.playbackRate.value
  }

  jogo(sim: boolean) { this.emJogo = sim; this.atualizar() }
  pausar(sim: boolean) { if (sim) void this.ctx?.suspend(); else void this.ctx?.resume() }
  alternarEfeitos() { gravar('zumbi-efeitos', (this.efeitos = !this.efeitos)) }
  alternarMusica() { gravar('zumbi-musica', (this.musica = !this.musica)); this.atualizar() }
  private atualizar() {
    const deve = this.emJogo && this.musica
    if (deve && !this.tocando && this.ctx && this.trilha) {
      const s = this.ctx.createBufferSource(); s.buffer = this.trilha; s.loop = true
      s.connect(this.volume); s.start(); this.tocando = s
    } else if (!deve && this.tocando) { this.tocando.stop(); this.tocando.disconnect(); this.tocando = null }
  }
}

export const _teste = { gerarSons }
