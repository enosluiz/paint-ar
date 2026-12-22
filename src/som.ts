/**
 * Efeitos e trilha gerados no aparelho: nada para baixar e nenhum direito de terceiros.
 * Tudo é calculado uma vez e só tocado depois, para não disputar tempo com a detecção.
 */
type Efeito = 'tiro' | 'corpo' | 'cabeca' | 'erro' | 'duvida'
const TAXA = 32000
/** Iguala o volume percebido sem estourar junto com a música. */
const VOLUME: Record<Efeito, number> = { tiro: 0.7, corpo: 0.7, cabeca: 1, erro: 2.2, duvida: 1 }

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
function sopro(c: BaseAudioContext, t: number, tipo: BiquadFilterType, f0: number, f1: number, pico: number, queda: number, q = 0.7) {
  const s = ruido(c, queda + 0.05), f = filtro(c, tipo, f0, q)
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + queda)
  s.connect(f).connect(envelope(c, t, pico, queda)).connect(c.destination); s.start(t)
}
function tom(c: BaseAudioContext, t: number, forma: OscillatorType, f0: number, f1: number, pico: number, queda: number) {
  const o = c.createOscillator(); o.type = forma
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + queda)
  o.connect(envelope(c, t, pico, queda)).connect(c.destination); o.start(t); o.stop(t + queda + 0.05)
}

const RECEITAS: Record<Efeito, [number, (c: BaseAudioContext) => void]> = {
  // Marcador de paintball: estalo de ar comprimido, não disparo de arma de fogo.
  tiro: [0.3, c => {
    tom(c, 0, 'triangle', 420, 90, 0.75, 0.09)
    sopro(c, 0, 'bandpass', 1900, 700, 0.9, 0.07, 1.1)
    sopro(c, 0.03, 'highpass', 3200, 5200, 0.16, 0.2)
  }],
  corpo: [0.4, c => {
    tom(c, 0, 'sine', 190, 60, 0.75, 0.13)
    sopro(c, 0, 'lowpass', 2600, 300, 0.95, 0.17, 2)
    ;[0.09, 0.14, 0.2].forEach((t, i) => tom(c, t, 'sine', 900 - i * 160, 380, 0.13, 0.05)) // gotas
  }],
  cabeca: [0.95, c => {
    sopro(c, 0, 'lowpass', 3400, 350, 0.8, 0.16, 2)
    ;[659, 988, 1319].forEach((f, i) => { tom(c, 0.05 + i * 0.075, 'square', f, f, 0.16, 0.24); tom(c, 0.05 + i * 0.075, 'triangle', f * 2, f * 2, 0.24, 0.45) })
  }],
  erro: [0.25, c => sopro(c, 0, 'bandpass', 1500, 320, 0.4, 0.16, 1.6)],
  duvida: [0.35, c => { tom(c, 0, 'triangle', 330, 320, 0.4, 0.09); tom(c, 0.12, 'triangle', 247, 240, 0.4, 0.14) }],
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
export async function gerarTrilha() {
  const b = await calcular(DURACAO + 1.2, comporTrilha), n = Math.round(DURACAO * TAXA)
  const d = b.getChannelData(0), r = new AudioBuffer({ length: n, sampleRate: TAXA, numberOfChannels: 1 }), s = r.getChannelData(0)
  s.set(d.subarray(0, n))
  for (let i = n; i < d.length; i++) s[i - n] += d[i]
  return r
}
export const gerarEfeito = (e: Efeito) => calcular(...RECEITAS[e])

const ler = (k: string) => { try { return localStorage.getItem(k) !== 'nao' } catch { return true } }
const gravar = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? 'sim' : 'nao') } catch { /* sem armazenamento */ } }

export class Som {
  efeitosLigados = ler('paint-ar-efeitos')
  musicaLigada = ler('paint-ar-musica')
  private ctx: AudioContext | null = null
  private volume!: GainNode
  private sons = new Map<Efeito, AudioBuffer>()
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
    this.volume = this.ctx.createGain(); this.volume.gain.value = 0.3; this.volume.connect(this.ctx.destination)
    for (const e of Object.keys(RECEITAS) as Efeito[]) void gerarEfeito(e).then(b => this.sons.set(e, b)).catch(console.warn)
    void gerarTrilha().then(b => { this.trilha = b; this.atualizar() }).catch(console.warn)
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.ctx?.suspend(); else void this.ctx?.resume() })
  }

  tocar(e: Efeito, atraso = 0) {
    const c = this.ctx, b = this.sons.get(e)
    if (!c || !b || !this.efeitosLigados) return
    if (c.state !== 'running') void c.resume()
    const s = c.createBufferSource(), g = c.createGain()
    s.buffer = b; g.gain.value = VOLUME[e]
    s.playbackRate.value = e === 'cabeca' ? 1 : 0.94 + Math.random() * 0.12 // tiros seguidos não soam iguais
    s.connect(g).connect(c.destination); s.start(c.currentTime + atraso)
    // A música abaixa um instante para o acerto aparecer.
    if (this.tocando && (e === 'corpo' || e === 'cabeca')) {
      const v = this.volume.gain, t = c.currentTime + atraso
      v.cancelScheduledValues(t); v.setTargetAtTime(0.12, t, 0.02); v.setTargetAtTime(0.3, t + (e === 'cabeca' ? 0.7 : 0.25), 0.18)
    }
  }

  jogo(sim: boolean) { this.emJogo = sim; this.atualizar() }
  alternarEfeitos() { this.liberar(); gravar('paint-ar-efeitos', (this.efeitosLigados = !this.efeitosLigados)) }
  alternarMusica() { this.liberar(); gravar('paint-ar-musica', (this.musicaLigada = !this.musicaLigada)); this.atualizar() }

  private atualizar() {
    const deve = this.emJogo && this.musicaLigada
    if (deve && !this.tocando && this.ctx && this.trilha) {
      const s = this.ctx.createBufferSource(); s.buffer = this.trilha; s.loop = true
      s.connect(this.volume); s.start(); this.tocando = s
    } else if (!deve && this.tocando) { this.tocando.stop(); this.tocando.disconnect(); this.tocando = null }
  }
}
