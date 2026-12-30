package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestInstall(t *testing.T) {
	for _, name := range names {
		t.Run(name, func(t *testing.T) {
			root := t.TempDir()
			dir := filepath.Join(root, name)
			if e := os.Mkdir(dir, 0700); e != nil {
				t.Fatal(e)
			}
			write := func(f, b string) {
				if e := os.WriteFile(filepath.Join(dir, f), []byte(b), 0600); e != nil {
					t.Fatal(e)
				}
			}
			load := func(f string) string {
				b, e := os.ReadFile(filepath.Join(dir, f))
				if e != nil {
					t.Fatal(e)
				}
				return string(b)
			}
			current := `{"version":"1.9.0","permissions":["storage"]}`
			next := strings.Replace(current, "1.9.0", "1.10.0", 1)
			write("manifest.json", current)
			write("worker.js", "old")
			if name == "Wooting" {
				write("order.js", "customer only")
			}
			fail := true
			get := func(file string) ([]byte, error) {
				if file == "manifest.json" {
					return []byte(next), nil
				}
				if file == "order.js" {
					t.Fatal("requested private file")
				}
				if fail && file == "worker.js" {
					return nil, errors.New("interrupted")
				}
				return []byte("new"), nil
			}
			if _, e := install(root, name, get); e == nil || load("worker.js") != "old" {
				t.Fatal("partial update")
			}
			fail = false
			valid := next
			next = strings.Replace(next, "storage", "tabs", 1)
			if _, e := install(root, name, get); e == nil || load("worker.js") != "old" {
				t.Fatal("permission change")
			}
			next = valid
			if _, e := install(root, name, get); e != nil || load("worker.js") != "new" || load("manifest.json") != valid {
				t.Fatal("update", e)
			}
			if name == "Wooting" && load("order.js") != "customer only" {
				t.Fatal("lost local order")
			}
			next = current
			if _, e := install(root, name, get); e != nil || load("manifest.json") != valid {
				t.Fatal("downgrade")
			}
			for _, f := range files[name] {
				if _, e := os.Stat(filepath.Join("..", name, f)); e != nil {
					t.Fatal(fmt.Sprint("missing file ", e))
				}
			}
		})
	}
}
