Phone Relay for Windows x64

Extract all files to a permanent folder. Run Start phone alerts.cmd.
Choose Y for a Windows Startup shortcut or N for this session only.
Run Check updates.exe in your existing extensions folder.
Use Test phone alert in Wooting 1.6.1 or Jaxxed 1.4.1 or later.
Keep Chrome running. Stop phone alerts.cmd stops the helper and removes startup.

This unsigned helper accepts requests from Chrome extension origins on
127.0.0.1:47826 and forwards alerts only to https://ntfy.sh/.
Other installed extensions or local programs can submit messages if they
know the topic. Use a random topic. No messages or topics are saved by the
helper. The public ntfy service may cache messages.
Source: https://github.com/jaxxed14/shiny-fortnight/tree/main/relay
