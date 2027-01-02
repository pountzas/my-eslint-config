// Contract tests for reviewer-verdict-forwarder forwarding rules and webhook guardrails.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs'
import { platform, tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import {
  shouldForwardReview,
  firstNonemptyLine,
  buildWebhookPayload,
  isFinitePositiveInt,
} from './reviewer-verdict-forwarder.logic.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const yaml = readFileSync(join(here, 'reviewer-verdict-forwarder.yml'), 'utf8')
const yamlLf = yaml.replace(/\r/g, '')
const logicPath = join(here, 'reviewer-verdict-forwarder.logic.mjs')
const STUB_SECRET = 'stub-coder-secret-not-real'

function pathForBash(p) {
  return `/${p[0].toLowerCase()}${p.slice(2).replaceAll('\\', '/')}`
}

function testPath(extraBin) {
  if (platform() !== 'win32') {
    return extraBin + delimiter + process.env.PATH
  }
  const gitRoot = join(process.env.ProgramFiles, 'Git')
  return [extraBin, join(gitRoot, 'usr', 'bin'), join(gitRoot, 'bin')].join(delimiter)
}

function buildWindowsCurlExe(curlExe) {
  const buildPs1 = join(dirname(curlExe), 'build-curl.ps1')
  writeFileSync(
    buildPs1,
    [
      '$code = @"',
      'using System;',
      'using System.IO;',
      'public class CurlStub {',
      '  static void Emit(string body, string code, string outFile, string fmt) {',
      '    if (!string.IsNullOrEmpty(outFile)) File.WriteAllText(outFile, body);',
      '    else if (string.IsNullOrEmpty(fmt)) Console.Write(body);',
      '    if (!string.IsNullOrEmpty(fmt)) Console.Write(code);',
      '  }',
      '  public static int Main(string[] args) {',
      '    string outFile = null;',
      '    string fmt = null;',
      '    string prev = null;',
      '    foreach (var arg in args) {',
      '      if (prev == "-o") outFile = arg;',
      '      if (prev == "-w") fmt = arg;',
      '      prev = arg;',
      '    }',
      '    var scenario = Environment.GetEnvironmentVariable("SCENARIO") ?? "";',
      '    switch (scenario) {',
      '      case "ok": Emit("{\\"ok\\":true}", "200", outFile, fmt); return 0;',
      '      case "401": Emit("{\\"code\\":\\"error\\"}", "401", outFile, fmt); return 0;',
      '      case "403": Emit("{\\"code\\":\\"error\\"}", "403", outFile, fmt); return 0;',
      '      case "500": Emit("internal error", "500", outFile, fmt); return 0;',
      '      case "netfail": Emit("", "000", outFile, fmt); return 7;',
      '      default: return 1;',
      '    }',
      '  }',
      '}',
      '"@',
      `Add-Type -TypeDefinition $code -OutputAssembly '${curlExe.replaceAll("'", "''")}'`,
      '',
    ].join('\n'),
  )
  const built = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', buildPs1],
    { encoding: 'utf8' },
  )
  assert.equal(built.status, 0, `curl.exe stub build failed: ${built.stderr || built.stdout}`)
}

const CURL_STUB = [
  '#!/usr/bin/env bash',
  'out=""; fmt=""; prev=""; fail=0',
  'for a in "$@"; do',
  '  [ "$prev" = "-o" ] && out="$a"',
  '  [ "$prev" = "-w" ] && fmt="$a"',
  '  case "$a" in --fail|--fail-with-body|-f) fail=1 ;; esac',
  '  prev="$a"',
  'done',
  'emit() { if [ -n "$out" ]; then printf \'%s\' "$1" > "$out"; else printf \'%s\' "$1"; fi; [ -n "$fmt" ] && printf \'%s\' "$2"; }',
  'case "$SCENARIO" in',
  '  ok) emit \'{"ok":true}\' 200; exit 0 ;;',
  '  401) emit \'{"code":"error"}\' 401; [ "$fail" = 1 ] && exit 22; exit 0 ;;',
  '  403) emit \'{"code":"error"}\' 403; exit 0 ;;',
  '  500) emit "internal error" 500; exit 0 ;;',
  '  netfail) emit "" 000; exit 7 ;;',
  'esac',
  '',
].join('\n')

function runScript() {
  const lines = yaml.split('\n')
  const start = lines.findIndex((l) => /^\s*run: \|\s*$/.test(l))
  assert.notEqual(start, -1, 'reviewer-verdict-forwarder.yml must have a run: | block')
  const indent = lines[start].match(/^\s*/)[0].length + 2
  const body = []
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== '' && line.match(/^\s*/)[0].length < indent) break
    body.push(line.slice(indent))
  }
  return body.join('\n')
}

function writeEvent(dir, review) {
  const event = {
    review,
    pull_request: { number: 42 },
    repository: { full_name: 'pountzas/plix_tv' },
  }
  const eventPath = join(dir, 'event.json')
  writeFileSync(eventPath, JSON.stringify(event))
  return eventPath
}

function runForwarderAtCheckout(
  checkoutRoot,
  { scenario = 'ok', review, secret = STUB_SECRET, webhookUrl = 'https://example.invalid/hook', fork = false },
) {
  const dir = mkdtempSync(join(tmpdir(), 'verdict-forwarder-test-'))
  try {
    mkdirSync(join(dir, 'bin'))
    writeFileSync(join(dir, 'bin', 'curl'), CURL_STUB)
    chmodSync(join(dir, 'bin', 'curl'), 0o755)
    if (platform() === 'win32') {
      buildWindowsCurlExe(join(dir, 'bin', 'curl.exe'))
    }

    const eventPath = writeEvent(dir, review)
    const binDir = join(dir, 'bin')
    const nodeDir = dirname(process.execPath)
    const stepBody = runScript()
    const stepPreamble =
      platform() === 'win32'
        ? [
            'shopt -s expand_aliases',
            `export PATH="${pathForBash(binDir)}:${pathForBash(nodeDir)}:$PATH"`,
            `alias curl='${pathForBash(join(binDir, 'curl.exe'))}'`,
            `cd '${pathForBash(checkoutRoot)}'`,
            '',
          ].join('\n')
        : `export PATH="${binDir}:${nodeDir}:$PATH"\ncd '${checkoutRoot}'\n`
    writeFileSync(join(dir, 'step.sh'), stepPreamble + stepBody)
    const bash =
      platform() === 'win32' && process.env.ProgramFiles
        ? join(process.env.ProgramFiles, 'Git', 'bin', 'bash.exe')
        : 'bash'
    const res = spawnSync(bash, ['--noprofile', '--norc', '-e', '-o', 'pipefail', join(dir, 'step.sh')], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: testPath(binDir),
        MSYS2_PATH_TYPE: 'inherit',
        SCENARIO: scenario,
        GITHUB_EVENT_PATH: eventPath,
        REPO: 'pountzas/plix_tv',
        PR_NUMBER: '42',
        REVIEW_ID: String(review.id ?? 9001),
        REVIEW_STATE: review.state ?? 'commented',
        HEAD_SHA: review.commit_id ?? 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        CODER_REVIEW_WEBHOOK_SECRET: secret,
        WEBHOOK_URL: webhookUrl,
        HEAD_REPO_FORK: fork ? 'true' : 'false',
      },
    })
    const output = String(res.stdout) + String(res.stderr)
    assert.ok(!output.includes(STUB_SECRET), 'the webhook secret must never be printed')
    return { code: res.status, output }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function runForwarder(options) {
  return runForwarderAtCheckout(join(here, '..', '..'), options)
}

function runForwarderWithoutLogic(options) {
  const checkout = mkdtempSync(join(tmpdir(), 'verdict-forwarder-checkout-'))
  try {
    mkdirSync(join(checkout, '.github', 'workflows'), { recursive: true })
    return runForwarderAtCheckout(checkout, options)
  } finally {
    rmSync(checkout, { recursive: true, force: true })
  }
}

test('firstNonemptyLine skips leading blank lines', () => {
  assert.equal(firstNonemptyLine('\n\n  hello  \nworld'), 'hello')
  assert.equal(firstNonemptyLine(''), '')
})

test('shouldForwardReview: empty COMMENTED does not forward', () => {
  assert.equal(shouldForwardReview('', 'commented'), false)
  assert.equal(shouldForwardReview('   \n\t\n', 'commented'), false)
})

test('shouldForwardReview: first line starting with Reviewer forwards (case-sensitive)', () => {
  assert.equal(shouldForwardReview('Reviewer note\nnot a verdict', 'commented'), true)
  assert.equal(shouldForwardReview('reviewer lowercase', 'commented'), false)
})

test('shouldForwardReview: Reviewer verdict with markdown decoration forwards', () => {
  assert.equal(shouldForwardReview('**Reviewer — Verdict:** PASS', 'commented'), true)
})

test('shouldForwardReview: verdict line after markdown decoration forwards', () => {
  assert.equal(shouldForwardReview('**Verdict:** PASS', 'commented'), true)
  assert.equal(shouldForwardReview('`verdict:` wait', 'commented'), true)
})

test('shouldForwardReview: approved and changes_requested forward even with empty body', () => {
  assert.equal(shouldForwardReview('', 'approved'), true)
  assert.equal(shouldForwardReview('', 'changes_requested'), true)
})

test('shouldForwardReview: unrelated COMMENTED thread reply does not forward', () => {
  assert.equal(shouldForwardReview('Fixed in latest push.', 'commented'), false)
})

test('buildWebhookPayload shape', () => {
  assert.deepEqual(buildWebhookPayload({
    repo: 'pountzas/plix_tv',
    pr: 42,
    reviewId: 9001,
    state: 'approved',
    headSha: 'abc',
  }), {
    repo: 'pountzas/plix_tv',
    pr: 42,
    review_id: 9001,
    state: 'approved',
    head_sha: 'abc',
  })
})

test('forwarder skips with notice when default-branch checkout has no logic module', () => {
  const { code, output } = runForwarderWithoutLogic({
    review: { id: 9, state: 'approved', body: '', commit_id: 'a'.repeat(40) },
  })
  assert.equal(code, 0, output)
  assert.match(output, /::notice::.*logic.*default branch/i)
})

test('forwarder skips POST when review is not forwardable', () => {
  const { code, output } = runForwarder({
    review: { id: 1, state: 'commented', body: '', commit_id: 'a'.repeat(40) },
  })
  assert.equal(code, 0, output)
  assert.match(output, /not forwardable|skipping/i)
})

test('forwarder POSTs when review is approved', () => {
  const { code, output } = runForwarder({
    review: { id: 2, state: 'approved', body: '', commit_id: 'c'.repeat(40) },
  })
  assert.equal(code, 0, output)
  assert.match(output, /Forwarding review|accepted the review/i)
})

test('forwarder skips fork PR reviews when webhook secrets are unavailable', () => {
  const { code, output } = runForwarder({
    secret: '',
    fork: true,
    review: { id: 10, state: 'approved', body: '', commit_id: 'j'.repeat(40) },
  })
  assert.equal(code, 0, output)
  assert.match(output, /::notice::.*fork/i)
})

test('forwarder fails loudly when webhook URL or secret is unset on forwardable review', () => {
  const { code: noSecret, output: noSecretOut } = runForwarder({
    secret: '',
    review: { id: 3, state: 'approved', body: '', commit_id: 'd'.repeat(40) },
  })
  assert.notEqual(noSecret, 0, noSecret)
  assert.match(noSecretOut, /::error::.*CODER_REVIEW_WEBHOOK_SECRET/i)
  const { code: noUrl, output: noUrlOut } = runForwarder({
    webhookUrl: '',
    review: { id: 4, state: 'approved', body: '', commit_id: 'e'.repeat(40) },
  })
  assert.notEqual(noUrl, 0, noUrlOut)
  assert.match(noUrlOut, /::error::.*CODER_REVIEW_WEBHOOK_URL/i)
})

test('forwarder fails loudly when the webhook returns 401', () => {
  const { code, output } = runForwarder({
    scenario: '401',
    review: { id: 5, state: 'approved', body: '', commit_id: 'f'.repeat(40) },
  })
  assert.notEqual(code, 0)
  assert.match(output, /::error::.*HTTP 401/)
})

test('forwarder fails loudly when the webhook returns 403', () => {
  const { code, output } = runForwarder({
    scenario: '403',
    review: { id: 6, state: 'approved', body: '', commit_id: 'g'.repeat(40) },
  })
  assert.notEqual(code, 0)
  assert.match(output, /::error::.*HTTP 403/)
})

test('forwarder fails loudly when the webhook returns 500', () => {
  const { code, output } = runForwarder({
    scenario: '500',
    review: { id: 7, state: 'approved', body: '', commit_id: 'h'.repeat(40) },
  })
  assert.notEqual(code, 0)
  assert.match(output, /::error::.*HTTP 500/)
})

test('forwarder fails loudly when curl cannot POST', () => {
  const { code, output } = runForwarder({
    scenario: 'netfail',
    review: { id: 8, state: 'approved', body: '', commit_id: 'i'.repeat(40) },
  })
  assert.notEqual(code, 0)
  assert.match(output, /::error::.*curl exit/)
})

test('reviewer-verdict-forwarder.yml checkout pins default branch ref and disables persist-credentials', () => {
  assert.match(
    yamlLf,
    /uses: actions\/checkout@[^\n]+\n\s+with:\s*\n\s+ref: \$\{\{ github\.event\.repository\.default_branch \}\}/,
  )
  assert.match(yamlLf, /persist-credentials:\s*false/)
})

test('reviewer-verdict-forwarder.yml uses setup-node 22 like CI', () => {
  const ciYaml = readFileSync(join(here, 'ci.yml'), 'utf8').replace(/\r/g, '')
  const ciSetupNode = ciYaml.match(/uses: actions\/setup-node@[0-9a-f]{40}/)?.[0]
  const forwarderSetupNode = yamlLf.match(/uses: actions\/setup-node@[0-9a-f]{40}/)?.[0]
  assert.ok(ciSetupNode, 'ci.yml must pin actions/setup-node to a commit SHA')
  assert.match(yamlLf, /uses: actions\/setup-node@[0-9a-f]{40}/)
  assert.equal(forwarderSetupNode, ciSetupNode, 'forwarder setup-node pin must match ci.yml')
  assert.match(yamlLf, /node-version:\s*22/)
})

test('reviewer-verdict-forwarder.yml does not request pull-requests: read', () => {
  assert.doesNotMatch(yamlLf, /pull-requests:\s*read/)
})

test('isFinitePositiveInt accepts only finite positive integers', () => {
  assert.equal(isFinitePositiveInt(1), true)
  assert.equal(isFinitePositiveInt('42'), true)
  assert.equal(isFinitePositiveInt(Number.MAX_SAFE_INTEGER), true)
  assert.equal(isFinitePositiveInt(true), false)
  assert.equal(isFinitePositiveInt(' 42 '), false)
  assert.equal(isFinitePositiveInt(0), false)
  assert.equal(isFinitePositiveInt(-1), false)
  assert.equal(isFinitePositiveInt(1.5), false)
  assert.equal(isFinitePositiveInt(''), false)
  assert.equal(isFinitePositiveInt(Number.NaN), false)
})

test('payload CLI fails on invalid pr or review id', () => {
  const baseEnv = {
    ...process.env,
    GITHUB_EVENT_PATH: '',
    REPO: 'pountzas/plix_tv',
    PR_NUMBER: '42',
    REVIEW_ID: '9001',
    REVIEW_STATE: 'approved',
    HEAD_SHA: 'a'.repeat(40),
  }
  const ok = spawnSync(process.execPath, [logicPath, 'payload'], { encoding: 'utf8', env: baseEnv })
  assert.equal(ok.status, 0, ok.stderr || ok.stdout)
  for (const env of [
    { ...baseEnv, PR_NUMBER: '0' },
    { ...baseEnv, PR_NUMBER: '-1' },
    { ...baseEnv, REVIEW_ID: '0' },
    { ...baseEnv, REVIEW_ID: 'abc' },
  ]) {
    const res = spawnSync(process.execPath, [logicPath, 'payload'], { encoding: 'utf8', env })
    assert.notEqual(res.status, 0, `expected failure for env ${JSON.stringify(env)}`)
    assert.match(String(res.stderr), /::error::/)
  }
})

test('reviewer-verdict-forwarder.yml triggers on pull_request_review submitted only', () => {
  assert.match(yaml, /pull_request_review:\s*\n\s*types:\s*\[submitted\]/)
})