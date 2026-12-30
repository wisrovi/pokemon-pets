//go:build linux

package main

/*
#cgo LDFLAGS: -lX11
#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <stdlib.h>
#include <string.h>

static Window captureActiveX11Window() {
	Display *dpy = XOpenDisplay(NULL);
	if (!dpy) return 0;
	Window focus = 0;
	int revert = 0;
	XGetInputFocus(dpy, &focus, &revert);
	XCloseDisplay(dpy);
	return focus;
}

static Window findWindowByTitle(Display *dpy, Window root, const char *target) {
	XTextProperty prop;
	if (XGetWMName(dpy, root, &prop) && prop.value) {
		int match = strcmp((const char *)prop.value, target) == 0;
		XFree(prop.value);
		if (match) return root;
	}
	Window r, p;
	Window *children = NULL;
	unsigned int n = 0;
	if (!XQueryTree(dpy, root, &r, &p, &children, &n)) return 0;
	Window found = 0;
	for (unsigned int i = 0; i < n && !found; i++) {
		found = findWindowByTitle(dpy, children[i], target);
	}
	if (children) XFree(children);
	return found;
}

static void applyNoFocusAndRestore(Window prevWin, const char *title) {
	Display *dpy = XOpenDisplay(NULL);
	if (!dpy) return;
	Window root = DefaultRootWindow(dpy);
	Window overlay = findWindowByTitle(dpy, root, title);
	if (overlay) {
		// Prevent window manager from ever assigning keyboard input focus to the overlay
		XWMHints *hints = XGetWMHints(dpy, overlay);
		XWMHints localHints;
		if (hints) {
			localHints = *hints;
			XFree(hints);
		} else {
			memset(&localHints, 0, sizeof(localHints));
		}
		localHints.flags |= InputHint;
		localHints.input = False;
		XSetWMHints(dpy, overlay, &localHints);

		// Mark as notification/dock-style non-focusable floating overlay
		Atom wmType = XInternAtom(dpy, "_NET_WM_WINDOW_TYPE", False);
		Atom wmNotification = XInternAtom(dpy, "_NET_WM_WINDOW_TYPE_NOTIFICATION", False);
		XChangeProperty(dpy, overlay, wmType, XA_ATOM, 32, PropModeReplace, (unsigned char *)&wmNotification, 1);

		// Set WM_CLASS so docks/taskbars never display "Ebitengine-Application"
		XClassHint *classHint = XAllocClassHint();
		if (classHint) {
			classHint->res_name = "wpokemon";
			classHint->res_class = (char *)title;
			XSetClassHint(dpy, overlay, classHint);
			XFree(classHint);
		}

		// Request EWMH skip taskbar & skip pager (both property and ClientMessage for mapped windows)
		Atom wmState = XInternAtom(dpy, "_NET_WM_STATE", False);
		Atom skipTaskbar = XInternAtom(dpy, "_NET_WM_STATE_SKIP_TASKBAR", False);
		Atom skipPager = XInternAtom(dpy, "_NET_WM_STATE_SKIP_PAGER", False);
		Atom states[2] = { skipTaskbar, skipPager };
		XChangeProperty(dpy, overlay, wmState, XA_ATOM, 32, PropModeAppend, (unsigned char *)states, 2);

		XEvent xev;
		memset(&xev, 0, sizeof(xev));
		xev.type = ClientMessage;
		xev.xclient.window = overlay;
		xev.xclient.message_type = wmState;
		xev.xclient.format = 32;
		xev.xclient.data.l[0] = 1; // _NET_WM_STATE_ADD
		xev.xclient.data.l[1] = (long)skipTaskbar;
		xev.xclient.data.l[2] = (long)skipPager;
		xev.xclient.data.l[3] = 1;
		XSendEvent(dpy, root, False, SubstructureRedirectMask | SubstructureNotifyMask, &xev);
	}
	if (prevWin != 0 && prevWin != overlay) {
		XSetInputFocus(dpy, prevWin, RevertToParent, CurrentTime);
	}
	XFlush(dpy);
	XCloseDisplay(dpy);
}

static Window cachedOverlayWin = 0;

static int getLeftClickPosX11(int *outX, int *outY) {
	Display *dpy = XOpenDisplay(NULL);
	if (!dpy) return 0;
	Window root = DefaultRootWindow(dpy);
	if (!cachedOverlayWin) {
		cachedOverlayWin = findWindowByTitle(dpy, root, "wPokemon Arena");
	}
	Window target = cachedOverlayWin ? cachedOverlayWin : root;
	Window rRet = 0, cRet = 0;
	int rx = 0, ry = 0, wx = 0, wy = 0;
	unsigned int mask = 0;
	int clicked = 0;
	if (XQueryPointer(dpy, target, &rRet, &cRet, &rx, &ry, &wx, &wy, &mask)) {
		if (mask & Button1Mask) {
			*outX = cachedOverlayWin ? wx : rx;
			*outY = cachedOverlayWin ? wy : ry;
			clicked = 1;
		}
	} else {
		cachedOverlayWin = 0;
	}
	XCloseDisplay(dpy);
	return clicked;
}
*/
import "C"
import "unsafe"

func capturePrevFocus() uintptr {
	return uintptr(C.captureActiveX11Window())
}

func enforceNoFocus(prevFocus uintptr, title string) {
	ct := C.CString(title)
	defer C.free(unsafe.Pointer(ct))
	C.applyNoFocusAndRestore(C.Window(prevFocus), ct)
}

func getLeftClickPos() (int, int, bool) {
	var cx, cy C.int
	if C.getLeftClickPosX11(&cx, &cy) != 0 {
		return int(cx), int(cy), true
	}
	return 0, 0, false
}

func isPanicCornerClicked(maxX, maxY int) bool {
	x, y, ok := getLeftClickPos()
	return ok && x >= maxX-84 && y >= maxY-36
}
