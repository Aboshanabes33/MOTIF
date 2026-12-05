/** Errors written for the person using MOTIF. `detail` is for logs and never contains secrets. */
export class DepError extends Error {
  constructor(code, message, detail = "") {
    super(message);
    this.name = "DepError";
    this.code = code;
    this.detail = detail;
  }
}

export const MESSAGES = {
  OFFLINE: "MOTIF could not download what it needs. Check your internet connection, then try again.",
  CHECKSUM: "A download did not match what MOTIF expected, so it was discarded for your safety. Try again in a few minutes.",
  DISK: "There is not enough free disk space to prepare the video tools. Free up some space and try again.",
  PERMISSION: "MOTIF could not write to its own folder. Check that your user account can write to it, then try again.",
  EXTRACT: "MOTIF downloaded the video tools but could not unpack them. Try again; if it keeps happening, restart your computer.",
  VERIFY: "The video tools were installed but did not pass a test run, so MOTIF will not use them. Try again.",
  UNSUPPORTED: "Automatic setup is not available for this computer yet. Install FFmpeg yourself and restart MOTIF.",
};

export function classify(err) {
  if (err instanceof DepError) return err;
  const code = err?.code;
  if (code === "ENOSPC") return new DepError("DISK", MESSAGES.DISK, String(err.message));
  if (code === "EACCES" || code === "EPERM" || code === "EROFS") return new DepError("PERMISSION", MESSAGES.PERMISSION, String(err.message));
  if (["ENOTFOUND", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"].includes(code) || err?.cause?.code && ["ENOTFOUND", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EAI_AGAIN"].includes(err.cause.code) || err?.name === "TypeError" && /fetch/i.test(String(err.message))) {
    return new DepError("OFFLINE", MESSAGES.OFFLINE, String(err.message));
  }
  return new DepError("EXTRACT", MESSAGES.EXTRACT, String(err?.message || err));
}
