FROM mcr.microsoft.com/playwright:v1.51.0-noble

WORKDIR /app

# FFmpeg is used to encode the captured frames into MP4.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install --omit=dev

COPY . .

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
