export function lessonSource(original: string, stage: number) {
  let source = original;
  function block(name: string) {
    const begin = `/* ${name}_BEGIN`;
    const end = `${name}_END */`;
    if (!source.includes(begin) || !source.includes(end))
      throw new Error(`Missing block ${name}`);
    source = source.replace(begin, "").replace(end, "");
  }
  function lines(name: string) {
    let count = 0;
    source = source
      .split(/\r?\n/)
      .map((line) => {
        if (!line.trimEnd().endsWith(`// ${name}`)) return line;
        count++;
        return line.replace(/^(\s*)\/\/ /, "$1");
      })
      .join("\n");
    if (!count) throw new Error(`Missing line ${name}`);
  }
  if (stage >= 6) block("LESSON_6_CONNECTION");
  if (stage >= 7) {
    lines("LESSON_7_UI");
    lines("LESSON_7_EVENTS");
    block("LESSON_7_SEND");
  }
  if (stage >= 8) block("LESSON_8_TYPES");
  if (stage >= 10) {
    lines("LESSON_10_UI");
    lines("LESSON_10_EVENTS");
    lines("LESSON_10_FILTER");
    lines("LESSON_10_SEND");
    block("LESSON_10_ROOMS");
  }
  if (stage >= 11) {
    for (const label of ["AUTH", "RETRY", "TOKEN_CHANGES", "OWN"])
      lines(`LESSON_11_${label}`);
  }
  return source;
}
