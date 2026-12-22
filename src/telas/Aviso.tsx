import { useState } from 'react'

export function Aviso({ erro, carregando, aoAceitar }: { erro: string; carregando: boolean; aoAceitar: () => void }) {
  const [seguro, setSeguro] = useState(false)
  const [consente, setConsente] = useState(false)
  const [menor, setMenor] = useState<'nao' | 'sim' | ''>('')
  const [resp, setResp] = useState(false)
  const pode = seguro && consente && (menor === 'nao' || (menor === 'sim' && resp))
  return <main className="aviso">
    <header>
      <svg className="respingo" viewBox="0 0 400 300" aria-hidden="true">
        <path fill="#ff2e74" d="M196 40c34-4 40 28 66 22s34-34 56-20 2 40 14 58 50 12 52 38-40 24-46 44 22 40 4 58-46-10-68 4-8 48-34 52-32-34-58-36-44 34-68 18 6-42-10-58-54 2-60-24 34-32 38-54-20-44 2-58 40 14 62 2 24-42 50-46z" />
        <circle cx="42" cy="66" r="13" fill="#ff2e74" /><circle cx="366" cy="42" r="9" fill="#ff2e74" /><circle cx="372" cy="236" r="16" fill="#00a5e8" /><circle cx="30" cy="222" r="8" fill="#00a5e8" />
      </svg>
      <h1>Paint AR</h1>
    </header>
    <section>
      <h2>Antes de jogar</h2>
      <ul className="regras">
        <li>Joguem em local privado e combinado com todos.</li>
        <li>Não corram: quem olha para a tela não vê o chão.</li>
        <li>Fiquem longe de ruas, escadas e piscinas.</li>
        <li>Não usem réplicas de armas.</li>
      </ul>
      <label className="marcar"><input type="checkbox" checked={seguro} onChange={e => setSeguro(e.target.checked)} />
        <span>O local é seguro e todos conhecem as regras.</span></label>
      <label className="marcar"><input type="checkbox" checked={consente} onChange={e => setConsente(e.target.checked)} />
        <span>Os dois jogadores aceitam ser filmados para registrar as cores da roupa. As imagens não são gravadas nem enviadas, e o rosto não é analisado.</span></label>
      <fieldset>
        <legend>Algum jogador tem menos de 18 anos?</legend>
        <div className="opcoes">
          {(['nao', 'sim'] as const).map(v => <label key={v} className={menor === v ? 'ativa' : ''}>
            <input type="radio" name="menor" checked={menor === v} onChange={() => setMenor(v)} />{v === 'nao' ? 'Não' : 'Sim'}</label>)}
        </div>
      </fieldset>
      {menor === 'sim' && <label className="marcar"><input type="checkbox" checked={resp} onChange={e => setResp(e.target.checked)} />
        <span>O responsável por cada menor autorizou a participação.</span></label>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button className="principal" disabled={!pode || carregando} onClick={aoAceitar}>
        {carregando ? 'Preparando a detecção…' : 'Abrir câmera'}</button>
      {carregando && <p className="nota" role="status">Na primeira vez são cerca de 28 MB. Pode levar um minuto.</p>}
    </section>
  </main>
}
