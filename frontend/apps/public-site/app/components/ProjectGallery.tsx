"use client";

import { useEffect, useRef, useState } from "react";

import { IconClose } from "./icons";

interface GalleryImage {
  url: string;
  caption: string;
  alt: string;
}

export function ProjectGallery({
  images,
  analyticsEvent = "project_gallery_open",
  dialogLabel = "Gallery",
}: {
  images: GalleryImage[];
  analyticsEvent?: string;
  dialogLabel?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (active === null) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
      if (event.key === "ArrowRight") setActive((active + 1) % images.length);
      if (event.key === "ArrowLeft")
        setActive((active - 1 + images.length) % images.length);
      if (event.key === "Tab") {
        event.preventDefault();
        closeButton.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active, images.length]);

  useEffect(() => {
    if (active === null) opener.current?.focus();
  }, [active]);

  if (!images.length) return null;
  const activeImage = active === null ? null : images[active];
  return (
    <>
      <div className="project-gallery">
        {images.map((image, index) => (
          <button
            type="button"
            key={`${image.url}-${index}`}
            onClick={(event) => {
              opener.current = event.currentTarget;
              setActive(index);
            }}
            aria-label={image.caption || image.alt}
            data-analytics-event={analyticsEvent}
          >
            <img
              src={image.url}
              alt={image.alt}
              loading="lazy"
              width={720}
              height={480}
            />
          </button>
        ))}
      </div>
      {activeImage ? (
        <div
          className="project-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={dialogLabel}
        >
          <button
            ref={closeButton}
            type="button"
            onClick={() => setActive(null)}
            aria-label="Close"
          >
            <IconClose size={22} />
          </button>
          <figure>
            <img src={activeImage.url} alt={activeImage.alt} />
            {activeImage.caption ? (
              <figcaption>{activeImage.caption}</figcaption>
            ) : null}
          </figure>
        </div>
      ) : null}
    </>
  );
}
