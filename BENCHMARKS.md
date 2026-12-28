# Offline benchmarks

The recorded measurements and validation matrix below apply to the 0.3.0 pilot. The 0.3.1 candidate adds dirty file metadata. No new performance claim is made for this patch.

Run from the extracted HandoffLatch folder with Node.js 22+ and Git. Use `npm.cmd` in Windows PowerShell if needed.

```sh
npm run benchmark
npm run benchmark -- 20
```

The default is five measured samples per command and state. An optional integer from 1 to 50 selects the sample count. Use 20 or more for P95. Allow several minutes, particularly for 10,000 files on Windows. The script creates a single temporary repository at a time, runs without a package install and removes each fixture in a finally block. Interruption can leave temporary files. No path to an existing project is accepted.

## Method

- Each size starts with a committed tree. The suite measures it clean, then edits a deterministic subset without staging. One warm-up per command precedes each series. Each measured round runs save, check, explain and resume in order. These are matching snapshots, including in the dirty case. Every command must return 0 and the saved row count must match the planned changes.
- Every observation uses a new Node process and includes startup, Git calls, hashing, output capture and process exit. Timings use a monotonic wall clock. The median averages the middle two observations for even sample counts. P95 uses nearest rank, observation 19 of 20 for this run. Five-sample runs show `n/a` for P95.
- Memory is the largest per-process peak RSS reported by Node's `process.resourceUsage().maxRSS` across measured runs, converted from KiB to MiB. A benchmark-only preload emits the value at process exit. This excludes Git children, the driver and filesystem caches. It is not a total system peak.
- File counts include the fixture's two seed files. Each generated source file is 1,024 bytes. The Unity-like layout includes eight 2 MiB binary files under Assets and 400 ignored 4 KiB cache files under Library, Temp, Logs and obj. The dirty case modifies all eight binaries and 199 source files. Input sizes and file counts are fixed. The largest working tree is under 20 MiB of file contents, excluding Git objects, filesystem allocation and metadata.
- Bytes hashed are logical input bytes read by HandoffLatch for dirty file digests per invocation. Clean state hashes zero working files. Both states also sample Git status and hash the staged index twice. Git's internal reads, OS cache hits and physical device I/O are not counted.

## Measured run

Windows x64 10.0.26300, Intel Core i5-12400F, 12 logical CPUs, 16,197 MiB RAM, Node.js 24.22.1, Git 2.55.0.windows.3. The timings were collected before the Windows Node 22 missing-device-ID adjustment. Node 24 on this host supplied matching device IDs. The run used 20 measured samples for each of 32 combinations, plus warm-ups. This was a shared Windows environment with warm filesystem caches and other local checks running during parts of the measurement. Treat results as indicative. They are neither a service-level guarantee nor a comparison across operating systems.

| Fixture | Tracked files | Tracked bytes | Ignored files | Ignored bytes | Files hashed when dirty | Bytes hashed when dirty |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 100 | 100,359 | 0 | 0 | 10 | 10,240 |
| 1000 | 1,000 | 1,021,959 | 0 | 0 | 100 | 102,400 |
| 10000 | 10,000 | 10,237,959 | 0 | 0 | 1,000 | 1,024,000 |
| Unity-like | 2,000 | 18,815,009 | 400 | 1,638,400 | 207 | 16,980,992 |

Each cell below reports **median ms / P95 ms / peak CLI RSS MiB**.

| Fixture and state | Save | Check | Explain | Resume |
| --- | ---: | ---: | ---: | ---: |
| 100 clean | 311.9 / 438.2 / 52.4 | 321.8 / 426.1 / 52.4 | 317.7 / 380.4 / 52.2 | 325.1 / 398.1 / 52.4 |
| 100 dirty | 369.1 / 427.5 / 52.4 | 358.5 / 432.6 / 52.4 | 357.0 / 421.5 / 52.4 | 356.8 / 407.5 / 52.3 |
| 1000 clean | 416.9 / 504.0 / 52.8 | 415.6 / 455.9 / 52.7 | 414.4 / 470.1 / 52.7 | 415.8 / 477.9 / 52.8 |
| 1000 dirty | 548.2 / 626.3 / 53.9 | 534.5 / 602.7 / 53.5 | 541.2 / 583.2 / 53.6 | 537.8 / 652.6 / 53.6 |
| 10000 clean | 1697.8 / 1979.0 / 55.7 | 1618.9 / 1875.8 / 55.5 | 1602.4 / 1839.7 / 55.1 | 1688.2 / 1923.2 / 55.6 |
| 10000 dirty | 2597.3 / 3508.7 / 58.5 | 2706.1 / 3288.2 / 59.5 | 2617.3 / 3740.6 / 59.6 | 2628.8 / 3464.3 / 59.5 |
| Unity-like clean | 636.5 / 863.8 / 54.0 | 619.4 / 786.2 / 54.1 | 620.0 / 849.3 / 54.0 | 622.9 / 823.9 / 54.1 |
| Unity-like dirty | 899.0 / 1051.7 / 55.2 | 903.9 / 988.4 / 55.4 | 919.9 / 1090.6 / 55.4 | 925.4 / 1126.9 / 55.4 |

## Optimization check

A separate small-file probe compared the original 0.2.0 CLI with the 0.3.0 scanner on Windows Node 24. The probe created a clean two-file fixture, then added 1,000 untracked 1 KiB files. It saved each state and timed seven checks after one warm-up. The median clean check rose from 273 to 290 ms. The median dirty check fell from 983 to 735 ms. The scanner reuses one 128 KiB buffer and hashes every byte instead of creating an asynchronous stream for each file. Rechecking Git state and file metadata adds work, especially for clean trees. This probe differs from the tracked-file suite above.

## Validation scope

| Environment | Result |
| --- | --- |
| Windows PowerShell 5.1, Node 24.22.1 | Tests and demo from a clean ZIP extraction, stdin and Unicode examples. |
| PowerShell 7.6.9, Node 24.22.1 | Tests, demo, Unicode input and output, benchmark. |
| Windows x64, Node 22.16.0 | Tests and demo with an existing local Node executable. |
| WSL2 Ubuntu 24.04, Linux Git 2.43.0 and Windows Node 24 | Interoperability smoke test only. A temporary repository on the Windows drive was created with Linux Git. The CLI used Windows Node and Git for save, check, redacted inspection, explain and stale redacted resume. |
| WSL with native Linux Node | NOT TESTED. No local Linux Node runtime was found. |
| Standalone Linux | NOT TESTED. No local runner was available. |

On Windows the real file-symlink test was skipped because creation was denied. A separate test simulated symlink metadata and link reads. Permission failures, partial writes, concurrent edits and an oversized Git result were tested with controlled fault injection.
