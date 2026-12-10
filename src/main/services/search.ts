// Recherche web configurable : Brave Search API (clé gratuite) ou instance SearXNG (auto-hébergée).

export interface SearchResult {
  title: string
  url: string
  snippet: string
}

export async function webSearch(opts: {
  provider: 'none' | 'brave' | 'searxng'
  endpoint?: string
  braveKey?: string
  query: string
  limit: number
}): Promise<SearchResult[]> {
  if (opts.provider === 'brave') {
    if (!opts.braveKey) throw new Error('Clé Brave Search absente (Réglages → Recherche web)')
    const url = new URL('https://api.search.brave.com/res/v1/web/search')
    url.searchParams.set('q', opts.query)
    url.searchParams.set('count', String(opts.limit))
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'X-Subscription-Token': opts.braveKey },
      signal: AbortSignal.timeout(20_000)
    })
    if (!res.ok) throw new Error(`Brave Search HTTP ${res.status}`)
    const json = (await res.json()) as { web?: { results?: Array<{ title: string; url: string; description?: string }> } }
    return (json.web?.results ?? []).slice(0, opts.limit).map((r) => ({ title: r.title, url: r.url, snippet: stripTags(r.description ?? '') }))
  }
  if (opts.provider === 'searxng') {
    if (!opts.endpoint) throw new Error('URL SearXNG non configurée')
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
