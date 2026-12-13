import * as THREE from 'three'
import { HAZE } from './atmosphere'
import type { Look } from './worlds'

/**
 * The look of a place on the run: a sky dome (a soft gradient, the sun's glow, stars at night), a sea of cloud
 * far below drifting with the wind, fog, a soft sky light and the sun with its shadows. `apply` sets all of it
 * from a Look; the reflections everything carries are re-baked from the same sky when it has changed enough.
 */

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 0.5, -1).normalize() }, stars: { value: 0 }, flash: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 top, horizon, glow, sun; uniform float stars, flash; varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        vec3 c = mix(horizon, top, pow(max(h, 0.0), 0.6));
        c = mix(c, horizon * 0.92, smoothstep(0.0, -0.2, h));
        float s = max(dot(d, sun), 0.0);
        c += glow * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.4 + pow(s, 900.0) * 2.5);
        // Stars: a fixed scatter over the upper sky, twinkle-free, fading at the horizon.
        vec3 cell = floor(d * 260.0);
        float star = step(0.9965, hash(cell)) * smoothstep(0.05, 0.35, d.y);
        c += vec3(0.9, 0.95, 1.0) * star * stars * (0.6 + hash(cell + 3.0));
        c += vec3(0.75, 0.8, 1.0) * flash;
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
}

function cloudSea() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, fogColor: { value: new THREE.Color() }, low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, eye: { value: new THREE.Vector3() }, near: { value: 60 }, far: { value: 900 }, wind: { value: new THREE.Vector2() }, flash: { value: 0 } },
    vertexShader: `varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float time, near, far, flash; uniform vec3 fogColor, eye, low, high; uniform vec2 wind; varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
      void main() {
        vec2 drift = (vec2(0.006, 0.003) + wind * 0.0012) * time;
        vec2 p = vWorld.xz * 0.012 + drift;
        float n = fbm(p + fbm(p * 0.7 - drift * 0.7));
        vec3 shade = mix(low, high, smoothstep(0.35, 0.75, n)) + flash * 0.5;
        float d = distance(eye, vWorld);
        vec3 c = mix(shade, fogColor, smoothstep(near, far, d) * 0.85);
        // Far out it melts into the fog and then to nothing, so the sea has no edge.
        c = mix(c, fogColor, smoothstep(far, far * 1.8, d));
        gl_FragColor = vec4(c, 1.0 - smoothstep(1500.0, 1950.0, d));
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000, 1, 1).rotateX(-Math.PI / 2), material)
  mesh.position.y = -42
  return mesh
}

export class CourseLook {
  readonly light: THREE.DirectionalLight
  readonly hemi: THREE.HemisphereLight
  readonly sun = new THREE.Vector3(0.4, 0.55, -0.75).normalize()
  private sea = cloudSea()
  private skyMat = skyMaterial()
  private dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), this.skyMat)
  private envMat = skyMaterial()
  private envScene = new THREE.Scene()
  private pmrem: THREE.PMREMGenerator
  private baked = ''
  private lamps: { light: THREE.PointLight; lamp: { at: THREE.Vector3; colour: number; power: number } | null }[] = []
  private envs = new Map<string, THREE.WebGLRenderTarget>()
  private clock = 0
  look!: Look
  /** Lightning: how bright the sky is lit right now (0 to 1), set by the weather. */
  flash = 0

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    scene.add(this.dome, this.sea)
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.envMat))
    this.pmrem = new THREE.PMREMGenerator(renderer)
    scene.fog = new THREE.Fog(0xffffff, 45, 520)
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 2)
    scene.add(this.hemi)
    this.light = new THREE.DirectionalLight(0xffeedb, 2.6)
    this.light.castShadow = true
    this.light.shadow.mapSize.set(2048, 2048)
    const s = this.light.shadow.camera
    s.left = -45; s.right = 45; s.top = 45; s.bottom = -45; s.near = 1; s.far = 400
    this.light.shadow.bias = -0.0003; this.light.shadow.normalBias = 0.05; this.light.shadow.radius = 4
    scene.add(this.light, this.light.target)
    for (let i = 0; i < 10; i++) { const light = new THREE.PointLight(0xffffff, 0, 26, 1.5); scene.add(light); this.lamps.push({ light, lamp: null }) }
  }

  /**
   * The place's lamps: warm pools in tunnels, light over the roofs. There are always the same few lights in the
   * scene (so nothing has to be compiled again when a place changes); they are handed to whichever of the
   * place's lamps are nearest you, each fading in as you come to it and out as you leave it behind.
   */
  setLamps(lights: { at: THREE.Vector3; colour: number; power: number }[]) {
    this.all = lights
    for (const l of this.lamps) { l.light.intensity = 0; l.lamp = null }
  }

  private all: { at: THREE.Vector3; colour: number; power: number }[] = []
  private lampClock = 0
  private tendLamps(at: THREE.Vector3, dt: number) {
    const REACH = 62
    this.lampClock -= dt
    if (this.lampClock <= 0) {
      this.lampClock = 0.2
      const near = this.all.map(l => ({ l, d: l.at.distanceTo(at) })).filter(x => x.d < REACH).sort((a, b) => a.d - b.d).slice(0, this.lamps.length).map(x => x.l)
      // Lamps that are still near keep their light; the rest of the lights go to the lamps that have none.
      for (const slot of this.lamps) if (slot.lamp && !near.includes(slot.lamp)) slot.lamp = null
      for (const lamp of near) {
        if (this.lamps.some(s => s.lamp === lamp)) continue
        const free = this.lamps.find(s => !s.lamp)
        if (!free) break
        free.lamp = lamp; free.light.position.copy(lamp.at); free.light.color.setHex(lamp.colour); free.light.intensity = 0
      }
    }
    for (const slot of this.lamps) {
      const want = slot.lamp ? slot.lamp.power * THREE.MathUtils.smoothstep(REACH - slot.lamp.at.distanceTo(at), 0, 14) : 0
      slot.light.intensity += (want - slot.light.intensity) * Math.min(1, dt * 6)
    }
  }

  apply(look: Look) {
    this.look = look
    const sun = this.sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - look.sunHeight), THREE.MathUtils.degToRad(180 + look.sunBearing))
    for (const m of [this.skyMat, this.envMat]) {
      const u = m.uniforms
      u.top.value.setHex(look.skyTop); u.horizon.value.setHex(look.skyHorizon); u.glow.value.setHex(look.glow)
      u.sun.value.copy(sun); u.stars.value = look.stars
    }
    const fog = this.scene.fog as THREE.Fog
    fog.color.setHex(look.fog); fog.near = look.fogNear; fog.far = look.fogFar
    HAZE.colour.copy(fog.color)
    const su = (this.sea.material as THREE.ShaderMaterial).uniforms
    su.fogColor.value.setHex(look.fog); su.low.value.setHex(look.seaLow); su.high.value.setHex(look.seaHigh)
    su.wind.value.set(look.wind[0], look.wind[1])
    this.sea.position.y = look.seaY
    this.hemi.color.setHex(look.hemiSky); this.hemi.groundColor.setHex(look.hemiGround)
    this.light.color.setHex(look.sun)
    this.renderer.toneMappingExposure = look.exposure
    this.scene.environmentIntensity = look.env
    // Re-bake the reflections when the sky has visibly changed.
    const key = [look.skyTop, look.skyHorizon, look.glow].map(c => (c >> 4) & 0x0f0f0f).join() + Math.round(look.sunHeight / 6)
    if (key !== this.baked) {
      this.baked = key
      // Each sky is baked once and kept: coming back to a place, or through a rift, costs nothing.
      let env = this.envs.get(key)
      if (!env) { env = this.pmrem.fromScene(this.envScene, 0.04); this.envs.set(key, env) }
      this.scene.environment = env.texture
    }
  }

  follow(at: THREE.Vector3, time: number) {
    const centre = at.clone().add(new THREE.Vector3(0, 0, -15))
    this.light.position.copy(centre).addScaledVector(this.sun, 200)
    this.light.target.position.copy(centre)
    this.sea.position.x = at.x; this.sea.position.z = at.z
    this.dome.position.copy(at)
    const su = (this.sea.material as THREE.ShaderMaterial).uniforms
    su.time.value = time; su.eye.value.copy(at); su.flash.value = this.flash * 0.6
    this.skyMat.uniforms.flash.value = this.flash
    const l = this.look
    this.hemi.intensity = l.hemiPower + this.flash * 3
    this.light.intensity = l.sunPower * (this.sun.y > 0 ? 1 : 0.2)
    this.tendLamps(at, Math.min(0.1, Math.max(0, time - this.clock))); this.clock = time
  }
}
