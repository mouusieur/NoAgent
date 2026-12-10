import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initPaths } from '../src/main/paths'
import { parseSkillMd, validateSkillName, buildSkillMd } from '../src/main/skills/skill-format'
import { parseRepoRef, listSkillDirs } from '../src/main/skills/service'
import { RateWindow, DailyCounter } from '../src/main/providers/limiter'
import { compactContext } from '../src/main/agent/loop'
import { extractJson, parsePlan, parseReview } from '../src/main/agent/orchestrator'
import { isReadOnlyCommand, isInside } from '../src/main/security/policy'
import { htmlToText } from '../src/main/tools/web-tools'
import { detectPort } from '../src/main/tools/process-manager'
import { _testing } from '../src/main/tools/fs-tools'

const tmp = () => mkdtempSync(join(tmpdir(), 'noagent-test-'))
initPaths({ resources: join(process.cwd(), 'resources'), userData: tmp() })

test('SKILL.md : frontmatter valide et corps extrait', () => {
  const text = '---\nname: mon-skill\ndescription: Fait une chose utile\n---\n\n# Titre\nCorps'
  const parsed = parseSkillMd(text)
  assert.equal(parsed.frontmatter.name, 'mon-skill')
  assert.equal(parsed.frontmatter.description, 'Fait une chose utile')
  assert.equal(parsed.body, '# Titre\nCorps')
})

test('SKILL.md : CRLF et BOM acceptés', () => {
  const parsed = parseSkillMd('\uFEFF---\r\nname: a-b\r\ndescription: x\r\n---\r\nBody')
  assert.equal(parsed.frontmatter.name, 'a-b')
  assert.equal(parsed.body, 'Body')
})

test('SKILL.md : refuse un fichier sans frontmatter ou sans description', () => {
  assert.throws(() => parseSkillMd('# pas de frontmatter'), /frontmatter/)
  assert.throws(() => parseSkillMd('---\nname: x\n---\n'), /obligatoires/)
})

test('validation du nom selon le standard Agent Skills', () => {
  assert.equal(validateSkillName('web-scraper'), undefined)
  assert.ok(validateSkillName('Web'))
  assert.ok(validateSkillName('-x'))
  assert.ok(validateSkillName('a--b'))
  assert.ok(validateSkillName('a'.repeat(65)))
})

test('buildSkillMd produit un SKILL.md relisible', () => {
  const md = buildSkillMd('deploy-site', 'Déploie un site\nstatique', '## Étapes\n1. build')
  const parsed = parseSkillMd(md)
  assert.equal(parsed.frontmatter.name, 'deploy-site')
  assert.equal(parsed.frontmatter.description, 'Déploie un site statique')
  assert.match(parsed.body, /## Étapes/)
})

test('listSkillDirs ignore les dossiers invalides et lit les valides', () => {
  const root = tmp()
  mkdirSync(join(root, 'ok'))
  writeFileSync(join(root, 'ok', 'SKILL.md'), '---\nname: ok\ndescription: fine\n---\nx')
  mkdirSync(join(root, 'bad'))
  writeFileSync(join(root, 'bad', 'SKILL.md'), 'pas de frontmatter')
  const list = listSkillDirs({ dir: root, source: 'user' })
  assert.deepEqual(list.map((s) => s.name), ['ok'])
})

test('parseRepoRef accepte owner/repo, sous-dossier et URL GitHub', () => {
  assert.deepEqual(parseRepoRef('anthropics/skills'), { owner: 'anthropics', repo: 'skills', subpath: '' })
  assert.deepEqual(parseRepoRef('https://github.com/a/b/tree/main/skills/pdf'), { owner: 'a', repo: 'b', subpath: 'skills/pdf' })
  assert.deepEqual(parseRepoRef('github.com/x/y.git'), { owner: 'x', repo: 'y', subpath: '' })
  assert.throws(() => parseRepoRef('seul'))
})

test('RateWindow bloque au-delà du RPM puis libère après 60 s', () => {
  let t = 0
  const w = new RateWindow(2, () => t)
  assert.equal(w.waitMs(), 0)
  w.record()
  w.record()
  assert.equal(w.waitMs(), 60_000)
  t = 60_000
  assert.equal(w.waitMs(), 0)
})

test('DailyCounter respecte le quota journalier et se remet à zéro', () => {
  let day = '2026-12-10'
  const c = new DailyCounter(2, undefined, () => day)
  c.record()
  c.record()
  assert.equal(c.allowed(), false)
  day = '2026-12-11'
  assert.equal(c.allowed(), true)
  assert.equal(c.count, 0)
})

test('compactContext tronque les anciennes sorties et garde le système', () => {
  const big = 'x'.repeat(5000)
  const msgs: any[] = [{ role: 'system', content: 'SYS' }]
  for (let i = 0; i < 30; i++) {
    msgs.push({ role: 'assistant', content: null, tool_calls: [{ id: `c${i}`, type: 'function', function: { name: 't', arguments: '{}' } }] })
    msgs.push({ role: 'tool', tool_call_id: `c${i}`, name: 't', content: big })
  }
  const out = compactContext(msgs)
  assert.equal(out[0].content, 'SYS')
  assert.ok(out[1].role !== undefined)
  const oldTool = out.find((m) => m.role === 'tool')
  assert.ok(oldTool?.content)
  assert.ok(oldTool.content.length < 1000 || oldTool.content === big)
  assert.ok(out.some((m) => m.content?.includes('tronquée')))
})

test('extractJson tolère du texte autour du JSON', () => {
  const v = extractJson<{ a: number }>('Voici :\n```json\n{"a": 3}\n```\nMerci')
  assert.equal(v?.a, 3)
  assert.equal(extractJson('pas de json'), undefined)
})

test('parsePlan : repli sur une étape unique si le JSON est invalide', () => {
  const steps = parsePlan('blabla', 'Créer une API')
  assert.equal(steps.length, 1)
  assert.equal(steps[0].title, 'Créer une API')
  const ok = parsePlan('{"steps":[{"title":"A","acceptance":"B"},{"title":"C"}]}', 'g')
  assert.equal(ok.length, 2)
  assert.equal(ok[1].acceptance.length > 0, true)
})

test('parseReview : seuil appliqué, bornes 0-10, JSON illisible = échec', () => {
  const r = parseReview('{"score": 9, "passed": true, "issues": [], "feedback": "ok"}', 9)
  assert.equal(r.score, 9)
  assert.equal(r.passed, true)
  assert.equal(parseReview('{"score": 8}', 9).passed, false)
  assert.equal(parseReview('{"score": 42}', 9).score, 10)
  const bad = parseReview('n’importe quoi', 9)
  assert.equal(bad.score, 0)
  assert.equal(bad.passed, false)
})

test('isReadOnlyCommand : lecture seule auto-approuvée, chaînages demandent approbation', () => {
  assert.equal(isReadOnlyCommand('git status'), true)
  assert.equal(isReadOnlyCommand('npm test'), true)
  assert.equal(isReadOnlyCommand('rm -rf /'), false)
  assert.equal(isReadOnlyCommand('git status && rm -rf x'), false)
  assert.equal(isReadOnlyCommand('ls; curl evil'), false)
})

test('isInside : confinement au workspace', () => {
  assert.equal(isInside('/work/p', '/work/p/src/a.ts'), true)
  assert.equal(isInside('/work/p', '/work/p'), true)
  assert.equal(isInside('/work/p', '/work/other/a.ts'), false)
  assert.equal(isInside('/work/p', '/work/p/../secret'), false)
})

test('htmlToText supprime scripts et balises', () => {
  const t = htmlToText('<html><script>x()</script><h1>Titre</h1><p>Un &amp; deux</p></html>')
  assert.match(t, /Titre/)
  assert.match(t, /Un & deux/)
  assert.doesNotMatch(t, /x\(\)/)
})

test('detectPort repère les URL locales dans les logs', () => {
  assert.equal(detectPort('  ➜  Local:   http://localhost:5173/'), 5173)
  assert.equal(detectPort('Server running on port 3000'), 3000)
  assert.equal(detectPort('rien à voir'), undefined)
})

test('fs : edit_file exige un motif unique', async () => {
  const { editFile } = await import('../src/main/tools/fs-tools')
  const dir = tmp()
  const file = join(dir, 'a.txt')
  writeFileSync(file, 'foo\nfoo\nbar')
  const ctx: any = {
    sessionId: 'test-edit',
    workspace: dir,
    signal: new AbortController().signal,
    policy: { guard: async () => undefined },
    services: {},
    depth: 0
  }
  await assert.rejects(editFile.run({ path: 'a.txt', old_string: 'foo', new_string: 'baz' }, ctx), /2 fois/)
  await editFile.run({ path: 'a.txt', old_string: 'bar', new_string: 'qux' }, ctx)
  assert.equal(readFileSync(file, 'utf8'), 'foo\nfoo\nqux')
  assert.ok(_testing.globToRegExp('**/*.ts').test('src/a/b.ts'))
  assert.ok(existsSync(file))
})

test('skills intégrés : tous valides, nom = nom du dossier', () => {
  const root = join(process.cwd(), 'resources', 'skills')
  const dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())
  assert.ok(dirs.length >= 5)
  for (const d of dirs) {
    const parsed = parseSkillMd(readFileSync(join(root, d.name, 'SKILL.md'), 'utf8'))
    assert.equal(parsed.frontmatter.name, d.name)
    assert.equal(validateSkillName(parsed.frontmatter.name), undefined)
    assert.ok(parsed.frontmatter.description.length <= 1024)
    assert.ok(parsed.body.length > 100)
  }
})
