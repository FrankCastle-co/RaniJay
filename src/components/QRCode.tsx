import React, { useMemo } from "react";

interface QRCodeProps {
  value: string;
  size?: number;
  className?: string;
}

export const QRCode: React.FC<QRCodeProps> = ({ value, size = 120, className = "" }) => {
  // Generate a pseudo-random stable grid based on the hash of the value
  const grid = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
      hash = value.charCodeAt(i) + ((hash << 5) - hash);
    }

    const matrix: boolean[][] = Array(21).fill(null).map(() => Array(21).fill(false));

    // Place Finder Patterns in Top-Left, Top-Right, Bottom-Left corners
    const placeFinder = (r: number, c: number) => {
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 7; j++) {
          const isBorder = i === 0 || i === 6 || j === 0 || j === 6;
          const isCenter = i >= 2 && i <= 4 && j >= 2 && j <= 4;
          if (isBorder || isCenter) {
            matrix[r + i][c + j] = true;
          }
        }
      }
    };

    // 21x21 grid
    placeFinder(0, 0);       // Top Left
    placeFinder(0, 14);      // Top Right
    placeFinder(14, 0);      // Bottom Left

    // Seed other blocks based on value hash
    let seed = Math.abs(hash);
    for (let r = 0; r < 21; r++) {
      for (let c = 0; c < 21; c++) {
        // Skip finder patterns
        const isTL = r < 8 && c < 8;
        const isTR = r < 8 && c > 12;
        const isBL = r > 12 && c < 8;
        if (isTL || isTR || isBL) continue;

        // Psuedo-random generation
        seed = (seed * 9301 + 49297) % 233280;
        matrix[r][c] = (seed % 2) === 0;
      }
    }

    return matrix;
  }, [value]);

  return (
    <div className={`p-3 bg-white rounded-xl shadow-inner border border-gray-100 flex items-center justify-center ${className}`} style={{ width: size + 24, height: size + 24 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 21 21"
        shapeRendering="crispEdges"
        className="text-gray-900"
      >
        <rect width="21" height="21" fill="white" />
        {grid.map((row, r) =>
          row.map((cell, c) => {
            if (!cell) return null;
            return (
              <rect
                key={`${r}-${c}`}
                x={c}
                y={r}
                width="1"
                height="1"
                fill="currentColor"
              />
            );
          })
        )}
      </svg>
    </div>
  );
};
