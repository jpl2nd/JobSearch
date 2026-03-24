import fs from "node:fs/promises";

let cachedResumePath: string | undefined;

export function setResumePath(resumePath: string | undefined) {
  cachedResumePath = resumePath;
}

export async function getResumeText() {
  if (!cachedResumePath) {
    return undefined;
  }

  try {
    const buffer = await fs.readFile(cachedResumePath);
    return buffer.toString("utf8");
  } catch {
    return undefined;
  }
}
