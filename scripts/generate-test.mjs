#!/usr/bin/env node
/**
 * AI Test Generator Pipeline
 *
 * Converts a plain-text test case (.md/.txt) into a Playwright TypeScript spec
 * grounded in CLAUDE.md, src/fixtures.ts, and the project's Page Objects / API client,
 * then verifies it with `tsc --noEmit` and `playwright test` (with an optional repair loop).
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

function parseArgs(argv) {
  const args = {
    caseFile: '',
    target: 'ui',
    out: '',
    provider: '',
    model: '',
    verify: true,
    retries: 1,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      printUsage();
      process.exit(0);
    } else if (token === '--target') {
      args.target = argv[++i] ?? '';
    } else if (token === '--out') {
      args.out = argv[++i] ?? '';
    } else if (token === '--provider') {
      args.provider = argv[++i] ?? '';
    } else if (token === '--model') {
      args.model = argv[++i] ?? '';
    } else if (token === '--no-verify') {
      args.verify = false;
    } else if (token === '--retries') {
      args.retries = Number(argv[++i] ?? '1');
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (!token.startsWith('-') && !args.caseFile) {
      args.caseFile = token;
    } else {
      throw new Error(`Unknown or unexpected argument: ${token}`);
    }
  }

  if (!args.caseFile) {
    printUsage();
    process.exit(1);
  }
  if (args.target !== 'ui' && args.target !== 'api') {
    throw new Error(`--target must be "ui" or "api", got "${args.target}"`);
  }
  if (!Number.isInteger(args.retries) || args.retries < 0) {
    throw new Error(`--retries must be a non-negative integer, got "${args.retries}"`);
  }

  return args;
}

function printUsage() {
  console.log(`Usage:
  node scripts/generate-test.mjs <caseFile> [options]

Options:
  --target <ui|api>                  Test project target (default: ui)
  --out <path>                       Output .spec.ts path (default: tests/<target>/<slug>.generated.spec.ts)
  --provider <claude-cli|anthropic>  LLM provider (default: anthropic if ANTHROPIC_API_KEY is set, else claude-cli)
  --model <name>                     Override default model for the chosen provider
  --retries <n>                      Repair attempts if typecheck/playwright fails (default: 1)
  --no-verify                        Skip tsc and playwright test verification
  --dry-run                          Print assembled system + user prompt without calling an LLM

Every attempt (generated code + verification output) is saved to bonus/runs/<case>/.`);
}

function detectProvider(explicit) {
  if (explicit) return explicit;
  return process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'claude-cli';
}

function defaultOutPath(caseFile, target) {
  const stem = basename(caseFile, extname(caseFile))
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  return resolve(ROOT, 'tests', target, `${stem}.generated.spec.ts`);
}

function loadContextFiles(target) {
  const files = ['CLAUDE.md', 'src/fixtures.ts'];
  if (target === 'ui') {
    const pagesDir = resolve(ROOT, 'src', 'pages');
    for (const file of readdirSync(pagesDir).sort()) {
      if (file.endsWith('.ts')) files.push(`src/pages/${file}`);
    }
    files.push('src/data/users.ts');
  } else {
    files.push('src/api/BookingClient.ts', 'src/data/booking.ts');
  }
  return files.map((rel) => ({
    path: rel,
    content: readFileSync(resolve(ROOT, rel), 'utf8'),
  }));
}

function buildPrompts(caseText, target, contextFiles, outFile) {
  const relFromSpecToSrc = relative(dirname(outFile), resolve(ROOT, 'src')).replace(/\\/g, '/');
  const contextBlock = contextFiles
    .map((f) => `### ${f.path}\n\`\`\`ts\n${f.content.trim()}\n\`\`\``)
    .join('\n\n');

  const systemPrompt = [
    'You are a Senior QA Automation Engineer generating a single Playwright TypeScript test file.',
    'Follow every rule in CLAUDE.md and reuse the existing fixtures, page objects, data builders, and API client shown below.',
    `Import \`test\` and \`expect\` from \`${relFromSpecToSrc}/fixtures\`.`,
    'Output ONLY raw TypeScript code for the .spec.ts file — no markdown prose, no explanations.',
    '',
    contextBlock,
  ].join('\n');

  const userPrompt = [
    `Target project: ${target}`,
    `Output file: ${relative(ROOT, outFile).replace(/\\/g, '/')}`,
    '',
    'Generate a clean, self-contained Playwright test implementing this test case:',
    '',
    caseText.trim(),
  ].join('\n');

  return { systemPrompt, userPrompt };
}

// Models sometimes wrap the file in a fence or add a sentence around it.
function extractCode(raw) {
  const match = raw.match(/```(?:ts|typescript)?[ \t]*\r?\n([\s\S]*?)\r?\n```/i);
  return (match ? match[1] : raw).trim() + '\n';
}

async function callLlm(provider, model, messages, systemPrompt) {
  if (provider === 'anthropic') {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: model || 'claude-sonnet-5-5',
        max_tokens: 4096,
        system: systemPrompt,
        messages,
      }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
    const data = await res.json();
    return data.content?.map((c) => c.text ?? '').join('') ?? '';
  }

  if (provider === 'claude-cli') {
    const prompt = [systemPrompt, ...messages.map((m) => `[${m.role.toUpperCase()}]\n${m.content}`)].join('\n\n');
    const cliArgs = ['-p', ...(model ? ['--model', model] : [])];
    // Prompt goes through stdin: on Windows cmd.exe caps the command line at ~8 KB and breaks on newlines.
    const result = spawnSync('claude', cliArgs, {
      input: prompt,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      shell: process.platform === 'win32',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`claude-cli exited with ${result.status}: ${result.stderr || result.stdout}`);
    }
    return result.stdout;
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

function runCheck(cmd, cmdArgs) {
  try {
    const out = execFileSync(cmd, cmdArgs, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });
    return { ok: true, output: out };
  } catch (err) {
    const stdout = err.stdout?.toString() ?? '';
    const stderr = err.stderr?.toString() ?? '';
    return { ok: false, output: `${stdout}\n${stderr}`.trim() };
  }
}

function verifySpec(outFile, target) {
  const tsc = runCheck('npx', ['tsc', '--noEmit']);
  if (!tsc.ok) return { stage: 'typecheck', ...tsc };

  const relSpec = relative(ROOT, outFile).replace(/\\/g, '/');
  const pw = runCheck('npx', ['playwright', 'test', relSpec, `--project=${target}`, '--reporter=list']);
  return { stage: 'playwright', ...pw };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const casePath = resolve(process.cwd(), args.caseFile);
  if (!existsSync(casePath)) {
    throw new Error(`Case file not found: ${casePath}`);
  }

  const outFile = args.out ? resolve(process.cwd(), args.out) : defaultOutPath(casePath, args.target);
  const caseText = readFileSync(casePath, 'utf8');
  const contextFiles = loadContextFiles(args.target);
  const { systemPrompt, userPrompt } = buildPrompts(caseText, args.target, contextFiles, outFile);

  if (args.dryRun) {
    console.log(`=== DRY RUN ===`);
    console.log(`Target: ${args.target}`);
    console.log(`Output: ${relative(ROOT, outFile).replace(/\\/g, '/')}`);
    console.log(`Context files: ${contextFiles.map((f) => f.path).join(', ')}`);
    console.log('\n--- SYSTEM PROMPT ---\n' + systemPrompt);
    console.log('\n--- USER PROMPT ---\n' + userPrompt);
    return;
  }

  const provider = detectProvider(args.provider);
  const messages = [{ role: 'user', content: userPrompt }];
  const runDir = resolve(ROOT, 'bonus', 'runs', basename(casePath, extname(casePath)));
  mkdirSync(runDir, { recursive: true });
  const saveAttempt = (n, code, log) => {
    writeFileSync(join(runDir, `attempt-${n}.spec.ts.txt`), code, 'utf8');
    writeFileSync(join(runDir, `attempt-${n}.log`), log, 'utf8');
  };

  for (let attempt = 0; attempt <= args.retries; attempt++) {
    console.log(`[generate] Attempt ${attempt + 1}/${args.retries + 1} via ${provider}...`);
    const raw = await callLlm(provider, args.model, messages, systemPrompt);
    const code = extractCode(raw);

    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, code, 'utf8');
    console.log(`[generate] Wrote ${relative(ROOT, outFile).replace(/\\/g, '/')}`);

    if (!args.verify) {
      saveAttempt(attempt + 1, code, `provider: ${provider}\nverification skipped\n`);
      return;
    }

    const check = verifySpec(outFile, args.target);
    saveAttempt(
      attempt + 1,
      code,
      `provider: ${provider}\nresult: ${check.ok ? 'PASSED' : `FAILED at ${check.stage}`}\n\n${check.output}\n`,
    );
    if (check.ok) {
      console.log(`[verify] PASSED (${check.stage})\n${check.output}`);
      return;
    }

    console.error(`[verify] FAILED at ${check.stage}:\n${check.output}`);
    if (attempt === args.retries) {
      process.exitCode = 1;
      return;
    }

    messages.push(
      { role: 'assistant', content: code },
      {
        role: 'user',
        content: `Verification failed during ${check.stage}. Fix the spec and output ONLY the full updated TypeScript file.\n\nError:\n${check.output}`,
      },
    );
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
