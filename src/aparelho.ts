/** Câmera, tela ligada e bússola. */
export class ErroCamera extends Error {}

export async function abrirCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new ErroCamera('Este navegador não dá acesso à câmera. Abra o endereço com HTTPS no Chrome (Android) ou no Safari (iPhone).')
  let fluxo: MediaStream
  try {
    fluxo = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    })
  } catch (e) {
    const n = (e as DOMException).name
    throw new ErroCamera(
      n === 'NotAllowedError' ? 'A câmera está bloqueada. Libere a câmera para este site nas configurações do navegador e tente de novo.'
        : n === 'NotFoundError' ? 'Nenhuma câmera foi encontrada neste aparelho.'
          : n === 'NotReadableError' ? 'Outro aplicativo está usando a câmera. Feche-o e tente de novo.'
            : 'Não foi possível abrir a câmera. Tente de novo.')
  }
  video.srcObject = fluxo
  await video.play()
  return fluxo
}

export async function manterTelaLigada() {
  try { return await navigator.wakeLock?.request('screen') } catch { return undefined }
}

export class Bussola {
  rumo: number | null = null
  ativa = false
  private ouvir = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
    if (e.webkitCompassHeading != null) this.rumo = e.webkitCompassHeading
    else if (e.absolute && e.alpha != null) this.rumo = (360 - e.alpha) % 360
  }
  /** Precisa ser chamada dentro de um toque, por exigência do iOS. */
  async pedir(): Promise<boolean> {
    const D = (window as any).DeviceOrientationEvent
    if (!D) return false
    try { if (D.requestPermission && (await D.requestPermission()) !== 'granted') return false } catch { return false }
    addEventListener('deviceorientationabsolute' as any, this.ouvir)
    addEventListener('deviceorientation', this.ouvir as any)
    return (this.ativa = true)
  }
}
