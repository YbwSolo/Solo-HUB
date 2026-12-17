import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

// A scene the game can be in: the loading cutscene, the menu, the creator, a session.
export interface Stage {
  enter(): void | Promise<void>
  update(dt: number, t: number): void
  exit(): void
}

// Vignette and a touch of grain: the film look over everything.
const Grade = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.35 }, grain: { value: 0.035 }, warmth: { value: 0.03 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vignette, grain, warmth; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time*61.7) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5; float v = 1.0 - vignette * dot(d, d) * 2.2;
      c.rgb *= v; c.rgb += (h(vUv * 800.0) - 0.5) * grain;
      c.r += warmth * 0.5; c.b -= warmth * 0.4;
      gl_FragColor = c; }`,
}

export class App {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(55, 1, 0.02, 400)
  composer: EffectComposer
  bloom: UnrealBloomPass
  grade: ShaderPass
  stage: Stage | null = null
  ui = document.getElementById('ui') as HTMLDivElement
  clock = new THREE.Clock()
  private hooks: ((dt: number) => void)[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.0
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const pm = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.35
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 1.0)
    this.composer.addPass(this.bloom)
    this.grade = new ShaderPass(Grade)
    this.composer.addPass(this.grade)
    this.composer.addPass(new OutputPass())
    addEventListener('resize', () => this.resize())
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  resize() {
    const w = innerWidth, h = innerHeight
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h)
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }
  on(fn: (dt: number) => void) { this.hooks.push(fn); return () => { this.hooks = this.hooks.filter(f => f !== fn) } }
  async go(next: Stage) {
    this.stage?.exit()
    this.stage = null
    await next.enter()
    this.stage = next
  }
  // For checks on a machine that draws in software: nothing is drawn or moved, so loading is not starved.
  paused = false
  private frame() {
    if (this.paused) { this.clock.getDelta(); return }
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime
    this.stage?.update(dt, t)
    for (const h of this.hooks) h(dt)
    ;(this.grade.uniforms.time as { value: number }).value = t
    this.composer.render()
  }
}
