#!/bin/bash
# Double-click to run the Riftborne 3D prototype, or run from a terminal.
# ES modules can't load over file://, so we serve the folder over http.
cd "$(dirname "$0")" || exit 1
PORT=8754
echo "Riftborne 3D  →  http://localhost:$PORT/"
# open the browser once the server is up
( sleep 1; open "http://localhost:$PORT/" ) &
python3 -m http.server "$PORT"
