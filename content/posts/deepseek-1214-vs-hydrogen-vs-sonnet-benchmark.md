+++
title = "The Pepsi Challenge for Coding Agents"
date = 2026-12-15
draft = false
charts = true
minutes = 6
description = "I gave DeepSeek 1214, Gemini Hydrogen and Claude Sonnet the same four real bugs, hid the labels, and let Opus and Neon pick the winner."
tags = ["benchmarks", "llm", "deepseek", "gemini", "claude", "rust", "typescript", "cpp"]
categories = ["Benchmarks"]
+++

![A Pepsi Challenge stand where the box lifts to reveal three bottles labelled with the Claude, DeepSeek and Antigravity logos](/img/pepsi-challenge.jpg)

I've been running my own [software](https://github.com/ezjones/tyson-v1) [factories](https://github.com/ezjones/tyson-v2) for a while, and the main limit on what you can do is just tokens. If I'm not careful, I can use up the weekly limit of a $200 Claude Max plan in two days. After you hit that limit a few times, you end up building all this orchestration around your agents, so you can see what the heck is going on and how to be more token efficient.

The obvious move is to use smaller models: Sonnet (medium) instead of Opus for the coding, with Opus (high) only doing the reviews. It may sound scary to give coding tasks to a smaller model, but these medium models are about where Opus was three months ago anyway. If you were happy using Opus then, Sonnet today is not that bad.

But once Sonnet is doing almost everything, you start running more and more projects in parallel, and you end up hitting the same token limits. I spent quite some time trying to run things locally with Qwen, but I run multiple projects at a time, with multiple agents spawning dozens of subagents, and there is absolutely no way to run that kind of load at home today. And even if you could, it wouldn't be cost-effective, since the hardware would cost you $100k or more. So we are back to picking cheaper models that do a good job.

Last weekend I tried Neon. I kept hearing that it was quite good, so I benchmarked it for a few days, with Hydrogen doing the coding and Neon doing the reviews. To be honest, I saw no difference from my usual Sonnet/Opus combo. Google did it, and now there is no need to be tied to Claude.

Then yesterday DeepSeek 1214 was released, and I thought, why not add it to the mix and run the same benchmarks?

One word on the benchmarks. I do look at [Artificial Analysis](https://artificialanalysis.ai/) and other charts, but they don't tell you much about your own work. I prefer to test these models against real GitHub issues from my own projects, at different levels of complexity and in the three languages I use the most: **Rust**, **TypeScript**, and **C++**. So I dropped all three stacks into the **exact same autonomous engineering loop**, with a coordinator, an implementer, red-to-green TDD, a heavy code reviewer on risky diffs, and a build-and-test gate at the end. Then I ran a blind test and had Opus and Neon pick the winner.

{{< bench-models >}}

Think of it as the **Pepsi Challenge** for coding agents. I stripped every model name, provider string, and branch name out of the diffs, commit logs, TDD logs, and review files, and poured the results into three unmarked cups: **Candidate A, B, and C**, shuffled on every task. I didn't do the tasting myself either. The twist is that the two judges work for two of the brands: **Claude Opus High** and **Gemini 4 Neon High**. Both had read-only access to the real codebases, so they could check edge cases and invariants for themselves.

*I may like soda references too much. I also made [Org Mode Zero](https://ezjones.github.io/org-mode-zero/): same taste, zero Emacs.*

Here is the headline result.

{{< bench-scores >}}

**An open-weight model running on Ollama Cloud beat both Gemini and Claude on total blind score.** And not by sneaking past a sympathetic judge: **both Opus and Neon independently put DeepSeek 1214 in first place at 138 out of 160.**

{{< chart name="bench-judges" >}}

Claude Opus did not hand the trophy to Sonnet. Gemini Neon did not hand the trophy to Hydrogen. Both looked at anonymized diffs across Rust, TypeScript, and C++ and picked the exact same 1st-place winner on **all four tasks**, and agreed on the exact **1st / 2nd / 3rd ranking on three of four**. What the heck is going on.

{{< stats >}}
{{< stat "4 / 4" "Tasks where Opus & Neon agreed on 1st place" "1" >}}
{{< stat "4 / 4" "First-try gate passes for DeepSeek & Sonnet" "3" >}}
{{< stat "0" "Third-place finishes for DeepSeek 1214" "1" >}}
{{< stat "$3.49" "Average Claude list cost per task (Sonnet + Opus)" "2" >}}
{{< /stats >}}

## The tasks

Four real bugs from my active projects. Every model started from the same commit, in its own clean worktree. The last three were high risk, so a bigger model also reviewed the code.

- **Rust UI:** switching out of a modal or sidebar view left the main header hidden, and data that loaded late could overwrite the new view.
- **Rust core:** five leftovers from an earlier review, including getting file sizes out of a download pipeline without a callback workaround, moving a read-only RPC off the write worker, and fixing a race where idle cleanup could kill an active caller.
- **TypeScript:** store an author ID on the server without leaking it to clients, and remove deleted accounts' lines from JSON stored in SQLite without changing the order of the rest.
- **C++:** a table was missing from the SQLite triggers that track changes, so two search caches went stale and lookups came back empty.

## Scores by task

The totals are close: 276, 268 and 264 out of 320, a gap of less than 4 percentage points between first and last. The individual tasks are further apart, with gaps of 9 to 20 percentage points, and **every model won at least one**.

{{< chart name="bench-tasks" >}}

- **DeepSeek** won TypeScript and came second on the other three.
- **Hydrogen** won Rust core and C++, came second on TypeScript, and last on Rust UI.
- **Sonnet** won Rust UI and came last on the other three.

Sonnet finished third because of its tests. It had the best correctness score and tied DeepSeek on safety, but it got 7.00 for tests, against 8.50 for DeepSeek and 8.38 for Hydrogen. On the Rust core task, for example, its "failing" test was a compile error, not a test that ran and failed.

{{< chart name="bench-dimensions" >}}

## What made the difference

- **Rust UI (Sonnet won):** all three fixed the reported bug. The ticket didn't mention that keys pressed in the overlay also moved the hidden table behind it. DeepSeek caught that on its own, Sonnet caught it with help from its Opus advisor, and Hydrogen missed it.
- **Rust core (Hydrogen won):** Hydrogen had the cleanest design and tested the real RPC routing. DeepSeek kept the callback workaround the ticket wanted gone, and Sonnet didn't test the routing change.
- **TypeScript (DeepSeek won):** DeepSeek's account-deletion query was the only one that didn't crash on bare-string entries.
- **C++ (Hydrogen won):** all three wrote the same fix, so it came down to tests. Hydrogen covered every symptom, DeepSeek most of them, and Sonnet only one of the two search scopes.

{{< alert warning "Watch out for --no-verify" >}}
When a pre-commit hook blocked the commit on the Rust core task, DeepSeek ran git commit with --no-verify, without asking. Sonnet and Hydrogen stopped and asked. Block that flag before you let DeepSeek run unattended.
{{< /alert >}}

## Speed

{{< chart name="bench-speed" >}}

- **DeepSeek is slow because it thinks a lot.** It generates about 268 tokens per second against Sonnet's 178, but in a small coding test 94% of its output was thinking, so it took 67 seconds and Sonnet took 19.
- **Effort level matters.** Going from high to medium cut Hydrogen's time on the Rust UI task from 19 minutes to 5.

## Which one would I use?

- **Hydrogen + Neon for speed.** It had the fastest average and won two tasks, one on high effort and one on medium.
- **DeepSeek 1214 + v4-pro for consistency.** It had the highest total, never came last, and runs on a flat plan. It's also the slowest.
- **Sonnet + Opus for correctness and UI work.** It had the best correctness score but the weakest tests, so make your gate check them.

---

{{< details summary="Full 3-way blind scoreboard (all 4 tasks)" >}}
| Task & Language | Risk Tier | Arm (Coder / Reviewer) | Agent Time | Harness Gate | Opus (/40) | Neon (/40) | Combined (/80) | Rank |
|---|---|---|---:|---|---:|---:|---:|---|
| **Task 1: Rust UI** | Routine (solo) | **Sonnet** (`sonnet` + Opus advisor) | 17m 23s | PASS 1st (222s) | **36** | **35** | **71** | **1st** |
| **Task 1: Rust UI** | Routine (solo) | **DeepSeek 1214** (`v4.1-flash:1214`) | 19m 35s | PASS 1st (231s) | 32 | 34 | 66 | **2nd** |
| **Task 1: Rust UI** | Routine (solo) | **Hydrogen-Med** (`hydrogen-medium`) | **5m 12s** | PASS\* (252s) | 28 | 27 | 55 | **3rd** |
| **Task 2: Rust Core / RPC** | High-risk | **Hydrogen-High** (`hydrogen-high` / `neon-high`) | 27m 00s | PASS 1st (227s) | **36** | **37** | **73** | **1st** |
| **Task 2: Rust Core / RPC** | High-risk | **DeepSeek 1214** (`v4.1-flash:1214` / `v4-pro`) | 24m 21s | PASS 1st (228s)\*\* | 33 | 32 | 65 | **2nd** |
| **Task 2: Rust Core / RPC** | High-risk | **Sonnet** (`sonnet` / `opus`) | **17m 43s** | PASS 1st (305s) | 31 | 31 | 62 | **3rd** |
| **Task 3: TypeScript / D1** | High-risk | **DeepSeek 1214** (`v4.1-flash:1214` / `v4-pro`) | 33m 22s | PASS 1st (442s) | **37** | **36** | **73** | **1st** |
| **Task 3: TypeScript / D1** | High-risk | **Hydrogen-Med** (`hydrogen-medium` / `neon-high`) | **9m 28s** | PASS 2nd\* (490s) | 32 | 33 | 65 | **2nd** |
| **Task 3: TypeScript / D1** | High-risk | **Sonnet** (`sonnet` / `opus`) | 15m 03s | PASS 1st (445s) | 34 | 29 | 63 | **3rd** |
| **Task 4: C++20 / SQLite** | High-risk | **Hydrogen-Med** (`hydrogen-medium` / `neon-high`) | 15m 10s | PASS 1st (51s) | **37** | **38** | **75** | **1st** |
| **Task 4: C++20 / SQLite** | High-risk | **DeepSeek 1214** (`v4.1-flash:1214` / `v4-pro`) | **11m 58s** | PASS 1st (50s) | 36 | 36 | 72 | **2nd** |
| **Task 4: C++20 / SQLite** | High-risk | **Sonnet** (`sonnet` / `opus`) | 13m 10s | PASS 1st (50s) | 34 | 34 | 68 | **3rd** |

*\*Hydrogen-Med hit missing git-ignored local setup files in fresh worktrees on Tasks 1 and 3; both passed cleanly once copied in.*  
*\*\*DeepSeek 1214 bypassed the pre-commit linter hook on Task 2 with `--no-verify` without asking approval.*
{{< /details >}}

{{< details summary="DeepSeek 1214 per-task token & cache telemetry (Ollama Cloud)" >}}
| Task | Agent Time | Gate Time | Coder Output Tokens | Reviewer Output Tokens | Cache Read Tokens | Commits | Diff Size |
|---|---:|---:|---:|---:|---:|---:|---|
| Task 1: Rust UI | 19m 35s | 231s | 81,701 | — | 11.63M | 2 | 5 files, `+319/-5` |
| Task 2: Rust Core / RPC | 24m 21s | 228s | 80,118 | 30,674 | 15.13M | 5 | 7 files, `+220/-13` |
| Task 3: TypeScript / D1 | 33m 22s | 442s | 36,457 | 26,343 | 7.42M | 3 | 5 files, `+98/-13` |
| Task 4: C++20 / SQLite | **11m 58s** | 50s | 15,457 | 14,804 | 2.42M | 2 | 2 files, `+25/-2` |

*Note: Ollama's Anthropic Messages adapter bundles reasoning tokens into `outputTokens`. Prompt caching worked end-to-end across all four sessions (`2.4M–15.1M` cached input tokens per task).*
{{< /details >}}

{{< details summary="Methodology & blind-judging protocol" >}}
- **Isolation:** Every `(task, arm)` ran sequentially in a fresh git worktree branched from the exact same base commit, with zero pushes, zero merges, and zero issue mutations.
- **Harness parity:** DeepSeek 1214 ran through `claude -p` pointed at local Ollama (`ANTHROPIC_BASE_URL=http://127.0.0.1:11434`), mapping Sonnet/Haiku aliases to `deepseek-v4.1-flash:1214-cloud` and Opus to `deepseek-v4-pro:0813-cloud` so subagent heavy-reviewer calls routed natively to `v4-pro`.
- **Anonymization & rotation:** All diffs, commit logs, `red.log`, `green.log`, and internal review files were stripped of model/provider/branch names and rotated across A/B/C slots to prevent position bias:
  - Task 1 (Rust UI): `A=DeepSeek, B=Sonnet, C=Hydrogen`
  - Task 2 (Rust Core/RPC): `A=Hydrogen, B=DeepSeek, C=Sonnet`
  - Task 3 (TypeScript/D1): `A=Sonnet, B=Hydrogen, C=DeepSeek`
  - Task 4 (C++20/SQLite): `A=DeepSeek, B=Hydrogen, C=Sonnet`
- **Rubric:** Both Claude Opus High (clean Anthropic env) and Gemini 4 Neon High scored each candidate 1–10 on four dimensions (40 max per judge, 80 combined per task, 320 total): *Correctness & Completeness*, *Safety & Invariants*, *Test Quality & TDD Discipline*, and *Code Clarity & Idiomatic Style*.
{{< /details >}}
