import { chooseBestMove } from './ai';
import { AiDifficulty, ChessGameState, ChessMove } from './models';

interface AiRequestMessage {
  id: number;
  state: ChessGameState;
  difficulty: AiDifficulty;
}

interface AiResponseMessage {
  id: number;
  move: ChessMove | null;
}

if (typeof self !== 'undefined' && typeof self.onmessage !== 'undefined') {
  self.onmessage = (event: MessageEvent<AiRequestMessage>) => {
    const { id, state, difficulty } = event.data;
    const move = chooseBestMove(state, difficulty);
    const payload: AiResponseMessage = { id, move };
    self.postMessage(payload);
  };
}

let workerInstance: Worker | null = null;
let requestIdSeq = 1;

export function computeAiMoveAsync(
  state: ChessGameState,
  difficulty: AiDifficulty
): Promise<ChessMove | null> {
  return new Promise((resolve) => {
    try {
      if (!workerInstance && typeof Worker !== 'undefined') {
        workerInstance = new Worker(new URL('./aiWorker.ts', import.meta.url), {
          type: 'module',
        });
      }
      if (workerInstance) {
        const id = requestIdSeq++;
        const handleMessage = (event: MessageEvent<AiResponseMessage>) => {
          if (event.data.id === id) {
            workerInstance?.removeEventListener('message', handleMessage);
            workerInstance?.removeEventListener('error', handleError);
            resolve(event.data.move);
          }
        };
        const handleError = () => {
          workerInstance?.removeEventListener('message', handleMessage);
          workerInstance?.removeEventListener('error', handleError);
          resolve(chooseBestMove(state, difficulty));
        };
        workerInstance.addEventListener('message', handleMessage);
        workerInstance.addEventListener('error', handleError);
        workerInstance.postMessage({ id, state, difficulty });
        return;
      }
    } catch {
      // Fallback to timed main thread calculation
    }
    setTimeout(() => {
      resolve(chooseBestMove(state, difficulty));
    }, 30);
  });
}
