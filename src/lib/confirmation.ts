/**
 * Photo transcript confirmation.
 *
 * Each page gets its own digest over its position, identity, rotation and transcript, and the
 * confirmation digest covers the ordered list of page digests. Any change to a photo, the order,
 * a rotation or a transcript produces a different digest, so the server rejects a stale or missing
 * confirmation even if a UI shortcut skips the checkbox. Because page digests are kept, the server
 * can also verify that a selected subset of pages comes from the confirmed set, unchanged and in
 * its confirmed position.
 */
export interface ConfirmablePage {
  id: string;
  rotation: number;
  text: string;
}

const hex = async (s: string) => {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
};

export function canonicalPage(p: ConfirmablePage, position: number): string {
  return JSON.stringify([position, p.id, ((p.rotation % 360) + 360) % 360, p.text.replace(/\r\n?/g, "\n")]);
}

export const pageDigest = (p: ConfirmablePage, position: number) => hex(canonicalPage(p, position));

export async function confirmationRecord(pages: ConfirmablePage[]): Promise<{ digest: string; pageDigests: string[] }> {
  const pageDigests = await Promise.all(pages.map((p, i) => pageDigest(p, i + 1)));
  return { digest: await hex(JSON.stringify(pageDigests)), pageDigests };
}

export async function confirmationDigest(pages: ConfirmablePage[]): Promise<string> {
  return (await confirmationRecord(pages)).digest;
}

/** The overall digest of a list of page digests (server-side check of a submitted record). */
export const digestOfPageDigests = (pageDigests: string[]) => hex(JSON.stringify(pageDigests));
