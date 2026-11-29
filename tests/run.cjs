/* Run browser suites in separate processes to isolate workers and WebAssembly. */
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const suites = fs.readdirSync(__dirname).filter(name => /^test_.*\.cjs$/.test(name)).sort();
if (!suites.length) throw Error('No browser test suites found.');

for (const suite of suites) {
  process.stdout.write(`\n${suite}\n`);
  const result = spawnSync(process.execPath, [path.join(__dirname, suite)], {
    cwd: root,
    stdio: 'inherit',
    timeout: 120000,
  });
  if (result.error) {
    console.error(`Failed to run ${suite}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`${suite} failed${result.signal ? ` with signal ${result.signal}` : ''}.`);
    process.exit(result.status || 1);
  }
}
console.log(`\n${suites.length} browser test suites passed.`);
