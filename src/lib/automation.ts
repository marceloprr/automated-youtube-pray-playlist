const WORKFLOW_FILE = "prayer-playlists.yml";
const DEFAULT_CRON_JOB_URL = "https://console.cron-job.org/jobs";

export type WorkflowRunSummary = {
  id: number;
  number: number;
  status: string;
  conclusion: string | null;
  event: string;
  title: string;
  createdAt: string;
  htmlUrl: string;
};

export type AutomationInfo = {
  githubRepo: string | null;
  githubActionsUrl: string | null;
  cronJobUrl: string;
  runs: WorkflowRunSummary[];
  runsError?: string;
};

function githubRepoSlug(): string | null {
  const explicit = process.env.VIGIL_GITHUB_REPO?.trim();
  if (explicit) return explicit;

  const actions = process.env.GITHUB_REPOSITORY?.trim();
  if (actions) return actions;

  const owner = process.env.VERCEL_GIT_REPO_OWNER?.trim();
  const slug = process.env.VERCEL_GIT_REPO_SLUG?.trim();
  if (owner && slug) return `${owner}/${slug}`;

  return null;
}

function githubActionsUrl(repo: string): string {
  return `https://github.com/${repo}/actions/workflows/${WORKFLOW_FILE}`;
}

function cronJobUrl(): string {
  return process.env.VIGIL_CRON_JOB_URL?.trim() || DEFAULT_CRON_JOB_URL;
}

function mapRun(raw: Record<string, unknown>): WorkflowRunSummary {
  return {
    id: Number(raw.id),
    number: Number(raw.run_number),
    status: String(raw.status ?? "unknown"),
    conclusion: raw.conclusion ? String(raw.conclusion) : null,
    event: String(raw.event ?? "unknown"),
    title: String(raw.display_title ?? raw.name ?? "Build prayer playlists"),
    createdAt: String(raw.created_at ?? ""),
    htmlUrl: String(raw.html_url ?? ""),
  };
}

export async function getAutomationInfo(): Promise<AutomationInfo> {
  const githubRepo = githubRepoSlug();
  const info: AutomationInfo = {
    githubRepo,
    githubActionsUrl: githubRepo ? githubActionsUrl(githubRepo) : null,
    cronJobUrl: cronJobUrl(),
    runs: [],
  };

  if (!githubRepo) {
    info.runsError = "Set VIGIL_GITHUB_REPO in .env.local to show GitHub Actions runs.";
    return info;
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  const url = `https://api.github.com/repos/${githubRepo}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=8`;

  try {
    const res = await fetch(url, {
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
    });

    if (!res.ok) {
      if (res.status === 404) {
        info.runsError =
          "Cannot read workflow runs — check VIGIL_GITHUB_REPO, push the workflow to GitHub, or add GITHUB_TOKEN if the repo is private.";
      } else if (res.status === 401 || res.status === 403) {
        info.runsError =
          "Cannot read workflow runs — add GITHUB_TOKEN to .env.local for a private repository.";
      } else {
        info.runsError = `GitHub API returned ${res.status}.`;
      }
      return info;
    }

    const json = (await res.json()) as { workflow_runs?: Record<string, unknown>[] };
    info.runs = (json.workflow_runs ?? []).map(mapRun);
  } catch (error) {
    info.runsError = error instanceof Error ? error.message : "Could not load GitHub Actions runs.";
  }

  return info;
}
