import { Octokit } from "@octokit/rest";
import { NextResponse } from "next/server";
import { getCached, CACHE_TIMES } from "@/lib/cache";
import { Label, RepoSummary } from "@/lib/types";

let octokitInstance: Octokit | null = null;

const GITHUB_SLUG_REGEX = /^[a-zA-Z0-9._-]+$/;

export function isValidGitHubSlug(value: string): boolean {
  return Boolean(value) && value.length <= 100 && GITHUB_SLUG_REGEX.test(value);
}

export function getCacheHeaders(maxAgeSeconds: number): HeadersInit {
  return {
    "Cache-Control": `private, max-age=${maxAgeSeconds}, stale-while-revalidate=${Math.floor(maxAgeSeconds / 2)}`,
  };
}

export function getOctokit(): Octokit {
  if (octokitInstance) return octokitInstance;

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error(
      "GITHUB_TOKEN is not configured in environment variables. Please add your GitHub Personal Access Token to .env.local."
    );
  }

  octokitInstance = new Octokit({
    auth: token,
  });

  return octokitInstance;
}

export async function getAuthenticatedUser() {
  return getCached("auth_user", CACHE_TIMES.USER, async () => {
    const octokit = getOctokit();
    const { data } = await octokit.rest.users.getAuthenticated();
    return data;
  });
}

type RawLabel = string | { name?: string | null; color?: string | null; description?: string | null };

export function mapGitHubLabels(labels: RawLabel[] | undefined): Label[] {
  return (labels || []).map((l) => {
    if (typeof l === "string") {
      return { name: l, color: "cccccc", description: null };
    }
    return {
      name: l.name || "",
      color: l.color || "cccccc",
      description: l.description || null,
    };
  });
}

export interface RawRepoData {
  owner: { login: string } | null;
  name: string;
  full_name: string;
  description: string | null;
  language?: string | null;
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
  private: boolean;
  fork: boolean;
  archived?: boolean;
  updated_at?: string | null;
  pushed_at?: string | null;
  html_url: string;
}

export function mapRepoSummary(r: RawRepoData): RepoSummary {
  return {
    owner: r.owner?.login || "",
    name: r.name,
    fullName: r.full_name,
    description: r.description || null,
    language: r.language || null,
    stars: r.stargazers_count || 0,
    forks: r.forks_count || 0,
    openIssues: r.open_issues_count || 0,
    isPrivate: r.private,
    isFork: r.fork,
    isArchived: r.archived || false,
    updatedAt: r.updated_at || new Date().toISOString(),
    pushedAt: r.pushed_at || new Date().toISOString(),
    url: r.html_url,
  };
}

export function handleGitHubApiError(error: unknown, fallbackMessage: string) {
  const err = error as {
    message?: string;
    status?: number;
    response?: { headers?: Record<string, string | undefined> };
  };
  const status = err.status || 500;

  if (status === 403 || status === 429) {
    const resetHeader = err.response?.headers?.["x-ratelimit-reset"];
    const resetAt = resetHeader
      ? new Date(Number(resetHeader) * 1000).toLocaleTimeString()
      : null;
    const message = resetAt
      ? `GitHub API rate limit exceeded. Resets at ${resetAt}.`
      : "GitHub API rate limit or permission error.";
    return NextResponse.json({ error: message }, { status });
  }

  const isDev = process.env.NODE_ENV !== "production";
  const message =
    status === 404
      ? "Requested GitHub resource was not found."
      : isDev && err.message
        ? err.message
        : fallbackMessage;

  return NextResponse.json({ error: message }, { status });
}
