/** meshoptimizer's reference decoder (MIT, Arseny Kapoulkine; this decoder by Jasper St. Pierre): plain JavaScript, no WebAssembly. */
export const MeshoptDecoder: {
  supported: boolean
  ready: Promise<void>
  decodeGltfBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array, mode: string, filter?: string): void
  decodeGltfBufferAsync(count: number, size: number, source: Uint8Array, mode: string, filter?: string): Promise<Uint8Array>
}
