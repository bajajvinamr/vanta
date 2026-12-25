#!/usr/bin/env node
// PreToolUse on Bash — reject foreground waits that hold the turn: `sleep` of
// 60 s or more, and until/while loops that sleep. The same command is allowed
// with run_in_background. Fails open: anything it cannot read is let through.

const MIN_SLEEP_S = 60;
const UNIT = { '': 1, s: 1, m: 60, h: 3600, d: 86400 };

// Drop heredoc bodies, quoted strings and comments: text there is data (a
// script being written, a remote command), not a wait in this shell.
function strip(cmd) {
  return cmd
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g, ' $3')
    .replace(/'[^']*'|"(?:\\[\s\S]|[^"\\])*"/g, ' Q ')
    .replace(/(^|\s)#[^\n]*/g, '$1');
}

const BACKGROUNDED = /^\s*(?:\)\s*)?&(?!&)/;

function reason(command) {
  const cmd = strip(String(command || ''));

  const loops = /(?:^|[;&|(\n])\s*(?:until|while)\b(?!\s+(?:IFS=\S*\s+)?read\b)(?:(?!\bdone\b)[\s\S])*?\bsleep\b[\s\S]*?\bdone\b/g;
  for (let m; (m = loops.exec(cmd));) {
    if (!BACKGROUNDED.test(cmd.slice(loops.lastIndex))) return 'a polling loop (until/while with sleep)';
  }

  const sleeps = /(?:^|[;&|(\n]|\b(?:do|then|else)\s)\s*sleep\s+(\d+(?:\.\d+)?)([smhd]?)(?![\w.])/g;
  for (let m; (m = sleeps.exec(cmd));) {
    if (m[1] * UNIT[m[2]] >= MIN_SLEEP_S && !BACKGROUNDED.test(cmd.slice(sleeps.lastIndex))) {
      return `sleep ${m[1]}${m[2]}`;
    }
  }
  return null;
}

function main() {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', c => { input += c; });
  process.stdin.on('end', () => {
    let why = null;
    try {
      const { tool_name, tool_input } = JSON.parse(input);
      if (tool_name === 'Bash' && !tool_input.run_in_background) why = reason(tool_input.command);
    } catch { return; }
    if (!why) return;
    process.stderr.write(
      `[vanta] Blocked: foreground wait, ${why}. Run it with run_in_background: true ` +
      '(you are re-invoked when it exits), or use the Monitor tool with an until-loop ' +
      'to wait on a condition.\n');
    process.exitCode = 2;
  });
}

if (require.main === module) main();
module.exports = { reason };
