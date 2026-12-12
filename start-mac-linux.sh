#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ Node.js is not installed."
  echo "   Install Node.js LTS from https://nodejs.org/ (or 'brew install node' on Mac)."
  exit 1
fi

echo "========================================="
echo "  CatCode — AMCAT & SHL Automata Prep"
echo "========================================="
echo "Starting server on http://localhost:3456 ..."
echo "Press Ctrl+C to stop."

# Open browser after a short delay
(sleep 1.2 && {
  if command -v open >/dev/null 2>&1; then
    open "http://localhost:3456"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:3456"
  fi
}) &

node server.js
