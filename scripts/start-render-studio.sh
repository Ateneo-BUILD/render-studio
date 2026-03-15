#!/bin/zsh
set -euo pipefail

KEYCHAIN_SERVICE="com.jobenilagan.render-studio.gemini-api-key"
KEYCHAIN_ACCOUNT="render-studio-prod"

GEMINI_API_KEY="$(security find-generic-password -w -s "$KEYCHAIN_SERVICE" -a "$KEYCHAIN_ACCOUNT")"
MINIMAX_API_KEY="$(security find-generic-password -w -s 'com.jobenilagan.render-studio.minimax-api-key' -a 'render-studio-prod' 2>/dev/null || echo '')"
export GEMINI_API_KEY MINIMAX_API_KEY

# Google OAuth + session secrets
GOOGLE_CLIENT_ID="$(security find-generic-password -w -s 'com.jobenilagan.render-studio.google-client-id' -a 'render-studio-prod' 2>/dev/null || echo '')"
GOOGLE_CLIENT_SECRET="$(security find-generic-password -w -s 'com.jobenilagan.render-studio.google-client-secret' -a 'render-studio-prod' 2>/dev/null || echo '')"
SESSION_SECRET="$(security find-generic-password -w -s 'com.jobenilagan.render-studio.session-secret' -a 'render-studio-prod' 2>/dev/null || echo 'change-me-in-prod')"
OAUTH_REDIRECT_URI="https://render-studio-new.ngrok.app/auth/google/callback"
export GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET SESSION_SECRET OAUTH_REDIRECT_URI

export PORT="${PORT:-8541}"
export NODE_ENV="production"

exec /opt/homebrew/bin/node /Users/jobenilagan/src/render-studio/server.js
