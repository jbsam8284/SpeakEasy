# SpeakEasy

Practise speaking out loud and see how it went. SpeakEasy shows your script on a teleprompter that scrolls at the pace you set, records you in the browser, times you, and then measures your pace, your pauses and the life in your voice. Every take gets a score, plain-language feedback and charts, on screen and in a downloadable report. It is made for real situations: job interviews, the one-minute self-introduction at campus placements, a two-minute pitch to investors, a news bulletin, a seminar talk and a call centre call. It runs entirely in the browser: no server, no database, no sign-in. Recordings never leave the device.

## What it does

- Script: write or paste a script, or open a plain text file. Lines that start with # are headings; text in [square brackets] is a cue (a slide change, the customer speaking, a question) that shows on the prompter but is not read. Set a target time, a target pace in words a minute and how long a pause counts as long. The word count, expected time and sentences show as you type.
- Teleprompter: large text that scrolls smoothly so the word you are on sits at the reading line, with three ways to move: at a steady pace you can change while reading, only while you are speaking (it waits when you stop), or by hand. Cues hold the prompter for a moment. Countdown, four text sizes, mirror image for a glass prompter, full screen, and keyboard keys (Space to pause, arrows to change speed).
- Recording and timer: records the microphone in the browser while you read, with a level meter, a timer against the target time, and a bar that turns orange near the end and red when you run over. You can also open a recording made elsewhere (WAV, MP3, M4A and others the browser can play).
- Analysis of each take: speaking time, pace in words a minute (from the script when the whole script was read, otherwise estimated from syllables), speaking rate without pauses, every pause of a quarter second or more, long pauses, pauses at punctuation and pauses in the middle of a phrase, words between pauses, the usual pitch of the voice and how much it rises and falls, loudness and how far the voice drops at the end of a phrase.
- Feedback: a score out of 100, a scorecard (time, pace, pausing, long pauses, where pauses fall, voice, loudness) with good, could be better or needs work, plain-language advice and one thing to try next time.
- Charts: the take second by second with its pauses (tap a pause to hear it), the script with each pause marked where it fell, pace through the take against the target band, and the rise and fall of the voice. Progress over takes.
- Real-life practice scripts: job interview answers, a one-minute campus placement self-introduction, a two-minute pitch to investors, a news bulletin at newsreader pace, a student seminar presentation and a call centre greeting and reply; and a blank one for your own script.
- Report as a single web page to download, or print and save as PDF. Results as a CSV file for spreadsheets. Each take's recording can be downloaded as a WAV file. Practices (script, targets and results, not the recordings) saved and opened as JSON files.
- Installs as an app on phones and computers and works offline. Light and dark themes.

## Files

- `index.html` the page
- `js/speech.js` all the sound analysis: reading the script, resampling, loudness, pauses, syllables, pitch, pace and the scorecard (no page code; can be tested on its own with Node)
- `js/charts.js` the charts (plain SVG, no chart library)
- `js/templates.js` the practice scripts and default settings
- `js/app.js` screens, teleprompter, recording, saving, reports
- `css/app.css`, `css/report.css` styles
- `sw.js` offline support; `manifest.webmanifest` and `icons/` for installing

## Privacy

Recordings are made and analysed in the browser and kept in the browser's own storage on that device (the last six takes of each practice). Nothing is uploaded. There is no live speech-to-text, because the speech recognition built into browsers sends the sound to an outside server.

## Where the practice scripts come from

All the practice scripts were written for SpeakEasy. The people, companies, products and news stories in them are invented.

## Methods

- Sound is turned to mono at 16,000 samples a second. Loudness is measured in 25 ms frames every 10 ms.
- Speech and silence: a frame is speech when it is louder than a threshold set between the background noise (10th percentile) and the loud speech (97th percentile), with a little hysteresis; very short gaps are filled and very short bursts dropped. A pause is a silence of 0.25 s or more between stretches of speech (De Jong and Bosker 2013).
- Syllables are counted as peaks of loudness in voiced sound that stand out from the dips around them, after De Jong and Wempe (2009).
- Pitch by normalised autocorrelation, with octave checks and smoothing, after Boersma (1993). Voice variety is the standard deviation of pitch in semitones.
- Pace counts the words of the script over the speaking time when the whole script was read; otherwise words are estimated from syllables using the script's syllables per word.
- Pause positions in the script are estimated by matching syllables heard to the syllables of the script, so treat them as close, not exact.
- Typical rates: conversation and interviews about 120 to 150 words a minute, presentations 110 to 140, news reading about 150 to 170 (each practice script gives its own target).

SpeakEasy measures delivery, not content. It cannot tell whether a word was said correctly; listen to the take as well as reading the numbers.
