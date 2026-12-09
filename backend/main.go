// Command calculator is the HTTP server of the calculator API. If the -static
// flag is set, the server also serves the files of the web app.
//
//	calculator [-address host:port] [-static directory]
//
// The value of -address is the listening address, which is ":8080" by default.
//
// The value of -static is a directory whose files are served at the path /. In
// the container image, this flag is set to the directory of the built web app.
// The server does not start if the directory does not exist.
//
// The log is written to standard output as one JSON object per line.
//
// When the process receives SIGINT or SIGTERM, the server stops accepting
// connections. The process exits when the requests in progress have finished,
// or after 5 seconds if they have not.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/rengirengine/calculator/backend/internal/api"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	err := run(ctx, os.Args[1:], os.Stdout)
	if err != nil && !errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(os.Stderr, "calculator:", err)
		os.Exit(1)
	}
}

// serverOptions contains the values of the command-line flags.
type serverOptions struct {
	address         string
	staticDirectory string
}

// parseServerOptions reads the flags from args, which are the command-line
// arguments without the program name. If args contain -help, it returns an
// error that wraps flag.ErrHelp.
func parseServerOptions(args []string) (serverOptions, error) {
	var options serverOptions
	flagSet := flag.NewFlagSet("calculator", flag.ContinueOnError)
	flagSet.StringVar(&options.address, "address", ":8080", "address to listen on")
	flagSet.StringVar(&options.staticDirectory, "static", "", "directory holding the built web app, served at / (optional)")
	if err := flagSet.Parse(args); err != nil {
		return serverOptions{}, fmt.Errorf("parsing the command line: %w", err)
	}
	return options, nil
}

// run starts the server and returns when ctx is canceled or the server fails.
// It reads the options from args and writes the log to logs.
//
// The first log line contains the listening address, as in
// {"msg":"listening","address":"127.0.0.1:54321",...}. When the tests start the
// server with "-address 127.0.0.1:0", the operating system assigns a free port,
// which the tests read from this line.
func run(ctx context.Context, args []string, logs io.Writer) error {
	options, err := parseServerOptions(args)
	if err != nil {
		return err
	}

	log := slog.New(slog.NewJSONHandler(logs, nil))

	var webApp http.Handler
	if options.staticDirectory != "" {
		if _, err := os.Stat(options.staticDirectory); err != nil {
			return fmt.Errorf("reading the directory of -static: %w", err)
		}
		webApp = http.FileServerFS(os.DirFS(options.staticDirectory))
	}

	listener, err := net.Listen("tcp", options.address)
	if err != nil {
		return fmt.Errorf("listening on the address of -address: %w", err)
	}
	// With these timeouts, a connection is closed when its client is too slow
	// to send the request or to read the response.
	server := &http.Server{
		Handler:           api.New(log, webApp),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       time.Minute,
	}

	stopped := make(chan error, 1)
	go func() {
		stopped <- server.Serve(listener)
	}()
	log.Info("listening", "address", listener.Addr().String())

	select {
	case err := <-stopped:
		return fmt.Errorf("serving HTTP: %w", err)
	case <-ctx.Done():
	}

	log.Info("shutting down")
	shutdownContext, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownContext); err != nil {
		return fmt.Errorf("shutting down: %w", err)
	}
	return nil
}
