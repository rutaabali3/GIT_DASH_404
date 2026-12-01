import { NextResponse } from "next/server";
import {
  getOctokit,
  isValidGitHubSlug,
  mapRepoSummary,
  getCacheHeaders,
  handleGitHubApiError,
} from "@/lib/github";
import { getCached, CACHE_TIMES } from "@/lib/cache";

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
    const cacheKey = `repo:${owner}/${name}`;

    const repo = await getCached(cacheKey, CACHE_TIMES.REPO_STATS, async () => {
      const { data: r } = await octokit.rest.repos.get({
        owner,
        repo: name,
      });
      return mapRepoSummary(r);
    });

    return NextResponse.json(repo, { headers: getCacheHeaders(CACHE_TIMES.REPO_STATS) });
  } catch (error: unknown) {
    return handleGitHubApiError(error, "Failed to fetch repository");
  }
}
