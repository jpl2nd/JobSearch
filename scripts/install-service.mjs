import path from "node:path";
import { fileURLToPath } from "node:url";

import nodeWindows from "node-windows";

const { Service } = nodeWindows;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const service = new Service({
  name: "JobSearch AI Service",
  description: "Runs scheduled AI job searches locally.",
  script: path.join(rootDir, "apps", "server", "dist", "index.js"),
  workingDirectory: rootDir,
  wait: 2,
  grow: 0.5
});

service.on("install", () => {
  service.start();
  console.log("Service installed and started.");
});

service.install();
