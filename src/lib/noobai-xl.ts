/**
 * NoobAI XL V-Pred 1.0 defaults from the model card.
 * Sampler must stay Euler. Prediction must stay v_prediction.
 */
export const NOOBAI_XL = {
  predictionType: "v_prediction",
  rescaleBetasZeroSnr: true,
  scheduler: "euler",
  guidanceScale: 5,
  steps: 28,
  width: 832,
  height: 1216,
  promptPrefix: "masterpiece, best quality, newest, absurdres, highres, safe",
  negativePrompt:
    "nsfw, worst quality, old, early, low quality, lowres, signature, username, logo, bad hands, mutated hands, mammal, anthro, furry, ambiguous form, feral, semi-anthro",
} as const;
