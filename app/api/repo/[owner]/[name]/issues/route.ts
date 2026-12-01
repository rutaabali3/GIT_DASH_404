import { NextResponse } from "next/server";
import {
  getOctokit,
  isValidGitHubSlug,
  mapGitHubLabels,
  getCacheHeaders,
  handleGitHubApiError,
} from "@/lib/github";
import { categorizeStale, daysSince } from "@/lib/stale";
import { getCached, CACHE_TIMES } from "@/lib/cache";
import { Issue } from "@/lib/types";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ owner: string; name: string }> }
) {
  try {
    const { owner, name } = await params;
    if (!isValidGitHubSlug(owner) || !isValidGitHubSlug(name)) {
      return NextResponse.json({ error: "Invalid repository owner or name" }, { status: 400 });
    }

    const octokit = getOctokit();
    const cacheKey = `issues:${owner}/${name}`;

    const issues: Issue[] = await getCached(cacheKey, CACHE_TIMES.ISSUES, async () => {
      const collected: Issue[] = [];
      let page = 0;

      // In GitHub REST API, issues endpoint returns both issues and pull requests
      for await (const response of octokit.paginate.iterator(octokit.rest.issues.listForRepo, {
        owner,
        repo: name,
        state: "all",
        per_page: 100,
        sort: "updated",
        direction: "desc",
      })) {
        for (const issue of response.data) {
          if (issue.pull_request) continue;

          const createdAt = issue.created_at;
          collected.push({
            number: issue.number,
            title: issue.title,
            state: issue.state as "open" | "closed",
            author: issue.user?.login || "ghost",
            authorAvatar: issue.user?.avatar_url || "",
            createdAt,
            updatedAt: issue.updated_at,
            closedAt: issue.closed_at || null,
            labels: mapGitHubLabels(issue.labels),
            staleCategory: categorizeStale(createdAt, issue.state),
            daysOpen: daysSince(createdAt),
            comments: issue.comments || 0,
            isPullRequest: false,
            url: issue.html_url,
          });
        }
        page++;
        if (page >= 2) break;
      }

      return collected;
    });

    return NextResponse.json(issues, { headers: getCacheHeaders(CACHE_TIMES.ISSUES) });
  } catch (error: unknown) {
    return handleGitHubApiError(error, "Failed to fetch issues");
  }
}
