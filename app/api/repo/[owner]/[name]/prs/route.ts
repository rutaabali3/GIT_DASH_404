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
import { PullRequest } from "@/lib/types";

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
    const cacheKey = `prs:${owner}/${name}`;

    const prs: PullRequest[] = await getCached(cacheKey, CACHE_TIMES.PRS, async () => {
      const collected: PullRequest[] = [];
      let page = 0;

      for await (const response of octokit.paginate.iterator(octokit.rest.pulls.list, {
        owner,
        repo: name,
        state: "all",
        per_page: 100,
        sort: "updated",
        direction: "desc",
      })) {
        for (const pr of response.data) {
          const state = pr.merged_at ? "merged" : (pr.state as "open" | "closed");
          const createdAt = pr.created_at;

          collected.push({
            number: pr.number,
            title: pr.title,
            state,
            author: pr.user?.login || "ghost",
            authorAvatar: pr.user?.avatar_url || "",
            createdAt,
            updatedAt: pr.updated_at,
            closedAt: pr.closed_at,
            mergedAt: pr.merged_at,
            labels: mapGitHubLabels(pr.labels),
            staleCategory: categorizeStale(createdAt, pr.state),
            daysOpen: daysSince(createdAt),
            comments: (pr as unknown as { comments?: number }).comments || 0,
            url: pr.html_url,
          });
        }
        page++;
        if (page >= 2) break;
      }

      return collected;
    });

    return NextResponse.json(prs, { headers: getCacheHeaders(CACHE_TIMES.PRS) });
  } catch (error: unknown) {
    return handleGitHubApiError(error, "Failed to fetch pull requests");
  }
}
