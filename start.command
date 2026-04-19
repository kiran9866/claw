#!/bin/bash
# Claw — double-click launcher for macOS.
# Cleans any stale install, installs dependencies, and starts the server.

set -e

# cd into the folder this script lives in, regardless of where it was launched.
cd "$(dirname "${BASH_SOURCE[0]}")"

echo "— Claw —"
echo "Working in: $(pwd)"
echo

echo "› Clearing any stale install…"
rm -rf node_modules package-lock.json

echo "› Installing dependencies…"
npm install

echo
echo "› Starting server. Open http://localhost:3000 in your browser."
echo "  (Press Ctrl-C in this window to stop.)"
echo
npm start
