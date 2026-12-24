/**
 * The envelope course files travel in. This repository is public, so a course's videos, captions and study pack (with its
 * exam answers) are only ever pushed encrypted, to a short-lived `media/skillup-*` branch. Anyone can close a box with the
 * public key; only the upload workflow can open one, because the private key is derived from the bucket's own secret key.
 *
 * Box: "SKB1" · one-time X25519 public key (32) · IV (12) · tag (16) · AES-256-GCM ciphertext. The file's path is
 * authenticated, so a box can't be moved to another course.
 */
import { createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes } from "node:crypto";

const MAGIC = Buffer.from("SKB1");
const PKCS8 = Buffer.from("302e020100300506032b656e04220420", "hex");
const SPKI = Buffer.from("302a300506032b656e032100", "hex");

const rawPublic = (key) => key.export({ type: "spki", format: "der" }).subarray(-32);
const publicFrom = (raw) => createPublicKey({ key: Buffer.concat([SPKI, raw]), format: "der", type: "spki" });

/** The workflow's key pair, from the R2 secret access key. A new R2 secret means a new pair. */
export function keyPairFrom(secret) {
  const seed = Buffer.from(hkdfSync("sha256", secret, "", "skillup-course-media-box-v1", 32));
  const privateKey = createPrivateKey({ key: Buffer.concat([PKCS8, seed]), format: "der", type: "pkcs8" });
  return { privateKey, publicKey: rawPublic(createPublicKey(privateKey)).toString("base64") };
}

const fileKey = (shared, oneTime, recipient) => Buffer.from(hkdfSync("sha256", shared, Buffer.concat([oneTime, recipient]), "skillup-course-media-file-v1", 32));

export function seal(publicKey, path, data) {
  const recipient = Buffer.from(publicKey, "base64");
  if (recipient.length !== 32) throw new Error("The public key isn't valid");
  const pair = generateKeyPairSync("x25519");
  const oneTime = rawPublic(pair.publicKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", fileKey(diffieHellman({ privateKey: pair.privateKey, publicKey: publicFrom(recipient) }), oneTime, recipient), iv);
  cipher.setAAD(Buffer.from(path));
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, oneTime, iv, cipher.getAuthTag(), body]);
}

export function open({ privateKey, publicKey }, path, box) {
  if (box.length < 64 || !box.subarray(0, 4).equals(MAGIC)) throw new Error(`${path}: not a sealed file`);
  const oneTime = box.subarray(4, 36);
  const shared = diffieHellman({ privateKey, publicKey: publicFrom(oneTime) });
  const decipher = createDecipheriv("aes-256-gcm", fileKey(shared, oneTime, Buffer.from(publicKey, "base64")), box.subarray(36, 48));
  decipher.setAAD(Buffer.from(path));
  decipher.setAuthTag(box.subarray(48, 64));
  try {
    return Buffer.concat([decipher.update(box.subarray(64)), decipher.final()]);
  } catch {
    throw new Error(`${path}: can't be opened. It was sealed with another public key, or changed since`);
  }
}
