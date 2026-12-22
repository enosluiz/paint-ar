import type { ResultadoQuadro } from './tipos'
import type { Nivel, Nucleo } from './nucleo'

/** Do melhor para o mais leve: resolução, pessoas acompanhadas e quadros entre buscas. */
const NIVEIS: Nivel[] = [
  { lado: 720, pessoas: 4, busca: 3 },
  { lado: 640, pessoas: 3, busca: 4 },
  { lado: 480, pessoas: 3, busca: 6 },
  { lado: 360, pessoas: 2, busca: 8 },
]
export const META_DETECCOES = 12

/** Leva quadros da câmera ao núcleo, um por vez, e ajusta a resolução para manter o ritmo. */
export class Motor {
  delegado = ''
  onde = ''
  nivel = 1
  porSegundo = 0
  ultimo: ResultadoQuadro | null = null
  marcadores = true
  aoDetectar: ((r: ResultadoQuadro) => void) | null = null
  aoFalhar: ((msg: string) => void) | null = null
  private worker: Worker | null = null
  private local: Nucleo | null = null
  private video: HTMLVideoElement | null = null
  private ocupado = false
  private novo = false
  private quadroEm = 0
  private ligado = false
  private tempos: number[] = []
  private ajustadoEm = 0
  private erros = 0

  get lado() { return NIVEIS[this.nivel].lado }

  async iniciar() {
    const base = new URL('./', document.baseURI).href
    // ?cpu na barra de endereço desliga a GPU, para comparar aparelhos com defeito.
    const soCpu = new URLSearchParams(location.search).has('cpu')
    try {
      this.worker = new Worker(new URL('./nucleo.worker.ts', import.meta.url), { type: 'module' })
      this.delegado = await new Promise<string>((ok, falha) => {
        this.worker!.onmessage = e => (e.data.tipo === 'pronto' ? ok(e.data.delegado) : falha(new Error(e.data.msg)))
        this.worker!.onerror = e => falha(new Error(e.message))
        this.worker!.postMessage({ tipo: 'iniciar', base, soCpu })
      })
      this.onde = 'separado'
      this.worker.onmessage = e => (e.data.tipo === 'quadro' ? this.receber(e.data.r) : this.falhar(e.data.msg))
    } catch (e) {
      // iOS antigo não faz WebGL em segundo plano: roda na página.
      console.warn('Worker indisponível, usando a página:', e)
      this.worker?.terminate(); this.worker = null
      const { Nucleo } = await import('./nucleo')
      this.local = new Nucleo()
      await this.local.iniciar(base, soCpu)
      this.delegado = this.local.delegado; this.onde = 'na página'
    }
  }

  ligar(video: HTMLVideoElement) {
    this.video = video
    this.tempos = []
    this.ajustadoEm = performance.now()
    if (this.ligado) return
    this.ligado = true
    this.vigiar()
  }
  desligar() { this.ligado = false; this.video = null; this.ultimo = null }

  /** Acompanha os quadros da câmera; se o aviso do navegador falhar, tenta a cada 200 ms. */
  private vigiar() {
    const v = this.video
    if (!this.ligado || !v) return
    let feito = false
    const ir = () => {
      if (feito) return
      feito = true
      this.quadroEm = performance.now(); this.novo = true
      void this.enviar(); this.vigiar()
    }
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(ir)
    else requestAnimationFrame(ir)
    setTimeout(ir, 200)
  }

  private async enviar() {
    const v = this.video
    if (!this.ligado || !v || this.ocupado || !this.novo) return
    if (v.readyState < 2 || !v.videoWidth || document.hidden) return
    this.ocupado = true; this.novo = false
    const capturadoEm = this.quadroEm
    try {
      const bmp = await createImageBitmap(v)
      if (this.worker) this.worker.postMessage({ tipo: 'quadro', bmp, capturadoEm, nivel: NIVEIS[this.nivel], marcadores: this.marcadores }, [bmp])
      else this.receber(this.local!.processar(bmp, capturadoEm, NIVEIS[this.nivel], this.marcadores))
    } catch (e) { this.falhar(String(e)) }
  }

  private receber(r: ResultadoQuadro) {
    this.ocupado = false
    this.erros = 0
    if (!this.ligado) return
    const t = performance.now()
    this.ultimo = r
    this.tempos.push(t)
    while (this.tempos.length && t - this.tempos[0] > 2000) this.tempos.shift()
    const n = this.tempos.length
    this.porSegundo = n > 1 ? ((n - 1) * 1000) / (t - this.tempos[0]) : 0
    if (t - this.ajustadoEm > 3000 && n > 3) {
      if (this.porSegundo < META_DETECCOES && this.nivel < NIVEIS.length - 1) { this.nivel++; this.ajustadoEm = t; this.tempos = [] }
      else if (this.porSegundo > 24 && this.nivel > 1 && t - this.ajustadoEm > 15000) { this.nivel--; this.ajustadoEm = t; this.tempos = [] }
    }
    this.aoDetectar?.(r)
    void this.enviar() // já há quadro novo esperando
  }

  private falhar(msg: string) {
    this.ocupado = false
    console.error('Detecção:', msg)
    if (++this.erros >= 5) { this.ligado = false; this.aoFalhar?.(msg) }
  }
}
