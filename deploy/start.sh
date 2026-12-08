#!/bin/sh
set -eu
export PORT=${PORT:-10000}
if ! [ "$PORT" -ge 1 ] 2>/dev/null || ! [ "$PORT" -le 65535 ] 2>/dev/null; then
    echo "PORT must be an integer from 1 to 65535." >&2
    exit 1
fi
php /var/www/store/seed.php
exec apache2-foreground
