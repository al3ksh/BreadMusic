FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY src/music/searchUtils.js src/music/trackLabels.js src/music/lyrics.js ./src/music/
COPY src/utils/trackTitles.js ./src/utils/
COPY web/preview/search ./web/preview/search
USER node
CMD ["node", "web/preview/search/server.cjs"]
