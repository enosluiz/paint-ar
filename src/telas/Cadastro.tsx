import { useEffect, useRef, useState } from 'react'
import { corDaParte, media, semelhanca } from '../motor/assinatura'
import { montarCorpo, type Corpo } from '../motor/geometria'
import { svgMarcador } from '../motor/marcador'
import type { Motor } from '../motor/motor'
import { LIMITE_PARECIDAS, semelhancaEntre } from '../motor/rastreador'
import type { Assinatura, Jogador, ResultadoQuadro, Vista } from '../motor/tipos'

const AMOSTRAS = 8

interface Avaliacao { dica: string; pronta: boolean; assinatura: Assinatura | null; corpo: Corpo | null }

/** Escolhe a pessoa em destaque, em qualquer ponto da imagem, e diz o que falta. */
export function avaliarPose(r: ResultadoQuadro, vista: Vista): Avaliacao {
  const corpos = r.pessoas.map(p => ({ p, c: montarCorpo(p.pontos) }))
    // A maior ganha; a distância até o centro só desempata.
    .map(x => ({ ...x, nota: x.c.escala * (1 - 0.4 * Math.min(1, Math.abs(x.c.centro.x / r.largura - 0.5) * 2)) }))
    .sort((a, b) => b.nota - a.nota)
  const p = corpos[0]?.p, corpo = corpos[0]?.c ?? null
  const nao = (dica: string, assinatura: Assinatura | null = null) => ({ dica, pronta: false, assinatura, corpo })
  if (r.brilho < 45) return nao('Está escuro. Procure um lugar com mais luz')
  if (!p || !corpo) return nao('Aponte para a pessoa')
  const tam = corpo.escala / r.altura
  if (tam < 0.09) return nao('Chegue mais perto')
  if (tam > 0.5 || corpo.cabeca.y < 0) return nao('Afaste-se um pouco: mostre a cabeça e o tronco')
  if (!p.assinatura) return nao('Mostre da cabeça até a cintura')
  if (corpos[1] && corpos[1].nota > corpos[0].nota * 0.75) return nao('Deixe só uma pessoa na imagem')
  if (corpo.vista !== vista) return nao(vista === 'frente' ? 'Peça para a pessoa ficar de frente' : 'Peça para a pessoa virar de costas', p.assinatura)
  return { dica: 'Segure assim', pronta: true, assinatura: p.assinatura, corpo }
}

interface Props { motor: Motor; jogadores: Jogador[]; aoMudar: (j: Jogador[]) => void; aoIniciar: () => void; aoSair: () => void }

export function Cadastro({ motor, jogadores, aoMudar, aoIniciar, aoSair }: Props) {
  const [foto, setFoto] = useState<{ j: number; vista: Vista } | null>(null)
  const [marcador, setMarcador] = useState<number | null>(null)
  const [comMarcador, setComMarcador] = useState(false)

  const mudar = (i: number, m: Partial<Jogador>) => aoMudar(jogadores.map((j, k) => (k === i ? { ...j, ...m } : j)))
  if (foto) return <Registro motor={motor} jogador={jogadores[foto.j]} vista={foto.vista}
    aoCancelar={() => setFoto(null)}
    aoConcluir={a => {
      const vista = foto.vista
      mudar(foto.j, { [vista]: a })
      setFoto(vista === 'frente' && !jogadores[foto.j].costas ? { j: foto.j, vista: 'costas' } : null)
    }} />

  const nomes = jogadores.map(j => j.nome.trim())
  const nomeRuim = nomes.map((n, i) => n && (n.length < 3 ? 'Use de 3 a 14 caracteres'
    : nomes.some((o, k) => k < i && o.toLowerCase() === n.toLowerCase()) ? 'Este apelido já está em uso' : ''))
  const completos = jogadores.every(j => j.frente && j.costas)
  const sem = completos ? semelhancaEntre(jogadores[0], jogadores[1]) : 0
  const parecidas = completos && sem >= LIMITE_PARECIDAS
  const pode = completos && nomes.every(n => n.length >= 3) && !nomeRuim.some(Boolean) && (!parecidas || comMarcador)

  return <main className="cadastro">
    <h1>Quem vai jogar?</h1>
    <p>Aponte a câmera para cada pessoa, da cabeça até a cintura. A foto sai sozinha, de frente e depois de costas.</p>
    {jogadores.map((j, i) => <section key={i} className="ficha" style={{ '--cor': j.cor } as any}>
      <label htmlFor={`nome${i}`}>Apelido do jogador {i + 1}</label>
      <input id={`nome${i}`} value={j.nome} maxLength={14} autoComplete="off" placeholder={['Ana', 'Léo'][i]}
        onChange={e => mudar(i, { nome: e.target.value })} onBlur={() => mudar(i, { nome: j.nome.trim() })} />
      {nomeRuim[i] && <p className="erro">{nomeRuim[i]}</p>}
      <div className="vistas">
        {(['frente', 'costas'] as const).map(v => <button key={v} onClick={() => setFoto({ j: i, vista: v })}>
          <Amostra a={j[v]} /><b>{v === 'frente' ? 'Frente' : 'Costas'}</b>
          <small>{j[v] ? 'Refazer' : 'Fotografar'}</small></button>)}
      </div>
      <button className="texto" onClick={() => setMarcador(j.marcador)}>Ver marcador {j.marcador} (opcional)</button>
    </section>)}

    {completos && <section className={`comparacao ${parecidas ? 'ruim' : ''}`}>
      <h2>{parecidas ? 'As roupas são parecidas demais' : sem > LIMITE_PARECIDAS - 0.08 ? 'As roupas são um pouco parecidas' : 'As roupas são bem diferentes'}</h2>
      <p>Semelhança: {Math.round(sem * 100)}%. O limite é {Math.round(LIMITE_PARECIDAS * 100)}%.</p>
      {parecidas && <>
        <p>Troque uma camisa ou vista uma faixa colorida larga no tronco e fotografe de novo. A outra saída é usar os marcadores no peito e nas costas.</p>
        <label className="marcar"><input type="checkbox" checked={comMarcador} onChange={e => setComMarcador(e.target.checked)} />
          <span>Os dois estão com os marcadores, na frente e nas costas.</span></label>
      </>}
    </section>}

    <button className="principal" disabled={!pode} onClick={aoIniciar}>Começar o teste de tiro</button>
    <button className="texto" onClick={aoSair}>Encerrar e apagar os registros</button>

    {marcador && <div className="folha" role="dialog" aria-modal="true" aria-label={`Marcador ${marcador}`}>
      <div className="marca" dangerouslySetInnerHTML={{ __html: svgMarcador(marcador) }} />
      <p>Marcador do jogador {marcador}. Imprima com 18 cm ou mais, uma cópia no peito e outra nas costas, com a borda branca.</p>
      <button className="principal" onClick={() => print()}>Imprimir</button>
      <button className="texto" onClick={() => setMarcador(null)}>Fechar</button>
    </div>}
  </main>
}

function Amostra({ a }: { a: Assinatura | null }) {
  // Boneco com as cores registradas: mostra na hora se a leitura saiu errada.
  const c = (i: number) => (a ? corDaParte(a.partes[i]) : 'transparent')
  return <svg className={`boneco ${a ? 'cheio' : ''}`} viewBox="0 0 60 74" role="img" aria-label={a ? 'Cores registradas do tronco' : 'Ainda sem registro'}>
    <circle cx="30" cy="14" r="10" className="rosto" />
    <path d="M12 30q18-8 36 0v16H12z" fill={c(0)} /><path d="M12 46h36v18H12z" fill={c(1)} />
  </svg>
}

function Registro({ motor, jogador, vista, aoConcluir, aoCancelar }:
  { motor: Motor; jogador: Jogador; vista: Vista; aoConcluir: (a: Assinatura) => void; aoCancelar: () => void }) {
  const [estado, setEstado] = useState({ dica: 'Aponte para a pessoa', pronta: false, serve: false })
  const [feitas, setFeitas] = useState(0)
  const moldura = useRef<HTMLDivElement>(null)
  const forcar = useRef(false)
  const concluir = useRef(aoConcluir)
  concluir.current = aoConcluir

  useEffect(() => {
    let amostras: Assinatura[] = [], falhas = 0, acabou = false
    forcar.current = false; setFeitas(0)
    motor.aoDetectar = r => {
      if (acabou) return
      const a = avaliarPose(r, vista), serve = !!a.assinatura
      setEstado(e => (e.dica === a.dica && e.serve === serve ? e : { dica: a.dica, pronta: a.pronta, serve }))
      seguir(moldura.current, a.corpo, r)
      const ultima = amostras[amostras.length - 1]
      // Junta quadros seguidos e coerentes; assim a foto não sai no meio do giro.
      if (a.assinatura && (a.pronta || forcar.current) && (!ultima || semelhanca(ultima, a.assinatura) > 0.8)) {
        amostras.push(a.assinatura); falhas = 0
      } else if (++falhas > 2) { amostras = []; falhas = 0 }
      setFeitas(amostras.length)
      if (amostras.length >= AMOSTRAS) {
        acabou = true
        navigator.vibrate?.(vista === 'frente' ? 60 : [60, 60, 60])
        concluir.current(media(amostras))
      }
    }
    return () => { motor.aoDetectar = null }
  }, [motor, vista])

  return <main className="registro">
    <div className="topo"><button onClick={aoCancelar}>Voltar</button>
      <b style={{ background: jogador.cor }}>{jogador.nome || 'Jogador'}, {vista === 'frente' ? 'de frente' : 'de costas'}</b></div>
    <div ref={moldura} className={`moldura ${feitas ? 'ok' : ''}`} hidden />
    <div className="rodape">
      <p role="status" className={feitas ? 'ok' : ''}>{estado.dica}</p>
      <div className="progresso" aria-hidden="true"><i style={{ width: `${(feitas / AMOSTRAS) * 100}%` }} /></div>
      <button className="principal" disabled={!estado.serve} onClick={() => { forcar.current = true }}>
        {vista === 'frente' ? 'Fotografar assim mesmo' : 'Já está de costas, fotografar'}</button>
    </div>
  </main>
}

/** Põe a moldura em volta da cabeça e do tronco, onde a pessoa estiver. */
function seguir(el: HTMLDivElement | null, c: Corpo | null, r: ResultadoQuadro) {
  if (!el) return
  el.hidden = !c
  if (!c) return
  const w = innerWidth, h = el.parentElement!.clientHeight, k = Math.max(w / r.largura, h / r.altura)
  const xs = [...c.tronco.map(p => p.x), c.cabeca.x - c.cabeca.rx, c.cabeca.x + c.cabeca.rx]
  const m = c.escala * 0.12
  const x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = c.topo - m, y1 = Math.max(...c.tronco.map(p => p.y)) + m
  const px = (x: number) => (x - r.largura / 2) * k + w / 2, py = (y: number) => (y - r.altura / 2) * k + h / 2
  el.style.transform = `translate(${px(x0)}px,${py(y0)}px)`
  el.style.width = `${(x1 - x0) * k}px`; el.style.height = `${(y1 - y0) * k}px`
}
