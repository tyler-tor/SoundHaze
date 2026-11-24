#!/bin/sh
# Start-up script for the SoundHaze API container.
#
#   RUN_MIGRATIONS=1  run `sequelize-cli db:migrate` before starting
#                     (default: off; production runs migrations as a
#                     separate deploy step, after a database snapshot)
#   SEED_ON_START=1   run `sequelize-cli db:seed:all` before starting
#                     (default: off; safe: it only seeds an EMPTY database)
#
# Then it replaces itself with the command (node bin/www by default), so the
# server is PID 1 and receives Docker's stop signal directly.
set -eu

is_on() {
  case "${1:-}" in
    1|true|TRUE|True|yes|on) return 0 ;;
    *) return 1 ;;
  esac
}

cli=/app/node_modules/.bin/sequelize-cli

if is_on "${RUN_MIGRATIONS:-0}"; then
  echo "entrypoint: sequelize-cli db:migrate"
  "$cli" db:migrate
fi

if is_on "${SEED_ON_START:-0}"; then
  echo "entrypoint: sequelize-cli db:seed:all (only seeds an empty database)"
  "$cli" db:seed:all
fi

exec "$@"
