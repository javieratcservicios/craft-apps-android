/* Mali GLSL ES compatibility shim. Keep generated application assets untouched. */
(() => {
  'use strict';
  function mask(source) {
    // Preserve offsets and line numbers while excluding comments and preprocessor text.
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|^[ \t]*#[^\r\n]*(?:\\\r?\n[^\r\n]*)*/gm,
      text => text.replace(/[^\r\n]/g, ' '));
  }
  function rewrite(source, fragment) {
    let visible = mask(source);
    const changes = [];
    // Require a declared name after the type (and any type-side dimensions).
    // Constructors have '(' there instead, so they can never match.
    const dimensions = '(?:\\[\\s*(?:[0-9]+|[A-Za-z_]\\w*)?\\s*\\]\\s*)*';
    const arrays = new RegExp('\\b(?:float|int|uint|[iu]?vec[234]|mat[234])\\b\\s*(' + dimensions +
      ')([A-Za-z_]\\w*)\\s*(' + dimensions + ')(?=[=;,()])', 'g');
    for (const match of visible.matchAll(arrays)) {
      if (!match[1].includes('[') && !match[3].includes('[')) continue;
      const before = visible.slice(0, match.index);
      // Only accept declaration boundaries followed by known qualifiers. Leave
      // unfamiliar syntax alone rather than inserting precision in expressions.
      const prefix = before.match(/(?:^|[;{}(,])\s*((?:(?:const|uniform|in|out|inout|centroid|sample|patch|flat|smooth|noperspective|invariant|precise|highp|mediump|lowp|readonly|writeonly|coherent|volatile|restrict)\s+|layout\s*\([^()]*\)\s*)*)$/);
      if (prefix && !/\b(?:highp|mediump|lowp)\b/.test(prefix[1])) {
        changes.push({at: match.index, end: match.index, text: 'highp '});
      }
    }
    if (fragment) {
      for (const match of visible.matchAll(/\bprecision\s+(?:lowp|mediump|highp)\s+(?:float|int)\s*;/g)) {
        changes.push({at: match.index, end: match.index + match[0].length,
          text: match[0].replace(/lowp|mediump/, 'highp')});
      }
    }
    changes.sort((a, b) => b.at - a.at);
    for (const change of changes) source = source.slice(0, change.at) + change.text + source.slice(change.end);
    if (fragment) {
      visible = mask(source);
      let defaults = '';
      for (const type of ['float', 'int']) {
        if (!new RegExp('\\bprecision\\s+highp\\s+' + type + '\\s*;').test(visible)) {
          defaults += 'precision highp ' + type + ';\n';
        }
      }
      if (defaults) {
        // Stay after #version and leading #extension/#define lines, before declarations.
        const commentsMasked = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
          text => text.replace(/[^\r\n]/g, ' '));
        const header = commentsMasked.match(/^(?:[ \t]*\r?\n|[ \t]*#[^\r\n]*(?:\\\r?\n[^\r\n]*)*(?:\r?\n|$))*/)[0];
        const at = header.length;
        source = source.slice(0, at) + (at && source[at - 1] !== '\n' ? '\n' : '') + defaults + source.slice(at);
      }
    }
    // Built-in element types need no struct declarations. Insert helpers after
    // the leading directives/precision statements, before any possible use.
    visible = mask(source);
    const helpers = new Map();
    const constructors = /\b(float|int|uint|bool|[iub]?vec[234]|mat[234](?:x[234])?)\s*\[\s*([1-9][0-9]*)\s*\]\s*(?=\()/g;
    const replacements = [];
    for (const match of visible.matchAll(constructors)) {
      const [text, type, size] = match;
      const name = `_pcmk_${type}_${size}`;
      if (!helpers.has(name)) {
        const qualified = /^(?:bool|bvec)/.test(type) ? type : 'highp ' + type;
        const args = Array.from({length: Number(size)}, (_, i) => `${qualified} a${i}`).join(', ');
        const assignments = Array.from({length: Number(size)}, (_, i) => `r[${i}]=a${i};`).join(' ');
        helpers.set(name, `${qualified}[${size}] ${name}(${args}) { ${qualified} r[${size}]; ${assignments} return r; }\n`);
      }
      // Preserve comments (including newlines) between constructor tokens.
      const comments = source.slice(match.index, match.index + text.length)
        .match(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*(?:\r?\n|$)/g) || [];
      replacements.push({at: match.index, end: match.index + text.length,
        text: name + ' ' + comments.join(' ')});
    }
    if (helpers.size) {
      for (const change of replacements.reverse()) {
        source = source.slice(0, change.at) + change.text + source.slice(change.end);
      }
      const commentsMasked = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
        text => text.replace(/[^\r\n]/g, ' '));
      const header = commentsMasked.match(/^(?:\s+|#[^\r\n]*(?:\\\r?\n[^\r\n]*)*(?:\r?\n|$)|precision\s+(?:lowp|mediump|highp)\s+\w+\s*;)*/)[0];
      const at = header.length;
      source = source.slice(0, at) + '\n' + [...helpers.values()].join('') + source.slice(at);
    }
    return source;
  }
  let nextShaderId = 0;
  const shaderIds = new WeakMap();
  const submittedSources = new WeakMap();
  const singleLine = text => text.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
  const patched = new Set();
  for (const Context of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) {
    if (!Context || patched.has(Context.prototype)) continue;
    const proto = Context.prototype;
    // A context subclass may already inherit the installed wrappers.
    if (patched.has(Object.getPrototypeOf(proto))) continue;
    patched.add(proto);
    const shaderSource = proto.shaderSource;
    const compileShader = proto.compileShader;
    const getShaderParameter = proto.getShaderParameter;
    const getShaderInfoLog = proto.getShaderInfoLog;
    const getShaderSource = proto.getShaderSource;
    proto.shaderSource = function (shader, source) {
      const rewritten = rewrite(String(source),
        getShaderParameter.call(this, shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER);
      const result = shaderSource.call(this, shader, rewritten);
      submittedSources.set(shader, rewritten);
      return result;
    };
    proto.compileShader = function (shader) {
      const result = compileShader.call(this, shader);
      if (!getShaderParameter.call(this, shader, this.COMPILE_STATUS)) {
        const log = getShaderInfoLog.call(this, shader) || '(sin log del driver)';
        if (!shaderIds.has(shader)) shaderIds.set(shader, ++nextShaderId);
        const id = shaderIds.get(shader);
        const type = getShaderParameter.call(this, shader, this.SHADER_TYPE);
        const stage = type === this.FRAGMENT_SHADER ? 'fragment' : 'vertex';
        const source = submittedSources.get(shader) ?? getShaderSource.call(this, shader) ?? '';
        console.log(`SHADERFAIL_HEAD ${id} ${stage} ${singleLine(log)}`);
        const arrayLines = [];
        const pattern = /\b(?:float|int|uint|[iu]?vec[234]|mat[234])\s*(?:\[|[A-Za-z_]\w*\s*\[)/;
        const lines = source.split(/\r?\n/);
        mask(source).split(/\r?\n/).forEach((line, index) => {
          if (pattern.test(line)) arrayLines.push({line: index + 1, source: lines[index]});
        });
        console.log(`SHADERARRAYS ${id} ${JSON.stringify(arrayLines)}`);
      }
      return result;
    };
  }
})();
