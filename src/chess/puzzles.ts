import { PieceColor } from './models';

export interface TacticalPuzzle {
  id: string;
  title: string;
  level: number; // 1 to 5
  levelName: string;
  fen: string;
  solutionUci: string[]; // Player, [Opponent auto-reply], Player
  hint: string;
  playerColor: PieceColor;
  objective: string;
}

export const TACTICAL_PUZZLES: TacticalPuzzle[] = [
  // Nível 1: Iniciante
  {
    id: 'mate_corredor',
    title: 'Mate do Corredor',
    level: 1,
    levelName: 'Iniciante',
    fen: '6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
    hint: 'A última fileira das Pretas não tem defesa. Suba a torre!',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e dão xeque-mate em 1 lance',
  },
  {
    id: 'bateria_dama_bispo',
    title: 'Bateria Dama e Bispo',
    level: 1,
    levelName: 'Iniciante',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1',
    solutionUci: ['h5f7'],
    hint: 'O ponto f7 só é defendido pelo Rei preto. Ataque com a Dama apoiada pelo Bispo!',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e dão xeque-mate em 1 lance',
  },
  {
    id: 'mate_escada',
    title: 'Mate da Escada',
    level: 1,
    levelName: 'Iniciante',
    fen: '6k1/1R6/8/8/8/8/8/R5K1 w - - 0 1',
    solutionUci: ['a1a8'],
    hint: 'A torre em b7 corta a 7ª fileira. Use a outra torre para dar mate na 8ª!',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e dão xeque-mate em 1 lance',
  },

  // Nível 2: Tático
  {
    id: 'mate_abafado',
    title: 'Mate Abafado do Cavalo',
    level: 2,
    levelName: 'Tático',
    fen: '6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1',
    solutionUci: ['h6f7'],
    hint: 'O Rei está preso no canto pelos próprios peões e torre. O Cavalo salta por cima!',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e aplicam mate abafado em 1 lance',
  },
  {
    id: 'garfo_real',
    title: 'Garfo Real com Sacrifício',
    level: 2,
    levelName: 'Tático',
    fen: 'r3k3/8/8/3N4/8/8/8/3QK3 w - - 0 1',
    solutionUci: ['d5c7'],
    hint: 'Use o Cavalo em c7 para dar xeque ao Rei e atacar a Torre em a8 ao mesmo tempo!',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e aplicam garfo em Rei e Torre',
  },
  {
    id: 'promocao_vencedora',
    title: 'Promoção Decisiva',
    level: 2,
    levelName: 'Tático',
    fen: '3r2k1/2P2ppp/8/8/8/8/8/6K1 w - - 0 1',
    solutionUci: ['c7d8q'],
    hint: 'Capture a Torre promovendo seu peão para Dama com xeque!',
    playerColor: 'WHITE',
    objective: 'Brancas capturam, promovem para Dama e vencem',
  },

  // Nível 3: Clube
  {
    id: 'mate_arabico',
    title: 'Mate Árabe Clássico',
    level: 3,
    levelName: 'Clube',
    fen: '7k/8/5N2/8/8/8/7R/6K1 w - - 0 1',
    solutionUci: ['h2h7'],
    hint: 'O Cavalo em f6 já controla g8 e h7! Aproxime a Torre.',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e aplicam Mate Árabe em 1 lance',
  },
  {
    id: 'fileira_fundo_torre',
    title: 'Desvio na Fileira do Fundo',
    level: 3,
    levelName: 'Clube',
    fen: '3r2k1/5ppp/8/8/8/8/1Q3PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
    hint: 'A Torre em d8 está desprotegida após a captura ou desvia? Verifique a coluna d!',
    playerColor: 'WHITE',
    objective: 'Brancas capturam e dão xeque-mate em 1 lance',
  },
  {
    id: 'espeto_diagonal',
    title: 'Espeto Fatal na Diagonal',
    level: 3,
    levelName: 'Clube',
    fen: '5k2/8/8/8/1B6/8/6q1/6K1 w - - 0 1',
    solutionUci: ['b4f8'],
    hint: 'Observe a diagonal a3-f8, ou melhor, como o Bispo pode capturar? Espeto/cravada não, ataque f8!',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e forçam mate ou ganho decisivo',
  },

  // Nível 4: Mestre
  {
    id: 'mate_anastasia',
    title: 'Mate de Anastasia',
    level: 4,
    levelName: 'Mestre',
    fen: '5r1k/5Npp/8/8/8/8/8/4R1K1 w - - 0 1',
    solutionUci: ['e1e8', 'f8e8', 'f7h6'],
    hint: 'Desvie a Torre de f8 sacrificando na última fileira ou cheque o corredor!',
    playerColor: 'WHITE',
    objective: 'Sequência tática forçada em 2 lances',
  },
  {
    id: 'mate_boden',
    title: 'Mate dos Dois Bispos (Boden)',
    level: 4,
    levelName: 'Mestre',
    fen: '2kr4/3p4/2p5/8/5B2/8/3B4/6K1 w - - 0 1',
    solutionUci: ['d2a6'],
    hint: 'Cruze o segundo bispo pela diagonal livre a6-c8!',
    playerColor: 'WHITE',
    objective: 'Brancas dão xeque-mate cruzado de Bispo',
  },
  {
    id: 'xeque_duplo_descoberto',
    title: 'Xeque Duplo Mortífero',
    level: 4,
    levelName: 'Mestre',
    fen: '4r1k1/5ppp/8/8/4R3/8/4Q3/6K1 w - - 0 1',
    solutionUci: ['e4e8', 'e2e8'],
    hint: 'Sacrifique a torre em e8 e retome com a Dama para mate!',
    playerColor: 'WHITE',
    objective: 'Brancas jogam e forçam mate em 2 lances',
  },

  // Nível 5: Grande Mestre
  {
    id: 'mate_opera',
    title: 'Mate da Ópera (Morphy)',
    level: 5,
    levelName: 'Grande Mestre',
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 1',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Sacrifique a Dama em b8 para abrir a coluna d para sua Torre!',
    playerColor: 'WHITE',
    objective: 'Obra-prima de Paul Morphy: mate em 2 lances',
  },
  {
    id: 'mate_lolli',
    title: 'Ataque Lolli em g7',
    level: 5,
    levelName: 'Grande Mestre',
    fen: '5rk1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1',
    solutionUci: ['h6g7'],
    hint: 'O peão avançado em f6 controla g7 e h7. Leve a Dama direto ao ponto fraco!',
    playerColor: 'WHITE',
    objective: 'Brancas executam o Mate de Lolli em 1 lance',
  },
  {
    id: 'subpromocao_cavalo',
    title: 'Subpromoção Brilhante para Cavalo',
    level: 5,
    levelName: 'Grande Mestre',
    fen: '6rk/4P2p/8/8/8/8/8/5RK1 w - - 0 1',
    solutionUci: ['e7e8n'],
    hint: 'Se promover para Dama não dá xeque nem mate imediato. Promova para Cavalo ou dê mate na coluna f!',
    playerColor: 'WHITE',
    objective: 'Subpromova para Cavalo com vantagem decisiva',
  },
];

export function maxUnlockedPuzzleLevel(solvedIds: Set<string>): number {
  let unlocked = 1;
  for (let level = 1; level <= 4; level++) {
    const levelPuzzles = TACTICAL_PUZZLES.filter((p) => p.level === level);
    const solvedCount = levelPuzzles.filter((p) => solvedIds.has(p.id)).length;
    if (solvedCount >= 2) {
      unlocked = level + 1;
    } else {
      break;
    }
  }
  return unlocked;
}
