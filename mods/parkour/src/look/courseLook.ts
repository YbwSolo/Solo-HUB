import * as THREE from 'three'
import { HAZE } from './atmosphere'

/**
 * The look of Section 01: an overcast, fog-filled sky over a sea of cloud. The sky is a soft gradient (pale at the
 * horizon, cool overhead), everything reflects it, the light comes down soft and slightly warm through high
 * cloud, and far below, the cloud sea drifts. The concrete sinks into the fog as it goes down.
 */

const SKY_TOP = new THREE.Color(0x6f8791), SKY_HORIZON = new THREE.Color(0xc9d3d2), FOG = new THREE.Color(0xa9b7b8)

function skyDome() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: SKY_TOP }, horizon: { value: SKY_HORIZON }, glow: { value: new THREE.Color(0xf2e6d4) }, sun: { value: new THREE.Vector3(0.4, 0.35, -0.85).normalize() } },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 top, horizon, glow, sun; varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 c = mix(horizon, top, pow(max(h, 0.0), 0.6));
        c = mix(c, horizon * 0.92, smoothstep(0.0, -0.2, h));
        float s = max(dot(normalize(vDir), sun), 0.0);
        c += glow * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.4);
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  return new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), material)
}

function cloudSea() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, fogColor: { value: FOG }, eye: { value: new THREE.Vector3() }, near: { value: 60 }, far: { value: 900 } },
    vertexShader: `varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float time, near, far; uniform vec3 fogColor, eye; varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
      void main() {
        vec2 p = vWorld.xz * 0.012 + vec2(time * 0.006, time * 0.003);
        float n = fbm(p + fbm(p * 0.7 - time * 0.004));
        vec3 shade = mix(vec3(0.56, 0.62, 0.66), vec3(0.93, 0.94, 0.93), smoothstep(0.35, 0.75, n));
        float d = distance(eye, vWorld);
        vec3 c = mix(shade, fogColor, smoothstep(near, far, d) * 0.85);
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000, 1, 1).rotateX(-Math.PI / 2), material)
  mesh.position.y = -42
  return mesh
}

export class CourseLook {
  readonly light: THREE.DirectionalLight
  private sea = cloudSea()
  private dome = skyDome()
  readonly sun = new THREE.Vector3(0.4, 0.55, -0.75).normalize()

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, lights: { at: THREE.Vector3; colour: number; power: number }[]) {
    scene.add(this.dome, this.sea)
    // What everything reflects: the same sky, baked once.
    const pmrem = new THREE.PMREMGenerator(renderer), env = new THREE.Scene()
    env.add(skyDome())
    scene.environment = pmrem.fromScene(env, 0.04).texture
    scene.environmentIntensity = 1.1
    pmrem.dispose()
    HAZE.colour.copy(FOG)
    scene.fog = new THREE.Fog(FOG, 45, 520)
    scene.add(new THREE.HemisphereLight(0xdfe8ea, 0x8c8b80, 2.3))
    this.light = new THREE.DirectionalLight(0xffeedb, 2.6)
    this.light.castShadow = true
    this.light.shadow.mapSize.set(2048, 2048)
    const s = this.light.shadow.camera
    s.left = -45; s.right = 45; s.top = 45; s.bottom = -45; s.near = 1; s.far = 400
    this.light.shadow.bias = -0.0003; this.light.shadow.normalBias = 0.05; this.light.shadow.radius = 4
    scene.add(this.light, this.light.target)
    // The lamps: warm pools in the tunnel and at the gate.
    for (const l of lights) {
      const p = new THREE.PointLight(l.colour, l.power, 14, 2)
      p.position.copy(l.at)
      scene.add(p)
    }
  }

  follow(at: THREE.Vector3, time: number) {
    const centre = at.clone().add(new THREE.Vector3(0, 0, -15))
    this.light.position.copy(centre).addScaledVector(this.sun, 200)
    this.light.target.position.copy(centre)
    this.sea.position.x = at.x; this.sea.position.z = at.z
    this.dome.position.copy(at)
    const u = (this.sea.material as THREE.ShaderMaterial).uniforms
    u.time.value = time; u.eye.value.copy(at)
  }
}
