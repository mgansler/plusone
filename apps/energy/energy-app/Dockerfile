FROM node:26.15.1-alpine3.24
RUN apk add --no-cache curl
RUN npm install --global corepack && corepack enable

WORKDIR /usr/energy
CMD ["sh", "./entrypoint.sh"]
EXPOSE 3105/tcp

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 CMD curl -f http://localhost:3105/api/health || exit 1

COPY apps/energy/energy-app/entrypoint.sh ./entrypoint.sh

COPY dist/apps/energy/energy-backend ./
