import { AiScore } from '@prisma/client';
import { ClassifiedSignal, ScoredSignal } from './types';

export function scoreSignals(signals: (ClassifiedSignal & { sourceCount: number })[]): ScoredSignal[] {
  return signals.map((signal) => {
    let aiScore: AiScore = AiScore.LOW;

    if (signal.classification === 'RELEVANT' && (signal.aiAnalysis?.confidence || 0) >= 60) {
      aiScore = signal.reasons.length >= 2 || signal.sourceCount >= 2 ? AiScore.HIGH : AiScore.MEDIUM;
    }

    if (signal.classification === 'UNCERTAIN') {
      aiScore = AiScore.LOW;
    }

    return { ...signal, aiScore };
  });
}
