# Evaluation

Status on 26 Dec 2026: **only synthetic bills have been tested. No real bill has been read yet.** Record real counts only, including failures. Never put names, addresses, consumer numbers or bill images here.

## 1. Bill reading (Document AI Extract)
Compare each value with the bill by hand. This test decides whether we go photo-first, PDF-first or typed entry first.

| Bill | Type (PDF or photo) | Mode | Units | Dates | Charges | Total | Fields correct / checked | Seconds |
|---|---|---|---|---|---|---|---|---|
| Synthetic sample, older | PNG, clean render | basic | correct | correct | correct | correct | 12 / 12 | 25 |
| Synthetic sample, newer | PNG, clean render | basic | correct | correct | correct | correct | 12 / 12 | 25 |

These are clean images made from our own sample files, so they say nothing about accuracy on real bills or phone photos.

## 2. Calculations
| Date | Commit | Tests passed / total | Notes |
|---|---|---|---|
| 26 Dec 2026 | 2ecc518 | 116 / 116 | All unit and API tests, with Sarvam mocked. Browser tests: 17 / 17, also mocked. |

## 3. Explanation and speech
| Language | Cases | Numbers all correct | Template used | Checked by a speaker |
|---|---|---|---|---|
| Gujarati | 4 | 4 / 4 | 0 / 4 | No |
| Hindi | 4 | 4 / 4 | 0 / 4 | No |
| English | 4 | 4 / 4 | 0 / 4 | No |

Live calls at commit 2ecc518, one pair of synthetic bills, half with a savings estimate. Replies took about 1 second. "Numbers all correct" means every number matched a calculated value for that bill pair.

Speech: one live clip per language returned playable WAV data in 9 to 14 seconds, with the three requests sent together. Nobody has listened to them yet.

## 4. People
Get consent first. No names.

| Person | Device | Finished without help | Minutes | What confused them |
|---|---|---|---|---|

## Known failures
- Fixed in 2ecc518: in the first live round of 9 explanations, 2 of 3 Hindi replies with savings came back in English, 1 Hindi reply wrote units as rupees, 2 replies invented a zero saving, and 1 Gujarati reply invented a fan.
- Open: speech takes 9 to 14 seconds, too slow for a smooth demo.
