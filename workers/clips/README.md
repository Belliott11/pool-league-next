# pooleanintel-clips

A Cloudflare Worker in the editor's account that serves the `pooleanintel` R2 bucket (clips, their pictures, reels, recordings) in place of
the bucket's `r2.dev` address, which is rate-limited and sends no caching headers. Read only, with byte ranges, the bucket's CORS origins, and
`Cache-Control` (a year for `clips/`, a day for the rest). Free plan: 100,000 requests a day.

Deploy (needs a token with Workers Scripts: Edit) by uploading `worker.js` as an ES module with an `r2_bucket` binding `BUCKET` to
`pooleanintel`, then turning on its workers.dev route.
