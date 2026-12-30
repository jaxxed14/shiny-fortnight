package main

import "fmt"

func lock() (func(), error) { return func() {}, nil }
func show(s string)         { fmt.Println(s) }
