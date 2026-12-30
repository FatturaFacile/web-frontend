import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const shards = Number.parseInt(process.env.VITEST_SHARDS ?? '4', 10);
const subShards = Math.max(1, Number.parseInt(process.env.VITEST_SUB_SHARDS ?? '4', 10));
const maxWorkers = process.env.VITEST_MAX_WORKERS ?? '1';
// Heap of the Vitest main process (it holds the Vite/Angular transform graph); workers take theirs from NODE_OPTIONS
const mainHeapMb = process.env.VITEST_MAIN_HEAP_MB ?? '4096';
// CI runs one shard per matrix job (--shard-only=N) and a final job that only merges the reports (--merge-only):
// with no flag the script runs every shard in sequence and merges them, as before.
const args = process.argv.slice(2);
const mergeOnly = args.includes('--merge-only');
const shardOnlyArg = args.find((arg) => arg.startsWith('--shard-only='));
const shardOnly = shardOnlyArg ? Number.parseInt(shardOnlyArg.split('=')[1], 10) : null;
const shardsToRun = mergeOnly
  ? []
  : shardOnly !== null
    ? [shardOnly]
    : Array.from({ length: shards }, (_, idx) => idx + 1);
const thresholds = {
  lines: 90,
  functions: 90,
  branches: 90,
  statements: 90,
};

const coverageRoot = resolve('coverage');
// In GitHub Actions every failure is also published as an annotation: annotations are readable without signing in
const inCi = process.env.GITHUB_ACTIONS === 'true';
const failures = [];
const vitestEntry = resolve('node_modules/vitest/vitest.mjs');

for (const i of shardsToRun) {
  const shardDir = resolve(coverageRoot, `shard-${i}`);
  rmSync(shardDir, { recursive: true, force: true });
}

const existingNodeOptions = process.env.NODE_OPTIONS ?? '';
const nodeOptions = existingNodeOptions.includes('--max-old-space-size')
  ? existingNodeOptions
  : `${existingNodeOptions} --max-old-space-size=4096`.trim();

// The Angular plugin compiles its whole program before the first test, and the whole application no longer fits in
// memory: each batch compiles only its own specs and what they import. Vitest's --shard does not tell which files a
// batch holds before that compilation, so the split is made here.
const batchTsconfig = 'tsconfig.vitest-batch.json';
const rootFoldersWithoutSpecs = new Set(['coverage', 'dist', 'e2e', 'tests']);

function findSpecs(folder = '') {
  return readdirSync(folder || '.', { withFileTypes: true }).flatMap((entry) => {
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      const skipped =
        entry.name === 'node_modules' ||
        entry.name.startsWith('.') ||
        (!folder && rootFoldersWithoutSpecs.has(entry.name));
      return skipped ? [] : findSpecs(path);
    }
    return /\.(spec|test)\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

const specs = mergeOnly ? [] : findSpecs().sort();

function mergeCoverageReports(reportPaths) {
  const merged = {};
  for (const reportPath of reportPaths) {
    if (!existsSync(reportPath)) {
      console.error(`Missing coverage report: ${reportPath}`);
      process.exit(1);
    }

    const data = JSON.parse(readFileSync(reportPath, 'utf8'));
    for (const [filePath, cov] of Object.entries(data)) {
      if (!merged[filePath]) {
        merged[filePath] = structuredClone(cov);
        continue;
      }

      const target = merged[filePath];
      for (const [k, count] of Object.entries(cov.s ?? {})) {
        target.s[k] = (target.s[k] ?? 0) + count;
      }
      for (const [k, count] of Object.entries(cov.f ?? {})) {
        target.f[k] = (target.f[k] ?? 0) + count;
      }
      for (const [k, arr] of Object.entries(cov.b ?? {})) {
        const existing = target.b[k] ?? arr.map(() => 0);
        target.b[k] = existing.map((v, idx) => v + (arr[idx] ?? 0));
      }
    }
  }
  return merged;
}

function collectFailures(resultsFile, label, output) {
  if (!existsSync(resultsFile)) {
    // Vitest stopped before reporting (configuration, start-up or crash): its last words are the only clue
    const reason = output.trim().split('\n').slice(-15).join('\n').slice(-1500);
    // One start-up error repeats in every batch: report it once
    if (!failures.some((failure) => failure.endsWith(reason))) {
      failures.push(`${label}: Vitest ended without a result file\n${reason}`);
    }
    return;
  }

  const report = JSON.parse(readFileSync(resultsFile, 'utf8'));
  const found = failures.length;
  for (const suite of report.testResults ?? []) {
    const file = relative(process.cwd(), suite.name).replaceAll('\\', '/');
    const failed = (suite.assertionResults ?? []).filter((test) => test.status === 'failed');
    for (const test of failed) {
      failures.push(`${file} > ${test.fullName}: ${firstLines(test.failureMessages?.[0])}`);
    }
    // A suite can fail without a failing test: import or compile errors, failing hooks
    if (suite.status === 'failed' && failed.length === 0) {
      failures.push(`${file}: ${firstLines(suite.message)}`);
    }
  }
  if (failures.length === found) {
    // An unhandled error or a crash is only told in the output: quote it from where Vitest announces it
    const announced = output.search(/Unhandled (Errors?|Rejection)|Uncaught Exception|Fatal process|heap out of memory/);
    const reason =
      announced < 0
        ? output.trim().split('\n').slice(-15).join('\n').slice(-1200)
        : output.slice(announced, announced + 1200);
    failures.push(`${label}: failed outside the tests\n${reason}`);
  }
}

function firstLines(message) {
  const text = (message ?? '').replace(/\u001b\[[0-9;]*m/g, '');
  return text.split('\n').slice(0, 4).join(' ').slice(0, 500);
}

// GitHub keeps 10 error annotations per step and cuts long messages: group the failures in a few large ones
function annotateFailures() {
  const chunks = [''];
  for (const failure of failures) {
    if (chunks.at(-1).length + failure.length > 3500) {
      chunks.push('');
    }
    chunks[chunks.length - 1] += `${failure}\n`;
  }
  chunks.slice(0, 10).forEach((chunk, index) => {
    const message = chunk.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.log(
      `::error title=Failed tests ${index + 1}/${chunks.length} (${failures.length} failures)::${message}`,
    );
  });
}

function runVitestShard(virtualShard, totalVirtualShards, reportsDir, label) {
  const resultsFile = resolve(coverageRoot, `results-${virtualShard}.json`);
  const files = specs.filter((_, index) => index % totalVirtualShards === virtualShard - 1);
  if (files.length === 0) {
    return false;
  }
  writeFileSync(
    batchTsconfig,
    JSON.stringify({
      extends: './tsconfig.spec.json',
      include: [
        'src/**/*.d.ts',
        'src/test-setup.ts',
        ...files.filter((file) => file.endsWith('.ts')),
      ],
    }),
  );
  const result = spawnSync(
    process.execPath,
    [
      `--max-old-space-size=${mainHeapMb}`,
      vitestEntry,
      'run',
      ...files,
      `--maxWorkers=${maxWorkers}`,
      '--coverage',
      '--coverage.reporter=json',
      `--coverage.reportsDirectory=${reportsDir}`,
      '--coverage.thresholds.lines=0',
      '--coverage.thresholds.functions=0',
      '--coverage.thresholds.branches=0',
      '--coverage.thresholds.statements=0',
      ...(inCi
        ? ['--reporter=default', '--reporter=json', `--outputFile.json=${resultsFile}`]
        : []),
    ],
    {
      // In CI the output is captured as well, to quote it when Vitest dies without a report
      stdio: inCi ? 'pipe' : 'inherit',
      encoding: 'utf8',
      maxBuffer: 512 * 1024 * 1024,
      env: {
        ...process.env,
        NODE_OPTIONS: nodeOptions,
        VITEST_TSCONFIG: batchTsconfig,
      },
    },
  );

  if (inCi) {
    process.stdout.write(result.stdout ?? '');
    process.stderr.write(result.stderr ?? '');
  }

  if (result.error) {
    console.error(`Failed to spawn ${label}:`, result.error);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`Vitest ${label} failed with exit code ${result.status ?? 1}.`);
    if (!inCi) {
      process.exit(result.status ?? 1);
    }
    // In CI keep running the other batches, so one run reports every failure
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.replace(
      /\u001b\[[0-9;]*m/g,
      '',
    );
    collectFailures(resultsFile, label, output);
    return false;
  }
  return true;
}

for (const i of shardsToRun) {
  const shardDir = `coverage/shard-${i}`;
  if (subShards === 1) {
    console.log(`\n=== Running Vitest shard ${i}/${shards} (maxWorkers=${maxWorkers}) ===`);
    runVitestShard(i, shards, shardDir, `shard ${i}/${shards}`);
    continue;
  }

  const totalVirtualShards = shards * subShards;
  const subReportPaths = [];
  for (let sub = 1; sub <= subShards; sub += 1) {
    const virtualShard = (i - 1) * subShards + sub;
    const subDir = `${shardDir}/sub-${sub}`;
    console.log(
      `\n=== Running Vitest shard ${i}/${shards} batch ${sub}/${subShards} (virtual ${virtualShard}/${totalVirtualShards}, maxWorkers=${maxWorkers}) ===`,
    );
    const passed = runVitestShard(
      virtualShard,
      totalVirtualShards,
      subDir,
      `shard ${i}/${shards} batch ${sub}/${subShards}`,
    );
    if (passed) {
      subReportPaths.push(resolve(subDir, 'coverage-final.json'));
    }
  }

  const shardMerged = mergeCoverageReports(subReportPaths);
  mkdirSync(resolve(shardDir), { recursive: true });
  writeFileSync(resolve(shardDir, 'coverage-final.json'), JSON.stringify(shardMerged), 'utf8');
  for (let sub = 1; sub <= subShards; sub += 1) {
    rmSync(resolve(shardDir, `sub-${sub}`), { recursive: true, force: true });
  }
}

rmSync(batchTsconfig, { force: true });

if (failures.length > 0) {
  annotateFailures();
  process.exit(1);
}

if (shardOnly !== null) {
  console.log(
    `\nShard ${shardOnly}/${shards} done: coverage report in coverage/shard-${shardOnly}.`,
  );
  process.exit(0);
}

const shardReportPaths = Array.from({ length: shards }, (_, idx) =>
  resolve(coverageRoot, `shard-${idx + 1}`, 'coverage-final.json'),
);
const merged = mergeCoverageReports(shardReportPaths);

mkdirSync(coverageRoot, { recursive: true });
writeFileSync(resolve(coverageRoot, 'coverage-final.json'), JSON.stringify(merged), 'utf8');

let statementsTotal = 0;
let statementsCovered = 0;
let functionsTotal = 0;
let functionsCovered = 0;
let branchesTotal = 0;
let branchesCovered = 0;
let linesTotal = 0;
let linesCovered = 0;

for (const cov of Object.values(merged)) {
  const lineHits = {};
  for (const [k, count] of Object.entries(cov.s ?? {})) {
    statementsTotal += 1;
    if (count > 0) {
      statementsCovered += 1;
    }
    const loc = cov.statementMap?.[k];
    if (loc?.start?.line != null) {
      lineHits[loc.start.line] = (lineHits[loc.start.line] ?? 0) + count;
    }
  }
  for (const hits of Object.values(lineHits)) {
    linesTotal += 1;
    if (hits > 0) {
      linesCovered += 1;
    }
  }
  for (const count of Object.values(cov.f ?? {})) {
    functionsTotal += 1;
    if (count > 0) {
      functionsCovered += 1;
    }
  }
  for (const arr of Object.values(cov.b ?? {})) {
    for (const count of arr) {
      branchesTotal += 1;
      if (count > 0) {
        branchesCovered += 1;
      }
    }
  }
}

const pct = (covered, total) => (total === 0 ? 100 : (covered / total) * 100);
const summary = {
  statements: pct(statementsCovered, statementsTotal),
  branches: pct(branchesCovered, branchesTotal),
  functions: pct(functionsCovered, functionsTotal),
  lines: pct(linesCovered, linesTotal),
};

console.log('\n=== Merged Vitest Coverage Summary ===');
console.log(`Files:      ${Object.keys(merged).length}`);
console.log(
  `Statements: ${statementsCovered}/${statementsTotal} (${summary.statements.toFixed(2)}%, min ${thresholds.statements}%)`,
);
console.log(
  `Branches:   ${branchesCovered}/${branchesTotal} (${summary.branches.toFixed(2)}%, min ${thresholds.branches}%)`,
);
console.log(
  `Functions:  ${functionsCovered}/${functionsTotal} (${summary.functions.toFixed(2)}%, min ${thresholds.functions}%)`,
);
console.log(
  `Lines:      ${linesCovered}/${linesTotal} (${summary.lines.toFixed(2)}%, min ${thresholds.lines}%)`,
);

const belowThreshold = Object.entries(thresholds).filter(([metric, min]) => summary[metric] < min);
if (belowThreshold.length > 0) {
  for (const [metric, min] of belowThreshold) {
    console.error(
      `ERROR: Coverage for ${metric} (${summary[metric].toFixed(2)}%) does not meet global threshold (${min}%)`,
    );
  }
  process.exit(1);
}

console.log('\nAll coverage thresholds satisfied.');
