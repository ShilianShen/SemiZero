/* Breakable display delimiters preserve every symbol and logical grouping. */
globalThis.SemiZeroMath = Object.freeze({
  layout(latex) {
    if(latex.length<100 || latex.includes('\\begin{')) return latex;
    const fixed=latex.replace(/\\left(?=[([\\])/g,'\\bigl').replace(/\\right(?=[)\]\\])/g,'\\bigr');
    // Leave unsupported or invisible delimiters paired exactly as supplied.
    return /\\(?:left|right)\b/.test(fixed)?latex:fixed;
  },
});
