import fs from "node:fs/promises";
import path from "node:path";

import { config } from "../config.js";

export async function saveUpload(file: Express.Multer.File | undefined, prefix: string) {
  if (!file) {
    return undefined;
  }

  const name = `${prefix}-${Date.now()}-${file.originalname}`;
  const destination = path.join(config.uploadDir, name);
  await fs.writeFile(destination, file.buffer);
  return destination;
}

export async function writeCrawlSnapshot(prefix: string, content: string) {
  const filePath = path.join(config.crawlDir, `${prefix}-${Date.now()}.html`);
  await fs.writeFile(filePath, content, "utf8");
  return filePath;
}

