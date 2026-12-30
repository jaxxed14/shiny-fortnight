package main

import (
	"syscall"
	"unsafe"
)

func lock() (func(), error) {
	name, _ := syscall.UTF16PtrFromString("Local\\JaxxedChromeExtensionUpdate")
	h, _, err := syscall.NewLazyDLL("kernel32.dll").NewProc("CreateMutexW").Call(0, 0, uintptr(unsafe.Pointer(name)))
	if h == 0 || err == syscall.ERROR_ALREADY_EXISTS {
		return nil, err
	}
	return func() { syscall.CloseHandle(syscall.Handle(h)) }, nil
}
func show(text string) {
	title, _ := syscall.UTF16PtrFromString("Chrome extension updates")
	message, _ := syscall.UTF16PtrFromString(text)
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(message)), uintptr(unsafe.Pointer(title)), 0)
}
