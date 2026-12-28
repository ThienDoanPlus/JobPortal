import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Responsive layout hook powered by live useWindowDimensions().
 * Automatically adapts to compact phones (iPhone SE / 320-374px),
 * regular & Pro Max phones (375-767px), landscape mode, and tablets (>= 768px).
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const isUltraSmall = width < 350;
    const isCompact = width < 375;
    const isTablet = width >= 768;
    const isLandscape = width > height;

    const horizontalPadding = isCompact ? 10 : isTablet ? 24 : 14;
    const jobColumns = isTablet ? 2 : 1;
    const kpiCardWidth = isUltraSmall ? '100%' : isTablet ? '23.5%' : '48%';
    const formMaxWidth = isTablet ? 600 : undefined;
    const contentMaxWidth = isTablet ? 1080 : undefined;

    // Compare table columns fit comfortably from iPhone SE (375px) to iPad
    const compareLabelWidth = isCompact ? 92 : isTablet ? 130 : 108;
    const compareJobWidth = isTablet
      ? Math.min(260, Math.floor((width - compareLabelWidth - 56) / 3))
      : Math.max(165, Math.min(215, Math.floor(width * 0.54)));

    const scaleFont = (size) => {
      if (isCompact) return Math.round(size * 0.92);
      if (isTablet) return Math.round(size * 1.06);
      return size;
    };

    return {
      width,
      height,
      isUltraSmall,
      isCompact,
      isTablet,
      isLandscape,
      horizontalPadding,
      jobColumns,
      kpiCardWidth,
      formMaxWidth,
      contentMaxWidth,
      compareLabelWidth,
      compareJobWidth,
      scaleFont,
      centeredContentStyle: contentMaxWidth
        ? { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center' }
        : { width: '100%' },
      centeredFormStyle: formMaxWidth
        ? { width: '100%', maxWidth: formMaxWidth, alignSelf: 'center' }
        : { width: '100%' },
    };
  }, [width, height]);
}
