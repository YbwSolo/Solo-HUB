import * as THREE from 'three'

/**
 * The last pass over the picture: a warm filmic grade (shadows lifted a touch warm, a gentle S-curve, a little
 * more colour), a vignette, a fine moving grain, and at speed a radial blur out towards the edges, so going fast
 * looks fast while the middle, where you are going, stays sharp.
 */
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    speed: { value: 0 },
    time: { value: 0 },
    vignette: { value: 0.32 },
    grain: { value: 0.028 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float speed, time, vignette, grain;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 fromCentre = vUv - 0.5;
      float edge = smoothstep(0.12, 0.55, length(fromCentre));
      vec3 colour = vec3(0.0);
      float amount = speed * 0.035 * edge;
      for (int i = 0; i < 8; i++) {
        float k = float(i) / 7.0;
        colour += texture2D(tDiffuse, vUv - fromCentre * amount * k).rgb;
      }
      colour /= 8.0;
      // The grade.
      colour = colour + vec3(0.018, 0.010, 0.0) * (1.0 - colour);
      colour = mix(colour, colour * colour * (3.0 - 2.0 * colour), 0.22);
      float grey = dot(colour, vec3(0.2126, 0.7152, 0.0722));
      colour = mix(vec3(grey), colour, 1.08);
      colour *= vec3(1.02, 1.0, 0.97);
      // Vignette and grain.
      colour *= 1.0 - vignette * pow(length(fromCentre) * 1.35, 2.2);
      colour += (hash(vUv * 1000.0 + time) - 0.5) * grain;
      gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
    }`,
}
