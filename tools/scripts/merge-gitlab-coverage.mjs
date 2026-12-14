import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { XMLParser } from 'fast-xml-parser'

const reportFilename = 'cobertura-coverage.xml'
const outputFilename = 'coverage/merged/cobertura-coverage.xml'
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' })

function asArray(value) {
  return value === undefined ? [] : Array.isArray(value) ? value : [value]
}

function isWithinRepository(repositoryRoot, filename) {
  const relativeFilename = relative(repositoryRoot, filename)
  return relativeFilename !== '..' && !relativeFilename.startsWith(`..${sep}`) && !isAbsolute(relativeFilename)
}

function getRepositoryFilename(sources, filename, repositoryRoot) {
  const normalizedFilename = filename.replaceAll('\\', '/')
  const sourceRoots = sources.length > 0 ? sources : ['.']
  const candidates = sourceRoots
    .map((source) => resolve(repositoryRoot, source || '.', normalizedFilename))
    .filter((candidate) => isWithinRepository(repositoryRoot, candidate))
  const resolvedFilename = candidates.find(existsSync) ?? candidates[0]

  return resolvedFilename ? relative(repositoryRoot, resolvedFilename).split(sep).join('/') : null
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function formatRate(covered, valid) {
  return valid === 0 ? '0' : (covered / valid).toFixed(4)
}

function findCoverageReports(directory) {
  let entries

  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') {
      return []
    }
    throw error
  }

  return entries.flatMap((entry) => {
    const entryPath = resolve(directory, entry.name)
    if (entry.isDirectory()) {
      return findCoverageReports(entryPath)
    }
    return entry.name === reportFilename ? [entryPath] : []
  })
}

export function mergeCoberturaReports(reports, repositoryRoot = process.cwd()) {
  const resolvedRepositoryRoot = resolve(repositoryRoot)
  const files = new Map()
  const skippedFiles = new Set()

  for (const report of reports) {
    const coverage = parser.parse(report.xml).coverage
    if (!coverage) {
      throw new Error(`Missing Cobertura coverage element in ${report.filename}`)
    }

    const sources = asArray(coverage.sources?.source).map((source) =>
      typeof source === 'object' ? (source['#text'] ?? '') : source,
    )

    for (const pkg of asArray(coverage.packages?.package)) {
      for (const coverageClass of asArray(pkg.classes?.class)) {
        const sourceFilename = coverageClass['@_filename']
        if (typeof sourceFilename !== 'string') {
          throw new Error(`Missing Cobertura class filename in ${report.filename}`)
        }

        const filename = getRepositoryFilename(sources, sourceFilename, resolvedRepositoryRoot)
        if (!filename) {
          skippedFiles.add(sourceFilename)
          continue
        }

        const lineEntries = asArray(coverageClass.lines?.line)
        if (lineEntries.length === 0) {
          continue
        }

        let file = files.get(filename)
        if (!file) {
          file = { name: coverageClass['@_name'] ?? basename(filename), lines: new Map() }
          files.set(filename, file)
        }

        for (const line of lineEntries) {
          const number = Number(line['@_number'])
          const hits = Number(line['@_hits'] ?? 0)
          if (!Number.isInteger(number) || !Number.isFinite(hits)) {
            throw new Error(`Invalid Cobertura line in ${report.filename}: ${sourceFilename}`)
          }

          file.lines.set(number, Math.max(file.lines.get(number) ?? 0, hits))
        }
      }
    }
  }

  const sortedFiles = [...files.entries()].sort(([left], [right]) => left.localeCompare(right))
  const linesValid = sortedFiles.reduce((total, [, file]) => total + file.lines.size, 0)
  const linesCovered = sortedFiles.reduce(
    (total, [, file]) => total + [...file.lines.values()].filter((hits) => hits > 0).length,
    0,
  )
  const classes = sortedFiles
    .map(([filename, file]) => {
      const sortedLines = [...file.lines.entries()].sort(([left], [right]) => left - right)
      const classLinesCovered = sortedLines.filter(([, hits]) => hits > 0).length
      const lines = sortedLines
        .map(([number, hits]) => `          <line number="${number}" hits="${hits}" branch="false"/>`)
        .join('\n')

      return [
        `        <class name="${escapeXml(file.name)}" filename="${escapeXml(filename)}" line-rate="${formatRate(classLinesCovered, sortedLines.length)}" branch-rate="0" complexity="0">`,
        '          <methods/>',
        '          <lines>',
        lines,
        '          </lines>',
        '        </class>',
      ].join('\n')
    })
    .join('\n')

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE coverage SYSTEM "http://cobertura.sourceforge.net/xml/coverage-04.dtd">',
    ` <coverage lines-valid="${linesValid}" lines-covered="${linesCovered}" line-rate="${formatRate(linesCovered, linesValid)}" branches-valid="0" branches-covered="0" branch-rate="0" timestamp="${Date.now()}" complexity="0" version="1.9">`,
    '  <sources>',
    '    <source>.</source>',
    '  </sources>',
    '  <packages>',
    `    <package name="merged" line-rate="${formatRate(linesCovered, linesValid)}" branch-rate="0" complexity="0">`,
    '      <classes>',
    classes,
    '      </classes>',
    '    </package>',
    '  </packages>',
    '</coverage>',
    '',
  ].join('\n')

  return { xml, linesCovered, linesValid, filesCount: files.size, skippedFiles }
}

function main(reportRoots) {
  if (reportRoots.length === 0) {
    console.error('Usage: node merge-gitlab-coverage.mjs <coverage-directory>...')
    process.exitCode = 1
    return
  }

  const outputPath = resolve(outputFilename)
  const reportFiles = [...new Set(reportRoots.flatMap((root) => findCoverageReports(resolve(root))))].filter(
    (reportFile) => reportFile !== outputPath,
  )
  const reports = reportFiles.map((filename) => ({ filename, xml: readFileSync(filename, 'utf8') }))
  const merged = mergeCoberturaReports(reports)

  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, merged.xml)

  if (merged.skippedFiles.size > 0) {
    console.warn(`Skipped ${merged.skippedFiles.size} Cobertura file(s) outside the repository`)
  }

  if (merged.linesValid === 0) {
    console.log('Coverage: n/a (no Cobertura line data found)')
  } else {
    const coverage = ((merged.linesCovered / merged.linesValid) * 100).toFixed(2)
    console.log(
      `Coverage: ${coverage}% (${merged.linesCovered}/${merged.linesValid} lines) across ${merged.filesCount} files`,
    )
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2))
}
