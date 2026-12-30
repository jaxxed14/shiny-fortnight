// Local Windows companion for the Chrome extensions. Never log alert data.
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"sync"
	"time"
)

const address = "127.0.0.1:47826"

var originPattern = regexp.MustCompile("^chrome-extension://[a-p]{32}$")
var topicPattern = regexp.MustCompile("^[a-zA-Z0-9_-]{1,64}$")
var titlePattern = regexp.MustCompile("^(Jaxxed Admin|Wooting 80HE[+])( · Test alert)?$")

type alert struct {
	Topic    string `json:"topic"`
	Message  string `json:"message"`
	Title    string `json:"title"`
	Priority int    `json:"priority"`
}

func handler(client *http.Client) http.HandlerFunc {
	var mu sync.Mutex
	var recent []time.Time
	return func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if r.Host != address || r.URL.RequestURI() != "/v1/alert" || !originPattern.MatchString(origin) {
			w.WriteHeader(403)
			return
		}
		h := w.Header()
		h.Set("Access-Control-Allow-Origin", origin)
		h.Set("Access-Control-Allow-Methods", "POST")
		h.Set("Access-Control-Allow-Headers", "Content-Type")
		h.Set("Access-Control-Allow-Private-Network", "true")
		h.Set("Cache-Control", "no-store")
		if r.Method == "OPTIONS" {
			w.WriteHeader(204)
			return
		}
		if r.Method != "POST" || r.Header.Get("Content-Type") != "application/json" {
			w.WriteHeader(415)
			return
		}
		var a alert
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8192))
		if err != nil || json.Unmarshal(data, &a) != nil || !topicPattern.MatchString(a.Topic) || !titlePattern.MatchString(a.Title) || len(a.Message) == 0 || len(a.Message) > 3600 || (a.Priority != 3 && a.Priority != 4) {
			w.WriteHeader(400)
			return
		}
		mu.Lock()
		now := time.Now()
		for len(recent) > 0 && now.Sub(recent[0]) >= time.Minute {
			recent = recent[1:]
		}
		if len(recent) >= 20 {
			mu.Unlock()
			w.WriteHeader(429)
			return
		}
		recent = append(recent, now)
		mu.Unlock()
		payload, _ := json.Marshal(a)
		req, _ := http.NewRequestWithContext(r.Context(), "POST", "https://ntfy.sh/", bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		resp, err := client.Do(req)
		if err != nil {
			w.WriteHeader(502)
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode != 200 {
			if resp.StatusCode >= 400 {
				w.WriteHeader(resp.StatusCode)
			} else {
				w.WriteHeader(502)
			}
			return
		}
		var receipt struct {
			ID string `json:"id"`
		}
		if json.NewDecoder(io.LimitReader(resp.Body, 16384)).Decode(&receipt) != nil || receipt.ID == "" {
			w.WriteHeader(502)
			return
		}
		h.Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(receipt)
	}
}
func main() {
	client := &http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	s := http.Server{Addr: address, Handler: handler(client), ReadTimeout: 5 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 8192}
	if err := s.ListenAndServe(); err != nil {
		panic(err)
	}
}
