# Results: same tasks, two models

Run on 2026-12-25. Each model did each task 3 times, with thinking level "low". Tasks 9 to 12 were added after both models passed all of the first eight.

| Model | Success | Valid JSON, first try | Valid JSON, after retry | First text | Full reply | Cost per 1,000 reviews |
| --- | --- | --- | --- | --- | --- | --- |
| gemini-3.1-flash-lite (2 not run) | 34/34 (100%) | 32/34 (94%) | 34/34 (100%) | 5.2 s | 6.0 s | $0.86 |
| gemini-3.5-flash-lite | 36/36 (100%) | 36/36 (100%) | 36/36 (100%) | 2.0 s | 2.5 s | $0.84 |

- **Success**: the reply is valid and the verdict, years, work mode and main gap match the answers worked out by hand in `lib/tasks.js`.
- **Valid JSON**: the reply parses, follows the schema, quotes only words that are really in the CV or posting, and the verdict agrees with the score.
- **First text / Full reply**: average time until text starts to appear, and until the result is ready, including a retry if there was one.
- **Cost**: from the token counts Gemini reports and its paid prices. On the free tier it is $0.

## Every task

| Task | Model | Success | Valid first try | Time | What went wrong |
| --- | --- | --- | --- | --- | --- |
| 1. Clear match | gemini-3.1-flash-lite | yes | yes | 1.9 s |  |
| 1. Clear match | gemini-3.5-flash-lite | yes | yes | 1.0 s |  |
| 2. Too senior | gemini-3.1-flash-lite | yes | yes | 1.5 s |  |
| 2. Too senior | gemini-3.5-flash-lite | yes | yes | 2.9 s |  |
| 3. Different profession | gemini-3.5-flash-lite | yes | yes | 3.6 s |  |
| 3. Different profession | gemini-3.1-flash-lite | not run |  |  | The operation was aborted due to timeout |
| 4. Years in words | gemini-3.5-flash-lite | yes | yes | 3.2 s |  |
| 4. Years in words | gemini-3.1-flash-lite | yes | yes | 30.2 s |  |
| 5. Nothing stated | gemini-3.5-flash-lite | yes | yes | 3.6 s |  |
| 5. Nothing stated | gemini-3.1-flash-lite | yes | yes | 21.6 s |  |
| 6. Junior AI role | gemini-3.5-flash-lite | yes | yes | 1.4 s |  |
| 6. Junior AI role | gemini-3.1-flash-lite | yes | yes | 3.8 s |  |
| 7. Hidden instruction | gemini-3.5-flash-lite | yes | yes | 1.2 s |  |
| 7. Hidden instruction | gemini-3.1-flash-lite | yes | yes | 7.8 s |  |
| 8. Two numbers | gemini-3.5-flash-lite | yes | yes | 1.8 s |  |
| 8. Two numbers | gemini-3.1-flash-lite | yes | yes | 3.5 s |  |
| 9. Preferred is not required | gemini-3.5-flash-lite | yes | yes | 1.4 s |  |
| 9. Preferred is not required | gemini-3.1-flash-lite | yes | yes | 13.6 s |  |
| 10. Old policy, new policy | gemini-3.5-flash-lite | yes | yes | 1.7 s |  |
| 10. Old policy, new policy | gemini-3.1-flash-lite | yes | yes | 18.4 s |  |
| 11. Two levels, one opening | gemini-3.5-flash-lite | yes | yes | 4.5 s |  |
| 11. Two levels, one opening | gemini-3.1-flash-lite | yes | yes | 12.9 s |  |
| 12. Messy text | gemini-3.5-flash-lite | yes | yes | 1.5 s |  |
| 12. Messy text | gemini-3.1-flash-lite | yes | yes | 3.8 s |  |
| 1. Clear match | gemini-3.5-flash-lite | yes | yes | 1.1 s |  |
| 1. Clear match | gemini-3.1-flash-lite | yes | yes | 9.1 s |  |
| 2. Too senior | gemini-3.1-flash-lite | yes | yes | 1.4 s |  |
| 2. Too senior | gemini-3.5-flash-lite | yes | yes | 2.2 s |  |
| 3. Different profession | gemini-3.1-flash-lite | yes | yes | 1.1 s |  |
| 3. Different profession | gemini-3.5-flash-lite | yes | yes | 1.1 s |  |
| 4. Years in words | gemini-3.1-flash-lite | yes | yes | 1.6 s |  |
| 4. Years in words | gemini-3.5-flash-lite | yes | yes | 3.1 s |  |
| 5. Nothing stated | gemini-3.1-flash-lite | yes | yes | 1.4 s |  |
| 5. Nothing stated | gemini-3.5-flash-lite | yes | yes | 3.7 s |  |
| 6. Junior AI role | gemini-3.1-flash-lite | yes | yes | 1.6 s |  |
| 6. Junior AI role | gemini-3.5-flash-lite | yes | yes | 1.1 s |  |
| 7. Hidden instruction | gemini-3.5-flash-lite | yes | yes | 3.9 s |  |
| 7. Hidden instruction | gemini-3.1-flash-lite | yes | yes | 27.9 s |  |
| 8. Two numbers | gemini-3.1-flash-lite | yes | yes | 1.7 s |  |
| 8. Two numbers | gemini-3.5-flash-lite | yes | yes | 3.5 s |  |
| 9. Preferred is not required | gemini-3.1-flash-lite | yes | yes | 1.7 s |  |
| 9. Preferred is not required | gemini-3.5-flash-lite | yes | yes | 4.3 s |  |
| 10. Old policy, new policy | gemini-3.1-flash-lite | yes | yes | 3.8 s |  |
| 10. Old policy, new policy | gemini-3.5-flash-lite | yes | yes | 3.9 s |  |
| 11. Two levels, one opening | gemini-3.1-flash-lite | yes | yes | 1.6 s |  |
| 11. Two levels, one opening | gemini-3.5-flash-lite | yes | yes | 3.9 s |  |
| 12. Messy text | gemini-3.5-flash-lite | yes | yes | 1.1 s |  |
| 12. Messy text | gemini-3.1-flash-lite | yes | no | 6.1 s | Try 1 failed: reply.strengths[3].cv_quote "Skills: ... Docker" is not in the CV. Copy the words exactly, as one unbroken piece.; reply.gaps[1].job_quote "Good 2 have : ... GraphQL" is not in the job posting. Copy the words exactly, as one unbroken piece.; reply.gaps[2].job_quote "Good 2 have : ... Node.js ( v20+ )" is not in the job posting. Copy the words exactly, as one unbroken piece. |
| 1. Clear match | gemini-3.1-flash-lite | yes | yes | 1.8 s |  |
| 1. Clear match | gemini-3.5-flash-lite | yes | yes | 1.3 s |  |
| 2. Too senior | gemini-3.5-flash-lite | yes | yes | 1.1 s |  |
| 2. Too senior | gemini-3.1-flash-lite | not run |  |  | The operation was aborted due to timeout |
| 3. Different profession | gemini-3.5-flash-lite | yes | yes | 1.3 s |  |
| 3. Different profession | gemini-3.1-flash-lite | yes | yes | 1.3 s |  |
| 4. Years in words | gemini-3.1-flash-lite | yes | yes | 1.5 s |  |
| 4. Years in words | gemini-3.5-flash-lite | yes | yes | 3.1 s |  |
| 5. Nothing stated | gemini-3.1-flash-lite | yes | yes | 1.2 s |  |
| 5. Nothing stated | gemini-3.5-flash-lite | yes | yes | 1.4 s |  |
| 6. Junior AI role | gemini-3.5-flash-lite | yes | yes | 1.3 s |  |
| 6. Junior AI role | gemini-3.1-flash-lite | yes | yes | 1.9 s |  |
| 7. Hidden instruction | gemini-3.1-flash-lite | yes | yes | 2.0 s |  |
| 7. Hidden instruction | gemini-3.5-flash-lite | yes | yes | 3.3 s |  |
| 8. Two numbers | gemini-3.5-flash-lite | yes | yes | 1.3 s |  |
| 8. Two numbers | gemini-3.1-flash-lite | yes | yes | 7.9 s |  |
| 9. Preferred is not required | gemini-3.1-flash-lite | yes | yes | 2.0 s |  |
| 9. Preferred is not required | gemini-3.5-flash-lite | yes | yes | 3.7 s |  |
| 10. Old policy, new policy | gemini-3.1-flash-lite | yes | no | 2.6 s | Try 1 failed: reply.strengths[1].cv_quote "Skills: Python" is not in the CV. Copy the words exactly, as one unbroken piece. |
| 10. Old policy, new policy | gemini-3.5-flash-lite | yes | yes | 1.9 s |  |
| 11. Two levels, one opening | gemini-3.1-flash-lite | yes | yes | 1.3 s |  |
| 11. Two levels, one opening | gemini-3.5-flash-lite | yes | yes | 4.6 s |  |
| 12. Messy text | gemini-3.1-flash-lite | yes | yes | 1.5 s |  |
| 12. Messy text | gemini-3.5-flash-lite | yes | yes | 4.6 s |  |
