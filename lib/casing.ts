// Words that keep their own casing inside lines set in capitals: brands that are
// lowercase by design ("8x", "iMerit", "opencode") and units after a number ("3 s").

const KEEP = /(\b8x\b|\biMerit\b|\bopencode\b|(?<=\d )m?s\b)/;

/** Splits text so the odd entries are the words to keep as written. */
export function keepCaseParts(text: string): string[] {
    return text.split(KEEP);
}
