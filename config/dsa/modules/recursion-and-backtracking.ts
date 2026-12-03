import type { DsaModule } from "../types";

export const recursionAndBacktrackingModule: DsaModule = {
  slug: "recursion-and-backtracking",
  order: 11,
  part: 2,
  partTitle: "Patterns",
  title: "Recursion & Backtracking",
  description: "Subsets, permutations, combinations, N-queens, pruning.",
  kind: "lesson",
  story:
    "Backtracking is DFS with an undo step. It is how you search a space of possibilities without committing to a bad branch.",
  chapters: [
    {
      slug: "recursion-patterns",
      title: "Recursion patterns",
      lessonSlug: "recursion-patterns",
    },
    {
      slug: "subsets-permutations",
      title: "Subsets & permutations",
      lessonSlug: "subsets-and-permutations",
    },
    { slug: "backtracking", title: "Backtracking", lessonSlug: "backtracking" },
  ],
  lessons: [
    {
      slug: "recursion-patterns",
      title: "Recursion patterns",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A permission system stores rules as nested groups: a group contains rules and other groups, to arbitrary depth. Two operations are needed. "Does this user have permission X?" walks down only the branches that could contain it. "How many rules are in this group?" must visit everything below. Both are naturally recursive, and both fail in the same way when the input is deeper than the call stack.</p>
            <p>The second operation in the same service generates every combination of feature flags a customer could enable. That is not a walk over existing structure — it is a search over a space that does not exist yet, and its size is exponential. The recursion template is the same; what changes is whether the tree is given or constructed, and that difference decides whether the cost is the input size or the output size.</p>
          `,
        },
        {
          kind: "concept",
          title: "The anatomy: base case, progress, combine",
          body: `
            <p>Every correct recursive function has three parts. A <em>base case</em> returns without recursing. A <em>progress</em> step makes the argument strictly smaller, so the base case is reachable. A <em>combine</em> step turns the sub-results into the answer. Removing any one of the three gives a function that either loops forever, returns the wrong answer, or overflows the stack.</p>
            <p>Trace <code>sumTo(4)</code>, defined as <code>n ≤ 0 ? 0 : n + sumTo(n − 1)</code>. The calls nest as <code>4 + (3 + (2 + (1 + (0))))</code>; the base case returns 0, and the additions unwind from the inside out: 1, 3, 6, 10. At the deepest point there are five frames on the stack, and each frame holds its own <code>n</code>. Nothing is shared, which is why the same function can be called recursively without corrupting outer state.</p>
            <p>The permission walk has the same shape but a different combine. <code>count(group)</code> returns 1 for a rule, and <code>1 + Σ count(child)</code> for a group — the base case is the leaf, the progress is moving to a child, and the combine is a sum. <code>hasPermission(group, x)</code> returns a boolean and can short-circuit: if the left subtree answers true, the right subtree is never visited. Short-circuiting is a property of the combine step, not of recursion itself, and it is where most of the practical speed comes from.</p>
            <p>The base case must be checked before any work that assumes a non-empty structure. A permission walk that reads <code>group.children</code> before testing for a rule crashes on every leaf, and the crash appears only at the bottom of the tree — far from the function's entry point.</p>
          `,
        },
        {
          kind: "concept",
          title: "Search trees: recursion that builds its own input",
          body: `
            <p>Generating subsets is recursion over a decision tree rather than over stored data. At each index there are two choices — include the element or exclude it — and the answer is recorded at every node, not only at the leaves, because every partial selection is itself a subset.</p>
            <p>The include/exclude formulation branches twice per element and records only at the leaves, which yields the same four sets but makes the empty set easy to record twice — once for each exclusion path that reaches the bottom. The loop formulation avoids that: record the current selection, then for each <code>j</code> from the current start to the end, push <code>a[j]</code>, recurse from <code>j + 1</code>, and pop. For <code>[1, 2]</code> it records <code>[]</code>, then <code>[1]</code>, then <code>[1, 2]</code>, then <code>[2]</code> — four subsets, each exactly once.</p>
            <p>The include/exclude version reaches the same four sets but records at the leaves only, and it must skip the empty path carefully to avoid duplicates. Both are correct; the loop version is easier to extend to "subsets of size k" and to duplicate handling, which is why it is the standard template.</p>
            <p>The recursion tree for <code>n</code> elements has <code>2<sup>n</sup></code> leaves in the include/exclude form — one per subset — and <code>2<sup>n+1</sup> − 1</code> calls in total, because each level doubles the number of calls. That is the cost of the search, independent of how the results are stored. Generating <code>2<sup>n</sup></code> subsets cannot be faster than <code>2<sup>n</sup></code>, which is why the complexity is called output-sensitive rather than inefficient.</p>
          `,
        },
        {
          kind: "concept",
          title: "The call stack is the state",
          body: `
            <p>Each pending call holds its own arguments and locals. In the subsets loop, the shared <code>cur</code> array is the one piece of state that is not per-frame: pushing before the recursive call and popping after it is what keeps the array equal to the current path. Forget the pop and the array keeps growing across siblings; copy the array reference into the result without cloning and every recorded subset ends up pointing at the same, eventually empty, array.</p>
            <p>Depth is the other constraint. The stack holds one frame per level, so a recursion over a linked list of a million nodes overflows long before it finishes. JavaScript engines do not guarantee tail-call optimisation, so writing the recursive call in tail position does not save the frame. Explicit stacks convert the depth into heap memory, which is larger but still finite; the iteration is then the programmer's responsibility.</p>
            <p>The permission walk has a natural depth bound — the nesting depth of the groups — which is usually small. The subset generator's depth is the array length, which can be large. The same template is safe for one and dangerous for the other, so the input's shape, not the code's shape, decides whether recursion is appropriate.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Summing a list recursively is <code>O(n)</code> time and <code>O(n)</code> stack. The permission walk is <code>O(n)</code> time and <code>O(d)</code> stack, where <code>d</code> is the nesting depth. Subsets are <code>O(n · 2<sup>n</sup>)</code> time once the copying of each result is counted, and <code>O(n)</code> stack. The <code>n</code> factor is easy to miss: each of the <code>2<sup>n</sup></code> results is a distinct array of up to <code>n</code> elements, so the output itself has <code>n · 2<sup>n</sup></code> entries.</p>
            <p>Memoisation changes the cost only when subproblems repeat. <code>sumTo</code> has no repeated subproblems, so a cache adds overhead and changes nothing. Naive Fibonacci recomputes the same values exponentially many times; caching each result once turns <code>O(φ<sup>n</sup>)</code> into <code>O(n)</code>. Recognising overlap is the prerequisite for dynamic programming, and the recursion tree is where it is visible: two branches that call the same argument are the signal.</p>
            <p>The failures are predictable. A missing base case overflows the stack. A progress step that does not shrink the argument loops forever. Mutating shared state without undoing it corrupts sibling branches. Recording a reference instead of a copy makes every result the same object. And computing the same subproblem from both branches without a cache is the exponential blow-up that memoisation exists to fix.</p>
          `,
        },
        {
          kind: "visual",
          title: "Recursive call stack grows downward",
          frames: [
            {
              id: "f1",
              kind: "stack",
              caption:
                "Recursive sum(3) waits for sum(2), which waits for sum(1): the call stack grows with each pending frame and shrinks on the way out.",
              state: {
                kind: "stack",
                values: [10, 20, 30],
                highlight: 0,
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Recursive sum and subsets",
          language: "javascript",
          starter: `function sumTo(n) {
  // TODO: base case n <= 0, otherwise n + sumTo(n - 1).
  return 0;
}

function subsets(nums) {
  const res = [];
  function dfs(start, cur) {
    // TODO: record a copy of cur, then branch on each remaining index.
  }
  dfs(0, []);
  return res;
}

console.log(sumTo(5));
console.log(subsets([1, 2, 3]));`,
          solution: `function sumTo(n) {
  if (n <= 0) return 0;
  return n + sumTo(n - 1);
}

function subsets(nums) {
  const res = [];
  function dfs(start, cur) {
    res.push([...cur]);
    for (let j = start; j < nums.length; j++) {
      cur.push(nums[j]);
      dfs(j + 1, cur);
      cur.pop();
    }
  }
  dfs(0, []);
  return res;
}

console.log(sumTo(5)); // 15
console.log(subsets([1, 2, 3])); // [[], [1], [1,2], [1,2,3], [1,3], [2], [2,3], [3]]`,
          tests: [
            { input: "sumTo(0)", expected: "0" },
            { input: "sumTo(1)", expected: "1" },
            { input: "sumTo(5)", expected: "15" },
            { input: "sumTo(100)", expected: "5050" },
            { input: "subsets([])", expected: "[[]]" },
            { input: "subsets([1])", expected: "[[],[1]]" },
            { input: "subsets([1,2])", expected: "[[],[1],[1,2],[2]]" },
            { input: "subsets([1,2,3]).length", expected: "8" },
            { input: "subsets([1,2,3])[3]", expected: "[1,2,3]" },
            { input: "subsets([1,2,3])[7]", expected: "[3]" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Name the base case, the progress step and the combine step in `subsets`. Then explain why copying `cur` at record time is required even though the array is restored after every branch.",
        },
        {
          kind: "recap",
          points: [
            "Every recursion needs a base case, a strictly smaller argument, and a combine step.",
            "Backtracking records at every node and undoes the choice after each branch.",
            "Depth is the stack cost; a million-node chain overflows where a shallow tree does not.",
            "Memoisation only helps when subproblems repeat; subsets have none.",
          ],
        },
      ],
      sources: [
        {
          label: "Tech Interview Handbook — Recursion",
          url: "https://www.techinterviewhandbook.org/algorithms/recursion/",
        },
        {
          label: "VisuAlgo — Recursion",
          url: "https://visualgo.net/en/recursion",
        },
      ],
      attribution:
        "Synthesis of the Tech Interview Handbook's recursion material and VisuAlgo's recursion visualisation, with the output-sensitive cost derived here.",
    },
    {
      slug: "subsets-and-permutations",
      title: "Subsets & permutations",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A device provisioning service must try every ordering of four firmware steps to find one that satisfies a dependency constraint. Four steps give 24 orderings — trivial. Twelve steps give 479 million, which no amount of hardware will enumerate. Separately, the same service generates every subset of optional modules, and twelve modules give 4,096 subsets, which is manageable.</p>
            <p>Subsets and permutations are the two canonical exponential enumeration problems, and they differ by a factor of roughly <code>n!</code> versus <code>2<sup>n</sup></code>. Both use the same backtracking template, but the bookkeeping is different: subsets choose "which elements come after this one", permutations choose "which element goes in this position". Getting that distinction wrong is why one solution produces duplicates and the other misses orderings entirely.</p>
          `,
        },
        {
          kind: "concept",
          title: "Subsets: order within a result does not matter",
          body: `
            <p>The subset template fixes an order on the input and only ever chooses elements after the current start index. That rule is what makes each subset appear exactly once: <code>[1, 3]</code> is generated from start index 0 picking 1 and then 3, and never from picking 3 and then 1, because after picking 3 the start is 3's index and 1 is behind it.</p>
            <p>Trace <code>[1, 2, 3]</code>. Record <code>[]</code>. From start 0: pick 1 → record <code>[1]</code>; from start 1: pick 2 → record <code>[1,2]</code>; from start 2: pick 3 → record <code>[1,2,3]</code>, unwind; back at start 1, pick 3 → record <code>[1,3]</code>, unwind; back at start 0, pick 2 → record <code>[2]</code>; pick 3 → record <code>[2,3]</code>; back at start 0, pick 3 → record <code>[3]</code>. Eight results, each once.</p>
            <p>The count is <code>2<sup>n</sup></code> because each element is independently in or out, and the recursion tree has one node per subset. The work is not just <code>2<sup>n</sup></code> calls: every recorded subset is copied, so the total output size is <code>Σ<sub>k</sub> k · C(n, k) = n · 2<sup>n−1</sup></code> entries. That factor of <code>n</code> is the difference between "8 subsets" and "8 arrays averaging two elements".</p>
            <p>Duplicate values need the sorted-skip rule: sort the input, and at each level skip an element equal to the previous one when the previous was not chosen (<code>j &gt; start &amp;&amp; nums[j] === nums[j − 1]</code>). Without the sort, equal values are not adjacent and the skip never fires; without the skip, <code>[1, 1]</code> produces the subset <code>[1]</code> twice from two different positions.</p>
          `,
        },
        {
          kind: "concept",
          title: "Permutations: order is the result",
          body: `
            <p>A permutation is an ordering, so the "only choose later elements" rule is wrong — every unused element is a legal next choice. The standard implementation keeps a <code>used</code> boolean array: at each depth, iterate all indices, skip the used ones, mark the chosen one used, recurse, then unmark.</p>
            <p>Trace <code>[1, 2]</code>. Depth 0 picks 1, marks it. Depth 1 picks 2, marks it. Depth 2 has no unused elements, so record <code>[1, 2]</code>. Unmark 2, return. Unmark 1. Depth 0 picks 2, then 1, records <code>[2, 1]</code>. Two permutations, and the recursion tree has <code>n!</code> leaves because the first choice has <code>n</code> options, the second <code>n − 1</code>, and so on.</p>
            <p>The swap-based variant avoids the <code>used</code> array by swapping the chosen element into the current position and recursing on the suffix. It uses <code>O(1)</code> extra state per level but mutates the input array, which is unacceptable if the caller still needs it. The <code>used</code> version copies nothing and is easier to reason about, which is why it is the safer default in an interview.</p>
            <p>Duplicate values need a different skip: after sorting, skip index <code>i</code> when <code>i &gt; 0 &amp;&amp; nums[i] === nums[i − 1] &amp;&amp; !used[i − 1]</code>. The last clause is the subtle part. If the equal predecessor is already used, this occurrence is the one that continues the current prefix and must be allowed; if it is not used, an identical prefix was already explored at this level and this branch is a duplicate.</p>
          `,
        },
        {
          kind: "concept",
          title: "Counting the search, not just the answers",
          body: `
            <p>Subsets visit <code>2<sup>n</sup></code> nodes and produce <code>2<sup>n</sup></code> results; permutations visit about <code>e · n!</code> nodes and produce <code>n!</code> results. The node count for permutations is larger than the leaf count because every internal prefix is a call, and the sum <code>Σ<sub>k=0</sub><sup>n</sup> n!/(n−k)!</code> is bounded by <code>e · n!</code>.</p>
            <p>That constant matters at the boundary. For <code>n = 10</code>, <code>10! = 3.6</code> million leaves and about 9.9 million calls. For <code>n = 12</code>, <code>12! = 479</code> million leaves — the point where enumeration stops being viable and a constraint solver or a different formulation is required. The algorithm is correct at every <code>n</code>; the machine is not.</p>
            <p>The pruning question is whether a partial prefix can be rejected early. For plain subsets and permutations there is nothing to prune — every partial selection extends to a valid result. For "permutations that satisfy a dependency", a prefix that violates a constraint can be cut immediately, and that is where backtracking earns its name. Recognising that the unpruned version has no early exit is useful: it tells you the only lever left is a different algorithm.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Subsets: <code>O(n · 2<sup>n</sup>)</code> time including output, <code>O(n)</code> stack. Permutations: <code>O(n · n!)</code> time including the copy of each result, <code>O(n)</code> stack. Both are output-sensitive: an algorithm that must emit <code>n!</code> arrays cannot run faster than the size of those arrays, and quoting <code>O(n!)</code> without the <code>n</code> understates the copying by a factor of the array length.</p>
            <p>Failure one: recording <code>cur</code> instead of <code>[...cur]</code>. Every result then references the same array, which is empty by the time the caller inspects it. Failure two: forgetting the undo in either the subset loop or the permutation <code>used</code> array, which leaks state into sibling branches. Failure three: applying the subset "start index" rule to permutations, which drops every ordering that revisits an earlier position.</p>
            <p>Failure four: duplicate handling without sorting. The skip compares adjacent values, and unsorted input does not place equal values next to each other, so the skip fires unpredictably. Failure five: the permutation skip using <code>used[i − 1]</code> instead of <code>!used[i − 1]</code>, which inverts the rule and removes the valid orderings while keeping the duplicates.</p>
            <p>Failure six is assuming the result count. <code>subsets([])</code> is one result — the empty subset — not zero. <code>permute([])</code> is also one result, the empty permutation, depending on convention; the tests here pin it to one. An early return on empty input changes the contract, and downstream code that expects the empty case to be a result will silently drop it.</p>
          `,
        },
        {
          kind: "visual",
          title: "Permutation search tree",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Backtracking over permutations: pick each position in turn and recurse; [1,2,3] is one permutation of the choices explored in order.",
              state: {
                kind: "array",
                values: [1, 2, 3],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Permutations, with and without duplicates",
          language: "javascript",
          starter: `function permute(nums) {
  const res = [];
  // TODO: used array, choose an unused index at each depth.
  return res;
}

function permuteUnique(nums) {
  // TODO: sort, then skip a duplicate whose predecessor is unused.
  return [];
}

console.log(permute([1, 2, 3]).length);
console.log(permuteUnique([1, 1, 2]));`,
          solution: `function permute(nums) {
  const res = [];
  const used = new Array(nums.length).fill(false);
  const cur = [];
  function dfs() {
    if (cur.length === nums.length) {
      res.push([...cur]);
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      cur.push(nums[i]);
      dfs();
      cur.pop();
      used[i] = false;
    }
  }
  dfs();
  return res;
}

function permuteUnique(nums) {
  const sorted = [...nums].sort((a, b) => a - b);
  const res = [];
  const used = new Array(sorted.length).fill(false);
  const cur = [];
  function dfs() {
    if (cur.length === sorted.length) {
      res.push([...cur]);
      return;
    }
    for (let i = 0; i < sorted.length; i++) {
      if (used[i]) continue;
      if (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1]) continue;
      used[i] = true;
      cur.push(sorted[i]);
      dfs();
      cur.pop();
      used[i] = false;
    }
  }
  dfs();
  return res;
}

console.log(permute([1, 2, 3]).length); // 6
console.log(permuteUnique([1, 1, 2])); // [[1,1,2],[1,2,1],[2,1,1]]`,
          tests: [
            { input: "permute([]).length", expected: "1" },
            { input: "permute([1]).length", expected: "1" },
            { input: "permute([1,2,3]).length", expected: "6" },
            { input: "permute([1,2,3])[0]", expected: "[1,2,3]" },
            { input: "permute([1,2])", expected: "[[1,2],[2,1]]" },
            { input: "permuteUnique([1,1,2]).length", expected: "3" },
            {
              input:
                "permuteUnique([1,1,2]).some(p => p[0] === 1 && p[1] === 2 && p[2] === 1)",
              expected: "true",
            },
            {
              input:
                "permuteUnique([1,1,2]).some(p => p[0] === 2 && p[1] === 1 && p[2] === 1)",
              expected: "true",
            },
            { input: "permuteUnique([1,1,1]).length", expected: "1" },
            { input: "permuteUnique([1,2,3]).length", expected: "6" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why subsets use a start index but permutations use a used array. Then state why the permutation duplicate rule needs `!used[i-1]` while the subset rule does not.",
        },
        {
          kind: "recap",
          points: [
            "Subsets choose only later elements, so each subset is produced once; permutations choose any unused element.",
            "Subsets cost O(n·2^n) with output, permutations O(n·n!).",
            "Duplicates require sorting first; the two skip rules differ because the generators differ.",
            "Copy the current path when recording and undo every choice after the branch.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Generating Combinations",
          url: "https://cp-algorithms.com/combinatorics/generating_combinations.html",
        },
        {
          label: "GeeksforGeeks — Backtracking to Find All Subsets",
          url: "https://www.geeksforgeeks.org/backtracking-to-find-all-subsets/",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' combination generation and GeeksforGeeks' subset backtracking walkthrough, with the duplicate rules derived here.",
    },
    {
      slug: "backtracking",
      title: "Backtracking problems",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An exam scheduler must place one invigilator per row of a grid so that no two share a column or a diagonal — the N-Queens constraint. A second feature selects which add-on services to bundle to hit an exact monthly price, where each service can be chosen more than once. Both are searches over combinations, and both are hopeless without pruning: the unpruned N-Queens tree has <code>n!</code> leaves, and the unpruned bundle search has a branch for every price step.</p>
            <p>What separates a backtracking solution that finishes from one that times out is not the template — it is the constraint check and where it runs. Checking a placement after building a full candidate wastes the entire subtree; checking it at the moment of placement cuts that subtree off at its root. The state needed for the check is the lesson.</p>
          `,
        },
        {
          kind: "concept",
          title: "N-Queens: three sets encode every attack",
          body: `
            <p>Place queens row by row. A placement at <code>(r, c)</code> is legal if column <code>c</code> is unused, diagonal <code>r + c</code> is unused, and anti-diagonal <code>r − c</code> is unused. Those three keys capture every attack: two queens share a column when <code>c</code> matches, share a main diagonal when <code>r + c</code> matches, and share an anti-diagonal when <code>r − c</code> matches.</p>
            <p>Trace 4-Queens. Row 0, column 0: legal, place. Row 1: column 2 is legal (<code>1 + 2 = 3</code>, <code>1 − 2 = −1</code>, both new), place. Row 2: column 0 conflicts with column 0; column 1 has <code>2 + 1 = 3</code>, conflicting with row 1's diagonal; column 2 conflicts with column 2; column 3 has <code>2 − 3 = −1</code>, conflicting with row 1's <code>−1</code>. No legal column, so backtrack. Row 1, column 3: legal, place. Row 2, column 1: legal, place. Row 3: column 0 has <code>3 + 0 = 3</code>, conflicting with row 2's <code>3</code>; column 2 has <code>3 − 2 = 1</code>, conflicting with row 2's <code>1</code>; columns 1 and 3 are taken. Dead end, backtrack. Row 2, column 2 conflicts with row 1's column 3? No, column 2 is free, but <code>2 + 2 = 4</code> conflicts with row 1's <code>4</code>. Row 2, column 3 conflicts with column 3. Row 1 is exhausted, so backtrack to row 0 and try column 1.</p>
            <p>With row 0 at column 1: row 1 column 3, row 2 column 0, row 3 column 2 is legal, giving <code>[1, 3, 0, 2]</code>. Continuing the search finds the mirror <code>[2, 0, 3, 1]</code>, and the total is 2. The trace shows the value of the sets: each row tries at most four columns, and most are rejected in constant time, rather than building a board and scanning it.</p>
          `,
        },
        {
          kind: "concept",
          title: "Combination sum: reuse and prune",
          body: `
            <p>The bundle problem allows the same service repeatedly, so the recursive call keeps the current start index instead of advancing it: <code>dfs(i, remaining − candidates[i])</code>, not <code>i + 1</code>. Advancing would generate each bundle once per ordering, and would miss bundles that need two of the same service.</p>
            <p>Trace <code>[2, 3, 6, 7]</code>, target 7, sorted. Start 0 picks 2, remaining 5; picks 2, remaining 3; picks 2, remaining 1 — the next candidate 3 exceeds 1, so break; picks 3, remaining 0, record <code>[2, 2, 3]</code>; back at remaining 3, candidate 6 exceeds 3, break. Back at remaining 5, candidate 3 gives remaining 2, next candidate 3 exceeds 2, break. Back at start 0, candidate 3 gives remaining 4; candidate 3 gives remaining 1, break; candidate 6 exceeds 4, break. Candidate 6 gives remaining 1, break. Candidate 7 gives remaining 0, record <code>[7]</code>. Two results.</p>
            <p>The break is only valid because the candidates are sorted. Unsorted input cannot break on the first too-large candidate, because a later candidate might be smaller; it can only continue, which explores the whole subtree. Sorting costs <code>O(n log n)</code> once and prunes every branch thereafter, which is the cheapest optimisation in the algorithm.</p>
            <p>The other necessary prune is the negative check: if <code>remaining &lt; 0</code>, return immediately. With positive candidates and the sorted break, that check is redundant — the break fires first — but it is what makes the function correct if the input can contain negatives or zero, where the break's monotonicity does not hold.</p>
          `,
        },
        {
          kind: "concept",
          title: "Undo discipline",
          body: `
            <p>Backtracking is depth-first search over choices, and every choice mutates shared state. The rule is that the state must be identical before and after each branch: mark, recurse, unmark. In N-Queens that means adding to the three sets before the recursive call and deleting from all three after it. Missing one delete leaves a column or diagonal permanently occupied, and the search silently loses solutions rather than crashing.</p>
            <p>The symmetric bug is deleting before the recursive call returns — for example, unmarking inside the loop before recursing. The child then sees a board that does not include its own queen, and the constraint checks pass when they should fail. The code still produces full boards; they are just invalid ones, which is why the failure survives casual testing.</p>
            <p>Prefer adding and removing in the same function, adjacent to the recursive call, rather than spreading the mutation across helpers. A helper that adds without a matching remove is the most common source of state leaks, and it is invisible in review because each function looks locally correct.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>N-Queens: the unpruned tree is <code>n!</code> leaves; the column and diagonal sets cut it to roughly the number of partial solutions, which for <code>n = 8</code> is about 15,000 nodes and 92 solutions. Time is output-sensitive in the number of partial boards explored, and space is <code>O(n)</code> for the sets plus the recursion. Combination sum: the tree is bounded by <code>target / min(candidate)</code> depth and branches by the candidate count; the worst case is exponential in the target, and pruning is what makes realistic inputs tractable.</p>
            <p>Failure one: forgetting to unmark one of the three N-Queens sets. Failure two: using a single set for both diagonals. The keys <code>r + c</code> and <code>r − c</code> live in different ranges and can collide across the two families — a main diagonal with key 3 and an anti-diagonal with key 3 are unrelated, so sharing a set rejects legal placements.</p>
            <p>Failure three: advancing the start index in combination sum, which forbids reuse. Failure four: breaking without sorting, which prunes a branch that might still contain a solution. Failure five: a base case that records when <code>remaining ≤ 0</code> instead of <code>=== 0</code>, which records negative remainders as if they were exact hits.</p>
            <p>Failure six: assuming the first solution found is the only one. N-Queens with <code>n = 4</code> has two solutions, and a function that returns after the first is answering a different question. The count and the enumeration must be separate decisions, and the tests pin the count for exactly this reason.</p>
          `,
        },
        {
          kind: "visual",
          title: "Backtracking decision stack",
          frames: [
            {
              id: "f1",
              kind: "stack",
              caption:
                "Backtracking: push the candidate onto the decision stack, recurse, then pop on failure — the stack of choices is what the algorithm walks.",
              state: {
                kind: "stack",
                values: [2, 3, 6, 7],
                highlight: 0,
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Combination sum and N-Queens count",
          language: "javascript",
          starter: `function combinationSum(candidates, target) {
  const res = [];
  // TODO: sort, dfs(start, remaining, cur), reuse index i, break when too large.
  return res;
}

function countNQueens(n) {
  // TODO: row by row with column, r+c and r-c sets.
  return 0;
}

console.log(combinationSum([2, 3, 6, 7], 7));
console.log(countNQueens(4));`,
          solution: `function combinationSum(candidates, target) {
  const sorted = [...candidates].sort((a, b) => a - b);
  const res = [];
  function dfs(start, remaining, cur) {
    if (remaining === 0) {
      res.push([...cur]);
      return;
    }
    for (let i = start; i < sorted.length; i++) {
      if (sorted[i] > remaining) break;
      cur.push(sorted[i]);
      dfs(i, remaining - sorted[i], cur);
      cur.pop();
    }
  }
  dfs(0, target, []);
  return res;
}

function countNQueens(n) {
  const cols = new Set();
  const diag = new Set();
  const anti = new Set();
  let count = 0;
  function place(row) {
    if (row === n) {
      count++;
      return;
    }
    for (let col = 0; col < n; col++) {
      const d = row + col;
      const a = row - col;
      if (cols.has(col) || diag.has(d) || anti.has(a)) continue;
      cols.add(col);
      diag.add(d);
      anti.add(a);
      place(row + 1);
      cols.delete(col);
      diag.delete(d);
      anti.delete(a);
    }
  }
  place(0);
  return count;
}

console.log(combinationSum([2, 3, 6, 7], 7)); // [[2,2,3],[7]]
console.log(countNQueens(4)); // 2`,
          tests: [
            { input: "combinationSum([2,3,6,7], 7).length", expected: "2" },
            { input: "combinationSum([2,3,6,7], 7)[0]", expected: "[2,2,3]" },
            { input: "combinationSum([2,3,5], 8).length", expected: "3" },
            { input: "combinationSum([2], 1).length", expected: "0" },
            { input: "combinationSum([1], 1)", expected: "[[1]]" },
            { input: "combinationSum([7], 7)", expected: "[[7]]" },
            { input: "countNQueens(1)", expected: "1" },
            { input: "countNQueens(2)", expected: "0" },
            { input: "countNQueens(3)", expected: "0" },
            { input: "countNQueens(4)", expected: "2" },
            { input: "countNQueens(8)", expected: "92" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Derive why the column, `r + c` and `r − c` sets cover every queen attack. Then explain why combination sum passes `i` rather than `i + 1` to the recursive call.",
        },
        {
          kind: "recap",
          points: [
            "Backtracking is DFS plus undo; the state must be identical before and after each branch.",
            "N-Queens needs three sets: columns, r+c diagonals and r−c anti-diagonals.",
            "Combination sum reuses the current index and prunes with a sorted break.",
            "Pruning at the moment of choice is what turns n! enumeration into a tractable search.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Generating Combinations",
          url: "https://cp-algorithms.com/combinatorics/generating_combinations.html",
        },
        {
          label: "GeeksforGeeks — N-Queens Problem",
          url: "https://www.geeksforgeeks.org/n-queen-problem-backtracking-3/",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' combination generation and GeeksforGeeks' N-Queens backtracking walkthrough, with the three-set encoding and pruning argument derived here.",
    },
  ],
  interviewByte: {
    shape: "Generate all subsets of a set.",
    strongAnswer:
      "DFS: at each index, include or exclude. O(2ⁿ) time and space. Handle duplicates by sorting.",
    trap: "Mutating the current array without copying (push/pop) or forgetting to copy on record.",
  },
  recap: [
    "Backtracking = DFS + undo.",
    "Subsets O(2ⁿ), permutations O(n!).",
    "Prune invalid branches early.",
  ],
  attribution:
    "Synthesis of Tech Interview Handbook, VisuAlgo, CP-Algorithms and GeeksforGeeks.",
};
