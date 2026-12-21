import { computeTopoSchedule, evaluateColony, softmax } from './brain';
import { BrainGraph, ColonyEvalResult, SignalValue, Vec3, toVec3 } from './types';

export interface VocabToken {
  id: string;
  label: string;
  embedding: Vec3;
}

export interface AutoregressiveOptions {
  steps: number;
  vocab: VocabToken[];
  /** Output key carrying the predicted 3-channel embedding or logit bundle */
  outputKey: string;
  /** Temperature: 0 = deterministic argmax; >0 = softmax sampling */
  temperature?: number;
  seed?: number;
  /** Build sensor inputs for slot index given a chosen vocab token */
  buildSlotInputs: (token: VocabToken, slotIndex: number) => Record<string, SignalValue>;
}

export interface AutoregressiveStepTrace {
  step: number;
  tokens: VocabToken[];
  predictedToken: VocabToken;
  probabilities: number[];
  colonyTrace: ColonyEvalResult;
}

function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Autoregressive generation loop (Act 5 BugGPT engine).
 * Evaluates the shared brain across the current token sequence under a Causal Mask,
 * compares the rightmost bug's output embedding against the vocab, spawns the next token,
 * and repeats for `steps` generations.
 */
export function runAutoregressiveLoop(
  brain: BrainGraph,
  promptTokens: VocabToken[],
  options: AutoregressiveOptions,
): { generatedTokens: VocabToken[]; steps: AutoregressiveStepTrace[] } {
  const schedule = computeTopoSchedule(brain);
  const temperature = options.temperature ?? 0;
  const rng = seededRand(options.seed ?? 1337);

  const tokens = [...promptTokens];
  const stepTraces: AutoregressiveStepTrace[] = [];

  for (let step = 0; step < options.steps; step++) {
    const slotInputs = tokens.map((tok, idx) => options.buildSlotInputs(tok, idx));
    const colonyTrace = evaluateColony(brain, slotInputs, { causalMask: true }, schedule);
    const lastOut = toVec3(colonyTrace.slotOutputs[tokens.length - 1][options.outputKey]);

    // Score each vocab item by dot product similarity with the predicted embedding
    const rawLogits = options.vocab.map(
      (v) =>
        lastOut[0] * v.embedding[0] +
        lastOut[1] * v.embedding[1] +
        lastOut[2] * v.embedding[2],
    );

    let chosenIdx = 0;
    let probabilities: number[];

    if (temperature <= 1e-6) {
      let best = -Infinity;
      for (let i = 0; i < rawLogits.length; i++) {
        if (rawLogits[i] > best) {
          best = rawLogits[i];
          chosenIdx = i;
        }
      }
      probabilities = rawLogits.map((_, i) => (i === chosenIdx ? 1 : 0));
    } else {
      probabilities = softmax(rawLogits.map((l) => l / temperature));
      const r = rng();
      let acc = 0;
      chosenIdx = probabilities.length - 1;
      for (let i = 0; i < probabilities.length; i++) {
        acc += probabilities[i];
        if (r <= acc) {
          chosenIdx = i;
          break;
        }
      }
    }

    const predictedToken = options.vocab[chosenIdx];
    stepTraces.push({
      step,
      tokens: [...tokens],
      predictedToken,
      probabilities,
      colonyTrace,
    });
    tokens.push(predictedToken);
  }

  return {
    generatedTokens: tokens,
    steps: stepTraces,
  };
}
