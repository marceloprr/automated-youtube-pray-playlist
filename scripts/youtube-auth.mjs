#!/usr/bin/env node
/**
 * One-off helper that turns a Google OAuth client into the refresh token the
 * agent needs to write playlists.
 *
 *   node scripts/youtube-auth.mjs
 *
 * Requires YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in the environment or in
 * .env.local, and http://localhost:43128/callback registered as an authorized
 * redirect URI on that OAuth client.
 */
import http from "node:http";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const PORT = Number(process.env.OAUTH_PORT || 43128);
const REDIRECT_URI = `http://localhost:${PORT}/callback`;
const SCOPE = "https://www.googleapis.com/auth/youtube";

function loadDotEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      for (const line of readFileSync(file, "utf8").split("\n")) {
        const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
        if (match && !process.env[match[1]]) {
          process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
        }
      }
    } catch {
      // file is optional
    }
  }
}

loadDotEnv();

const clientId = process.env.YOUTUBE_CLIENT_ID;
const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;

if (!clientId || !clientSecret) {
  console.error("Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET first (see .env.example).");
  process.exit(1);
}

const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.searchParams.set("client_id", clientId);
authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("scope", SCOPE);
authUrl.searchParams.set("access_type", "offline");
authUrl.searchParams.set("prompt", "consent");

async function exchange(code) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error_description || body.error || res.statusText);
  return body;
}

function report(tokens) {
  if (!tokens.refresh_token) {
    console.error(
      "\nGoogle did not return a refresh token. Revoke the app at https://myaccount.google.com/permissions and try again.",
    );
    process.exit(1);
  }
  console.log("\nAdd this to .env.local:\n");
  console.log(`YOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}\n`);
}

console.log("\nOpen this URL in the browser signed in to the YouTube account:\n");
console.log(`${authUrl}\n`);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname !== "/callback") {
    res.writeHead(404).end("Not found");
    return;
  }
  const code = url.searchParams.get("code");
  if (!code) {
    res.writeHead(400).end(`Authorization failed: ${url.searchParams.get("error") ?? "no code"}`);
    return;
  }
  try {
    const tokens = await exchange(code);
    res.writeHead(200, { "content-type": "text/html" }).end(
      "<h1>All set</h1><p>You can close this tab and go back to the terminal.</p>",
    );
    report(tokens);
  } catch (error) {
    res.writeHead(500).end(String(error));
    console.error(error);
  } finally {
    server.close();
    process.exit(0);
  }
});

server.on("error", async (error) => {
  if (error.code !== "EADDRINUSE") throw error;
  console.log(`Port ${PORT} is busy. Paste the "code" query parameter from the redirect URL here.`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const code = (await rl.question("code: ")).trim();
  rl.close();
  report(await exchange(code));
  process.exit(0);
});

server.listen(PORT, () => {
  console.log(`Waiting for the redirect on ${REDIRECT_URI} …`);
});
