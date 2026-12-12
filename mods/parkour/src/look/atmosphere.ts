import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'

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

  /** Keep the sun's shadow box and the ground round the player. */
  follow(at: THREE.Vector3) {
    // Shadows ahead of you matter more than behind: centre the box a little down the way on.
    const centre = at.clone().add(new THREE.Vector3(0, 0, -20))
    this.light.position.copy(centre).addScaledVector(this.sun, 200)
    this.light.target.position.copy(centre)
    this.ground.position.x = at.x; this.ground.position.z = at.z
  }
}
