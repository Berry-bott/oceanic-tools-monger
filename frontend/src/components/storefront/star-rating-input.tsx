"use client";

import { useState } from "react";

interface StarRatingInputProps {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
}

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Average",
  4: "Good",
  5: "Excellent",
};

export function StarRatingInput({
  value,
  onChange,
  disabled = false,
  size = "md",
}: StarRatingInputProps) {
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);

  const displayRating = hoveredRating ?? value;

  const starSizes = {
    sm: "w-5 h-5",
    md: "w-8 h-8",
    lg: "w-10 h-10",
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="flex items-center gap-1.5"
        role="radiogroup"
        aria-label="Product rating"
        onMouseLeave={() => setHoveredRating(null)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const isFilled = star <= displayRating;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} star${star > 1 ? "s" : ""} - ${RATING_LABELS[star]}`}
              disabled={disabled}
              onClick={() => onChange(star)}
              onMouseEnter={() => setHoveredRating(star)}
              onFocus={() => setHoveredRating(star)}
              onBlur={() => setHoveredRating(null)}
              className={`p-1 rounded-lg transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-peach-dark ${
                disabled
                  ? "cursor-not-allowed opacity-50"
                  : "cursor-pointer hover:scale-120 active:scale-95"
              }`}
            >
              <svg
                className={`${starSizes[size]} transition-colors duration-150 ${
                  isFilled
                    ? "text-amber-400 fill-amber-400 drop-shadow-xs"
                    : "text-slate-300 fill-transparent hover:text-amber-300"
                }`}
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={isFilled ? "1" : "1.75"}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                />
              </svg>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 h-5">
        {displayRating > 0 ? (
          <span className="text-xs font-semibold text-charcoal flex items-center gap-1.5">
            <span className="text-amber-500 font-bold">{displayRating} / 5</span>
            <span className="text-charcoal-light font-normal">—</span>
            <span className="text-peach-dark">{RATING_LABELS[displayRating]}</span>
          </span>
        ) : (
          <span className="text-xs text-charcoal-light">Tap a star to rate</span>
        )}
      </div>
    </div>
  );
}
