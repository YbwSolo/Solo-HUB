import * as THREE from 'three'
import type { Look } from './worlds'

/**
 * Weather round the runner: rain in streaks, snow in flakes, debris torn along by a storm, motes of light
 * drifting at golden hour, and lightning. Every particle lives in a box that moves with the camera and is placed
 * by the GPU from its seed and the time, so it costs one draw call each and nothing on the CPU.
 */

const BOX = new THREE.Vector3(70, 40, 70)

function field(count: number, perPoint: number, vertex: string, fragment: string, extra: Record<string, THREE.IUniform> = {}, lines = false) {
  const seeds = new Float32Array(count * perPoint * 3), ends = new Float32Array(count * perPoint)
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random()]
    for (let k = 0; k < perPoint; k++) { seeds.set(s, (i * perPoint + k) * 3); ends[i * perPoint + k] = k }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  g.setAttribute('end', new THREE.BufferAttribute(ends, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { time: { value: 0 }, centre: { value: new THREE.Vector3() }, box: { value: BOX }, wind: { value: new THREE.Vector2() }, amount: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, ...extra },
    vertexShader: `
      uniform float time, amount; uniform vec3 centre, box; uniform vec2 wind;
      attribute float end; varying float vFade;
      vec3 place(vec3 seed, vec3 velocity) {
        vec3 p = seed * box + velocity * time;
        p = mod(p - centre + box * 0.5, box) + centre - box * 0.5;
        return p;
      }
      ${vertex}`,
    fragmentShader: fragment,
  })
  const object = lines ? new THREE.LineSegments(g, material) : new THREE.Points(g, material)
  object.frustumCulled = false
  return object
}

export class Weather {
  readonly group = new THREE.Group()
  private rain = field(9000, 2, `
    void main() {
      vec3 fall = vec3(wind.x, -24.0, wind.y);
      vec3 p = place(position, fall);
      p -= normalize(fall) * end * 0.9;
      // Only some of them, by how hard it is raining.
      vFade = step(position.z, amount) * (1.0 - smoothstep(18.0, 34.0, distance(p.xz, centre.xz))) * mix(0.25, 0.6, end);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`, `uniform vec3 tint; varying float vFade; void main() { gl_FragColor = vec4(tint * 0.55, vFade * 0.55); }`, {}, true)
  private snow = field(7000, 1, `
    void main() {
      vec3 p = place(position, vec3(wind.x, -2.2, wind.y));
      p.x += sin(time * 0.9 + position.y * 40.0) * 0.6; p.z += cos(time * 0.7 + position.x * 40.0) * 0.6;
      vFade = step(position.z, amount) * (1.0 - smoothstep(20.0, 34.0, distance(p, centre)));
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp(90.0 / -mv.z, 1.5, 9.0);
      gl_Position = projectionMatrix * mv;
    }`, `uniform vec3 tint; varying float vFade; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(tint, vFade * smoothstep(0.5, 0.15, d) * 0.9); }`)
  private debris = field(900, 1, `
    void main() {
      vec3 p = place(position, vec3(wind.x * 2.2, -1.0 + sin(position.x * 20.0) * 3.0, wind.y * 2.2));
      p.y += sin(time * 3.0 + position.z * 30.0) * 1.5;
      vFade = step(position.z, amount) * (1.0 - smoothstep(18.0, 34.0, distance(p, centre)));
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp(160.0 / -mv.z * (0.4 + position.y), 1.0, 14.0);
      gl_Position = projectionMatrix * mv;
    }`, `varying float vFade; void main() { vec2 q = gl_PointCoord - 0.5; float d = max(abs(q.x), abs(q.y * 1.8)); gl_FragColor = vec4(vec3(0.05, 0.05, 0.045), vFade * step(d, 0.45) * 0.9); }`)
  private motes = field(1400, 1, `
    void main() {
      vec3 p = place(position, vec3(wind.x * 0.3, 0.25, wind.y * 0.3));
      p += vec3(sin(time * 0.5 + position.y * 30.0), sin(time * 0.4 + position.x * 30.0) * 0.5, cos(time * 0.45 + position.z * 30.0)) * 1.2;
      vFade = step(position.z, amount) * (1.0 - smoothstep(16.0, 34.0, distance(p, centre))) * (0.5 + 0.5 * sin(time * 2.0 + position.x * 50.0));
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp(60.0 / -mv.z, 1.0, 6.0);
      gl_Position = projectionMatrix * mv;
    }`, `uniform vec3 tint; varying float vFade; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(tint * 2.0, vFade * smoothstep(0.5, 0.0, d)); }`)
  private bolt: THREE.Line
  private boltFor = 0
  private nextStrike = 4
  private flashLeft = 0
  /** How bright the lightning has the sky right now (0 to 1). */
  flash = 0

  constructor(scene: THREE.Scene) {
    const boltMat = new THREE.LineBasicMaterial({ color: new THREE.Color(6, 6.5, 8), fog: false, transparent: true })
    this.bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), boltMat)
    this.bolt.visible = false
    this.group.add(this.rain, this.snow, this.debris, this.motes, this.bolt)
    scene.add(this.group)
  }

  update(look: Look, eye: THREE.Vector3, time: number, dt: number) {
    for (const [o, amount, tint] of [[this.rain, look.rain, look.fog], [this.snow, look.snow, 0xffffff], [this.debris, look.debris, 0], [this.motes, look.motes, look.glow]] as const) {
      const u = ((o as THREE.Points).material as THREE.ShaderMaterial).uniforms
      u.time.value = time; u.centre.value.copy(eye); u.wind.value.set(look.wind[0], look.wind[1]); u.amount.value = amount
      if (o === this.rain) u.tint.value.setHex(tint).lerp(new THREE.Color(1, 1, 1), 0.6)
      else u.tint.value.setHex(tint as number)
      o.visible = amount > 0.01
    }
    // Lightning: a strike now and then, a jagged bolt far off, the sky lit twice in quick succession.
    if (look.lightning > 0) {
      this.nextStrike -= dt
      if (this.nextStrike <= 0) {
        this.nextStrike = (60 / look.lightning) * (0.4 + Math.random() * 1.2)
        this.strike(eye)
      }
    }
    if (this.boltFor > 0) { this.boltFor -= dt; if (this.boltFor <= 0) this.bolt.visible = false }
    this.flashLeft = Math.max(0, this.flashLeft - dt)
    const t = 0.35 - this.flashLeft
    this.flash = this.flashLeft > 0 ? (t < 0.08 ? 1 - t / 0.08 * 0.7 : t < 0.14 ? 0.3 : t < 0.2 ? 0.9 : Math.max(0, 0.9 - (t - 0.2) * 6)) * 0.8 : 0
  }

  strike(eye: THREE.Vector3) {
    const angle = Math.random() * Math.PI * 2, far = 180 + Math.random() * 220
    let p = new THREE.Vector3(eye.x + Math.cos(angle) * far, eye.y + 220, eye.z + Math.sin(angle) * far)
    const points = [p.clone()]
    while (p.y > eye.y - 60) { p = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 30, -12 - Math.random() * 18, (Math.random() - 0.5) * 30)); points.push(p) }
    this.bolt.geometry.dispose()
    this.bolt.geometry = new THREE.BufferGeometry().setFromPoints(points)
    this.bolt.visible = true; this.boltFor = 0.22
    this.flashLeft = 0.35; this.struck = true
  }
  /** Lightning has just struck (whoever hears it sets this back). */
  struck = false
}
