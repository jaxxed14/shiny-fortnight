80HE+ Shipment Watch 1.4.0 • Chrome 120 or newer

This folder contains your order link. Keep it private.

UPDATE
Disable the old Shipment Watch in chrome://extensions first. Extract this
ZIP over the old extension files in the same folder, then click Reload
and enable the extension. Approve the new offscreen permission if prompted.
If you use a new folder, remove the previous extension before loading the
new one. Two installed copies would run separate checks.

SETUP
1. If this is a new install, turn on Developer mode at chrome://extensions
   and choose Load unpacked. Select the folder containing manifest.json.
2. Use Open order to sign in to Wooting Hub in this profile. Use English.
   Refresh the active order tab. Check now reads the displayed Current Stage
   directly from that tab, without refreshing it again.
3. Test alert checks desktop notification permissions. Only Open order
   opens the order for you. Clicking a notification dismisses it.

WAITING ROOM
If Current Stage is visible, Check now reads it even while Q is displayed.
During a queue refresh the badge clears until the queue is confirmed again.
Q means Wooting is busy. The popup shows position and estimated wait when
available. The extension keeps the same page loaded, checks the existing
page every 30 seconds, and lets Wooting refresh it. No fixed queue cutoff.
Leave Chrome running. Exiting Chrome, reloading the extension, a browser
discard, or a site-side session expiry can lose your position.

NORMAL CHECKS
Checks run about every 5 minutes. Hidden mode uses a Chrome offscreen
document. If Wooting blocks embedding or cannot access your session there,
the ! badge indicates an incomplete check or pending alert. If needed,
choose Check settings > Use a temporary background tab and Check now.
In that mode leave the waiting tab open. The extension closes its temporary
tab after a check unless you activate or pin it. Tab checks may appear in
browser history. Mode changes apply to the next new check.

The extension compares the visible text after "Current Stage:" on your
order page, starting with "Shipment to our warehouse". Refreshing the
active order tab triggers a check. Automatic background checks load a fresh
copy, so the order does not have to remain open. If Wooting removes the
label, the last known stage stays in history. No separate carrier websites
are checked. Changes between checks can be missed.

ESTIMATED DELIVERY
The first readable Estimated Delivery date or range is saved silently.
Later changes trigger a priority notification showing the old and new dates,
even if Current Stage stays the same. The popup keeps the last known estimate
when the date is missing. Expected at Warehouse and queue wait times are
separate from delivery. Up to 30 delivery estimates are kept locally.

The extension reads the order page. It never presses order controls.
It stores up to 30 status entries in this Chrome profile and uses no external
notification service. Disable or remove the extension after delivery.

WINDOWS BANNERS
Test alerts and shipment changes request Chrome's highest priority and
ask to stay visible until dismissed. Windows controls banner display.
In Settings > System > Notifications > Google Chrome, turn on Show
notification banners. Check Do not disturb and its automatic rules.
