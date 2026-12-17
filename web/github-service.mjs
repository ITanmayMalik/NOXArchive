/**
 * Line and file counts for one commit of a real repository, for the Development tab.
 * GET /api/github/project/{projectId}/commits/{sha}
 *
 * It answers 501 until `authorize` is supplied. That function must check the signed-in person belongs to the project and
 * return { owner, repo, token } for its linked repository, or null. Without it no repository is ever read.
 */
const ROUTE = /^\/api\/github\/project\/([A-Za-z0-9_-]{1,200})\/commits\/([0-9a-f]{40})$/;
const FILE_LIMIT = 300, CACHE_LIMIT = 500;

/** Keeps only what the app shows from GitHub's commit response: names and counts, never the changed lines. */
export function commitChanges(body) {
  const files = Array.isArray(body?.files) ? body.files : [];
  return {
    stats: { additions: Number(body?.stats?.additions) || 0, deletions: Number(body?.stats?.deletions) || 0 },
    files: files.slice(0, FILE_LIMIT).map((file) => ({ path: String(file.filename), status: String(file.status), additions: Number(file.additions) || 0, deletions: Number(file.deletions) || 0 })),
    moreFiles: Math.max(0, files.length - FILE_LIMIT),
  };
}

export function createGithubService({ authorize, fetcher = fetch } = {}) {
  const cache = new Map(); // a commit never changes, so its counts can be kept
  const reply = (response, status, body) => {
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    response.end(JSON.stringify(body));
    return true;
  };
  return {
    /** @returns {Promise<boolean>} Whether the request was for this service and has been answered. */
    async handle(request, response, url) {
      if (!url.pathname.startsWith("/api/github/")) return false;
      const match = ROUTE.exec(url.pathname);
      if (!match || request.method !== "GET") return reply(response, 404, { error: "Not found" });
      if (!authorize) return reply(response, 501, { error: "GitHub is not set up on this server." });
      const [, projectId, sha] = match;
      try {
        const link = await authorize(request, projectId);
        if (!link) return reply(response, 403, { error: "You cannot view this repository." });
        const repository = `${encodeURIComponent(link.owner)}/${encodeURIComponent(link.repo)}`, key = `${repository}@${sha}`;
        if (!cache.has(key)) {
          const answer = await fetcher(`https://api.github.com/repos/${repository}/commits/${sha}`, { headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${link.token}`, "User-Agent": "nox-archive" } });
          if (!answer.ok) return reply(response, answer.status === 404 ? 404 : 502, { error: "GitHub could not return this commit." });
          if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
          cache.set(key, commitChanges(await answer.json()));
        }
        return reply(response, 200, cache.get(key));
      } catch {
        return reply(response, 502, { error: "GitHub could not be reached." });
      }
    },
  };
}
