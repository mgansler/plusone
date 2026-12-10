FROM node:26.15.0-alpine3.24
RUN apk add --no-cache curl openssl
RUN npm install --global corepack && corepack enable

WORKDIR /usr/market-news-trader
CMD ["sh", "./entrypoint.sh"]
EXPOSE 3105/tcp

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 CMD curl -f http://localhost:3105/api/health || exit 1

COPY apps/market-news-trader/market-news-trader-app/entrypoint.sh .

COPY ./dist/apps/market-news-trader/market-news-trader-backend .
