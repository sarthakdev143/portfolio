// components/stage/trident-files.ts
// The crafted trident's files, with nothing else, so the page can start downloading them
// early (Stage) without pulling three.js in; bronze.ts loads them.

export const TRIDENT_FILES = {
    url: "/ocean/trident-detail.glb",
    normalMap: ["/ocean/trident-normal.avif", "/ocean/trident-normal.webp"],
    masks: ["/ocean/trident-masks.avif", "/ocean/trident-masks.webp"],
} as const;
