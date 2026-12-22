import { AR } from './aruco/aruco.js'

let detector: any

/** Procura um marcador de jogador (1 a 10) dentro do recorte. */
export function lerMarcador(img: ImageData): number | null {
  detector ??= new AR.Detector({ dictionaryName: 'ARUCO_MIP_36h12', maxHammingDistance: 3 })
  try {
    for (const m of detector.detect(img)) if (m.id >= 1 && m.id <= 10) return m.id
  } catch { /* recorte sem contorno útil */ }
  return null
}

export const svgMarcador = (id: number): string => new AR.Dictionary('ARUCO_MIP_36h12').generateSVG(id)
