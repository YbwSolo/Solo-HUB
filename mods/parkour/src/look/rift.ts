import * as THREE from 'three'

/**
 * The way through to the next place: a tear in the air with a ragged, burning edge. Through it you see where it
 * goes (that place's sky over a far line of its works, bent as through a lens), sparks spiral into it, and its
 * light spills onto the roof in front.
 */
export type Beyond = { top: number; horizon: number; fog: number }

export class Rift {
  readonly root = new THREE.Group()
  private material: THREE.ShaderMaterial
  private sparks: THREE.ShaderMaterial

  constructor(colour: number, beyond: Beyond = { top: 0x20242c, horizon: 0x8894a0, fog: 0x59636c }, radius = 6) {
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { time: { value: 0 }, colour: { value: new THREE.Color(colour) }, top: { value: new THREE.Color(beyond.top) }, horizon: { value: new THREE.Color(beyond.horizon) }, haze: { value: new THREE.Color(beyond.fog) } },
      vertexShader: `varying vec2 vUv; void main() { vUv = (uv * 2.0 - 1.0) * 1.35; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float time; uniform vec3 colour, top, horizon, haze; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float r = length(vUv);
          vec2 dir = vUv / max(r, 0.0001);
          // The edge: torn, and never still (noise round the circle, so it has no seam).
          float edge = 0.86 + 0.09 * noise(dir * 2.2 + time * 0.35) + 0.05 * noise(dir * 6.0 - time * 0.9) - 0.07;
          float inside = smoothstep(edge, edge - 0.035, r);
          // Beyond: seen as through a lens, the middle further off than the rim.
          vec2 p = vUv / edge; p *= 0.72 + 0.34 * dot(p, p);
          float h = p.y * 0.5 + 0.42;
          vec3 sky = mix(horizon, top, smoothstep(0.3, 1.0, h));
          sky += horizon * 0.25 * noise(vec2(p.x * 2.0 + time * 0.03, p.y * 5.0));
          // Its works on the horizon: two ranks of slabs and towers, the nearer darker, haze at their feet.
          float c1 = floor(p.x * 9.0 + 40.0), c2 = floor(p.x * 5.0 + 11.3);
          float far = step(h, 0.30 + 0.26 * hash(vec2(c1, 3.0)) * step(0.35, hash(vec2(c1, 9.0))));
          float near = step(h, 0.20 + 0.34 * hash(vec2(c2, 5.0)) * step(0.5, hash(vec2(c2, 2.0))));
          sky = mix(sky, mix(haze, horizon, 0.45), far * 0.75);
          sky = mix(sky, haze * 0.45, near * 0.85);
          sky = mix(sky, haze, smoothstep(0.42, 0.1, h) * 0.75);
          // Light crawling in from the edge, and a slow shimmer over the whole of it.
          float crawl = pow(noise(dir * 5.0 + vec2(r * 6.0 - time * 1.6)), 3.0) * smoothstep(edge - 0.45, edge, r);
          vec3 window = sky * (0.72 + 0.08 * sin(time * 1.3 + p.y * 9.0)) + colour * crawl * 0.7;
          // The burning edge, and streamers thrown off it.
          float rim = exp(-abs(r - edge) * 26.0) * (0.7 + 0.7 * noise(dir * 9.0 + time * 2.0));
          float flare = pow(noise(dir * 7.0 + vec2(time * 0.7, -r * 3.0 + time * 1.8)), 4.0) * smoothstep(edge + 0.42, edge, r) * step(edge, r) * 1.3;
          vec3 fire = colour * (rim * 1.5 + flare) + vec3(1.0) * exp(-abs(r - edge) * 70.0) * 0.5;
          float glow = clamp(rim + flare, 0.0, 1.0);
          gl_FragColor = vec4(mix(fire, window + fire, inside), max(inside, glow));
        }`,
    })
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.7, radius * 2.7), this.material)
    disc.renderOrder = 3
    this.root.add(disc)
    // Sparks drawn in from all round, spiralling to the middle.
    const N = 90, seed = new Float32Array(N * 3), where = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) seed.set([Math.random() * Math.PI * 2, 0.25 + Math.random() * 0.75, Math.random()], i * 3)
    const points = new THREE.BufferGeometry()
    points.setAttribute('position', new THREE.BufferAttribute(where, 3)); points.setAttribute('seed', new THREE.BufferAttribute(seed, 3))
    points.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius * 3)
    this.sparks = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, colour: { value: new THREE.Color(colour) }, radius: { value: radius } },
      vertexShader: `
        attribute vec3 seed; uniform float time, radius; varying float vLife;
        void main() {
          float life = fract(time * (0.12 + seed.y * 0.16) + seed.z);
          float r = radius * mix(1.9, 0.15, life * life), a = seed.x + life * 4.5;
          vec3 p = vec3(cos(a) * r, sin(a) * r, (1.0 - life) * (seed.y - 0.5) * 5.0);
          vLife = sin(life * 3.14159);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (1.2 + seed.y * 2.2) * vLife * 180.0 / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 colour; varying float vLife; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4((colour * 0.8 + 0.15) * smoothstep(0.5, 0.0, d) * vLife, 1.0); }`,
    })
    const dust = new THREE.Points(points, this.sparks)
    dust.frustumCulled = false
    this.root.add(dust)
    // Light on the ground in front of it, the same colour.
    const light = new THREE.PointLight(colour, 26, 26, 1.6)
    light.position.set(0, -radius * 0.4, 3)
    this.root.add(light)
  }

  update(time: number) { this.material.uniforms.time.value = time; this.sparks.uniforms.time.value = time }
}
