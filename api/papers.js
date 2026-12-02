// GET  /api/papers                      — {map: {key: tên bài}, list: [tên bài...]}
// POST /api/papers {key, paper}          — gắn / đổi tên bài báo cho máy (paper rỗng = bỏ gắn)
// POST /api/papers {rename: {from, to}}  — đổi tên một bài báo ở mọi máy
// POST /api/papers {forget: name}        — bỏ một tên khỏi danh sách gợi ý (không đụng tới máy đã gắn)
import { K, checkEnv, isViewer, paperMap, pipeline, readBody, send } from "./_lib.js";

const clean = v => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 200);

export default async function handler(req, res) {
  if (!checkEnv(res)) return;
  if (!isViewer(req)) return send(res, 401, { error: "unauthorized" });
  try {
    if (req.method === "GET") return send(res, 200, await paperMap());
    if (req.method !== "POST") return send(res, 405, { error: "method" });
    const b = await readBody(req);
    if (b.rename) {
      const from = clean(b.rename.from), to = clean(b.rename.to);
      if (!from || !to) return send(res, 400, { error: "from/to" });
      const { map } = await paperMap();
      const cmds = Object.entries(map).filter(([, v]) => v === from).map(([k]) => ["HSET", K.paper, k, to]);
      cmds.push(["SREM", K.papers, from], ["SADD", K.papers, to]);
      await pipeline(cmds);
      return send(res, 200, { ok: true, ...(await paperMap()) });
    }
    if (b.forget) {
      await pipeline([["SREM", K.papers, clean(b.forget)]]);
      return send(res, 200, { ok: true, ...(await paperMap()) });
    }
    const key = String(b.key || "");
    if (!/^[im]:[\w.\-]{1,80}$/.test(key)) return send(res, 400, { error: "key" });
    const paper = clean(b.paper);
    await pipeline(paper ? [["HSET", K.paper, key, paper], ["SADD", K.papers, paper]] : [["HDEL", K.paper, key]]);
    return send(res, 200, { ok: true, ...(await paperMap()) });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
}
