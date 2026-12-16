import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";

interface ArticleImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> {
  src: string;
  fallbackSrc?: string;
}

/**
 * An approved illustration with one approved replacement. When neither loads the
 * image is left out, so the card is text-led instead of showing a broken picture
 * or a generic placeholder (wrappers collapse with `empty:hidden`).
 */
export const ArticleImage = ({ src, fallbackSrc, alt, fetchPriority, ...props }: ArticleImageProps) => {
  const [activeSrc, setActiveSrc] = useState<string | null>(src);
  const previousSrc = useRef(src);
  const element = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (previousSrc.current !== src) {
      previousSrc.current = src;
      setActiveSrc(src);
    }
  }, [src]);

  const handleError = () => {
    setActiveSrc((current) => (fallbackSrc && current !== fallbackSrc ? fallbackSrc : null));
  };

  // A server-rendered image can fail before React is listening for the error.
  useEffect(() => {
    const image = element.current;
    if (image && image.complete && image.naturalWidth === 0 && image.currentSrc) handleError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSrc]);

  if (!activeSrc) return null;

  // React 18 forwards the standards-based attribute only in lowercase.
  const priorityProps = fetchPriority ? { fetchpriority: fetchPriority } : {};
  return <img {...props} {...priorityProps} ref={element} src={activeSrc} alt={alt} onError={handleError} />;
};
