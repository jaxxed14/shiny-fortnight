package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const repo = "jaxxed14/shiny-fortnight"
const api = "https://api.github.com/repos/" + repo
const ownerID = 174401070

var names = []string{"Wooting", "Jaxxed"}

// Fixed paths only. Neither the updater nor local configuration comes from GitHub.
var files = map[string][]string{
	"Wooting": {"README.txt", "box.png", "hidden.html", "hidden.js", "popup.html", "popup.js", "reader.js", "stage.js", "updates.js", "worker.js"},
	"Jaxxed":  {"Apache-2.0.txt", "icon.png", "popup.css", "popup.html", "popup.js", "updates.js", "worker.js"},
}
var client = &http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("redirect refused") }}

func download(url string) ([]byte, error) {
	r, err := client.Get(url)
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, fmt.Errorf("GitHub %s at %s", r.Status, url)
	}
	const limit = 2097152
	b, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if len(b) == 0 || len(b) > limit {
		return nil, errors.New("invalid file size")
	}
	return b, err
}
func readJSON(url string, v any) error {
	b, e := download(url)
	if e != nil {
		return e
	}
	return json.Unmarshal(b, v)
}
func upstream() (string, error) {
	var info struct {
		ID    int64
		Owner struct{ ID int64 }
	}
	if e := readJSON(api, &info); e != nil {
		return "", e
	}
	if info.Owner.ID != ownerID || info.ID != 1517541310 {
		return "", errors.New("unexpected GitHub repository or owner")
	}
	var commit struct{ SHA string }
	if e := readJSON(api+"/commits/main", &commit); e != nil {
		return "", e
	}
	if !regexp.MustCompile("^[0-9a-f]{40}$").MatchString(commit.SHA) {
		return "", errors.New("invalid commit")
	}
	return "https://raw.githubusercontent.com/" + repo + "/" + commit.SHA + "/", nil
}

func manifest(b []byte) (map[string]any, uint64, error) {
	var m map[string]any
	if e := json.Unmarshal(b, &m); e != nil {
		return nil, 0, e
	}
	v, _ := m["version"].(string)
	if !regexp.MustCompile(`^[0-9]{1,5}(\.[0-9]{1,5}){0,3}$`).MatchString(v) {
		return nil, 0, errors.New("invalid version")
	}
	var n uint64
	for i, p := range strings.Split(v, ".") {
		x, e := strconv.ParseUint(p, 10, 16)
		if e != nil {
			return nil, 0, e
		}
		n |= x << uint(48-16*i)
	}
	return m, n, nil
}

func install(root, name string, get func(string) ([]byte, error)) (string, error) {
	dir := filepath.Join(root, name)
	backup := dir + ".previous"
	if _, e := os.Stat(dir); os.IsNotExist(e) {
		if e = os.Rename(backup, dir); e != nil {
			return "", errors.New("missing installed extension")
		}
	}
	local, e := os.ReadFile(filepath.Join(dir, "manifest.json"))
	if e != nil {
		return "", e
	}
	old, a, e := manifest(local)
	if e != nil {
		return "", e
	}
	remote, e := get("manifest.json")
	if e != nil {
		return "", e
	}
	next, b, e := manifest(remote)
	if e != nil {
		return "", e
	}
	if b <= a {
		return fmt.Sprint(old["version"], " - no newer version"), nil
	}
	version := next["version"].(string)
	delete(old, "version")
	delete(next, "version")
	if !reflect.DeepEqual(old, next) {
		return "", errors.New("manifest changes require manual review")
	}
	stage, e := os.MkdirTemp(root, ".staging-")
	if e != nil {
		return "", e
	}
	defer os.RemoveAll(stage)
	write := func(f string, b []byte) error { return os.WriteFile(filepath.Join(stage, f), b, 0600) }
	for _, f := range files[name] {
		data, e := get(f)
		if e != nil {
			return "", e
		}
		if e = write(f, data); e != nil {
			return "", e
		}
	}
	if name == "Wooting" {
		data, e := os.ReadFile(filepath.Join(dir, "order.js"))
		if e != nil {
			return "", e
		}
		if e = write("order.js", data); e != nil {
			return "", e
		}
	}
	if e = write("manifest.json", remote); e != nil {
		return "", e
	}
	if e = os.RemoveAll(backup); e != nil {
		return "", e
	}
	if e = os.Rename(dir, backup); e != nil {
		return "", e
	}
	if e = os.Rename(stage, dir); e != nil {
		return "", errors.Join(e, os.Rename(backup, dir))
	}
	return version + " - installed", nil
}

func run(root string) string {
	base, e := upstream()
	if e != nil {
		return e.Error()
	}
	var lines []string
	for _, name := range names {
		status, e := install(root, name, func(f string) ([]byte, error) { return download(base + name + "/" + f) })
		if e != nil {
			status = e.Error()
		}
		lines = append(lines, name+"  "+status)
	}
	return strings.Join(lines, "\r\n")
}
func main() {
	exe, e := os.Executable()
	if e != nil {
		return
	}
	root := filepath.Dir(exe)
	unlock, err := lock()
	if err != nil {
		return
	}
	defer unlock()
	result := time.Now().Format("2006-01-02 15:04:05") + "\r\n" + run(root)
	os.WriteFile(filepath.Join(root, "status.txt"), []byte(result), 0600)
	if len(os.Args) == 1 {
		show(result)
	}
}
