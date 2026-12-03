/** Literal simple commands of a shell command line, with shell quoting and command separators preserved. */
import parse from 'shell-quote/parse.js';
const SEPARATORS = new Set(['&&', '||', ';', '|', '|&', '&']);
const FILTERS = new Set(['head', 'tail', 'cat']);
/**
 * Split a command line into its literal simple commands. Shell expansion, multiline scripts, substitutions, unbalanced
 * quotes, and operators other than separators and `2>&1` are excluded: a line with an expansion or substitution yields
 * no command, and a simple command with another operator is left out.
 * @param command - logged shell command text.
 * @param named - executables worth splitting for; a line that names none yields no command without tokenizing.
 * @returns the simple commands in command order; no process or environment is read.
 */
export function simpleCommands(command, named) {
    if (!named.test(command))
        return [];
    if (/[\r\n`]|\$\(/.test(command) || !/^(?:[^'"\\]|\\.|'(?:[^']*)'|"(?:[^"\\]|\\.)*")*$/.test(command))
        return [];
    let tokens;
    try {
        tokens = parse(command, () => { throw new Error('dynamic shell word'); });
    }
    catch (error) {
        void error; // An unresolved or malformed shell word names no executable.
        return [];
    }
    const compound = tokens.some((token, index) => {
        const next = tokens[index + 1];
        return typeof token !== 'string' && 'op' in token
            && (['&&', '||', ';', '&'].includes(token.op)
                || (['|', '|&'].includes(token.op) && (typeof next !== 'string' || !FILTERS.has(next))));
    });
    const commands = [];
    let words = [];
    let first = true;
    let unsupported = false;
    const flush = () => {
        const simple = unsupported ? undefined : simpleOf(words, first && !compound);
        if (simple !== undefined)
            commands.push(simple);
        words = [];
        first = false;
        unsupported = false;
    };
    for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index];
        if (typeof token === 'string') {
            words.push(token);
        }
        else if (token !== undefined && 'op' in token && SEPARATORS.has(token.op)) {
            flush();
        }
        else if (token !== undefined && 'op' in token && token.op === '>&' && words.at(-1) === '2' && tokens[index + 1] === '1') {
            words.pop();
            index++;
        }
        else {
            unsupported = true;
        }
    }
    flush();
    return commands;
}
/** Read the assignments, executable, and words of one simple command, after an optional `env`. */
function simpleOf(words, standalone) {
    let executable = words[0] === 'env' ? 1 : 0;
    const assignments = [];
    for (const word of words.slice(executable)) {
        if (!/^[A-Za-z_][A-Za-z\d_]*=/.test(word))
            break;
        assignments.push(word);
        executable++;
    }
    const name = words[executable];
    return name === undefined ? undefined : { assignments, executable: name, words: words.slice(executable + 1), standalone };
}
//# sourceMappingURL=references.js.map