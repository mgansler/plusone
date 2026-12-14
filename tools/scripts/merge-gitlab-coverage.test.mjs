import assert from 'node:assert/strict'
import test from 'node:test'
import { XMLParser } from 'fast-xml-parser'
import { mergeCoberturaReports } from './merge-gitlab-coverage.mjs'

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' })

function report(source, lines) {
  const lineXml = lines.map(({ number, hits }) => `<line number="${number}" hits="${hits}" branch="false"/>`).join('')

  return `<?xml version="1.0"?><coverage><sources><source>${source}</source></sources><packages><package name="src"><classes><class name="shared.ts" filename="${source === '.' ? 'apps/demo/src/shared.ts' : 'src/shared.ts'}"><lines>${lineXml}</lines></class></classes></package></packages></coverage>`
}

test('merges overlapping Cobertura lines by repository path and line number', () => {
  const merged = mergeCoberturaReports(
    [
      {
        filename: 'unit.xml',
        xml: report('.', [
          { number: 10, hits: 0 },
          { number: 11, hits: 2 },
          { number: 12, hits: 0 },
        ]),
      },
      {
        filename: 'e2e.xml',
        xml: report('/workspace/plusone/apps/demo', [
          { number: 10, hits: 1 },
          { number: 12, hits: 0 },
          { number: 13, hits: 3 },
        ]),
      },
    ],
    '/workspace/plusone',
  )
  const coverage = parser.parse(merged.xml).coverage
  const pkg = [].concat(coverage.packages.package)[0]
  const coverageClass = [].concat(pkg.classes.class)[0]
  const lines = [].concat(coverageClass.lines.line)

  assert.equal(merged.linesCovered, 3)
  assert.equal(merged.linesValid, 4)
  assert.equal(merged.filesCount, 1)
  assert.equal(coverage['@_lines-covered'], '3')
  assert.equal(coverage['@_lines-valid'], '4')
  assert.equal(coverageClass['@_filename'], 'apps/demo/src/shared.ts')
  assert.deepEqual(
    lines.map((line) => [line['@_number'], line['@_hits']]),
    [
      ['10', '1'],
      ['11', '2'],
      ['12', '0'],
      ['13', '3'],
    ],
  )
})
