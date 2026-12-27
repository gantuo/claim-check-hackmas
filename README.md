# Claim Check

A read-only GitHub bounty screener for Fly.io Hack-mas 2026. Built with AI assistance by gantuo. The public demo is at https://claim-check-27-camrz.sprites.app/

Try entering 600 in Min USD, then inspect the attempt count on the Dozer issue. Reset and select Skip. A GitHub issue can be open even after receiving a Rewarded label. Mark reviewed advances the queue locally. Undo restores it. No GitHub comments, claims, ratings or payments are sent.

## Run it

Use Node.js 22 or later. No package installation or API keys required.

- Run `node --test test.js` for the offline checks.
- Run `node server.js` and visit http://127.0.0.1:8080 for the dated sample.
- Run `node server.js --export > claim-check.html` to make a standalone copy.
- For live mode attach a Fly Sprites 2 custom API connector named github-claim-check to the dedicated Sprite. Set the base to https://api.github.com and use only the public Accept header with value application/vnd.github+json. Do not supply a GitHub token. Register the HTTP service on port 8080 running `node server.js --sprite` in the source directory.

## How the agent decides what to check

On startup and hourly while awake, check 12 watchlist issues. Skip further comment lookups for already awarded, closed or assigned work. Sample the first 100 comments on the rest. Count distinct accounts using /attempt or /claim, not active competitors. Use labels, leading bracketed amounts, maintainer bounty commands and Algora bot notices to estimate posted USD. Recognize a Rewarded label or selected Algora bot award messages as a stop signal. Look for another reward label in the same repository among up to 100 recently updated examples.

Also search for public, open, unassigned bounty issues with fewer than 26 comments, checking up to four more repositories. Exclude obvious spam patterns and unpriced discoveries. Search can be rate limited or return no suitable additions. Visitors cannot trigger custom GitHub requests.

Inspect requires a quoted amount, another award signal, complete comment coverage, recent activity, zero visible claim commands and no flagged restriction. Verify covers unresolved questions. Skip takes priority over other signals. Scores rank evidence and competition above price. Empty results can be the right answer.

An award signal does not establish that money changed hands. Check the original terms, payout route, deadlines and whether contributors using AI are eligible before doing work. A failed sync falls back to the bundled sample. Review marks reset on reload.
