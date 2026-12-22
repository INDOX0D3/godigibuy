import React from "react";

export function RatingStar({ filled = true }) {
  return (
    <svg viewBox="0 0 24 24" className="rating-star" data-filled={filled}
      aria-hidden="true" focusable="false" fill="currentColor" stroke="none">
      <path d="M10.48 3.08Q12 .08 13.52 3.08L15.63 7.4L20.38 8.1Q23.73 8.6 21.3 10.96L17.86 14.3L18.67 19.04Q19.24 22.39 16.24 20.8L12 18.56L7.76 20.8Q4.76 22.39 5.33 19.04L6.14 14.3L2.7 10.96Q.27 8.6 3.62 8.1L8.37 7.4Z" />
    </svg>
  );
}
