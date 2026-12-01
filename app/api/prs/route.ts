import { NextResponse } from "next/server";
import {
  getOctokit,
  getAuthenticatedUser,
  mapGitHubLabels,
  getCacheHeaders,
  handleGitHubApiError,
} from "@/lib/github";
import { categorizeStale, daysSince } from "@/lib/stale";
import { getCached, CACHE_TIMES } from "@/lib/cache";
import { PullRequest } from "@/lib/types";

const VALID_PR_STATES = new Set(["open", "closed", "all"]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const state = searchParams.get("state") || "open";
    if (!VALID_PR_STATES.has(state)) {
      return NextResponse.json(
        { error: "Invalid state parameter. Must be 'open', 'closed', or 'all'." },
        { status: 400 }
      );
    }

    const octokit = getOctokit();

    // Fetch cached authenticated user info
    const user = await getAuthenticatedUser();
    const username = user.login;

    const cacheKey = `prs:${username}:${state}`;

    const result = await getCached(cacheKey, CACHE_TIMES.PRS, async () => {
      // Search for all PRs in the user's repositories
      const stateQuery = state === "all" ? "" : `state:${state}`;
      const q = `type:pr user:${username} ${stateQuery}`.trim();

      const { data: searchResults } = await octokit.rest.search.issuesAndPullRequests({
        q,
        sort: "updated",
        order: "desc",
        per_page: 100,
      });

      const prs: PullRequest[] = searchResults.items.map((item) => {
        const isMerged = !!item.pull_request?.merged_at;
        const prState = isMerged ? "merged" : (item.state as "open" | "closed");
        const createdAt = item.created_at;

        const repoFullName = item.repository_url
          ? item.repository_url.split("/").slice(-2).join("/")
          : undefined;

        return {
          number: item.number,
          title: item.title,
          state: prState,
          author: item.user?.login || username,
          authorAvatar: item.user?.avatar_url || "",
          createdAt,
          updatedAt: item.updated_at,
          closedAt: item.closed_at,
          mergedAt: item.pull_request?.merged_at || null,
          labels: mapGitHubLabels(item.labels),
          staleCategory: categorizeStale(createdAt, item.state),
          daysOpen: daysSince(createdAt),
          comments: item.comments || 0,
          url: item.html_url,
          repo: repoFullName,
        };
      });

      return {
        total: searchResults.total_count,
        prs,
      };
    });

    return NextResponse.json(result, { headers: getCacheHeaders(CACHE_TIMES.PRS) });
  } catch (error: unknown) {
    return handleGitHubApiError(error, "Failed to fetch user pull requests");
  }
}
