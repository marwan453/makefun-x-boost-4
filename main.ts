// Entry program for the make.fun daily X-boost bounty (Node 22+, standard
// library only, no network). The entry itself is the four quote posts on X
// listed in POSTS.json: all from one public account, each one quoting a
// different @makefunai post and carrying the entrant's play code. This
// program only checks that list is well formed and hands a copy of it to
// the output directory, where the bounty house picks it up.
//
// Edition: boost-x-daily-20261207-2000 ("Boost make.fun's newest posts on X"),
// opened 8 Dec 2026 03:00 WIB, closes 9 Dec 2026 03:00 WIB.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// With MAKEFUN_OUTPUT_DIR unset it writes to ./output next to this file.
// MAKEFUN_BOT_DIR, when set, overrides where POSTS.json is read from;
// otherwise it is read from this file's own directory.

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? HERE;
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? join(HERE, 'output');

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Read POSTS.json as text. A helper that either hands back the file's
// contents or stops the run with a reason: there is nothing sensible to
// do with a missing or unreadable list.
function readPostsFile(): string {
  try {
    return readFileSync(join(BOT_DIR, 'POSTS.json'), 'utf8');
  } catch (err) {
    fail(`cannot read POSTS.json in ${BOT_DIR}: ${(err as Error).message}`);
  }
}

const raw = readPostsFile();

let parsed: unknown;
try {
  parsed = JSON.parse(raw);
} catch (err) {
  fail(`POSTS.json is not valid JSON: ${(err as Error).message}`);
}

// The top level has to be a plain object holding a "posts" array. A bare
// array, a bare string, or a missing key are all easy mistakes, so each
// gets its own message saying what was found instead.
if (Array.isArray(parsed)) {
  fail('POSTS.json must be an object like {"posts": [...]}, not a bare array');
}
if (typeof parsed !== 'object' || parsed === null) {
  fail(`POSTS.json must be a JSON object, found ${typeof parsed}`);
}
if (!('posts' in parsed)) {
  fail('POSTS.json is missing the "posts" key');
}
const posts = (parsed as { posts: unknown }).posts;
if (!Array.isArray(posts)) {
  fail(`POSTS.json "posts" must be an array of URL strings, found ${typeof posts}`);
}
if (posts.length < 1 || posts.length > 4) {
  fail(`expected 1 to 4 posts, found ${posts.length}`);
}

// Every entry must be a plain https://x.com/<handle>/status/<digits>
// address (twitter.com is the same site under its old name), no repeats.
// Each failure names the post and its position in the list, so a bad
// entry can be found without guessing which one broke the run. The
// handles are collected as well: the bounty scores one account's
// quotes, so a list mixing handles is a mistake, not an entry.
const seen = new Set<string>();
const handles = new Set<string>();
posts.forEach((entry, index) => {
  const where = `post ${index + 1}`;
  if (typeof entry !== 'string') {
    fail(`${where}: expected a URL string, found ${JSON.stringify(entry)}`);
  }
  let url: URL;
  try {
    url = new URL(entry);
  } catch {
    fail(`${where}: not a valid URL: ${entry}`);
  }
  if (url.protocol !== 'https:') {
    fail(`${where}: post URL must use https: ${entry}`);
  }
  if (url.hostname !== 'x.com' && url.hostname !== 'twitter.com') {
    fail(`${where}: post URL must be on x.com or twitter.com: ${entry}`);
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length !== 3 || parts[1] !== 'status' || !/^[0-9]+$/.test(parts[2] ?? '')) {
    fail(`${where}: post URL must look like https://x.com/<handle>/status/<id>: ${entry}`);
  }
  const canonical = `https://x.com/${parts[0]}/status/${parts[2]}`;
  if (seen.has(canonical)) {
    fail(`${where}: duplicate post in list: ${entry}`);
  }
  seen.add(canonical);
  handles.add(parts[0] ?? '');
});

// All posts must come from one X account: the bounty scores one
// account's quotes, so a list naming two different handles is a
// mistake, not an entry.
if (handles.size > 1) {
  fail(`all posts must be from one X account, found: ${[...handles].join(', ')}`);
}
const handle = [...handles][0] ?? 'unknown';

// The list checks out: copy it to the output directory.
mkdirSync(OUTPUT_DIR, { recursive: true });
try {
  copyFileSync(join(BOT_DIR, 'POSTS.json'), join(OUTPUT_DIR, 'POSTS.json'));
} catch (err) {
  fail(`could not write POSTS.json to ${OUTPUT_DIR}: ${(err as Error).message}`);
}

console.log(`main.ts: copied ${posts.length} post(s) from @${handle} in POSTS.json to ${join(OUTPUT_DIR, 'POSTS.json')}`);
