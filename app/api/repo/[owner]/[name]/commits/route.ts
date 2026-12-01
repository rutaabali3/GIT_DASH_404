import { NextResponse } from "next/server";
import {
  getOctokit,
  isValidGitHubSlug,
  getCacheHeaders,
  handleGitHubApiError,
} from "@/lib/github";
import { getCached, CACHE_TIMES } from "@/lib/cache";
import { Commit } from "@/lib/types";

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
    const cacheKey = `commits:${owner}/${name}`;

    const commits: Commit[] = await getCached(cacheKey, CACHE_TIMES.COMMITS, async () => {
      const { data: commitsData } = await octokit.rest.repos.listCommits({
        owner,
        repo: name,
        per_page: 50,
      });

      return commitsData.map((c) => ({
        sha: c.sha,
        shortSha: c.sha.substring(0, 7),
        message: c.commit.message,
        author: c.author?.login || c.commit.author?.name || "Unknown",
        authorAvatar: c.author?.avatar_url || "",
        date: c.commit.author?.date || new Date().toISOString(),
        url: c.html_url,
      }));
    });

    return NextResponse.json(commits, { headers: getCacheHeaders(CACHE_TIMES.COMMITS) });
  } catch (error: unknown) {
    return handleGitHubApiError(error, "Failed to fetch commits");
  }
}
