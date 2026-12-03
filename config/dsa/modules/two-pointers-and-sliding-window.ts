import type { DsaModule } from "../types";

export const twoPointersAndSlidingWindowModule: DsaModule = {
  slug: "two-pointers-and-sliding-window",
  order: 10,
  part: 2,
  partTitle: "Patterns",
  title: "Two Pointers & Sliding Window",
  description: "Opposite ends, fast/slow, fixed and variable windows.",
  kind: "lesson+task",
  story:
    "These two patterns turn O(n²) brute force into O(n) on arrays and strings. They are the backbone of medium-difficulty problems.",
  chapters: [
    { slug: "two-pointers", title: "Two pointers", lessonSlug: "two-pointers" },
    {
      slug: "sliding-window",
      title: "Sliding window",
      lessonSlug: "sliding-window",
    },
    {
      slug: "advanced-windows",
      title: "Advanced windows",
      lessonSlug: "advanced-windows",
    },
  ],
  lessons: [
    {
      slug: "two-pointers",
      title: "Two pointers",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A payments service reconciles a sorted ledger of transaction amounts. It needs three answers: which two entries sum to a disputed total, which two entries bracket the largest volume between them, and how to remove duplicate entries in place without allocating a second array. The brute-force version of each is a double loop over the ledger, and the ledger has 4 million rows.</p>
            <p>All three have the same shape: two positions in one array, moving according to a comparison, with the guarantee that neither ever moves backwards. That monotonicity is what turns <code>O(n²)</code> into <code>O(n)</code>, and it is also the property that makes the algorithms easy to break when the input stops satisfying their assumptions.</p>
          `,
        },
        {
          kind: "concept",
          title: "Opposite ends and the discard argument",
          body: `
            <p>Put one pointer at index 0 and one at index <code>n − 1</code>. Compare the sum of the two values with the target. If the sum is too small, move the left pointer right; if it is too large, move the right pointer left; if it matches, report the pair.</p>
            <p>Trace target 9 on <code>[1, 2, 4, 6, 8]</code>. <code>L = 0</code> (1), <code>R = 4</code> (8): sum 9, found <code>[0, 4]</code>. Trace target 10 on the same array: 1 + 8 = 9 &lt; 10, so <code>L</code> moves to 1 (2); 2 + 8 = 10, found <code>[1, 4]</code>. Trace target 7 on <code>[1, 2, 3]</code>: 1 + 3 = 4 &lt; 7, <code>L = 1</code>; 2 + 3 = 5 &lt; 7, <code>L = 2</code>; the loop ends because <code>L &lt; R</code> is false, and the answer is "no pair".</p>
            <p>The correctness argument is the discard step. When <code>a[L] + a[R] &lt; target</code>, consider every pair <code>(L, r)</code> with <code>r ≤ R</code>. Since the array is sorted, <code>a[r] ≤ a[R]</code>, so <code>a[L] + a[r] ≤ a[L] + a[R] &lt; target</code>. No pair involving <code>L</code> can work, so <code>L</code> can be discarded forever. Symmetrically, when the sum is too large, every pair <code>(l, R)</code> with <code>l ≥ L</code> is too large, so <code>R</code> can be discarded. Each step removes one index from consideration, which is why the loop terminates in at most <code>n</code> steps and why no valid pair is skipped.</p>
            <p>Sorted input is not a detail. On an unsorted array the discard argument is false: <code>a[r]</code> is not bounded by <code>a[R]</code>, so a discarded index might have been part of the answer. The usual fix is to sort first, which costs <code>O(n log n)</code> and destroys the original indices unless they are carried along.</p>
          `,
        },
        {
          kind: "concept",
          title: "Container with most water: which wall moves",
          body: `
            <p>The container problem gives an array of wall heights and asks for the largest area <code>min(h[L], h[R]) · (R − L)</code> over all pairs. The same opposite-ends loop applies, but the movement rule is different: always move the pointer at the <em>shorter</em> wall.</p>
            <p>Trace <code>[1, 8, 6, 2, 5, 4, 8, 3, 7]</code>. Start <code>L = 0</code> (1), <code>R = 8</code> (7): area <code>1 · 8 = 8</code>. The left wall is shorter, so <code>L = 1</code>. Now 8 and 7: area <code>7 · 7 = 49</code>, the answer. Continue: the right wall is shorter, so <code>R = 7</code> (3): area <code>3 · 6 = 18</code>; <code>R = 6</code> (8): area <code>8 · 5 = 40</code>; and so on. The maximum 49 is found at the second step, but the loop must run to exhaustion because a later pair could be larger.</p>
            <p>Why is moving the shorter wall safe? Suppose <code>h[L] ≤ h[R]</code>. Any pair <code>(L, r)</code> with <code>r &lt; R</code> has width <code>r − L &lt; R − L</code> and height <code>min(h[L], h[r]) ≤ h[L]</code>, so its area is at most <code>h[L] · (R − L)</code>, which is the area just measured at <code>(L, R)</code>. So no pair involving <code>L</code> can beat the current candidate, and <code>L</code> can be discarded. Moving the taller wall instead would keep the same height cap and shrink the width, so it can only do worse — it is never necessary, and skipping it is what keeps the loop linear.</p>
            <p>That is a proof of safety, not of improvement. Moving the shorter wall does not guarantee a larger area; it only guarantees that nothing was lost by discarding the other pointer. Every pair is either evaluated or provably dominated, which is the invariant to state in an interview.</p>
          `,
        },
        {
          kind: "concept",
          title: "Fast and slow in the same direction",
          body: `
            <p>The second family moves both pointers forward. A <em>read</em> pointer scans every element; a <em>write</em> pointer marks where the next kept element goes. Removing duplicates from a sorted array in place is the canonical example: read advances always, write advances only when the value differs from the last kept one.</p>
            <p>Trace <code>[1, 1, 2, 2, 3]</code>. Write starts at 1. Read 1: equal to the last kept value, skip. Read 2: different, write <code>a[1] = 2</code>, write = 2. Read 2: skip. Read 3: write <code>a[2] = 3</code>, write = 3. The array's first three slots are <code>[1, 2, 3]</code> and the function returns 3. Nothing was allocated, and the read pointer visited each element once.</p>
            <p>Floyd's tortoise and hare is the other shape: both start at the head, slow moves one step, fast moves two. If they meet, the sequence has a cycle, and resetting one pointer to the head finds the entry. That argument is derived in the linked-list module; here the point is the pattern — two pointers with different speeds over the same sequence, not two ends of an array.</p>
            <p>The middle-node variant uses the same machinery: advance fast twice for every slow step. When fast reaches the end, slow is at the middle. For an even-length list this lands on the second middle node, which matters when the caller wants to split the list in half — an off-by-one that silently produces two halves of different sizes.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Opposite-ends and fast/slow both run in <code>O(n)</code> time: each pointer starts at an end or at the head and only ever moves inward or forward, so the total movement is at most <code>2n</code>. Space is <code>O(1)</code> — two integers. Dedup in place is <code>O(n)</code> time and <code>O(1)</code> space, and it preserves the relative order of the kept elements, which a hash-set version does not.</p>
            <p>The first failure is applying the opposite-ends loop to unsorted input. It compiles, it runs, and it returns a wrong answer only for some arrays, which is the worst kind of bug to ship. The second is moving both pointers in the same iteration: that skips the pair formed by the two moves and can miss the only valid answer. Exactly one pointer moves per iteration.</p>
            <p>The third is the equality case. For two-sum, distinct indices are required, so the loop condition is <code>L &lt; R</code>, not <code>L ≤ R</code>; with <code>≤</code>, a target equal to twice one element reports the same index twice. For the container problem, equal walls may move either pointer, but moving both in one step is again a skip.</p>
            <p>The fourth is dedup bookkeeping: forgetting to write the first element, or returning the write index instead of the count of kept elements. If write starts at 0 and the first element is written unconditionally, the return value is the index after the last write. Both conventions are fine; mixing them produces an off-by-one that shows up as a truncated array.</p>
          `,
        },
        {
          kind: "visual",
          title: "Container with the most water",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Two pointers at l=0 and r=8 on [1,8,6,2,5,4,8,3,7]: width 8, height min(1,7)=1, area 8.",
              state: {
                kind: "array",
                values: [1, 8, 6, 2, 5, 4, 8, 3, 7],
                pointers: [
                  { index: 0, label: "l", color: "#22c55e" },
                  { index: 8, label: "r", color: "#ef4444" },
                ],
                range: [0, 8],
              },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "Move the smaller pointer: l=0 is 1, r=8 is 7, so move l to 1 and shrink the width, raising the height bound.",
              state: {
                kind: "array",
                values: [1, 8, 6, 2, 5, 4, 8, 3, 7],
                pointers: [
                  { index: 1, label: "l", color: "#22c55e" },
                  { index: 8, label: "r", color: "#ef4444" },
                ],
                range: [1, 8],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Sorted pair sum and container with most water",
          language: "javascript",
          starter: `function twoSumSorted(nums, target) {
  // TODO: opposite ends; return [i, j] or [-1, -1].
  return [-1, -1];
}

function maxArea(height) {
  // TODO: move the shorter wall inward each step.
  return 0;
}

console.log(twoSumSorted([1, 2, 4, 6, 8], 9));
console.log(maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7]));`,
          solution: `function twoSumSorted(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  while (left < right) {
    const sum = nums[left] + nums[right];
    if (sum === target) return [left, right];
    if (sum < target) left++;
    else right--;
  }
  return [-1, -1];
}

function maxArea(height) {
  let left = 0;
  let right = height.length - 1;
  let best = 0;
  while (left < right) {
    const area = Math.min(height[left], height[right]) * (right - left);
    best = Math.max(best, area);
    if (height[left] < height[right]) left++;
    else right--;
  }
  return best;
}

console.log(twoSumSorted([1, 2, 4, 6, 8], 9)); // [0, 4]
console.log(maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7])); // 49`,
          tests: [
            { input: "twoSumSorted([1,2,4,6,8], 9)", expected: "[0,4]" },
            { input: "twoSumSorted([1,2,4,6,8], 10)", expected: "[1,4]" },
            { input: "twoSumSorted([1,2,3], 7)", expected: "[-1,-1]" },
            { input: "twoSumSorted([-3,-1,2,4], 1)", expected: "[0,3]" },
            { input: "twoSumSorted([1,1], 2)", expected: "[0,1]" },
            { input: "twoSumSorted([1], 2)", expected: "[-1,-1]" },
            { input: "maxArea([1,1])", expected: "1" },
            { input: "maxArea([4,3,2,1,4])", expected: "16" },
            { input: "maxArea([1,8,6,2,5,4,8,3,7])", expected: "49" },
            { input: "maxArea([2,3,4,5,18,17,6])", expected: "17" },
            { input: "maxArea([])", expected: "0" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "State the discard argument for the sorted pair-sum loop in one sentence. Then explain why the container problem moves the shorter wall rather than the taller one.",
        },
        {
          kind: "recap",
          points: [
            "Opposite ends works on sorted input because discarding one pointer provably discards no valid pair.",
            "The container problem moves the shorter wall: moving the taller one can only shrink the width without raising the height cap.",
            "Fast/slow uses different speeds over one sequence for midpoints, cycles and in-place compaction.",
            "Exactly one pointer moves per iteration; moving both skips the pair between them.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Two Pointers Technique",
          url: "https://www.geeksforgeeks.org/two-pointers-technique/",
        },
        {
          label: "GeeksforGeeks — Container With Most Water",
          url: "https://www.geeksforgeeks.org/container-with-most-water/",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' two-pointer technique survey and container-with-most-water walkthrough, with the discard and shorter-wall arguments derived here.",
    },
    {
      slug: "sliding-window",
      title: "Sliding window",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A metrics agent samples CPU load twice per second and must answer two questions continuously. First, what was the highest five-sample moving sum in the last hour? That is a fixed-size window: every answer looks at exactly <code>k</code> consecutive samples. Second, how long was the longest stretch of distinct event types in a session log? That is a variable-size window: the length is whatever the constraint allows.</p>
            <p>Recomputing either from scratch at every position is <code>O(n·k)</code>, and with <code>n = 7.2</code> million samples per hour and <code>k = 5</code> the constant is small but the code is still doing five additions per sample for no reason. The window pattern reuses the previous answer: one element enters, one leaves, and the aggregate updates in constant time. The two versions differ only in what triggers the exit.</p>
          `,
        },
        {
          kind: "concept",
          title: "Fixed windows: add right, subtract left",
          body: `
            <p>Compute the first window's sum directly, then slide. Each step adds the element entering on the right and subtracts the element leaving on the left: <code>sum += a[right] − a[right − k]</code>. The window always contains exactly <code>k</code> elements, and the update is <code>O(1)</code>.</p>
            <p>Trace <code>[1, 3, 2, 6, −1, 4, 1, 8, 2]</code> with <code>k = 5</code>. The first window is indices 0–4: <code>1 + 3 + 2 + 6 − 1 = 11</code>. Slide to indices 1–5: <code>11 + 4 − 1 = 14</code>. Slide to 2–6: <code>14 + 1 − 3 = 12</code>. Slide to 3–7: <code>12 + 8 − 2 = 18</code>. Slide to 4–8: <code>18 + 2 − 6 = 14</code>. The maximum is 18 at indices 3–7.</p>
            <p>The invariant is that <code>sum</code> always equals the sum of exactly the current window. Every failure in this loop breaks that invariant: subtracting <code>a[right]</code> instead of <code>a[right − k]</code> leaves the entering element counted twice, and forgetting the initial window leaves <code>sum</code> representing nothing. Because the invariant is checkable — recompute the window and compare — it is worth asserting during development.</p>
            <p>A fixed window is not always a sum. A product needs division, which breaks on zeros; a maximum needs a structure that can forget the leaving element, which a running <code>Math.max</code> cannot do. That is why the maximum-in-window problem uses a deque rather than a scalar, and why the advanced lesson treats it separately.</p>
          `,
        },
        {
          kind: "concept",
          title: "Variable windows: expand right, shrink left",
          body: `
            <p>When the window size is the answer rather than an input, the loop keeps expanding right and shrinks left only while the window violates a constraint. For "longest substring without repeating characters", the constraint is that every character in the window is distinct. Adding a character that is already present makes the window invalid, so the left pointer advances until the duplicate leaves.</p>
            <p>Trace <code>"abcabcbb"</code>. Right 0 adds <code>a</code>, length 1. Right 1 adds <code>b</code>, length 2. Right 2 adds <code>c</code>, length 3. Right 3 is <code>a</code>, already present: remove <code>s[0]</code> (<code>a</code>) and move left to 1; the window is <code>"bca"</code>, length 3. Right 4 is <code>b</code>, present: remove <code>s[1]</code>, window <code>"cab"</code>. Right 5 is <code>c</code>, present: remove <code>s[2]</code>, window <code>"abc"</code>. Right 6 is <code>b</code>, present: remove <code>s[3]</code> then <code>s[4]</code>, window <code>"cb"</code>, length 2. Right 7 is <code>b</code>, present: remove <code>s[5]</code>, length 1. The maximum is 3.</p>
            <p>The inner loop is a <code>while</code>, not an <code>if</code>. A single duplicate may require removing several characters before the window is valid again, and an <code>if</code> removes only one, leaving the window invalid while the code continues to measure its length. That is the most common bug in this pattern, and it produces answers that are too large on exactly the inputs where duplicates cluster.</p>
            <p>The measurement happens after the shrink, so <code>best = max(best, right − left + 1)</code> always describes a valid window. Measuring before the shrink records the invalid window's length and over-counts. The order — add, shrink, measure — is the invariant.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why the two pointers are still linear",
          body: `
            <p>The nested loop looks quadratic, and the standard exam answer is "each pointer moves at most <code>n</code> times". That is true but incomplete: the left pointer can move inside every right iteration, so counting loop iterations overstates the work while counting pointer movements gives the real bound.</p>
            <p>Charge each execution of the inner loop to the left pointer's movement. The left pointer starts at 0 and only increases, never exceeding <code>n</code>, so the inner loop body runs at most <code>n</code> times across the entire outer loop. The outer loop runs <code>n</code> times and does constant work per iteration. Total: <code>O(n)</code>. This is the amortised argument, and it is the same one that makes the monotonic stack linear.</p>
            <p>The structure of the set matters for the constant. A hash set gives expected <code>O(1)</code> membership and deletion. A sorted array or a scan gives <code>O(k)</code> per check, which turns the whole loop into <code>O(n·k)</code> in the worst case — the same as the brute force it replaced. The asymptotics belong to the data structure as much as to the loop.</p>
            <p>The same accounting applies to windows with counters. If the constraint is "at most <code>k</code> distinct characters", a frequency map plus a count of distinct keys gives <code>O(1)</code> updates as characters enter and leave. If the constraint is "sum at most <code>S</code>" with non-negative values, a running sum is enough. If values can be negative, shrinking no longer monotonically reduces the sum, and the two-pointer guarantee collapses — that is a different problem.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Fixed window: <code>O(n)</code> time for <code>n − k + 1</code> windows, <code>O(1)</code> extra space. Variable window: <code>O(n)</code> time and <code>O(k)</code> space for the set or map, where <code>k</code> is the window's maximum size, bounded by the alphabet for strings. The deque variant is <code>O(n)</code> time and <code>O(k)</code> space.</p>
            <p>Failure one: <code>if</code> where the shrink needs <code>while</code>. Failure two: measuring the window before restoring validity, which records an invalid length. Failure three: removing <code>s[left]</code> from the set but forgetting to increment <code>left</code>, which loops forever on a duplicate at the left edge. Failure four: handling <code>k = 0</code> or <code>k &gt; n</code> in the fixed version without a guard — the initial loop runs off the end or the window is empty and the maximum of no windows is undefined.</p>
            <p>Failure five is conceptual: assuming a variable window works for "shortest" and "longest" alike. The expand-shrink loop as written finds the longest valid window. For the shortest, the shrink condition is inverted — you shrink while the window is still valid, recording before each shrink — and the same code with the comparison flipped returns the wrong extreme. Both are linear; the difference is which state is measured.</p>
            <p>Failure six: negative numbers in a sum window. With non-negative values, expanding right never decreases the sum, so shrinking is the only way to reduce it and the pointers are monotone. With negatives, a window that is too large can become valid again after adding a negative number, and the two-pointer argument no longer holds. Prefix sums plus a hash map solve that case, which is why the prefix-sum lesson exists.</p>
          `,
        },
        {
          kind: "visual",
          title: "Variable window",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Array [1,2,1,0,1,1,0], find longest subarray with at most 2 zeros. Window [0,0].",
              state: {
                kind: "array",
                values: [1, 2, 1, 0, 1, 1, 0],
                range: [0, 0],
                pointers: [
                  { index: 0, label: "L" },
                  { index: 0, label: "R" },
                ],
              },
            },
            {
              id: "f2",
              kind: "array",
              caption: "Expand R to index 3 (includes one zero). Window [0,3].",
              state: {
                kind: "array",
                values: [1, 2, 1, 0, 1, 1, 0],
                range: [0, 3],
                highlight: [0, 1, 2, 3],
              },
            },
            {
              id: "f3",
              kind: "array",
              caption:
                "Expand R to index 6 (second zero). Window [0,6], zeros=2 OK.",
              state: {
                kind: "array",
                values: [1, 2, 1, 0, 1, 1, 0],
                range: [0, 6],
                highlight: [0, 1, 2, 3, 4, 5, 6],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Fixed sum and longest distinct substring",
          language: "javascript",
          starter: `function maxSumFixed(nums, k) {
  // TODO: first window, then add right and subtract right - k.
  return 0;
}

function lengthOfLongestSubstring(s) {
  // TODO: set window; shrink while the new char is present.
  return 0;
}

console.log(maxSumFixed([1, 3, 2, 6, -1, 4, 1, 8, 2], 5));
console.log(lengthOfLongestSubstring("abcabcbb"));`,
          solution: `function maxSumFixed(nums, k) {
  if (k <= 0 || nums.length < k) return 0;
  let sum = 0;
  for (let i = 0; i < k; i++) sum += nums[i];
  let best = sum;
  for (let right = k; right < nums.length; right++) {
    sum += nums[right] - nums[right - k];
    best = Math.max(best, sum);
  }
  return best;
}

function lengthOfLongestSubstring(s) {
  const seen = new Set();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    while (seen.has(s[right])) {
      seen.delete(s[left]);
      left++;
    }
    seen.add(s[right]);
    best = Math.max(best, right - left + 1);
  }
  return best;
}

console.log(maxSumFixed([1, 3, 2, 6, -1, 4, 1, 8, 2], 5)); // 18
console.log(lengthOfLongestSubstring("abcabcbb")); // 3`,
          tests: [
            { input: "maxSumFixed([1,3,2,6,-1,4,1,8,2], 5)", expected: "18" },
            { input: "maxSumFixed([5], 1)", expected: "5" },
            { input: "maxSumFixed([1,2], 3)", expected: "0" },
            { input: "maxSumFixed([1,2], 0)", expected: "0" },
            { input: "maxSumFixed([-1,-2,-3], 2)", expected: "-3" },
            { input: "maxSumFixed([2,2,2,2], 2)", expected: "4" },
            { input: "lengthOfLongestSubstring('')", expected: "0" },
            { input: "lengthOfLongestSubstring('bbbbb')", expected: "1" },
            { input: "lengthOfLongestSubstring('pwwkew')", expected: "3" },
            { input: "lengthOfLongestSubstring('dvdf')", expected: "3" },
            { input: "lengthOfLongestSubstring('abba')", expected: "2" },
            { input: "lengthOfLongestSubstring(' ')", expected: "1" },
            { input: "lengthOfLongestSubstring('abcabcbb')", expected: "3" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why the inner shrink loop is amortised O(1) per outer iteration even though it can run several times in one iteration. Then give an input where using `if` instead of `while` returns too large an answer.",
        },
        {
          kind: "recap",
          points: [
            "Fixed window: compute the first window, then add the entering element and subtract the leaving one.",
            "Variable window: expand right, shrink left while invalid, measure only after the window is valid.",
            "Shrink with while: one new element can require removing several characters.",
            "Both are O(n) because each pointer moves at most n times; negative values break the sum-window argument.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Window Sliding Technique",
          url: "https://www.geeksforgeeks.org/window-sliding-technique/",
        },
        {
          label:
            "GeeksforGeeks — Longest Substring Without Repeating Characters",
          url: "https://www.geeksforgeeks.org/dsa/length-of-the-longest-substring-without-repeating-characters/",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' sliding-window survey and its longest-distinct-substring walkthrough, with the amortised argument derived here.",
    },
    {
      slug: "advanced-windows",
      title: "Advanced windows",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A log platform must return the smallest slice of a request log that contains every required severity marker — at least one <code>E</code>, one <code>W</code>, and one <code>I</code>, with duplicates allowed in the slice. This is the opposite of the previous lesson: the window is valid once it covers the requirements, and the goal is to make it as small as possible, so the shrinking happens while the window is valid rather than while it is invalid.</p>
            <p>The second requirement is a fixed-window maximum: report the highest latency in every three-second bucket, for a stream where buckets overlap. A running maximum cannot forget the value that just left, so the window needs a structure that can expire elements. Both problems are sliding windows; both need a piece of state beyond a scalar, and that piece is what makes them advanced.</p>
          `,
        },
        {
          kind: "concept",
          title: "Minimum window: form first, then shrink",
          body: `
            <p>Build a frequency map of the target. Expand right, adding each character to a window map. Maintain <code>formed</code>, the number of distinct characters whose window count has reached the required count. When <code>formed === required</code>, the window is valid: record its length if it is the smallest so far, then remove the left character and advance left, repeating while the window stays valid.</p>
            <p>Trace <code>s = "ADOBECODEBANC"</code>, <code>t = "ABC"</code>. Expanding reaches <code>R = 5</code> with window <code>"ADOBEC"</code>: A, B and C are all present, so <code>formed = 3</code>. Record length 6. Remove <code>A</code> and advance left to 1; <code>formed</code> drops to 2, the window is invalid, and expansion resumes. The right pointer continues through <code>O</code>, <code>D</code>, <code>E</code>, <code>B</code>, <code>A</code>, reaching a valid window at <code>R = 10</code> (<code>"DOBECODEBA"</code>, length 10), which shrinks to <code>"CODEBA"</code> (length 6) before losing <code>C</code>. Expansion continues to <code>R = 12</code> with <code>"BANC"</code>, <code>formed = 3</code>, length 4; shrinking removes <code>B</code> and invalidates. The answer is <code>"BANC"</code>.</p>
            <p>The counter is on distinct requirements, not on characters. If <code>t = "AA"</code>, <code>required</code> is 1 (one distinct character) but its required count is 2, so a window with a single <code>A</code> must not count as formed. Increment <code>formed</code> only when the window count equals the required count exactly, and decrement only when it drops below. Using <code>&gt;=</code> in both places double-counts and <code>formed</code> never comes back down correctly.</p>
            <p>If no window ever forms, return the empty string rather than a slice of length zero from an uninitialised index. The sentinel <code>Infinity</code> for the best length makes that check explicit.</p>
          `,
        },
        {
          kind: "concept",
          title: "Maximum in a fixed window: the monotonic deque",
          body: `
            <p>For every window of size <code>k</code>, report the maximum. A running maximum fails when the maximum leaves the window, because the next-largest value was never recorded. The fix is a deque of indices whose values are strictly decreasing from front to back. The front is always the current window's maximum.</p>
            <p>For each new index <code>i</code>: pop from the back while the back's value is less than or equal to <code>a[i]</code> — those values can never be the maximum again, because <code>a[i]</code> is larger and stays in the window longer. Push <code>i</code>. Pop from the front while the front index is outside the window (<code>front ≤ i − k</code>). Once <code>i ≥ k − 1</code>, record <code>a[front]</code>.</p>
            <p>Trace <code>[1, 3, −1, −3, 5, 3, 6, 7]</code> with <code>k = 3</code>. <code>i = 0</code>: deque <code>[0]</code>. <code>i = 1</code>: 3 &gt; 1, pop 0, deque <code>[1]</code>. <code>i = 2</code>: deque <code>[1, 2]</code>, window 0–2, max 3. <code>i = 3</code>: −3 is smaller than the back, so push; deque <code>[1, 2, 3]</code>. The front index 1 is still inside the window (<code>1 &gt; 0</code>), so the window 1–3 maximum is still 3 — the newest element is not the maximum. <code>i = 4</code>: 5 is larger than every value in the deque, so all three are popped and the deque is <code>[4]</code>, max 5. <code>i = 5</code>: deque <code>[4, 5]</code>, max 5. <code>i = 6</code>: 6 beats 3 and 5, deque <code>[6]</code>, max 6. <code>i = 7</code>: deque <code>[6, 7]</code>, max 7. Result <code>[3, 3, 5, 5, 6, 7]</code>.</p>
            <p>The pop-back comparison uses <code>&lt;=</code>, not <code>&lt;</code>. With equal values, the older index expires sooner, so keeping it is strictly worse; popping it keeps the deque free of stale duplicates. The deque holds at most <code>k</code> indices, and each index is pushed once and popped once, so the whole scan is <code>O(n)</code>.</p>
          `,
        },
        {
          kind: "concept",
          title: "Exactly K distinct: subtract two at-most windows",
          body: `
            <p>Counting subarrays with exactly <code>K</code> distinct values is awkward directly, because shrinking a window can move it from "too many" to "still too many" or straight to "too few" without a clean boundary. The standard reduction is <code>exactly(K) = atMost(K) − atMost(K − 1)</code>, and both terms use the same expand-shrink loop.</p>
            <p><code>atMost(limit)</code> counts subarrays with at most <code>limit</code> distinct values. For each right, expand, then shrink while the distinct count exceeds <code>limit</code>. Every window ending at <code>right</code> whose left index is at least the final <code>left</code> is valid, so the count contributed is <code>right − left + 1</code>. Summing that over all right gives the total. The subtraction cancels the subarrays with strictly fewer than <code>K</code> distinct values, leaving exactly <code>K</code>.</p>
            <p>This is a compare-style pattern rather than a single window: two passes over the array, each <code>O(n)</code>, for <code>O(n)</code> total. It generalises to "exactly K" for any monotone constraint where "at most" is easy and "exactly" is not — distinct counts, character requirements, and bounded frequencies. The monotonicity is essential: if adding an element could decrease the count of distinct values, the subtraction would not hold.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Minimum window: <code>O(n + m)</code> time, where <code>m</code> is the target length for building the need map, and <code>O(m)</code> space. Each character enters and leaves the window at most once. Maximum in a fixed window: <code>O(n)</code> time and <code>O(k)</code> space for the deque. Exactly-K distinct: <code>O(n)</code> time and <code>O(k)</code> space per pass.</p>
            <p>Minimum-window failures cluster around the counter. Incrementing <code>formed</code> on every occurrence instead of when the count first reaches the requirement makes <code>formed</code> overshoot and the window never shrink. Decrementing when the count is still at or above the requirement makes it undershoot and the window shrinks past validity. The equality checks on both sides are not symmetric by accident: entry is "reached exactly", exit is "dropped below".</p>
            <p>The second failure is comparing window lengths off by one. The length of a window spanning indices <code>left..right</code> is <code>right − left + 1</code>, and slicing uses <code>s.slice(left, left + length)</code>. Mixing these produces answers that are one character short, which passes a length check and fails an equality check.</p>
            <p>The deque failure is using values instead of indices. Without indices there is no way to tell whether the front has left the window, and the maximum goes stale. The second deque failure is popping the front only when <code>front &lt; left</code> computed from a separately tracked left, instead of the formula <code>front ≤ i − k</code>; both are correct if maintained, but the formula removes a variable that can drift.</p>
            <p>The exactly-K failure is applying the subtraction to a non-monotone constraint. It works for "distinct values" because adding an element can only keep or increase the distinct count. It does not work for "sum in a range" with negative values, where adding an element can move the sum in either direction.</p>
          `,
        },
        {
          kind: "visual",
          title: "Minimum window and sliding-window maximum",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Sliding window: window [0,3] holds values at indices 0..3; expand r until the window property breaks, then shrink l.",
              state: {
                kind: "array",
                values: [1, 3, -1, 5, 9, 2, 6, 5, 3, 4],
                range: [0, 3],
              },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "Sliding window: when the property fails, move l forward; when it holds again, record the window and expand r.",
              state: {
                kind: "array",
                values: [1, 3, -1, 5, 9, 2, 6, 5, 3, 4],
                range: [1, 4],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Minimum window and sliding-window maximum",
          language: "javascript",
          starter: `function minWindow(s, t) {
  // TODO: need map, formed counter, shrink while valid.
  return "";
}

function maxSlidingWindow(nums, k) {
  // TODO: deque of indices, decreasing values, expire the front.
  return [];
}

console.log(minWindow("ADOBECODEBANC", "ABC"));
console.log(maxSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3));`,
          solution: `function minWindow(s, t) {
  if (t.length === 0) return "";
  const need = new Map();
  for (const ch of t) need.set(ch, (need.get(ch) || 0) + 1);
  const window = new Map();
  let formed = 0;
  const required = need.size;
  let left = 0;
  let bestLength = Infinity;
  let bestLeft = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    window.set(ch, (window.get(ch) || 0) + 1);
    if (need.has(ch) && window.get(ch) === need.get(ch)) formed++;
    while (formed === required) {
      if (right - left + 1 < bestLength) {
        bestLength = right - left + 1;
        bestLeft = left;
      }
      const out = s[left];
      window.set(out, window.get(out) - 1);
      if (need.has(out) && window.get(out) < need.get(out)) formed--;
      left++;
    }
  }
  return bestLength === Infinity ? "" : s.slice(bestLeft, bestLeft + bestLength);
}

function maxSlidingWindow(nums, k) {
  if (k <= 0 || nums.length === 0) return [];
  const deque = [];
  const result = [];
  for (let i = 0; i < nums.length; i++) {
    while (deque.length > 0 && nums[deque[deque.length - 1]] <= nums[i]) {
      deque.pop();
    }
    deque.push(i);
    while (deque[0] <= i - k) deque.shift();
    if (i >= k - 1) result.push(nums[deque[0]]);
  }
  return result;
}

console.log(minWindow("ADOBECODEBANC", "ABC")); // BANC
console.log(maxSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3)); // [3,3,5,5,6,7]`,
          tests: [
            { input: "minWindow('ADOBECODEBANC', 'ABC')", expected: "'BANC'" },
            { input: "minWindow('a', 'a')", expected: "'a'" },
            { input: "minWindow('a', 'aa')", expected: "''" },
            { input: "minWindow('aa', 'aa')", expected: "'aa'" },
            { input: "minWindow('ab', 'b')", expected: "'b'" },
            { input: "minWindow('abc', 'd')", expected: "''" },
            {
              input: "maxSlidingWindow([1,3,-1,-3,5,3,6,7], 3)",
              expected: "[3,3,5,5,6,7]",
            },
            { input: "maxSlidingWindow([1], 1)", expected: "[1]" },
            { input: "maxSlidingWindow([9,8,7], 2)", expected: "[9,8]" },
            { input: "maxSlidingWindow([1,-1], 1)", expected: "[1,-1]" },
            { input: "maxSlidingWindow([4,4,4,4], 2)", expected: "[4,4,4]" },
            { input: "maxSlidingWindow([], 3)", expected: "[]" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why min-window shrinks while the window is valid but longest-substring shrinks while it is invalid. Then state why `exactly(K) = atMost(K) − atMost(K−1)` requires a monotone constraint.",
        },
        {
          kind: "recap",
          points: [
            "For a smallest window, expand until valid, then shrink while still valid, recording before each removal.",
            "Track a distinct-requirements counter; increment on reaching the required count, decrement on dropping below.",
            "A fixed-window maximum needs a decreasing deque of indices, not a running scalar.",
            "Exactly K distinct is atMost(K) minus atMost(K−1), valid only when the constraint is monotone.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Smallest Window Containing All Characters",
          url: "https://www.geeksforgeeks.org/find-the-smallest-window-in-a-string-containing-all-characters-of-another-string/",
        },
        {
          label: "GeeksforGeeks — Sliding Window Maximum",
          url: "https://www.geeksforgeeks.org/sliding-window-maximum-maximum-of-all-subarrays-of-size-k/",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' minimum-window and sliding-window-maximum walkthroughs, with the formed-counter and exactly-K arguments derived here.",
    },
  ],
  task: {
    brief:
      "Variable window: expand R, and shrink L while the constraint is violated. The start code never shrinks L. Fix it.",
    startState: {
      data: {
        code: "for (let right = 0; right < s.length; right++) { set.add(s[right]); best = Math.max(best, right-left+1); }",
      },
      completedSteps: [],
      criteriaMet: [],
      attempts: 0,
      revealed: [],
      updatedAt: new Date().toISOString(),
    },
    solutionState: {
      data: {
        code: "for (let right = 0; right < s.length; right++) { while (set.has(s[right])) { set.delete(s[left]); left++; } set.add(s[right]); best = Math.max(best, right-left+1); }",
      },
      completedSteps: ["shrink"],
      criteriaMet: ["shrinks-left"],
      attempts: 1,
      revealed: [],
      updatedAt: new Date().toISOString(),
    },
    steps: [
      {
        id: "shrink",
        title: "Shrink while invalid",
        brief:
          "Add a while loop that removes s[left] and increments left while the constraint holds.",
        hint: "The window must stay valid; never let a duplicate survive.",
        reveal: "while (set.has(s[right])) { set.delete(s[left]); left++; }",
        check: (s) => {
          const d = s.data as { code: string };
          return {
            passed: d.code.includes("while (set.has"),
            progress: d.code.includes("while (set.has") ? "1/1" : "0/1",
          };
        },
      },
    ],
    passCriteria: [
      {
        id: "shrinks-left",
        label: "shrinks left while invalid",
        required: true,
        assert: (s) => {
          const d = s.data as { code: string };
          return d.code.includes("while (set.has");
        },
        explain:
          "Without shrinking, the window grows forever and counts duplicates.",
      },
    ],
  },
  interviewByte: {
    shape: "Find the longest substring without repeating characters.",
    strongAnswer:
      "Variable sliding window with a set, O(n) time, O(min(n, alphabet)) space.",
    trap: "Using a fixed window or restarting from scratch on each duplicate (O(n²)).",
  },
  recap: [
    "Two pointers: opposite ends or fast/slow, O(n).",
    "Sliding window: fixed size or variable with shrink-on-violation.",
    "Each pointer moves at most n steps → O(n) total.",
  ],
  attribution:
    "Synthesis of GeeksforGeeks two-pointer and sliding-window material.",
};
