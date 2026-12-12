import { describe, it, expect, vi, beforeEach } from "vitest";
import { createServerAdapter, createDemoAdapter, selectAdapter, UnavailableError, AuthError, ShapeError, parseSession, parseLink } from "./github-adapter.js";
import { isRepoName, linkRepo, unlinkRepo, ownedProjects, projectRepo, githubStatus, repoUrl, SAMPLE_REPO } from "./github-model.js";

const ws = () => ({ projects: [{ id: "a", name: "A", owner: "You" }, { id: "b", name: "B", owner: "Maya Chen" }, { id: "c", name: "C", owner: "You", githubRepo: { fullName: "x/y", visibility: "public", linkedBy: "me", linkedAt: 1 } }] });
const res = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
beforeEach(() => localStorage.clear());

describe("repo name validation", () => {
  it("accepts owner/name only", () => {
    expect(isRepoName("nox-demo/website-relaunch")).toBe(true);
    for (const bad of ["a", "a/b/c", "a b/c", "../x", "a/..", "<script>/x", "a/" + "x".repeat(101), "", null, 5]) expect(isRepoName(bad)).toBe(false);
  });
  it("links only https://github.com", () => { expect(repoUrl("a/b")).toBe("https://github.com/a/b"); expect(repoUrl("a/..")).toBe(""); });
});
describe("one repository per project and owner gating", () => {
  it("lists only owned projects", () => { expect(ownedProjects(ws()).map((p) => p.id)).toEqual(["a", "c"]); });
  it("links a repo and refuses a second without replace", () => {
    const w = ws();
    expect(linkRepo(w, "a", SAMPLE_REPO, { linkedBy: "nox-demo" }).ok).toBe(true);
    expect(projectRepo(w.projects[0]).fullName).toBe(SAMPLE_REPO.fullName);
    const again = linkRepo(w, "a", { fullName: "o/p", visibility: "private" }, { linkedBy: "nox-demo" });
    expect(again.ok).toBe(false); expect(again.error).toMatch(/already has a repository/);
    expect(linkRepo(w, "a", { fullName: "o/p", visibility: "private" }, { linkedBy: "nox-demo", replace: true }).ok).toBe(true);
    expect(w.projects[0].githubRepo.visibility).toBe("private");
  });
  it("refuses non-owners and bad names", () => {
    const w = ws();
    expect(linkRepo(w, "b", SAMPLE_REPO, { linkedBy: "u" }).error).toMatch(/owner/);
    expect(unlinkRepo(w, "b").ok).toBe(false);
    expect(linkRepo(w, "a", { fullName: "bad name/x", visibility: "public" }, { linkedBy: "u" }).ok).toBe(false);
    expect(w.projects[0].githubRepo).toBeUndefined();
  });
  it("disconnects and summarises", () => {
    const w = ws(); expect(githubStatus(w)).toMatchObject({ connected: true, repos: ["x/y"], login: "me" });
    expect(unlinkRepo(w, "c").ok).toBe(true); expect(w.projects[2].githubRepo).toBeNull(); expect(githubStatus(w).connected).toBe(false);
  });
});
describe("adapter selection", () => {
  const server = (impl) => ({ kind: "server", session: impl });
  it("uses the sample adapter in demo mode without touching the server", async () => {
    const s = vi.fn(); const r = await selectAdapter({ demo: true, server: server(s) });
    expect(r.adapter.kind).toBe("demo"); expect(s).not.toHaveBeenCalled();
  });
  it("falls back to the sample adapter on 404/501/network failure", async () => {
    for (const status of [404, 501]) {
      const a = createServerAdapter(async () => res(status, {}));
      expect((await selectAdapter({ demo: false, server: a })).adapter.kind).toBe("demo");
    }
    const down = createServerAdapter(async () => { throw new TypeError("net"); });
    expect((await selectAdapter({ demo: false, server: down })).adapter.kind).toBe("demo");
  });
  it("uses the server adapter when routes exist and flags sign-in", async () => {
    const ok = createServerAdapter(async () => res(200, { login: "octo", repos: [{ fullName: "octo/app", visibility: "private" }] }));
    const r = await selectAdapter({ demo: false, server: ok }); expect(r.adapter.kind).toBe("server"); expect(r.session.login).toBe("octo");
    const nc = await selectAdapter({ demo: false, server: createServerAdapter(async () => res(204)) }); expect(nc.session.connected).toBe(false);
    const un = await selectAdapter({ demo: false, server: createServerAdapter(async () => res(401, {})) }); expect(un.signin).toBe(true);
  });
});
describe("server adapter safety", () => {
  it("sends same-origin credentials and a CSRF header, never tokens", async () => {
    const f = vi.fn(async () => res(200, { fullName: "o/p", visibility: "public", linkedBy: "octo", linkedAt: 5 }));
    await createServerAdapter(f).link("a", "o/p");
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/github/link"); expect(init.credentials).toBe("same-origin"); expect(init.headers["X-Requested-With"]).toBeTruthy();
    expect(JSON.stringify(init)).not.toMatch(/token|secret|authorization/i);
  });
  it("validates response shapes", async () => {
    expect(() => parseSession({ login: "octo", repos: [{ fullName: "../x", visibility: "public" }] })).toThrow(ShapeError);
    expect(() => parseSession({ login: "bad login", repos: [] })).toThrow(ShapeError);
    expect(() => parseLink({ fullName: "o/p", visibility: "public", linkedBy: "o" })).toThrow(ShapeError);
    await expect(createServerAdapter(async () => res(200, { url: "https://evil.example/x" })).connect("a")).rejects.toThrow(ShapeError);
    expect((await createServerAdapter(async () => res(200, { url: "https://github.com/apps/nox/installations/new" })).connect("a")).redirect).toMatch(/^https:\/\/github\.com\//);
    await expect(createServerAdapter(async () => res(200, {})).link("a", "not valid")).rejects.toThrow(ShapeError);
  });
  it("demo adapter links only the sample repository", async () => {
    const d = createDemoAdapter(); await d.connect();
    expect((await d.link("a", SAMPLE_REPO.fullName)).sample).toBe(true);
    await expect(d.link("a", "o/p")).rejects.toThrow(ShapeError);
  });
});
