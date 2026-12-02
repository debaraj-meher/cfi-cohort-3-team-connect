"use client";

import { useState } from "react";

const AVATAR_GRADIENTS = [
  "from-indigo-600 to-blue-600",
  "from-violet-600 to-indigo-600",
  "from-blue-600 to-cyan-600",
  "from-teal-600 to-cyan-600",
  "from-indigo-500 to-violet-600",
  "from-royal-600 to-indigo-700",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function hashColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const palette = [
    "from-indigo-600 to-blue-600",
    "from-violet-600 to-indigo-600",
    "from-blue-600 to-cyan-500",
    "from-teal-600 to-cyan-600",
    "from-indigo-500 to-violet-600",
  ];
  return palette[h % palette.length];
}

export function StudentAvatar({
  name,
  photoUrl,
  size = "md",
  className = "",
}: {
  name: string;
  photoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  const sizeMap = {
    xs: "h-7 w-7 text-[10px]",
    sm: "h-9 w-9 text-xs",
    md: "h-11 w-11 text-sm",
    lg: "h-14 w-14 text-base",
    xl: "h-20 w-20 text-xl",
  };

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={name}
        onError={() => setImgError(true)}
        className={`${sizeMap[size]} shrink-0 rounded-full border border-slate-200 object-cover shadow-xs ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeMap[size]} inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${hashColor(
        name
      )} font-bold text-white shadow-xs ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}

export function TeamAvatar({
  teamNumber,
  name,
  size = "md",
}: {
  teamNumber: number;
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const palette = AVATAR_GRADIENTS[teamNumber % AVATAR_GRADIENTS.length];
  const sizeMap = {
    sm: "h-9 w-9 text-xs rounded-xl",
    md: "h-11 w-11 text-sm rounded-xl",
    lg: "h-12 w-12 text-base rounded-2xl",
  };

  return (
    <div
      title={name}
      className={`${sizeMap[size]} inline-flex shrink-0 items-center justify-center bg-gradient-to-br ${palette} font-bold text-white shadow-xs`}
    >
      T{String(teamNumber).padStart(2, "0")}
    </div>
  );
}
