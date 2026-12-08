/*
 * A small, fast Python tokenizer for the coding editor's colours.
 * It only has to look right, not parse: one regex pass, no AST.
 */

export type TokenKind =
  | "plain"
  | "comment"
  | "string"
  | "number"
  | "keyword"
  | "constant"
  | "builtin"
  | "function"
  | "attribute"
  | "decorator"
  | "class"
  | "operator";

export interface Token {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set(
  "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" "),
);

const CONSTANTS = new Set(["True", "False", "None", "self", "cls"]);

const BUILTINS = new Set(
  "print range len int float str list dict set tuple abs round min max sum zip enumerate map filter sorted reversed isinstance type super open complex bool any all divmod pow format repr iter next hasattr getattr setattr".split(" "),
);

// Order matters: comments and strings first so their contents are not
// read as code. Triple-quoted strings may span lines.
const TOKEN_RE =
  /(#[^\n]*)|([rRbBuUfF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(@[A-Za-z_][\w.]*)|(\b(?:0[xXoObB][\da-fA-F_]+|\d[\d_]*\.?[\d_]*(?:[eE][+-]?\d+)?j?|\.\d[\d_]*(?:[eE][+-]?\d+)?j?)\b)|([A-Za-z_]\w*)|([+\-*/%=<>!&|^~]+|[()[\]{}:,.;])|(\s+|.)/g;

export function tokenizePython(source: string): Token[] {
  const tokens: Token[] = [];
  let previousWord = "";
  let previousSignificant = "";
  let match: RegExpExecArray | null;

  TOKEN_RE.lastIndex = 0;

  while ((match = TOKEN_RE.exec(source))) {
    const text = match[0];
    let kind: TokenKind = "plain";

    if (match[1]) kind = "comment";
    else if (match[2]) kind = "string";
    else if (match[3]) kind = "decorator";
    else if (match[4]) kind = "number";
    else if (match[5]) {
      const rest = source.slice(TOKEN_RE.lastIndex).match(/^\s*\(/);

      if (KEYWORDS.has(text)) kind = "keyword";
      else if (CONSTANTS.has(text)) kind = "constant";
      else if (previousWord === "class") kind = "class";
      else if (previousWord === "def") kind = "function";
      else if (previousSignificant === ".") kind = rest ? "function" : "attribute";
      else if (BUILTINS.has(text)) kind = "builtin";
      else if (rest) kind = /^[A-Z]/.test(text) ? "class" : "function";
      else if (/^[A-Z][a-z]/.test(text)) kind = "class";

      previousWord = text;
    } else if (match[6]) kind = "operator";

    if (!/^\s+$/.test(text)) {
      previousSignificant = text;
      if (!match[5]) previousWord = "";
    }

    // Merge neighbouring plain/whitespace runs to keep the DOM small.
    const last = tokens[tokens.length - 1];
    if (last && last.kind === kind && (kind === "plain" || kind === "operator")) {
      last.text += text;
    } else {
      tokens.push({ kind, text });
    }
  }

  return tokens;
}
