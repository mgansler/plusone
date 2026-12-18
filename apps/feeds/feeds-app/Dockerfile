FROM node:26.15.1-alpine3.24
RUN apk add --no-cache curl openssl
RUN npm install --global corepack && corepack enable

WORKDIR /usr/feeds
CMD ["sh", "./entrypoint.sh"]
EXPOSE 3333/tcp

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 CMD curl -f http://localhost:3333/api/health || exit 1

COPY apps/feeds/feeds-app/entrypoint.sh .

COPY ./dist/apps/feeds/feeds-backend .
