import { NextResponse } from "next/server";
import {
  getOctokit,
  isValidGitHubSlug,
  getCacheHeaders,
  handleGitHubApiError,
} from "@/lib/github";
import { getCached, CACHE_TIMES } from "@/lib/cache";
import { UserProfile } from "@/lib/types";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await params;
    if (!isValidGitHubSlug(username)) {
      return NextResponse.json({ error: "Invalid username parameter" }, { status: 400 });
    }

    const octokit = getOctokit();
    const cacheKey = `user:${username}`;

    const profile = await getCached(cacheKey, CACHE_TIMES.USER, async () => {
      const [{ data: user }, repos, openPRs] = await Promise.all([
        octokit.rest.users.getByUsername({ username }),
        octokit.paginate(octokit.rest.repos.listForUser, {
          username,
          per_page: 100,
          type: "owner",
          sort: "updated",
        }),
        octokit.rest.search
          .issuesAndPullRequests({
            q: `type:pr user:${username} state:open`,
            per_page: 1,
          })
          .then((res) => res.data.total_count)
          .catch(() => 0),
      ]);

      let totalStars = 0;
      let totalIssues = 0;

      for (const repo of repos) {
        totalStars += repo.stargazers_count || 0;
        totalIssues += repo.open_issues_count || 0;
      }

      return {
        username: user.login,
        avatarUrl: user.avatar_url,
        name: user.name || user.login,
        bio: user.bio || "",
        publicRepos: user.public_repos,
        totalStars,
        followers: user.followers,
        following: user.following,
        openIssues: totalIssues,
        openPRs,
        profileUrl: user.html_url,
      } as UserProfile;
    });

    return NextResponse.json(profile, { headers: getCacheHeaders(CACHE_TIMES.USER) });
  } catch (error: unknown) {
    return handleGitHubApiError(error, "Failed to fetch user profile");
  }
}
