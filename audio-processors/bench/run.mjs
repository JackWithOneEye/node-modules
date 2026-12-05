#!/usr/bin/env bun
import { createHash } from 'crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import * as esbuild from 'esbuild';
import { chromium } from 'playwright-core';
import { evaluatePair, summarize } from './stats.mjs';

const BENCH_DIR = dirname(fileURLToPath(import.meta.url));
const PKG_DIR = resolve(BENCH_DIR, '..');
const REPO_ROOT = resolve(PKG_DIR, '..');

function parseArgs(argv) {
  const opts = {
    bundle: null,
    compare: null,
    baseRef: null,
    only: null,
    runs: 5,
    warmup: 1,
    confirmRuns: 9,
    confirmWarmup: 2,
    threshold: 5,
    out: null,
    markdown: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else if (arg === '--bundle') {
      opts.bundle = argv[++i];
    } else if (arg === '--compare') {
      opts.compare = argv[++i];
    } else if (arg === '--base-ref') {
      opts.baseRef = argv[++i];
    } else if (arg === '--only') {
      opts.only = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--runs') {
      opts.runs = Number(argv[++i]);
    } else if (arg === '--warmup') {
      opts.warmup = Number(argv[++i]);
    } else if (arg === '--confirm-runs') {
      opts.confirmRuns = Number(argv[++i]);
    } else if (arg === '--confirm-warmup') {
      opts.confirmWarmup = Number(argv[++i]);
    } else if (arg === '--threshold') {
      opts.threshold = Number(argv[++i]);
    } else if (arg === '--out') {
      opts.out = argv[++i];
    } else if (arg === '--markdown') {
      opts.markdown = argv[++i];
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (opts.compare && opts.baseRef) {
    throw new Error('Use either --compare or --base-ref, not both.');
  }
  return opts;
}

function printUsage() {
  console.log(`Usage: bun run bench [options]

Options:
  --bundle <path>         Path to built audio-processors.js (default: AUDIO_PROCESSORS_OUTPUT_FILE from ../.env)
  --compare <base-path>   Interleaved A/B regression check against an existing base bundle
  --base-ref <git-ref>    Build <git-ref> in a temporary worktree and run interleaved A/B check against HEAD/working tree
  --only <id1,id2,...>    Comma-separated list of processor IDs to run
  --runs <n>              Measured rounds per scenario (default: 5)
  --warmup <n>            Warmup rounds per scenario (default: 1)
  --confirm-runs <n>      Confirmation rounds when a scenario exceeds --threshold (default: 9)
  --confirm-warmup <n>    Confirmation warmup rounds (default: 2)
  --threshold <pct>       Regression failure threshold in percent (default: 5)
  --out <path>            Write JSON report to path
  --markdown <path>       Write Markdown summary table to path
`);
}

function resolveDefaultBundlePath() {
  if (process.env.AUDIO_PROCESSORS_OUTPUT_FILE) {
    return resolve(PKG_DIR, process.env.AUDIO_PROCESSORS_OUTPUT_FILE);
  }
  const envPath = join(REPO_ROOT, '.env');
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, 'utf8');
    const match = content.match(/^AUDIO_PROCESSORS_OUTPUT_FILE\s*=\s*(.+)$/m);
    if (match) {
      const raw = match[1].trim().replace(/^["']|["']$/g, '').replace(/^~\//, `${homedir()}/`);
      return resolve(REPO_ROOT, raw);
    }
  }
  throw new Error('Could not determine bundle path. Pass --bundle or set AUDIO_PROCESSORS_OUTPUT_FILE in .env');
}

function findChromeExecutable() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const found = Bun.which(bin);
    if (found) {
      return found;
    }
  }
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (existsSync(macChrome)) {
    return macChrome;
  }
  const agentBrowsersDir = join(homedir(), '.agent-browser', 'browsers');
  if (existsSync(agentBrowsersDir)) {
    for (const entry of readdirSync(agentBrowsersDir)) {
      const candidate = join(agentBrowsersDir, entry, 'chrome');
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

function runSync(cmd, cwd, env) {
  const res = Bun.spawnSync(cmd, {
    cwd,
    env: env ? { ...process.env, ...env } : process.env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (res.exitCode !== 0) {
    const stdout = new TextDecoder().decode(res.stdout);
    const stderr = new TextDecoder().decode(res.stderr);
    throw new Error(`Command failed (${res.exitCode}): ${cmd.join(' ')}\n${stdout}\n${stderr}`);
  }
  return new TextDecoder().decode(res.stdout).trim();
}

async function buildBaseRefBundle(baseRef) {
  const resolvedSha = runSync(['git', 'rev-parse', '--short', baseRef], REPO_ROOT);
  const workDir = mkdtempSync(join(tmpdir(), 'audio-bench-base-'));
  const worktreeDir = join(workDir, 'wt');
  const outFile = join(workDir, 'base-audio-processors.js');

  console.log(`Preparing base bundle from git ref ${baseRef} (${resolvedSha})...`);
  runSync(['git', 'worktree', 'add', '--detach', '--quiet', worktreeDir, baseRef], REPO_ROOT);

  const basePkgDir = join(worktreeDir, 'audio-processors');
  try {
    // Reuse node_modules from current checkout so esbuild can resolve JS polyfills.
    symlinkSync(join(PKG_DIR, 'node_modules'), join(basePkgDir, 'node_modules'));

    // Only rebuild Rust WASM if Rust sources/Cargo manifests differ between baseRef and working tree.
    const rustDiff = Bun.spawnSync(
      ['git', 'diff', '--quiet', baseRef, '--', 'audio-processors/wasm', 'audio-processors/wasm_utils', 'audio-processors/Cargo.toml', 'audio-processors/Cargo.lock'],
      { cwd: REPO_ROOT },
    );
    const rustChanged = rustDiff.exitCode !== 0;

    if (!rustChanged && existsSync(join(PKG_DIR, 'pkg'))) {
      console.log('  Rust WASM unchanged vs base ref; reusing compiled pkg/ for fast bundle.');
      symlinkSync(join(PKG_DIR, 'pkg'), join(basePkgDir, 'pkg'));
    } else {
      console.log('  Rust WASM changed vs base ref; running wasm-pack build for base ref...');
      runSync(
        ['wasm-pack', 'build', '--target=web', '--out-dir', '../pkg'],
        join(basePkgDir, 'wasm'),
        { CARGO_TARGET_DIR: join(PKG_DIR, 'target') },
      );
    }

    await esbuild.build({
      entryPoints: [join(basePkgDir, 'index.js')],
      bundle: true,
      platform: 'browser',
      loader: { '.wasm': 'binary' },
      outfile: outFile,
      format: 'esm',
    });

    return {
      path: outFile,
      label: `${baseRef} (${resolvedSha})`,
      cleanup() {
        try {
          Bun.spawnSync(['git', 'worktree', 'remove', '--force', worktreeDir], { cwd: REPO_ROOT });
        } catch {}
        rmSync(workDir, { recursive: true, force: true });
      },
    };
  } catch (err) {
    try {
      Bun.spawnSync(['git', 'worktree', 'remove', '--force', worktreeDir], { cwd: REPO_ROOT });
    } catch {}
    rmSync(workDir, { recursive: true, force: true });
    throw err;
  }
}

function bundleMeta(filePath) {
  const buf = readFileSync(filePath);
  const sha = createHash('sha256').update(buf).digest('hex').slice(0, 12);
  return { path: filePath, sha, bytes: buf.byteLength, buf };
}

function checkProcessorCoverage(scenarios) {
  const procFiles = readdirSync(join(PKG_DIR, 'processors'))
    .filter((f) => f.endsWith('.js') && f !== 'memory.js')
    .map((f) => f.slice(0, -3))
    .sort();
  const covered = new Set(scenarios.map((s) => s.processor).filter(Boolean));
  const missing = procFiles.filter((name) => !covered.has(name));
  if (missing.length > 0) {
    throw new Error(`Missing benchmark scenario(s) for processor(s): ${missing.join(', ')}. Add them to audio-processors/bench/scenarios.js.`);
  }
}

function checkCorrectness(spec, run) {
  const failures = [];
  if (run.errors && run.errors.length > 0) {
    failures.push(`processorerror: ${run.errors[0]}`);
  }
  if (run.nonFinite > 0) {
    failures.push(`${run.nonFinite} non-finite sample(s)`);
  }
  if (!Number.isFinite(run.rms) || run.rms < 1e-6) {
    failures.push(`silent output (rms=${run.rms})`);
  }
  if (spec.maxMessagesPerInstance != null && run.meta) {
    if (run.meta.messagesPerInstance > spec.maxMessagesPerInstance) {
      failures.push(`excessive port messages (${run.meta.messagesPerInstance}/inst > ${spec.maxMessagesPerInstance})`);
    }
  }
  return failures;
}

function formatMarkdownSingle(report) {
  const lines = [
    `## Audio Processors Benchmark`,
    '',
    `Bundle: \`${report.head.sha}\` (${(report.head.bytes / 1024).toFixed(1)} KB) · ${report.sampleRate / 1000} kHz · ${report.runs} runs (+${report.warmup} warmup)`,
    '',
    '| Processor | Median | Min | IQR | CPU / inst | RMS | Status |',
    '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const r of report.scenarios) {
    const cpu = r.cpuPercent != null ? `${r.cpuPercent.toFixed(2)}%` : '—';
    const status = r.failures.length === 0 ? 'PASS' : `FAIL (${r.failures.join('; ')})`;
    lines.push(`| \`${r.id}\` | ${r.stats.median} ms | ${r.stats.min} ms | ${r.stats.iqr} ms | ${cpu} | ${r.rms.toFixed(4)} | ${status} |`);
  }
  return `${lines.join('\n')}\n`;
}

function formatMarkdownCompare(report) {
  const lines = [
    `## Audio Processors Performance Regression Check`,
    '',
    `- **Base**: ${report.base.label} — \`${report.base.sha}\` (${(report.base.bytes / 1024).toFixed(1)} KB)`,
    `- **Head**: \`${report.head.sha}\` (${(report.head.bytes / 1024).toFixed(1)} KB, ${report.head.bytes - report.base.bytes >= 0 ? '+' : ''}${((report.head.bytes - report.base.bytes) / 1024).toFixed(1)} KB)`,
    `- **Gate**: fail if paired median slowdown > **+${report.threshold}%** with Wilcoxon p < 0.05 (confirmed over ${report.confirmRuns} interleaved rounds)`,
    '',
    '| Processor | Base med | Head med | Paired Δ | Min Δ | Slower | p-value | Audio | Status |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |',
  ];
  for (const r of report.scenarios) {
    const dSign = r.comparison.pairedDeltaPct >= 0 ? '+' : '';
    const mSign = r.comparison.minDeltaPct >= 0 ? '+' : '';
    const audio = !r.deterministic ? 'random' : r.hashMatch ? 'exact' : 'changed';
    const status = r.failures.length > 0
      ? `FAIL (${r.failures.join('; ')})`
      : r.comparison.isRegression
        ? `REGRESSION${r.confirmed ? ' (confirmed)' : ''}`
        : r.confirmed
          ? 'PASS (confirmed)'
          : 'PASS';
    lines.push(
      `| \`${r.id}\` | ${r.comparison.base.median} ms | ${r.comparison.head.median} ms | ${dSign}${r.comparison.pairedDeltaPct.toFixed(1)}% | ${mSign}${r.comparison.minDeltaPct.toFixed(1)}% | ${r.comparison.slowerRounds}/${r.comparison.runs} | ${r.comparison.pValue.toFixed(3)} | ${audio} | ${status} |`,
    );
  }
  return `${lines.join('\n')}\n`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const headPath = opts.bundle ? resolve(opts.bundle) : resolveDefaultBundlePath();
  if (!existsSync(headPath)) {
    throw new Error(`Head bundle not found at ${headPath}. Run \`bun run build\` first.`);
  }
  const head = bundleMeta(headPath);

  let base = null;
  let cleanupBase = null;
  if (opts.compare) {
    const basePath = resolve(opts.compare);
    if (!existsSync(basePath)) {
      throw new Error(`Base bundle not found at ${basePath}`);
    }
    base = { ...bundleMeta(basePath), label: basePath };
  } else if (opts.baseRef) {
    const built = await buildBaseRefBundle(opts.baseRef);
    cleanupBase = built.cleanup;
    base = { ...bundleMeta(built.path), label: built.label };
  }

  const harnessHtml = readFileSync(join(BENCH_DIR, 'harness.html'), 'utf8');
  const scenariosJs = readFileSync(join(BENCH_DIR, 'scenarios.js'), 'utf8');

  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === '/' || pathname === '/harness.html') {
        return new Response(harnessHtml, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (pathname === '/scenarios.js') {
        return new Response(scenariosJs, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (pathname === '/bundle/head.js') {
        return new Response(head.buf, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (pathname === '/bundle/base.js' && base) {
        return new Response(base.buf, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      return new Response('not found', { status: 404 });
    },
  });

  const executablePath = findChromeExecutable();
  let browser = null;

  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: [
        '--autoplay-policy=no-user-gesture-required',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
    });
    const page = await browser.newPage();
    page.on('pageerror', (err) => console.error('[browser pageerror]', err));

    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: 'load' });
    const allScenarios = await page.evaluate(() => window.__bench.listScenarios());
    const sampleRate = await page.evaluate(() => window.__bench.sampleRate);

    checkProcessorCoverage(allScenarios);

    const processorScenarios = allScenarios.filter((s) => s.processor !== null);
    let selected = processorScenarios;
    if (opts.only) {
      const wanted = new Set(opts.only);
      selected = processorScenarios.filter((s) => wanted.has(s.id));
      const unknown = opts.only.filter((id) => !allScenarios.some((s) => s.id === id));
      if (unknown.length > 0) {
        throw new Error(`Unknown scenario(s): ${unknown.join(', ')}`);
      }
    }

    const headUrl = `http://127.0.0.1:${server.port}/bundle/head.js`;
    const baseUrl = `http://127.0.0.1:${server.port}/bundle/base.js`;

    let report;
    let failed = false;

    if (!base) {
      // Single-bundle mode: measure baseline + each selected processor.
      const baseSpec = allScenarios.find((s) => s.id === 'baseline');
      const baseRun = await page.evaluate(
        ([id, url, w, r]) => window.__bench.runSingle(id, url, w, r),
        [baseSpec.id, headUrl, opts.warmup, opts.runs],
      );
      const baseStats = summarize(baseRun.times);
      const basePerInstSec = baseStats.median / baseSpec.instances / baseSpec.seconds;

      console.log(`Bundle: ${head.sha} (${(head.bytes / 1024).toFixed(1)} KB) · ${sampleRate / 1000} kHz · ${opts.runs} runs (+${opts.warmup} warmup)`);
      console.log(`Baseline (GainNode): median=${baseStats.median}ms min=${baseStats.min}ms iqr=${baseStats.iqr}ms\n`);
      console.log(
        'Processor'.padEnd(22) +
          'Median'.padStart(9) +
          'Min'.padStart(9) +
          'IQR'.padStart(8) +
          'CPU/inst'.padStart(10) +
          'RMS'.padStart(10) +
          '  Status',
      );

      const results = [];
      for (const spec of selected) {
        const res = await page.evaluate(
          ([id, url, w, r]) => window.__bench.runSingle(id, url, w, r),
          [spec.id, headUrl, opts.warmup, opts.runs],
        );
        const failures = checkCorrectness(spec, res);
        if (failures.length > 0) {
          failed = true;
        }
        const st = res.times.length > 0 ? summarize(res.times) : { median: NaN, min: NaN, max: NaN, iqr: NaN };
        const expectedBaseMs = basePerInstSec * spec.instances * spec.seconds;
        const cpuPercent = Number(((st.median - expectedBaseMs) / spec.instances / spec.seconds / 10).toFixed(3));
        const status = failures.length === 0 ? 'PASS' : `FAIL (${failures.join('; ')})`;
        console.log(
          spec.id.padEnd(22) +
            `${st.median}ms`.padStart(9) +
            `${st.min}ms`.padStart(9) +
            `${st.iqr}ms`.padStart(8) +
            `${cpuPercent.toFixed(2)}%`.padStart(10) +
            `${res.rms.toFixed(4)}`.padStart(10) +
            `  ${status}`,
        );
        results.push({
          id: spec.id,
          instances: spec.instances,
          seconds: spec.seconds,
          stats: st,
          cpuPercent,
          rms: res.rms,
          hash: res.hash,
          meta: res.meta,
          failures,
        });
      }

      report = {
        mode: 'single',
        sampleRate,
        warmup: opts.warmup,
        runs: opts.runs,
        head: { sha: head.sha, bytes: head.bytes },
        baseline: baseStats,
        passed: !failed,
        scenarios: results,
      };
    } else {
      // Interleaved A/B comparison mode with two-stage confirmation pass.
      console.log(`Base: ${base.label} — ${base.sha} (${(base.bytes / 1024).toFixed(1)} KB)`);
      console.log(`Head: ${head.sha} (${(head.bytes / 1024).toFixed(1)} KB)`);
      console.log(`Gate: paired median > +${opts.threshold}% AND Wilcoxon p < 0.05 (${opts.runs} rounds; ${opts.confirmRuns} confirm rounds)\n`);
      console.log(
        'Processor'.padEnd(22) +
          'Base'.padStart(9) +
          'Head'.padStart(9) +
          'Paired Δ'.padStart(10) +
          'Min Δ'.padStart(9) +
          'Slower'.padStart(8) +
          'p-val'.padStart(8) +
          '  Audio   Status',
      );

      async function measureInterleaved(spec, warmup, runs) {
        const baseTimes = [];
        const headTimes = [];
        let lastBase = null;
        let lastHead = null;
        for (let r = 0; r < warmup + runs; r++) {
          const round = await page.evaluate(
            ([id, bUrl, hUrl, idx]) => window.__bench.runInterleavedRound(id, bUrl, hUrl, idx),
            [spec.id, baseUrl, headUrl, r],
          );
          lastBase = round.base;
          lastHead = round.head;
          if (round.head.errors.length > 0 || round.base.errors.length > 0) {
            break;
          }
          if (r >= warmup) {
            baseTimes.push(round.base.ms);
            headTimes.push(round.head.ms);
          }
        }
        return { baseTimes, headTimes, lastBase, lastHead };
      }

      const results = [];
      for (const spec of selected) {
        let m = await measureInterleaved(spec, opts.warmup, opts.runs);
        const failures = checkCorrectness(spec, m.lastHead);
        let cmp = m.baseTimes.length > 0 ? evaluatePair(m.baseTimes, m.headTimes, opts.threshold) : null;
        let confirmed = false;

        if (failures.length === 0 && cmp && cmp.isCandidate && opts.confirmRuns > opts.runs) {
          confirmed = true;
          m = await measureInterleaved(spec, opts.confirmWarmup, opts.confirmRuns);
          cmp = evaluatePair(m.baseTimes, m.headTimes, opts.threshold);
        }

        const isReg = Boolean(cmp && cmp.isRegression);
        if (failures.length > 0 || isReg) {
          failed = true;
        }
        const hashMatch = !spec.deterministic || Math.abs(m.lastHead.hash - m.lastBase.hash) < 1e-3;
        const audioLabel = !spec.deterministic ? 'random ' : hashMatch ? 'exact  ' : 'changed';
        const status = failures.length > 0
          ? `FAIL (${failures.join('; ')})`
          : isReg
            ? `REGRESSION${confirmed ? ' (confirmed)' : ''}`
            : confirmed
              ? 'PASS (confirmed)'
              : 'PASS';

        if (cmp) {
          const dSign = cmp.pairedDeltaPct >= 0 ? '+' : '';
          const mSign = cmp.minDeltaPct >= 0 ? '+' : '';
          console.log(
            spec.id.padEnd(22) +
              `${cmp.base.median}ms`.padStart(9) +
              `${cmp.head.median}ms`.padStart(9) +
              `${dSign}${cmp.pairedDeltaPct.toFixed(1)}%`.padStart(10) +
              `${mSign}${cmp.minDeltaPct.toFixed(1)}%`.padStart(9) +
              `${cmp.slowerRounds}/${cmp.runs}`.padStart(8) +
              `${cmp.pValue.toFixed(3)}`.padStart(8) +
              `  ${audioLabel} ${status}`,
          );
        } else {
          console.log(`${spec.id.padEnd(22)} ${status}`);
        }

        results.push({
          id: spec.id,
          instances: spec.instances,
          seconds: spec.seconds,
          deterministic: spec.deterministic,
          hashMatch,
          confirmed,
          comparison: cmp,
          headAudio: { rms: m.lastHead.rms, hash: m.lastHead.hash, meta: m.lastHead.meta },
          baseAudio: { rms: m.lastBase.rms, hash: m.lastBase.hash, meta: m.lastBase.meta },
          failures,
        });
      }

      report = {
        mode: 'compare',
        sampleRate,
        warmup: opts.warmup,
        runs: opts.runs,
        confirmWarmup: opts.confirmWarmup,
        confirmRuns: opts.confirmRuns,
        threshold: opts.threshold,
        base: { label: base.label, sha: base.sha, bytes: base.bytes },
        head: { sha: head.sha, bytes: head.bytes },
        passed: !failed,
        scenarios: results,
      };
    }

    if (opts.out) {
      const outPath = resolve(opts.out);
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
    }
    if (opts.markdown) {
      const mdPath = resolve(opts.markdown);
      mkdirSync(dirname(mdPath), { recursive: true });
      const md = report.mode === 'compare' ? formatMarkdownCompare(report) : formatMarkdownSingle(report);
      writeFileSync(mdPath, md);
    }

    if (failed) {
      console.error('\nBenchmark gate FAILED.');
      process.exitCode = 1;
    } else {
      console.log('\nBenchmark gate PASSED.');
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    server.stop(true);
    if (cleanupBase) {
      cleanupBase();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
