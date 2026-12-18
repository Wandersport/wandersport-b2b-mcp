import { z } from "zod";

const budget = z.number().positive().max(0.25).optional().describe("Maximum total USD charge for this run, including start events. Defaults to $0.25. Hard maximum $0.25.");
const homepage = z.url({ protocol: /^https?$/ }).refine(value => { const url = new URL(value); return !url.username && !url.password; }, "URL must not contain credentials");
const companyDomain = z.string().max(2048).refine(value => {
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    return ["http:", "https:"].includes(url.protocol) && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}, "Provide a hostname or HTTP(S) URL without credentials");

export const tools = {
  audit_website_redesign: {
    slug: "website-redesign-lead-scorer",
    description: "Audit permitted homepages for redesign leads, paid ad pixels and three-state form evidence (WORKING_HANDLER, BROKEN, UNKNOWN_JS). Latest verified build 1.2.1. Paid Actor: $0.001 per result plus $0.00005 per GB of start memory (default 4 GB = $0.00020 per run). Prices may change.",
    schema: z.strictObject({
      urls: z.array(homepage).min(1).max(5000).optional().describe("1 to 5,000 HTTP or HTTPS URL strings, one per entry. Actor default: [\"https://example.com/\"]."),
      maxConcurrency: z.number().int().min(1).max(20).optional().describe("Limit how many homepages are in flight. Actor default: 10."),
      timeoutSecs: z.number().int().min(1).max(60).optional().describe("One deadline for DNS, redirects and downloading each homepage. Actor default: 15."),
      checkDns: z.boolean().optional().describe("Look up MX records for eligible results. Address validation always runs. Actor default: true."),
      minScoreFilter: z.number().int().min(0).max(100).optional().describe("Only return results at or above this score. Actor default: 0."),
      maxTotalChargeUsd: budget,
    }),
  },
  enrich_b2b_firmographics: {
    slug: "b2b-tech-firmographic-enricher",
    description: "Enrich public company domains with firmographics, technologies and email infrastructure. Paid Actor: $0.001 per result plus $0.00005 per GB of start memory (default 4 GB = $0.00020 per run). Prices may change.",
    schema: z.strictObject({
      domains: z.array(companyDomain).min(1).max(100).optional().describe("One public company hostname per entry, with or without an HTTP(S) URL. Paths are ignored. Duplicate hostnames are enriched once, in input order. Enter 1–100 domains. Actor default: [\"example.com\", \"iana.org\"]."),
      maxTotalChargeUsd: budget,
    }),
  },
  find_vscode_opportunities: {
    slug: "vscode-extension-opportunity-finder",
    description: "Screen VS Code extensions for unmet demand and acquisition opportunities. Paid Actor: $0.005 per result plus $0.00005 per GB of start memory (default 4 GB = $0.00020 per run). Prices may change.",
    schema: z.strictObject({
      searchQueries: z.array(z.string()).optional().describe("Marketplace search terms. With no selectors, searches csv and shopify. Actor default: [\"csv\", \"shopify\"]."),
      categories: z.array(z.string()).optional().describe("Marketplace category names, for example Programming Languages. Each category is queried separately. Actor default: []."),
      extensionIds: z.array(z.string()).optional().describe("Exact publisher.extension names or Gallery extension UUIDs. Queried independently. Actor default: []."),
      maxResultsPerQuery: z.number().int().min(1).max(1000).optional().describe("Maximum raw Gallery matches examined per selector before filtering. Actor default: 50."),
      minInstalls: z.number().int().min(0).optional().describe("Inclusive minimum. Set to zero to include missing install counts. Actor default: 1000."),
      maxRating: z.number().min(0).max(5).optional().describe("Inclusive maximum star rating. Leave unset to include unrated extensions."),
      minDaysSinceUpdate: z.number().int().min(0).optional().describe("Minimum age of the last update, in whole days. Zero disables this filter. Actor default: 0."),
      onlyOpportunities: z.boolean().optional().describe("Exclude extensions classified as STANDARD. Actor default: false."),
      minOpportunityScore: z.number().int().min(0).max(100).optional().describe("Inclusive minimum score on the 0–100 scale. Actor default: 0."),
      maxTotalChargeUsd: budget,
    }),
  },
  analyze_github_repo_commercial: {
    slug: "github-repo-commercial-analyzer",
    description: "Analyze public GitHub repositories for commercial signals, licensing, activity and funding. Paid Actor: $0.005 per result plus $0.00005 per GB of start memory (default 4 GB = $0.00020 per run). Prices may change.",
    schema: z.strictObject({
      queries: z.array(z.string().max(256)).max(10).optional().describe("GitHub repository search terms and qualifiers. Omit for a repository-list-only run or clear to disable search. Actor default: [\"mcp server\"]."),
      repositories: z.array(z.string().max(160)).max(100).optional().describe("Public repositories as owner/repo or https://github.com/owner/repo. Matched case-insensitively. Actor default: []."),
      maxResultsPerQuery: z.number().int().min(1).max(100).optional().describe("Maximum search matches examined per query, before deduplication and analysis. Actor default: 10."),
      minStars: z.number().int().min(0).optional().describe("Inclusive minimum GitHub star count for a dataset result. Actor default: 50."),
      checkFunding: z.boolean().optional().describe("Inspect the public .github/FUNDING.yml file on the default branch. An inconclusive result is null. Actor default: false."),
      githubToken: z.string().optional().describe("Optional GitHub API token for public repository reads and higher rate limits."),
      maxTotalChargeUsd: budget,
    }),
  },
  find_apify_store_gaps: {
    slug: "apify-store-opportunity-finder",
    description: "Screen public Apify Store listings for demand, staleness and pricing gaps. Paid Actor: $0.005 per result plus $0.00005 per GB of start memory (default 4 GB = $0.00020 per run). Prices may change.",
    schema: z.strictObject({
      search: z.string().max(200).optional().describe("Public Store search query. Clear it to browse by Store position. Actor default: \"scraper\"."),
      category: z.string().max(200).optional().describe("Optional category IDs, such as ECOMMERCE or AI_AND_ML. Comma-separated IDs must all match."),
      sortBy: z.enum(["relevance", "popularity", "newest"]).optional().describe("Relevance keeps native order. Popularity uses total users. Newest uses last modification when exposed. Local orders apply within the inspected results. Actor default: \"relevance\"."),
      limit: z.number().int().min(1).max(1000).optional().describe("Candidate limit before local filters. Search inspects at most 100 listings in one page. Actor default: 50."),
      offset: z.number().int().min(0).max(9007199254739991).optional().describe("Number of Store positions to skip when search is blank. Use zero with search. Actor default: 0."),
      minTotalUsers: z.number().int().min(0).max(9007199254740991).optional().describe("Inclusive minimum. Zero disables this filter. Actor default: 20."),
      maxRating: z.number().min(0).max(5).optional().describe("Optional inclusive rating ceiling. A listing must have a known rating to pass."),
      minDaysStale: z.number().int().min(0).max(36500).optional().describe("Inclusive minimum. Positive values require a known modification date. Actor default: 0."),
      onlyOpportunities: z.boolean().optional().describe("Keep listings with at least one low-rating, staleness, or pricing signal. Actor default: false."),
      maxTotalChargeUsd: budget,
    }),
  },
  monitor_eu_remote_jobs: {
    slug: "eu-remote-tech-jobs-monitor",
    description: "Find remote tech jobs eligible for Spain, Europe or worldwide; onlyNew can update the named seen store. Paid Actor: $0.004 per result plus $0.00005 per GB of start memory (default 4 GB = $0.00020 per run). Prices may change.",
    schema: z.strictObject({
      keywords: z.array(z.string()).max(20).optional().describe("Match any keyword in the job title, company, categories, skills or description. Leave empty to return all eligible jobs. Actor default: []."),
      maxJobs: z.number().int().min(1).max(1000).optional().describe("Maximum rows to deliver. The run can stop sooner when it hits the charge limit or runs out of matches. Actor default: 20."),
      onlyNew: z.boolean().optional().describe("Skip jobs already billed and saved in the selected seen store. Actor default: false."),
      seenStoreName: z.string().regex(new RegExp("^[a-zA-Z0-9][a-zA-Z0-9-]{0,62}$")).optional().describe("Named key-value store for billed job IDs when Only new jobs is enabled. Reuse the name for recurring runs. Actor default: \"eu-remote-jobs-seen\"."),
      maxTotalChargeUsd: budget,
    }),
  },
} as const;

export type ToolName = keyof typeof tools;
