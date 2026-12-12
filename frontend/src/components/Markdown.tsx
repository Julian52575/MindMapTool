import { useEffect, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { imageNameFromUrl, isSafeLink } from "../model/notes";
import type { StoredImage } from "../storage/record";

interface Props {
  text: string;
  images: Record<string, StoredImage>;
}

/**
 * A note, rendered without raw HTML (D29, D36): images only from the map's
 * images/ folder, links only http(s).
 */
export function Markdown({ text, images }: Props) {
  const urls = useMemo(() => {
    const out = new Map<string, string>();
    for (const [name, img] of Object.entries(images)) out.set(name, URL.createObjectURL(new Blob([img.data], { type: img.type })));
    return out;
  }, [images]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={(url, key) => {
          if (key === "src") {
            const name = imageNameFromUrl(url);
            return (name && urls.get(name)) || "";
          }
          return isSafeLink(url) ? url : "";
        }}
        components={{
          a: ({ href, children }) =>
            href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ src, alt }) => (src ? <img src={String(src)} alt={alt ?? ""} /> : <span className="missing-image">[{alt || "image"}]</span>),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
