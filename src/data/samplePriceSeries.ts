import { generateMeanRevertingSeries } from "@/lib/meanReversion";

export const sampleSeries = generateMeanRevertingSeries({
  seed: 2024,
  length: 504,
  theta: 3,
  mu: 1.02,
  sigma: 0.2,
});
