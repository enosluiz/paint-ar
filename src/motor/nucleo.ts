import { ObjectDetector, PoseLandmarker } from '@mediapipe/tasks-vision'
import { extrairAssinatura, medirLuz } from './assinatura'
import { dist, meio, OMBRO_D, OMBRO_E, QUADRIL_D, QUADRIL_E } from './geometria'
import { lerMarcador } from './marcador'
import type { Deteccao, PontoCorpo, ResultadoQuadro } from './tipos'

type Tela = OffscreenCanvas | HTMLCanvasElement
type Ctx = OffscreenCanvasRenderingContext2D
interface Caixa { x: number; y: number; w: number; h: number }
export interface Nivel { lado: number; pessoas: number; busca: number }

const novaTela = (): Tela =>
  typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')

/** O MediaPipe envia estatísticas de uso ao Google. Aqui nada sai para outro endereço. */
function bloquearSaidas() {
  const g = globalThis as any
  if (g.__semSaida) return
  g.__semSaida = true
  const daqui = (u: string) => new URL(u, g.location.href).origin === g.location.origin || /^(blob|data):/.test(u)
  const f = g.fetch.bind(g)
  g.fetch = (r: RequestInfo | URL, i?: RequestInit) =>
    daqui(r instanceof Request ? r.url : String(r)) ? f(r, i) : Promise.reject(new TypeError('Envio externo bloqueado'))
  if (g.XMLHttpRequest) {
    const abrir = g.XMLHttpRequest.prototype.open
    g.XMLHttpRequest.prototype.open = function (m: string, u: string, ...resto: unknown[]) {
      if (!daqui(String(u))) throw new TypeError('Envio externo bloqueado')
      return abrir.call(this, m, u, ...(resto.length ? resto : [true]))
    }
  }
  if (g.navigator?.sendBeacon) try { g.navigator.sendBeacon = () => false } catch { /* somente leitura */ }
}

const cobre = (a: Caixa, b: Caixa) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0
}

/** O detector às vezes vê uma "pessoa" menor dentro de outra (um braço, uma estampa). Descarta. */
const semFantasmas = (cs: Caixa[]) =>
  cs.filter(a => !cs.some(b => b !== a && a.h < b.h * 0.72 && cobre(a, b) > 0.7))

/**
 * Todo o trabalho com imagem. Roda em um Worker; se o aparelho não aceitar, na própria página.
 *
 * O Pose Landmarker perde a segunda pessoa quando duas estão próximas. Por isso um detector
 * acha as pessoas de tempos em tempos e a pose roda em um recorte de cada uma.
 */
export class Nucleo {
  private pose!: PoseLandmarker
  private detector!: ObjectDetector
  private tela = novaTela()
  private recorte = novaTela()
  private marca = novaTela()
  private caixas: Caixa[] = []
  private quadro = 0
  private desdeBusca = 99
  delegado = 'GPU'

  async iniciar(base: string, soCpu: boolean) {
    bloquearSaidas()
    // Carrega o motor como módulo, igual no Worker e na página.
    const caminho = new URL('mediapipe/vision_wasm_module_internal', base).href
    const fabrica = (await import(/* @vite-ignore */ `${caminho}.js`)).default
    const wasm = () => {
      ;(globalThis as any).ModuleFactory = fabrica // o MediaPipe apaga após cada uso
      return { wasmLoaderPath: '', wasmBinaryPath: `${caminho}.wasm` }
    }
    const criar = async (delegate: 'GPU' | 'CPU') => {
      this.pose = await PoseLandmarker.createFromOptions(wasm(), {
        baseOptions: { modelAssetPath: new URL('modelos/pose_landmarker_lite.task', base).href, delegate },
        runningMode: 'IMAGE', numPoses: 1, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.5,
      })
      this.detector = await ObjectDetector.createFromOptions(wasm(), {
        baseOptions: { modelAssetPath: new URL('modelos/efficientdet_lite0.tflite', base).href, delegate },
        runningMode: 'IMAGE', categoryAllowlist: ['person'], scoreThreshold: 0.4, maxResults: 6,
      })
      // Primeira execução compila o modelo e confirma que ele funciona de fato.
      const c = novaTela(); c.width = c.height = 64
      const x = c.getContext('2d') as Ctx
      x.fillRect(0, 0, 64, 64)
      const vazio = x.getImageData(0, 0, 64, 64)
      this.pose.detect(vazio); this.detector.detect(vazio)
      this.delegado = delegate
      const t = performance.now()
      this.detector.detect(vazio); this.pose.detect(vazio)
      return performance.now() - t
    }
    if (soCpu) { await criar('CPU'); return }
    let gpu = Infinity
    try { gpu = await criar('GPU') } catch (e) { console.warn('Sem GPU:', e) }
    if (gpu < 120) return
    // GPU ausente ou lenta demais (alguns aparelhos a emulam): fica com o que for mais rápido.
    const antes = [this.pose, this.detector] as const
    if (await criar('CPU') > gpu) { this.pose.close(); this.detector.close(); [this.pose, this.detector] = antes; this.delegado = 'GPU' }
    else antes.forEach(m => m?.close())
  }

  processar(bmp: ImageBitmap, capturadoEm: number, nivel: Nivel, lerMarcadores: boolean): ResultadoQuadro {
    const t0 = performance.now()
    const W = bmp.width, H = bmp.height
    const esc = Math.min(1, nivel.lado / Math.max(W, H))
    const w = Math.round(W * esc), h = Math.round(H * esc)
    if (this.tela.width !== w || this.tela.height !== h) { this.tela.width = w; this.tela.height = h; this.caixas = [] }
    const ctx = this.tela.getContext('2d', { willReadFrequently: true }) as Ctx
    ctx.drawImage(bmp, 0, 0, w, h)
    const img = ctx.getImageData(0, 0, w, h)
    const luz = medirLuz(img.data)
    this.quadro++

    // 1. Onde há gente. Entre as buscas, segue as caixas do quadro anterior.
    if (++this.desdeBusca >= nivel.busca || !this.caixas.length) {
      this.desdeBusca = 0
      const achadas = this.detector.detect(img).detections.map(d => {
        const b = d.boundingBox!
        return { x: b.originX / esc, y: b.originY / esc, w: b.width / esc, h: b.height / esc }
      }).filter(b => b.h > H * 0.12)
      // Mantém quem o detector perdeu mas a pose ainda acompanha.
      this.caixas = semFantasmas([...achadas, ...this.caixas.filter(c => !achadas.some(a => cobre(a, c) > 0.6))])
    }
    // Quem está perto da mira tem prioridade.
    const longe = (c: Caixa) => Math.abs(c.x + c.w / 2 - W / 2) - c.h * 0.2
    this.caixas = this.caixas.sort((a, b) => longe(a) - longe(b)).slice(0, nivel.pessoas)

    // 2. Pose de cada pessoa, no recorte dela.
    const pessoas: Deteccao[] = [], novas: Caixa[] = []
    for (const c of this.caixas) {
      const pontos = this.posar(bmp, c)
      if (!pontos) continue
      const ombros = meio(pontos[OMBRO_E], pontos[OMBRO_D]), quadris = meio(pontos[QUADRIL_E], pontos[QUADRIL_D])
      const centro = meio(ombros, quadris), tam = dist(ombros, quadris)
      if (tam < H * 0.03 || centro.x < 0 || centro.x > W || centro.y < 0 || centro.y > H) continue
      const repetida = pessoas.some(o => {
        const oc = meio(meio(o.pontos[OMBRO_E], o.pontos[OMBRO_D]), meio(o.pontos[QUADRIL_E], o.pontos[QUADRIL_D]))
        return dist(oc, centro) < tam * 0.3
      })
      if (repetida) continue
      pessoas.push({
        pontos, assinatura: extrairAssinatura(img, luz, pontos, esc),
        // Um quadro sim, um não: o marcador vale por mais de um segundo.
        marcador: lerMarcadores && this.quadro % 2 === 0 ? this.marcadorEm(bmp, centro, tam) : null,
      })
      novas.push(caixaDosPontos(pontos, tam, W, H))
    }
    // Perdeu alguém: procura de novo já no próximo quadro.
    if (novas.length < this.caixas.length) this.desdeBusca = Math.max(this.desdeBusca, nivel.busca - 1)
    const boas = semFantasmas(novas)
    const finais = pessoas.filter((_, i) => boas.includes(novas[i]))
    this.caixas = boas
    bmp.close()
    return { pessoas: finais, largura: W, altura: H, brilho: luz.brilho, capturadoEm, processamentoMs: performance.now() - t0 }
  }

  private posar(bmp: ImageBitmap, c: Caixa): PontoCorpo[] | null {
    const mx = c.w * 0.15 + c.h * 0.02, my = c.h * 0.06
    const x = c.x - mx, y = c.y - my, w = c.w + 2 * mx, h = c.h + 2 * my
    const k = Math.min(1, 288 / Math.max(w, h)), rw = Math.max(16, Math.round(w * k)), rh = Math.max(16, Math.round(h * k))
    if (this.recorte.width !== rw || this.recorte.height !== rh) { this.recorte.width = rw; this.recorte.height = rh }
    const ctx = this.recorte.getContext('2d', { willReadFrequently: true }) as Ctx
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, rw, rh)
    ctx.drawImage(bmp, x, y, w, h, 0, 0, rw, rh)
    const l = this.pose.detect(ctx.getImageData(0, 0, rw, rh)).landmarks[0]
    return l ? l.map(p => ({ x: x + p.x * w, y: y + p.y * h, v: p.visibility ?? 1 })) : null
  }

  /** Recorta o tronco na resolução total da câmera, onde o marcador é legível. */
  private marcadorEm(bmp: ImageBitmap, c: { x: number; y: number }, tam: number) {
    const lado = Math.round(tam * 1.5), x = Math.round(c.x - lado / 2), y = Math.round(c.y - lado / 2)
    const s = Math.min(320, lado)
    this.marca.width = s; this.marca.height = s
    const ctx = this.marca.getContext('2d', { willReadFrequently: true }) as Ctx
    ctx.fillStyle = '#888'; ctx.fillRect(0, 0, s, s)
    ctx.drawImage(bmp, x, y, lado, lado, 0, 0, s, s)
    return lerMarcador(ctx.getImageData(0, 0, s, s))
  }
}

function caixaDosPontos(p: PontoCorpo[], tam: number, W: number, H: number): Caixa {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y) }
  // O ponto mais alto é o olho: soma o resto da cabeça.
  // De perto, pernas caem fora da imagem: a caixa para na borda.
  x0 = Math.max(0, x0 - tam * 0.1); y0 = Math.max(0, y0 - tam * 0.3)
  x1 = Math.min(W, x1 + tam * 0.1); y1 = Math.min(H, y1 + tam * 0.05)
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }
}
