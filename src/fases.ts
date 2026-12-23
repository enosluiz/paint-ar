export interface Fase { nome: string; chefe: string; voa: boolean }
export const FASES: Fase[] = [
  { nome: 'Café da Manhã', chefe: 'Seu Bufão', voa: false },
  { nome: 'Dia do Repolho', chefe: 'Barão do Repolho', voa: true },
  { nome: 'Festival do Ovo', chefe: 'Madame Arroto', voa: false },
  { nome: 'Vento Encanado', chefe: 'Capitão Gases', voa: true },
  { nome: 'Banquete Final', chefe: 'Rei Feijoada', voa: false },
]
/** Depois da última fase o jogo recomeça a lista, cada vez mais difícil. */
export const dadosDaFase = (n: number) => FASES[(n - 1) % FASES.length]
/** Ondas antes do chefão. */
export const ONDAS = 3

export type Lata = 'feijao' | 'refri' | 'pimenta' | 'cerebro'
export const LATAS: Record<Lata, { nome: string; efeito: string; cor: string; dur: number }> = {
  feijao: { nome: 'FEIJÃO', efeito: 'Gosma três vezes mais forte!', cor: '#8a4b2a', dur: 11 },
  refri: { nome: 'REFRI', efeito: 'Segure o gatilho: tiro sem fim!', cor: '#e8305f', dur: 9 },
  pimenta: { nome: 'PIMENTA', efeito: 'Tiros que explodem!', cor: '#ff7a1a', dur: 11 },
  cerebro: { nome: 'MIOLOS', efeito: 'Você ganhou um cérebro!', cor: '#ff7fae', dur: 0 },
}

export type Melhoria = 'forca' | 'pente' | 'recarga' | 'atravessa' | 'folego'
export const MELHORIAS: Record<Melhoria, { nome: string; efeito: string; max: number }> = {
  forca: { nome: 'Gosma concentrada', efeito: 'Cada tiro tira mais vida', max: 5 },
  pente: { nome: 'Tanque maior', efeito: '3 tiros a mais antes de recarregar', max: 4 },
  recarga: { nome: 'Dedos ligeiros', efeito: 'Recarrega mais rápido', max: 4 },
  atravessa: { nome: 'Gosma perfurante', efeito: 'O tiro atravessa e acerta quem está atrás', max: 1 },
  folego: { nome: 'Pernas de atleta', efeito: 'Fugir cansa menos', max: 3 },
}
export type Nivel = Record<Melhoria, number>
export const nivelInicial = (): Nivel => ({ forca: 0, pente: 0, recarga: 0, atravessa: 0, folego: 0 })

export interface Salvo { fase: number; pontos: number; nivel: Nivel }
export const salvo = {
  ler(): Salvo | null {
    try {
      const s = JSON.parse(localStorage.getItem('zumbi-progresso') ?? 'null')
      return s && s.fase > 1 ? { fase: s.fase, pontos: s.pontos || 0, nivel: { ...nivelInicial(), ...s.nivel } } : null
    } catch { return null }
  },
  gravar(s: Salvo | null) { try { if (s) localStorage.setItem('zumbi-progresso', JSON.stringify(s)); else localStorage.removeItem('zumbi-progresso') } catch { /* sem armazenamento */ } },
}
