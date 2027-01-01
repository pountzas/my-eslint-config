// Shared forwarding rules for reviewer-verdict-forwarder (workflow + contract tests).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function firstNonemptyLine(body) {
  for (const line of String(body ?? '').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed) return trimmed
  }
  return ''
}

export function stripMarkdownDecorations(line) {
  return String(line ?? '').replaceAll('*', '').replaceAll('_', '').replaceAll('`', '')
}

export function isFinitePositiveInt(value) {
  if (typeof value === 'boolean') return false
  if (typeof value === 'string') {
    if (!/^\d+$/.test(value)) return false
    const n = Number(value)
    return Number.isSafeInteger(n) && n > 0
  }
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0
  }
  return false
}

export function shouldForwardReview(body, state) {
  const first = firstNonemptyLine(body)
  if (stripMarkdownDecorations(first).startsWith('Reviewer')) return true

  const normalized = stripMarkdownDecorations(first).toLowerCase()
  if (normalized.startsWith('verdict:')) return true

  const reviewState = String(state ?? '').toLowerCase()
  if (reviewState === 'approved' || reviewState === 'changes_requested') return true

  return false
}

export function buildWebhookPayload({ repo, pr, reviewId, state, headSha }) {
  if (!isFinitePositiveInt(pr) || !isFinitePositiveInt(reviewId)) {
    throw new Error('invalid pr or review id')
  }
  return {
    repo,
    pr: Number(pr),
    review_id: Number(reviewId),
    state: String(state),
    head_sha: String(headSha),
  }
}

export function reviewFromEnvOrEvent() {
  const eventPath = process.env.GITHUB_EVENT_PATH
  if (eventPath) {
    const event = JSON.parse(readFileSync(eventPath, 'utf8'))
    return {
      body: event.review?.body ?? '',
      state: event.review?.state ?? '',
      reviewId: event.review?.id,
      commitId: event.review?.commit_id ?? '',
      pr: event.pull_request?.number,
      repo: process.env.REPO || event.repository?.full_name || '',
    }
  }
  return {
    body: process.env.REVIEW_BODY ?? '',
    state: process.env.REVIEW_STATE ?? '',
    reviewId: process.env.REVIEW_ID,
    commitId: process.env.HEAD_SHA ?? '',
    pr: process.env.PR_NUMBER,
    repo: process.env.REPO ?? '',
  }
}

function main() {
  const mode = process.argv[2]
  if (mode === 'decision') {
    const { body, state } = reviewFromEnvOrEvent()
    console.log(shouldForwardReview(body, state) ? 'forward' : 'skip')
    return
  }
  if (mode === 'payload') {
    const { repo, pr, reviewId, state, commitId } = reviewFromEnvOrEvent()
    try {
      const payload = buildWebhookPayload({
        repo,
        pr,
        reviewId,
        state,
        headSha: commitId,
      })
      process.stdout.write(JSON.stringify(payload))
    } catch {
      console.error('::error::Invalid pull request number or review id for Coder webhook payload.')
      process.exit(1)
    }
    return
  }
  console.error(`usage: node ${process.argv[1]} <decision|payload>`)
  process.exit(2)
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isCli) {
  main()
}