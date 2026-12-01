"use client";

import React from "react";
import { Box, Button, Chip, ListItem, Typography } from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import StaleBadge from "./StaleBadge";
import { StaleCategory } from "@/lib/types";

interface StaleItemRowProps {
  id: string;
  number: number;
  title: string;
  type: "PR" | "Issue";
  daysOpen: number;
  staleCategory: StaleCategory;
  url: string;
  compact?: boolean;
}

export default function StaleItemRow({
  number,
  title,
  type,
  daysOpen,
  staleCategory,
  url,
  compact = false,
}: StaleItemRowProps) {
  return (
    <ListItem
      sx={{
        py: compact ? 0.5 : 1,
        px: compact ? 1.2 : 1.5,
        bgcolor: "background.paper",
        borderRadius: compact ? 1.5 : 2,
        border: "1px solid",
        borderColor: "divider",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 1.5,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, overflow: "hidden" }}>
        <Chip
          label={type}
          size="small"
          variant="outlined"
          sx={{ height: 20, fontSize: "0.68rem" }}
        />
        <Typography variant="caption" sx={{ fontWeight: 600, color: "text.secondary" }}>
          #{number}
        </Typography>
        <Typography
          variant="body2"
          sx={{
            fontWeight: compact ? 500 : 600,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </Typography>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: compact ? 1 : 1.5, flexShrink: 0 }}>
        <StaleBadge category={staleCategory} daysOpen={daysOpen} />
        <Button
          component="a"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          size="small"
          endIcon={<OpenInNewIcon fontSize={compact ? "inherit" : "small"} />}
          sx={compact ? { minWidth: "auto", px: 1 } : undefined}
        >
          View
        </Button>
      </Box>
    </ListItem>
  );
}
