import { createRoot } from 'react-dom/client'
import '@fontsource/bagel-fat-one/latin-400.css'
import '@fontsource-variable/figtree/wght.css'
import './estilos.css'
import { App } from './App'

createRoot(document.getElementById('raiz')!).render(<App />)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('./sw.js')
  // Guarda também os arquivos já carregados, para abrir sem internet na próxima vez.
  addEventListener('load', () => setTimeout(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin))
    ;(await navigator.serviceWorker.ready).active?.postMessage({ urls })
  }, 4000))
}
