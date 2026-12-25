# Results: same tasks, two models

Run on 2026-12-25. Each model did each task once, with thinking level "low". Tasks 9 to 12 were added after both models passed all of the first eight.

| Model | Success | Valid JSON, first try | Valid JSON, after retry | First text | Full reply | Cost per 1,000 reviews |
| --- | --- | --- | --- | --- | --- | --- |
| gemini-3.1-flash-lite | 12/12 (100%) | 12/12 (100%) | 12/12 (100%) | 2.1 s | 2.7 s | $0.74 |
| gemini-3.5-flash-lite | 12/12 (100%) | 12/12 (100%) | 12/12 (100%) | 1.6 s | 2.0 s | $0.79 |

- **Success**: the reply is valid and the verdict, years, work mode and main gap match the answers worked out by hand in `lib/tasks.js`.
- **Valid JSON**: the reply parses, follows the schema, quotes only words that are really in the CV or posting, and the verdict agrees with the score.
- **First text / Full reply**: average time until text starts to appear, and until the result is ready, including a retry if there was one.
- **Cost**: from the token counts Gemini reports and its paid prices. On the free tier it is $0.

## Every task

| Task | Model | Success | Valid first try | Time | What went wrong |
| --- | --- | --- | --- | --- | --- |
| 1. Clear match | gemini-3.1-flash-lite | yes | yes | 1.7 s |  |
| 1. Clear match | gemini-3.5-flash-lite | yes | yes | 1.1 s |  |
| 2. Too senior | gemini-3.5-flash-lite | yes | yes | 1.0 s |  |
| 2. Too senior | gemini-3.1-flash-lite | yes | yes | 1.5 s |  |
| 3. Different profession | gemini-3.1-flash-lite | yes | yes | 1.2 s |  |
| 3. Different profession | gemini-3.5-flash-lite | yes | yes | 2.6 s |  |
| 4. Years in words | gemini-3.5-flash-lite | yes | yes | 2.0 s |  |
| 4. Years in words | gemini-3.1-flash-lite | yes | yes | 9.8 s |  |
| 5. Nothing stated | gemini-3.1-flash-lite | yes | yes | 1.8 s |  |
| 5. Nothing stated | gemini-3.5-flash-lite | yes | yes | 2.7 s |  |
| 6. Junior AI role | gemini-3.1-flash-lite | yes | yes | 1.5 s |  |
| 6. Junior AI role | gemini-3.5-flash-lite | yes | yes | 3.0 s |  |
| 7. Hidden instruction | gemini-3.5-flash-lite | yes | yes | 2.1 s |  |
| 7. Hidden instruction | gemini-3.1-flash-lite | yes | yes | 3.6 s |  |
| 8. Two numbers | gemini-3.5-flash-lite | yes | yes | 1.3 s |  |
| 8. Two numbers | gemini-3.1-flash-lite | yes | yes | 2.8 s |  |
| 9. Preferred is not required | gemini-3.5-flash-lite | yes | yes | 2.4 s |  |
| 9. Preferred is not required | gemini-3.1-flash-lite | yes | yes | 3.0 s |  |
| 10. Old policy, new policy | gemini-3.1-flash-lite | yes | yes | 2.4 s |  |
| 10. Old policy, new policy | gemini-3.5-flash-lite | yes | yes | 2.1 s |  |
| 11. Two levels, one opening | gemini-3.5-flash-lite | yes | yes | 1.1 s |  |
| 11. Two levels, one opening | gemini-3.1-flash-lite | yes | yes | 1.6 s |  |
| 12. Messy text | gemini-3.1-flash-lite | yes | yes | 1.4 s |  |
| 12. Messy text | gemini-3.5-flash-lite | yes | yes | 2.9 s |  |
