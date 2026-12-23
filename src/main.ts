import '@fontsource/bagel-fat-one/latin-400.css'
import '@fontsource-variable/figtree/wght.css'
import './estilos.css'
import { CEREBROS, Jogo, type Placar } from './jogo'
import { abrirCamera, fecharCamera, Sensores } from './sensores'
import { Som } from './som'

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E
const video = $<HTMLVideoElement>('camera'), corpo = document.body
const sens = new Sensores(), som = new Som()
let trava: WakeLockSentinel | undefined
const recorde = { ler: () => { try { return +(localStorage.getItem('zumbi-recorde') ?? 0) } catch { return 0 } }, gravar: (n: number) => { try { localStorage.setItem('zumbi-recorde', String(n)) } catch { /* sem armazenamento */ } } }

const tela = (t: 'inicio' | 'jogo' | 'fim' | 'pausa') => { corpo.dataset.tela = t }
const reanimar = (el: HTMLElement, classe: string) => { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe) }

const CEREBRO = '<svg viewBox="0 0 40 34"><path d="M20 5c-4-5-12-3-12 3-6 0-8 7-4 10-3 6 3 11 8 9 2 5 7 4 8 1 1 3 6 4 8-1 5 2 11-3 8-9 4-3 2-10-4-10 0-6-8-8-12-3z"/><path class="s" d="M20 6v20M11 11c4-1 5 3 3 5M9 20c3-2 6 0 6 3M29 11c-4-1-5 3-3 5M31 20c-3-2-6 0-6 3"/></svg>'
$('cerebros').innerHTML = CEREBRO.repeat(CEREBROS)
const antes: Record<string, unknown> = {}
const mudou = (k: string, v: unknown) => antes[k] !== v && ((antes[k] = v), true)

const jogo = new Jogo($<HTMLCanvasElement>('mundo'), sens, som, {
  painel(p: Placar) {
    if (mudou('c', p.cerebros)) { [...$('cerebros').children].forEach((e, i) => e.classList.toggle('comido', i >= p.cerebros)); $('cerebros').setAttribute('aria-label', `${p.cerebros} cérebros`) }
    if (mudou('p', p.pontos)) $('pontos').textContent = String(p.pontos)
    if (mudou('o', p.onda)) $('onda').textContent = p.onda ? `Onda ${p.onda}` : ''
    const rec = p.recarga > 0
    if (mudou('t', `${p.tiros}${rec}`)) { $('tiros').textContent = rec ? '…' : String(p.tiros); $('recarregar').classList.toggle('ativo', rec); $('mira').classList.toggle('recarregando', rec) }
    if (rec) $('mira').style.setProperty('--r', String(1 - p.recarga / 2.6))
    const f = Math.round(p.folego); if (mudou('f', f)) { $('fugir').style.setProperty('--f', String(f / 100)); $('fugir').classList.toggle('cansado', f < 12) }
    if (mudou('a', p.agarrado)) { corpo.classList.toggle('agarrado', p.agarrado); if (p.agarrado) { $('dica').classList.remove('mostra'); $('texto').classList.remove('pula') } }
    if (mudou('n', p.precisa)) { $('soltar').innerHTML = '<i></i>'.repeat(p.precisa); antes.s = -1 }
    if (mudou('s', p.soltar)) [...$('soltar').children].forEach((e, i) => e.classList.toggle('feito', i < p.soltar))
    if (mudou('b', p.podeAtirar)) $('ouAtire').textContent = p.podeAtirar ? 'Ou acerte um tiro nele.' : 'Sem munição: só fugindo!'
    const s = $('setas')
    while (s.children.length < p.setas.length) s.appendChild(document.createElement('i'))
    ;[...s.children].forEach((e, i) => {
      const a = p.setas[i], h = e as HTMLElement; h.hidden = !a; if (!a) return
      // Quem está atrás aparece mais embaixo na borda.
      const lado = Math.abs(a.ang) > 0.5
      h.style.cssText = a.cima && !lado ? `left:calc(50% + ${Math.round(a.ang * 200)}px);top:17%;transform:translateX(-50%) rotate(-90deg)` : `${a.ang > 0 ? 'right' : 'left'}:10px;top:${32 + (Math.abs(a.ang) / Math.PI) * 34}%;--p:${a.perto.toFixed(2)};transform:scale(${(0.8 + a.perto * 0.6).toFixed(2)}) scaleX(${a.ang > 0 ? 1 : -1})`
      h.classList.toggle('perto', a.perto > 0.6)
    })
  },
  texto(t, tipo = 'bom') { const e = $('texto'); e.textContent = t; e.dataset.tipo = tipo; reanimar(e, 'pula') },
  perigo() { $('dica').textContent = sens.temGiro ? 'Perigo! Marche no lugar para eles ficarem para trás.' : 'Perigo! Toque várias vezes em Fugir.'; reanimar($('dica'), 'mostra'); reanimar($('fugir'), 'chama') },
  mordida() { reanimar($('mordida'), 'morde'); navigator.vibrate?.([200, 60, 300]) },
  fim(p) {
    const r = recorde.ler(), novo = p.pontos > r
    if (novo) recorde.gravar(p.pontos)
    $('fimPontos').textContent = String(p.pontos)
    $('fimResumo').textContent = `${p.abatidos} ${p.abatidos === 1 ? 'zumbi esvaziado' : 'zumbis esvaziados'} e ${p.onda} ${p.onda === 1 ? 'onda' : 'ondas'}. ${novo ? 'Novo recorde!' : `Recorde: ${r}`}`
    jogo.menu(); corpo.classList.remove('agarrado'); tela('fim')
  },
})
if (import.meta.env.DEV) Object.assign(window, { jogo, som, sens })
$('recorde').textContent = recorde.ler() ? `Seu recorde: ${recorde.ler()}` : ''

async function comecar() {
  const b = $<HTMLButtonElement>('jogar'); b.disabled = true; b.textContent = 'Abrindo a câmera…'
  som.liberar()
  await sens.pedir() // primeiro o sensor: no iPhone o pedido só vale dentro do toque
  if (!video.srcObject) corpo.classList.toggle('sem-camera', !(await abrirCamera(video)))
  try { trava = await navigator.wakeLock?.request('screen') } catch { /* opcional */ }
  b.disabled = false; b.textContent = 'Jogar'
  $('comoFugir').textContent = sens.temGiro ? 'Marche no lugar ou toque em Fugir!' : 'Toque rápido em Fugir!'
  tela('jogo'); jogo.comecar()
  setTimeout(() => { $('dica').textContent = sens.temGiro ? 'Gire o corpo para procurar. Marche no lugar para fugir.' : 'Arraste o dedo para olhar em volta. Toque em Fugir para escapar.'; reanimar($('dica'), 'mostra') }, 700)
}
const toque = (id: string, f: () => void) => {
  $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f() })
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f() } })
}
$('jogar').onclick = () => void comecar()
$('denovo').onclick = () => { som.liberar(); tela('jogo'); jogo.comecar() }
toque('gatilho', () => jogo.atirar()); toque('recarregar', () => jogo.recarregar()); toque('fugir', () => { jogo.passo(); reanimar($('fugir'), 'pisa') })
sens.aoPasso = () => { jogo.passo(); reanimar($('fugir'), 'pisa') }
const pausar = (s: boolean) => { if (corpo.dataset.tela === (s ? 'jogo' : 'pausa')) { jogo.pausar(s); if ((jogo.modo === 'pausado') === s) tela(s ? 'pausa' : 'jogo') } }
$('pausar').onclick = () => pausar(true); $('voltar').onclick = () => pausar(false)
$('sair').onclick = () => { som.pausar(false); som.jogo(false); fecharCamera(video); void trava?.release(); corpo.classList.remove('sem-camera', 'agarrado'); $('recorde').textContent = recorde.ler() ? `Seu recorde: ${recorde.ler()}` : ''; jogo.menu(); tela('inicio') }
const botoesSom = () => { $('efeitos').setAttribute('aria-pressed', String(som.efeitos)); $('musica').setAttribute('aria-pressed', String(som.musica)) }
$('efeitos').onclick = () => { som.alternarEfeitos(); botoesSom() }; $('musica').onclick = () => { som.alternarMusica(); botoesSom() }; botoesSom()

let ult: { x: number; y: number } | null = null
$('mundo').addEventListener('pointerdown', e => { ult = { x: e.clientX, y: e.clientY } })
addEventListener('pointermove', e => { if (ult) { sens.arrastar(e.clientX - ult.x, e.clientY - ult.y); ult = { x: e.clientX, y: e.clientY } } })
addEventListener('pointerup', () => { ult = null }); addEventListener('pointercancel', () => { ult = null })
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { pausar(true); return }
  // O iPhone encerra a câmera quando a tela é bloqueada.
  const f = (video.srcObject as MediaStream | null)?.getVideoTracks()[0]
  if (f?.readyState === 'ended') await abrirCamera(video); else if (f) void video.play().catch(() => {})
  if (f) try { trava = await navigator.wakeLock?.request('screen') } catch { /* opcional */ }
})

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('./sw.js')
  addEventListener('load', () => setTimeout(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin))
    ;(await navigator.serviceWorker.ready).active?.postMessage({ urls })
  }, 3000))
}
