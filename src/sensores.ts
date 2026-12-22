import { Euler, MathUtils, Quaternion, Vector3 } from 'three'

export async function abrirCamera(video: HTMLVideoElement): Promise<boolean> {
  try {
    const f = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
    video.srcObject = f
    await video.play()
    return true
  } catch (e) { console.warn('Câmera:', e); return false }
}
export function fecharCamera(v: HTMLVideoElement) {
  ;(v.srcObject as MediaStream | null)?.getTracks().forEach(t => t.stop()); v.srcObject = null
}

/** Para onde o celular aponta e os passos de quem marcha no lugar. */
export class Sensores {
  /** true quando o giroscópio está mandando dados; senão, arrasta-se o dedo. */
  temGiro = false
  aoPasso: (() => void) | null = null
  private alvo = new Quaternion()
  private rumo = 0
  private rumoPronto = false
  private arrasto = { x: 0, y: 0 }
  private media = 9.8
  private alto = false
  private ultimoPasso = 0

  /** Chamar dentro de um toque: o iPhone pede autorização. */
  async pedir() {
    const pedidos = [(window as any).DeviceOrientationEvent, (window as any).DeviceMotionEvent]
      .filter(D => typeof D?.requestPermission === 'function').map(D => D.requestPermission().catch(() => 'denied'))
    await Promise.all(pedidos)
    addEventListener('deviceorientation', this.girou)
    addEventListener('devicemotion', this.mexeu)
  }
  recentrar() { this.rumoPronto = false; this.arrasto = { x: 0, y: 0 } }
  arrastar(dx: number, dy: number) {
    if (this.temGiro) return
    this.arrasto.x += dx * 0.0045; this.arrasto.y = MathUtils.clamp(this.arrasto.y + dy * 0.0045, -1.1, 1.1)
  }

  private girou = (e: DeviceOrientationEvent) => {
    if (e.alpha == null || e.beta == null || e.gamma == null) return
    this.temGiro = true
    const r = MathUtils.degToRad, tela = r(screen.orientation?.angle ?? (window as any).orientation ?? 0)
    this.alvo.setFromEuler(new Euler(r(e.beta), r(e.alpha), -r(e.gamma), 'YXZ'))
      .multiply(new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)) // a câmera olha pelas costas do aparelho
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -tela))
    if (!this.rumoPronto) {
      const f = new Vector3(0, 0, -1).applyQuaternion(this.alvo)
      // Apontado para o chão não há rumo confiável: espera levantar.
      if (Math.hypot(f.x, f.z) > 0.35) { this.rumo = Math.atan2(f.x, -f.z); this.rumoPronto = true }
    }
    this.alvo.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.rumo))
  }
  private mexeu = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (a?.x == null || a.y == null || a.z == null) return
    const m = Math.hypot(a.x, a.y, a.z), t = performance.now()
    this.media += (m - this.media) * 0.04
    const d = m - this.media
    if (!this.alto && d > 2.4 && t - this.ultimoPasso > 260) { this.alto = true; this.ultimoPasso = t; this.aoPasso?.() } else if (d < 0.6) this.alto = false
  }

  aplicar(q: Quaternion, dt: number) {
    if (this.temGiro) q.slerp(this.alvo, 1 - Math.exp(-dt * 28))
    else q.setFromEuler(new Euler(this.arrasto.y, this.arrasto.x, 0, 'YXZ'))
  }
}
