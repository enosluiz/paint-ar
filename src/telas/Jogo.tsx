import { useEffect, useRef, useState } from 'react'
import type { Bussola } from '../aparelho'
import type { Som } from '../som'
import { Efeitos, VOO } from '../efeitos'
import { regiaoAtingida } from '../motor/geometria'
import type { Motor } from '../motor/motor'
import { disparar, IDADE_MAXIMA, Rastreador, type Disparo, type Pista } from '../motor/rastreador'
import type { Jogador, Ponto, Regiao, Vista } from '../motor/tipos'

const INTERVALO = 300 // pistola
const COR_TIRO = '#ffd60a'
const NOME_REGIAO = { cabeca: 'cabeça', corpo: 'corpo' } as const
const pct = (v: number) => `${Math.round(v * 100)}%`

interface Passo { jogador: number; regiao: Regiao; vista: Vista }
interface Marcado { passo: Passo; certo: boolean; obtido: string }

/** 10 tiros: cada jogador, cabeça e corpo, frente e costas, e dois repetidos. */
const ROTEIRO: Passo[] = [
  ...[0, 1].flatMap(jogador => (['frente', 'costas'] as const).flatMap(vista => (['corpo', 'cabeca'] as const).map(regiao => ({ jogador, vista, regiao })))),
  { jogador: 0, regiao: 'cabeca', vista: 'costas' }, { jogador: 1, regiao: 'cabeca', vista: 'costas' },
]

interface Painel { fps: number; det: number; lat: number; lado: number; brilho: number; pistas: Pista[]; cruz: number; aviso: string }

export function Jogo({ motor, som, bussola, jogadores, aoVoltar }: { motor: Motor; som: Som; bussola: Bussola; jogadores: Jogador[]; aoVoltar: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const [rast] = useState(() => new Rastreador(jogadores))
  const [efeitos] = useState(() => new Efeitos())
  const ref = useRef({ diag: true, limite: 0.6, ultimoTiro: 0, pendente: 0 })
  const [diag, setDiag] = useState(true)
  const [limite, setLimite] = useState(0.6)
  const [painel, setPainel] = useState<Painel | null>(null)
  const [msg, setMsg] = useState<{ t: string; s?: string; tipo: Disparo['tipo']; n: number } | null>(null)
  const [aceite, setAceite] = useState<{ passos: Marcado[]; cruz: { ok: number; troca: number } } | null>(null)
  const [, redesenhar] = useState(0)
  const [copiado, setCopiado] = useState('')
  ref.current.diag = diag; ref.current.limite = limite

  useEffect(() => {
    motor.aoDetectar = r => {
      rast.atualizar(r, bussola.rumo)
      const p = ref.current.pendente
      if (p && r.capturadoEm >= p - IDADE_MAXIMA) { ref.current.pendente = 0; resolver.current(p) }
    }
    let vivo = true, quadros = 0, t0 = performance.now()
    const c = tela.current!, ctx = c.getContext('2d')!
    const laco = () => {
      if (!vivo) return
      requestAnimationFrame(laco)
      const agora = performance.now()
      quadros++
      const dpr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const r = motor.ultimo, pend = ref.current.pendente
      if (pend && agora - pend > 600) { ref.current.pendente = 0; resolver.current(pend) }
      if (r) {
        const k = Math.max(w / r.largura, h / r.altura)
        const px = (p: Ponto): Ponto => ({ x: (p.x - r.largura / 2) * k + w / 2, y: (p.y - r.altura / 2) * k + h / 2 })
        if (ref.current.diag) for (const p of rast.pistas) if (agora - p.vistoEm < 400) desenharPista(ctx, p, px, k, jogadores, ref.current.limite)
        efeitos.desenhar(ctx, agora, rast.pistas, px, k, { x: w / 2, y: h - 90 })
        const mira = { x: r.largura / 2, y: r.altura / 2 }
        const naMira = rast.pistas.some(p => agora - p.vistoEm < 250 && regiaoAtingida(mira, p.corpo))
        desenharMira(ctx, w / 2, h / 2, naMira, 1 - Math.min(1, (agora - ref.current.ultimoTiro) / INTERVALO))
      }
      if (agora - t0 >= 500) {
        const velho = !r || agora - r.capturadoEm > 1500
        setPainel({
          fps: (quadros * 1000) / (agora - t0), det: motor.porSegundo, lat: r?.processamentoMs ?? 0, lado: motor.lado,
          brilho: r?.brilho ?? 0, pistas: rast.pistas.filter(p => agora - p.vistoEm < 400), cruz: rast.cruzamentos,
          aviso: velho ? 'Aguardando a câmera…' : r.brilho < 45 ? 'Pouca luz: a identificação pode falhar' : '',
        })
        quadros = 0; t0 = agora
      }
    }
    requestAnimationFrame(laco)
    return () => { vivo = false; motor.aoDetectar = null }
  }, [motor, bussola, rast, efeitos, jogadores])

  useEffect(() => { som.jogo(true); return () => som.jogo(false) }, [som])

  const atirar = () => {
    const agora = performance.now(), r = motor.ultimo
    if (!r || ref.current.pendente || agora - ref.current.ultimoTiro < INTERVALO) return
    ref.current.ultimoTiro = agora
    som.tocar('tiro')
    // Imagem velha demais: espera o quadro que já está em análise, tirado perto do toque.
    if (agora - r.capturadoEm > IDADE_MAXIMA) ref.current.pendente = agora
    else resolver.current(agora)
  }

  const resolver = useRef<(tiro: number) => void>(() => {})
  resolver.current = tiro => {
    const agora = performance.now(), r = motor.ultimo
    if (!r) return
    const mira = { x: r.largura / 2, y: r.altura / 2 }
    const d = disparar(rast.pistas, r.capturadoEm, tiro, mira, ref.current.limite)
    efeitos.tiro(COR_TIRO, agora, d.tipo === 'acerto' ? d.pista : null, mira, r.altura * 0.12)
    // Acompanha a chegada da bola de tinta.
    som.tocar(d.tipo === 'acerto' ? d.regiao : d.tipo === 'erro' ? 'erro' : 'duvida', VOO / 1000)
    const texto = d.tipo === 'acerto' ? `${jogadores[d.jogador].nome}: ${NOME_REGIAO[d.regiao]}` : d.tipo === 'erro' ? 'Errou'
      : d.tipo === 'atrasado' ? 'Imagem atrasada, atire de novo' : 'Alvo não identificado'
    setMsg({ t: texto, s: d.tipo === 'acerto' ? `Confiança de ${pct(d.confianca)}` : undefined, tipo: d.tipo, n: agora })
    if (d.tipo === 'acerto') navigator.vibrate?.(d.regiao === 'cabeca' ? [30, 40, 60] : 30)
    if (aceite && aceite.passos.length < ROTEIRO.length && d.tipo !== 'atrasado') {
      const passo = ROTEIRO[aceite.passos.length]
      const certo = d.tipo === 'acerto' && d.jogador === passo.jogador && d.regiao === passo.regiao
      setAceite({ ...aceite, passos: [...aceite.passos, { passo, certo, obtido: texto }] })
    }
  }

  const passo = aceite && ROTEIRO[aceite.passos.length]
  const descrever = (p: Passo) => `${jogadores[p.jogador].nome}, ${NOME_REGIAO[p.regiao]}, de ${p.vista}`
  const certos = aceite?.passos.filter(p => p.certo).length ?? 0
  const cruz = aceite?.cruz ?? { ok: 0, troca: 0 }

  const copiar = async () => {
    const t = [
      'Paint AR, teste de aceite da Etapa 1', navigator.userAgent,
      `Tela: ${painel?.fps.toFixed(0)} fps. Detecções: ${painel?.det.toFixed(1)}/s. Processamento: ${painel?.lat.toFixed(0)} ms. Lado: ${painel?.lado} px. Motor: ${motor.delegado}, ${motor.onde}. Limite: ${pct(limite)}`,
      `Tiros corretos: ${certos} de ${aceite!.passos.length}`,
      ...aceite!.passos.map((p, i) => `${i + 1}. ${descrever(p.passo)} > ${p.obtido} ${p.certo ? '[certo]' : '[errado]'}`),
      `Cruzamentos sem troca: ${cruz.ok}. Com troca: ${cruz.troca}`,
    ].join('\n')
    try { await navigator.clipboard.writeText(t); setCopiado('Resultado copiado') } catch { setCopiado('Não foi possível copiar') }
  }

  return <main className="jogo">
    <canvas ref={tela} />
    <div className="topo">
      <button onClick={aoVoltar}>Voltar</button>
      <button aria-pressed={!!aceite} onClick={() => { setCopiado(''); setAceite(aceite ? null : { passos: [], cruz: { ok: 0, troca: 0 } }) }}>Teste de aceite</button>
      <button aria-pressed={diag} onClick={() => setDiag(!diag)}>Diagnóstico</button>
    </div>

    {aceite && <section className="aceite">
      {passo ? <p><b>Tiro {aceite.passos.length + 1} de {ROTEIRO.length}:</b> {descrever(passo)}</p>
        : <p><b>{certos} de {ROTEIRO.length} tiros corretos.</b> {certos >= 9 ? 'Passou nos tiros.' : 'Não passou: o mínimo é 9.'}</p>}
      <div className="bolas" aria-label={`${certos} certos`}>{ROTEIRO.map((_, i) => <i key={i} className={aceite.passos[i] ? (aceite.passos[i].certo ? 'certo' : 'errado') : ''} />)}</div>
      <p>Após cada cruzamento, confira os nomes: {cruz.ok + cruz.troca} de 10</p>
      <div className="linha">
        <button onClick={() => setAceite({ ...aceite, cruz: { ...cruz, ok: cruz.ok + 1 } })}>Certo ({cruz.ok})</button>
        <button onClick={() => setAceite({ ...aceite, cruz: { ...cruz, troca: cruz.troca + 1 } })}>Trocou ({cruz.troca})</button>
        <button onClick={copiar}>Copiar</button>
      </div>
      {copiado && <p role="status">{copiado}</p>}
    </section>}

    {painel?.aviso && <p className="alerta" role="status">{painel.aviso}</p>}
    {msg && <p key={msg.n} className={`resultado ${msg.tipo}`} role="status">{msg.t}{msg.s && <small>{msg.s}</small>}</p>}

    <div className="base">
      {diag && painel && <section className="diag">
        <p className="metricas">
          <span className={painel.fps < 28 ? 'mau' : ''}><b>{painel.fps.toFixed(0)}</b> fps</span>
          <span className={painel.det < 12 ? 'mau' : ''}><b>{painel.det.toFixed(1)}</b> det/s</span>
          <span><b>{painel.lat.toFixed(0)}</b> ms</span><span><b>{painel.lado}</b> px</span><span>{motor.delegado} {motor.onde}</span>
          <span><b>{painel.cruz}</b> cruz.</span>
        </p>
        <table><thead><tr><th>Pessoa</th><th>Marc.</th><th>Roupa</th><th>Rastro</th><th>Búss.</th><th>Final</th></tr></thead>
          <tbody>{painel.pistas.map(p => <tr key={p.id}>
            <td style={{ color: p.jogador !== null ? clarear(jogadores[p.jogador].cor) : undefined }}>
              {p.jogador !== null ? jogadores[p.jogador].nome : 'Desconhecida'}{p.cruzando ? ' ✕' : ''}</td>
            <td>{p.fontes.marcador ? pct(p.fontes.marcador) : '–'}</td><td>{pct(p.fontes.roupa)}</td><td>{pct(p.fontes.rastreio)}</td>
            <td>{bussola.rumo === null ? '–' : pct(p.fontes.bussola)}</td>
            <td><b className={p.fontes.final >= limite ? 'bom' : 'mau'}>{pct(p.fontes.final)}</b></td></tr>)}
            {!painel.pistas.length && <tr><td colSpan={6}>Ninguém à vista</td></tr>}</tbody></table>
        <label className="limite">Limite para pontuar: <b>{pct(limite)}</b>
          <input type="range" min="0.4" max="0.95" step="0.05" value={limite} onChange={e => setLimite(+e.target.value)} /></label>
      </section>}
      <div className="acoes">
      <button className="redondo" aria-pressed={som.efeitosLigados} aria-label="Sons de tiro" onClick={() => { som.alternarEfeitos(); redesenhar(n => n + 1) }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500z" fill="currentColor" />{som.efeitosLigados ? <path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg></button>
      <button className="gatilho" aria-label="Atirar" onPointerDown={e => { e.preventDefault(); atirar() }}
        onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); atirar() } }}><i /></button>
      <button className="redondo" aria-pressed={som.musicaLigada} aria-label="Música" onClick={() => { som.alternarMusica(); redesenhar(n => n + 1) }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.500V5.500l10-2v12" /><circle cx="6.500" cy="17.500" r="2.500" fill="currentColor" /><circle cx="16.500" cy="15.500" r="2.500" fill="currentColor" />{!som.musicaLigada && <path d="M3 3l18 18" />}</svg></button>
      </div>
    </div>
  </main>
}

const clarear = (cor: string) => `color-mix(in srgb, ${cor} 60%, white)`

function desenharMira(c: CanvasRenderingContext2D, x: number, y: number, alvo: boolean, recuo: number) {
  const g = 11 + recuo * 9, l = 13
  for (const [cor, larg] of [['#17131f', 6], [alvo ? COR_TIRO : '#fff', 3]] as const) {
    c.strokeStyle = cor; c.lineWidth = larg; c.lineCap = 'round'
    c.beginPath()
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * g, y + b * g); c.lineTo(x + a * (g + l), y + b * (g + l)) }
    c.moveTo(x + 1.5, y); c.arc(x, y, 1.5, 0, 7)
    c.stroke()
  }
}

function desenharPista(c: CanvasRenderingContext2D, p: Pista, px: (p: Ponto) => Ponto, k: number, js: Jogador[], limite: number) {
  const certo = p.jogador !== null && p.fontes.final >= limite
  const cor = certo ? js[p.jogador!].cor : '#ffffff'
  const { cabeca: e, tronco } = p.corpo, o = px(e)
  const caminho = () => {
    c.beginPath(); c.ellipse(o.x, o.y, e.rx * k, e.ry * k, e.ang, 0, 7)
    tronco.forEach((t, i) => { const q = px(t); i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y) }); c.closePath()
  }
  c.setLineDash(certo ? [] : [7, 6])
  c.lineJoin = 'round'
  c.strokeStyle = '#17131f'; c.lineWidth = 5; caminho(); c.stroke()
  c.strokeStyle = cor; c.lineWidth = 2.5; caminho(); c.stroke()
  c.setLineDash([])
  const nome = certo ? `${js[p.jogador!].nome} ${pct(p.fontes.final)}` : p.cruzando ? 'Cruzando…' : 'Não identificado'
  c.font = '700 14px "Figtree Variable",sans-serif'
  const w = c.measureText(nome).width + 14, y = o.y - e.ry * k - 28
  c.fillStyle = certo ? cor : '#17131f'; c.beginPath(); c.roundRect(o.x - w / 2, y, w, 22, 7); c.fill()
  c.fillStyle = certo ? '#17131f' : '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(nome, o.x, y + 11.5)
}
