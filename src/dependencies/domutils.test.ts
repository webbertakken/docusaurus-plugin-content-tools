// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { stripVTControlCharacters } from 'node:util'
import { describe, expect, it } from 'vitest'

// The `domutils` resolution in package.json puts a new major under packages
// that declare older ones, so each of them is exercised here as it loads it.
const requireHere = createRequire(__filename)
const requireFrom = (dependent: string) => createRequire(requireHere.resolve(dependent))

const html = '<ul><li class="a">one</li><li>two</li><li><b>three</b></li></ul>'

describe('domutils resolution', () => {
  it('has no vulnerable version in the lockfile', () => {
    const lockfile = readFileSync('yarn.lock', 'utf8')
    const versions = [...lockfile.matchAll(/^"domutils@.*\n {2}version: (.+)$/gm)].map(
      (match) => match[1]!,
    )

    expect(versions.length).toBeGreaterThan(0)
    for (const version of versions) {
      expect(version.localeCompare('4.1.0', 'en', { numeric: true })).toBeGreaterThanOrEqual(0)
    }
  })

  it.each([
    ['cheerio', 'htmlparser2'],
    ['renderkid', 'htmlparser2'],
  ])('lets %s query a document with its own css-select', (dependent, parser) => {
    const load = requireFrom(dependent)
    const { parseDocument } = load(parser)
    const { selectAll, selectOne, is } = load('css-select')
    const document = parseDocument(html)

    expect(selectAll('li.a ~ li', document)).toHaveLength(2)
    expect(selectAll('ul:has(b) > li, li', document)).toHaveLength(3)
    expect(is(selectOne('li:contains(three) b', document), 'li:last-child > b')).toBe(true)
  })

  it.each(['cheerio', 'renderkid'])('lets %s parse a feed with its htmlparser2', (dependent) => {
    const { parseFeed } = requireFrom(dependent)('htmlparser2')

    const feed = parseFeed(
      '<rss><channel><title>News</title><item><title>First</title></item></channel></rss>',
    )

    expect(feed.title).toBe('News')
    expect(feed.items.map((item: { title: string }) => item.title)).toEqual(['First'])
  })

  it.each([false, true])('lets cheerio traverse and edit a document (xml: %s)', (xml) => {
    const { load } = requireHere('cheerio')
    const $ = load(html, { xml }, false)

    expect($('li:first').text()).toBe('one')
    expect($('b').closest('ul').children().length).toBe(3)
    expect($('li.a').next().text()).toBe('two')
    expect($('li').last().prevAll().length).toBe(2)
    expect($('li.a').siblings().add('li.a').length).toBe(3)
    expect($('ul').contents().filter('li').length).toBe(3)

    $('li.a').remove()

    expect($.html()).toBe('<ul><li>two</li><li><b>three</b></li></ul>')
    expect($.text()).toBe('twothree')
  })

  it('lets renderkid style and render markup', () => {
    const RenderKid = requireHere('renderkid')
    const renderer = new RenderKid()
    renderer.style({ 'ul > li': { display: 'block' } })

    const output = renderer.render('<ul><li>one</li><li>two</li></ul>')

    expect(stripVTControlCharacters(output).replace(/\s+/g, ' ').trim()).toBe('one two')
  })
})
