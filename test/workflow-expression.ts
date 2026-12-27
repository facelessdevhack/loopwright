const functions = {
  format: (text: string, ...values: unknown[]) => text.replace(/\{(\d+)\}/g, (_match, i) => String(values[+i])),
  startsWith: (text: unknown, start: string) => String(text ?? '').startsWith(start),
  contains: (text: unknown, part: string) => String(text ?? '').includes(part),
};

/** `text` with each `${{ … }}` replaced by its value for `contexts` (`github` and so on), as GitHub fills it in. */
export function fillExpressions(text: string, contexts: Record<string, unknown>): string {
  const scope = { ...functions, ...contexts };
  return text.replace(/\$\{\{(.*?)\}\}/g, (_match, expression: string) => {
    // ||, &&, ==, != and property access behave like JavaScript's for the strings these workflows compare.
    // https://docs.github.com/en/actions/reference/workflows-and-actions/expressions
    // A property becomes `?.["name"]`: a missing one is empty, and `node-version` is one name, not a subtraction.
    const js = expression.replace(/'[^']*'|\.([A-Za-z_][\w-]*)/g, (found, name?: string) =>
      name ? `?.["${name}"]` : found,
    );
    return String(new Function(...Object.keys(scope), `return (${js});`)(...Object.values(scope)) ?? '');
  });
}
