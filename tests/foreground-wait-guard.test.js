const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const HOOK = path.join(__dirname, '..', 'hooks', 'foreground-wait-guard.js');
const { reason } = require(HOOK);

const run = (tool_input, raw) => spawnSync(process.execPath, [HOOK],
  { input: raw ?? JSON.stringify({ tool_name: 'Bash', tool_input }), encoding: 'utf8' });

test('rejects long sleeps and polling loops', () => {
  for (const c of [
    'sleep 60', 'sleep 2m && tail log', 'cd /x; sleep 300; gh run view',
    'for i in 1 2; do sleep 90; done',
    'until curl -sf localhost:1; do sleep 2; done',
    'echo a\nwhile ! test -f out; do\n  sleep 5\ndone\ncat out',
  ]) assert.ok(reason(c), c);
});

test('allows short, backgrounded, quoted and non-polling commands', () => {
  for (const c of [
    'sleep 5 && curl x', 'sleep 59', 'sleep 300 &', '(sleep 120) & echo ok',
    'while read -r f; do sleep 1; done < list', 'for i in 1 2 3; do sleep 2; done',
    'echo "replace sleep 600 loop"', "ssh host 'sleep 120'",
    'cat > w.sh <<EOF\nuntil x; do sleep 9; done\nEOF\nchmod +x w.sh',
    '# sleep 600\nls', 'while true; do break; done; sleep 1',
  ]) assert.equal(reason(c), null, c);
});

test('hook: exit 2 with replacement named, background allowed, bad input fails open', () => {
  const blocked = run({ command: 'sleep 120' });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /run_in_background/);
  assert.equal(run({ command: 'sleep 120', run_in_background: true }).status, 0);
  assert.equal(run(null, 'not json').status, 0);
});
