import { Nucleo } from './nucleo'

const nucleo = new Nucleo()
self.onmessage = async (e: MessageEvent) => {
  const m = e.data
  try {
    if (m.tipo === 'iniciar') {
      await nucleo.iniciar(m.base, m.soCpu)
      self.postMessage({ tipo: 'pronto', delegado: nucleo.delegado })
    } else {
      self.postMessage({ tipo: 'quadro', r: nucleo.processar(m.bmp, m.capturadoEm, m.nivel, m.marcadores) })
    }
  } catch (err) {
    self.postMessage({ tipo: 'erro', fase: m.tipo, msg: String(err) })
  }
}
