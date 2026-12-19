import React, { useEffect, useRef, useState } from 'react';

export interface SmartProductImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'className'> {
  /** Base class applied in both portrait and landscape modes (e.g. sizing/transitions) */
  className?: string;
  /** Extra classes when image is portrait/square (default: 'object-cover object-top') */
  coverClassName?: string;
  /** Extra classes when image is landscape/wide or forceContain is true */
  containClassName?: string;
  /** Natural width/height ratio above which image switches to contain mode (default: 1.05) */
  wideThreshold?: number;
  /** Always render with object-contain regardless of orientation */
  forceContain?: boolean;
  /** Optional callback whenever detected orientation changes */
  onOrientationChange?: (isWide: boolean) => void;
}

/**
 * Automatically switches between full-bleed object-cover (for portrait/square shots)
 * and uncropped object-contain (for landscape multi-item/group shots) so wide photos
 * never slice off outer items inside portrait product cards or banners.
 */
export function SmartProductImage({
  src,
  className = 'h-full w-full',
  coverClassName = 'object-cover object-top',
  containClassName = 'object-contain object-center p-1.5',
  wideThreshold = 1.05,
  forceContain = false,
  onOrientationChange,
  onLoad,
  alt = '',
  ...rest
}: SmartProductImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [isWide, setIsWide] = useState(false);

  const measure = (img: HTMLImageElement | null) => {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    const wide = img.naturalWidth / img.naturalHeight > wideThreshold;
    setIsWide((prev) => {
      if (prev !== wide) onOrientationChange?.(wide);
      return wide;
    });
  };

  useEffect(() => {
    setIsWide(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      measure(el);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, wideThreshold]);

  const useContain = forceContain || isWide;

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      onLoad={(e) => {
        measure(e.currentTarget);
        onLoad?.(e);
      }}
      className={`${className} ${useContain ? containClassName : coverClassName}`}
      {...rest}
    />
  );
}
