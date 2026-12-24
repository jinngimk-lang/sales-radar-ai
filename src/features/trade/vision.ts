import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import mjs from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'
import wasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
async function prepare() {
  env.wasm.numThreads = 1
  env.wasm.wasmPaths = {
    mjs: new URL(mjs, location.href).href,
    wasm: new URL(wasm, location.href).href,
  }
  const [model, labels, features] = await Promise.all([
    InferenceSession.create('/vision/tiny-vision.onnx', { executionProviders: ['wasm'] }),
    fetch('/vision/labels.json').then((r) => r.json() as Promise<string[]>),
    fetch('/vision/items.f32')
      .then((r) => r.arrayBuffer())
      .then((x) => new Float32Array(x)),
  ])
  return { model, labels, features }
}
let cached: ReturnType<typeof prepare> | undefined
export async function recognize(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = 224
  const ctx = c.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 224, 224)
  const width = img.width,
    height = img.height
  const ratio = 220 / Math.max(width, height)
  ctx.drawImage(
    img,
    112 - (ratio * width) / 2,
    112 - (ratio * height) / 2,
    width * ratio,
    height * ratio,
  )
  const pix = ctx.getImageData(0, 0, 224, 224).data,
    n = 224 * 224
  const rgb = new Float32Array(n * 3)
  const means = [0.48145466, 0.4578275, 0.40821073],
    std = [0.26862954, 0.26130258, 0.27577711]
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 3; j++) rgb[j * n + i] = (pix[i * 4 + j] / 255 - means[j]) / std[j]
  const { model, labels, features } = await (cached ??= prepare().catch((e) => {
    cached = undefined
    throw e
  }))
  const result = await model.run({ pixel_values: new Tensor('float32', rgb, [1, 3, 224, 224]) })
  const embedding = result.image_embeds.data as Float32Array
  const ranked = labels
    .map((label, i) => {
      let score = 0
      for (let k = 0; k < 512; k++) score += embedding[k] * features[i * 512 + k]
      return { label, score }
    })
    .sort((a, b) => b.score - a.score)
  return Array.from(new Set(ranked.map((item) => item.label))).slice(0, 3)
}
