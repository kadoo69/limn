/** An unseen character after a printed dash, so the dash still counts as the two characters the file has. */
export const JOINER = String.fromCharCode(0x2060);

/** Printed quotes, apostrophes and dashes, for the eye only. The stored text stays as the file has it. */
export function typeset(text: string): string {
  return text
    .replace(/(^|[\s([{—-])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([{“—-])'(?!t(?:is|was)\b)/gi, "$1‘")
    .replace(/'/g, "’")
    .replace(/--/g, "—" + JOINER);
}

/** Turns words copied off the page back into the characters the file has, because quotes are checked against it. */
export function asStored(text: string): string {
  return text.replaceAll("—" + JOINER, "--").replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}
