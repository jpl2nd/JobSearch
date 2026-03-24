import type { CustomSite, SearchProfile, SearchResultCandidate, SourceSite } from "@jobsearch/shared";
import { chromium } from "playwright";

import { writeCrawlSnapshot } from "../lib/files.js";
import { detectWorkMode } from "../lib/heuristics.js";

interface SearchAdapter {
  key: SourceSite | string;
  search(profile: SearchProfile, terms: string[]): Promise<SearchResultCandidate[]>;
}

function buildTerm(profile: SearchProfile, terms: string[]) {
  return encodeURIComponent([profile.booleanQuery, ...terms].filter(Boolean).join(" "));
}

async function scrapeCards(url: string, sourceSite: SearchResultCandidate["sourceSite"]): Promise<SearchResultCandidate[]> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForTimeout(3_000);
  const html = await page.content();
  const snapshot = await writeCrawlSnapshot(sourceSite, html);
  const cards = await page.evaluate(() => {
    const selectors = [
      "[data-testid='job-card']",
      ".job_seen_beacon",
      ".base-card",
      ".card-search-result",
      "article"
    ];
    const found = selectors.flatMap((selector) => Array.from(document.querySelectorAll(selector)));
    return found.slice(0, 12).map((card) => {
      const titleAnchor = card.querySelector("a");
      const title = card.querySelector("h2, h3, [title]")?.textContent?.trim() ?? titleAnchor?.textContent?.trim();
      const company = card.querySelector("[data-testid='company-name'], .companyName, .base-search-card__subtitle, .search-result-company")?.textContent?.trim();
      const location = card.querySelector("[data-testid='text-location'], .companyLocation, .job-search-card__location, .search-result-location")?.textContent?.trim();
      const salary = card.querySelector(".salary-snippet, .estimated-salary, .salary")?.textContent?.trim();
      const href = titleAnchor?.getAttribute("href") ?? "";
      const description = card.textContent?.trim();
      return { title, company, location, salary, href, description };
    });
  });
  await browser.close();

  return cards
    .filter((card) => card.href)
    .map((card) => ({
      sourceSite,
      postingUrl: card.href.startsWith("http") ? card.href : new URL(card.href, url).toString(),
      title: card.title,
      company: card.company,
      description: card.description,
      location: card.location,
      salary: card.salary,
      workMode: detectWorkMode(`${card.location ?? ""} ${card.description ?? ""}`),
      rawSnapshotRef: snapshot
    })) satisfies SearchResultCandidate[];
}

class LinkedInAdapter implements SearchAdapter {
  key = "linkedin" as const;

  async search(profile: SearchProfile, terms: string[]) {
    const location = encodeURIComponent(profile.locationFilters[0] ?? "United States");
    const url = `https://www.linkedin.com/jobs/search/?keywords=${buildTerm(profile, terms)}&location=${location}`;
    return scrapeCards(url, "linkedin");
  }
}

class IndeedAdapter implements SearchAdapter {
  key = "indeed" as const;

  async search(profile: SearchProfile, terms: string[]) {
    const location = encodeURIComponent(profile.locationFilters[0] ?? "Remote");
    const url = `https://www.indeed.com/jobs?q=${buildTerm(profile, terms)}&l=${location}`;
    return scrapeCards(url, "indeed");
  }
}

class DiceAdapter implements SearchAdapter {
  key = "dice" as const;

  async search(profile: SearchProfile, terms: string[]) {
    const location = encodeURIComponent(profile.locationFilters[0] ?? "Remote");
    const url = `https://www.dice.com/jobs?q=${buildTerm(profile, terms)}&location=${location}`;
    return scrapeCards(url, "dice");
  }
}

class CustomSiteAdapter implements SearchAdapter {
  constructor(private readonly site: CustomSite) {}

  key = "custom" as const;

  async search(profile: SearchProfile, terms: string[]) {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const searchTerm = [profile.booleanQuery, ...terms].filter(Boolean).join(" ");
    const url = `${this.site.url}${this.site.url.includes("?") ? "&" : "?"}q=${encodeURIComponent(searchTerm)}`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForTimeout(3_000);
    const html = await page.content();
    const snapshot = await writeCrawlSnapshot("custom", html);
    const title = await page.title();
    await browser.close();

    const result: SearchResultCandidate[] = [
      {
        sourceSite: "custom",
        postingUrl: url,
        title,
        fitReasonHint: `Best-effort crawl for ${this.site.name} requires manual investigation.`,
        rawSnapshotRef: snapshot
      }
    ];
    return result;
  }
}

export function getSearchAdapters(customSites: CustomSite[]) {
  return [
    new LinkedInAdapter(),
    new IndeedAdapter(),
    new DiceAdapter(),
    ...customSites.filter((site) => site.enabled).map((site) => new CustomSiteAdapter(site))
  ] satisfies SearchAdapter[];
}
