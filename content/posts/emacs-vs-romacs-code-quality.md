+++
title = "Human Slop vs. AI Slop: Auditing GNU Emacs Against Its LLM-Generated Rust Clone"
date = 2026-12-15
draft = false
charts = true
description = "A code-quality audit of GNU Emacs C core against Romacs, its LLM-generated Rust rewrite: 41/100 vs 84/100."
tags = ["emacs", "rust", "code-quality", "llm"]
categories = ["Audits"]
+++

A lot of people are against AI-generated code. The usual argument goes like this: it looks fine, but underneath it's slop. The people making it mostly haven't read the code.

So here's a test that's hard to wriggle out of. [**GNU Emacs**](https://github.com/emacs-mirror/emacs) is a text editor and extensible programming environment, written mostly in C and Lisp. It is about as human as software gets: forty years old, written by hand, with a repository that bans LLM contributions outright. [**Romacs**](https://github.com/romacs-org/romacs) is an LLM-generated port of Emacs to Rust. Read both, and compare them on the code alone. If "LLM code is slop" were true, this is where it would show.

| Project | Commit | Core audited | LLM policy |
| --- | --- | --- | --- |
| [**GNU Emacs**](https://github.com/emacs-mirror/emacs) | [`d93b7f6`](https://github.com/emacs-mirror/emacs/commit/d93b7f6) | `src/` (~595k lines C/ObjC) + `lisp/` | Prohibits LLM-generated contributions (`AGENTS.md`). GitHub link is the official mirror; canonical home is [Savannah](https://savannah.gnu.org/projects/emacs/) |
| [**Romacs**](https://github.com/romacs-org/romacs) | [`d82d94c`](https://github.com/romacs-org/romacs/commit/d82d94c) | `crates/romacs-*` (~432.6k lines Rust, plus ~184.7k lines of tests; vendored code excluded) | Built heavily with LLMs, under automated checks (`tools/lib/smells.py`) |

Here is what I compared, and the verdict.

{{< tldr >}}
- **Romacs wins all 7 categories** (59 / 70 vs. 29 / 70). The widest gaps are cleanliness (+5.5) and architecture (+5.0); the narrowest is readability (+2.5), where Romacs's expert-level Rust volume costs it points.
- **Function size:** median function is 16 lines in Emacs vs. 7 in Romacs; 291 Emacs functions run 200+ lines vs. about 15; the longest is 6,746 lines vs. 1,134.
- **Where Romacs loses points:** a fixed-address memory dumper, raw memory and `libffi` exposed to Elisp, about 1,289 potential panic sites, and a kitchen-sink workspace.
- **Scope:** pure code quality only. Platform reach, TTY support and 40 years of Elisp compatibility are excluded, and Emacs still wins on those.
- **Takeaway:** quality tracks architectural discipline and mechanical enforcement, not whether a human or an LLM typed the tokens.
{{< /tldr >}}

{{< alert info "Scope" >}}
This comparison grades <strong>pure code quality</strong> — architecture, cleanliness, memory safety, bug discipline, concurrency design, verification, and readability — strictly on the code present in both repositories today. Platform reach, TTY support, and 40 years of ecosystem compatibility are intentionally excluded from the score (and briefly noted at the end for context).
{{< /alert >}}

## Romacs wins, and not narrowly

I scored seven things: architecture, cleanliness, memory safety, bug discipline, concurrency, testing, readability. Romacs scored **84 out of 100**. Emacs scored **41**. Romacs won every category.

{{< chart name="scorecard" >}}

The widest gaps are cleanliness (3.0 vs. 8.5) and architecture (3.5 vs. 8.5). The narrowest is readability (4.5 vs. 7.0), which is also Romacs's weakest score. I'll explain why below.

## The cheapest honest measure: how long are the functions?

A function is something you have to hold in your head. At 16 lines you can. At 6,746 you can't, and nobody else can either.

{{< chart name="func-length" >}}

The median Emacs function is 16 lines; Romacs's is 7. At the 99th percentile it's 350 lines against 60. Emacs has **291** functions of 200+ lines, and 50 of 500+. Romacs has about 15 and about 3.

{{< stats >}}
{{< stat "6,746" "lines in Emacs's longest function (`handle_one_xevent`), with 143 gotos" 1 >}}
{{< stat "39,867" "lines in Emacs's largest file (`src/xdisp.c`)" 1 >}}
{{< stat "1,134" "lines in Romacs's longest function" 2 >}}
{{< stat "6,397" "lines in Romacs's largest file" 2 >}}
{{< /stats >}}

Romacs's longest function isn't even its own invention. It's a port of GNU's regex matching loop. It inherited its worst function from Emacs.

## What forty years of human-only C looks like

None of what follows is a style complaint. These are bugs, and most are still in the tree.

**A copy-paste bug.** In `src/xfns.c:6598-6605`, the code reads a monitor's height into `sheight` and then ignores it:

```c
sx = XFIXNUM (XCAR (XCDR (val)));
sy = XFIXNUM (XCAR (XCDR (XCDR (val))));
swidth = XFIXNUM (XCAR (XCDR (XCDR (XCDR (val)))));
sheight = XFIXNUM (XCAR (XCDR (XCDR (XCDR (XCDR (val))))));

if (sx <= src_x && src_x < (sx + swidth)
    && sy <= src_y && src_y < (sy + swidth))
```

The vertical check uses `swidth`. Every widescreen monitor gets hit-tested vertically using its width.

**A mystery that explains itself.** In `src/haiku.c:72-97`, a comment says `FIXME: Calculating this makes Emacs show up as using 100% CPU!`. Twelve lines later the code calls `sleep (0.05)`. POSIX `sleep()` takes whole seconds as an unsigned integer, so `0.05` becomes `0`, and no delay happens between the two CPU samples. The bug is the mystery the comment describes.

**Running the editor inside a crash.** When Emacs gets a fatal signal like `SIGSEGV`, `terminate_due_to_signal` (`src/emacs.c:441-466`) calls `shut_down_emacs`. That flushes streams, kills processes, and runs `Fdo_auto_save`, which allocates Lisp objects and writes files. All of that is forbidden inside a signal handler, because the process may already be in a corrupt state. The code knows. Its own docstrings (`src/keyboard.c:14978-14997`) say both recovery paths "are potentially unsafe and may lead to deadlocks or data corruption, but it usually works."

**A bug hidden by turning off the fast path.** In `src/dispnew.c:2131-2135`:

> For some reason, the frame glyph matrix gets corrupted if any of the windows contain margins. I haven't been able to hunt down the reason, but for the moment this prevents the problem from manifesting. — cyd

The fix wasn't a fix. It was a condition that avoids the code that breaks.

**And the rest, quickly:**

- `src/w32fns.c:5754-5762` runs `sleep (1000);` (16.6 minutes) during Windows shutdown, commented "1000 seconds is too long to sleep if the shutdown attempt fails ... so let's leave 1000 for now."
- `src/nsxwidget.m:174-190` parses `Content-Security-Policy` with a comment calling it "Sloppy", using case-sensitive substring searches that the spec says are case-insensitive.
- Lisp "threads" (`src/thread.c`) all run behind one non-preemptive lock, and a failed `Fmake_thread` leaks memory, next to a `FIXME` about a race.
- `src/` still contains 207 `sprintf`, 146 `strcpy` and 15 `strcat` calls, including unbounded writes into fixed-size stack buffers.
- The garbage collector scans the raw C stack, and `src/alloc.c:4973-5000` tells you to "get the help of a local wizard" if it might not work on your system.
- Two built-in commands have been broken for years: `calc-pass-errors` since at least Emacs 26, and `eshell/define`, which its own comment says "likely hasn't worked since before its introduction into Emacs."

Any large codebase has bugs like these. What's notable is that nothing in Emacs's process would stop one from being written, or notice it for 25 years.

## Why Romacs is cleaner

The interesting thing about Romacs isn't that an LLM wrote it. It's that a script wouldn't let the LLM make a mess.

> A rule that a machine checks beats a rule that people remember.

The core of it is `tools/lib/smells.py`. It compares your working tree to the git merge-base, so there are no baseline files to conflict, and it fails the build on any *new*: function over 50 code lines, file over 800 non-test lines, `.unwrap()` or `.expect()`, `TODO`/`FIXME` without an issue number, or `clippy::pedantic` regression. If you really need an exception, you write a waiver inline, where code review will see it.

That one mechanism explains a lot of the numbers:

- **0** `static mut`, **0** `todo!()`/`unimplemented!()`, and no `FIXME` or `TODO` of its own (Emacs has 368 `FIXME` in `src/` alone).
- **339** `unsafe` sites, about 0.08% of the code, every one with a `// SAFETY:` comment. In Emacs, 100% of ~595k lines is raw C.
- **43 crates** with enforced layering. The VM depends on no rendering, layout or font crate, and hands immutable frame snapshots to a separate GPU thread, so a slow Lisp function can't freeze the screen.
- **8,635** Rust tests, plus **954 lines** of Lean 4 proofs (no `sorry`) for the one hardest invariant: tracking buffer positions through an edit log.
- A garbage collector with stress modes (`ROMACS_GC_STRESS` forces a compaction every Nth entry, `ROMACS_GC_VERIFY` poisons freed slots) that catch stale references immediately.

## Where Romacs loses points

It's not clean everywhere, and the places it isn't are the ones that matter.

- **A fixed-address memory dumper.** `crates/romacs-vm/src/world/arena.rs` (1,748 lines, 60 `unsafe` blocks) reserves 128 GiB at fixed virtual addresses and dumps raw heap bytes back to the same addresses. That is the same brittle pattern GNU Emacs abandoned for the portable `pdumper`.
- **Raw memory exposed to Lisp.** `crates/romacs-vm/src/foreign/native.rs` offers `read_bytes`/`write_bytes` and `libffi` calls. A bad pointer from Elisp gets no help from Rust.
- **About 1,289 ways to panic:** 553 `.unwrap()`, 540 `.expect()`, 196 `unreachable!()`, including hundreds of `Value::integer(0).unwrap()` where an infallible constructor should exist.
- **A kitchen sink.** 643 Cargo dependencies, 125,852 lines of vendored forks, and a workspace that embeds a Chromium browser, a 3D model viewer, an email daemon and an agent host.
- **Volume.** 432k lines of expert-level Rust written quickly is hard for a human to audit. If a subtle soundness bug turns up, few people can find it. This is why readability scores only 7.0.

## What I'm not claiming

Emacs still wins everywhere that isn't code quality. It runs on Linux, macOS, Windows, BSD, Android and every SSH terminal. Romacs is Linux plus a Vulkan GUI, with no TTY. Emacs runs 100% of forty years of Elisp packages, while Romacs has 457 missing primitives and 479 documented divergences. It has battle-tested native compilation via `libgccjit`, and it needs far fewer dependencies. Those are good reasons to stay on GNU Emacs.

"Human code is clean craftsmanship and LLM code is inherently sloppy" is not one of them.

That's the short version. Everything below is the long one: every number, file and line I relied on, so you can check my work.

---

## Into the weeds

## Side-by-Side Hard Metrics

{{< chart name="long-funcs" title="Functions ≥ 200 and ≥ 500 lines" note="Romacs counts are approximate (~15 and ~3)." >}}

| Metric | GNU Emacs (`src/`, C/ObjC) | Romacs (first-party prod Rust, excl. `vendor/` & tests) |
| --- | ---: | ---: |
| Core production code | ~595,000 lines | 432,574 lines (across 43 crates) |
| First-party test code | ERT Lisp suite (`test/`) | 184,672 lines Rust (**8,635 `#[test]`s**) + pinned GNU ERT |
| Function count | 10,483 | ~18,340 |
| Function length (median / p95 / p99) | **16 / 136 / 350** lines | **7 / 35 / 60** lines |
| Functions ≥ 200 lines | **291** | **~15** |
| Functions ≥ 500 lines | **50** | **~3** |
| Largest single file | **39,867 lines** (`src/xdisp.c`) | **6,397 lines** (`crates/romacs-vm/src/threaded.rs`) |
| Longest single function | **6,746 lines / 143 `goto`s** (`src/xterm.c:18860-25608`) | **1,134 lines** (`crates/romacs-regex/src/engine/matcher/exec.rs:27-1160`, port of GNU's regex loop) |
| `goto` statements | **1,574** | N/A |
| Global mutable state | Hundreds of file-scope globals + 100–176 field mega-structs | **0 `static mut`**; explicit `OnceLock` / atomic slots |
| Unsafe surface | 100% of ~595k lines is raw C | **339 `unsafe`** sites (~0.08%), every site audited with `// SAFETY:` |
| `todo!()` / `unimplemented!()` / `FIXME` | **368 `FIXME`**, **44 `XXX`**, **74 `hack`/`kludge`**, **129 `#if 0`** | **0 `todo!()`/`unimplemented!()`**, **0 own `FIXME`/`TODO`** |
| Production panic sites (`.unwrap`/`.expect`/`unreachable!`) | N/A (`emacs_abort()`, segfaults, UB) | **553 `.unwrap()`**, **540 `.expect()`**, **196 `unreachable!()`** |
| Formal proofs | None | **954 lines of `sorry`-free Lean 4 proofs** (`crates/romacs-store/lean/RomacsStore/FollowProofs.lean`) |

---

## Part 1: Concrete Engineering Warts in GNU Emacs (`d93b7f6`)

Every finding below is objective — real bugs, memory/signal-safety hazards, broken features, or structural rot, not mere style preference.

| # | Finding | Where | Type |
| :-: | --- | --- | --- |
| 1 | Hit-test checks `y` against width | `src/xfns.c:6598` | Live bug |
| 2 | `sleep (0.05)` truncates to `sleep (0)` | `src/haiku.c:72` | Live bug |
| 3 | `sleep (1000);` on Windows shutdown | `src/w32fns.c:5754` | Design flaw |
| 4 | "Sloppy" Content-Security-Policy parser | `src/nsxwidget.m:174` | Security |
| 5 | Lisp, heap allocation and file I/O inside a `SIGSEGV` handler | `src/emacs.c:441` | Signal safety |
| 6 | Display corruption papered over by disabling the fast path | `src/dispnew.c:2131` | Unexplained bug |
| 7 | 6,746-line functions, split-brace macros, 5-way copy-paste | `src/xterm.c`, `src/xdisp.c` | Structural rot |
| 8 | Single-lock "threads" and a leak/race `FIXME` | `src/thread.c:68` | Concurrency |
| 9 | Unbounded `sprintf`, conservative stack GC, commands broken for decades | `src/`, `lisp/` | Memory safety |

### 1. Live Copy-Paste Bug: Checking `y` Against `width`
In `src/xfns.c:6598-6605`, `sheight` is extracted on line 6601 and immediately ignored in favor of `swidth` on line 6604:

```c
sx = XFIXNUM (XCAR (XCDR (val)));
sy = XFIXNUM (XCAR (XCDR (XCDR (val))));
swidth = XFIXNUM (XCAR (XCDR (XCDR (XCDR (val)))));
sheight = XFIXNUM (XCAR (XCDR (XCDR (XCDR (XCDR (val))))));

if (sx <= src_x && src_x < (sx + swidth)
    && sy <= src_y && src_y < (sy + swidth))
```

Every widescreen monitor is hit-tested vertically using its width instead of its height.

### 2. Rookie C Bug (`sleep(0.05)` = `sleep(0)`) Under a Baffled `FIXME`
In `src/haiku.c:72-97`:

```c
/* FIXME: Calculating this makes Emacs show up as using 100% CPU! */
...
sleep (0.05);
```

> *"FIXME: Calculating this makes Emacs show up as using 100% CPU!"* — `src/haiku.c:72`

POSIX `sleep()` takes an `unsigned int` (whole seconds), silently truncating `0.05` to `0` (a no-op). Because no delay occurs between the two CPU samples, Emacs's own loop accounts for ~100% of the CPU delta — producing the exact mystery reported in the `FIXME` 12 lines above.

### 3. Sleeping for 1,000 Seconds (16.6 Minutes) on Windows Shutdown
In `src/w32fns.c:5754-5762`, instead of waiting on an OS synchronization handle during `WM_ENDSESSION`, `w32_wnd_proc` posts a message, executes `sleep (1000);` (commenting *"1000 seconds is too long to sleep if the shutdown attempt fails ... But if it fails, we want to find out about it, so let's leave 1000 for now"*), and falls through into `WM_WINDOWPOSCHANGING`.

### 4. Bypassable `Content-Security-Policy` Parser Literally Labeled "Sloppy"
In `src/nsxwidget.m:174-190`:

```objc
/* TODO: Sloppy parsing of 'Content-Security-Policy' value.  */
NSRange sandbox = [value rangeOfString:@"sandbox"];
...
NSRange allowScripts = [value rangeOfString:@"allow-scripts"];
if (allowScripts.location == NSNotFound
    || allowScripts.location < sandbox.location)
```

Uses case-sensitive header/directive lookups (both are case-insensitive by spec) and naive substring searches that are defeated if `"allow-scripts"` appears anywhere after `"sandbox"` in another directive or URL.

### 5. Running Full Lisp, Heap Allocations & Disk I/O Inside a `SIGSEGV` Handler
`terminate_due_to_signal` (`src/emacs.c:441-466`) calls `shut_down_emacs` (`src/emacs.c:3140-3150`) directly from fatal signal handlers, invoking `fflush`, `kill_buffer_processes`, `Fdo_auto_save` (allocating Lisp objects and writing files), and `Fkill_emacs` — violating POSIX async-signal-safety rules. Its own docstrings in `src/keyboard.c:14978-14997` admit both default-enabled recovery paths *"are potentially unsafe and may lead to deadlocks or data corruption, but it usually works."*

### 6. Unexplained Display Corruption Papered Over by Disabling the Fast Path
In `src/dispnew.c:2131-2135`:

```c
/* For some reason, the frame glyph matrix gets corrupted if
   any of the windows contain margins.  I haven't been able
   to hunt down the reason, but for the moment this prevents
   the problem from manifesting. -- cyd  */
&& !showing_window_margins_p (XWINDOW (FRAME_ROOT_WINDOW (f))))
```

### 7. Monolithic Functions, Unbalanced-Brace Macros & 5-Way Copy-Paste
- **God-functions:** `handle_one_xevent` is **6,746 lines / 143 `goto`s** (`src/xterm.c:18860-25608`); `w32_wnd_proc` is **1,458 lines / 34 `goto`s** (`src/w32fns.c:4529-5986`); `re_match_2_internal` is **1,288 lines / 42 `goto`s** (`src/regex-emacs.c:4441-5728`); `redisplay_window` is **1,188 lines / 30 `goto`s** (`src/xdisp.c:20511-21698`).
- **Unbalanced-brace 3-part macro:** `src/xdisp.c:31930-31995` slices a single `do { while (...) { switch (...) { ... } } } while (false)` across three separate `#define` macros (`BUILD_GLYPH_STRINGS_1`, `BUILD_GLYPH_STRINGS_XW`, `BUILD_GLYPH_STRINGS_2`), commenting *"This is an ugly monster macro construct because we must use alloca."*
- **5-way copy-paste across GUI ports:** 84 exact 8-line blocks are duplicated verbatim across all five `*fns.c` backends (and 76 across all five `*term.c` backends). Even the `"Dialog boxes use a really stupid name encoding"` hack (`"Q3BR1"`) is copy-pasted verbatim — comment and all — into `src/xmenu.c:2374-2382`, `src/w32menu.c:1183-1191`, and the modern Wayland `src/pgtkmenu.c:990-998`.
- **Mega-structs & field hijacking:** `struct x_display_info` (~176 fields), `struct frame` (~154 fields), `struct it` (~111 fields), `struct buffer` (~110 fields), `struct window` (~101 fields). In `src/window.c:7828-8207`, a stale comment claims deleted windows stash buffers in their `height` field while the code actually hijacks the unrelated `combination_limit` field.

### 8. Cooperative Single-GIL "Threads" + Leak & Race `FIXME`
`src/thread.c:68-950` runs all Lisp threads behind a single non-preemptive `global_lock` (a CPU-bound thread freezes the whole editor unless it manually yields). Inside `Fmake_thread` (`src/thread.c:927-948`), a failed `sys_thread_create` leaks `thread_name` and `thread_condvar`, and `buffer_disposition` is written *after* spawning the thread right above `/* FIXME: race here where new thread might not be filled in? */`.

### 9. Unbounded `sprintf` / `vsprintf` & Broken Commands Shipping for Decades
- **207 `sprintf`**, **146 `strcpy`**, and **15 `strcat`** calls remain in `src/`, including unbounded `vsprintf` into `char buf[1024]` (`src/w32fns.c:10097-10104`) and unbounded `sprintf` into `char line[256]` (`src/xrdb.c:384-404`).
- **Conservative stack GC:** `src/alloc.c:4973-5000` scans raw C stack bytes via `setjmp` and ships a warning asking users to *"get the help of a local wizard"* if it might not work on their system.
- **Built-in commands broken for 8–25+ years:** `calc-pass-errors` (`lisp/calc/calc-prog.el:113-129`) tries to live-patch bytecode constants at hardcoded Emacs 18.57 indices (commented *"broken at least since Emacs-26"*); `eshell/define` (`lisp/eshell/esh-var.el:348-372`) is commented *"likely hasn't worked since before its introduction into Emacs."*

---

## Part 2: Concrete Strengths & Real Flaws in Romacs (`d82d94c`)

### Where Romacs's Code Quality Excels
1. **Hard architectural boundaries:** 43 crates with explicit layering (`ARCHITECTURE.md:105-116`). `romacs-vm` depends on zero renderer, layout, or font crates; immutable frame snapshots cross to a dedicated `wgpu` render thread.
2. **GhostCell-style capability isolation in the VM:** `crates/romacs-vm/src/threaded_audited.rs:1-65` uses invariant lifetime branding (`PhantomData<fn(&'f ()) -> &'f ()>`) and 7 explicit invariants (`I1`–`I7`) so hot opcode handlers (`threaded_hot.rs`) contain zero `unsafe`.
3. **Compacting generational GC with compile-time rooting:** `crates/romacs-vm/src/gc.rs:1-95` uses branded `RootFrame`s (`romacs-brand`), `ROMACS_GC_STRESS`, poisoning (`ROMACS_GC_VERIFY`), and fault-injection tests.
4. **Automated code-hygiene ratchets:** `tools/lib/smells.py:1-88` blocks CI regressions on `clippy::pedantic`, undocumented `unsafe`, `#[allow(...)]` without `#[expect(..., reason)]`, `TODO`s without tracker issues, long files/functions, and `Vm`/`Registers` replacements.
5. **Real concurrency & data structures:** Host-parked I/O turns, per-buffer write claims, isolated worker VMs over frozen snapshots, monoidal rope syntax summaries, and documented Acquire/Release atomic publication (`crates/romacs-vm/src/world/arena.rs:184-208`).
6. **Formal verification & test density:** 8,635 Rust `#[test]`s + 954 lines of `sorry`-free Lean 4 proofs (`crates/romacs-store/lean/RomacsStore/FollowProofs.lean`) proving exactness and soundness of `romacs-store`'s position-tracking op-log.

### Where Romacs's Code Quality Genuinely Loses Points

{{< chart name="panics" >}}
1. **Brittle `unexec`-style fixed-VA memory dumper:** `crates/romacs-vm/src/world/arena.rs:1-56` (1,748 lines, **60 `unsafe` blocks**) reserves 128 GiB at fixed virtual addresses and dumps/mmaps raw heap bytes back at the same addresses — the exact brittle design pattern GNU Emacs abandoned in favor of portable `pdumper`.
2. **Unsandboxed raw memory access exposed to Elisp:** `crates/romacs-vm/src/foreign/native.rs:136-151` exposes raw `read_bytes`/`write_bytes` and `libffi` calls with `with_exposed_provenance`, trading away Rust's safety guarantees whenever Lisp passes a bad pointer or signature.
3. **Noisy `.unwrap()` ergonomics & panic surface:** 553 `.unwrap()` + 540 `.expect()` + 196 `unreachable!()` (~1,289 potential panic sites in prod Rust), including hundreds of repetitive `Value::integer(0).unwrap()` calls (`crates/romacs-vm/src/prims/frame.rs:157-183`, `crates/romacs-vm/src/prims/face.rs:70-211`) where an infallible fixnum constructor should exist.
4. **Kitchen-sink workspace bloat:** 643 Cargo dependencies + 125,852 lines of vendored forks (`cef`, `mupdf`, `tree-sitter`, `alacritty-terminal`, custom `winit`), embedding a Chromium browser, 3D `.obj` model viewer, email daemon, Tailscale RPC daemon, and MCP agent host in one workspace.
5. **Human auditability & complexity barrier:** 432k lines of rapidly generated, expert-level Rust (lifetime-branded dispatch, custom virtual-memory allocator, 6.4k-line `threaded.rs`) creates a steep cognitive barrier and bus-factor risk if subtle soundness bugs surface.

---

## Pure Code-Quality Scorecard

| Category | GNU Emacs | Romacs | Key Differentiator |
| --- | :---: | :---: | --- |
| **1. Architecture & Layering** | **3.5 / 10** | **8.5 / 10** | 40k-line tangled C monoliths vs. 43 cleanly separated crates (docked for kitchen-sink scope). |
| **2. Cleanliness & Low Messiness** | **3.0 / 10** | **8.5 / 10** | 50 fns ≥ 500L, split-brace macros & 5-way copy-paste vs. p99 60L & automated smell ratchets. |
| **3. Memory Safety & Soundness** | **3.5 / 10** | **8.0 / 10** | Raw C, `sprintf`, conservative stack GC, Lisp in `SIGSEGV` vs. safe Rust, branded VM/GC (docked for `world/arena.rs`, `libffi`, `.unwrap()` noise). |
| **4. Bug Discipline & Correctness** | **4.0 / 10** | **8.5 / 10** | Live `swidth` & `sleep(0.05)` bugs, mystery corruption workarounds & 25-year-broken commands vs. explicit invariants and error handling. |
| **5. Concurrency & Systems Craft** | **4.5 / 10** | **9.0 / 10** | Non-preemptive single-GIL threads & blocking display vs. parked I/O turns, isolated worker VMs & off-thread GPU rendering. |
| **6. Testing & Verification Rigor** | **6.0 / 10** | **9.5 / 10** | Good historical ERT suite vs. 8,635 Rust tests, GC stress/fault injection, `smells.py` ratchets & `sorry`-free Lean 4 proofs. |
| **7. Readability & Auditability** | **4.5 / 10** | **7.0 / 10** | Simple C idioms buried in giant functions & global state vs. small documented functions with a steep expert-Rust/volume audit barrier. |
| **TOTAL** | **29.0 / 70** | **59.0 / 70** | |
| **FINAL GRADE** | **41 / 100 (D+)** | **84 / 100 (B+)** | **Romacs wins pure code quality by >2×** |

---

## Playbook: what Romacs did right

If you want to borrow these techniques for your own Rust project, here are the concrete patterns and the exact files in `romacs` (`d82d94c`) worth studying.

### 1. Git Merge-Base Hygiene Ratchets

Compares the working tree directly against `git merge-base` without checked-in baseline JSON files (no merge conflicts). Blocks any new function >50 code lines, file >800 non-test lines, new `.unwrap()`/`.expect()`, bare `TODO`/`FIXME` without `(#N)`, or `clippy::pedantic` regression — while allowing explicit inline waivers (`SMELL(long-function):`, `#[expect(..., reason = "...")]`) that show up in code review.

**Where to look:** `tools/lib/smells.py`, `tools/lib/rust_functions.py`, `tools/lib/long_files.py`

### 2. Audited `unsafe` + Capability Isolation

Every `unsafe` site requires both `// SAFETY:` and `UNSAFE(reason)` explaining why no safe crate covers it. For the hottest VM code, `threaded_audited.rs` uses GhostCell-style invariant lifetime branding (`PhantomData<fn(&'f ()) -> &'f ()>`) and 7 numbered invariants (`I1`–`I7`) so the hot opcode handlers (`threaded_hot.rs`) contain zero `unsafe`.

**Where to look:** `Cargo.toml` (`unsafe_op_in_unsafe_fn = "deny"`), `tools/lib/unsafe_census.py`, `crates/romacs-vm/src/threaded_audited.rs`

### 3. Hard Crate-Graph & Process Boundaries

43 focused crates let Cargo itself enforce architectural separation: `romacs-vm` has zero dependency on rendering, layout, or fonts and communicates solely through `romacs-display-protocol` + immutable frame snapshots. Heavy/crash-prone runtimes (CEF browser, external services, agent host) stay out of process behind a documented `AF_UNIX` NDJSON/JSON-RPC contract (`CONTRACT.md`).

**Where to look:** `ARCHITECTURE.md` (`Invariants`), `CONTRACT.md`

### 4. Testable GC with Stress & Fault Injection

Replaces conservative stack scanning with a compacting generational collector, `#[must_use]` branded `RootFrame`s, `ROMACS_GC_STRESS=N` (forces compaction every Nth entry to catch stale roots immediately), `ROMACS_GC_VERIFY` (poisons freed slots instead of reusing them), and explicit `Faults` hooks to test panics/allocations mid-collection.

**Where to look:** `crates/romacs-vm/src/gc.rs`, `crates/romacs-brand/`

### 5. Non-Blocking Concurrency & Decoupled Display

Parks I/O waits off the native stack under per-buffer write claims, runs CPU-bound Elisp batch work in isolated worker VMs over frozen snapshots, and hands immutable frame snapshots to a dedicated `wgpu` render thread — eliminating editor-wide UI freezes.

**Where to look:** `crates/romacs-vm/src/park.rs`, `crates/romacs-core/src/claims.rs`, `crates/romacs-vm/src/isolate.rs`, `crates/romacs-display-runtime/`

### 6. Targeted Formal Verification (Lean 4)

Rather than trying to formally verify the whole editor, it targets the trickiest stateful invariant (buffer position tracking across trimmed op-logs) with 954 lines of `sorry`-free Lean 4 proofs (`follow_exact`, `follow_sound`) plus executable `#guard` checks.

**Where to look:** `crates/romacs-store/lean/RomacsStore/Follow.lean`, `FollowProofs.lean`, `FollowCheck.lean`

### 7. Honest Parity & Benchmark Discipline

Pins the upstream test suite byte-for-byte with hash verification (`gnu-tests-pin.json`), documents every deliberate divergence and missing symbol in a tracked ledger, and publishes reproducible benchmarks with CPU instruction counts and *losses explicitly included*.

**Where to look:** `ledger/divergences/`, `ledger/defun-gaps/`, `ledger/gnu-tests-pin.json`, `ledger/parity-reference.toml`, `doc/benchmarks.md`

### 8. Build-Profile & Dependency Hygiene

Separates fast edit-loop builds (`dev-fast`), CI gate builds (`gate`, `lto = "off"`), and shipped PGO binaries (`release-pgo`), uses `split-debuginfo = "unpacked"` + `debug = "line-tables-only"` to shrink test binaries, and tracks RustSec advisories + licenses explicitly in `.cargo/deny.toml`.

**Where to look:** `Cargo.toml` (`[profile.dev-fast]`, `[profile.gate]`, `[profile.release-pgo]`), `.cargo/deny.toml`

---

## Appendix: Complete Messiness & Worst-Offenders Inventory in GNU Emacs (`d93b7f6`)

For quick reference, here is the full catalog of structural rot, monoliths, mega-structs, copy-paste duplication, and maintainer-admitted kludges found in `src/` and `lisp/`.

### Code-Smell Totals

{{< chart name="smells" title="Smell markers in GNU Emacs src/" >}}

| Marker | Count in `src/` | Top Offending Files |
| --- | ---: | --- |
| `goto` | **1,574** | `xterm.c` (161), `xdisp.c` (136), `sfnt.c` (132), `coding.c` (105), `image.c` (69) |
| `FIXME` | **368** *(+ 2,185 in `lisp/`)* | `xdisp.c` (39), `keyboard.c` (21), `nsterm.m` (13), `w32.c` (12), `comp.c` (12) |
| `sprintf` / `vsprintf` | **208** | `print.c` (25), `xterm.c` (14), `w32font.c` (12), `font.c` (11), `xrdb.c` (10), `w32fns.c` (`vsprintf`) |
| `strcpy` / `strcat` | **161** | `w32.c` (43), `msdos.c` (12), `sysdep.c` (9), `w32proc.c` (7), `xfns.c` (7) |
| `#if 0` dead-code blocks | **129** | `w32term.c` (16), `w32fns.c` (9), `keyboard.c` (9), `dispnew.c` (7), `w32proc.c` (6) |
| `HACK` / `kludge` / `kluge` | **74** *(+ 99 in `lisp/`)* | `w32.c` (9), `msdos.c` (7), `keymap.c` (7), `xdisp.c` (4), `xterm.c` (3) |
| `XXX` | **44** | `keyboard.c` (7), `xterm.c` (4), `fringe.c` (4), `dispnew.c` (3), `nsterm.m` (3) |


### Largest Monolith Files

{{< chart name="big-files" title="Ten largest C/ObjC files in GNU Emacs src/ (lines), with Romacs's largest for scale" >}}

| C/ObjC File (`src/`) | Lines | Elisp File (`lisp/`) | Lines |
| --- | ---: | --- | ---: |
| `src/xdisp.c` | **39,867** | `lisp/org/org.el` | **22,397** |
| `src/xterm.c` | **33,229** | `lisp/progmodes/vhdl-mode.el` | **18,003** |
| `src/sfnt.c` | **21,215** | `lisp/progmodes/cc-engine.el` | **16,773** |
| `src/keyboard.c` | **15,268** | `lisp/progmodes/verilog-mode.el` | **15,815** |
| `src/image.c` | **13,844** | `lisp/gnus/gnus-sum.el` | **13,259** |
| `src/w32fns.c` | **12,501** | `lisp/simple.el` | **11,829** |
| `src/coding.c` | **12,349** | `lisp/window.el` | **11,612** |
| `src/nsterm.m` | **11,831** | `lisp/org/org-agenda.el` | **11,238** |
| `src/w32.c` | **11,365** | `lisp/erc/erc.el` | **10,098** |
| `src/xfns.c` | **10,706** | `lisp/files.el` | **9,466** |


### Worst Single Functions (Size & `goto` Density)

{{< chart name="worst-funcs" title="Ten longest functions in GNU Emacs src/ (lines), with Romacs's longest for scale" >}}

| Function | Location | Lines | `goto`s |
| --- | --- | ---: | ---: |
| `handle_one_xevent` | `src/xterm.c:18860-25608` | **6,746** | **143** |
| `w32_wnd_proc` | `src/w32fns.c:4529-5986` | **1,458** | **34** |
| `exec_byte_code` | `src/bytecode.c:483-1801` | **1,319** | **24** |
| `main` | `src/emacs.c:1322-2629` | **1,308** | 0 |
| `re_match_2_internal` | `src/regex-emacs.c:4441-5728` | **1,288** | **42** |
| `Finsert_file_contents` | `src/fileio.c:4119-5357` | **1,239** | 5 |
| `redisplay_window` | `src/xdisp.c:20511-21698` | **1,188** | **30** |
| `x_term_init` | `src/xterm.c:30767-31940` | **1,174** | 5 |
| `make_lispy_event` | `src/keyboard.c:6255-7331` | **1,077** | 0 |
| `display_line` | `src/xdisp.c:25914-26983` | **1,070** | 3 |
| `read_key_sequence` | `src/keyboard.c:11491-12490` | **1,000** | **22** |
| `styled_format` | `src/editfns.c:3451-4425` | **975** | 9 |
| `redisplay_internal` | `src/xdisp.c:17377-18261` | **884** | **21** |
| `read_char` | `src/keyboard.c:2570-3445` | **876** | **16** |
| `wait_reading_process_output` | `src/process.c:5382-6247` | **866** | 0 |
| `read0` | `src/lread.c:3731-4377` | **647** | **22** |
| `print_object` | `src/print.c:2271-2844` | **574** | **20** |
| `scan_lists` | `src/syntax.c:2661-3047` | **387** | **23** |
| `scan_sexps_forward` | `src/syntax.c:3183-3498` | **316** | **29** |
| `byte-optimize-lapcode` *(Elisp)* | `lisp/emacs-lisp/byte-opt.el:2163-2978` | **816** | — |
| `perform-replace` *(Elisp)* | `lisp/replace.el:3141-3735` | **595** | — |
| `Info-fontify-node` *(Elisp)* | `lisp/info.el:5091-5637` | **547** | — |
| `command-line` *(Elisp)* | `lisp/startup.el:1296-1810` | **515** | — |


### Mega-Structs & Global Mutable State Soup

| Struct | Location | Lines | Top-Level Fields |
| --- | --- | ---: | ---: |
| `struct x_display_info` | `src/xterm.h:426-1001` | 576 | **~176** |
| `struct frame` | `src/frame.h:145-748` | 604 | **~154** |
| `struct it` *(display iterator)* | `src/dispextern.h:2430-2935` | 506 | **~111** |
| `struct buffer` | `src/buffer.h:324-751` | 428 | **~110** |
| `struct window` | `src/window.h:100-475` | 376 | **~101** |
| `struct Lisp_Process` | `src/process.h:42-214` | 173 | **~61** |
| `struct glyph_row` | `src/dispextern.h:918-1154` | 237 | **~56** |


File-scope mutable global variables in core files: `src/keyboard.c` (**~74**), `src/xdisp.c` (**~69**), `src/xterm.c` (**~69**), `src/alloc.c` (**~41**), `src/process.c` (**~20**).

### GUI Backend Copy-Paste Epidemic
- **84 exact 8-line code blocks** duplicated verbatim across all 5 of `androidfns.c`, `haikufns.c`, `pgtkfns.c`, `w32fns.c`, and `xfns.c`.
- **76 exact 8-line code blocks** duplicated verbatim across all 5 of `androidterm.c`, `haikuterm.c`, `pgtkterm.c`, `w32term.c`, and `xterm.c`.
- **101 copy-pasted `DEFUN`s** across backends stubbing documentation with `doc: /* SKIP: real doc in xfns.c. */` (`w32fns.c`: 29, `pgtkfns.c`: 26, `haikufns.c`: 24, `androidfns.c`: 20, `dosfns.c`: 1, `xfns.c`: 1).
- Verbatim copy-pasted kludge comments across platforms:
  - `"Dialog boxes use a really stupid name encoding"` in `src/xmenu.c:2374`, `src/w32menu.c:1183`, and `src/pgtkmenu.c:990`.
  - `"This is a terrible kludge, but I think the \"Buffers\" case is"` in `src/msdos.c:3103` and `src/term.c:3680`.

### Hall of Shame: Candid Maintainer Admissions in `src/`

These are the maintainers' own words, in the source, with locations.

> *"This is an ugly monster macro construct because we must use alloca"* (splits one `switch` across 3 unbalanced-brace `#define`s)
>
> — `src/xdisp.c:31930`

> *"FIXME: This use of echo_now doesn't look quite right and is ugly"* immediately followed by *"FIXME: Not sure why we test this here, maybe we should just drop this test."*
>
> — `src/keyboard.c:11580-11590`

> *"`backtrace_eval_unrewind` happens to swap the role of `old_value` and 'new value', so we abuse it here... It's ugly (we'd rather not modify global data) and a bit inefficient, but it does the job for now."*
>
> — `src/eval.c:4305-4308`

> *"For some reason, the frame glyph matrix gets corrupted if any of the windows contain margins. I haven't been able to hunt down the reason..."*
>
> — `src/dispnew.c:2131-2135`

> *"Kludge alert: Even if used[TEXT_AREA] == 0, glyphs[TEXT_AREA][0]'s position field is used... (Except in code for terminal frames, this kludge is no longer used, I believe. --gerd). ... will be removed some day"*
>
> — `src/dispextern.h:924-933`

> Hardcoded `MAX_HSCROLL_RETRIES = 16` and `MAX_GARBAGED_FRAME_RETRIES = 2` specifically to escape uninterruptible infinite loops during redisplay
>
> — `src/xdisp.c:17389-17401`

> *"Stupid kludge to catch command-line display spec."*
>
> — `src/emacs.c:2071`

> *"FIXME: old code did that, but I don't know why."*
>
> — `src/w32term.c:7789`

> *"I really don't know why this is interactive"*
>
> — `src/syntax.c:1232`

> `{ /* FIXME: temporary kludge. */ Lisp_Object tem2 = p->name; Finsert (1, &tem2); }`
>
> — `src/process.c:8036`

> *"This is a kludge, but this isn't worth more time."*
>
> — `src/menu.c:857`

> *"Do the voodoo which means 'I'm changing lots of things, don't try...'"*
>
> — `src/xmenu.c:869`

> *"TODO: Sloppy parsing of 'Content-Security-Policy' value."*
>
> — `src/nsxwidget.m:177`

> *"FIXME: Calculating this makes Emacs show up as using 100% CPU!"* right above `sleep (0.05);`
>
> — `src/haiku.c:72,84`

> *"FIXME: 1000 seconds is too long to sleep if the shutdown attempt fails ... so let's leave 1000 for now."* followed by `sleep (1000);`
>
> — `src/w32fns.c:5757-5761`

> Built-in conservative GC warning advising users to *"get the help of a local wizard"* to inspect `mark_c_stack`
>
> — `src/alloc.c:4973-5000`
