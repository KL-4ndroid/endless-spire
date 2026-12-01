# ADR-0001 — Phaser 4 candidate / independent core
Date: 2026-12-01. Status: provisional, not runtime validated.

Official releases list Phaser 4.2.1 (2026-07-09): https://phaser.io/download/phaser4
Official React/Vite TypeScript templates: https://phaser.io/oss/docs/phaser/getting-started/project-templates
Phaser 4 npm import changes: https://phaser.io/news/2026/06/how-to-update-phaser-4-to-the-latest-version-without-breaking-your-project
Keep 4.2.1 as candidate; verify exact package exports and API against installed package, pin dependency and lockfile. No Phaser package installed this batch.

Actual local environment: Node 22.16.0, npm 10.9.2, global TypeScript 5.8.3. npm view phaser@4.2.1 version --fetch-retries=0 --fetch-timeout=6000 failed EAI_AGAIN (registry DNS). No dependency lockfile generated. First deliver independent core using Node built-in test runner and global tsc (temporary bootstrap, not a replacement for Vitest/CI plan). Re-run with npm ci after lockfile creation. Browser smoke and benchmark remain unverified. Fallback Phaser 3 requires documented review if 4.2.1 fails actual validation.
