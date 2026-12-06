FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY .husky/install.mjs ./.husky/install.mjs
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
ENV PATH=/app/node_modules/.bin:$PATH
USER node
CMD ["node", "src/index.js"]
