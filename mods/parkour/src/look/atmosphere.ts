import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { assetUrl } from './asset'

/**
 * Golden hour over the city: a low sun off to the right of the way on, a sky that runs from blue overhead to
 * peach at the horizon, the city's lower floors sinking into a warm haze so the roofs float above it, and
 * reflections of that sky in every glass and metal surface.
 */

/** The haze: distance fog, plus height fog that thickens below `floor` and swallows the streets. */
export const HAZE = { colour: new THREE.Color(0xe0b49c), near: 140, far: 1300, floor: -14, depth: 46 }

// Three's fog chunks, given a height term: everything a material draws fades into the haze with distance and
// with how far below the roofs it is (the towers and roofs share one haze).
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogHeight;
#endif`
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  #ifdef USE_INSTANCING
    vFogHeight = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;
  #else
    vFogHeight = (modelMatrix * vec4(transformed, 1.0)).y;
  #endif
#endif`
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogHeight;
  uniform float fogNear;
  uniform float fogFar;
#endif`
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogDistance = smoothstep(fogNear, fogFar, vFogDepth);
  float fogLow = smoothstep(${HAZE.floor.toFixed(1)}, ${(HAZE.floor - HAZE.depth).toFixed(1)}, vFogHeight) * smoothstep(0.0, 60.0, vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, max(fogDistance, fogLow * 0.96));
#endif`

/** How bright the photographed sky is drawn, how much it lights things, and its horizon's share in the haze. */
export const SKY = { background: 0.55, environment: 0.7, horizon: 0.55, hazeMax: 0.34 }

export class Atmosphere {
  readonly sun = new THREE.Vector3()
  readonly light: THREE.DirectionalLight
  readonly sky = new Sky()
  private ground: THREE.Mesh

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    // The sun: 9 degrees up, off to the right of the way on and a little behind, so the faces you run at are lit
    // warm from the side and the sky ahead and to the right glows.
    this.sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(81), THREE.MathUtils.degToRad(68))
    const u = this.sky.material.uniforms
    this.sky.scale.setScalar(5000)
    u.turbidity.value = 7.5; u.rayleigh.value = 2.6; u.mieCoefficient.value = 0.0055; u.mieDirectionalG.value = 0.84
    u.sunPosition.value.copy(this.sun)
    scene.add(this.sky)

    // The sky's reflection, for glass, water and metal.
    const pmrem = new THREE.PMREMGenerator(renderer)
    const skyScene = new THREE.Scene()
    const copy = new Sky(); copy.scale.setScalar(5000)
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) copy.material.uniforms[k].value = u[k].value
    copy.material.uniforms.sunPosition.value.copy(this.sun)
    skyScene.add(copy)
    scene.environment = pmrem.fromScene(skyScene, 0.02).texture
    scene.environmentIntensity = 0.95
    pmrem.dispose()

    scene.fog = new THREE.Fog(HAZE.colour, HAZE.near, HAZE.far)
    scene.add(new THREE.HemisphereLight(0xa9bbdc, 0x6b5249, 1.0))
    this.light = new THREE.DirectionalLight(0xffc896, 3.4)
    this.light.castShadow = true
    this.light.shadow.mapSize.set(2048, 2048)
    const s = this.light.shadow.camera
    s.left = -55; s.right = 55; s.top = 55; s.bottom = -55; s.near = 1; s.far = 400
    this.light.shadow.bias = -0.0003; this.light.shadow.normalBias = 0.04
    scene.add(this.light, this.light.target)

    // Far below, the streets: lost in the haze, there only so nothing ever shows the void.
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: HAZE.colour }))
    this.ground.position.y = -72
    scene.add(this.ground)
  }

  /**
   * The real sky: a photographed sunset (an HDR panorama), as the background and as what everything reflects.
   * Its sun is found (the brightest point), the panorama turned so the sun sits where the city wants it (ahead
   * and to the right of the way on), the light set along it in its colour, and the haze matched to its horizon.
   */
  loadSky(url: string, scene: THREE.Scene, renderer: THREE.WebGLRenderer, done: () => void = () => {}) {
    assetUrl(url).then(found => new HDRLoader().setDataType(THREE.FloatType).load(found, texture => {
      const { width: W, height: H, data } = texture.image as { width: number; height: number; data: Float32Array }
      // The sun: the brightest pixel in the upper half.
      let best = 0, bx = 0, by = 0
      for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, l = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
        if (l > best) { best = l; bx = x; by = y }
      }
      const lat = (0.5 - (by + 0.5) / H) * Math.PI, azimuth = ((bx + 0.5) / W - 0.5) * Math.PI * 2
      const want = THREE.MathUtils.degToRad(-20), turn = want - azimuth
      const elevation = Math.max(THREE.MathUtils.degToRad(7), lat)
      this.sun.set(Math.cos(want) * Math.cos(elevation), Math.sin(elevation), Math.sin(want) * Math.cos(elevation)).normalize()
      // The light's colour: the sky just around the sun, softened.
      const c = new THREE.Color(0, 0, 0)
      let n = 0
      for (let y = Math.max(0, by - 12); y < Math.min(H, by + 12); y++) for (let x = bx - 24; x < bx + 24; x++) {
        const i = (y * W + ((x + W) % W)) * 4; c.r += data[i]; c.g += data[i + 1]; c.b += data[i + 2]; n++
      }
      c.multiplyScalar(1 / n); const m = Math.max(c.r, c.g, c.b) || 1
      this.light.color.setRGB(c.r / m, c.g / m, c.b / m).lerp(new THREE.Color(1, 0.86, 0.7), 0.5)
      // The haze: the panorama's horizon, all the way round.
      const haze = new THREE.Color(0, 0, 0)
      n = 0
      for (let y = Math.floor(H * 0.47); y < Math.floor(H * 0.5); y++) for (let x = 0; x < W; x += 4) {
        const i = (y * W + x) * 4; haze.r += data[i]; haze.g += data[i + 1]; haze.b += data[i + 2]; n++
      }
      haze.multiplyScalar(SKY.horizon / n)
      // Warmed towards sand: the dust of a concrete city in the evening. Never brighter than SKY.hazeMax, or a
      // sun low on the horizon would turn every distant tower white.
      let l = haze.r * 0.2126 + haze.g * 0.7152 + haze.b * 0.0722
      if (l > SKY.hazeMax) { haze.multiplyScalar(SKY.hazeMax / l); l = SKY.hazeMax }
      haze.lerp(new THREE.Color(0.95, 0.74, 0.55).multiplyScalar(l * 1.25), 0.45)
      HAZE.colour.copy(haze)
      if (scene.fog) (scene.fog as THREE.Fog).color.copy(haze)
      ;(this.ground.material as THREE.MeshBasicMaterial).color.copy(haze)
      texture.mapping = THREE.EquirectangularReflectionMapping
      scene.background = texture
      scene.backgroundIntensity = SKY.background
      scene.backgroundRotation.set(0, turn, 0)
      scene.environmentRotation.set(0, turn, 0)
      const pmrem = new THREE.PMREMGenerator(renderer)
      scene.environment = pmrem.fromEquirectangular(texture).texture
      scene.environmentIntensity = SKY.environment
      pmrem.dispose()
      this.sky.visible = false
      done()
    }))
  }

  /** Keep the sun's shadow box and the ground round the player. */
  follow(at: THREE.Vector3) {
    // Shadows ahead of you matter more than behind: centre the box a little down the way on.
    const centre = at.clone().add(new THREE.Vector3(0, 0, -20))
    this.light.position.copy(centre).addScaledVector(this.sun, 200)
    this.light.target.position.copy(centre)
    this.ground.position.x = at.x; this.ground.position.z = at.z
  }
}
