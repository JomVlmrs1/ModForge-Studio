FROM gradle:8.14-jdk21
USER root
RUN apt-get update && apt-get install -y --no-install-recommends nodejs npm ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY server.js ./server.js
RUN chown -R gradle:gradle /app
USER gradle
ENV NODE_ENV=production PORT=8080 GRADLE_USER_HOME=/tmp/gradle-cache
EXPOSE 8080
CMD ["npm","start"]
