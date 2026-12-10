// Recherche web sans clé : instance SearXNG que l'utilisateur héberge ou choisit (aucun compte requis).

export interface SearchResult {
  title: string
  url: string
  snippet: string
}

export async function webSearch(opts: {
  provider: 'none' | 'searxng'
  endpoint?: string
  query: string
  limit: number
}): Promise<SearchResult[]> {
  if (opts.provider === 'searxng') {
    if (!opts.endpoint) throw new Error('URL SearXNG non configurée (Réglages → Recherche web)')
    const url = new URL('/search', opts.endpoint)
    url.searchParams.set('q', opts.query)
    url.searchParams.set('format', 'json')
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`SearXNG HTTP ${res.status}`)
    const json = (await res.json()) as { results?: Array<{ title: string; url: string; content?: string }> }
    return (json.results ?? []).slice(0, opts.limit).map((r) => ({ title: r.title, url: r.url, snippet: stripTags(r.content ?? '') }))
  }
  return []
}

function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").trim()
}
