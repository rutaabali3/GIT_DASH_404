"use client";

import React, { useState, useMemo } from "react";
import {
  Card,
  Typography,
  Box,
  Collapse,
  IconButton,
  List,
  Chip,
  Button,
} from "@mui/material";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import FolderSpecialOutlinedIcon from "@mui/icons-material/FolderSpecialOutlined";
import StaleItemRow from "../repo/StaleItemRow";
import { StaleItem } from "@/lib/types";

interface StaleCalloutsProps {
  items: StaleItem[];
}

export default function StaleCallouts({ items }: StaleCalloutsProps) {
  const [expanded, setExpanded] = useState(true);
  const [showAll, setShowAll] = useState(false);

  // Group stale items by repository and tally severity counts in one pass
  const { groupedByRepo, count90, count60, count30 } = useMemo(() => {
    const map = new Map<string, StaleItem[]>();
    let c90 = 0;
    let c60 = 0;
    let c30 = 0;

    for (const item of items) {
      if (item.staleCategory === "stale-90") c90++;
      else if (item.staleCategory === "stale-60") c60++;
      else if (item.staleCategory === "stale-30") c30++;

      const list = map.get(item.repo) || [];
      list.push(item);
      map.set(item.repo, list);
    }

    const grouped = Array.from(map.entries()).sort((a, b) => {
      const maxA = Math.max(...a[1].map((i) => i.daysOpen));
      const maxB = Math.max(...b[1].map((i) => i.daysOpen));
      return maxB - maxA;
    });

    return { groupedByRepo: grouped, count90: c90, count60: c60, count30: c30 };
  }, [items]);

  if (!items || items.length === 0) return null;

  const displayedGroups = showAll ? groupedByRepo : groupedByRepo.slice(0, 4);

  return (
    <Card
      variant="outlined"
      sx={{
        mb: 4,
        borderColor: count90 > 0 ? "error.main" : "warning.main",
        bgcolor: count90 > 0 ? "rgba(207, 34, 46, 0.04)" : "rgba(210, 153, 34, 0.04)",
      }}
    >
      <Box
        sx={{
          p: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
        }}
        onClick={() => setExpanded(!expanded)}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <WarningAmberRoundedIcon
            sx={{
              color: count90 > 0 ? "error.main" : "warning.main",
              fontSize: 28,
            }}
          />
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Items Needing Attention ({items.length})
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Open PRs and issues lingering across your repositories
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {count90 > 0 && (
            <Chip
              label={`${count90} > 90d`}
              size="small"
              sx={{ bgcolor: "error.main", color: "white", fontWeight: 700 }}
            />
          )}
          {count60 > 0 && (
            <Chip
              label={`${count60} > 60d`}
              size="small"
              sx={{ bgcolor: "#ED6C02", color: "white", fontWeight: 700 }}
            />
          )}
          {count30 > 0 && (
            <Chip
              label={`${count30} > 30d`}
              size="small"
              sx={{ bgcolor: "#F59E0B", color: "black", fontWeight: 700 }}
            />
          )}
          <IconButton size="small">
            {expanded ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </Box>
      </Box>

      <Collapse in={expanded}>
        <Box sx={{ px: 2, pb: 2, pt: 0 }}>
          {displayedGroups.map(([repoName, repoItems]) => (
            <Box key={repoName} sx={{ mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.8, mb: 1, px: 0.5 }}>
                <FolderSpecialOutlinedIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {repoName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  ({repoItems.length})
                </Typography>
              </Box>

              <List disablePadding sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {repoItems.map((item) => (
                  <StaleItemRow
                    key={item.id}
                    id={item.id}
                    number={item.number}
                    title={item.title}
                    type={item.type}
                    daysOpen={item.daysOpen}
                    staleCategory={item.staleCategory}
                    url={item.url}
                  />
                ))}
              </List>
            </Box>
          ))}

          {groupedByRepo.length > 4 && (
            <Box sx={{ display: "flex", justifyContent: "center", pt: 1 }}>
              <Button
                variant="text"
                size="small"
                onClick={() => setShowAll(!showAll)}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                {showAll ? "Show Less" : `Show All Repositories (${groupedByRepo.length})`}
              </Button>
            </Box>
          )}
        </Box>
      </Collapse>
    </Card>
  );
}
