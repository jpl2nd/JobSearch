import cors from "cors";
import express from "express";

import { config } from "./config.js";
import { repository } from "./db.js";
import { router } from "./routes.js";
import { refreshSchedules } from "./services/scheduler-service.js";

const app = express();
app.use(cors({ origin: config.uiOrigin, credentials: true }));
app.use(express.json({ limit: "10mb" }));
app.use("/api", router);

app.listen(config.port, () => {
  const settings = repository.getSettings();
  if (settings.resumePath) {
    import("./services/resume-service.js").then(({ setResumePath }) => setResumePath(settings.resumePath));
  }
  if (repository.getProfiles().length > 0) {
    refreshSchedules();
  }
  console.log(`JobSearch AI API listening on ${config.port}`);
});
