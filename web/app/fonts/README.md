# Vendored fonts

`GeistPixel-Regular.ttf` is Geist Pixel, from the Geist family published by
Vercel under the SIL Open Font License 1.1, fetched from Google Fonts.

It is committed here rather than loaded from a CDN for two reasons: the demo is
screen-recorded and must not depend on a third-party request completing, and
Next's bundled Google Fonts index does not yet carry this family, so
`next/font/google` cannot resolve it. `next/font/local` self-hosts it with no
flash and no silent fallback.

Bricolage Grotesque and JetBrains Mono come through `next/font/google`, which
self-hosts them at build time.
