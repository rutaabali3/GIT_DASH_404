"use client";

import React, { useEffect, useState, useCallback, useRef, useSyncExternalStore } from "react";
import { Box, Typography, Button, Alert } from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import StatStrip from "@/components/dashboard/StatStrip";
import RepoGrid from "@/components/dashboard/RepoGrid";
import StaleCallouts from "@/components/dashboard/StaleCallouts";
import { StatStripSkeleton, RepoGridSkeleton } from "@/components/shared/LoadingSkeleton";
import ErrorState from "@/components/shared/ErrorState";
import { ReposResponse, UserProfile, RepoSummary, StaleItem } from "@/lib/types";

const LOCAL_STORAGE_REPOS_KEY = "gitdash_cached_repos_v1";

interface CachedDashboard {
  reposData?: ReposResponse | null;
  profile?: Partial<UserProfile> | null;
  openPRs?: number;
  staleItems?: StaleItem[];
}

const emptySubscribe = () => () => {};
let cachedSnapshotStr: string | null = null;
let cachedSnapshotObj: CachedDashboard | null = null;

function getClientCachedSnapshot(): CachedDashboard | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_REPOS_KEY);
    if (!raw) return null;
    if (raw !== cachedSnapshotStr) {
      cachedSnapshotStr = raw;
      cachedSnapshotObj = JSON.parse(raw) as CachedDashboard;
    }
    return cachedSnapshotObj;
  } catch {
    return null;
  }
}

function getServerSnapshot(): CachedDashboard | null {
  return null;
}

export default function DashboardPage() {
  const cached = useSyncExternalStore(emptySubscribe, getClientCachedSnapshot, getServerSnapshot);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [partialWarning, setPartialWarning] = useState<string | null>(null);
  const [reposData, setReposData] = useState<ReposResponse | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [openPRs, setOpenPRs] = useState<number | null>(null);
  const [staleItems, setStaleItems] = useState<StaleItem[] | null>(null);

  const activeControllerRef = useRef<AbortController | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    const warnings: string[] = [];

    // Fire all 3 dashboard requests in parallel
    const reposPromise = fetch("/api/repos", { signal });

    let nextOpenPRs: number | undefined;
    const prsPromise = fetch("/api/prs?state=open", { signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load open PRs");
        const prsData = await res.json();
        const count = prsData.total ?? (prsData.prs?.length || 0);
        nextOpenPRs = count;
        setOpenPRs(count);
      })
      .catch((err) => {
        if ((err as Error).name !== "AbortError") {
          warnings.push("open PR counts");
        }
      });

    let latestStaleMap: Record<string, { stale30: number; stale60: number; stale90: number }> | null = null;
    let nextStaleItems: StaleItem[] | undefined;
    const stalePromise = fetch("/api/stale", { signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load stale items");
        const staleData = await res.json();
        const items: StaleItem[] = staleData.items || [];
        const staleMap: Record<string, { stale30: number; stale60: number; stale90: number }> =
          staleData.repoStaleMap || {};
        latestStaleMap = staleMap;
        nextStaleItems = items;

        setStaleItems(items);
        setReposData((curr) => {
          if (!curr) return curr;
          return {
            ...curr,
            repos: curr.repos.map((r) => ({
              ...r,
              staleCount: staleMap[r.fullName],
            })),
          };
        });
      })
      .catch((err) => {
        if ((err as Error).name !== "AbortError") {
          warnings.push("stale items");
        }
      });

    try {
      const reposRes = await reposPromise;
      if (!reposRes.ok) {
        const data = await reposRes.json().catch(() => ({}));
        throw new Error(data.error || "Failed to load repositories");
      }
      const reposJson: ReposResponse = await reposRes.json();

      const annotatedRepos: ReposResponse = {
        ...reposJson,
        repos: reposJson.repos.map((r) => ({
          ...r,
          staleCount: latestStaleMap?.[r.fullName],
        })),
      };

      setError(null);
      setReposData((prev) => {
        const prevStaleMap = new Map<string, RepoSummary["staleCount"]>();
        prev?.repos.forEach((r) => {
          if (r.staleCount) prevStaleMap.set(r.fullName, r.staleCount);
        });

        return {
          ...annotatedRepos,
          repos: annotatedRepos.repos.map((r) => ({
            ...r,
            staleCount: r.staleCount ?? prevStaleMap.get(r.fullName),
          })),
        };
      });

      const nextProfile: UserProfile | null = reposJson.user
        ? {
            username: reposJson.user.username,
            name: reposJson.user.name,
            avatarUrl: reposJson.user.avatarUrl,
            bio: "",
            publicRepos: reposJson.stats.totalRepos,
            totalStars: reposJson.stats.totalStars,
            followers: reposJson.user.followers,
            following: 0,
            openIssues: reposJson.stats.totalOpenIssues,
            openPRs: 0,
            profileUrl: `https://github.com/${reposJson.user.username}`,
          }
        : null;

      if (nextProfile) {
        setProfile(nextProfile);
      }

      await Promise.allSettled([prsPromise, stalePromise]);
      if (signal?.aborted) return;

      setPartialWarning(
        warnings.length > 0 ? `Some metrics could not be loaded (${warnings.join(", ")}).` : null
      );
      setLoading(false);

      // Persist complete snapshot to localStorage in a single write
      const finalRepos: ReposResponse = latestStaleMap
        ? {
            ...reposJson,
            repos: reposJson.repos.map((r) => ({
              ...r,
              staleCount: latestStaleMap?.[r.fullName],
            })),
          }
        : annotatedRepos;

      try {
        localStorage.setItem(
          LOCAL_STORAGE_REPOS_KEY,
          JSON.stringify({
            reposData: finalRepos,
            profile: nextProfile,
            openPRs: nextOpenPRs ?? 0,
            staleItems: nextStaleItems ?? [],
          })
        );
      } catch {
        // Ignore storage quota
      }
    } catch (err: unknown) {
      if ((err as Error).name === "AbortError") return;
      const e = err as Error;
      setError(e.message || "An unexpected error occurred.");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    activeControllerRef.current = controller;
    void Promise.resolve().then(() => loadData(controller.signal));
    return () => controller.abort();
  }, [loadData]);

  const handleRefresh = () => {
    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;
    setLoading(true);
    setError(null);
    setPartialWarning(null);
    void loadData(controller.signal);
  };

  const displayReposData = reposData ?? cached?.reposData ?? null;
  const displayProfile = profile ?? (cached?.profile as UserProfile | null) ?? null;
  const displayOpenPRs = openPRs ?? cached?.openPRs ?? 0;
  const displayStaleItems = staleItems ?? cached?.staleItems ?? [];

  return (
    <Box>
      {/* Top Header */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", sm: "center" },
          flexDirection: { xs: "column", sm: "row" },
          gap: 2,
          mb: 4,
        }}
      >
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, letterSpacing: "-0.02em" }}>
            Overview
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {displayProfile
              ? `Welcome back, ${displayProfile.name || displayProfile.username}`
              : "Your GitHub command center"}
          </Typography>
        </Box>

        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={handleRefresh}
          disabled={loading && !displayReposData}
          size="small"
        >
          Refresh
        </Button>
      </Box>

      {partialWarning && (
        <Alert severity="warning" sx={{ mb: 3 }} onClose={() => setPartialWarning(null)}>
          {partialWarning}
        </Alert>
      )}

      {/* Main Content */}
      {error && !displayReposData ? (
        <ErrorState message={error} onRetry={handleRefresh} />
      ) : loading && !displayReposData ? (
        <>
          <StatStripSkeleton />
          <RepoGridSkeleton />
        </>
      ) : (
        <>
          {displayReposData && (
            <StatStrip
              stats={{
                totalRepos: displayReposData.stats.totalRepos,
                totalStars: displayReposData.stats.totalStars,
                totalOpenIssues: displayReposData.stats.totalOpenIssues,
                totalOpenPRs: displayOpenPRs,
                totalForks: displayReposData.stats.totalForks,
                followers: displayProfile?.followers || 0,
              }}
            />
          )}

          {/* Stale Alert Callouts */}
          <StaleCallouts items={displayStaleItems} />

          {/* Repositories Grid */}
          {displayReposData && <RepoGrid repos={displayReposData.repos} />}
        </>
      )}
    </Box>
  );
}
