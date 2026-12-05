// Same-origin front door for the Kasm prototype.
//
// The viewer is served on one port; KasmVNC listens on 6901 internally and the
// resize control endpoint on 6902. Proxying both behind 6900 means the "Fit CfT
// to this window" button posts to /fit on the *same* origin as the page. Only
// one port needs publishing/forwarding (6081 on the host, or a single Tailscale
// Serve forwarder), so the button works over a tailnet too.
package main

import (
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
	"time"
)

func main() {
	kasmURL, err := url.Parse("http://127.0.0.1:6901")
	if err != nil {
		log.Fatal(err)
	}
	controlURL, err := url.Parse("http://127.0.0.1:6902")
	if err != nil {
		log.Fatal(err)
	}

	kasm := httputil.NewSingleHostReverseProxy(kasmURL)
	director := kasm.Director
	kasm.Director = func(req *http.Request) {
		publicHost := req.Host
		director(req)
		// Keep the client's Host so KasmVNC builds page/WebSocket URLs on the
		// public port (including a Tailscale Serve hostname). Go's reverse
		// proxy leaves req.Host untouched; record the original for logs.
		req.Header.Set("X-Forwarded-Host", publicHost)
	}

	control := httputil.NewSingleHostReverseProxy(controlURL)

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/fit") || r.URL.Path == "/health" || r.URL.Path == "/identity" {
			control.ServeHTTP(w, r)
			return
		}
		kasm.ServeHTTP(w, r)
	})

	server := &http.Server{
		Addr:              "0.0.0.0:6900",
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
	}

	log.Println("kasm-proxy listening on 0.0.0.0:6900")
	log.Fatal(server.ListenAndServe())
}
