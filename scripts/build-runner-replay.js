// The runner's rules live with the game in web/, which the bot's image does not contain. This packs
// replay.ts and everything it imports into one plain file under src/games/ for the bot to count scores with.
// Run it after every change to the rules. With --check it only says whether the packed file is up to date.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const RUNNER = path.join(__dirname, '../web/components/activity/runner');
const TARGET = path.join(__dirname, '../src/games/runnerReplayBundle.js');
const ENTRY = 'replay';
const HEADER = `// Generated from web/components/activity/runner/${ENTRY}.ts by \`npm run build:runner\`. Do not edit.
/* eslint-disable */
'use strict';
`;

// Windows and Linux copies may end lines differently; that is never a real change.
const unixLines = (text) => text.replace(/\r\n/g, '\n');

function compile(name, directory) {
  const file = path.join(directory, `${name}.ts`);
  const { outputText, diagnostics } = ts.transpileModule(unixLines(fs.readFileSync(file, 'utf8')), {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      newLine: ts.NewLineKind.LineFeed,
      // Rewording a comment does not change the rules.
      removeComments: true,
    },
  });
  if (diagnostics.length) throw new Error(`${name}.ts: ${ts.flattenDiagnosticMessageText(diagnostics[0].messageText, '\n')}`);
  return outputText.replace(/^"use strict";\n/, '');
}

function buildBundle(directory = RUNNER) {
  const modules = new Map();
  const add = (name) => {
    if (modules.has(name)) return;
    const code = compile(name, directory);
    modules.set(name, code);
    for (const [, request] of code.matchAll(/\brequire\("([^"]+)"\)/g)) {
      if (!/^\.\/[\w-]+$/.test(request)) throw new Error(`${name}.ts imports ${request}: the rules may only use files next to them`);
      add(request.slice(2));
    }
  };
  add(ENTRY);
  const packed = [...modules].map(([name, code]) => `'./${name}'(exports, require) {\n${code}},\n`).join('\n');
  return `${HEADER}
const modules = {
${packed}};

const loaded = {};
function load(name) {
  if (!loaded[name]) {
    loaded[name] = {};
    modules[name](loaded[name], load);
  }
  return loaded[name];
}

module.exports = load('./${ENTRY}');
`;
}

function isCurrent() {
  return fs.existsSync(TARGET) && unixLines(fs.readFileSync(TARGET, 'utf8')) === buildBundle();
}

if (require.main === module) {
  if (!process.argv.includes('--check')) {
    fs.writeFileSync(TARGET, buildBundle());
    console.log(`Packed the runner's rules into ${path.relative(process.cwd(), TARGET)}.`);
  } else if (isCurrent()) {
    console.log('The bot counts scores with the current runner rules.');
  } else {
    console.error("The runner's rules changed. Run `npm run build:runner` and commit the result.");
    process.exitCode = 1;
  }
}

module.exports = { buildBundle, isCurrent };
