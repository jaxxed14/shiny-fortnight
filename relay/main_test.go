package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestRelay(t *testing.T) {
	calls := 0
	upstream := 200
	h := handler(&http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		calls++
		body, _ := io.ReadAll(r.Body)
		if r.URL.String() != "https://ntfy.sh/" || r.Method != "POST" || strings.Contains(string(body), "click") || r.Header.Get("Origin") != "" {
			t.Fatal("unexpected upstream request")
		}
		return &http.Response{StatusCode: upstream, Body: io.NopCloser(strings.NewReader(`{"id":"ok","message":"private"}`))}, nil
	})})
	const origin = "chrome-extension://abcdefghijklmnopabcdefghijklmnop"
	const body = `{"topic":"Example_0123","title":"Wooting 80HE+ · Test alert","priority":4,"message":"Hello","click":"ignored"}`
	send := func(method, host, from, data string, want int) {
		t.Helper()
		r := httptest.NewRequest(method, "/v1/alert", strings.NewReader(data))
		r.Host = host
		r.Header.Set("Origin", from)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h(w, r)
		if w.Code != want || strings.Contains(w.Body.String(), "private") {
			t.Fatalf("response %v", w)
		}
		if want == 204 && w.Header().Get("Access-Control-Allow-Origin") != origin {
			t.Fatal("preflight")
		}
	}
	send("POST", address, "https://example.org", body, 403)
	send("POST", "example.org", origin, body, 403)
	send("OPTIONS", address, origin, "", 204)
	send("POST", address, origin, "{}", 400)
	if calls != 0 {
		t.Fatal("unexpected publish")
	}
	send("POST", address, origin, body, 200)
	upstream = 403
	send("POST", address, origin, body, 403)
	for i := 2; i < 20; i++ {
		send("POST", address, origin, body, 403)
	}
	send("POST", address, origin, body, 429)
	if calls != 20 {
		t.Fatal(calls)
	}
}
