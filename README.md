# Word Caller

A mobile word game: type in any number of words, press **Start**, and the phone
speaks them one at a time with the gap you choose between words.

*Developed by Prof. Prince.*

## Features
- Enter any number of words, separated by commas, spaces or new lines
- Adjustable time between words (0.5 – 20 s, plus 1/3/5/10 s quick buttons)
- Pause / resume, replay the current word, skip to the next word
- Each word is picked at random, so the same word can come up more than once
- Choose how many words to call, or play non-stop
- Go back to the previous word or forward to the next
- Options: hide the word (for spelling tests), say each word twice,
  speaking speed, voice choice
- Remembers your words and settings
- Works offline and can be installed to the home screen (PWA)

## Running it on your phone
It is a plain HTML/JS app with no build step. Speech uses the browser's
built-in Web Speech API, so no internet or API key is needed for audio.

1. Host the folder on any static host — for example enable **GitHub Pages**
   for this repository (Settings → Pages → deploy from branch).
2. Open the page in Chrome (Android) or Safari (iPhone).
3. Optional: use **Add to Home screen** to install it like an app.

Tip: on iPhone make sure the silent switch is off, otherwise speech may be muted.

For local testing on a computer: `python3 -m http.server` and open
http://localhost:8000.
