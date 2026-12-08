#!/bin/sh
set -eu
export PORT=${PORT:-10000}
if ! [ "$PORT" -ge 1 ] 2>/dev/null || ! [ "$PORT" -le 65535 ] 2>/dev/null; then
    echo "PORT must be an integer from 1 to 65535." >&2
    exit 1
fi
# Render mounts secret files separately from the Apache worker's group.
# Copy only the CA certificate into a directory the worker can read.
if [ -f /etc/secrets/supabase-root.crt ]; then
    install -d -o root -g www-data -m 0750 /run/checkpoint
    install -o root -g www-data -m 0640 /etc/secrets/supabase-root.crt /run/checkpoint/supabase-root.crt
fi

runuser -u www-data -- php /var/www/store/seed.php
exec apache2-foreground
