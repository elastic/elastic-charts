/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const { createRequire } = require('module');
const os = require('os');
const path = require('path');

const chartsDir = path.resolve(__dirname, '..');

const stylesheetExports = [
  '@elastic/charts/theme_light.css',
  '@elastic/charts/theme_dark.css',
  '@elastic/charts/theme_only_light.css',
  '@elastic/charts/theme_only_dark.css',
  '@elastic/charts/theme.scss',
  '@elastic/charts/dist/theme_light.css',
  '@elastic/charts/dist/theme_dark.css',
  '@elastic/charts/dist/theme_only_light.css',
  '@elastic/charts/dist/theme_only_dark.css',
  '@elastic/charts/dist/theme.scss',
  '@elastic/charts/dist/legacy/theme_light.css',
  '@elastic/charts/dist/legacy/theme_dark.css',
  '@elastic/charts/dist/legacy/theme_only_light.css',
  '@elastic/charts/dist/legacy/theme_only_dark.css',
];

function log(message) {
  // eslint-disable-next-line no-console
  console.log(message);
}

function fail(message) {
  throw new Error(message);
}

function assert(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function packCharts() {
  const output = execFileSync('npm', ['pack', '--json'], {
    cwd: chartsDir,
    encoding: 'utf8',
  });
  const [result] = JSON.parse(output);
  if (!result?.filename) {
    fail('npm pack did not return a filename');
  }
  return path.join(chartsDir, result.filename);
}

// The repo root may resolve a different major of the same package, or none at all.
// Resolve from the charts package so the smoke consumer gets the version a
// real install of the tarball would get.
function resolveInstalledPackageDir(fromDir, name) {
  const req = createRequire(path.join(fromDir, 'package.json'));
  let entry;
  try {
    entry = req.resolve(name);
  } catch (error) {
    fail(`Missing dependency ${name}: ${error instanceof Error ? error.message : error}`);
  }

  let dir = path.dirname(entry);
  while (dir !== path.dirname(dir)) {
    const pkgPath = path.join(dir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg.name === name) {
        return dir;
      }
    }
    dir = path.dirname(dir);
  }

  fail(`Could not find package directory for ${name} (resolved ${entry})`);
}

function symlinkDep(consumerNodeModules, name) {
  const src = resolveInstalledPackageDir(chartsDir, name);
  const dest = path.join(consumerNodeModules, name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!fs.existsSync(dest)) {
    fs.symlinkSync(src, dest);
  }
}

function setupConsumer(extractedPackage, tmp) {
  const consumer = path.join(tmp, 'consumer');
  const nodeModules = path.join(consumer, 'node_modules');
  const chartsDest = path.join(nodeModules, '@elastic', 'charts');

  fs.mkdirSync(path.dirname(chartsDest), { recursive: true });
  fs.cpSync(extractedPackage, chartsDest, { recursive: true });

  const pkg = JSON.parse(fs.readFileSync(path.join(chartsDest, 'package.json'), 'utf8'));
  const depNames = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {})];
  depNames.forEach((name) => {
    symlinkDep(nodeModules, name);
  });

  fs.writeFileSync(
    path.join(consumer, 'package.json'),
    `${JSON.stringify({ name: 'elastic-charts-smoke', private: true }, null, 2)}\n`,
  );

  return { consumer, chartsDest };
}

function writeProbe(consumer, filename, contents) {
  const probePath = path.join(consumer, filename);
  fs.writeFileSync(probePath, contents);
  return probePath;
}

function main() {
  const distCss = path.join(chartsDir, 'dist/theme_light.css');
  const distCjs = path.join(chartsDir, 'dist/cjs/index.js');
  const distEsm = path.join(chartsDir, 'dist/esm/index.mjs');
  if (!fs.existsSync(distCss) || !fs.existsSync(distCjs) || !fs.existsSync(distEsm)) {
    fail('Built package output is missing. Run `pnpm build` in packages/charts before `pnpm test:pack`.');
  }

  const tarballFlagIndex = process.argv.indexOf('--tarball');
  const packedHere = tarballFlagIndex === -1;
  const tarball = packedHere ? packCharts() : path.resolve(process.argv[tarballFlagIndex + 1]);
  if (!fs.existsSync(tarball)) {
    fail(`Tarball not found: ${tarball}`);
  }

  let extractRoot;
  let tmp;
  try {
    extractRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'elastic-charts-pack-'));
    execFileSync('tar', ['-xzf', tarball, '-C', extractRoot]);
    const extracted = path.join(extractRoot, 'package');
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elastic-charts-smoke-'));
    const { consumer, chartsDest } = setupConsumer(extracted, tmp);

    // Node gets one file for each entry: a file for each module costs it memory and load time
    const nodeBuild = fs
      .readdirSync(path.join(chartsDest, 'dist/node'), { recursive: true })
      .filter((file) => /\.m?js$/.test(file))
      .map((file) => file.replaceAll('\\', '/'))
      .sort();
    assert(
      nodeBuild.join(', ') === 'cjs/headless/index.js, cjs/index.js, esm/headless/index.mjs, esm/index.mjs',
      `The build for Node must be one file for each entry, got ${nodeBuild.join(', ')}`,
    );

    const requireFromConsumer = createRequire(path.join(consumer, 'package.json'));
    const resolvedEntry = requireFromConsumer.resolve('@elastic/charts');
    assert(
      resolvedEntry.replaceAll('\\', '/').endsWith('/dist/node/cjs/index.js'),
      `CJS resolve expected dist/node/cjs/index.js, got ${resolvedEntry}`,
    );
    const resolvedHeadless = requireFromConsumer.resolve('@elastic/charts/headless');
    assert(
      resolvedHeadless.replaceAll('\\', '/').endsWith('/dist/node/cjs/headless/index.js'),
      `CJS resolve expected dist/node/cjs/headless/index.js, got ${resolvedHeadless}`,
    );

    stylesheetExports.forEach((specifier) => {
      requireFromConsumer.resolve(specifier);
    });

    let srcPublished = true;
    try {
      requireFromConsumer.resolve('@elastic/charts/src/index.ts');
    } catch {
      srcPublished = false;
    }
    assert(!srcPublished, 'Packed package must not export ./src');

    const chartsCjs = requireFromConsumer('@elastic/charts');
    assert(chartsCjs.WeightFn?.exponential === 'exponential', 'WeightFn.exponential missing from CJS entry');
    assert(chartsCjs.MetricTrendShape?.Bars === 'bars', 'MetricTrendShape.Bars missing from CJS entry');
    assert(
      chartsCjs.HistogramModeAlignments?.Center === 'center',
      'HistogramModeAlignments.Center missing from CJS entry',
    );
    assert(typeof chartsCjs.percentValueGetter === 'function', 'percentValueGetter missing from CJS entry');
    const { renderChart: renderCjsChart } = requireFromConsumer('@elastic/charts/headless');
    assert(typeof renderCjsChart === 'function', 'renderChart missing from CJS headless entry');
    const { createElement } = requireFromConsumer('react');
    const cjsMarkup = renderCjsChart(
      createElement(
        chartsCjs.Chart,
        { id: 'pack-cjs', size: 200 },
        createElement(chartsCjs.BarSeries, {
          id: 'bars',
          xScaleType: chartsCjs.ScaleType.Ordinal,
          xAccessor: 'x',
          yAccessors: ['y'],
          data: [{ x: 'one', y: 1 }],
        }),
      ),
    );
    assert(cjsMarkup.includes('echSvgRenderer') && cjsMarkup.includes('<path'), 'CJS headless chart did not render');

    // Bundlers get the build with a file for each module, which Node reaches only by path
    const perFileCjs = requireFromConsumer(path.join(chartsDest, 'dist/cjs/index.js'));
    const perFileCjsHeadless = requireFromConsumer(path.join(chartsDest, 'dist/cjs/headless/index.js'));
    assert(perFileCjs.Chart !== chartsCjs.Chart, 'dist/cjs must not load the build for Node');
    const perFileCjsMarkup = perFileCjsHeadless.renderChart(
      createElement(
        perFileCjs.Chart,
        { id: 'pack-cjs', size: 200 },
        createElement(perFileCjs.BarSeries, {
          id: 'bars',
          xScaleType: perFileCjs.ScaleType.Ordinal,
          xAccessor: 'x',
          yAccessors: ['y'],
          data: [{ x: 'one', y: 1 }],
        }),
      ),
    );
    assert(perFileCjsMarkup === cjsMarkup, 'dist/cjs and the build for Node render the chart differently');

    writeProbe(
      consumer,
      'probe.mjs',
      `import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const resolved = require.resolve('@elastic/charts');
if (!resolved.replaceAll('\\\\', '/').endsWith('/dist/node/cjs/index.js')) {
  throw new Error(\`import.meta consumer resolved CJS unexpectedly: \${resolved}\`);
}

const esmEntry = await import.meta.resolve('@elastic/charts');
if (!esmEntry.replaceAll('\\\\', '/').endsWith('/dist/node/esm/index.mjs')) {
  throw new Error(\`ESM resolve expected dist/node/esm/index.mjs, got \${esmEntry}\`);
}
const esmHeadlessEntry = await import.meta.resolve('@elastic/charts/headless');
if (!esmHeadlessEntry.replaceAll('\\\\', '/').endsWith('/dist/node/esm/headless/index.mjs')) {
  throw new Error(\`ESM resolve expected dist/node/esm/headless/index.mjs, got \${esmHeadlessEntry}\`);
}

const charts = await import('@elastic/charts');
if (charts.WeightFn?.exponential !== 'exponential') throw new Error('WeightFn.exponential missing from ESM entry');
if (charts.MetricTrendShape?.Bars !== 'bars') throw new Error('MetricTrendShape.Bars missing from ESM entry');
if (charts.HistogramModeAlignments?.Center !== 'center') {
  throw new Error('HistogramModeAlignments.Center missing from ESM entry');
}
if (typeof charts.percentValueGetter !== 'function') throw new Error('percentValueGetter missing from ESM entry');
const { renderChart } = await import('@elastic/charts/headless');
if (typeof renderChart !== 'function') throw new Error('renderChart missing from ESM headless entry');
const { createElement } = await import('react');
const markup = renderChart(
  createElement(charts.Chart, { id: 'pack-esm', size: 200 },
    createElement(charts.BarSeries, {
      id: 'bars', xScaleType: charts.ScaleType.Ordinal, xAccessor: 'x', yAccessors: ['y'],
      data: [{ x: 'one', y: 1 }],
    }),
  ),
);
if (!markup.includes('echSvgRenderer') || !markup.includes('<path')) throw new Error('ESM headless chart did not render');

const chartsRoot = join(dirname(fileURLToPath(import.meta.url)), 'node_modules/@elastic/charts');
// Bundlers get the build with a file for each module, which Node reaches only by path
const perFile = await import(pathToFileURL(join(chartsRoot, 'dist/esm/index.mjs')).href);
const perFileHeadless = await import(pathToFileURL(join(chartsRoot, 'dist/esm/headless/index.mjs')).href);
if (perFile.Chart === charts.Chart) throw new Error('dist/esm must not load the build for Node');
const perFileMarkup = perFileHeadless.renderChart(
  createElement(perFile.Chart, { id: 'pack-esm', size: 200 },
    createElement(perFile.BarSeries, {
      id: 'bars', xScaleType: perFile.ScaleType.Ordinal, xAccessor: 'x', yAccessors: ['y'],
      data: [{ x: 'one', y: 1 }],
    }),
  ),
);
if (perFileMarkup !== markup) throw new Error('dist/esm and the build for Node render the chart differently');
const { WeightFn } = await import(
  pathToFileURL(join(chartsRoot, 'dist/esm/chart_types/wordcloud/layout/types/viewmodel_types.mjs')).href
);
const { MetricTrendShape } = await import(
  pathToFileURL(join(chartsRoot, 'dist/esm/chart_types/metric/specs/index.mjs')).href
);
if (WeightFn.exponential !== 'exponential') throw new Error('WeightFn.exponential missing from ESM build');
if (MetricTrendShape.Bars !== 'bars') throw new Error('MetricTrendShape.Bars missing from ESM build');

const wordcloudSpecs = await import(
  pathToFileURL(join(chartsRoot, 'dist/esm/chart_types/wordcloud/specs/index.mjs')).href
);
if (wordcloudSpecs.WeightFn !== WeightFn) throw new Error('WeightFn is not a value re-export from wordcloud specs');
`,
    );
    execFileSync(process.execPath, ['probe.mjs'], { cwd: consumer, stdio: 'inherit' });

    // A bundler that builds for Node sets the `module` condition next to `node`: it keeps the build with a file
    // for each module, of which it can leave out those that an application does not use
    // as JSON: a path may have a space in it
    const resolvedByBundler = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--conditions=module',
          '--input-type=module',
          '-e',
          `import { createRequire } from 'node:module';
         const resolved = [import.meta.resolve('@elastic/charts'), import.meta.resolve('@elastic/charts/headless')];
         const require = createRequire(import.meta.url);
         console.log(JSON.stringify([...resolved, require.resolve('@elastic/charts'), require.resolve('@elastic/charts/headless')]));`,
        ],
        { cwd: consumer, encoding: 'utf8' },
      ),
    ).map((file) => file.replaceAll('\\', '/').replace(/^.*\/@elastic\/charts\//, ''));
    assert(
      resolvedByBundler.join(' ') ===
        'dist/esm/index.mjs dist/esm/headless/index.mjs dist/cjs/index.js dist/cjs/headless/index.js',
      `With the module condition, imports and requires expected the builds with a file for each module, got ${resolvedByBundler.join(' ')}`,
    );

    const requireWeightFn = requireFromConsumer(
      path.join(
        consumer,
        'node_modules/@elastic/charts/dist/cjs/chart_types/wordcloud/layout/types/viewmodel_types.js',
      ),
    );
    const requireMetric = requireFromConsumer(
      path.join(consumer, 'node_modules/@elastic/charts/dist/cjs/chart_types/metric/specs/index.js'),
    );
    const requireWordcloudSpecs = requireFromConsumer(
      path.join(consumer, 'node_modules/@elastic/charts/dist/cjs/chart_types/wordcloud/specs/index.js'),
    );
    assert(requireWeightFn.WeightFn?.exponential === 'exponential', 'WeightFn.exponential missing from CJS build');
    assert(requireMetric.MetricTrendShape?.Bars === 'bars', 'MetricTrendShape.Bars missing from CJS build');
    assert(
      requireWordcloudSpecs.WeightFn === requireWeightFn.WeightFn,
      'WeightFn is not a value re-export from CJS wordcloud specs',
    );

    log('Packed package smoke test passed.');
  } finally {
    if (tmp) {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    if (extractRoot) {
      fs.rmSync(extractRoot, { recursive: true, force: true });
    }
    if (packedHere) {
      fs.rmSync(tarball, { force: true });
    }
  }
}

main();
