80HE+ Shipment Watch 1.5.0 • Chrome 120 or newer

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

COUNTDOWN
Days are counted from today's local calendar date to the estimated
delivery window. On the way uses the same estimate once the shipment
is in transit. No exact arrival hour or separate carrier feed is assumed.
The countdown is hidden for unrecognized dates and delivered orders.

Appearance
Select Carbon, Ghost or Ultraviolet with the three color buttons.
Unofficial tracker. Product image and Wooting mark belong to Wooting.
Source https://wooting.io/wooting-80he-plus

Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
