FROM golang:1.25.6-bookworm AS build
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation && rm -rf /var/lib/apt/lists/*
COPY go.mod go.sum ./
RUN go mod download
COPY cmd/build/ cmd/build/
COPY content/ content/
COPY resume/ resume/
COPY static/ static/
RUN go run ./cmd/build \
    && test -s public/index.html && test -s public/resume.pdf

FROM caddy:2.11-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/public/ /srv/
USER 10001:10001
EXPOSE 8080
