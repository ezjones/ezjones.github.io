+++
title = "Human Slop vs. AI Slop: Auditing GNU Emacs Against Its LLM-Generated Rust Clone"
date = 2026-12-15
draft = false
charts = true
minutes = 12
description = "One Emacs was written by hand over forty years. The other was written with AI agents in seven weeks. Guess which one has the 6,746-line function."
tags = ["emacs", "rust", "code-quality", "llm"]
categories = ["Audits"]
+++

Most people have settled on a reasonable position about AI and code. LLMs are fine for small fixes. Let one rename a variable or write a test. But hand it a big codebase and you get slop. For serious software, you need a good human.

That sounds right. It's also hard to check. You'd need the same big program built twice, once by people and once by machines, and nobody is foolish enough to build something enormous twice.

Then somebody did it to Emacs.

## Two Emacses

In the human corner is [**GNU Emacs**](https://github.com/emacs-mirror/emacs), a text editor that also contains a Lisp interpreter, a mail client and a psychotherapist (`M-x doctor`). People have been writing it by hand for forty years. It's so committed to this that the repository bans LLM contributions. The ban is in a file called `AGENTS.md`, which is the file you write for AI agents to read. It's a No Soliciting sign hung at robot eye level.

In the other corner is [**Romacs**](https://github.com/romacs-org/romacs), a rewrite of the Emacs core in Rust. In September, a few weeks before its public history begins, its author [wrote](https://thanosapollo.org/posts/costs-of-ai-acceleration/): "I don't code by hand anymore." They described their setup as "a software aquarium: agents that build and maintain my software according to my opinions."

The commit log looks like an aquarium too. It has 10,427 commits in 52 days. The busiest day had 634, which is one every two minutes and sixteen seconds, around the clock. If a human did that, we should be studying the human.

Romacs reached [Hacker News](https://news.ycombinator.com/item?id=50823234) last week, and the verdict came quickly:

> More AI slop.

> Vibe-coded project with a vibed write-up. I am so over this.

There are 169 comments. As far as I can tell, not one quotes a line of the code and says what's wrong with it.

So let's look at the code. Both codebases, same questions.

{{< tldr >}}
- **The LLM-built Emacs is cleaner**, in all seven categories I scored. It isn't close.
- **The human one has better jokes.** Its comments are the most honest writing in software.
- **The reason isn't who typed it.** Romacs has a script that refuses to let the code get worse. Emacs has good people and good intentions.
{{< /tldr >}}

Here's the whole scorecard, category by category. The rest of the post is how it got that way.

{{< chart name="scorecard" >}}

## The dumbest possible measurement

Start with something nobody can argue about: how long are the functions? A function is a thing you have to hold in your head. Sixteen lines fits. A few hundred doesn't.

{{< chart name="func-length" >}}

The typical Emacs function is fine. The trouble is at the far end, where you meet `handle_one_xevent`.

It is one function. It is **6,746 lines long**. Print it at sixty lines a page and you have a 112-page book, and since it contains 143 `goto`s, it's a choose-your-own-adventure.

The longest function in Romacs is 1,134 lines, which is also bad. But look at the comment at the top of the file: it's a port of the regex matching loop from GNU Emacs. The worst function the AI wrote is one it copied from the humans.

## A walk through the museum

You might expect forty-year-old C to hide its problems. Emacs labels them. The best critic of the Emacs source is the Emacs source.

### "An ugly monster macro"

> This is an ugly monster macro construct because we must use alloca
>
> — `src/xdisp.c`

It's hard to do this one justice. There's a loop with a `switch` inside it. The first macro opens the loop and the `switch`. The second macro contributes one `case`. The third closes everything. None of the three is valid code by itself. It's flat-pack furniture where the legs, the top and the screws come in separate boxes, and each box says "see other box."

### "Don't ask."

Emacs calls itself the self-documenting editor. Here is the complete documentation for one of its debugging variables, `debug-end-pos`:

> Don't ask.

### A tale of two naps

The Haiku port has a function that measures how much CPU a process is using. Above it is a cry for help:

> FIXME: Calculating this makes Emacs show up as using 100% CPU!

To measure CPU use, you take a reading, wait a moment, and take another. Here's the wait:

```c
sleep (0.05);
```

In C, `sleep` takes whole seconds. So 0.05 becomes 0, and Emacs doesn't wait at all. It takes two readings back to back, finds that the only thing running in between was Emacs, and concludes that Emacs is using the whole machine. The answer to the mystery is twelve lines below the mystery.

Over in the Windows port they have the opposite problem. When Windows is shutting down, Emacs does this:

```c
sleep (1000);
```

That one really is a thousand seconds, or almost seventeen minutes. The comment above it agrees that this is too long, and then explains why it's staying:

> But if it fails, we want to find out about it, so let's leave 1000 for now.

Someone will certainly find out about it.

### The bug everyone has written

This code works out which monitor you're on, so a menu can open in the right place. See if you can spot the problem before reading on.

```c
if (sx <= src_x && src_x < (sx + swidth)
    && sy <= src_y && src_y < (sy + swidth))
```

The second line should say `sheight`. It checks your vertical position against the monitor's *width*. If your monitors sit side by side you'll never notice. Stack one above the other and the menu code can decide you're on the wrong screen. (This is only in the Lucid version of the X11 menus, which may be why it has survived.)

Copy, paste, change three things out of four. Humans were doing this long before there was an AI to blame.

### "I haven't been able to hunt down the reason"

> For some reason, the frame glyph matrix gets corrupted if any of the windows contain margins. I haven't been able to hunt down the reason, but for the moment this prevents the problem from manifesting. — cyd
>
> — `src/dispnew.c`

The fix is to skip the fast path when there are margins. The corruption is presumably still in there, waiting for someone to widen the `if`.

This may be the most relatable comment in the codebase. It's also exactly what people mean when they complain about AI code: it made the symptom go away and couldn't tell you why.

### On the way out, the gift shop

> Go around the back buffer and manually clear the window the first time we show it. This way, we avoid showing users the sanity-defying horror of whatever GtkWindow is rendering beneath us. [...] Yuck.
>
> — `src/xterm.c`

> If you are a system-programmer, or can get the help of a local wizard who is, please take a look at the function mark_c_stack
>
> — `src/alloc.c`, in a message for people building Emacs with an unusual compiler

And the best of them, on a command called `eshell/define`:

> This function doesn't work [...] and likely hasn't worked since before its introduction into Emacs.
>
> — `lisp/eshell/esh-var.el`

It arrived broken, and has been lovingly maintained in that condition ever since.

## Emacs had good humans

It would be easy to conclude that Emacs is written by bad programmers. It's the opposite. These are people good enough to keep one program alive through DOS, Windows 95, Wayland and Android. The theory says that for a big codebase you need a good human. Emacs had hundreds of them.

So how do good humans end up with a 6,746-line function?

I doubt anyone ever sat down to write one. What you do is add eleven lines to a function that's already long. Your change is sensible. The reviewer sees eleven sensible lines. Nobody is going to ask you to break up the whole thing first, because you came to fix a scroll wheel. Then this happens every few weeks for decades.

If that's right, the monster was built entirely out of small fixes. That was supposed to be the safe part.

## The robot has a hall monitor

You'd expect the interesting thing about Romacs to be the AI. It's a Python script.

It's called `smells.py`, and it counts the things programmers feel guilty about: functions over 50 lines, files over 800, `TODO`s with no issue number, warnings someone silenced. Then it compares your change to the code you started from. If any of those totals went up, you fail.

It never asks whether the code is good, only whether you just made it worse.

You can get an exception, but you have to write down your reason next to the code, where everyone will see it. So scattered through Romacs are little permission slips:

> SMELL(long-function): the VM's one constructor, a field a line

There are thirteen of these for long Rust functions. In 432,000 lines, the robots asked to leave class thirteen times. (The script isn't magic. More than two hundred other functions are still over the limit. They just aren't allowed to grow.)

Every team has tried to have rules like this. They fail because enforcing them means one person has to keep nagging another, and eventually the nagger gets tired or the deadline wins. A script doesn't get tired, and an LLM doesn't sulk when it's told to redo something for the ninth time. Strictness that would make a human quit costs almost nothing here.

You can see the result in the shape of the thing. Romacs is split into 43 separate packages, and the one that runs Lisp doesn't depend on the ones that draw the screen. One especially tricky piece, which tracks where positions in a file end up after edits, comes with a mathematical proof, which is not a thing you expect to find in a text editor.

## Romacs has slop too

It would be a suspicious sort of audit that found nothing.

**It can fall over in about 1,600 places.** Rust lets you write `.unwrap()`, which means "I'm sure this is fine, and if it isn't, crash." Romacs says this, or something like it, 1,614 times. Dozens of those are double-checking that zero is a valid integer.

Emacs takes the opposite approach to disaster. When it crashes, it keeps going just long enough to try to save your files, inside a program that has already proved it can't be trusted. Its documentation says this is "potentially unsafe and may lead to deadlocks or data corruption, but it usually works." If I'd just lost an hour of writing, I'd want it to try. But imagine the comments if Romacs had shipped that sentence.

**It brought back a ghost.** To start quickly, Romacs saves its memory to a file and later maps it back at the very same address. GNU Emacs used to do something in that spirit, suffered for years, and finally replaced it. Romacs does it more carefully, with a lot of guard rails, but it's the same ghost.

**It cannot say no.** There's a web browser in there. Also a PDF reader, a mail system, a 3D model viewer and a host for AI agents, resting on 643 dependencies. You can play Doom in a buffer. When agents make features nearly free, you find out which ones you never wanted.

**One person has to answer for it.** This is the one that would worry me. Almost every commit has the same name on it, and nobody can have carefully read 432,000 lines of advanced Rust in seven weeks. If there's a subtle bug in the memory code, who finds it? Emacs's mess has at least been stared at by a lot of people. One of them was cyd.

## The score

Here are the numbers from the chart at the top again, this time with reasons. The line counts in this post are facts. These scores are judgment, and you should feel free to argue with them.

| | Emacs | Romacs | Why |
| --- | :---: | :---: | --- |
| Architecture | 3.5 | 8.5 | Giant files that know about each other vs. 43 packages with borders |
| Cleanliness | 3.0 | 8.5 | The 112-page function vs. the hall monitor |
| Memory safety | 3.5 | 8.0 | C vs. Rust, minus points for the ghost |
| Bug discipline | 4.0 | 8.5 | "For the moment this prevents the problem from manifesting" |
| Concurrency | 4.5 | 9.0 | One thing at a time vs. drawing the screen on its own thread |
| Testing | 6.0 | 9.5 | A good test suite vs. that plus 8,179 Rust tests and a proof |
| Readability | 4.5 | 7.0 | Simple code, too long vs. short code, too clever |

That comes to **84 out of 100 for Romacs and 41 for Emacs**. You could move several of my numbers by a point or two and the order wouldn't change.

The closest category is readability. Romacs has small, tidy functions, but a lot of them, in a dialect of Rust that takes real expertise. Emacs has simple C that goes on for 112 pages.

## What this doesn't prove

It doesn't prove you should switch. Emacs runs on nearly everything, including a terminal at the far end of a bad SSH connection. Romacs is Linux only, with no terminal mode, and it's still missing hundreds of built-in functions that Emacs packages may expect. As one commenter put it: "So it waits 180 times faster for user input? Thats what we need to survive as a species."

It isn't quite a fair fight either. Romacs is seven weeks old, and everyone's code is clean at seven weeks. Ask me again in 2066.

And the humans did the hard part. They spent forty years working out what Emacs should *be*. Romacs got to start with the answer, along with a big test suite for checking it. Copying a finished design neatly is easier than discovering one, and I don't know how agents would have done starting from nothing.

But the claim was that on a big codebase, LLMs produce slop. Here's a big codebase. It's cleaner than the human one.

## So do you need a good human?

Yes. Look at what the human did, though. They decided what a mess was, wrote it down, and gave the job of enforcing it to something that never gets tired or feels awkward.

None of that requires an LLM. You could do it on Monday:

- **Forbid getting worse.** Don't set a standard your code already fails. Count the bad things, and block any change that raises the count.
- **Compare with the branch point.** Then there's no baseline file for everyone to fight over.
- **Make exceptions cheap but public.** One line, next to the code, with a reason.
- **Start with function length.** It's crude, and it would have caught the monster around page one.

Anyone will produce slop if nothing ever says no. Humans just had a forty-year head start.

Meanwhile, the `sheight` bug is still there. The fix is one word. By policy, a human has to type it.

---

## Into the weeds

That's the story. Below is the evidence, with files and line numbers, so you can check my work. Open whatever you'd like to argue with.

{{< details summary="What was compared, and how it was counted" >}}
| Project | Commit | Core audited | LLM policy |
| --- | --- | --- | --- |
| [**GNU Emacs**](https://github.com/emacs-mirror/emacs) | [`d93b7f6`](https://github.com/emacs-mirror/emacs/commit/d93b7f6) | `src/` (~595k lines C/ObjC) + `lisp/` | Prohibits LLM-generated contributions (`AGENTS.md`). The GitHub link is a mirror; the canonical home is [Savannah](https://savannah.gnu.org/projects/emacs/) |
| [**Romacs**](https://github.com/romacs-org/romacs) | [`d82d94c`](https://github.com/romacs-org/romacs/commit/d82d94c) | `crates/romacs-*` (~432.6k lines Rust, plus ~184.7k lines of tests) | Built with AI agents, under automated checks (`tools/lib/smells.py`) |

- **Scope:** code quality only. Platform reach, terminal support, speed and package compatibility are not scored.
- **Romacs function lengths, panic sites and `unsafe` sites** come from the project's own tools (`tools/lib/rust_functions.py`, `tools/lib/unsafe_census.py`). Function lengths are raw lines. Vendored code is excluded throughout.
- **Emacs markers** are text matches in `src/*.c`, `*.h` and `*.m`, so a few will be false positives.
- **"Built with AI agents"** rests on the author's public description of how they work, which predates the public repository, and on the pace of the commit log. The repository itself doesn't say which lines an LLM wrote.
{{< /details >}}

{{< details summary="Side-by-side metrics" >}}
{{< chart name="long-funcs" >}}

| Metric | GNU Emacs (`src/`, C/ObjC) | Romacs (first-party Rust, no tests) |
| --- | ---: | ---: |
| Core production code | ~595,000 lines | 432,574 lines (43 crates) |
| First-party tests | ERT Lisp suite (`test/`) | 184,672 lines of Rust (**8,179** `#[test]`s) + pinned GNU ERT |
| Function count | 10,483 | 22,224 |
| Function length (median / p95 / p99) | **16 / 136 / 350** | **7 / 35 / 62** |
| Functions ≥ 200 lines | **291** | **22** |
| Functions ≥ 500 lines | **50** | **4** |
| Largest file | **39,867** lines (`src/xdisp.c`) | **6,397** lines (`crates/romacs-vm/src/threaded.rs`) |
| Longest function | **6,746** lines, 143 `goto`s (`src/xterm.c:18860-25608`) | **1,134** lines (`crates/romacs-regex/src/engine/matcher/exec.rs:27-1160`) |
| `goto` statements | **1,574** | N/A |
| Global mutable state | Hundreds of file-scope globals, 100–176 field structs | **0** `static mut` outside tests |
| Unsafe surface | All of it is C | **390** `unsafe` sites, all with a `SAFETY` note |
| Leftover markers | **365** `FIXME`, **36** `XXX`, **74** `hack`/`kludge`, **129** `#if 0` | **0** `todo!()`/`unimplemented!()` |
| Explicit panic sites | N/A (`emacs_abort ()`, segfaults, UB) | **634** `.unwrap()`, **669** `.expect()`, **311** `unreachable!()` |
| Formal proofs | None | **954** lines of Lean 4, no `sorry` (`crates/romacs-store/lean/`) |
{{< /details >}}

{{< details summary="GNU Emacs: findings and locations" >}}
| Finding | Where | Type |
| --- | --- | --- |
| Hit-test checks `y` against width (Lucid menus on X11) | `src/xfns.c:6598-6605` | Bug |
| `sleep (0.05)` truncates to `sleep (0)` | `src/haiku.c:72-84` | Bug |
| `sleep (1000)` in the `WM_ENDSESSION` handler (bug#25875) | `src/w32fns.c:5754-5762` | Design flaw |
| `Content-Security-Policy` parser marked "Sloppy": case-sensitive substring search, and any later `allow-scripts` defeats it | `src/nsxwidget.m:174-190` | Security |
| Auto-save, Lisp allocation and file I/O from a fatal-signal handler | `src/emacs.c:441-466`, `src/keyboard.c:14978-14997` | Signal safety |
| Display corruption avoided by skipping the fast path | `src/dispnew.c:2131-2135` | Unexplained bug |
| One loop and `switch` split across three macros | `src/xdisp.c:31930-31995` | Structure |
| Lisp threads share one global lock and switch cooperatively | `src/thread.c` | Concurrency |
| Failed `make-thread` leaks `thread_name`; `buffer_disposition` is set after the thread starts, above a `FIXME` about a race | `src/thread.c:927-948` | Leak, race |
| Unbounded `vsprintf` into `char buf[1024]` (debug builds only) | `src/w32fns.c:10097-10104` | Memory safety |
| Unbounded `sprintf` into `char line[256]` | `src/xrdb.c:384-404` | Memory safety |
| `calc-pass-errors` patches bytecode at fixed offsets; "broken at least since Emacs-26" | `lisp/calc/calc-prog.el:113-129` | Broken command |
| `eshell/define` never worked (now marked obsolete) | `lisp/eshell/esh-var.el:348-372` | Broken command |
| Comment says deleted windows keep buffers in their height field; the code uses `combination_limit` | `src/window.c:7828-8207` | Stale comment |
{{< /details >}}

{{< details summary="Romacs: strengths and weaknesses, with locations" >}}
**Strengths**

1. **Hard architectural boundaries:** 43 crates with explicit layering (`ARCHITECTURE.md:105-116`). `romacs-vm` depends on zero renderer, layout, or font crates; immutable frame snapshots cross to a dedicated `wgpu` render thread.
2. **GhostCell-style capability isolation in the VM:** `crates/romacs-vm/src/threaded_audited.rs:1-65` uses invariant lifetime branding (`PhantomData<fn(&'f ()) -> &'f ()>`) and 7 explicit invariants (`I1`–`I7`) so hot opcode handlers (`threaded_hot.rs`) contain zero `unsafe`.
3. **Compacting generational GC with compile-time rooting:** `crates/romacs-vm/src/gc.rs:1-95` uses branded `RootFrame`s (`romacs-brand`), `ROMACS_GC_STRESS`, poisoning (`ROMACS_GC_VERIFY`), and fault-injection tests.
4. **Automated code-hygiene ratchets:** `tools/lib/smells.py:1-88` blocks regressions on `clippy::pedantic`, undocumented `unsafe`, `#[allow(...)]` without `#[expect(..., reason)]`, `TODO`s without tracker issues, long files/functions, and `Vm`/`Registers` replacements.
5. **Real concurrency & data structures:** Host-parked I/O turns, per-buffer write claims, isolated worker VMs over frozen snapshots, monoidal rope syntax summaries, and documented Acquire/Release atomic publication (`crates/romacs-vm/src/world/arena.rs:184-208`).
6. **Formal verification & test density:** 8,179 first-party Rust `#[test]`s + 954 lines of `sorry`-free Lean 4 proofs (`crates/romacs-store/lean/RomacsStore/FollowProofs.lean`) proving exactness and soundness of `romacs-store`'s position-tracking op-log.

**Weaknesses**

{{< chart name="panics" >}}

1. **Address-pinned memory images.** `crates/romacs-vm/src/world/arena.rs` (1,748 lines) reserves up to 128 GiB of address space, writes the used part of the heap to a file, and maps it back at the address it was built at. The address is random per world and the code guards against stale pointers, but it is still closer to the old `unexec` than to Emacs's portable dumper.
2. **Raw memory exposed to Lisp.** `crates/romacs-vm/src/foreign/native.rs:136-151` offers `read_bytes`/`write_bytes` and `libffi` calls. A bad pointer from Lisp gets no help from Rust.
3. **Panic surface.** 634 `.unwrap()`, 669 `.expect()` and 311 `unreachable!()`, including 268 of the form `Value::integer(…).unwrap()`, 49 of them on a literal zero. An infallible constructor would remove most of those.
4. **Kitchen sink.** 643 Cargo packages and 125,852 lines of vendored forks (`cef`, `mupdf`, `tree-sitter`, `alacritty-terminal`, `winit`).
5. **Long functions.** 239 are over the project's own limit of 50 code lines.
6. **Hard to audit.** 432k lines of expert-level Rust, almost all committed under one name.
{{< /details >}}

{{< details summary="Playbook: eight techniques worth borrowing, and the files to read" >}}
#### 1. Git Merge-Base Hygiene Ratchets

Compares the working tree directly against `git merge-base` without checked-in baseline JSON files (no merge conflicts). Fails any change that raises the total of functions >50 code lines, files >800 non-test lines, `.unwrap()`/`.expect()` calls, bare `TODO`/`FIXME` without `(#N)`, or `clippy::pedantic` warnings — while allowing explicit inline waivers (`SMELL(long-function):`, `#[expect(..., reason = "...")]`) that show up in code review.

**Where to look:** `tools/lib/smells.py`, `tools/lib/rust_functions.py`, `tools/lib/long_files.py`

#### 2. Audited `unsafe` + Capability Isolation

Every `unsafe` site requires a `// SAFETY:` note, and a new one also needs `UNSAFE(reason)`. For the hottest VM code, `threaded_audited.rs` uses GhostCell-style invariant lifetime branding (`PhantomData<fn(&'f ()) -> &'f ()>`) and 7 numbered invariants (`I1`–`I7`) so the hot opcode handlers (`threaded_hot.rs`) contain zero `unsafe`.

**Where to look:** `Cargo.toml` (`unsafe_op_in_unsafe_fn = "deny"`), `tools/lib/unsafe_census.py`, `crates/romacs-vm/src/threaded_audited.rs`

#### 3. Hard Crate-Graph & Process Boundaries

43 focused crates let Cargo itself enforce architectural separation: `romacs-vm` has zero dependency on rendering, layout, or fonts and communicates solely through `romacs-display-protocol` + immutable frame snapshots. Heavy/crash-prone runtimes (CEF browser, external services, agent host) stay out of process behind a documented `AF_UNIX` NDJSON/JSON-RPC contract (`CONTRACT.md`).

**Where to look:** `ARCHITECTURE.md` (`Invariants`), `CONTRACT.md`

#### 4. Testable GC with Stress & Fault Injection

Replaces conservative stack scanning with a compacting generational collector, `#[must_use]` branded `RootFrame`s, `ROMACS_GC_STRESS=N` (forces compaction every Nth entry to catch stale roots immediately), `ROMACS_GC_VERIFY` (poisons freed slots instead of reusing them), and explicit `Faults` hooks to test panics/allocations mid-collection.

**Where to look:** `crates/romacs-vm/src/gc.rs`, `crates/romacs-brand/`

#### 5. Non-Blocking Concurrency & Decoupled Display

Parks I/O waits off the native stack under per-buffer write claims, runs CPU-bound Elisp batch work in isolated worker VMs over frozen snapshots, and hands immutable frame snapshots to a dedicated `wgpu` render thread — eliminating editor-wide UI freezes.

**Where to look:** `crates/romacs-vm/src/park.rs`, `crates/romacs-core/src/claims.rs`, `crates/romacs-vm/src/isolate.rs`, `crates/romacs-display-runtime/`

#### 6. Targeted Formal Verification (Lean 4)

Rather than trying to formally verify the whole editor, it targets the trickiest stateful invariant (buffer position tracking across trimmed op-logs) with 954 lines of `sorry`-free Lean 4 proofs (`follow_exact`, `follow_sound`) plus executable `#guard` checks.

**Where to look:** `crates/romacs-store/lean/RomacsStore/Follow.lean`, `FollowProofs.lean`, `FollowCheck.lean`

#### 7. Honest Parity & Benchmark Discipline

Pins the upstream test suite byte-for-byte with hash verification (`gnu-tests-pin.json`), documents every deliberate divergence and missing symbol in a tracked ledger, and publishes reproducible benchmarks with CPU instruction counts and *losses explicitly included*.

**Where to look:** `ledger/divergences/`, `ledger/defun-gaps/`, `ledger/gnu-tests-pin.json`, `ledger/parity-reference.toml`, `doc/benchmarks.md`

#### 8. Build-Profile & Dependency Hygiene

Separates fast edit-loop builds (`dev-fast`), CI gate builds (`gate`, `lto = "off"`), and shipped PGO binaries (`release-pgo`), uses `split-debuginfo = "unpacked"` + `debug = "line-tables-only"` to shrink test binaries, and tracks RustSec advisories + licenses explicitly in `.cargo/deny.toml`.

**Where to look:** `Cargo.toml` (`[profile.dev-fast]`, `[profile.gate]`, `[profile.release-pgo]`), `.cargo/deny.toml`
{{< /details >}}

{{< details summary="Emacs inventory: smell counts" >}}
{{< chart name="smells" >}}

| Marker | Count in `src/` | Top Offending Files |
| --- | ---: | --- |
| `goto` | **1,574** | `xterm.c` (161), `xdisp.c` (136), `sfnt.c` (132), `coding.c` (105), `image.c` (69) |
| `FIXME` | **365** *(+ 2,185 in `lisp/`)* | `xdisp.c` (39), `keyboard.c` (21), `nsterm.m` (13), `w32.c` (12), `comp.c` (12) |
| `sprintf` / `vsprintf` | **208** | `print.c` (25), `xterm.c` (14), `w32font.c` (12), `font.c` (11), `xrdb.c` (10), `w32fns.c` (`vsprintf`) |
| `strcpy` / `strcat` | **161** | `w32.c` (43), `msdos.c` (12), `sysdep.c` (9), `w32proc.c` (7), `xfns.c` (7) |
| `#if 0` dead-code blocks | **129** | `w32term.c` (16), `w32fns.c` (9), `keyboard.c` (9), `dispnew.c` (7), `w32proc.c` (6) |
| `HACK` / `kludge` / `kluge` | **74** *(+ 99 in `lisp/`)* | `w32.c` (9), `msdos.c` (7), `keymap.c` (7), `xdisp.c` (4), `xterm.c` (3) |
| `XXX` | **36** | `keyboard.c` (7), `xterm.c` (4), `fringe.c` (4), `dispnew.c` (3), `nsterm.m` (3) |
{{< /details >}}

{{< details summary="Emacs inventory: largest files" >}}
{{< chart name="big-files" >}}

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
{{< /details >}}

{{< details summary="Emacs inventory: longest functions" >}}
{{< chart name="worst-funcs" >}}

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
{{< /details >}}

{{< details summary="Emacs inventory: giant structs, globals and copy-paste" >}}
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

- **84 exact 8-line code blocks** duplicated verbatim across all 5 of `androidfns.c`, `haikufns.c`, `pgtkfns.c`, `w32fns.c`, and `xfns.c`.
- **76 exact 8-line code blocks** duplicated verbatim across all 5 of `androidterm.c`, `haikuterm.c`, `pgtkterm.c`, `w32term.c`, and `xterm.c`.
- **101 copy-pasted `DEFUN`s** across backends stubbing documentation with `doc: /* SKIP: real doc in xfns.c. */` (`w32fns.c`: 29, `pgtkfns.c`: 26, `haikufns.c`: 24, `androidfns.c`: 20, `dosfns.c`: 1, `xfns.c`: 1).
- Verbatim copy-pasted kludge comments across platforms:
  - `"Dialog boxes use a really stupid name encoding"` in `src/xmenu.c:2374`, `src/w32menu.c:1183`, and `src/pgtkmenu.c:990`.
  - `"This is a terrible kludge, but I think the \"Buffers\" case is"` in `src/msdos.c:3103` and `src/term.c:3680`.
{{< /details >}}

{{< details summary="More from the gift shop: maintainers in their own words" >}}
| Comment | Where |
| --- | --- |
| FIXME: This use of echo_now doesn't look quite right and is ugly | `src/keyboard.c:11580` |
| FIXME: Not sure why we test this here, maybe we should just drop this test. | `src/keyboard.c:11588` |
| It's ugly (we'd rather not modify global data) and a bit inefficient, but it does the job for now. | `src/eval.c:4307` |
| Except in code for terminal frames, this kludge is no longer used, I believe. --gerd | `src/dispextern.h:928` |
| Stupid kludge to catch command-line display spec. | `src/emacs.c:2071` |
| FIXME: old code did that, but I don't know why. | `src/w32term.c:7789` |
| I really don't know why this is interactive | `src/syntax.c:1232` |
| This is a kludge, but this isn't worth more time. | `src/menu.c:857` |
| Do the voodoo which means "I'm changing lots of things, don't try to refigure sizes until I'm done." | `src/xmenu.c:869` |
| Dialog boxes use a really stupid name encoding | `src/xmenu.c:2374 (and src/w32menu.c, and src/pgtkmenu.c)` |
| This is an ugly hack that should go away, but I can't think of how. | `src/sfntfont-android.c:678` |
| It takes at least 3 such adjustments to fix an issue where the tool bar is 2x too tall | `src/nsmenu.m:1132` |
| to be bug-compatible to the brain-dead design of XDrawRectangle | `src/w32term.c:530` |
| &lt;sigh&gt; we lose - | `src/search.c:2073` |
| Sadly, it's algorithmically horrible | `src/regex-emacs.c:4150` |
| This is no clean solution - no idea how to do it better. | `src/ralloc.c:782` |
| There is a bug here | `src/ralloc.c:786 (four lines later)` |
| Otherwise, Windows 95 will continue to use the title we set even after we are history, stupido... | `src/dosfns.c:346-348` |
{{< /details >}}
