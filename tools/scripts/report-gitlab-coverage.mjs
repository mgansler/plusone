import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const reportFilename = 'cobertura-coverage.xml'
const reportRoots = process.argv.slice(2)

if (reportRoots.length === 0) {
  console.error('Usage: node report-gitlab-coverage.mjs <coverage-directory>...')
  process.exit(1)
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
    const entryPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      return findCoverageReports(entryPath)
    }
    return entry.name === reportFilename ? [entryPath] : []
  })
}

const reportFiles = [...new Set(reportRoots.flatMap((root) => findCoverageReports(resolve(root))))]
let linesCovered = 0
let linesValid = 0

for (const reportFile of reportFiles) {
  const xml = readFileSync(reportFile, 'utf8')
  const coverageTag = xml.match(/<coverage\b([^>]*)>/)?.[1]
  const linesCoveredAttribute = coverageTag?.match(/\blines-covered="(\d+)"/)?.[1]
  const linesValidAttribute = coverageTag?.match(/\blines-valid="(\d+)"/)?.[1]

  if (linesCoveredAttribute === undefined || linesValidAttribute === undefined) {
    throw new Error(`Missing Cobertura line counts in ${reportFile}`)
  }

  linesCovered += Number(linesCoveredAttribute)
  linesValid += Number(linesValidAttribute)
}

if (linesValid === 0) {
  console.log('Coverage: n/a (no Cobertura line data found)')
} else {
  const coverage = ((linesCovered / linesValid) * 100).toFixed(2)
  console.log(`Coverage: ${coverage}% (${linesCovered}/${linesValid} lines)`)
}
