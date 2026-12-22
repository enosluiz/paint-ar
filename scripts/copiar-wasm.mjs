// Copia o motor WASM do MediaPipe para public/, para o app não depender de CDN.
import { cpSync, mkdirSync } from 'node:fs'
mkdirSync('public/mediapipe', { recursive: true })
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'])
  cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/mediapipe/${f}`)
