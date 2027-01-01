type Kid = Node | string | null | false | undefined
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener)
    else if (k === 'html') e.innerHTML = v as string // only the icons of this app
    else e.setAttribute(k, v === true ? '' : String(v))
  }
  e.append(...kids.filter((x): x is Node | string => x != null && x !== false))
  return e
}
export const store = {
  get<T>(key: string, or: T): T { try { const v = localStorage.getItem('radiola.' + key); return v === null ? or : JSON.parse(v) } catch { return or } },
  set(key: string, v: unknown) { try { localStorage.setItem('radiola.' + key, JSON.stringify(v)) } catch { /* private window */ } },
}
