# The page. The app itself is built in .github/workflows/app.yml.
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY . .
RUN npm test && npm run site && node --test test/site.ts

FROM nginxinc/nginx-unprivileged:alpine
USER root
# What Alpine fixed since the base was built.
RUN apk upgrade --no-cache
USER 10001
COPY site/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist-site /usr/share/nginx/html
