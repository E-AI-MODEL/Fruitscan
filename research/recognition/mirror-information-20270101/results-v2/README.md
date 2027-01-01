# Information-only Mirror V2: completed development measurements

Exact tested code head ed587451cc09757f13ed34851561c96122099d26 (PR 22), released H0 e4dd41840d20b94ef2d337e817e62d6d65e8e62b. The live Anatomiespiegel host is identical in both variants. The candidate removes the trained contour-worker entirely from the product information mirror, retains the released naming detector and small visible colour measurements, and keeps complete standalone 3Dscan reconstruction. The direct red/green apple patch condition rule was selected on the development panel; no change to detector weights. Full standalone executable index body is byte-identical after substituting its mirror-only import name; 78 of 81 release files are exactly identical.

## Paired development results

| Measure | Released H0 | V2 |
|---|---:|---:|
| Joint host, correct held-product label time (4 target photos) | 29.84% | 34.44% |
| Joint host, observed-colour bar time | 20.13% | 30.56% |
| Joint host, wrong name time on one pear photo | 94.07% | 58.53% |
| Joint host, mean activation | 2,487 ms | 2,233 ms |
| Joint host, sessions starting trained contour worker | 4/5 | 0/5 |
| Joint host, stream stopped | 5/5 | 5/5 |
| Oracle hand-box replay, correct label time (13 held target photos) | 83.34% | 83.28% |
| Oracle replay, observed-colour bar time | 55.15% | 56.45% |
| Oracle replay, all wrong-name time | 9.85% | 8.73% |
| Oracle replay, wrong-name time on six negative photos | 32.83% | 27.44% |
| Oracle replay, photos with any wrong name (20 photos) | 3 | 3 |

The full replay extends the first nine paired development cases to all previously qualified 20 photographs, 40 runs in total, without re-tuning after the nine-case result. It is not a new independent source test: these photographs have been used for past development and the apple rule was examined on this source. In the full replay there is a transient new wrong orange label on one apple photo, while an old wrong label on a mango photo disappears; the overall wrong-name time decreases and wrong-case count stays the same. The change in correct label time is -0.06 percentage points, not proof of equivalence or a statistically established accuracy regression. The full-host workload is simulated camera input with real MediaPipe running on software GL, not physical mobile performance; low-speed scenes still need substantially better scheduling and the released four-class detector still confuses pear with apple. No new recognition claim is made.

A separate previously acquired single-source crop panel (four apples and four oranges, source revision 65d4488, CC BY 4.0, Sultana/Jahan/Uddin 2022 DOI 10.17632/bdd69gyhv8.1) was not used in development of this specific threshold. Both calculations returned exactly identical condition values on all 16 repeated crops, 14 observed; this tests the colour calculation, not recognition or real phone performance.

Local real browser standalone and mirror product-engine tests both passed; mirror host timer waited at most 46 ms in that synthetic-camera test, actual measured banana colour bar present, no trained contour worker, blank picture clears, one borrowed camera, stop/restart. The final CI must validate the distinct rendering contracts, not the old requirement for equal contour reconstruction in both views: check the real standalone surface-worker results and the mirror's normalized current label/condition with no contour jobs. Do not equate observed peel colour with shelf life or food safety.

The revised distinct-rendering browser test passed locally for six source fixtures: the standalone executed the real contour worker, while the mirror returned valid anchored product information and never requested it. Earlier CI passed the standalone and mirror product-engine tests but failed the now-obsolete cross-view contour-parity assertion; the replacement asserts the new positive contract rather than skipping the test.
