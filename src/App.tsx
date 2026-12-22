import { useEffect, useRef, useState } from 'react'
import { abrirCamera, Bussola, manterTelaLigada } from './aparelho'
import { Som } from './som'
import { Motor } from './motor/motor'
import type { Jogador } from './motor/tipos'
import { Aviso } from './telas/Aviso'
import { Cadastro } from './telas/Cadastro'
import { Jogo } from './telas/Jogo'

export const CORES = ['#ff2e74', '#00a5e8']
const novos = (): Jogador[] => CORES.map((cor, i) => ({ nome: '', cor, frente: null, costas: null, marcador: i + 1 }))

export function App() {
  const video = useRef<HTMLVideoElement>(null)
  const [motor] = useState(() => new Motor())
  const [som] = useState(() => new Som())
  const [bussola] = useState(() => new Bussola())
  const [tela, setTela] = useState<'aviso' | 'carregando' | 'cadastro' | 'jogo'>('aviso')
  const [erro, setErro] = useState('')
  // Só na memória: fechar a página apaga tudo.
  const [jogadores, setJogadores] = useState<Jogador[]>(novos)

  const abrir = async () => {
    setErro(''); setTela('carregando')
    try {
      await abrirCamera(video.current!)
      if (!motor.onde) await motor.iniciar()
      motor.aoFalhar = () => setErro('A detecção parou de funcionar neste aparelho. Recarregue a página para tentar de novo.')
      motor.ligar(video.current!)
      setTela('cadastro')
    } catch (e) {
      console.error(e)
      setErro(e instanceof Error && e.constructor.name !== 'Error' && !(e instanceof TypeError) ? e.message
        : 'Não foi possível carregar a detecção de pessoas. Verifique a internet e tente de novo.')
      setTela('aviso')
    }
  }

  // Tela bloqueada ou troca de aplicativo encerra a câmera no iOS: reabre ao voltar.
  useEffect(() => {
    if (tela !== 'cadastro' && tela !== 'jogo') return
    let trava = manterTelaLigada()
    const voltar = async () => {
      if (document.hidden) return
      trava = manterTelaLigada()
      const v = video.current!, faixa = (v.srcObject as MediaStream | null)?.getVideoTracks()[0]
      try {
        if (!faixa || faixa.readyState === 'ended') { await abrirCamera(v); setErro('') } else await v.play()
      } catch (e) { setErro((e as Error).message) }
    }
    document.addEventListener('visibilitychange', voltar)
    return () => { document.removeEventListener('visibilitychange', voltar); void trava.then(t => t?.release()) }
  }, [tela === 'cadastro' || tela === 'jogo'])

  const sair = () => {
    motor.desligar(); motor.aoDetectar = null
    const v = video.current!
    ;(v.srcObject as MediaStream | null)?.getTracks().forEach(t => t.stop())
    v.srcObject = null
    setJogadores(novos()); setTela('aviso')
  }

  return <>
    <video ref={video} className="camera" playsInline muted hidden={tela === 'aviso' || tela === 'carregando'} />
    {(tela === 'aviso' || tela === 'carregando') &&
      <Aviso erro={erro} carregando={tela === 'carregando'} aoAceitar={() => { som.liberar(); void bussola.pedir(); void abrir() }} />}
    {tela === 'cadastro' &&
      <Cadastro motor={motor} jogadores={jogadores} aoMudar={setJogadores} aoIniciar={() => setTela('jogo')} aoSair={sair} />}
    {tela === 'jogo' &&
      <Jogo motor={motor} som={som} bussola={bussola} jogadores={jogadores} aoVoltar={() => setTela('cadastro')} />}
    {erro && tela !== 'aviso' && <div className="faixa-erro" role="alert">{erro}</div>}
  </>
}
