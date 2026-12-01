import { NextResponse } from "next/server";
import {
  getOctokit,
  getAuthenticatedUser,
  isValidGitHubSlug,
  mapRepoSummary,
  getCacheHeaders,
  handleGitHubApiError,
} from "@/lib/github";
import { getCached, CACHE_TIMES } from "@/lib/cache";
import { RepoSummary } from "@/lib/types";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const username = searchParams.get("username");

    if (username && !isValidGitHubSlug(username)) {
      return NextResponse.json({ error: "Invalid username parameter" }, { status: 400 });
    }

    const octokit = getOctokit();
    const cacheKey = `repos:${username || "auth_user"}`;

    const response = await getCached(cacheKey, CACHE_TIMES.REPOS, async () => {
      // Fetch repositories and authenticated user info in parallel
      const [reposData, authUser] = username
        ? [
            await octokit.paginate(octokit.rest.repos.listForUser, {
              username,
              per_page: 100,
              sort: "updated",
            }),
            undefined,
          ]
        : await Promise.all([
            octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
              per_page: 100,
              sort: "updated",
              affiliation: "owner",
            }),
            getAuthenticatedUser().catch(() => undefined),
          ]);

      let totalStars = 0;
      let totalForks = 0;
      let totalOpenIssues = 0;

      const repos: RepoSummary[] = reposData.map((r) => {
        totalStars += r.stargazers_count || 0;
        totalForks += r.forks_count || 0;
        totalOpenIssues += r.open_issues_count || 0;
        return mapRepoSummary(r);
      });

      const userInfo = authUser
        ? {
            username: authUser.login,
            name: authUser.name || authUser.login,
            avatarUrl: authUser.avatar_url,
            followers: authUser.followers,
          }
        : undefined;

      return {
        repos,
        stats: {
          totalRepos: repos.length,
          totalStars,
          totalForks,
          totalOpenIssues,
        },
        user: userInfo,
      };
    });

    return NextResponse.json(response, { headers: getCacheHeaders(CACHE_TIMES.REPOS) });
  } catch (error: unknown) {
    return handleGitHubApiError(error, "Failed to fetch repositories");
  }
}
