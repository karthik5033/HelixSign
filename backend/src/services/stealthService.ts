import type { StealthRequest, StealthResponse } from '@/types';
import { detect, naiveEncode } from './mlClient';

export async function runStealthCheck(input: StealthRequest): Promise<StealthResponse> {
  const sequence = input.sequence.toUpperCase();
  const originalSequence = input.originalSequence?.toUpperCase();

  const [helixScores, naive, wildtypeScores] = await Promise.all([
    detect(sequence),
    naiveEncode(sequence, input.payloadBits),
    originalSequence ? detect(originalSequence) : Promise.resolve(null),
  ]);
  const naiveScores = await detect(naive.naiveSequence, true);

  const kmerProbability = Number(helixScores.kmerProbability.toFixed(3));
  const cnnProbability = Number(helixScores.cnnProbability.toFixed(3));

  const helixAuc = wildtypeScores
    ? Number(
        (
          0.5 +
          (Math.abs(helixScores.kmerProbability - wildtypeScores.kmerProbability) +
            Math.abs(helixScores.cnnProbability - wildtypeScores.cnnProbability)) /
            4
        ).toFixed(3),
      )
    : Number(
        (
          0.5 +
          (Math.abs(helixScores.kmerProbability - 0.5) +
            Math.abs(helixScores.cnnProbability - 0.5)) /
            4
        ).toFixed(3),
      );

  const naiveAuc = Number(
    Math.max(naiveScores.kmerProbability, naiveScores.cnnProbability).toFixed(3),
  );

  return {
    status: 'success',
    data: {
      kmerProbability,
      cnnProbability,
      ...(wildtypeScores
        ? {
            wildtype: {
              kmerDetectorProb: Number(wildtypeScores.kmerProbability.toFixed(3)),
              cnnDetectorProb: Number(wildtypeScores.cnnProbability.toFixed(3)),
              aucScore: 0.5,
            },
          }
        : {}),
      naiveTag: {
        kmerDetectorProb: Number(naiveScores.kmerProbability.toFixed(3)),
        cnnDetectorProb: Number(naiveScores.cnnProbability.toFixed(3)),
        aucScore: naiveAuc,
      },
      helixSign: {
        kmerDetectorProb: kmerProbability,
        cnnDetectorProb: cnnProbability,
        aucScore: helixAuc,
      },
    },
  };
}
