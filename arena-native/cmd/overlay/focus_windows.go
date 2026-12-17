//go:build windows

package main

import (
	"syscall"
	"unsafe"
)

var (
	user32               = syscall.NewLazyDLL("user32.dll")
	procGetForeground    = user32.NewProc("GetForegroundWindow")
	procSetForeground    = user32.NewProc("SetForegroundWindow")
	procFindWindowW      = user32.NewProc("FindWindowW")
	procGetWindowLongPtr = user32.NewProc("GetWindowLongPtrW")
	procSetWindowLongPtr = user32.NewProc("SetWindowLongPtrW")
	procGetCursorPos     = user32.NewProc("GetCursorPos")
	procGetAsyncKeyState = user32.NewProc("GetAsyncKeyState")
)

type winPoint struct {
	X int32
	Y int32
}

const (
	gwlExStyle      = ^uintptr(19) // -20 (GWL_EXSTYLE)
	wsExTransparent = 0x00000020
	wsExToolWindow  = 0x00000080
	wsExNoActivate  = 0x08000000
)

func capturePrevFocus() uintptr {
	hwnd, _, _ := procGetForeground.Call()
	return hwnd
}

func enforceNoFocus(prevFocus uintptr, title string) {
	tp, err := syscall.UTF16PtrFromString(title)
	if err == nil {
		hwnd, _, _ := procFindWindowW.Call(0, uintptr(unsafe.Pointer(tp)))
		if hwnd != 0 {
			exStyle, _, _ := procGetWindowLongPtr.Call(hwnd, gwlExStyle)
			newStyle := exStyle | wsExNoActivate | wsExToolWindow | wsExTransparent
			procSetWindowLongPtr.Call(hwnd, gwlExStyle, newStyle)
		}
	}
	if prevFocus != 0 {
		procSetForeground.Call(prevFocus)
	}
}

func getLeftClickPos() (int, int, bool) {
	var pt winPoint
	ok, _, _ := procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	if ok == 0 {
		return 0, 0, false
	}
	state, _, _ := procGetAsyncKeyState.Call(0x01) // VK_LBUTTON
	if (state & 0x8000) != 0 {
		return int(pt.X), int(pt.Y), true
	}
	return 0, 0, false
}

func isPanicCornerClicked(maxX, maxY int) bool {
	x, y, ok := getLeftClickPos()
	return ok && x >= maxX-84 && y >= maxY-36
}
