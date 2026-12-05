import type { DsaModule } from "../types";

export const dynamicProgrammingModule: DsaModule = {
  slug: "dynamic-programming",
  order: 16,
  part: 3,
  partTitle: "Advanced",
  title: "Dynamic Programming",
  description: "Memoization, tabulation, 1D/2D DP, knapsack, LCS, LIS.",
  kind: "lesson",
  story:
    "DP is recursion with a memory. If a recursive solution recomputes the same subproblem, DP makes it fast.",
  chapters: [
    { slug: "dp-basics", title: "DP basics", lessonSlug: "dp-basics" },
    { slug: "1d-dp", title: "1D DP", lessonSlug: "one-d-dp" },
    { slug: "2d-dp", title: "2D DP", lessonSlug: "two-d-dp" },
    { slug: "knapsack", title: "Knapsack", lessonSlug: "knapsack" },
  ],
  lessons: [
    {
      slug: "dp-basics",
      title: "DP basics",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A checkout service prices orders in a currency with coin denominations <code>[1, 3, 4]</code>. It must return the fewest coins that make any amount. The obvious recursive implementation tries every coin at every step and takes the minimum. For an amount of 40 it visits the same amounts thousands of times, and the call count grows exponentially in the amount. The machine is not slow; the algorithm is repeating work it has already done.</p>
            <p>The fix is not a faster loop. It is a table. Store the answer for each amount after computing it once, and the recursion tree collapses from exponential to linear. That is dynamic programming, and this lesson derives when it applies, the two ways to build the table, and the cost model that lets you predict the result before writing code.</p>
          `,
        },
        {
          kind: "concept",
          title: "The recursion tree repeats itself",
          body: `
            <p>Naive Fibonacci is the smallest example. <code>fib(5)</code> calls <code>fib(4)</code> and <code>fib(3)</code>; <code>fib(4)</code> calls <code>fib(3)</code> and <code>fib(2)</code>. The <code>fib(3)</code> subtree is computed twice, and the duplication compounds: <code>fib(10)</code> makes 177 calls for only 11 distinct values, and <code>fib(40)</code> makes over 300 million. The call count is <code>2·F(n+1) - 1</code>, which grows as <code>φ^n</code> with <code>φ ≈ 1.618</code> — the same golden ratio that appears in the closed form.</p>
            <p>A subproblem is the pair of (the question, its inputs). Here the question is "what is fib of k" and the input is <code>k</code>, so there are <code>n + 1</code> distinct subproblems. The overlap is the whole problem: the same <code>k</code> is reached by many paths. When subproblems do not overlap, caching changes nothing, and the algorithm is ordinary divide-and-conquer. Merge sort splits an array into disjoint halves; no subarray is sorted twice. That is the dividing line.</p>
            <p>Count the states before writing the recurrence. If the count is small and each state is reached many times, DP applies. If the states are distinct and each is visited once, you have a tree, not a DAG, and memoization is dead weight.</p>
          `,
        },
        {
          kind: "concept",
          title: "Memoization: cache on the way down",
          body: `
            <p>Memoization keeps the recursive shape and adds a map keyed by the state. On entry, check the map; on exit, write the answer. Each state is computed once, so the cost becomes the number of states times the work per state: <code>O(states × transitions)</code>. For Fibonacci that is <code>O(n)</code> time and <code>O(n)</code> space, a change from exponential to linear without altering a line of the recurrence.</p>
            <p>Trace <code>fib(5)</code> with a memo. The call goes down the left spine to <code>fib(1)</code> and <code>fib(0)</code>, which return immediately. Returning up, <code>fib(2)</code> stores 1, <code>fib(3)</code> stores 2, <code>fib(4)</code> stores 3. When the right branch asks for <code>fib(3)</code>, the map answers in constant time and the entire subtree is skipped. The call count falls from 15 to single digits for <code>fib(5)</code>, and the gap widens with <code>n</code>.</p>
            <p>Two costs are hidden in that description. The first is the key: the map must be keyed by everything the answer depends on. In grid problems that is a pair, in knapsack it is (item index, remaining capacity). Forget one component and two different subproblems collide, returning a wrong answer that looks plausible. The second is depth: memoization does not reduce the recursion depth, so a path of 100,000 states still overflows the JavaScript stack. Tabulation exists partly to remove that limit.</p>
          `,
        },
        {
          kind: "concept",
          title: "Tabulation: fill in dependency order",
          body: `
            <p>Tabulation asks the same questions bottom-up. Allocate a table with one cell per state, fill the base cases, then iterate the states in an order where every dependency is already computed. For Fibonacci the order is simply <code>0, 1, 2, ... n</code>, and because each state depends only on the previous two, two variables replace the table — <code>O(1)</code> space.</p>
            <p>The iteration order is the state graph's topological order. If <code>dp[i]</code> depends on <code>dp[i-1]</code>, increasing <code>i</code> is safe. If it depends on <code>dp[i+1]</code>, the loop must run backwards. In two dimensions the order is usually row-major, but only if every dependency is above or to the left; a recurrence that reaches down or right needs a different order or a different state definition. Getting this wrong does not throw — it silently reads zeros and returns a smaller answer.</p>
            <p>Tabulation stores every state, including ones the answer never needs, so it can do more work than memoization on a sparse state space. In exchange it has no recursion depth limit, no hash overhead, and predictable memory. The two forms are interchangeable in correctness; the choice is a measurement, not a principle.</p>
            <p>The four questions to answer before any code: what is the state, what is the transition, what are the base cases, and which cell holds the answer. A solution that cannot state all four in one sentence each is not ready to be typed.</p>
          `,
        },
        {
          kind: "concept",
          title: "Recognising DP, and what it is not",
          body: `
            <p>DP applies when a problem has <em>optimal substructure</em> — an optimal answer can be assembled from optimal answers to subproblems — and <em>overlapping subproblems</em> — the same subproblem recurs. The first property makes the recurrence valid; the second makes caching worthwhile. Greedy also has optimal substructure but commits to one choice without exploring alternatives; DP explores every choice and takes the best. That is why greedy needs a proof and DP needs only a correct recurrence.</p>
            <p>Backtracking is the third relative. It explores a decision tree and prunes branches that cannot succeed. DP is what you get when the branches merge: instead of exploring the same state through many paths, you compute it once and reuse it. A backtracking solution with memoization is DP; without it, the exponential worst case remains.</p>
            <p>The coin-change example makes the difference concrete. Greedy takes 4 for amount 6, then 1 and 1, for three coins. DP computes <code>dp[6] = min(dp[5] + 1, dp[3] + 1, dp[2] + 1) = 2</code>, finding 3 + 3. The recurrence tries every coin, so it cannot be fooled by a locally attractive choice.</p>
            <p>What DP is not: a licence to tabulate without a recurrence, or a guarantee of polynomial time. The number of states can be exponential — the travelling-salesman DP has <code>2^n · n</code> states — and the table then costs more than the search it replaced. Complexity is states × transitions, and both factors must be counted honestly.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Fibonacci: <code>O(n)</code> time, <code>O(1)</code> space with rolling variables. Coin change on amount <code>A</code> with <code>c</code> coins: <code>O(A·c)</code> time, <code>O(A)</code> space. The general formula is states × transitions, with space equal to the number of states unless a rolling dimension can be discarded.</p>
            <p>The first failure is an incomplete state. A DP for "minimum coins" keyed only by amount is fine; one for "number of distinct sequences" needs the last coin as well, or it counts permutations it should not. If two inputs produce the same key but different answers, the state is wrong and no amount of testing will make it right.</p>
            <p>The second is a missing or misplaced base case. <code>dp[0] = 0</code> is right for coin change because zero coins make zero; it is wrong for a problem where doing nothing is illegal. Base cases encode the problem's boundary, not a convenient default. The third is iteration order, which reads uninitialised cells and returns plausible garbage.</p>
            <p>The fourth is mutation. A memo keyed by an array reference, or a table reused across calls without clearing, leaks answers between test cases. The fifth is space: a 10,000 × 10,000 table is 100 million cells, and the recurrence may only need two rows. Derive the space bound before allocating, not after the process is killed.</p>
          `,
        },
        {
          kind: "visual",
          title: "From recursion tree to memo table",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Memoization stores one answer per subproblem, so fib(10) = 34 + 21 = 55 with each state computed once, not recomputed per path.",
              state: {
                kind: "array",
                values: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55],
                highlight: [10],
              },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "Base cases fib(0) = 0 and fib(1) = 1; the recurrence builds the rest in dependency order.",
              state: {
                kind: "array",
                values: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55],
                highlight: [0],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Memoized Fibonacci and coin change",
          language: "javascript",
          starter: `function fibMemo(n, memo = new Map()) {
  // TODO: recurse, but return a cached value when the state is known.
  return 0;
}

function coinChange(coins, amount) {
  // TODO: dp[a] = fewest coins for a; -1 when impossible.
  return -1;
}

console.log(fibMemo(10));
console.log(coinChange([1, 3, 4], 6));`,
          solution: `function fibMemo(n, memo = new Map()) {
  if (n <= 1) return n;
  if (memo.has(n)) return memo.get(n);
  const value = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
  memo.set(n, value);
  return value;
}

function coinChange(coins, amount) {
  const dp = new Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const coin of coins) {
      if (coin <= a && dp[a - coin] + 1 < dp[a]) {
        dp[a] = dp[a - coin] + 1;
      }
    }
  }
  return dp[amount] === Infinity ? -1 : dp[amount];
}

console.log(fibMemo(10)); // 55
console.log(coinChange([1, 3, 4], 6)); // 2`,
          tests: [
            { input: "fibMemo(0)", expected: "0" },
            { input: "fibMemo(1)", expected: "1" },
            { input: "fibMemo(2)", expected: "1" },
            { input: "fibMemo(10)", expected: "55" },
            { input: "fibMemo(20)", expected: "6765" },
            { input: "fibMemo(30)", expected: "832040" },
            { input: "coinChange([1,3,4], 6)", expected: "2" },
            { input: "coinChange([1,3,4], 11)", expected: "3" },
            { input: "coinChange([2], 3)", expected: "-1" },
            { input: "coinChange([2], 0)", expected: "0" },
            { input: "coinChange([], 5)", expected: "-1" },
            { input: "coinChange([5,7], 1)", expected: "-1" },
            { input: "coinChange([1], 12)", expected: "12" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "State the four DP questions for coin change, then explain why adding the last coin to the state is unnecessary here but necessary for counting ordered sequences. Then give one input where greedy coin change returns more coins than the DP.",
        },
        {
          kind: "recap",
          points: [
            "DP needs optimal substructure and overlapping subproblems; without overlap it is divide-and-conquer.",
            "Memoization caches on the way down; tabulation fills a table in dependency order.",
            "Cost is states × transitions; space is the state count unless a dimension can be rolled.",
            "An incomplete state, a wrong base case, or a wrong iteration order fails silently, not loudly.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Introduction to Dynamic Programming",
          url: "https://cp-algorithms.com/dynamic_programming/intro-to-dp.html",
        },
        {
          label: "Tech Interview Handbook — Dynamic Programming",
          url: "https://www.techinterviewhandbook.org/algorithms/dynamic-programming/",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' DP introduction and the Tech Interview Handbook's DP study guide, with the call-count derivation and the four-question framing written here.",
    },
    {
      slug: "one-d-dp",
      title: "1D DP",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A neighbourhood security service installs sensors in houses along a street. Each sensor has a value, and two adjacent sensors cannot be armed together because their alarms interfere. The service wants the maximum total value from a non-adjacent selection. A second product counts the number of ways to climb a staircase when each step covers one or two stairs. Both answers depend on a single index, and both fit in one dimension of state.</p>
            <p>One-dimensional DP is the workhorse: a sequence of decisions where the current answer depends on a constant number of previous answers. The lesson is less about these two problems than about the discipline they teach — define the state precisely, write the transition so that the base cases are not special-cased later, and check whether the table can collapse into two variables.</p>
          `,
        },
        {
          kind: "concept",
          title: "House robber: state and trace",
          body: `
            <p>Let <code>dp[i]</code> be the maximum value obtainable from houses <code>0..i</code>. At house <code>i</code> there are two choices: skip it, keeping <code>dp[i-1]</code>, or rob it, which forbids <code>i-1</code> and adds <code>dp[i-2] + nums[i]</code>. The recurrence is <code>dp[i] = max(dp[i-1], dp[i-2] + nums[i])</code>, with <code>dp[0] = nums[0]</code> and <code>dp[1] = max(nums[0], nums[1])</code>.</p>
            <p>Trace <code>[2, 7, 9, 3, 1]</code>. <code>dp[0] = 2</code>. <code>dp[1] = max(2, 7) = 7</code>. <code>dp[2] = max(7, 2 + 9) = 11</code>. <code>dp[3] = max(11, 7 + 3) = 11</code>. <code>dp[4] = max(11, 11 + 1) = 12</code>. The answer is 12, from houses 0, 2 and 4: <code>2 + 9 + 1</code>. Note that <code>dp[3]</code> does not increase — the optimal selection skips house 3 — which is why the recurrence must carry the skip branch and not just alternate houses.</p>
            <p>Only the last two values are ever read, so two variables suffice. The rolling form is not an optimisation detail; it is the proof that the state is one-dimensional. If a future constraint needs three previous values, the same argument gives three variables, and so on.</p>
            <p>The empty input is the case that breaks naive code: <code>nums[0]</code> on an empty array is <code>undefined</code>, and <code>max(undefined, 0)</code> is <code>NaN</code>. Return 0 before the loop. A single house returns its value, which the rolling form handles without a special case if both variables start at 0.</p>
          `,
        },
        {
          kind: "concept",
          title: "Climbing stairs and the Fibonacci family",
          body: `
            <p>Let <code>ways[i]</code> be the number of ways to reach step <code>i</code>. The last move was either one step or two, so <code>ways[i] = ways[i-1] + ways[i-2]</code>. The base cases are <code>ways[0] = 1</code> — one way to stand still — and <code>ways[1] = 1</code>. For <code>n = 5</code> the sequence is 1, 1, 2, 3, 5, 8, so the answer is 8.</p>
            <p>The base case is where most wrong answers live. Setting <code>ways[0] = 0</code> makes every result zero, because the recurrence has nothing to build on. Setting <code>ways[2] = 2</code> and starting the loop at 3 hides the same issue for <code>n = 0</code> and <code>n = 1</code>. Define the empty prefix as one way and let the loop run; the special cases disappear.</p>
            <p>Decode ways is the same recurrence with a filter: a digit can be taken alone if it is not zero, and two digits can be taken together if they form 10–26. The state is still one index, but the transition has a condition, and the base case must treat a leading zero as zero ways rather than one. The shape is identical; only the legality test changes.</p>
            <p>This family shows why "1D DP" is a shape and not a difficulty. The recurrence is two terms; the work is in deciding which transitions are legal and which base case makes the empty input coherent.</p>
          `,
        },
        {
          kind: "concept",
          title: "Longest increasing subsequence",
          body: `
            <p>Let <code>dp[i]</code> be the length of the longest strictly increasing subsequence ending at index <code>i</code>. Then <code>dp[i] = 1 + max(dp[j])</code> over every <code>j &lt; i</code> with <code>nums[j] &lt; nums[i]</code>, and the answer is the maximum over all <code>i</code>. The state count is <code>n</code> and each state scans up to <code>n</code> predecessors, so the cost is <code>O(n²)</code> time and <code>O(n)</code> space.</p>
            <p>Trace <code>[10, 9, 2, 5, 3, 7, 101, 18]</code>. The dp values are 1, 1, 1, 2, 2, 3, 4, 4; the maximum is 4, from <code>[2, 3, 7, 101]</code> or <code>[2, 3, 7, 18]</code>. The answer is a length, not a subsequence; reconstructing the actual sequence needs a parent array recorded when a better predecessor is found.</p>
            <p>The <code>O(n log n)</code> patience variant keeps <code>tails[k]</code>, the smallest possible tail of an increasing subsequence of length <code>k + 1</code>. For each value, binary search the first tail that is greater than or equal to it and replace it; if none is, append. The length of <code>tails</code> is the answer. The array is not the subsequence — it is a set of best endings — which is why reconstructing from it directly is wrong. That distinction is the usual follow-up question.</p>
            <p>Duplicates decide the comparison. Strictly increasing uses lower bound (first tail <code>&gt;= x</code>); non-decreasing uses upper bound (first tail <code>&gt; x</code>). Using the wrong one changes the answer on inputs like <code>[2, 2, 2]</code>: strict gives 1, non-decreasing gives 3.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>House robber and climbing stairs: <code>O(n)</code> time and <code>O(1)</code> space with rolling variables. LIS: <code>O(n²)</code> time and <code>O(n)</code> space, or <code>O(n log n)</code> time and <code>O(n)</code> space with patience and binary search.</p>
            <p>The first failure is a base case that encodes convenience instead of the problem. The second is an off-by-one in the loop bound: a loop that stops at <code>n - 1</code> never computes the answer for the last element. The third is reading <code>dp[i-2]</code> at <code>i = 1</code>, which is <code>undefined</code> and poisons every later value with <code>NaN</code>.</p>
            <p>The fourth is assuming values are non-negative. House robber with a negative value should skip that house; a recurrence that always adds it returns less than the optimum. The fifth is mutating the input array while iterating it, which changes the problem mid-solve. The sixth is returning the last dp cell when the answer is the maximum over all cells — true for house robber, false for LIS.</p>
            <p>The seventh is confusing the length with the sequence. If the caller needs the indices, the DP must record a predecessor, and the space bound changes. Ask which one the contract promises before choosing the table.</p>
          `,
        },
        {
          kind: "visual",
          title: "House robber in one dimension",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "dp[0] = nums[0]; the rolling form keeps only the last two houses, which is the proof the state is one-dimensional.",
              state: { kind: "array", values: [2, 7, 9, 3, 1], highlight: [0] },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "dp[4] = max(dp[3], dp[2] + nums[4]) = max(11, 11 + 1) = 12 — rob houses 0, 2 and 4.",
              state: { kind: "array", values: [2, 7, 9, 3, 1], highlight: [4] },
            },
          ],
        },
        {
          kind: "code",
          title: "House robber and longest increasing subsequence",
          language: "javascript",
          starter: `function rob(nums) {
  // TODO: two rolling variables; skip or take each house.
  return 0;
}

function lengthOfLIS(nums) {
  // TODO: dp[i] = 1 + best predecessor smaller than nums[i].
  return 0;
}

console.log(rob([2, 7, 9, 3, 1]));
console.log(lengthOfLIS([10, 9, 2, 5, 3, 7, 101, 18]));`,
          solution: `function rob(nums) {
  let twoBack = 0;
  let oneBack = 0;
  for (const value of nums) {
    const current = Math.max(oneBack, twoBack + value);
    twoBack = oneBack;
    oneBack = current;
  }
  return oneBack;
}

function lengthOfLIS(nums) {
  if (nums.length === 0) return 0;
  const dp = new Array(nums.length).fill(1);
  let best = 1;
  for (let i = 1; i < nums.length; i++) {
    for (let j = 0; j < i; j++) {
      if (nums[j] < nums[i] && dp[j] + 1 > dp[i]) {
        dp[i] = dp[j] + 1;
      }
    }
    if (dp[i] > best) best = dp[i];
  }
  return best;
}

console.log(rob([2, 7, 9, 3, 1])); // 12
console.log(lengthOfLIS([10, 9, 2, 5, 3, 7, 101, 18])); // 4`,
          tests: [
            { input: "rob([])", expected: "0" },
            { input: "rob([5])", expected: "5" },
            { input: "rob([2,7,9,3,1])", expected: "12" },
            { input: "rob([2,1,1,2])", expected: "4" },
            { input: "rob([1,2,3,1])", expected: "4" },
            { input: "rob([0,0,0])", expected: "0" },
            { input: "lengthOfLIS([])", expected: "0" },
            { input: "lengthOfLIS([7])", expected: "1" },
            { input: "lengthOfLIS([10,9,2,5,3,7,101,18])", expected: "4" },
            { input: "lengthOfLIS([1,3,5,4,7])", expected: "4" },
            { input: "lengthOfLIS([2,2,2])", expected: "1" },
            { input: "lengthOfLIS([5,4,3,2,1])", expected: "1" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Write the state and transition for house robber, then explain why the answer is `dp[n-1]` there but `max(dp)` for LIS. Finally, say which comparison changes for a non-decreasing subsequence and give an input that distinguishes them.",
        },
        {
          kind: "recap",
          points: [
            "1D DP: one index of state, a constant number of predecessor states, rolling variables when only the last two matter.",
            "House robber trades skip against take; the answer is the last cell.",
            "Climbing stairs is Fibonacci with a base case that defines the empty prefix as one way.",
            "LIS is O(n²) with predecessors or O(n log n) with patience; strict and non-decreasing differ by one comparison.",
          ],
        },
      ],
      sources: [
        {
          label: "Tech Interview Handbook — Dynamic Programming",
          url: "https://www.techinterviewhandbook.org/algorithms/dynamic-programming/",
        },
        {
          label: "CP-Algorithms — Introduction to Dynamic Programming",
          url: "https://cp-algorithms.com/dynamic_programming/intro-to-dp.html",
        },
      ],
      attribution:
        "Synthesis of the Tech Interview Handbook's DP guide and CP-Algorithms' introduction, with the house-robber trace and the patience-sorting caveat written here.",
    },
    {
      slug: "two-d-dp",
      title: "2D DP",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A warehouse robot starts in the top-left cell of a grid and must reach the bottom-right, moving only right or down. Some cells are blocked. The operations team wants the number of valid routes, and a second tool compares two documents to report their longest common subsequence so a diff view can highlight what was kept.</p>
            <p>Both problems need two indices of state: a cell, or a position in each document. The grid recurrence reads the cell above and the cell to the left; the subsequence recurrence reads the diagonal, the cell above and the cell to the left. Two dimensions make the table bigger and the iteration order more delicate, but the four questions — state, transition, base case, answer — are unchanged.</p>
          `,
        },
        {
          kind: "concept",
          title: "Grid DP: unique paths",
          body: `
            <p>Let <code>dp[i][j]</code> be the number of routes from <code>(0, 0)</code> to <code>(i, j)</code>. Every route arrives from above or from the left, and those sets are disjoint, so <code>dp[i][j] = dp[i-1][j] + dp[i][j-1]</code>. The first row and first column are 1: there is exactly one straight route along an edge.</p>
            <p>Trace the 3 × 3 case. The first row is 1, 1, 1 and the first column is 1, 1, 1. The interior computes <code>1 + 1 = 2</code>, then <code>1 + 2 = 3</code>, then <code>2 + 1 = 3</code>, then <code>3 + 3 = 6</code>. The answer is 6. For 3 × 7 the same table ends at 28, which equals <code>C(8, 2)</code>: every route is a sequence of 2 downs and 6 rights, and choosing the downs fixes the route.</p>
            <p>With obstacles, a blocked cell has zero routes, and the first row or column stops propagating after the first block. The recurrence is unchanged; only the base row and column need to respect blocks. An obstacle at the start or the end makes the answer zero, and a naive initialisation of the first row to all ones silently routes through walls.</p>
            <p>The table is <code>O(m·n)</code> space, but each row depends only on the previous row, so a single array of length <code>n</code> is enough: update it left to right, because <code>dp[j]</code> on the left has already been overwritten with the current row's value. That direction is the mirror of the knapsack lesson's backwards rule, and both are consequences of which neighbour must still hold the previous row.</p>
          `,
        },
        {
          kind: "concept",
          title: "Longest common subsequence",
          body: `
            <p>Let <code>dp[i][j]</code> be the LCS length of the first <code>i</code> characters of <code>a</code> and the first <code>j</code> characters of <code>b</code>. If <code>a[i-1] === b[j-1]</code>, the characters can be matched and <code>dp[i][j] = dp[i-1][j-1] + 1</code>. Otherwise the match is impossible at this pair, and the best answer drops one character from one side: <code>max(dp[i-1][j], dp[i][j-1])</code>. The base row and column are zero, representing an empty prefix.</p>
            <p>Trace <code>a = "ABC"</code>, <code>b = "AC"</code>. Row by row: <code>A</code> against <code>A</code> gives 1, against <code>C</code> gives 1. <code>B</code> matches nothing, so its row is 1, 1. <code>C</code> matches the second character of <code>b</code> on the diagonal, so the last cell is <code>dp[2][1] + 1 = 2</code>. The LCS is "AC".</p>
            <p>The diagonal is what distinguishes LCS from edit distance. A match consumes both characters at once; a mismatch consumes one. Edit distance adds a cost to each operation: <code>1 + min(replace, delete, insert)</code>, with replacement reading the diagonal, deletion the cell above, and insertion the cell to the left. LCS is the same table with only insertions and deletions, where the distance is <code>|a| + |b| - 2·LCS</code> — which is why the two tables look alike and why mixing their recurrences produces off-by-one answers.</p>
            <p>Reconstruction walks the table backwards: on a match, emit the character and move diagonally; on a mismatch, move toward the larger neighbour. The length alone needs one row of space; the sequence needs the whole table or a divide-and-conquer variant. State which one the caller needs before choosing the table size.</p>
          `,
        },
        {
          kind: "concept",
          title: "Space, iteration order, and the family",
          body: `
            <p>Both tables have <code>m·n</code> states and constant work per state, so the cost is <code>O(m·n)</code> time. Space is <code>O(m·n)</code> for reconstruction and <code>O(min(m, n))</code> for the value alone, because a row depends only on the previous row. Iterate the shorter string as the row dimension so the rolling array is the smaller one.</p>
            <p>The rolling update has a direction per problem. Unique paths updates left to right because the cell to the left must already be the current row. 0/1 knapsack updates right to left because the cell to the left must still be the previous item's row. Copying one rule into the other problem is a silent correctness bug, not a performance one.</p>
            <p>The same two-index shape covers longest palindromic subsequence (compare the string with its reverse), distinct subsequences (sum the skip branches, add the match branch), and minimum path sum (replace the sum with a minimum over the two predecessors). Recognising the shape is most of the work; the transition is a small edit.</p>
            <p>Iteration order in two dimensions is topological only if every dependency is up or left. A recurrence that reads down or right needs to be reindexed, or filled from the opposite corner. Writing the dependency directions beside the recurrence before coding prevents the class of bug where half the table is zeros and the answer is merely small.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Unique paths and LCS: <code>O(m·n)</code> time; <code>O(m·n)</code> space for the full table, <code>O(min(m, n))</code> for the value with rolling rows. Edit distance is the same bound with a different transition. A 3 × 7 grid is trivial; a 10,000 × 10,000 grid is 100 million cells and will not fit in memory, which is why the rolling version is not optional at that size.</p>
            <p>The first failure is base-row initialisation. In the obstacle grid, filling the first row with ones ignores the first wall. In LCS, offsetting the table by one without filling row zero with zeros shifts every answer. The second is index order: <code>dp[i-1][j-1]</code> written as <code>dp[j-1][i-1]</code> still runs, reads valid cells, and returns a different problem's answer.</p>
            <p>The third is the rolling direction, as above. The fourth is empty input: an empty string has LCS zero with anything, but code that indexes <code>a[0]</code> throws before the table is built. The fifth is reconstruction on a rolled table — the values are gone, so the path cannot be recovered.</p>
            <p>The sixth is treating the answer as the last cell when the problem asks for a maximum anywhere in the table. LCS and unique paths end at the last cell; longest palindromic substring and maximum square do not. Read the contract, not the loop bound.</p>
          `,
        },
        {
          kind: "visual",
          title: "Grid DP counts routes",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "3x3 grid: first row and column are all 1, so the interior sums give dp[2][2] = 6 — C(4, 2) routes.",
              state: {
                kind: "array",
                values: [1, 1, 1, 1, 2, 3, 1, 3, 6],
                highlight: [8],
              },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "dp[1][1] = dp[0][1] + dp[1][0] = 1 + 1 = 2 — the first interior cell is two straight routes.",
              state: {
                kind: "array",
                values: [1, 1, 1, 1, 2, 3, 1, 3, 6],
                highlight: [4],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Unique paths with obstacles and LCS",
          language: "javascript",
          starter: `function uniquePathsWithObstacles(grid) {
  // TODO: 1 = blocked, 0 = free; count routes to the last cell.
  return 0;
}

function longestCommonSubsequence(a, b) {
  // TODO: match takes the diagonal + 1; mismatch takes the better neighbour.
  return 0;
}

console.log(uniquePathsWithObstacles([[0, 0, 0], [0, 1, 0], [0, 0, 0]]));
console.log(longestCommonSubsequence("ABC", "AC"));`,
          solution: `function uniquePathsWithObstacles(grid) {
  const rows = grid.length;
  if (rows === 0) return 0;
  const cols = grid[0].length;
  const dp = new Array(cols).fill(0);
  dp[0] = grid[0][0] === 1 ? 0 : 1;
  for (let j = 1; j < cols; j++) {
    dp[j] = grid[0][j] === 1 ? 0 : dp[j - 1];
  }
  for (let i = 1; i < rows; i++) {
    if (grid[i][0] === 1) dp[0] = 0;
    for (let j = 1; j < cols; j++) {
      dp[j] = grid[i][j] === 1 ? 0 : dp[j] + dp[j - 1];
    }
  }
  return dp[cols - 1];
}

function longestCommonSubsequence(a, b) {
  const rows = a.length;
  const cols = b.length;
  const dp = new Array(cols + 1).fill(0);
  for (let i = 1; i <= rows; i++) {
    let diagonal = 0;
    for (let j = 1; j <= cols; j++) {
      const above = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = diagonal + 1;
      } else if (dp[j - 1] > dp[j]) {
        dp[j] = dp[j - 1];
      }
      diagonal = above;
    }
  }
  return dp[cols];
}

console.log(uniquePathsWithObstacles([[0, 0, 0], [0, 1, 0], [0, 0, 0]])); // 2
console.log(longestCommonSubsequence("ABC", "AC")); // 2`,
          tests: [
            {
              input: "uniquePathsWithObstacles([[0,0,0],[0,1,0],[0,0,0]])",
              expected: "2",
            },
            {
              input: "uniquePathsWithObstacles([[0,0],[0,0]])",
              expected: "2",
            },
            { input: "uniquePathsWithObstacles([[0]])", expected: "1" },
            { input: "uniquePathsWithObstacles([[1]])", expected: "0" },
            {
              input: "uniquePathsWithObstacles([[0,1],[0,0]])",
              expected: "1",
            },
            {
              input: "uniquePathsWithObstacles([[1,0],[0,0]])",
              expected: "0",
            },
            { input: "longestCommonSubsequence('ABC','AC')", expected: "2" },
            {
              input: "longestCommonSubsequence('AGGTAB','GXTXAYB')",
              expected: "4",
            },
            { input: "longestCommonSubsequence('','ABC')", expected: "0" },
            { input: "longestCommonSubsequence('abc','abc')", expected: "3" },
            { input: "longestCommonSubsequence('abc','def')", expected: "0" },
            { input: "longestCommonSubsequence('ab','ba')", expected: "1" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why the unique-paths rolling array updates left to right while the 0/1-knapsack array updates right to left. Then state which table cell holds the answer for LCS, and why the maximum-square problem cannot use the same rule.",
        },
        {
          kind: "recap",
          points: [
            "2D DP: two indices of state, O(m·n) time, one row of space when only the value is needed.",
            "Grid paths add the cell above and the cell to the left; obstacles zero the cell.",
            "LCS matches on the diagonal and takes the better neighbour on a mismatch.",
            "Rolling direction is dictated by which neighbour must still hold the previous row.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Knapsack",
          url: "https://cp-algorithms.com/dynamic_programming/knapsack.html",
        },
        {
          label: "Tech Interview Handbook — Dynamic Programming",
          url: "https://www.techinterviewhandbook.org/algorithms/dynamic-programming/",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' knapsack chapter and the Tech Interview Handbook's DP guide, with the obstacle-grid trace and rolling-direction comparison written here.",
    },
    {
      slug: "knapsack",
      title: "Knapsack",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A cargo hold has a weight capacity and a list of crates. Each crate has a weight and a declared value, and a crate is loaded whole or not at all. The loader must choose the subset that maximises value without exceeding capacity. A second service assigns tasks to a fixed time budget, where each task consumes a different number of hours and returns a different payoff.</p>
            <p>This is 0/1 knapsack: one copy of each item, a capacity dimension. It is the canonical example where greedy fails and DP is exact. The recurrence is two lines, but the details — iteration direction, capacity indexing, the pseudo-polynomial cost, and what happens when capacity is a billion — decide whether the solution is correct and whether it finishes.</p>
          `,
        },
        {
          kind: "concept",
          title: "The 0/1 recurrence and a full trace",
          body: `
            <p>Let <code>dp[i][w]</code> be the best value using the first <code>i</code> items with capacity <code>w</code>. Item <code>i</code> is either skipped, keeping <code>dp[i-1][w]</code>, or taken, which adds <code>value[i]</code> and leaves <code>dp[i-1][w - weight[i]]</code>. The recurrence is <code>max(skip, take)</code>, and it is only evaluated for <code>weight[i] &lt;= w</code>; otherwise the item cannot fit and the skip branch is the answer.</p>
            <p>Trace items <code>(1, 1), (3, 4), (4, 5), (5, 7)</code> with capacity 7. After the first item every capacity from 1 to 7 holds 1. After the second, capacity 3 holds 4 and capacities 4 through 7 hold 5: taking the crate leaves 1, whose best is 1, so <code>1 + 4 = 5</code> beats the 1 from skipping. After the third, capacity 7 becomes <code>max(5, 4 + 5) = 9</code>. After the fourth, capacity 7 stays 9: taking the 5-weight crate leaves 2, whose best is 1, for 8. The answer is 9, from the crates of weight 3 and 4.</p>
            <p>Read the trace carefully: the table never stores a combination, only a value. Reconstructing which crates were loaded requires walking the table backwards — if <code>dp[i][w] !== dp[i-1][w]</code>, item <code>i</code> was taken — or storing parent pointers. The 1D version destroys that information, which is the trade it makes.</p>
            <p>The capacity dimension includes zero. Capacity 0 is a valid state and holds 0; an item of weight 0 with positive value should be taken for free. A loop written as <code>w &gt; 0</code> silently drops that case.</p>
          `,
        },
        {
          kind: "concept",
          title: "One row, two directions",
          body: `
            <p>Each row depends only on the row above, so one array of length <code>W + 1</code> replaces the table. For 0/1 knapsack the capacity loop runs <strong>downwards</strong>, from <code>W</code> to <code>weight[i]</code>. The reason is that <code>dp[w - weight[i]]</code> must still hold the value from the previous item; running upwards would let item <code>i</code> be taken again from a cell already updated by item <code>i</code>, which is the unbounded problem.</p>
            <p>Make that concrete. One item of weight 1 and value 10, capacity 2. Running downwards: <code>dp[2] = max(0, dp[1] + 10) = 10</code>, then <code>dp[1] = 10</code>. One copy. Running upwards: <code>dp[1] = 10</code>, then <code>dp[2] = dp[1] + 10 = 20</code> — the item was used twice, and the answer is wrong for 0/1. The loop direction is the entire difference between the two problems.</p>
            <p>Unbounded knapsack, where each item has unlimited copies, runs upwards and is correct: reaching back into the current row is exactly the permission to reuse the item. Coin change is the same recurrence with values equal to 1 and a minimum instead of a maximum, and it also runs upwards. Recognise which reuse the problem allows before choosing the direction.</p>
            <p>Space is <code>O(W)</code> either way. Time stays <code>O(n·W)</code>, because every item still visits every capacity; only the storage changed.</p>
          `,
        },
        {
          kind: "concept",
          title: "The variants share one skeleton",
          body: `
            <p>Subset sum asks whether some subset adds to a target. The state is (items considered, sum so far), the value is boolean, and the transition is <code>reachable[w] = reachable[w] || reachable[w - weight[i]]</code>. Partition asks whether an array can be split into two equal-sum halves: compute the total, reject an odd total, and run subset sum for half. Target sum assigns plus or minus to each number; it reduces to subset sum on a shifted target.</p>
            <p>The skeleton is the same: one dimension for the item index, one for the accumulated resource. The resource is weight, sum, or count depending on the problem. What changes is the combining operation — max for value, OR for reachability, sum for counting — and whether the item may be reused. Once the skeleton is visible, the variants are edits, not new algorithms.</p>
            <p>Counting subsets has a trap: the OR and max variants are idempotent, but counting is not. Adding the number of ways from the skip and take branches double-counts if the same subset is reachable through both, and the base case must be <code>ways[0] = 1</code> — the empty subset — not zero. A count that comes out one too high usually means the empty subset was counted twice or the base was set to one in the wrong dimension.</p>
            <p>Reconstruction differs by variant too. For subset sum, walk backwards and record whether each item was needed; for counting, the table alone does not identify which subsets, only how many. Match the output contract to the state you kept.</p>
          `,
        },
        {
          kind: "concept",
          title: "Pseudo-polynomial, and where it breaks",
          body: `
            <p>The cost is <code>O(n·W)</code> time and <code>O(W)</code> space. That looks polynomial, but <code>W</code> is a number, not the length of its encoding: a capacity of one billion takes a billion iterations even though the input is ten digits. This is why knapsack is called pseudo-polynomial and why it remains NP-hard in the binary-encoding sense. If <code>W</code> is large and <code>n</code> is small, meet-in-the-middle splits the items into two halves, enumerates <code>2^(n/2)</code> subset sums per half, and combines them — exponential in <code>n</code> but independent of <code>W</code>.</p>
            <p>The first failure is the loop direction. The second is indexing capacity from 1 and forgetting capacity 0, which makes every weight-0 item invisible. The third is non-integer capacity: the table needs a discrete state, so fractional weights either round (wrong) or force a different algorithm.</p>
            <p>The fourth is negative values. The standard recurrence assumes taking an item never hurts; with negative values the optimal answer may skip items, which the max still handles, but an initialisation of <code>-Infinity</code> versus 0 changes which states are considered reachable. Decide whether "no items" is a valid solution before choosing the sentinel.</p>
            <p>The fifth is reconstruction from the rolled array, which no longer contains the information. The sixth is assuming the answer is unique: ties between equal-value subsets are common, and a test that compares sets rather than totals will flake. Assert the value, or define a tie-break.</p>
          `,
        },
        {
          kind: "visual",
          title: "The one-row table for 0/1 knapsack",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Final table over capacity: dp[7] = 9, the best value for a hold of capacity 7 — crates of weight 3 and 4.",
              state: {
                kind: "array",
                values: [0, 1, 1, 4, 5, 7, 8, 9],
                highlight: [7],
              },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "At capacity 3 the best is 4, the weight-3 crate alone; taking it plus the weight-4 crate gives 9 at capacity 7.",
              state: {
                kind: "array",
                values: [0, 1, 1, 4, 5, 7, 8, 9],
                highlight: [3],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "0/1 knapsack and equal-sum partition",
          language: "javascript",
          starter: `function knapsack(weights, values, capacity) {
  // TODO: one row, capacity loop downwards.
  return 0;
}

function canPartition(nums) {
  // TODO: odd total is impossible; otherwise subset-sum to total / 2.
  return false;
}

console.log(knapsack([1, 3, 4, 5], [1, 4, 5, 7], 7));
console.log(canPartition([1, 5, 11, 5]));`,
          solution: `function knapsack(weights, values, capacity) {
  const dp = new Array(capacity + 1).fill(0);
  for (let i = 0; i < weights.length; i++) {
    for (let w = capacity; w >= weights[i]; w--) {
      const candidate = dp[w - weights[i]] + values[i];
      if (candidate > dp[w]) dp[w] = candidate;
    }
  }
  return dp[capacity];
}

function canPartition(nums) {
  const total = nums.reduce((sum, value) => sum + value, 0);
  if (total % 2 !== 0) return false;
  const target = total / 2;
  const reachable = new Array(target + 1).fill(false);
  reachable[0] = true;
  for (const value of nums) {
    for (let sum = target; sum >= value; sum--) {
      if (reachable[sum - value]) reachable[sum] = true;
    }
  }
  return reachable[target];
}

console.log(knapsack([1, 3, 4, 5], [1, 4, 5, 7], 7)); // 9
console.log(canPartition([1, 5, 11, 5])); // true`,
          tests: [
            { input: "knapsack([], [], 5)", expected: "0" },
            { input: "knapsack([2], [3], 1)", expected: "0" },
            { input: "knapsack([1,3,4,5],[1,4,5,7],7)", expected: "9" },
            { input: "knapsack([1,2,3],[6,10,12],5)", expected: "22" },
            { input: "knapsack([5],[10],5)", expected: "10" },
            { input: "knapsack([0,2],[5,3],2)", expected: "8" },
            { input: "canPartition([1,5,11,5])", expected: "true" },
            { input: "canPartition([1,2,3,5])", expected: "false" },
            { input: "canPartition([2,2])", expected: "true" },
            { input: "canPartition([1])", expected: "false" },
            { input: "canPartition([])", expected: "true" },
            { input: "canPartition([1,1,1,1])", expected: "true" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why the 0/1 knapsack capacity loop runs downwards and the unbounded loop runs upwards, using the weight-1 value-10 item at capacity 2. Then state why the algorithm is pseudo-polynomial and when meet-in-the-middle is the better choice.",
        },
        {
          kind: "recap",
          points: [
            "0/1 knapsack: skip or take, O(n·W) time, O(W) space with one row.",
            "The capacity loop runs downwards for one copy per item and upwards for unlimited copies.",
            "Subset sum, partition and target sum share the same skeleton with a different combiner.",
            "W is a value, not an input length, so the cost is pseudo-polynomial and W can break it.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Knapsack",
          url: "https://cp-algorithms.com/dynamic_programming/knapsack.html",
        },
        {
          label: "GeeksforGeeks — 0/1 Knapsack Problem",
          url: "https://www.geeksforgeeks.org/dsa/0-1-knapsack-problem-dp-10/",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' knapsack chapter and GeeksforGeeks' 0/1-knapsack walkthrough, with the full capacity trace and the partition reduction written here.",
    },
  ],
  interviewByte: {
    shape: "How do you approach a DP problem?",
    strongAnswer:
      "Find the state, transition, base case, and answer. Check for overlapping subproblems. Start with recursion + memo, then convert to tabulation.",
    trap: "Jumping to tabulation without defining the state, or missing the base case.",
  },
  recap: [
    "DP: optimal substructure + overlapping subproblems.",
    "State, transition, base case, answer.",
    "1D O(n), 2D O(mn), knapsack O(nW).",
  ],
  attribution: "Synthesis of Striver's A2Z DP section.",
};
