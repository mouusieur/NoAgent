// Accès web : lecture d'une page (texte nettoyé) et recherche via un moteur configurable.
import { num, str, type Tool } from './registry'

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim()
}

const webFetch: Tool = {
  name: 'web_fetch',
  description: 'Télécharge une URL http(s) et renvoie son contenu en texte (HTML nettoyé). Utile pour la documentation et les READMEs.',
  parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
  concurrent: true,
  async run(args, ctx) {
    const url = str(args, 'url')
    if (!/^https?:\/\//i.test(url)) throw new Error('Seules les URL http(s) sont autorisées')
    const res = await fetch(url, {
      headers: { 'User-Agent': 'NoAgent/0.1 (agent de développement)', Accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5' },
      signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(30_000)]),
      redirect: 'follow'
    })
    if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`)
    const type = res.headers.get('content-type') ?? ''
    const body = (await res.text()).slice(0, 400_000)
    return type.includes('html') ? htmlToText(body) : body
  }
}

const webSearch: Tool = {
  name: 'web_search',
  description: 'Recherche sur le web (instance SearXNG configurée dans les réglages, sans clé). Renvoie titres, URL et extraits.',
  parameters: {
    type: 'object',
    properties: { query: { type: 'string' }, limit: { type: 'number' } },
    required: ['query']
  },
  concurrent: true,
  async run(args, ctx) {
    const results = await ctx.services.webSearch(str(args, 'query'), Math.min(num(args, 'limit', 6), 15))
    if (results.length === 0) return 'Aucun résultat (vérifier le moteur de recherche dans les réglages).'
    return results.map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`).join('\n')
  }
}

export const webTools = [webFetch, webSearch]
