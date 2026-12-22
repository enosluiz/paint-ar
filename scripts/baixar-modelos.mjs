// Baixa os modelos do endereço oficial do Google. Usado na publicação automática.
import { mkdirSync, writeFileSync } from 'node:fs'
const base = 'https://storage.googleapis.com/mediapipe-models/'
mkdirSync('public/modelos', { recursive: true })
for (const u of ['pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  'object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite']) {
  const r = await fetch(base + u)
  if (!r.ok) throw new Error(`${r.status} em ${u}`)
  writeFileSync(`public/modelos/${u.split('/').pop()}`, Buffer.from(await r.arrayBuffer()))
}
