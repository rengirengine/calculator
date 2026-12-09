package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// These tests start the server with run, as main does, and send HTTP
// requests to it over TCP.

// start runs the server in a goroutine on a free port. It returns the base
// URL of the server together with a function that cancels the context of the
// server and returns the error value that run returned.
func start(t *testing.T, args ...string) (string, func() error) {
	t.Helper()
	ctx, cancel := context.WithCancel(t.Context())
	logReader, logWriter := io.Pipe()
	returned := make(chan error, 1)
	go func() {
		returned <- run(ctx, append([]string{"-address", "127.0.0.1:0"}, args...), logWriter)
		// The error is ignored because the Close method of an io.PipeWriter
		// always returns nil.
		_ = logWriter.Close()
	}()

	// The first log line contains the listening address.
	var line struct{ Address string }
	if err := json.NewDecoder(logReader).Decode(&line); err != nil || line.Address == "" {
		cancel()
		t.Fatalf("the first log line has no listening address: %v", err)
	}
	// The rest of the log is read, because writes to the pipe block until the
	// data is read. The error of io.Copy is ignored. It is always nil, since
	// the writer is closed with Close instead of CloseWithError.
	go func() {
		_, _ = io.Copy(io.Discard, logReader)
	}()

	baseURL := "http://" + line.Address
	return baseURL, func() error {
		cancel()
		select {
		case err := <-returned:
			return err
		case <-time.After(10 * time.Second):
			t.Fatal("server did not stop")
			return nil
		}
	}
}

func get(t *testing.T, url string) (int, string) {
	t.Helper()
	response, err := http.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	return response.StatusCode, strings.TrimSpace(string(body))
}

func TestRunServesTheAPIAndReturnsNoErrorWhenCancelled(t *testing.T) {
	baseURL, stop := start(t)

	if status, body := get(t, baseURL+"/healthz"); status != 200 || body != `{"status":"ok"}` {
		t.Errorf("GET /healthz: got %d %s", status, body)
	}

	response, err := http.Post(baseURL+"/api/v1/operations/add", "application/json",
		strings.NewReader(`{"operands": ["0.1", "0.2"]}`))
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	if strings.TrimSpace(string(body)) != `{"result":"0.3"}` {
		t.Errorf("POST add: got %d %s", response.StatusCode, body)
	}

	if err := stop(); err != nil {
		t.Errorf("run returned %v after its context was cancelled", err)
	}
}

func TestRunServesStaticFilesFromTheGivenDirectory(t *testing.T) {
	directory := t.TempDir()
	indexPath := filepath.Join(directory, "index.html")
	err := os.WriteFile(indexPath, []byte("<!doctype html><title>Calculator</title>"), 0o644)
	if err != nil {
		t.Fatal(err)
	}
	baseURL, stop := start(t, "-static", directory)
	defer func() {
		if err := stop(); err != nil {
			t.Errorf("run returned %v after its context was cancelled", err)
		}
	}()

	if status, body := get(t, baseURL+"/"); status != 200 || !strings.Contains(body, "<title>Calculator</title>") {
		t.Errorf("GET /: got %d %s", status, body)
	}
	if status, _ := get(t, baseURL+"/healthz"); status != 200 {
		t.Errorf("GET /healthz: got %d", status)
	}
}

func TestRunReturnsAnErrorForInvalidArguments(t *testing.T) {
	for _, args := range [][]string{
		{"-no-such-flag"},
		{"-address", "not an address"},
		{"-static", filepath.Join(t.TempDir(), "no-such-directory")},
	} {
		if err := run(t.Context(), args, io.Discard); err == nil {
			t.Errorf("run(%q) returned no error", args)
		}
	}
}
