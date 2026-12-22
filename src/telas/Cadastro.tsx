import { useEffect, useRef, useState } from 'react'
import { corDaParte, media, PARTES } from '../motor/assinatura'
import { montarCorpo, NARIZ, TORNOZELO_D, TORNOZELO_E } from '../motor/geometria'
import { svgMarcador } from '../motor/marcador'
import type { Motor } from '../motor/motor'
import { LIMITE_PARECIDAS, semelhancaEntre } from '../motor/rastreador'
import type { Assinatura, Jogador, ResultadoQuadro, Vista } from '../motor/tipos'

const AMOSTRAS = 10

/** Escolhe a pessoa do centro e diz o que falta para um bom registro. */
export function avaliarPose(r: ResultadoQuadro, vista: Vista): { dica: string; pronta: boolean; assinatura: Assinatura | null } {
  const nao = (dica: string) => ({ dica, pronta: false, assinatura: null })
  if (r.brilho < 45) return nao('Está escuro. Procure um lugar com mais luz')
  const corpos = r.pessoas.map(p => ({ p, c: montarCorpo(p.pontos) }))
    .filter(x => Math.abs(x.c.centro.x - r.largura / 2) < r.largura * 0.25).sort((a, b) => b.c.escala - a.c.escala)
  if (!corpos.length) return nao('Centralize a pessoa na silhueta')
  const { p, c } = corpos[0]
  const pes = [p.pontos[TORNOZELO_E], p.pontos[TORNOZELO_D]]
  if (pes.some(q => q.v < 0.5 || q.y > r.altura * 0.985)) return nao('Mostre os pés: afaste-se ou incline o celular')
  if (c.topo < 0 || p.pontos[NARIZ].y < 0) return nao('Mostre a cabeça inteira')
  const alt = (c.base - c.topo) / r.altura
  if (alt < 0.36) return nao('Chegue mais perto, a uns 3 metros')
  if (alt > 0.94) return nao('Afaste-se um pouco')
  if (c.vista !== vista) return nao(vista === 'frente' ? 'Peça para a pessoa ficar de frente' : 'Peça para a pessoa virar de costas')
  if (!p.assinatura) return nao('Peça para a pessoa ficar parada, com os braços soltos')
  return { dica: 'Bom enquadramento', pronta: true, assinatura: p.assinatura }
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
    <p>Fotografe cada pessoa de corpo inteiro, de frente e de costas, a uns 3 metros.</p>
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
  return <svg className={`boneco ${a ? 'cheio' : ''}`} viewBox="0 0 60 120" role="img" aria-label={a ? `Cores registradas: ${PARTES.join(', ')}` : 'Ainda sem registro'}>
    <circle cx="30" cy="14" r="10" className="rosto" />
    <path d="M12 30q18-8 36 0v16H12z" fill={c(0)} /><path d="M12 46h36v18H12z" fill={c(1)} />
    <path d="M13 65h15v22H13zM32 65h15v22H32z" fill={c(2)} /><path d="M14 88h13v18H14zM33 88h13v18H33z" fill={c(3)} />
    <path d="M10 108h17v7H10zM33 108h17v7H33z" fill={c(4)} />
  </svg>
}

function Registro({ motor, jogador, vista, aoConcluir, aoCancelar }:
  { motor: Motor; jogador: Jogador; vista: Vista; aoConcluir: (a: Assinatura) => void; aoCancelar: () => void }) {
  const [estado, setEstado] = useState({ dica: 'Procurando a pessoa…', pronta: false })
  const [quantas, setQuantas] = useState<number | null>(null)
  const coleta = useRef<Assinatura[] | null>(null)
  const concluir = useRef(aoConcluir)
  concluir.current = aoConcluir

  useEffect(() => {
    coleta.current = null; setQuantas(null)
    motor.aoDetectar = r => {
      const a = avaliarPose(r, vista)
      setEstado(e => (e.dica === a.dica ? e : { dica: a.dica, pronta: a.pronta }))
      if (coleta.current && a.assinatura) {
        coleta.current.push(a.assinatura); setQuantas(coleta.current.length)
        if (coleta.current.length >= AMOSTRAS) {
          const m = media(coleta.current)
          coleta.current = null
          navigator.vibrate?.(60)
          concluir.current(m)
        }
      }
    }
    return () => { motor.aoDetectar = null }
  }, [motor, vista])

  return <main className="registro">
    <div className="topo"><button onClick={aoCancelar}>Voltar</button>
      <b style={{ background: jogador.cor }}>{jogador.nome || 'Jogador'}, {vista === 'frente' ? 'de frente' : 'de costas'}</b></div>
    <svg className={`guia ${estado.pronta ? 'ok' : ''}`} viewBox="0 0 200 480" aria-hidden="true">
      <path d="M100 8c-20 0-30 16-30 36 0 16 6 26 14 32v12c-20 6-44 10-50 30-8 30-12 80-14 120 0 12 16 14 18 2l14-76 4 80c0 60 2 130 6 190 0 10-10 14-12 24 0 6 34 8 38-2 4-60 8-120 12-180 4 60 8 120 12 180 4 10 38 8 38 2-2-10-12-14-12-24 4-60 6-130 6-190l4-80 14 76c2 12 18 10 18-2-2-40-6-90-14-120-6-20-30-24-50-30V76c8-6 14-16 14-32 0-20-10-36-30-36z" />
      {vista === 'costas' && <path d="M100 92v130" strokeDasharray="6 9" />}
    </svg>
    <div className="rodape">
      <p role="status" className={estado.pronta ? 'ok' : ''}>{quantas !== null ? `Registrando… ${quantas} de ${AMOSTRAS}` : estado.dica}</p>
      <button className="principal" disabled={!estado.pronta && quantas === null}
        onClick={() => { coleta.current = []; setQuantas(0) }}>{quantas !== null ? 'Fique parado' : 'Fotografar'}</button>
    </div>
  </main>
}
