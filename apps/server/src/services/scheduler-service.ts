import cron from "node-cron";

import { repository } from "../db.js";
import { runSearch } from "./search-service.js";

const tasks = new Map<string, cron.ScheduledTask>();

export function refreshSchedules() {
  for (const task of tasks.values()) {
    task.stop();
  }
  tasks.clear();

  for (const profile of repository.getProfiles()) {
    const task = cron.schedule(
      profile.schedule.cron,
      async () => {
        await runSearch(profile);
      },
      {
        timezone: profile.schedule.timezone,
        noOverlap: true
      }
    );
    tasks.set(profile.id, task);
  }
}
