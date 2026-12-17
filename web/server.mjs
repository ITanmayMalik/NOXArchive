import {config as seoConfig,isSet} from './ui/seoConfig.mjs';
import http from "node:http";
import {createCalendarFeeds} from "./calendar-feeds.mjs";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, extname, sep } from "node:path";
import {publicDriveConfig} from "./drive-config.mjs";
import {randomBytes} from "node:crypto";
import {createBillingService} from "./billing-service.mjs";
import {createGithubService} from "./github-service.mjs";
// Answers 501 until an access check is passed in; see github-service.mjs.
const github=createGithubService();
const billing=createBillingService();
const calendars=createCalendarFeeds();
const root = resolve(fileURLToPath(new URL("./dist/", import.meta.url)));
const types = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".apk": "application/vnd.android.package-archive",
};
/** Serves only public files beneath the static root. @param {http.IncomingMessage} request Incoming request. @param {http.ServerResponse} response Outgoing response. */
async function serve(request, response) {
  const marketingOrigins=[isSet(seoConfig.GA4_ID)?'https://www.googletagmanager.com https://www.google-analytics.com https://region1.google-analytics.com':'',isSet(seoConfig.CLARITY_ID)?'https://www.clarity.ms https://scripts.clarity.ms https://*.clarity.ms https://c.bing.com':''].join(' ');
  const nonce=randomBytes(18).toString("base64");
  const headers = {
    "Content-Security-Policy":
      `default-src 'self'; script-src 'self' 'nonce-${nonce}' https://accounts.google.com/gsi/client https://apis.google.com ${marketingOrigins}; style-src 'self' 'nonce-${nonce}' https://accounts.google.com/gsi/style; img-src 'self' data: https://i.ytimg.com https://lh3.googleusercontent.com https://www.gstatic.com ${marketingOrigins}; connect-src 'self' https://www.googleapis.com https://accounts.google.com https://apis.google.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://noxarchive.firebaseapp.com ${marketingOrigins}; frame-src https://www.youtube-nocookie.com https://accounts.google.com https://docs.google.com https://drive.google.com https://noxarchive.firebaseapp.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`,
    "Cross-Origin-Opener-Policy":"same-origin-allow-popups",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
  };
  try {
    if(await calendars.handle(request,response,new URL(request.url,"http://127.0.0.1")))return;
    if(await billing.handle(request,response,new URL(request.url,"http://127.0.0.1")))return;
    if(await github.handle(request,response,new URL(request.url,"http://127.0.0.1")))return;
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405, headers);
      response.end();
      return;
    }
    const url = new URL(request.url, "http://127.0.0.1");
    if (/^\/home\/?$/.test(url.pathname)) {
      response.writeHead(308, {...headers, Location: '/' + url.search});
      response.end(); return;
    }
    if(url.pathname==="/api/firebase-config") {
      const config=JSON.parse(await readFile(new URL("./firebase-config.json",import.meta.url),"utf8"));
      const publicConfig=Object.fromEntries(["apiKey","authDomain","projectId","appId","storageBucket","messagingSenderId"].map(key=>[key,config[key]]));
      response.writeHead(200,{...headers,"Content-Type":"application/json; charset=utf-8"});
      response.end(request.method==="HEAD"?undefined:JSON.stringify(publicConfig));return;
    }
    if(url.pathname==="/api/drive-config") {
      response.writeHead(200,{...headers,"Content-Type":"application/json; charset=utf-8"});
      response.end(request.method==="HEAD"?undefined:JSON.stringify(await publicDriveConfig()));return;
    }
    let file = resolve(
      root,
      "." +
        decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (!file.startsWith(root + sep) && file !== resolve(root, "index.html"))
      throw Error("Invalid path");
    try { if ((await stat(file)).isDirectory()) file=resolve(file,'index.html'); }
    catch { if (/^\/(home|projects|project|docs|note|chats|insights|calendar|plans|login|signup|settings|auth|links|graph|lists|sheets)(\/|$)/.test(url.pathname) && !extname(url.pathname)) file=resolve(root,'app.html'); else throw Error('Missing file'); }
    if (!(await stat(file)).isFile()) throw Error("Missing file");
    let body = await readFile(file);
    if(extname(file)===".html")body=Buffer.from(body.toString("utf8").replace("<head>",`<head><style nonce="${nonce}"></style>`).replace('<script type="module"',`<script nonce="${nonce}" type="module"`));
    response.writeHead(200, {
      ...headers,
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Content-Length": body.byteLength,
      ...(extname(file)===".apk"?{"Content-Disposition":`attachment; filename="${file.split(sep).at(-1).replace(/[^a-zA-Z0-9._-]/g,"_")}"`}:{}),
    });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    response.writeHead(404, headers);
    response.end("Not found");
  }
}
const port = Number(process.env.PORT || 4173);
http
  .createServer(serve)
  .listen(port, "127.0.0.1", () =>
    console.log(`NOX Archive local workspace: http://127.0.0.1:${port}`),
  );
