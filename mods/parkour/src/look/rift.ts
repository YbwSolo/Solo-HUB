import * as THREE from 'three'

/**
 * The way through to the next place: a standing tear in the air, swirling with the colour of where it goes,
 * a bright rim, and light spilling onto the roof in front of it.
 */
export class Rift {
  readonly root = new THREE.Group()
  private material: THREE.ShaderMaterial

  constructor(colour: number, radius = 6) {
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, colour: { value: new THREE.Color(colour) } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float time; uniform vec3 colour; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float r = length(vUv), a = atan(vUv.y, vUv.x);
          // A swirl: noise in polar space, twisted more towards the middle.
          vec2 q = vec2(a * 2.0 + time * 0.6 + (1.0 - r) * 4.0, r * 5.0 - time * 1.4);
          float n = noise(q * 1.5) * 0.6 + noise(q * 3.7 + 4.0) * 0.4;
          float body = smoothstep(1.0, 0.86, r) * (0.35 + n * 0.9);
          float rim = smoothstep(0.78, 0.97, r) * smoothstep(1.02, 0.95, r) * (1.5 + n);
          float core = smoothstep(0.5, 0.0, r) * 0.9;
          vec3 c = colour * (body + rim * 2.2) + vec3(1.0) * core * (0.6 + 0.4 * sin(time * 3.0));
          gl_FragColor = vec4(c, clamp(body + rim + core, 0.0, 1.0));
        }`,
    })
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), this.material)
    this.root.add(disc)
    // Light on the ground in front of it, the same colour.
    const light = new THREE.PointLight(colour, 40, 26, 1.6)
    light.position.set(0, -radius * 0.4, 3)
    this.root.add(light)
  }

  update(time: number) { this.material.uniforms.time.value = time }
}
