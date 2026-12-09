// Serves the pooleanintel bucket (clips, their pictures, reels, recordings) in place of the bucket's r2.dev test address, which is
// rate-limited and sends no caching headers. Read only: GET and HEAD, with byte ranges so players can start and seek before the whole
// file arrives. Clip files never change under the same name (a re-cut gets a new name), so phones and browsers may keep them for a year;
// everything else is kept a day. CORS matches the bucket's own rule, so the site can still read video frames (stills, following).
const ORIGINS = ["https://belliott11.github.io", "https://intel.poolean.net"];
const LONG = /^(clips|og)\//;

function cors(req, h) {
  const o = req.headers.get("Origin");
  if (o && ORIGINS.includes(o)) {
    h.set("Access-Control-Allow-Origin", o);
    h.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, ETag");
    h.append("Vary", "Origin");
  }
  return h;
}

function range(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || "");
  if (!m || (m[1] === "" && m[2] === "")) return null;
  if (m[1] === "") { const n = Math.min(Number(m[2]), size); return { offset: size - n, length: n }; }
  const start = Number(m[1]);
  const end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || end < start) return "bad";
  return { offset: start, length: end - start + 1 };
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") {
      const h = cors(req, new Headers({ "Access-Control-Allow-Methods": "GET, HEAD", "Access-Control-Allow-Headers": "*", "Access-Control-Max-Age": "3600" }));
      return new Response(null, { status: 204, headers: h });
    }
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    const key = decodeURIComponent(new URL(req.url).pathname.slice(1));
    if (!key) return new Response("Poolean Intel video files", { headers: { "Content-Type": "text/plain" } });

    const head = await env.BUCKET.head(key);
    if (!head) return new Response("Not found", { status: 404, headers: cors(req, new Headers()) });
    const size = head.size;
    const h = new Headers();
    head.writeHttpMetadata(h);
    h.set("ETag", head.httpEtag);
    h.set("Accept-Ranges", "bytes");
    h.set("Cache-Control", LONG.test(key) ? "public, max-age=31536000, immutable" : "public, max-age=86400");
    cors(req, h);
    if (req.headers.get("If-None-Match") === head.httpEtag) return new Response(null, { status: 304, headers: h });

    const r = range(req.headers.get("Range"), size);
    if (r === "bad") { h.set("Content-Range", `bytes */${size}`); return new Response(null, { status: 416, headers: h }); }
    if (req.method === "HEAD") { h.set("Content-Length", String(size)); return new Response(null, { headers: h }); }
    const obj = await env.BUCKET.get(key, r ? { range: r } : {});
    if (!obj) return new Response("Not found", { status: 404, headers: h });
    if (r) {
      h.set("Content-Range", `bytes ${r.offset}-${r.offset + r.length - 1}/${size}`);
      h.set("Content-Length", String(r.length));
      return new Response(obj.body, { status: 206, headers: h });
    }
    h.set("Content-Length", String(size));
    return new Response(obj.body, { headers: h });
  },
};
