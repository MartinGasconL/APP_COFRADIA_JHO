# syntax=docker/dockerfile:1
# API de la Cofradía. Build en dos fases: Maven compila el jar y el runtime solo lleva la JRE.
FROM maven:3.10.0-eclipse-temurin-27 AS build
WORKDIR /src
COPY pom.xml ./
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests \
 && cp target/cofradia-api-*.jar /app.jar

FROM eclipse-temurin:17-jre-alpine
# FFmpeg: necesario para convertir MP4/vídeo a audio y leer la duración de las pistas.
RUN apk add --no-cache tzdata ffmpeg \
 && addgroup -S app && adduser -S app -G app \
 && mkdir -p /data/media && chown app:app /data/media
ENV TZ=Europe/Madrid \
    COFRADIA_MEDIA_DIR=/data/media
COPY --from=build /app.jar /app/app.jar
USER app
VOLUME ["/data/media"]
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/api/v1/songs >/dev/null || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
