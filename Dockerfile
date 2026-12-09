# syntax=docker/dockerfile:1

# The image that is built from this file contains the Go server and the built
# web app. The server listens on port 8080, where it serves the web app at / and
# the API at /api/v1.

FROM node:24-alpine AS web
WORKDIR /src/frontend
# The two package files are copied before the source files. Therefore, Docker
# reuses the `npm ci` layer from the build cache when only source files have
# changed.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM golang:1.27-alpine AS server
WORKDIR /src/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
# With CGO_ENABLED=0, Go builds a statically linked binary, which is required
# because the final image does not contain a C library.
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/calculator .

# The distroless base image does not contain a shell or a package manager. With
# the tag `nonroot`, the server process runs as the user with uid 65532.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=server /out/calculator /calculator
COPY --from=web /src/frontend/dist /web
EXPOSE 8080
ENTRYPOINT ["/calculator", "-address", ":8080", "-static", "/web"]
