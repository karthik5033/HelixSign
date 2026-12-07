import type { StealthRequest, StealthResponse } from '@/types';
import { detect, naiveEncode } from './mlClient';
import { getBenchmark, getScheme } from './benchmarkService';

/**
 * Report how a watermarked construct scores against the two trained detectors.
 *
 * This endpoint used to also return an `aucScore` per construct, computed as
 * `0.5 + |p_stamped - p_wildtype| / 4`. That is not an AUC: AUC is defined over
 * a labelled population, the formula was floored at 0.5 by construction, and it
 * could never exceed 0.75 no matter how obvious the watermark was. It is gone.
 *
 * What a single sequence *can* support is the detector probabilities below.
 * Corpus-level detectability comes from the frozen benchmark, under the
 * informed-warden threat model, and is returned alongside so the two are not
 * confused.
 */
export async function runStealthCheck(input: StealthRequest): Promise<StealthResponse> {
  const sequence = input.sequence.toUpperCase();
  const originalSequence = input.originalSequence?.toUpperCase();

  const [helixScores, naive, wildtypeScores] = await Promise.all([
    detect(sequence),
    naiveEncode(sequence, input.payloadBits),
    originalSequence ? detect(originalSequence) : Promise.resolve(null),
  ]);
  const naiveScores = await detect(naive.naiveSequence, true);

  const round = (value: number) => Number(value.toFixed(3));
  const benchmark = getBenchmark();

  return {
    status: 'success',
    data: {
      /**
       * Where the probabilities came from, as reported by the ML client that
       * produced them. With no ML service reachable the backend falls back to
       * a deterministic stub whose outputs are derived from a hash of the
       * sequence — they are placeholders, not measurements, and the UI must
       * say so. If any score in this response is a stub, the whole response
       * is marked as such.
       */
      scoreSource:
        helixScores.source === 'stub' || naiveScores.source === 'stub'
          ? 'synthetic-stub'
          : 'ml-service',
      kmerProbability: round(helixScores.kmerProbability),
      cnnProbability: round(helixScores.cnnProbability),
      ...(wildtypeScores
        ? {
            wildtype: {
              kmerDetectorProb: round(wildtypeScores.kmerProbability),
              cnnDetectorProb: round(wildtypeScores.cnnProbability),
            },
          }
        : {}),
      naiveTag: {
        kmerDetectorProb: round(naiveScores.kmerProbability),
        cnnDetectorProb: round(naiveScores.cnnProbability),
      },
      helixSign: {
        kmerDetectorProb: round(helixScores.kmerProbability),
        cnnDetectorProb: round(helixScores.cnnProbability),
      },
      benchmark: {
        threatModel: benchmark.threatModel,
        generated: benchmark.generated,
        corpus: benchmark.corpus,
        schemes: benchmark.schemes.map((scheme) => ({
          scheme: scheme.scheme,
          label: scheme.label,
          informedKmerAuc: scheme.kmer.informedAuc,
          informedCnnAuc: scheme.cnn.informedAuc,
          uninformedKmerAuc: scheme.kmer.uninformedAucBest,
        })),
        /** The embedder this backend's stamp pipeline actually uses today. */
        activeEmbedder: 'helixsign',
        activeEmbedderInformedKmerAuc: getScheme('helixsign')?.kmer.informedAuc ?? null,
        caveats: benchmark.caveats,
      },
    },
  };
}
