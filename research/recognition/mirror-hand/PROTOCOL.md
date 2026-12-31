# Fruit in the hand: what is compared, fixed before the test photos are looked at

**Question.** Does another detector with clear rights name fruit held in a hand or near a face more often than the
running one, without more wrong names?

**Photos.** 1,400 Open Images photos (CC BY 2.0), chosen from published labels only: 260 with a person and at least one
separate apple, banana, orange or carrot, 340 with a person and other produce, 800 with a hand and a face and no produce label.
Split by photographer: 545 development, 855 test. In 78 photos the held items were marked by eye on the published
boxes, before any model ran: 41 on development, 47 on test. `plan.py` and `mark_held.py`; set sha256
`e7b64a8a973fe5100018155262134f2d8f56267d2837ac7c0fb6b7ff0d6a41d9`.

**Not independent in one way.** Nearly all photos with fruit were also in an earlier round of this project. Neither detector
was trained on Open Images and nothing is fitted on these photos here, but they are not new to the project.

**Compared.** Shipped: COCO-SSD lite MobileNet v2 from .58, on the whole picture, and on the three views the running
mirror takes in turn (whole, hands, or the two sides). New: `src/produce-worker.js` as built, whole picture only, from .72.
That number was chosen on development: the lowest with no more wrong names than the shipped detector, in total and in photos without produce.

**Counted.** Right: the right name at IoU .5 on a separate item. In a pile of the same product: not counted. Everything else: wrong.
Labels are incomplete, so all wrong names of both are also judged by eye, mixed, without the system being shown.

**Decides.** Held items on test, whole picture against whole picture, 95% interval over photographers. Shown if it is above zero
and there are not more wrong names. The test photos are run once; nothing changes afterwards.

## Moving pictures, fixed before the test clips are run

Each photo with a held item becomes a clip of 6 seconds at 30 pictures a second: shifted, turned a little and scaled as by a hand (`clips.mjs`).
Synthetic motion on real photos, not video. It goes through the real iframe, workers and tracker of the mirror. Counted: share of time that
the right name is on the held item, share of time that any wrong name is shown, share of time with measured colours, changes of number. Shipped main
f7ee2f5 against this engine; on development 45% against 65% of the time, colours 25% against 48%. Test clips are run once.

## Second round of clips: wrong names stayed too long

Written before the runs. On test clips H0 kept wrong names on the screen longer than the scanner of today. The cause was looked for on development clips only:
22 clips of other produce that the shipped detector gives one of the four names, and the 37 held ones.

*Choice, on development:* of the variants with right names and colours at least as often as today, the one with the least time of wrong names.

*Check:* test photos of other produce that were never used as a clip and to which the shipped detector gives a name of .5 or more in a view. Once, today's scanner and H0
in the same round, both entrances. The 41 held test clips are run again; that is a second use of them, and it chose nothing.

*H0 is good enough when,* against today: wrong names on the new clips not proven longer (95% interval over photographers holds zero), and on the held clips right
names and colours not fewer by more than 3 points. Whatever comes out is reported, and nothing is changed after it.
