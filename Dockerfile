FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/index.html frontend/tsconfig*.json frontend/vite.config.ts ./
COPY frontend/src/*.ts frontend/src/*.tsx frontend/src/index.css ./src/
COPY frontend/public/art/ ./public/art/
RUN npm run build

FROM php:8.4-apache-trixie
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends libpq-dev libpq5 \
    && docker-php-ext-install pdo_pgsql \
    && apt-get purge -y --auto-remove libpq-dev autoconf dpkg-dev file g++ gcc libc6-dev linux-libc-dev make pkg-config re2c \
    && a2enmod rewrite headers \
    && a2dismod status \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /var/www/store
COPY backend/*.php backend/schema.sql ./
COPY backend/public/index.php ./public/
COPY --from=frontend /app/dist/ ./public/
COPY deploy/apache.conf /etc/apache2/sites-available/000-default.conf
COPY deploy/ports.conf /etc/apache2/ports.conf
COPY deploy/php.ini /usr/local/etc/php/conf.d/checkpoint.ini
COPY deploy/start.sh /usr/local/bin/start-checkpoint
ENV APP_ENV=production PORT=10000
EXPOSE 10000
CMD ["sh", "/usr/local/bin/start-checkpoint"]
