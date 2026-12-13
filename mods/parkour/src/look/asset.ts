/**
 * Where to load a binary asset (a model, the sky) from. Normally the file itself; where it is hosted somewhere
 * that cannot serve that kind of file, the build puts it beside it as `<file>.json` ({ "data": base64 }), and
 * this unwraps it into a local URL the loaders can read as usual.
 */
export async function assetUrl(path: string): Promise<string> {
  // Only a web host can refuse a file type: from the hub or from disk the file is always there.
  if (!location.protocol.startsWith('http')) return path
  try {
    const head = await fetch(path, { method: 'HEAD' })
    if (head.ok) return path
  } catch { /* try the wrapped copy */ }
  const wrapped = await fetch(`${path}.json`)
  if (!wrapped.ok) return path
  const { data } = await wrapped.json() as { data: string }
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  return URL.createObjectURL(new Blob([bytes]))
}
