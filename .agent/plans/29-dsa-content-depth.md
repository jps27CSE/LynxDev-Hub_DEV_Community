# DSA content depth — lessons that explain, with sources that exist

> **For agentic workers:** Follow this plan slice by slice. Each slice ends with
> the verification in §6 and a manual-test handoff. Do not commit; the user
> commits.

**Goal:** Replace the 60-word definitions in all 59 DSA lessons with lessons
that teach the mechanism, the invariant, the cost derivation and the failure
modes — and give every lesson 2–3 free sources that are specific to it and
return 200.

**Status:** Approved 2026-11-26. Slice 0 committed (`1840160`), slice 1
committed (`7b5f44f`), slice 2 committed (`b11c6d7`), slice 3 committed
(`4283955`), slice 4 committed (`0a5611d`), slice 5 committed (`427e836`),
slice 6 committed (`ac22b81`). **Slice 7 implemented 2026-12-01** — 9 lessons,
**59 of 59**, and the depth ratchet is retired: the floor is now unconditional
(§3.2). Uncommitted pending manual test. **Content pass complete.**

The step-through-visuals pass (plan `2026-12-02-dsa-visuals.md`, tasks 1–6)
added `visual` sections to the authored lessons **on top of** this content pass;
the visuals Task 7 verification sweep ran the full gate suite green on
2026-12-05 (tsc, tests, build, check:dsa, format:check). The signed-in render
check remains with the user.

**Builds on:** `.agent/plans/26-dsa-module.md` (routes, schema, engine, visual
player). This plan changes content, one content-rule gate, and the word-count
helpers. It does not change routes, the database, the visual player or the UI.

---

## 0. Decisions requested

1. **Depth target:** 650 prose words is the floor, ~900 is the target. Code,
   visuals and captions are excluded from the count. A lesson at 900 words is
   about 5 minutes of reading.
2. **Pilot, then batches.** Rewrite `foundations` (3 lessons) first so the
   shape can be judged before 56 more lessons copy it. Then six batches.
3. **A ratchet, not a red tree.** A ledger names the lessons converted so far.
   A converted lesson below the floor fails the suite; an unconverted lesson
   produces one module-level warning instead of failing. The warning count is
   the progress metric and cannot grow silently.
4. **Two or three lesson-specific sources.** Replace the 13 copies of one
   Striver sheet, the 6 links to `leetcode.com`'s root and the 4 dead links
   with sources that go deeper on that lesson.
5. **No video sections in this pass.** The type supports them; adding one
   verified video per module is a separate decision after the text lands.

If any of these should change, say so before slice 0.

---

## 1. Diagnosis (measured 2026-11-26)

### 1.1 Depth

`lessonWordCount` counts prose (scenario, concept, compare, recap), strips
tags, and excludes code and visual captions.

| #   | Module                            | Lessons | Words | Per lesson       |
| --- | --------------------------------- | ------: | ----: | ---------------- |
| 1   | foundations                       |       3 |   482 | 210 / 155 / 117  |
| 2   | complexity-and-maths              |       3 |   188 | 62 / 64 / 62     |
| 3   | arrays-and-strings                |       3 |   195 | 85 / 62 / 48     |
| 4   | searching                         |       3 |   158 | 48 / 54 / 56     |
| 5   | binary-trees                      |       3 |   184 | 59 / 60 / 65     |
| 6   | sorting                           |       4 |   327 | 133 / 60 / 59/75 |
| 7   | hashing                           |       4 |   208 | 49 / 65 / 52/42  |
| 8   | linked-lists                      |       4 |   201 | 58 / 42 / 55/46  |
| 9   | stacks-and-queues                 |       4 |   214 | 42 / 43 / 62/67  |
| 10  | two-pointers-and-sliding-window   |       3 |   206 | 72 / 79 / 55     |
| 11  | recursion-and-backtracking        |       3 |   132 | 53 / 34 / 45     |
| 12  | binary-search-trees               |       3 |   142 | 56 / 50 / 36     |
| 13  | heaps                             |       3 |   163 | 50 / 53 / 60     |
| 14  | greedy                            |       3 |   145 | 59 / 37 / 49     |
| 15  | graphs                            |       4 |   218 | 41 / 49 / 50/78  |
| 16  | dynamic-programming               |       4 |   195 | 76 / 39 / 38/42  |
| 17  | tries                             |       2 |   117 | 69 / 48          |
| 18  | advanced-topics                   |       3 |   164 | 53 / 54 / 57     |
|     | **Total**                         |  **59** | **3,639** | **avg 62**   |

The thinnest lessons are `recursion-and-backtracking/subsets-and-permutations`
(34 words), `binary-search-trees/bst-problems` (36) and
`greedy/interval-scheduling` (37). The fattest is
`foundations/what-is-dsa` (210).

### 1.2 Sources

- **59 source refs, 22 distinct URLs, 0 lessons with more than one source.**
- 13 lessons cite the same Striver A2Z sheet.
- 6 cite `https://leetcode.com` (the root), 4 cite
  `https://neetcode.io/practice`, 6 cite `https://visualgo.net/en/list` — all
  landing pages, not readings.
- **4 distinct URLs (6 refs) return 404:** `visualgo.net/en/trie`,
  `cp-algorithms.com/string/kmp.html`, `takeuforward.org/dynamic-programming/`
  (3 refs) and `takeuforward.org/bit-manipulation/`.
- 3 LeetCode URLs return 403 to `curl` but work in a browser (bot blocking).
  They are not counted as dead.

So the problem is not only that the prose is short. The "Free reads" block is
one link, often a landing page, and sometimes dead — there is nothing specific
to read after the lesson ends.

### 1.3 What the learner cannot answer today

For any given lesson, the current text usually does not answer:

1. What concrete input does this solve, and what breaks without it?
2. What exactly happens, step by step, on a small example?
3. Why is it correct — what invariant holds, and why does the loop terminate?
4. Where does the complexity come from — can the learner derive it?
5. When does it fail: duplicates, empty input, adversarial data, overflow,
   negative weights, skewed trees, hash collisions?
6. What should they read or try next?

The deep format answers all six.

---

## 2. What a deep lesson contains

### 2.1 Section budget

Prose sections are the existing `scenario`, `concept` and `compare` kinds. The
target is 800–1,000 prose words, with 650 as the gate floor.

| Section                    | Kind                | Target words | Job                                                           |
| -------------------------- | ------------------- | -----------: | ------------------------------------------------------------- |
| The problem                | `scenario`          |      100–160 | One concrete input; what goes wrong; the question of the lesson |
| How it works               | `concept`           |      220–280 | Definition, then a trace with real indices/values              |
| Why it works               | `concept`           |      200–260 | Invariant, correctness, termination                            |
| What it costs              | `concept`           |      180–240 | Derivation, best/average/worst, space                          |
| Where it breaks            | `concept`/`compare` |      140–200 | Edge cases, adversarial input, when not to use                 |
| Code or visual             | `code`/`visual`     |            — | Existing artifact, with tests widened to the failure modes     |
| Retrieval                  | `your_turn`         |            — | One prompt, answerable from the lesson                         |
| Recap                      | `recap`             |       50–80 | Four sharp points, not a summary of the summary                |

Not every lesson needs the same shape. A lesson may merge "how" and "why" or
"cost" and "breaks", but a deepened lesson must have **at least three
explanatory sections** (`scenario` + `concept`/`compare`) and **at least two
sources**.

### 2.2 Worked example — `searching/binary-search`

This is the level of explanation the plan is asking for, not a template to
copy verbatim:

- **The problem.** A sorted array of one million ids. Linear search reads up to
  1,000,000 entries; binary search reads at most 20. The hard part is not the
  loop — it is knowing which half is still possible after each comparison.
- **How it works.** Trace `lo=0`, `hi=9` on
  `[2, 5, 8, 12, 16, 23, 38, 56, 72, 91]` for target `23`. Show `mid`, the
  comparison, and which bound moves at each step. Include the final state where
  `lo > hi` and the answer is "not found".
- **Why it works.** Invariant: if the target exists, its index is always in
  `[lo, hi]`. `mid` is checked; every index on the wrong side is provably not
  the target because the array is sorted. Each iteration removes `mid` and at
  least half of the remaining range, so the interval strictly shrinks and the
  loop terminates.
- **What it costs.** `n → n/2 → n/4 → … → 1` is `k` halvings with `2^k ≤ n`, so
  `k = ⌊log₂ n⌋ + 1` comparisons, `O(log n)`. Iterative space is `O(1)`;
  recursive space is `O(log n)` call frames.
- **Where it breaks.** Unsorted input (the invariant is false); duplicates
  (plain binary search finds *a* match, not the first — lower bound is a
  different loop); `(lo + hi) / 2` overflow in fixed-width languages; a `lo =
  mid` update that never removes `mid` (infinite loop); "search on the answer"
  only when the predicate is monotone.
- **Code.** Iterative + lower bound, with tests for empty, one element, first,
  last, missing, duplicates.
- **Your turn.** Write `lowerBound` and explain why `hi = mid` rather than
  `hi = mid - 1`.
- **Recap.** Four points: invariant, halving derivation, duplicates trap, when
  monotonicity is the real precondition.

### 2.3 Honesty rules for the prose

- No invented company metrics, benchmark numbers or "we measured" claims. If a
  number is illustrative, write the input size, not a fake production result.
- A source is a reading, not a claim of authority. `attribution` names what the
  lesson actually synthesises; do not list a source the lesson does not reflect.
- Do not add a URL without opening it. `curl` status is the first check; the
  page must also be about the lesson's topic.
- Prefer the primary explanation (CLRS-adjacent course notes, VisuAlgo,
  CP-Algorithms, Open Data Structures, Princeton) over content farms. GFG is
  acceptable only where it is the specific free explanation (two pointers,
  prefix sums, monotonic stack, LRU, activity selection) and is paired with a
  stronger source.
- Keep the learner's language: second person, short sentences, concrete nouns.
  A deep lesson is not a formal paper.

---

## 3. The gate — how depth stops regressing

### 3.1 One definition of "word count"

`countWords`, `sectionProse` and `lessonWordCount` currently live in
`lib/dsa/view-model.ts`. **Move them to `lib/dsa/content-rules.ts`** (which is
dependency-free apart from the type import) and have `view-model.ts` import
`lessonWordCount`. Update the two other call sites:
`app/(routes)/dsa/[module]/lesson/[slug]/page.tsx` and
`tests/dsa-judge.test.ts`.

Why: the gate and the displayed reading time must never disagree about what a
word is. Two implementations would drift, and the displayed "5 min" would
eventually describe a lesson the gate thinks is 400 words.

### 3.2 The ledger — retired at 59/59

> **Superseded 2026-12-01 (slice 7):** the increment below is what shipped
> through slices 0–6 and is kept because it explains why the content pass was
> allowed to land half-converted. It is gone from the code: `DEEPENED_LESSONS`,
> `inspectDepthLedger`, `module-not-deepened` and `depth-ledger-stale` were all
> deleted when the last nine lessons landed. `inspectModuleContent` now checks
> every lesson with no second argument, and the slice log records the deletion
> (§9.26).

During the content pass, `lib/dsa/content-rules.ts` held:

```ts
export const DEPTH_FLOOR = 650;
export const DEPTH_TARGET = 900;

/**
 * The ratchet. A lesson listed here must meet the floor; one that is not
 * listed warns instead of failing, so unfinished work never makes the suite
 * red. Keys are `<module>/<lesson>`.
 */
const DEEPENED_LESSONS = new Set<string>([
  // slice 0
  "foundations/what-is-dsa",
  "foundations/measuring-cost",
  "foundations/recursion-basics",
]);
```

When the ledger reached 59/59, the next change deleted the ledger and made the
floor unconditional. A ratchet that outlives its purpose is just a list to
forget — and a list nobody re-reads is how a converted lesson quietly drops
back to four sentences.

### 3.3 Rules (as shipped)

Inside `inspectModuleContent(module)`, for **every** lesson:

| Condition                           | Level | Code                  |
| ----------------------------------- | ----- | --------------------- |
| Prose words < 650                   | fail  | `lesson-depth`        |
| Fewer than 2 sources                | fail  | `lesson-sources-thin` |
| Fewer than 3 explanatory sections   | fail  | `lesson-theory-thin`  |
| Recap has fewer than 3 points       | fail  | `recap-thin`          |

There is no warning branch and no exemption. A new lesson added to any module
is held to the same bar from its first commit, which is the point of retiring
the ratchet rather than leaving it at 59 keys.

### 3.4 Tests (`tests/dsa-content.test.ts`)

1. **A lesson exactly at the floor passes** — a fixture of precisely
   `DEPTH_FLOOR` prose words, split so the source, theory and recap rules are
   all satisfied; expect no failures. This pins the `>=` boundary: a mutation to
   `<=` turns it red.
2. **One word below the floor fails, and fails rather than warns** — expect
   exactly one `lesson-depth` at level `fail`. Reintroducing the warn path
   changes the code and the level, so the test fails.
3. **A lesson with one source fails** — expect `lesson-sources-thin`.
4. **A lesson with two explanatory sections fails** — expect
   `lesson-theory-thin`.
5. **The real content passes** — `every module passes content rules`, which is
   now the same assertion the ledger used to make for 50 of 59 lessons.
6. **Mutation checks** (manual, recorded in the slice log): raise
   `DEPTH_FLOOR` so every lesson fails and confirm the suite names all 59, not
   only the previously-ledgered 50; flip `<` to `<=` and confirm test 1 goes
   red; restore byte-identically each time.

`scripts/check-dsa.ts` prints a summary that is **measured from the prose**,
not read from a list:

```
OK   depth: 59 of 59 lessons at the 650-word floor (target 900), 0 below, 64499 prose words total
```

### 3.5 What the gate cannot do

A word floor is a proxy. It cannot tell an explanation from 900 words of
repetition. The real gate is the slice review: does the lesson answer the six
questions in §1.3? Say this in the code comment beside `DEPTH_FLOOR` so nobody
mistakes green for good.

---

## 4. Source pool (checked 2026-11-26)

Every URL below returned 200 to `curl -sL -A 'Mozilla/5.0'` on 2026-11-26.
Four candidates returned 404 and were replaced; those replacements are included
below. LeetCode URLs return 403 to `curl` but load in a browser; they are used
sparingly and never as the only source.

### 4.1 Foundations and complexity

| Lesson                     | Sources                                                                                                                                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| what-is-dsa                | [Open Data Structures, ch. 1](https://opendatastructures.org/ods-java/1_Introduction.html) · [Tech Interview Handbook study cheatsheet](https://www.techinterviewhandbook.org/algorithms/study-cheatsheet/)                     |
| measuring-cost             | [Princeton 1.4 Analysis of Algorithms](https://algs4.cs.princeton.edu/14analysis/) · [Big-O Cheat Sheet](https://www.bigocheatsheet.com/)                                                                                       |
| recursion-basics           | [VisuAlgo Recursion](https://visualgo.net/en/recursion) · [Tech Interview Handbook recursion](https://www.techinterviewhandbook.org/algorithms/recursion/)                                                                      |
| counting-ops               | [Princeton 1.4](https://algs4.cs.princeton.edu/14analysis/) · [MIT 6.006 lecture notes](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/pages/lecture-notes/)                                         |
| recurrences                | [MIT 6.042 Mathematics for CS](https://ocw.mit.edu/courses/6-042j-mathematics-for-computer-science-spring-2015/) · [VisuAlgo Recursion](https://visualgo.net/en/recursion)                                                      |
| number-basics              | [CP-Algorithms Euclid](https://cp-algorithms.com/algebra/euclid-algorithm.html) · [Sieve](https://cp-algorithms.com/algebra/sieve-of-eratosthenes.html) · [Binary exponentiation](https://cp-algorithms.com/algebra/binary-exp.html) |

### 4.2 Arrays, searching and sorting

| Lesson            | Sources                                                                                                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| array-basics      | [Open Data Structures, ch. 2](https://opendatastructures.org/ods-java/2_Array_Based_Lists.html) · [Tech Interview Handbook array](https://www.techinterviewhandbook.org/algorithms/array/)                                                           |
| two-pointers      | [GFG two pointers](https://www.geeksforgeeks.org/two-pointers-technique/) · [Tech Interview Handbook array](https://www.techinterviewhandbook.org/algorithms/array/)                                                                                  |
| prefix-sums       | [GFG prefix sum](https://www.geeksforgeeks.org/prefix-sum-array-implementation-applications-competitive-programming/) · [Tech Interview Handbook array](https://www.techinterviewhandbook.org/algorithms/array/)                                      |
| linear-search     | [GFG linear search](https://www.geeksforgeeks.org/linear-search/) · [Open Data Structures, ch. 2](https://opendatastructures.org/ods-java/2_Array_Based_Lists.html)                                                                                    |
| binary-search     | [CP-Algorithms binary search](https://cp-algorithms.com/num_methods/binary_search.html) · [GFG binary search](https://www.geeksforgeeks.org/binary-search/)                                                                                            |
| search-on-answer  | [CP-Algorithms binary search](https://cp-algorithms.com/num_methods/binary_search.html) · [GFG binary search](https://www.geeksforgeeks.org/binary-search/)                                                                                            |
| elementary-sorts  | [Princeton 2.1](https://algs4.cs.princeton.edu/21elementary/) · [VisuAlgo Sorting](https://visualgo.net/en/sorting)                                                                                                                                  |
| merge-sort        | [Princeton 2.2 Mergesort](https://algs4.cs.princeton.edu/22mergesort/) · [VisuAlgo Sorting](https://visualgo.net/en/sorting)                                                                                                                         |
| quick-sort        | [Princeton 2.3 Quicksort](https://algs4.cs.princeton.edu/23quicksort/) · [VisuAlgo Sorting](https://visualgo.net/en/sorting)                                                                                                                         |
| linear-sorts      | [Princeton 5.1 Radix sort](https://algs4.cs.princeton.edu/51radix/) · [Open Data Structures, ch. 11](https://opendatastructures.org/ods-java/11_Sorting_Algorithms.html)                                                                              |

### 4.3 Hashing, linked lists, stacks and queues

| Lesson           | Sources                                                                                                                                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| hash-functions   | [Open Data Structures, ch. 5](https://opendatastructures.org/ods-java/5_Hash_Tables.html) · [CP-Algorithms string hashing](https://cp-algorithms.com/string/string-hashing.html)                                              |
| collisions       | [Open Data Structures, ch. 5](https://opendatastructures.org/ods-java/5_Hash_Tables.html) · [VisuAlgo Hash Table](https://visualgo.net/en/hashtable)                                                                           |
| maps-and-sets    | [Open Data Structures, ch. 5](https://opendatastructures.org/ods-java/5_Hash_Tables.html) · [Tech Interview Handbook hash table](https://www.techinterviewhandbook.org/algorithms/hash-table/)                                |
| frequency-patterns | [Tech Interview Handbook hash table](https://www.techinterviewhandbook.org/algorithms/hash-table/) · [VisuAlgo Hash Table](https://visualgo.net/en/hashtable)                                                               |
| basics           | [Open Data Structures, ch. 3](https://opendatastructures.org/ods-java/3_Linked_Lists.html) · [VisuAlgo Linked List](https://visualgo.net/en/list)                                                                            |
| operations       | [Open Data Structures, ch. 3](https://opendatastructures.org/ods-java/3_Linked_Lists.html) · [Tech Interview Handbook linked list](https://www.techinterviewhandbook.org/algorithms/linked-list/)                            |
| cycle-detection  | [CP-Algorithms tortoise and hare](https://cp-algorithms.com/others/tortoise_and_hare.html) · [VisuAlgo Linked List](https://visualgo.net/en/list)                                                                             |
| merge-lists      | [GFG merge two sorted lists](https://www.geeksforgeeks.org/merge-two-sorted-linked-lists/) · [Tech Interview Handbook linked list](https://www.techinterviewhandbook.org/algorithms/linked-list/)                             |
| stack            | [Open Data Structures, ch. 2](https://opendatastructures.org/ods-java/2_Array_Based_Lists.html) · [Princeton 1.3 Stacks and Queues](https://algs4.cs.princeton.edu/13stacks/)                                                |
| queue            | [Open Data Structures, ch. 2](https://opendatastructures.org/ods-java/2_Array_Based_Lists.html) · [Princeton 1.3 Stacks and Queues](https://algs4.cs.princeton.edu/13stacks/)                                                |
| monotonic-stack  | [CP-Algorithms stack/queue modification](https://cp-algorithms.com/data_structures/stack_queue_modification.html) · [GFG monotonic stack](https://www.geeksforgeeks.org/introduction-to-monotonic-stack-2/)                    |
| lru-cache        | [GFG LRU cache](https://www.geeksforgeeks.org/lru-cache-implementation/) · [LeetCode 146](https://leetcode.com/problems/lru-cache/) (browser only)                                                                            |

### 4.4 Trees, heaps, recursion and greedy

| Lesson              | Sources                                                                                                                                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| representation      | [Open Data Structures, ch. 6](https://opendatastructures.org/ods-java/6_Binary_Trees.html) · [Princeton 3.2 BST](https://algs4.cs.princeton.edu/32bst/)                                                                            |
| traversals          | [VisuAlgo BST](https://visualgo.net/en/bst) · [Princeton 3.2 BST](https://algs4.cs.princeton.edu/32bst/)                                                                                                                           |
| height-and-diameter | [Princeton 3.2 BST](https://algs4.cs.princeton.edu/32bst/) · [GFG diameter](https://www.geeksforgeeks.org/diameter-of-a-binary-tree/)                                                                                              |
| bst-property        | [VisuAlgo BST](https://visualgo.net/en/bst) · [Open Data Structures, ch. 6](https://opendatastructures.org/ods-java/6_Binary_Trees.html)                                                                                           |
| operations          | [Open Data Structures, ch. 6](https://opendatastructures.org/ods-java/6_Binary_Trees.html) · [Princeton 3.2 BST](https://algs4.cs.princeton.edu/32bst/)                                                                             |
| bst-problems        | [GFG kth smallest in BST](https://www.geeksforgeeks.org/kth-largest-element-in-bst-when-modification-to-bst-is-not-allowed/) · [VisuAlgo BST](https://visualgo.net/en/bst)                                                         |
| heap-basics         | [VisuAlgo Heap](https://visualgo.net/en/heap) · [Open Data Structures, ch. 10](https://opendatastructures.org/ods-java/10_Heaps.html)                                                                                              |
| heap-operations     | [Open Data Structures, ch. 10](https://opendatastructures.org/ods-java/10_Heaps.html) · [Princeton 2.4 Priority Queues](https://algs4.cs.princeton.edu/24pq/)                                                                       |
| top-k               | [GFG k most frequent](https://www.geeksforgeeks.org/find-k-most-frequent-in-linear-time/) · [VisuAlgo Heap](https://visualgo.net/en/heap)                                                                                          |
| recursion-patterns  | [Tech Interview Handbook recursion](https://www.techinterviewhandbook.org/algorithms/recursion/) · [VisuAlgo Recursion](https://visualgo.net/en/recursion)                                                                          |
| subsets-and-permutations | [CP-Algorithms generating combinations](https://cp-algorithms.com/combinatorics/generating_combinations.html) · [GFG subsets](https://www.geeksforgeeks.org/backtracking-to-find-all-subsets/)                                  |
| backtracking        | [CP-Algorithms generating combinations](https://cp-algorithms.com/combinatorics/generating_combinations.html) · [GFG N-Queens](https://www.geeksforgeeks.org/n-queen-problem-backtracking-3/)                                       |
| greedy-basics       | [GFG greedy algorithms](https://www.geeksforgeeks.org/greedy-algorithms/) · [CP-Algorithms scheduling](https://cp-algorithms.com/schedules/schedule_one_machine.html)                                                               |
| interval-scheduling | [GFG activity selection](https://www.geeksforgeeks.org/activity-selection-problem-greedy-algo-1/) · [CP-Algorithms scheduling](https://cp-algorithms.com/schedules/schedule_one_machine.html)                                       |
| classic-greedy      | [GFG Huffman coding](https://www.geeksforgeeks.org/huffman-coding-greedy-algo-3/) · [GFG greedy algorithms](https://www.geeksforgeeks.org/greedy-algorithms/)                                                                       |

### 4.5 Graphs, DP, tries and advanced

| Lesson             | Sources                                                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| representation (graphs) | [VisuAlgo Graph DS](https://visualgo.net/en/graphds) · [Princeton 4.1 Undirected Graphs](https://algs4.cs.princeton.edu/41graph/)                                                                                            |
| traversals         | [VisuAlgo DFS/BFS](https://visualgo.net/en/dfsbfs) · [CP-Algorithms DFS](https://cp-algorithms.com/graph/depth-first-search.html)                                                                                            |
| shortest-paths     | [VisuAlgo SSSP](https://visualgo.net/en/sssp) · [CP-Algorithms Dijkstra](https://cp-algorithms.com/graph/dijkstra.html)                                                                                                      |
| mst-and-union-find | [VisuAlgo MST](https://visualgo.net/en/mst) · [CP-Algorithms Kruskal](https://cp-algorithms.com/graph/mst_kruskal.html) · [CP-Algorithms DSU](https://cp-algorithms.com/data_structures/disjoint_set_union.html)             |
| dp-basics          | [CP-Algorithms intro to DP](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html) · [Tech Interview Handbook DP](https://www.techinterviewhandbook.org/algorithms/dynamic-programming/)                            |
| one-d-dp           | [Tech Interview Handbook DP](https://www.techinterviewhandbook.org/algorithms/dynamic-programming/) · [CP-Algorithms intro to DP](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html)                             |
| two-d-dp           | [CP-Algorithms knapsack](https://cp-algorithms.com/dynamic_programming/knapsack.html) · [Tech Interview Handbook DP](https://www.techinterviewhandbook.org/algorithms/dynamic-programming/)                                   |
| knapsack           | [CP-Algorithms knapsack](https://cp-algorithms.com/dynamic_programming/knapsack.html) · [GFG 0/1 knapsack](https://www.geeksforgeeks.org/0-1-knapsack-problem-dp-10/)                                                        |
| trie-basics        | [Princeton 5.2 Tries](https://algs4.cs.princeton.edu/52trie/) · [Tech Interview Handbook trie](https://www.techinterviewhandbook.org/algorithms/trie/)                                                                       |
| trie-problems      | [Princeton 5.2 Tries](https://algs4.cs.princeton.edu/52trie/) · [LeetCode 212](https://leetcode.com/problems/word-search-ii/) (browser only)                                                                                 |
| bit-manipulation   | [CP-Algorithms bit manipulation](https://cp-algorithms.com/algebra/bit-manipulation.html) · [GFG bit tricks](https://www.geeksforgeeks.org/bit-tricks-competitive-programming/)                                              |
| segment-tree       | [CP-Algorithms segment tree](https://cp-algorithms.com/data_structures/segment_tree.html) · [CP-Algorithms Fenwick](https://cp-algorithms.com/data_structures/fenwick.html)                                                  |
| string-algorithms  | [CP-Algorithms prefix function](https://cp-algorithms.com/string/prefix-function.html) · [CP-Algorithms string hashing](https://cp-algorithms.com/string/string-hashing.html)                                                |

### 4.6 Dead links to repair first (6 refs, 4 URLs)

| Where                                   | Dead URL                                        | Replace with                                                    |
| --------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------- |
| `tries/trie-basics`                     | `https://visualgo.net/en/trie`                  | `https://algs4.cs.princeton.edu/52trie/`                        |
| `advanced-topics/string-algorithms`     | `https://cp-algorithms.com/string/kmp.html`     | `https://cp-algorithms.com/string/prefix-function.html`         |
| `dynamic-programming/one-d-dp`          | `https://takeuforward.org/dynamic-programming/` | `https://www.techinterviewhandbook.org/algorithms/dynamic-programming/` |
| `dynamic-programming/two-d-dp`          | `https://takeuforward.org/dynamic-programming/` | `https://cp-algorithms.com/dynamic_programming/knapsack.html`   |
| `dynamic-programming/knapsack`          | `https://takeuforward.org/dynamic-programming/` | `https://www.geeksforgeeks.org/0-1-knapsack-problem-dp-10/`     |
| `advanced-topics/bit-manipulation`      | `https://takeuforward.org/bit-manipulation/`    | `https://cp-algorithms.com/algebra/bit-manipulation.html`       |

Repairing these before the pilot means the module stops shipping known-dead
links while the deeper rewrite is still in progress.

---

## 5. Slices

Each slice is one reviewable hand-off. Do not start the next slice until the
user has tested and committed the previous one.

### Slice 0 — pilot (3 lessons + gate + dead links)

1. Move the word-count helpers; add the ledger, rules, tests and checker
   summary.
2. Repair the six dead source refs in §4.6.
3. Rewrite the three `foundations` lessons to the §2 shape, add their ledger
   keys, and verify each source by opening it.

**Why foundations first:** it is the smallest module (3 lessons), it is the
first thing a learner reads, and it contains the two ideas every later lesson
assumes (cost and recursion). If the format is wrong, three lessons are wrong,
not fifty-nine.

**Acceptance:** every foundations lesson ≥ 650 words (target ~900), ≥ 2
specific sources, ≥ 3 explanatory sections, 4-point recap; `npm test` green;
`check:dsa` prints `3 of 59 deepened`; the gate mutation goes red; rendered
lesson page shows 4–5 min read and a 6–7 entry contents rail; no horizontal
overflow at 375 px; page bytes recorded before/after.

### Slice 1 — Part 0/1 basics (9 lessons)

`complexity-and-maths` (3), `arrays-and-strings` (3), `searching` (3).

### Slice 2 — sorting and hashing (8 lessons)

`sorting` (4), `hashing` (4).

### Slice 3 — linear structures (8 lessons)

`linked-lists` (4), `stacks-and-queues` (4).

### Slice 4 — trees and heaps (9 lessons)

`binary-trees` (3), `binary-search-trees` (3), `heaps` (3).

### Slice 5 — patterns (6 lessons)

`two-pointers-and-sliding-window` (3),
`recursion-and-backtracking` (3).

### Slice 6 — greedy and graphs (7 lessons)

`greedy` (3), `graphs` (4).

### Slice 7 — DP, tries, advanced (9 lessons)

`dynamic-programming` (4), `tries` (2), `advanced-topics` (3).

After slice 7: delete the ledger and make the floor unconditional, update
`.agent/feature-tracker.md` row 7.1 with the measured totals, and update
`diagrams/28-dsa-module.md` only if the content shape changed the render path
(it should not).

**Total:** 59 lessons, target ~53,000 prose words (from 3,639). That is why
this is sliced.

---

## 6. Verification per slice

Run from the repo root:

```bash
npx tsc --noEmit
npm test
npm run build
npm run check:dsa
npm run format:check
```

Then:

- **Sources:** `curl -sL -o /dev/null -w '%{http_code}' -A 'Mozilla/5.0' <url>`
  for every URL added in the slice. Record any non-200 in the slice log. A 403
  from LeetCode is bot blocking, not a dead page; say so if it appears.
- **Rendered page:** open one rewritten lesson at 375 px and 1280 px. Check the
  contents rail has one entry per section, the read time is plausible, the
  sources block shows every link, and nothing overflows horizontally.
- **Mutation:** once per slice, break one converted lesson below the floor and
  confirm `npm test` fails with `lesson-depth`; restore byte-identically
  (`sha256sum` before/after).
- **Record in this plan:** words per lesson, page bytes before/after, the
  verification command output, and any deviation. Follow the §7.x record style
  in plan 17.

---

## 7. Risks and non-goals

### Risks

- **A word floor is not a quality gate.** 900 padded words pass. The slice
  review must ask the six questions in §1.3, not just count. The comment beside
  `DEPTH_FLOOR` says this.
- **Content volume.** ~53,000 words is a large diff even sliced. If a slice is
  too large to review, split it at the module boundary.
- **Page weight.** Prose grows the prerendered HTML. Measure after the pilot;
  if a lesson page grows past ~60 KB, check whether the section bodies are
  being duplicated into a client boundary (the system-design module hit this).
- **Source drift.** Links rot. The pool is verified at authoring time, not
  forever. A future network-dependent CI check is deliberately not added: it
  would be flaky and slow. Re-verify when a slice touches a module.
- **LeetCode 403.** Do not "fix" a working LeetCode link because `curl` says
  403. Check in a browser.

### Non-goals

- No schema change, no new dependency, no route change.
- No visual-player or code-runner change unless a rewritten lesson exposes a
  real bug (record it; fix separately).
- No UI redesign. The current lesson surface already renders `concept`,
  `compare`, `sources` and `recap`; longer prose is the change.
- No video sections in this pass.
- No new exercises/problems. The `your_turn` prompt stays a prompt; the code
  section's tests may be widened to cover the failure modes the lesson names.
- No rewriting of module `story`, `interviewByte` or task briefs unless they
  contradict the deeper lesson. If they do, fix the contradiction and record
  it.

---

## 8. Open questions (answer before slice 0 if they matter)

1. **Depth:** is ~900 words per lesson the right target, or do you want
   shorter (600) / longer (1,200)?
2. **Sources:** 2–3 per lesson, or exactly 2 to keep the block compact?
3. **Videos:** leave them out of this pass (recommended), or add one verified
   video per module?

If there is no preference, the plan proceeds with 650/900, 2–3 sources, and no
videos.

**Answered 2026-11-26:** proceed with 650/900, 2–3 sources, no videos.

---

## 9. Slice log

### Slice 0 — gate, dead links, foundations (2026-11-26)

**Status:** implemented, verified, uncommitted. Awaiting manual test.

#### 9.1 Gate

- `countWords`, `sectionProse` and `lessonWordCount` moved from
  `lib/dsa/view-model.ts` to `lib/dsa/content-rules.ts`; the view model, the
  lesson page and `tests/dsa-judge.test.ts` now import one definition.
- `DEPTH_FLOOR = 650`, `DEPTH_TARGET = 900`, `DEEPENED_LESSONS` (3 keys) and
  `inspectDepthLedger` added. `inspectModuleContent` takes an optional ledger
  so fixtures can pass their own set.
- New findings: `lesson-depth`, `lesson-sources-thin`,
  `lesson-theory-thin`, `recap-thin` (all `fail`), `module-not-deepened`
  (one `warn` per module), `depth-ledger-stale` (fail).
- `scripts/check-dsa.ts` runs the ledger check and prints
  `depth: 3 of 59 lessons deepened (floor 650, target 900)`.
- `tests/dsa-content.test.ts` grew from 4 to 10 cases: floor failure, one
  source, a passing deep fixture, an unconverted lesson warning, a stale key,
  and every real ledger key resolving.

#### 9.2 Lessons

| Lesson             | Words | Sources | Sections | Before bytes | After bytes |
| ------------------ | ----: | ------: | -------: | -----------: | ----------: |
| `what-is-dsa`      |   839 |       2 |        7 |       48,866 |      61,456 |
| `measuring-cost`   |   802 |       2 |        7 |       52,283 |      67,862 |
| `recursion-basics` |   780 |       2 |        7 |       52,481 |      66,945 |

Each follows the §2 shape: concrete problem → trace/mechanism → invariant and
termination → derived cost → failure modes → code with widened tests →
retrieval → 4-point recap. `recursion-basics` gained one extra paragraph on
lists after the first count, which is why it is 780 rather than 700.

Sources added (all curl 200 on 2026-11-26):

- `what-is-dsa`: Open Data Structures ch. 1; Tech Interview Handbook study
  cheatsheet.
- `measuring-cost`: Princeton §1.4 Analysis of Algorithms; Big-O Cheat Sheet.
- `recursion-basics`: VisuAlgo Recursion; Tech Interview Handbook recursion.

#### 9.3 Dead links repaired (6 refs, 4 URLs)

| File                        | Was                                             | Now                                                     |
| --------------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| `tries.ts`                  | `visualgo.net/en/trie`                          | `algs4.cs.princeton.edu/52trie/`                        |
| `advanced-topics.ts`        | `takeuforward.org/bit-manipulation/`            | `cp-algorithms.com/algebra/bit-manipulation.html`       |
| `advanced-topics.ts`        | `cp-algorithms.com/string/kmp.html`             | `cp-algorithms.com/string/prefix-function.html`         |
| `dynamic-programming.ts` ×3 | `takeuforward.org/dynamic-programming/`         | Tech Interview Handbook DP / CP-Algorithms knapsack / GFG 0/1 knapsack |

#### 9.4 Verification

- `npx tsc --noEmit` clean.
- `npm test`: **754 pass, 0 fail** (748 before this slice).
- `npm run build`: compiled; the three foundations lesson routes prerender.
- `npm run check:dsa`: all checks passed for 18 modules, **17 warnings**
  (one per unconverted module), `depth: 3 of 59 lessons deepened`.
- `npm run format:check`: green.
- **Mutation:** `DEPTH_FLOOR` 650 → 1000 produced 3 `lesson-depth` failures,
  then `content-rules.ts` was restored byte-identically
  (sha256 `23747b76…a3a2558` before and after).
- **Rendered pages** (dark, headless Chrome):
  - 375, 1000, 1280, 1600 px: `scrollWidth === clientWidth`, no horizontal
    overflow.
  - 1600 px: three columns; on-page rail has **7 entries**, every anchor
    resolves; prose measure 661 px at 17/29.75 px; read time **4 min**.
  - Sources block renders both links with their domains; recap renders 4
    points; mobile contents disclosure lists 3 lessons.

#### 9.5 Deviations and observations

1. **Light mode is unreadable, and it is pre-existing.** Headless Chrome
   defaults to `prefers-color-scheme: light`, which flips `next-themes` to
   `html.light`; the `.cp-scope` light tokens then paint near-black text over
   `AppShell`'s hardcoded `bg-[#05060a]`. The effect is app-wide, not caused
   by this slice, and choosing between forcing dark and using `bg-background`
   is a separate decision. Verification above was run with
   `prefers-color-scheme: dark`. Manual test should use dark mode until that
   bug is decided.
2. The floating help button overlaps the mobile "Next lesson" card at 375 px.
   Pre-existing; not touched here.
3. Every deep lesson uses exactly 2 sources rather than 2–3. The block stays
   one line per source on desktop; a third link is added only when it says
   something the other two do not.

### Slice 1 — Part 0/1 basics (2026-11-27)

**Status:** implemented, verified, uncommitted. Awaiting manual test.

#### 9.6 Lessons

| Lesson | Words before | Words after | Sources | Sections | Before bytes | After bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `counting-ops` | 62 | 959 | 2 | 8 | 50,138 | 69,069 |
| `recurrences` | 64 | 986 | 2 | 8 | 46,036 | 70,242 |
| `number-basics` | 62 | 937 | 3 | 8 | 50,064 | 70,148 |
| `array-basics` | 85 | 877 | 2 | 8 | 50,892 | 67,579 |
| `two-pointers` | 62 | 861 | 2 | 9 | 58,516 | 76,194 |
| `prefix-sums` | 48 | 899 | 2 | 8 | 50,766 | 68,338 |
| `linear-search` | 48 | 847 | 2 | 8 | 49,261 | 65,625 |
| `binary-search` | 54 | 876 | 2 | 9 | 59,472 | 78,187 |
| `search-on-answer` | 56 | 936 | 2 | 8 | 50,172 | 69,304 |

**541 → 8,178 prose words** across the nine lessons (average 909). Every
lesson has 5 explanatory sections (scenario + concept/compare), a 4-point
recap, and a worked trace:

- `counting-ops` counts a triangular loop and a halving loop, derives
  `n(n+1)/2` and `⌈log₂ n⌉`, then covers worst/average/amortised cost and the
  hidden loops in `includes`, `slice`, `splice` and string concatenation.
- `recurrences` reads four recurrences off code, expands merge sort's
  recursion tree, states the Master theorem with its regularity condition,
  and shows why `T(n − 1)` and `T(n/3) + T(2n/3)` are outside its shape.
- `number-basics` proves the gcd identity from common divisors, traces Euclid
  on 48/18, marks the sieve from `p²`, and derives binary exponentiation from
  the binary digits of the exponent.
- `array-basics` derives `base + i·size`, prices the shifting insert/delete,
  explains amortised append and UTF-16 string indexing, and states the
  in-place reversal invariant.
- `two-pointers` states the discard invariant, traces the target-9 and
  target-100 cases, and contrasts the sorted `O(1)`-space scan with a hash
  map's `O(n)` space.
- `prefix-sums` defines the leading zero, derives `prefix[r + 1] − prefix[l]`,
  prices build-once/query-many, and limits the technique to invertible
  operations on static data.
- `linear-search` proves the scan invariant, separates best/worst/average,
  and prices the break-even against building a hash set once.
- `binary-search` traces a hit and a miss, proves the `[lo, hi]` invariant,
  derives `⌊log₂ n⌋ + 1`, and breaks the loop in five classic ways.
- `search-on-answer` turns Koko into a monotone predicate, traces the
  boundary search, proves the answer stays in `[lo, hi]`, and separates
  minimum from maximum templates.

Sources: **19 refs, 14 distinct URLs**, all `curl` 200 on 2026-11-27 —
Princeton 1.4 and MIT 6.006 (counting), Cornell CS 3110 and VisuAlgo
(recurrences), three CP-Algorithms pages (number theory), Open Data
Structures ch. 2 (arrays, linear search), Tech Interview Handbook (arrays,
two pointers, prefix sums), and GFG pages for two pointers, prefix sums,
linear search and binary search.

#### 9.7 Verification

- `npx tsc --noEmit`: clean.
- `npm test`: **754 pass, 0 fail** (same total as slice 0 — no new rule cases;
  the judge executes the widened authored tests, including the new
  `powMod(-2, 3, 5)` case).
- `npm run build`: compiled; all nine lesson routes prerender.
- `npm run check:dsa`: all checks passed for 18 modules, **14 warnings**
  (17 → 14), `depth: 12 of 59 lessons deepened (floor 650, target 900)`.
- `npm run format:check`: green.
- **Mutation:** `DEPTH_FLOOR` 650 → 1000 produced 12 `lesson-depth` failures
  across 3 test cases, naming every converted lesson; `content-rules.ts` was
  restored byte-identically (sha256 `e7b3f265…ce71f0`).
- **Rendered page** (`binary-search`, dark, headless Chrome):
  - 375 / 1280 / 1600 px: `scrollWidth === clientWidth`, zero horizontal
    overflow.
  - 1600 px: rail visible, **9 entries**, every anchor resolves; prose 661 px.
  - 1280 px: rail and mobile disclosure both hidden, prose 661 px.
  - 375 px: mobile disclosure visible and lists 3 lessons, prose 337 px.
  - Read time 4 min; both sources render with their domains.
- **Page bytes:** +17.7–24.2 KB per lesson (10–19× the prose), measured by
  building HEAD's three module files first, then the slice tree.

#### 9.8 Deviations and observations

1. **Cornell CS 3110 replaces MIT 6.042** for `recurrences`. The 6.042 course
   page is a general index; the Cornell lecture is specifically recursion
   trees and the Master method, which is what the lesson teaches.
2. **A content audit before hand-off fixed four errors the gate cannot see.**
   - `⌊log₂ n⌋ + 1` was off by one on exact powers of two and contradicted the
     lesson's own trace; it is now `⌈log₂ n⌉`.
   - Naive Fibonacci was described as having `2ⁿ` nodes; the call count is
     `Θ(φⁿ)` (bounded by `2ⁿ`).
   - The two-pointer proof for target 100 claimed five comparisons; four
     discards are four comparisons.
   - `powMod` returned a negative remainder for a negative base. The solution
     now normalises into `[0, m)`, and `powMod(-2, 3, 5) = 2` is an authored
     test.
   The audit also completed the maximum-feasible template (upper midpoint;
   `lo = mid` with a floor midpoint loops when `hi = lo + 1`), stated Koko's
   `h ≥ piles.length` guarantee behind the upper bound, and added the
   off-by-one warnings for `prefix[r + 1] − prefix[l]` and `left < right`.
3. **No gate change.** Slice 1 only adds nine ledger keys; the floor, rules
   and warning shape are slice 0's.
4. **No videos this pass**, per decision 5. `two-pointers` and `binary-search`
   keep their existing visual players.
5. The nine lessons are 847–986 words. `linear-search` (847) is just under
   the 850 working aim and `prefix-sums` (899) just under the 900 target;
   both are above the floor and complete on content, so neither was padded.

### Slice 2 — sorting and hashing (2026-11-28)

**Status:** implemented, verified, uncommitted. Awaiting manual test.

#### 9.9 Lessons

| Lesson                 | Words before | Words after | Sources | Sections | Before bytes | After bytes |
| ---------------------- | -----------: | ----------: | ------: | -------: | -----------: | ----------: |
| `elementary-sorts`     |          133 |       1,087 |       2 |        8 |       60,430 |      71,460 |
| `merge-sort`           |           60 |         912 |       2 |        8 |       50,940 |      68,595 |
| `quick-sort`           |           59 |         919 |       2 |        8 |       50,908 |      69,191 |
| `linear-sorts`         |           75 |         880 |       2 |        8 |       51,654 |      67,879 |
| `hash-functions`       |           49 |       1,023 |       2 |        8 |       49,875 |      69,471 |
| `collisions`           |           65 |         865 |       2 |        8 |       45,742 |      67,810 |
| `maps-and-sets`        |           52 |         989 |       2 |        9 |       50,273 |      71,576 |
| `frequency-patterns`   |           42 |         863 |       2 |        8 |       50,601 |      68,637 |

**535 → 7,538 prose words** across the eight lessons (average 942). Every
lesson has at least 5 prose sections, a 4-point recap, and a worked trace:

- `elementary-sorts` traces insertion, selection and bubble sort on the same
  array, derives comparisons as `(n − 1) + inversions`, and separates
  selection's `n − 1` swaps from its fixed `n(n − 1)/2` comparisons.
- `merge-sort` expands `T(n) = 2T(n/2) + Θ(n)` as a tree with `n` per level,
  states the merge invariant, and shows that `<=` versus `<` is the whole
  stability argument.
- `quick-sort` traces Lomuto on `[5, 2, 4, 6, 1, 3]`, derives the balanced and
  unbalanced recurrences, and prices the all-equal case at `Θ(n²)`.
- `linear-sorts` traces counting sort on `[4, 2, 2, 8, 3, 3, 1]` and LSD radix
  on `[13, 21, 32, 11]`, then derives the `Ω(n log n)` comparison bound they
  escape.
- `hash-functions` traces the polynomial hash on `"abc"` at `m = 10`, shows
  why a sum of codes merges anagrams, and derives the birthday bound
  `k ≈ 1.18√m` (about 77,000 keys for a 32-bit hash).
- `collisions` traces chaining at `m = 5` versus `m = 7` and linear probing
  at `m = 7`, then prices both with Knuth's probe formulas (1.5 / 2.5 probes
  at `α = 0.5`, 5.5 / 50.5 at `α = 0.9`).
- `maps-and-sets` separates `Map` from an object (key coercion, prototype
  leakage, iteration order), states SameValueZero, and traces two-sum to
  `[0, 1]` in two iterations.
- `frequency-patterns` traces Boyer–Moore on `[2, 2, 1, 1, 1, 2, 2]`, shows
  why the verification pass is mandatory, and demonstrates the ambiguous
  `join("")` count signature with `"aaaaaaaaaaab"` versus `"abbbbbbbbbbb"`.

Sources: **16 refs, 10 distinct URLs**, all `curl` 200 on 2026-11-28 —
Princeton 2.1, 2.2, 2.3 and 5.1, VisuAlgo sorting, Open Data Structures
ch. 11 and ch. 5, CP-Algorithms string hashing, VisuAlgo hash table, and the
Tech Interview Handbook hash-table chapter.

#### 9.10 Verification

- `npx tsc --noEmit`: clean.
- `npm test`: **754 pass, 0 fail**. The judge executed 58 authored cases
  (15 → 58), including the anagram-versus-sum hash pair, the
  `[2, "zero", "eight"]` collision case, and the two 12-character strings the
  count signature must keep apart.
- `npm run build`: compiled; all eight lesson routes prerender.
- `npm run check:dsa`: all checks passed for 18 modules, **12 warnings**
  (14 → 12), `depth: 20 of 59 lessons deepened (floor 650, target 900)`.
- `npm run format:check`: green.
- **Mutation:** `DEPTH_FLOOR` 650 → 1000 produced 18 `lesson-depth` failures
  across 3 test cases, naming every converted lesson below 1000 words;
  `content-rules.ts` was restored byte-identically
  (sha256 `4088b798…4dc0f0`).
- **Rendered page** (`elementary-sorts` and `maps-and-sets`, dark, headless
  Chrome):
  - 375 / 1280 / 1600 px: `scrollWidth === clientWidth`, zero horizontal
    overflow on both.
  - 1600 px: rail visible, 8 and 9 entries, every anchor resolves.
  - 1280 px: rail hidden, no mobile disclosure.
  - 375 px: mobile disclosure present, rail hidden.
  - Read time 5 min; both sources render on both pages.
- **Page bytes:** +11.0–22.1 KB per lesson, measured by building HEAD's
  three files first, then the slice tree. The two files were restored
  byte-identically (sha256 verified) and rebuilt; the second build reproduced
  every byte count exactly.

#### 9.11 Deviations and observations

1. **`elementary-sorts`'s scenario was wrong on first draft.** It said late
   events "land at the end" and then priced 200 of them as 200 shifts, but a
   late event appended at the end creates one inversion per element it should
   have preceded — up to `O(n)` each. Rewritten to "about 200 adjacent pairs
   are out of place", which makes the shift count and the inversion count
   agree.
2. **`collisions` gained a code section** (it had none). A chained map with
   `maxChain()` makes the clustering claim executable: keys `0` and `8` both
   hash to bucket 0 in an 8-bucket table, and the test asserts chain length 2.
3. **`maps-and-sets` gained a `compare` section** on Map versus sorted array
   and `WeakMap`/`WeakSet`. It was at 796 words after the first draft, above
   the floor but below target; the section adds a real trade-off rather than
   padding.
4. **Three lessons exceed the 900 target** (1,087, 1,023, 989). Each carries
   a derivation the others do not — the decision-tree bound, the birthday
   bound, and set algebra — so they were left long rather than trimmed into
   assertions.
5. **No gate change and no videos.** Slice 2 only adds eight ledger keys; the
   floor, rules and warning shape are slice 0's.

#### 9.12 Lessons

| Lesson           | Words before | Words after | Sources | Sections | Before bytes | After bytes |
| ---------------- | -----------: | ----------: | ------: | -------: | -----------: | ----------: |
| `basics`         |           58 |         878 |       2 |        8 |       56,638 |      67,803 |
| `operations`     |           42 |         873 |       2 |        8 |       50,818 |      70,358 |
| `cycle-detection`|           55 |         903 |       2 |        8 |       50,884 |      68,752 |
| `merge-lists`    |           46 |         905 |       2 |        8 |       51,289 |      70,613 |
| `stack`          |           42 |       1,046 |       2 |        9 |       56,612 |      77,909 |
| `queue`          |           43 |       1,107 |       2 |        9 |       57,044 |      78,494 |
| `monotonic-stack`|           62 |       1,216 |       2 |        8 |       50,775 |      73,353 |
| `lru-cache`      |           67 |       1,125 |       2 |        8 |       50,884 |      72,037 |

**415 → 8,053 prose words** across the eight lessons (average 1,007). Every
lesson has five explanatory sections, a worked trace, a 4-point recap and two
sources:

- `basics` prices the array/list trade in four dimensions — random access,
  splicing, cache locality and per-node memory — and names aliasing: two heads
  can share a tail, so a helper that "just reverses" a list mutates what the
  caller still holds.
- `operations` states the reverse invariant (reversed prefix, untouched
  suffix), traces the four assignments on `1 → 2 → 3`, and explains why
  swapping values instead of rewiring pointers breaks node identity even
  though it has the same asymptotic cost.
- `cycle-detection` traces Floyd to a meeting at node 5, proves the gap closes
  by one modulo `L`, derives `a = kL − b` for the entry node, and adds Brent's
  variant for the constant factor.
- `merge-lists` traces the dummy-head merge on `1 → 3 → 5` and `2 → 4 → 6`,
  bounds comparisons at `n + m − 1`, shows why the remainder attaches in
  `O(1)`, and names the missing `slow.next = null` cut that makes merge sort
  recurse forever.
- `stack` motivates the min stack with a pop that invalidates a single `min`
  variable, traces `[3, 1, 2]` through both stacks, and shows why duplicates
  require pushing on `<=`.
- `queue` prices `shift()` at ~5 × 10<sup>11</sup> moves for a million
  dequeues, traces a capacity-3 ring buffer through a wrap, and derives the
  two-stack queue's `3n` bound and its `O(n)` worst-case single dequeue.
- `monotonic-stack` traces the temperature problem to
  `[1, 1, 4, 2, 1, 1, 0, 0]`, accounts for the nested loop by "pushed once,
  popped once", and traces the histogram variant to an area of 10 with the
  `i − below − 1` width.
- `lru-cache` traces the capacity-2 eviction sequence, explains why the map
  stores `key → node` rather than `key → value`, and pins the `Map` trap:
  `set` on an existing key does not move it, so skipping delete-then-set
  silently implements FIFO.

Sources: **16 refs, 11 distinct URLs**, all `curl` 200 on 2026-11-29 — Open
Data Structures ch. 2 and ch. 3, Princeton 1.3, VisuAlgo linked list, Tech
Interview Handbook linked list, CP-Algorithms tortoise-and-hare and
stack/queue modification, GFG merge-two-sorted-lists, monotonic stack and LRU
cache, and Wikipedia's cache replacement policies.

#### 9.13 Verification

- `npx tsc --noEmit`: clean.
- `npm test`: **754 pass, 0 fail**. The judge now executes **222 authored
  cases** across the whole module, of which **52 are in this slice** (9 → 52:
  25 linked-list, 27 stacks-and-queues). No new test file was needed because
  `tests/dsa-judge.test.ts` iterates every content code section; the new
  fixtures are covered by construction.
- `npm run build`: compiled; all eight lesson routes prerender.
- `npm run check:dsa`: all checks passed for 18 modules, **10 warnings**
  (12 → 10), `depth: 28 of 59 lessons deepened (floor 650, target 900)`.
- `npm run format:check`: green after `prettier --write` on
  `stacks-and-queues.ts`.
- **Mutation:** `DEPTH_FLOOR` 650 → 1250 produced **31 `lesson-depth`
  findings across 7 failing tests**, naming all eight slice-3 lessons (plus
  three fixture lessons used by the rule tests); `content-rules.ts` was
  restored byte-identically (sha256 `9aaf41ca…610d59`).
- **Rendered pages** (dark media emulated, headless Chrome):
  - `queue` at 375 / 1280 / 1600 px: `scrollWidth === innerWidth`, zero
    horizontal overflow; 9 TOC entries, every anchor resolves; both sources
    render; 6 min read.
  - `monotonic-stack` at 375 px: 8 entries, no broken anchors, no overflow —
    the `<sup>` arithmetic and long traces wrap correctly.
  - `linked-lists/basics` at 375 px: 8 entries, no broken anchors, no
    overflow.
  - Light mode remains unreadable app-wide for the known `next-themes`
    reason; the check emulates dark, which is the supported surface.
- **Page bytes:** measured by stashing the three changed files, building
  HEAD's content, then restoring and rebuilding. The rebuild reproduced seven
  of the eight after-byte counts exactly; `cycle-detection` then grew a
  further 254 bytes when a final review corrected the Brent's-algorithm
  paragraph (883 → 903 words). Growth is **+11.2–22.6 KB** per lesson.

#### 9.14 Deviations and observations

1. **`lru-cache` uses Wikipedia instead of LeetCode 146.** Plan §4.3 listed
   LeetCode as browser-only, and it still returns 403 to `curl`. Rather than
   ship an unverifiable second source, the lesson cites GFG's implementation
   walkthrough plus Wikipedia's cache-replacement survey, which is also the
   source for the scan-resistance and LRU-versus-LFU discussion. Both return
   200.
2. **`monotonic-stack` (1,216) and `lru-cache` (1,125) exceed the 900
   target.** The extra words are the amortised accounting plus the histogram
   width derivation, and the `Map` ordering trap plus scan resistance. Each
   was kept rather than trimmed into an assertion the learner cannot check.
3. **The linked-list lessons were 708–817 words after the first draft** —
   above the floor, below target. They gained the aliasing paragraph, the
   reverse-in-groups note, Brent's algorithm, the `n + m − 1` comparison
   bound, the merge-sort cut and the stability example. No paragraph was
   added merely to raise the count.
4. **Backticks inside a code template literal are a build error.** Two
   comments in `linked-lists.ts` said ``after `node` ``; the backticks closed
   the surrounding template string and esbuild failed with
   `Expected "}" but found "node"` while `tsc` was not reached. Code sections
   are template literals, so comments inside them must not use backticks.
   Worth remembering for every remaining slice.
5. **No gate change and no videos.** Slice 3 only adds eight ledger keys; the
   floor, rules and warning shape are slice 0's.

#### 9.15 Lessons

| Lesson                | Words before | Words after | Sources | Sections | Before bytes | After bytes |
| --------------------- | -----------: | ----------: | ------: | -------: | -----------: | ----------: |
| `representation`      |           59 |       1,089 |       2 |        8 |       49,967 |      69,434 |
| `traversals`          |           60 |       1,002 |       2 |        9 |       58,651 |      78,893 |
| `height-and-diameter` |           65 |       1,000 |       2 |        8 |       51,396 |      69,978 |
| `bst-property`        |           56 |       1,064 |       2 |        8 |       49,886 |      70,788 |
| `operations`          |           50 |         969 |       2 |        8 |       50,145 |      71,129 |
| `bst-problems`        |           36 |       1,009 |       2 |        8 |       49,541 |      70,881 |
| `heap-basics`         |           50 |       1,169 |       2 |        8 |       50,203 |      71,150 |
| `heap-operations`     |           53 |       1,157 |       2 |        8 |       49,994 |      71,027 |
| `top-k`               |           60 |       1,215 |       2 |        8 |       49,755 |      73,573 |

**489 → 9,674 prose words** across the nine lessons (average 1,075). Every
lesson has five explanatory sections, a worked trace, a 4-point recap and two
sources:

- `representation` separates the recursive definition from the storage
  choice, traces depth versus height on `4(2(1, 3), 6(5, 7))`, and derives
  `⌈log₂(n + 1)⌉ − 1` as the minimum height. The array encoding is traced
  index by index, and the `2^1,000,000` slot blow-up for a skewed tree is
  stated as the reason pointers exist.
- `traversals` derives each order from "when is the parent handled", traces
  all three on the seven-node tree, proves in-order sorts a BST by induction,
  and prices Morris (`O(1)` space, mutates the tree) against the recursive and
  explicit-stack forms. Reconstruction is used as the comprehension check:
  pre+in is unique, pre+post is not.
- `height-and-diameter` derives the one-pass invariant (`lh + rh` at every
  node, return `1 + max`), traces it on `1(2(4, 5), 3)` to a diameter of 3, and
  measures the naive version at `O(n²)` on a skewed tree. The four failure
  modes are named: stale `best`, convention mismatch, stack depth, single-node
  diameter.
- `bst-property` opens with the `10(5(null, 12), 15)` counterexample that
  defeats a child-only check, traces range propagation through
  `8(3(1, 6), 10(null, 14))`, and proves the range and in-order validators
  equivalent in both directions. The sentinel-collision bug is pinned by a
  `2147483647` fixture.
- `operations` traces search and insert on
  `8(3(1, 6(4, 7)), 10(null, 14))`, then delete through all three shapes,
  including the root. The successor proof is derived: the minimum of a subtree
  has no left child, so the second deletion is always the easy case.
- `bst-problems` prices kth smallest at `O(h + k)` by stopping after `k`
  pops, traces `k = 3` to the value 3 in five visits, proves BST LCA by the
  first split, and derives range pruning `O(h + m)`. The hash-map comparison
  states the trade explicitly.
- `heap-basics` distinguishes the heap invariant from a BST ordering, traces
  sift-up inserting 0 into a seven-element heap, and derives the height
  `⌊log₂ n⌋` from completeness. The limitation list — no search, no ordered
  iteration, no cheap second smallest — is stated as the price.
- `heap-operations` traces sift-down and build-heap on `[4, 10, 3, 5, 1]`,
  then derives `O(n)` by summing `h/2^h` over the height distribution. Heap
  sort's `O(1)` space is weighed against its instability and cache behaviour,
  with introsort named as the practical compromise.
- `top-k` traces the bounded min-heap on `[3, 2, 1, 5, 6, 4]` with `k = 2`,
  explains why the heap is inverted, prices `O(n log k)` against sorting and
  quickselect, and traces the two-heap median through `[5, 15, 1, 3]` to 4.

Sources: **18 refs, 9 distinct URLs**, all `curl` 200 on 2026-11-29 — Open
Data Structures ch. 6 and ch. 10, Princeton 3.2 and 2.4, VisuAlgo BST and
heap, and three GeeksforGeeks pages (diameter, kth largest in a BST, k most
frequent).

#### 9.16 Verification

- `npx tsc --noEmit`: clean.
- `npm test`: **754 pass, 0 fail**. Judge cases **222 → 289**; these three
  modules hold **79 authored cases** (25 / 26 / 28).
- `npm run build`: compiled; all nine lesson routes prerender.
- `npm run check:dsa`: all checks passed, **7 warnings** (10 → 7),
  `depth: 37 of 59 lessons deepened`.
- `npm run format:check`: green after `prettier --write` on the three modules.
- **Mutation:** `DEPTH_FLOOR` 650 → 1250 produced **40 `lesson-depth` findings
  across 7 failing tests**, naming all nine slice-4 lessons; `content-rules.ts`
  restored byte-identically (sha256 `62b8a8f9…fee928`).
- **Rendered pages** (dark media emulated, headless Chrome):
  - `top-k` at 375 / 1600 px: `scrollWidth === innerWidth`; 8 TOC entries, all
    anchors resolve; 2 sources; 1,096 rendered prose words across 5 blocks.
  - `traversals` at 375 / 1600: 9 entries, no broken anchors, 919 words.
  - `heap-operations` and `bst-problems` at 375: 8 entries each, no overflow.
- **Page bytes:** measured by stashing the four changed files, building HEAD's
  content, restoring and rebuilding. Growth is **+18.6–23.8 KB** per lesson.

#### 9.17 Deviations and observations

1. **Two judge fixtures were unsatisfiable as first written.** `.join(",")`
   returns a string, and the probe serialises with `JSON.stringify`, so
   `expected: "1,2,3"` normalises to the bare token `1,2,3` while the actual
   value arrives as `"1,2,3"`. Returning the array instead (`[1,2,3]`) keeps
   both sides in one notation. This is the same class as the slice-0 bug the
   judge was built to fix: `String()` is not a value notation.
2. **The top-k solution first used `Array.sort` inside a lesson about heaps.**
   That contradicted the lesson's own `O(log n)` claim, and a negated max-heap
   plus `pop()` silently extracted the wrong end. Replaced with a comparator
   `Heap` class used by both `kthLargest` and `MedianFinder`, which is the
   structure the prose describes.
3. **`heap-operations` needed a second sift function.** Heap sort needs a
   max-heap while build-heap is taught as a min-heap, so the solution defines
   `siftDownMax` alongside `siftDown` rather than negating values. Negation is
   named in the lesson as the bug that only works for numbers.
4. **The render harness was measuring one paragraph, not the page.** It
   counted `document.querySelector(".cp-prose")` and searched `.cp-prose h2`,
   which reported 127 words and zero headings. Fixed to sum every `.cp-prose`
   block and to include VisuAlgo in the source-label filter; the corrected
   numbers are the ones recorded above. The lesson pages were correct
   throughout — the instrument was not.
5. **No gate change and no videos.** Slice 4 only adds nine ledger keys.

#### 9.18 Lessons (slice 5, 6 lessons, 338 → 7,284 words)

| Lesson | Words | Explanatory sections | Sources |
|--------|------:|---------------------:|--------:|
| `two-pointers` | 1,279 | 5 | 2 |
| `sliding-window` | 1,239 | 5 | 2 |
| `advanced-windows` | 1,301 | 5 | 2 |
| `recursion-patterns` | 1,143 | 5 | 2 |
| `subsets-and-permutations` | 1,129 | 5 | 2 |
| `backtracking` | 1,193 | 5 | 2 |

The two modules were the thinnest in the course after foundations: 206 and
132 words across three lessons each. Every lesson now follows the shared
shape — scenario, mechanism with a worked trace, invariant or termination
argument, derived cost including the output size, failure modes, runnable
code with widened tests, retrieval prompt, four-point recap. 12 source refs
across 11 distinct URLs, all verified 200 on 2026-11-30.

#### 9.19 Verification

- `npx tsc --noEmit`: clean.
- `npm test`: **754 pass, 0 fail**. Judge cases **289 → 344**; these two
  modules hold **67 authored cases** (36 / 31), up from 12.
- `npm run build`: exit 0; 84 config→route entries checked, all six lesson
  routes prerender.
- `npm run check:dsa`: all checks passed, **5 warnings** (7 → 5, only the
  four unconverted outlines remain), `depth: 43 of 59 lessons deepened`.
- `npm run format:check`: green after `prettier --write` on the two modules.
- **Mutation:** `DEPTH_FLOOR` 650 → 1350 produced **46 `lesson-depth` findings
  across 7 failing tests**, naming all six slice-5 lessons; `content-rules.ts`
  restored byte-identically (sha256 `c76e34ee…9b563d`).
- **Rendered pages** (dark media emulated, headless Chrome): `two-pointers`,
  `sliding-window`, `advanced-windows`, `backtracking` and
  `recursion-patterns` at 375 px; `advanced-windows` and `recursion-patterns`
  also at 1600 px. `scrollWidth === innerWidth` everywhere; 8–9 TOC entries,
  all anchors resolve; 2 sources; **1,072–1,196 rendered prose words** across
  5 `.cp-prose` blocks; 6–7 min read.
- **Page bytes**, measured by stashing the three changed files, building
  HEAD's content, restoring and rebuilding:
  `two-pointers` 50,974 → 73,116; `sliding-window` 60,496 → 83,715;
  `advanced-windows` 51,552 → 77,355; `recursion-patterns` 49,978 → 71,289;
  `subsets-and-permutations` 49,796 → 73,594; `backtracking` 50,357 → 72,326.
  Growth **+21.3–25.8 KB** per lesson, all of it prose and code.

#### 9.20 Deviations and observations

1. **The deque trace got the expiry wrong, in the lesson about expiry.**
   The first draft claimed the front index 1 was outside a size-3 window at
   `i = 3` (`1 ≤ 0`, false). It is inside; the maximum stays at index 1 and
   the arriving −3 is not the answer. Fixed before recording. A stale front
   is exactly the failure the deque exists to prevent, so shipping it as the
   worked trace would have taught the bug.
2. **An N-Queens trace used the wrong row in an anti-diagonal key.** Row 2,
   column 3 was written as `3 − 3 = 0`; the key is `2 − 3 = −1`, which is
   what actually collides with row 1's `−1`. The conclusion (dead end,
   backtrack) was right and the arithmetic was not.
3. **`recursion-patterns` counted tree levels wrong and editorialised
   mid-trace.** The draft said the include/exclude tree has `2^n` *nodes*
   (it has `2^n` leaves and `2^(n+1) − 1` calls) and contained a
   "recorded again? No —" aside. Both rewritten. Counting leaves as calls is
   the same off-by-one-level error the cost paragraph warns about, and a
   trace that argues with itself is not a trace.
4. **One planned source 404'd.** `gfg/longest-substring-without-repeating-characters/`
   returned 404; the replacement is the `/dsa/` canonical slug, verified 200.
   Three other GFG URLs return 200 through a redirect to `/dsa/<slug>/`, so
   the `/dsa/` prefix is the stable form and the legacy paths are redirects.
5. **Pre-existing, untouched: the module task grades a substring.**
   `two-pointers-and-sliding-window`'s task passes when the learner's code
   contains `while (set.has`, regardless of whether the loop is correct or
   even reachable. It is outside a content-depth slice, but recorded here so
   the 754 green tests are not read as covering it — the judge tests exercise
   lesson code, not the task's string check.

#### 9.21 Lessons (slice 6, 7 lessons, 363 → 10,378 words)

| Lesson | Words | Explanatory sections | Sources |
|--------|------:|---------------------:|--------:|
| `greedy-basics` | 1,360 | 5 | 2 |
| `interval-scheduling` | 1,416 | 6 | 2 |
| `classic-greedy` | 1,587 | 6 | 2 |
| `representation` | 1,576 | 6 | 2 |
| `traversals` | 1,608 | 6 | 2 |
| `shortest-paths` | 1,266 | 5 | 2 |
| `mst-and-union-find` | 1,565 | 6 | 3 |

The two modules were the last thin pair outside the three final modules:
145 words in `greedy` and 218 in `graphs`. Every lesson now has the shared
shape — scenario, mechanism with a worked trace, invariant or exchange
proof, derived cost, failure modes, runnable code with widened tests, a
retrieval prompt and a four-point recap. 15 source refs across 13 distinct
URLs, all verified 200 on 2026-12-01; GFG links use the canonical
`/dsa/<slug>/` form because the legacy paths redirect.

#### 9.22 Verification

- `npx tsc --noEmit`: clean.
- `npm test`: **754 pass, 0 fail**. Judge cases **344 → 401** (+57); these
  two modules hold **63 authored cases** (34 greedy / 29 graphs), up from 6.
- `npm run build`: exit 0; 84 config→route entries checked, all seven lesson
  routes prerender.
- `npm run check:dsa`: all checks passed, **3 warnings** (5 → 3, only the
  three unconverted outlines remain), `depth: 50 of 59 lessons deepened`.
- `npm run format:check`: green after `prettier --write` on the two modules.
- **Mutation:** `DEPTH_FLOOR` 650 → 1650 produced **53 `lesson-depth`
  findings across 7 failing tests**, naming all seven slice-6 lessons;
  `content-rules.ts` restored byte-identically (sha256
  `13b5bed4…600b2e`).
- **Rendered pages** (dark media emulated, headless Chrome): all seven
  lessons at 375 px; `classic-greedy` and `traversals` also at 1600 px.
  `scrollWidth === innerWidth` everywhere; 8–10 TOC entries, all anchors
  resolve; 2–3 sources; **1,176–1,530 rendered prose words** across 5–6
  `.cp-prose` blocks; 6–8 min read.
- **Page bytes**, measured by stashing the three changed files, building
  HEAD's content, restoring and rebuilding:
  `greedy-basics` 49,557 → 73,527; `interval-scheduling` 49,528 → 78,064;
  `classic-greedy` 45,202 → 78,913; `representation` 51,850 → 85,856;
  `traversals` 51,000 → 77,924; `shortest-paths` 46,722 → 74,136;
  `mst-and-union-find` 51,688 → 79,519. Growth **+24.0–34.0 KB** per lesson.

#### 9.23 Deviations and observations

1. **Two representation counts were wrong in the first draft.** The jump
   trace said the count became 1 at index 2 when it becomes 2 (the first
   expansion is counted at index 0), and the adjacency-list trace said the
   graph stored "five integers: three slots plus two entries" when each
   undirected edge is stored twice — three slots plus four entries, seven
   integers. Both are exactly the "count the representation, not the thing
   it represents" errors the lessons warn about, caught by re-deriving every
   trace before hand-off.
2. **Kruskal's cut argument was compressed into a false statement.** The
   first draft called the current edge "the cheapest edge leaving the
   component among the edges not yet processed", which is not the same as
   "the cheapest crossing edge" unless the earlier, cheaper edges are
   accounted for. Rewritten to state that a cheaper crossing edge would have
   been accepted earlier, so none exists; the cut property then applies
   directly.
3. **Word counts overshot the ~900 target by 40–75%.** The seven lessons run
   1,266–1,608 words (10,378 total against a 6,300-word target). The floor
   is a floor, not a band, and the rendered pages stay at 74–86 KB with no
   overflow, so no trimming was forced. The cause is structural: five of
   the seven carry six explanatory sections (an extra concept beyond the
   minimum) because the worked trace and the proof did not fit in one
   section without becoming unreadable.
4. **`Kruskal is naturally parallel` was removed.** Union-find is a
   sequential data structure; parallel variants exist but are not what the
   lesson teaches. Claiming parallelism to contrast with Prim was a
   rhetorical shortcut that would not survive a follow-up question.
5. **No gate change and no videos.** Slice 6 only adds seven ledger keys.

#### 9.24 Lessons (slice 7, 9 lessons, 476 → 10,968 words)

| Lesson | Words | Explanatory sections | Sources |
|--------|------:|---------------------:|--------:|
| `dp-basics` | 1,300 | 6 | 2 |
| `one-d-dp` | 1,119 | 5 | 2 |
| `two-d-dp` | 1,153 | 5 | 2 |
| `knapsack` | 1,148 | 5 | 2 |
| `trie-basics` | 1,261 | 5 | 2 |
| `trie-problems` | 989 | 4 | 2 |
| `bit-manipulation` | 1,273 | 5 | 2 |
| `segment-tree` | 1,290 | 5 | 2 |
| `string-algorithms` | 1,435 | 6 | 2 |

The three modules were the last thin ones: 195 words in `dynamic-programming`,
117 in `tries`, 164 in `advanced-topics`. 18 source refs across 13 distinct
URLs, all verified 200 on 2026-12-01.

`segment-tree` was the lesson that most needed the rewrite: its title promised
"Segment tree & Fenwick" while the code section only ever built a Fenwick tree.
Both structures are now derived, with a query-decomposition trace for the
segment tree (root 15 → children 8 and 7 → `[1,3]` visits three nodes, not
three leaves) and the boundary between them stated as an operation property:
a Fenwick range query subtracts two prefixes, so it needs an inverse, which is
why min and max are out of reach and the segment tree is not.

#### 9.25 Verification

- `npx tsc --noEmit`: clean.
- `npm test`: **752 pass, 0 fail** (754 − 6 ledger tests + 4 unconditional-floor
  tests). Judge cases **401 → 487** (+86); these three modules now hold
  **106 authored cases** (49 dynamic-programming / 20 tries / 37
  advanced-topics), up from 20.
- `npm run build`: exit 0; 84 config→route entries, 83 page routes resolve.
- `npm run check:dsa`: **all checks passed, 0 warnings** (3 → 0), and the
  summary is now measured: `depth: 59 of 59 lessons at the 650-word floor
  (target 900), 0 below, 64499 prose words total`.
- `npm run format:check`: green.
- **Mutation A** — `DEPTH_FLOOR` 650 → 1650: `npm test` went red naming **all
  59 lessons** (unique keys counted, not just lines). Under the ledger the same
  mutation named 50, which is the whole argument for deleting it.
  `content-rules.ts` restored byte-identically (sha256 `204ae38d…73b22`).
- **Mutation B** — `words < DEPTH_FLOOR` → `<=`: exactly one test failed,
  `a lesson exactly at the depth floor passes`. Restored byte-identically
  (same sha256).
- **Mutation C** — `check-dsa.ts` summary counting `>= DEPTH_TARGET` instead of
  `>= DEPTH_FLOOR`: printed `46 of 59 … 13 below` instead of `59 of 59 … 0
  below`, proving the number is computed from the prose. Restored
  byte-identically (sha256 `6428cae9…4ab95`).
- **Rendered pages** (dark media emulated, headless Chrome): all nine lessons at
  375 px and 1600 px. `scrollWidth === innerWidth` everywhere; 7–9 TOC entries,
  every anchor resolves; 2 sources; **921–1,346 rendered prose words** across
  4–6 `.cp-prose` blocks; 5–7 min read.
- **Page bytes**, measured by stashing the three changed module files, building
  HEAD's content, restoring and rebuilding (the rebuild reproduced every
  after-count exactly): `dp-basics` 50,967 → 74,785; `one-d-dp` 49,988 →
  72,075; `two-d-dp` 49,884 → 72,530; `knapsack` 50,438 → 72,242;
  `trie-basics` 49,907 → 73,562; `trie-problems` 43,842 → 68,518;
  `bit-manipulation` 49,468 → 74,375; `segment-tree` 50,324 → 76,035;
  `string-algorithms` 50,677 → 78,692. Growth **+21.3–27.4 KB** per lesson.

#### 9.26 The ratchet is retired

`DEEPENED_LESSONS` (59 keys), `inspectDepthLedger`, the `module-not-deepened`
warning branch and the `depth-ledger-stale` code were deleted in the same change
that added the last nine lessons. `inspectModuleContent` lost its optional
second argument, so no caller can exempt a module any more.

The three ledger tests were replaced by four that pin the boundary the ledger
made unnecessary: exactly-at-floor passes, one-below fails **and is a `fail`
rather than a `warn`**, one source fails, two explanatory sections fail. The
`check:dsa` summary no longer consults a set — it counts words, which is the
difference between reporting what was claimed and reporting what is there.

Two things the deletion removes, both worth stating because they were the
ledger's actual cost: a converted lesson could still regress silently if
somebody deleted its key "temporarily", and the gate's coverage depended on a
hand-maintained list matching reality — the same class of drift as a
hand-written TOC. Neither is now possible.

#### 9.27 Deviations and observations

1. **Three traces were wrong in the first draft and were re-derived.** The
   memoized-Fibonacci paragraph quoted "eleven calls instead of fifteen" — a
   number that depends on whether the base cases are themselves memoized, and
   that I could not reproduce from the shipped solution for `n = 5`. Rather
   than pick a different unsupported number, the lesson now says the count
   falls to single digits and that the gap widens with `n`, which is the claim
   the derivation actually supports. The knapsack trace said the second item
   left "capacities 3 and above hold 4 … except capacity 4", when in fact only
   capacity 3 holds 4 and capacities 4–7 all hold 5 — the write-up had
   special-cased the one cell it checked and generalised the rest. The Fenwick
   trace wrote "prefix query at 4 reads 4 then 0", describing a loop iteration
   that does not exist. Each was found by re-running the arithmetic against the
   shipped solution rather than re-reading the prose — the same method that
   caught the slice-6 count errors, and the reason every trace is recomputed
   before hand-off rather than trusted because it reads plausibly.
2. **Two claims were narrowed to what is true.** "LCS is edit distance
   restricted to insertions and deletions" is loose — the two are related by
   `|a| + |b| − 2·LCS`, not by restricting the recurrence — so the lesson now
   states the relation instead of the analogy. The trie lesson's
   "200,000 words → roughly 500,000 nodes" was an invented measurement and is
   gone; the structural claim (nodes are bounded by distinct prefixes) is the
   part that survives scrutiny.
3. **A trie prefix count needed a root counter.** `countPrefix('')` returned 0
   for a non-empty trie because the counter was incremented per edge rather
   than per word. Fixed by incrementing the root on insert, and pinned with a
   test that asserts `countPrefix('') === 2` after two inserts. The test is the
   reason the fix is visible: without it, the empty prefix is the one input
   nobody tries.
4. **`advanced-topics`'s description mentioned union-find**, which is taught in
   `graphs` and has no lesson in this module. The description now lists what
   the module contains. A description that advertises a lesson the module does
   not have is the same defect class as an outline leaf with no lesson behind
   it.
5. **Word counts overshot again** (989–1,435 against a 900 target), and for the
   same structural reason as slice 6: the worked trace plus the proof do not
   fit in one section without becoming unreadable. The rendered pages stay at
   68–79 KB with no overflow at either width, so no trimming was forced.
6. **`trie-problems` cites GFG's Word Search II rather than LeetCode 212.**
   LeetCode returns 403 to `curl` (bot blocking, not a dead link), so it cannot
   be verified in the way every other source in this plan was verified. The GFG
   page covers the same problem and returns 200. This is the same substitution
   the LRU lesson needed in slice 3, and it is now the standing rule: a source
   that cannot be verified with the same command as the others is not shipped
   as the only reference.
