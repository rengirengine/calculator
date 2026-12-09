# `make` without a target prints the list of targets.
#
# All targets require Go 1.27 and Node.js 22.12 or newer. The target crosscheck
# also requires Elixir 1.17 or newer. The targets image and stack require
# Docker, whereas the target cluster requires Docker, kind and kubectl.

.DEFAULT_GOAL := help
.PHONY: help install run dev-api dev-web build image \
	test coverage lint e2e bench crosscheck check \
	stack stack-down cluster cluster-down clean

help:
	@awk 'BEGIN {FS = ":.*## "} \
		/^##@ / {printf "\n%s\n", substr($$0, 5)} \
		/^[a-z0-9-]+:.*## / {printf "  make %-13s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

##@ Run

install: ## Install the frontend dependencies and the browser for the end-to-end tests
	cd frontend && npm ci && npx playwright install chromium

run: build ## Build both projects, then serve the web app and the API on http://localhost:8080
	./bin/calculator -static frontend/dist

dev-api: ## Serve only the API on http://localhost:8080
	cd backend && go run .

dev-web: ## Serve the web app on http://localhost:5173 with hot reload. Requires `make dev-api` in a second terminal
	cd frontend && npm run dev

build: ## Build the web app into frontend/dist and the server into bin/calculator
	cd frontend && npm run build
	cd backend && CGO_ENABLED=0 go build -trimpath -o ../bin/calculator .

image: ## Build the container image `calculator`
	docker build --tag calculator .

##@ Test

test: ## Run the unit and integration tests of both projects
	cd backend && go test -race ./...
	cd frontend && npm test

coverage: ## Run the same tests and write coverage reports to backend/coverage.html and frontend/coverage/index.html
	cd backend && go test -race -coverprofile=coverage.out ./... \
		&& go tool cover -func=coverage.out | tail -1 \
		&& go tool cover -html=coverage.out -o coverage.html
	cd frontend && npm run coverage

lint: ## Check the formatting, the static analysis and the types of both projects
	cd backend && test -z "$$(gofmt -l .)" && go vet ./...
	cd frontend && npm run format:check && npm run lint && npm run typecheck

e2e: ## Run the end-to-end tests in a browser with the Go server
	cd frontend && npx playwright test

bench: ## Run the benchmarks of the operations
	cd backend && go test -run '^$$' -bench . -benchmem ./internal/arithmetic

# The crosscheck target starts a separate server on this address and stops
# it when the script exits.
CROSSCHECK := 127.0.0.1:8091

crosscheck: build ## Check API results for random operands with the Elixir Decimal library
	@./bin/calculator -address $(CROSSCHECK) > /dev/null & \
	trap "kill $$!" EXIT; \
	until curl --silent --output /dev/null http://$(CROSSCHECK)/healthz; do sleep 0.1; done; \
	API_URL=http://$(CROSSCHECK) elixir crosscheck/crosscheck.exs

check: lint coverage e2e crosscheck ## Run lint, coverage, e2e and crosscheck

##@ Demonstrate

stack: ## Run the image with Alloy, Loki and Grafana in Docker Compose. Calculator on :8080, dashboard on :3000
	docker compose up --build --detach
	@echo
	@echo "  Calculator   http://localhost:8080"
	@echo "  Dashboard    http://localhost:3000"
	@echo "  Traffic      docker compose run --rm crosscheck"

stack-down: ## Stop the Compose containers and delete their volumes
	docker compose down --volumes

# All kubectl commands of the cluster target use this context. Therefore, the
# target does not change other clusters.
KIND := calculator
KUBECTL := kubectl --context kind-$(KIND)

cluster: ## Run the image on a local kind cluster and forward http://localhost:8080 to it
	kind get clusters 2>/dev/null | grep -qx $(KIND) || kind create cluster --name $(KIND)
	docker build --tag calculator:local .
	kind load docker-image calculator:local --name $(KIND)
	$(KUBECTL) apply --filename deploy/kubernetes
	$(KUBECTL) rollout status deployment/calculator --timeout=120s
	$(KUBECTL) port-forward service/calculator 8080:80

cluster-down: ## Delete the kind cluster
	kind delete cluster --name $(KIND)

##@ Clean

clean: ## Delete the build output and the test reports
	rm -rf bin frontend/dist frontend/coverage frontend/test-results frontend/playwright-report \
		frontend/e2e-results.xml backend/coverage.out backend/coverage.html
